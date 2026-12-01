import { router, Stack } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert } from 'react-native';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import {
  getLatestWeightKg,
  getProfile,
  getTargetsFor,
  saveProfileAndTargets,
} from '@/db/profileRepo';
import { PlanEditor } from '@/features/profile/PlanEditor';
import { ProfileForm } from '@/features/profile/ProfileForm';
import {
  profileToFormValues,
  validateProfileForm,
  type ParsedProfileForm,
  type ProfileFormValues,
} from '@/features/profile/profileValidation';
import type { NutritionTargets } from '@/features/profile/types';
import { usePlanState } from '@/features/profile/usePlanState';
import { useSettingsStore } from '@/stores/settingsStore';
import { useChatStore } from '@/features/chat/chatStore';
import { appToday } from '@/stores/appDay';

function PlanSection({
  parsed,
  initialTargets,
}: {
  parsed: ParsedProfileForm;
  initialTargets: NutritionTargets | null;
}) {
  const plan = usePlanState(parsed, initialTargets);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const targets = plan.validate();
    if (!targets) return;
    setSaving(true);
    try {
      await saveProfileAndTargets(parsed.profile, targets, parsed.weightKg, appToday());
      // Today / Log / Progress show the new goal straight away.
      await useChatStore.getState().refreshTotals();
      router.back();
    } catch (err) {
      setSaving(false);
      Alert.alert('Could not save', err instanceof Error ? err.message : String(err));
    }
  };

  const confirm = () => {
    if (plan.warnings.length === 0) return void save();
    Alert.alert('Save with warnings?', plan.warnings.join('\n\n'), [
      { text: 'Go back', style: 'cancel' },
      { text: 'Save anyway', style: 'destructive', onPress: () => void save() },
    ]);
  };

  return (
    <>
      <AppText variant="caption" tone="secondary">
        Changed your profile? Tap “Reset” to apply the newly calculated targets.
      </AppText>
      <PlanEditor {...plan} />
      <Button label="Save changes" onPress={confirm} loading={saving} />
    </>
  );
}

export default function EditProfileScreen() {
  const units = useSettingsStore((s) => s.units);
  const setUnits = useSettingsStore((s) => s.setUnits);
  const [values, setValues] = useState<ProfileFormValues | null>(null);
  const [targets, setTargets] = useState<NutritionTargets | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const [p, w, t] = await Promise.all([getProfile(), getLatestWeightKg(), getTargetsFor()]);
      if (!p) throw new Error('No profile saved yet.');
      setValues(profileToFormValues(p, w, useSettingsStore.getState().units));
      setTargets(t);
    })().catch((err: unknown) => setLoadError(err instanceof Error ? err.message : String(err)));
  }, []);

  const result = useMemo(
    () => (values ? validateProfileForm(values, units) : null),
    [values, units],
  );
  // Keep the last valid parse so the plan doesn't flicker away while typing.
  // (Adjusting state during render is React's recommended alternative to a sync effect.)
  const [lastValid, setLastValid] = useState<ParsedProfileForm | null>(null);
  if (result?.ok && result.value !== lastValid) setLastValid(result.value);

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Profile & goals' }} />
      <Screen edges={['bottom']}>
        {loadError ? <Banner tone="error">{loadError}</Banner> : null}
        {!values && !loadError ? <ActivityIndicator /> : null}
        {values ? (
          <>
            <ProfileForm
              values={values}
              errors={result && !result.ok ? result.errors : {}}
              units={units}
              onChange={(patch) => setValues((v) => (v ? { ...v, ...patch } : v))}
              onUnitsChange={(patch) => {
                // Convert the typed numbers when switching unit so values stay correct.
                if (result?.ok) {
                  const next = { ...units, ...patch };
                  setValues(profileToFormValues(result.value.profile, result.value.weightKg, next));
                }
                void setUnits(patch);
              }}
            />
            {result && !result.ok ? (
              <Banner tone="error">Fix the highlighted fields to update your plan.</Banner>
            ) : null}
            {lastValid ? <PlanSection parsed={lastValid} initialTargets={targets} /> : null}
          </>
        ) : null}
      </Screen>
    </>
  );
}
