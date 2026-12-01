import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { useState, type ReactNode } from 'react';
import { Linking, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { maskKey, normalizeApiKey } from '@/ai/apiKeyStore';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { AI_STUDIO_URL } from '@/config';
import { connectKey } from '@/features/apiKey/connect';
import { CONNECT_TEXT, type ConnectKind } from '@/features/apiKey/connectResult';
import { fontSize, radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';

function Step({ n, children }: { n: number; children: ReactNode }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.step}>
      <View style={[styles.num, { backgroundColor: colors.accentSoft }]}>
        <AppText variant="caption" style={[styles.bold, { color: colors.accent }]}>
          {n}
        </AppText>
      </View>
      <View style={styles.stepBody}>{children}</View>
    </View>
  );
}

/**
 * The simple way to connect the AI: three plain steps, a paste field and one Connect button.
 * No model names or technical detail here; those live in Settings > Advanced.
 */
export function ConnectAI({ onConnected }: { onConnected?: () => void }) {
  const { colors } = useAppTheme();
  const [input, setInput] = useState('');
  /** Pasted with the button: shown as a masked chip instead of the field. */
  const [pasted, setPasted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ConnectKind | null>(null);
  const ok = result === 'connected' || result === 'busy';

  const paste = async () => {
    const text = normalizeApiKey(await Clipboard.getStringAsync().catch(() => ''));
    if (!text) return;
    setInput(text);
    setPasted(true);
    setResult(null);
  };

  const clear = () => {
    setInput('');
    setPasted(false);
    setResult(null);
  };

  const connect = async () => {
    setBusy(true);
    setResult(null);
    try {
      const r = await connectKey(input);
      setResult(r.kind);
      if (r.kind === 'connected' || r.kind === 'busy') {
        setInput('');
        setPasted(false);
        onConnected?.();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.root}>
      <Step n={1}>
        <Button
          label="Open Google AI Studio"
          variant="secondary"
          size="small"
          onPress={() => void Linking.openURL(AI_STUDIO_URL)}
        />
      </Step>
      <Step n={2}>
        <AppText>Sign in with your Google account and tap Create API key.</AppText>
      </Step>
      <Step n={3}>
        <AppText>Copy the key and paste it below.</AppText>
      </Step>

      {ok ? null : (
        <View
          style={[
            styles.field,
            { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
          ]}>
          <Ionicons name="key-outline" size={20} color={colors.textSecondary} />
          {pasted ? (
            <AppText style={[styles.flex, styles.mono]} numberOfLines={1}>
              {maskKey(input)}
            </AppText>
          ) : (
            <TextInput
              value={input}
              onChangeText={(t) => {
                setInput(t);
                setResult(null);
              }}
              placeholder="Your key"
              placeholderTextColor={colors.textSecondary}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="password"
              importantForAutofill="no"
              style={[styles.flex, styles.input, { color: colors.text }]}
              accessibilityLabel="AI key"
            />
          )}
          {input ? (
            <Pressable
              onPress={clear}
              accessibilityRole="button"
              accessibilityLabel="Clear"
              hitSlop={8}>
              <Ionicons name="close-circle" size={20} color={colors.textSecondary} />
            </Pressable>
          ) : (
            <Pressable
              onPress={() => void paste()}
              accessibilityRole="button"
              accessibilityLabel="Paste key"
              hitSlop={8}
              style={[styles.pasteBtn, { backgroundColor: colors.elevated }]}>
              <AppText variant="caption" tone="accent" style={styles.bold}>
                Paste
              </AppText>
            </Pressable>
          )}
        </View>
      )}

      {result ? (
        <AppText
          tone={ok ? 'accent' : 'default'}
          style={[styles.result, ok && styles.bold]}
          accessibilityLiveRegion="polite">
          {CONNECT_TEXT[result]}
        </AppText>
      ) : null}

      {ok ? null : (
        <Button
          label="Connect"
          onPress={() => void connect()}
          loading={busy}
          disabled={!input.trim()}
        />
      )}

      <AppText variant="caption" tone="secondary" style={styles.center}>
        Free. Your key stays on this phone.
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.lg },
  step: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  num: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  stepBody: { flex: 1, alignItems: 'flex-start' },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 56,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  input: { fontSize: fontSize.md, paddingVertical: spacing.sm },
  pasteBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  result: { textAlign: 'center' },
  center: { textAlign: 'center' },
  mono: { fontFamily: 'monospace' },
  flex: { flex: 1 },
  bold: { fontWeight: '600' },
});
