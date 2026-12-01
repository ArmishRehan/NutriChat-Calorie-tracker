import { Redirect } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { saveProfileAndTargets } from '@/db/profileRepo';
import { useOnboardingStore } from '@/features/onboarding/onboardingStore';
import { StepHeader } from '@/features/onboarding/StepHeader';
import { PlanEditor } from '@/features/profile/PlanEditor';
import type { ParsedProfileForm } from '@/features/profile/profileValidation';
import { usePlanState } from '@/features/profile/usePlanState';
import { useSettingsStore } from '@/stores/settingsStore';
import { useChatStore } from '@/features/chat/chatStore';
import { appToday } from '@/stores/appDay';

function PlanStepInner({ parsed }: { parsed: ParsedProfileForm }) {
  const plan = usePlanState(parsed);
  const setOnboardingComplete = useSettingsStore((s) => s.setOnboardingComplete);
  const resetDraft = useOnboardingStore((s) => s.reset);
  const [saving, setSaving] = useState(false);

  const finish = async () => {
    const targets = plan.validate();
    if (!targets) return;
    setSaving(true);
    try {
      await saveProfileAndTargets(parsed.profile, targets, parsed.weightKg, appToday());
      await useChatStore.getState().refreshTotals();
      await setOnboardingComplete(true); // guard flips → router shows the tabs
      resetDraft();
    } catch (err) {
      setSaving(false);
      Alert.alert('Could not save', err instanceof Error ? err.message : String(err));
    }
  };

  const confirmIfWarnings = () => {
    if (plan.warnings.length === 0) {
      void finish();
      return;
    }
    Alert.alert('Save with warnings?', plan.warnings.join('\n\n'), [
      { text: 'Go back', style: 'cancel' },
      { text: 'Save anyway', style: 'destructive', onPress: () => void finish() },
    ]);
  };

  return (
    <Screen
      edges={['top', 'bottom']}
      footer={<Button label="Start tracking" onPress={confirmIfWarnings} loading={saving} />}>
      <StepHeader
        step={3}
        title={`Your plan, ${parsed.profile.name.split(' ')[0]}`}
        subtitle="Here’s the maths. You can change any number."
      />
      <PlanEditor {...plan} />
    </Screen>
  );
}

export default function PlanStep() {
  const parsed = useOnboardingStore((s) => s.parsed);
  // Deep link / app restart mid-onboarding: the in-memory draft is gone.
  if (!parsed) return <Redirect href="/onboarding/profile" />;
  return <PlanStepInner parsed={parsed} />;
}
