import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { ConnectAI } from '@/features/apiKey/ConnectAI';
import { StepHeader } from '@/features/onboarding/StepHeader';
import { spacing } from '@/theme/colors';

export default function ApiKeyStep() {
  const [saved, setSaved] = useState(false);
  const next = () => router.push('/onboarding/profile');

  return (
    <Screen
      edges={['top', 'bottom']}
      footer={
        saved ? (
          <Button label="Continue" onPress={next} />
        ) : (
          <Pressable onPress={next} accessibilityRole="button" hitSlop={8} style={styles.skip}>
            <AppText tone="secondary">Skip for now</AppText>
          </Pressable>
        )
      }>
      <StepHeader step={1} title="Connect the AI (free, 2 minutes)" />
      <ConnectAI onConnected={() => setSaved(true)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  skip: { alignItems: 'center', paddingVertical: spacing.sm },
});
