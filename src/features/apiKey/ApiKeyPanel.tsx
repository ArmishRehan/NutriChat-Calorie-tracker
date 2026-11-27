import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, StyleSheet, View } from 'react-native';

import { createAIClient } from '@/ai';
import {
  deleteApiKey,
  getApiKey,
  looksLikeApiKey,
  maskKey,
  normalizeApiKey,
  setApiKey,
} from '@/ai/apiKeyStore';
import { checkReachability, explainReachability } from '@/ai/connectivity';
import { AIError, userMessage } from '@/ai/errors';
import type { ConnectionTestResult } from '@/ai/NutritionAI';
import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { TextField } from '@/components/TextField';
import { AI_STUDIO_URL } from '@/config';
import { spacing } from '@/theme/colors';

type Status =
  | { kind: 'idle' }
  | { kind: 'testing' }
  | { kind: 'ok'; message: string }
  | { kind: 'error'; message: string };

/** Turns a test failure into a helpful message, diagnosing network problems on the spot. */
async function describe(err: unknown): Promise<string> {
  if (err instanceof AIError) {
    // For quota/rate issues the key itself is fine — say so.
    if (err.kind === 'rate_limited' || err.kind === 'quota_exceeded') {
      return `${userMessage(err)} (Your key is valid and has been saved.)`;
    }
    if (err.kind === 'timeout') {
      return `${userMessage(err)} The connection to Google works, but no reply arrived within the time limit.

Technical detail: ${err.detail ?? err.message}`;
    }
    if (err.kind === 'network') {
      const report = await checkReachability();
      return explainReachability(report, [err.message, err.detail].filter(Boolean).join(' '));
    }
    // Include Google's own wording — it is often the most specific hint.
    const google =
      err.message && !userMessage(err).includes(err.message)
        ? `

Google says: ${err.message}`
        : '';
    return `${userMessage(err)}${google}`;
  }
  return err instanceof Error ? err.message : String(err);
}

function connectedText(r: ConnectionTestResult): string {
  const secs = (r.latencyMs / 1000).toFixed(1);
  return r.modelId === r.preferredModelId
    ? `Connected to ${r.modelId} in ${secs} s.`
    : `Connected in ${secs} s. ${r.preferredModelId} is busy right now, so ${r.modelId} answered — the app switches automatically.`;
}

interface ApiKeyPanelProps {
  /** Called after a key is tested OK and saved. */
  onSaved?: () => void;
}

/**
 * Enter / test / replace / delete the Gemini key. A key is only saved after a successful
 * test (or if the test fails only because of rate limits, which proves the key is valid).
 */
export function ApiKeyPanel({ onSaved }: ApiKeyPanelProps) {
  const [savedKey, setSavedKey] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [input, setInput] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  const refresh = useCallback(
    () =>
      getApiKey().then((k) => {
        setSavedKey(k);
        setEditing(!k);
      }),
    [],
  );

  useEffect(() => {
    getApiKey()
      .then((k) => {
        setSavedKey(k);
        setEditing(!k);
      })
      .catch((err: unknown) =>
        setStatus({ kind: 'error', message: `Could not read secure storage: ${String(err)}` }),
      );
  }, []);

  const testAndSave = async () => {
    const candidate = normalizeApiKey(input);
    if (!looksLikeApiKey(candidate)) {
      setStatus({
        kind: 'error',
        message: 'That doesn’t look like a complete API key. Copy it again from AI Studio.',
      });
      return;
    }
    setStatus({ kind: 'testing' });
    try {
      const client = await createAIClient(candidate);
      const r = await client.testConnection();
      await setApiKey(candidate);
      setStatus({
        kind: 'ok',
        message: `${connectedText(r)} Key saved.`,
      });
      setInput('');
      await refresh();
      onSaved?.();
    } catch (err) {
      const keyValid =
        err instanceof AIError && (err.kind === 'rate_limited' || err.kind === 'quota_exceeded');
      if (keyValid) {
        await setApiKey(candidate);
        setInput('');
        await refresh();
        onSaved?.();
      }
      setStatus({ kind: 'error', message: await describe(err) });
    }
  };

  const testSaved = async () => {
    setStatus({ kind: 'testing' });
    try {
      const client = await createAIClient();
      const r = await client.testConnection();
      setStatus({
        kind: 'ok',
        message: connectedText(r),
      });
    } catch (err) {
      setStatus({ kind: 'error', message: await describe(err) });
    }
  };

  const confirmDelete = () => {
    Alert.alert('Delete API key?', 'AI logging will stop working until you add a key again.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteApiKey()
            .then(refresh)
            .then(() => setStatus({ kind: 'idle' }))
            .catch((err: unknown) => setStatus({ kind: 'error', message: String(err) }));
        },
      },
    ]);
  };

  const testing = status.kind === 'testing';

  return (
    <View style={styles.root}>
      {savedKey && !editing ? (
        <>
          <AppText>
            Saved key: <AppText style={styles.mono}>{maskKey(savedKey)}</AppText>
          </AppText>
          <Button label="Test connection" onPress={testSaved} loading={testing} />
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button label="Change API key" variant="secondary" onPress={() => setEditing(true)} />
            </View>
            <View style={styles.flex}>
              <Button label="Delete" variant="danger" onPress={confirmDelete} />
            </View>
          </View>
        </>
      ) : (
        <>
          <TextField
            label="Gemini API key"
            value={input}
            onChangeText={(t) => {
              setInput(t);
              if (status.kind === 'error') setStatus({ kind: 'idle' });
            }}
            placeholder="Paste your key here"
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            textContentType="password"
            importantForAutofill="no"
            hint="Stored encrypted on this phone only."
          />
          <Button
            label="Test & save key"
            onPress={testAndSave}
            loading={testing}
            disabled={!input.trim()}
          />
          <Button
            label="Get a free key in Google AI Studio"
            variant="secondary"
            onPress={() => void Linking.openURL(AI_STUDIO_URL)}
          />
          {savedKey ? (
            <Button label="Cancel" variant="secondary" onPress={() => setEditing(false)} />
          ) : null}
        </>
      )}
      {status.kind === 'ok' ? <Banner tone="success">{status.message}</Banner> : null}
      {status.kind === 'error' ? <Banner tone="error">{status.message}</Banner> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1 },
  mono: { fontFamily: 'monospace' },
});
