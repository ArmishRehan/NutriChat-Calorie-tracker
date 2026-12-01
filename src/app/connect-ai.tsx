import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { ConnectAI } from '@/features/apiKey/ConnectAI';
import { spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';

/** The simple key screen, opened from Settings, the Log banner and "Connect AI" in the chat. */
export default function ConnectAIScreen() {
  const { colors } = useAppTheme();
  const [done, setDone] = useState(false);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/settings'));

  return (
    <Screen
      edges={['top', 'bottom']}
      footer={done ? <Button label="Done" onPress={close} /> : undefined}>
      <View style={styles.header}>
        <AppText variant="title" style={styles.flex}>
          Connect the AI
        </AppText>
        <Pressable
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel="Close"
          hitSlop={12}>
          <Ionicons name="close" size={26} color={colors.textSecondary} />
        </Pressable>
      </View>
      <AppText tone="secondary">Free, and takes about 2 minutes.</AppText>
      <ConnectAI onConnected={() => setDone(true)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
