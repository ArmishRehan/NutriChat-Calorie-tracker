import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { ApiKeyPanel } from '@/features/apiKey/ApiKeyPanel';
import { StepHeader } from '@/features/onboarding/StepHeader';
import { spacing } from '@/theme/colors';

const STEPS = [
  'Tap “Get a free key” below (opens Google AI Studio).',
  'Sign in with your Google account and accept the terms.',
  'Tap “Create API key”, then tap the copy icon next to the new key.',
  'Come back here, paste it, and tap “Test & save key”.',
];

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
          <Button label="Skip for now" variant="secondary" onPress={next} />
        )
      }>
      <StepHeader
        step={1}
        title="Connect Gemini"
        subtitle="NutriChat uses Google’s Gemini AI to estimate your food. You need a free API key — it’s like a password that lets the app talk to Gemini."
      />
      <Card>
        <AppText variant="heading">How to get a key (2 minutes)</AppText>
        <View style={styles.steps}>
          {STEPS.map((s, i) => (
            <AppText key={s}>
              {i + 1}. {s}
            </AppText>
          ))}
        </View>
      </Card>
      <Card>
        <ApiKeyPanel onSaved={() => setSaved(true)} />
      </Card>
      <Banner tone="info">
        The free tier needs no credit card. Google may use free-tier requests to improve its
        products — see SETUP.md if you’d rather enable billing.
      </Banner>
    </Screen>
  );
}

const styles = StyleSheet.create({
  steps: { gap: spacing.xs },
});
