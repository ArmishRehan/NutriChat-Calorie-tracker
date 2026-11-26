import { router } from 'expo-router';
import { useState } from 'react';

import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { useOnboardingStore } from '@/features/onboarding/onboardingStore';
import { StepHeader } from '@/features/onboarding/StepHeader';
import { ProfileForm } from '@/features/profile/ProfileForm';
import { validateProfileForm, type ProfileFormErrors } from '@/features/profile/profileValidation';
import { useSettingsStore } from '@/stores/settingsStore';

export default function ProfileStep() {
  const values = useOnboardingStore((s) => s.values);
  const update = useOnboardingStore((s) => s.update);
  const setParsed = useOnboardingStore((s) => s.setParsed);
  const units = useSettingsStore((s) => s.units);
  const setUnits = useSettingsStore((s) => s.setUnits);
  const [errors, setErrors] = useState<ProfileFormErrors>({});
  const [submitted, setSubmitted] = useState(false);

  const submit = () => {
    setSubmitted(true);
    const r = validateProfileForm(values, units);
    if (!r.ok) {
      setErrors(r.errors);
      return;
    }
    setErrors({});
    setParsed(r.value);
    router.push('/onboarding/plan');
  };

  return (
    <Screen
      edges={['top', 'bottom']}
      footer={<Button label="Calculate my plan" onPress={submit} />}>
      <StepHeader step={2} title="Your profile" subtitle="Used to calculate your calorie needs." />
      <ProfileForm
        values={values}
        errors={errors}
        units={units}
        onChange={(patch) => {
          update(patch);
          // Re-validate live once the user has tried to submit, so errors clear as they fix them.
          if (submitted) {
            const r = validateProfileForm({ ...values, ...patch }, units);
            setErrors(r.ok ? {} : r.errors);
          }
        }}
        onUnitsChange={(patch) => void setUnits(patch)}
      />
      {submitted && Object.keys(errors).length > 0 ? (
        <Banner tone="error">Please fix the highlighted fields.</Banner>
      ) : null}
    </Screen>
  );
}
