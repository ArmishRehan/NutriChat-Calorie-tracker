import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { getApiKey, maskKey } from '@/ai/apiKeyStore';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { useAiKeyStore } from '@/features/apiKey/aiKeyStore';
import { testSavedKey } from '@/features/apiKey/connect';
import { spacing } from '@/theme/colors';

/**
 * Settings > Advanced: the key test with full technical detail and the last AI error.
 * Connecting, changing and removing the key happen on the simple AI row instead.
 */
export function ApiKeyPanel() {
  const hasKey = useAiKeyStore((s) => s.hasKey);
  const lastError = useAiKeyStore((s) => s.lastError);
  const [masked, setMasked] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; detail: string } | null>(null);

  useEffect(() => {
    getApiKey()
      .then((k) => setMasked(k ? maskKey(k) : null))
      .catch(() => setMasked(null));
  }, [hasKey]);

  const test = async () => {
    setTesting(true);
    setResult(null);
    try {
      setResult(await testSavedKey());
    } finally {
      setTesting(false);
    }
  };

  return (
    <View style={styles.root}>
      <AppText variant="caption" tone="secondary">
        Key: <AppText style={styles.mono}>{masked ?? 'none saved'}</AppText>
      </AppText>
      {masked ? (
        <Button
          label="Test connection"
          variant="secondary"
          size="small"
          onPress={() => void test()}
          loading={testing}
        />
      ) : null}
      {result ? (
        <AppText variant="caption" tone={result.ok ? 'accent' : 'danger'} selectable>
          {result.detail}
        </AppText>
      ) : null}
      {lastError ? (
        <AppText variant="caption" tone="secondary" selectable>
          Last error: {lastError}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.sm },
  mono: { fontFamily: 'monospace' },
});
