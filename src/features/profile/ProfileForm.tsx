import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { ChoiceList } from '@/components/ChoiceList';
import { DateField } from '@/components/DateField';
import { SegmentedControl } from '@/components/SegmentedControl';
import { TextField } from '@/components/TextField';
import type { ProfileFormErrors, ProfileFormValues } from '@/features/profile/profileValidation';
import { ACTIVITY_LEVELS, GOAL_RATES_KG_PER_WEEK } from '@/features/profile/types';
import type { Units } from '@/stores/settingsStore';
import { spacing } from '@/theme/colors';
import { kgToLb, round } from '@/utils/units';

interface ProfileFormProps {
  values: ProfileFormValues;
  errors: ProfileFormErrors;
  units: Units;
  onChange: (patch: Partial<ProfileFormValues>) => void;
  onUnitsChange: (patch: Partial<Units>) => void;
}

const today = new Date();
const maxDob = new Date(today.getFullYear() - 13, today.getMonth(), today.getDate());
const minDob = new Date(today.getFullYear() - 100, 0, 1);
const defaultDob = new Date(today.getFullYear() - 30, 0, 1);

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="heading">{title}</AppText>
      {children}
    </View>
  );
}

export function ProfileForm({
  values: v,
  errors,
  units,
  onChange,
  onUnitsChange,
}: ProfileFormProps) {
  const wUnit = units.weight;
  const rateLabel = (kg: number) => (wUnit === 'kg' ? `${kg} kg` : `${round(kgToLb(kg), 1)} lb`);

  return (
    <View style={styles.root}>
      <Section title="About you">
        <TextField
          label="Name"
          value={v.name}
          onChangeText={(name) => onChange({ name })}
          error={errors.name}
          autoCapitalize="words"
          maxLength={40}
        />
        <AppText variant="caption" tone="secondary">
          Sex (used for the BMR formula)
        </AppText>
        <SegmentedControl
          accessibilityLabel="Sex"
          options={[
            { value: 'male', label: 'Male' },
            { value: 'female', label: 'Female' },
          ]}
          value={v.sex}
          onChange={(sex) => onChange({ sex })}
        />
        {errors.sex ? (
          <AppText variant="caption" tone="danger">
            {errors.sex}
          </AppText>
        ) : null}
        <DateField
          label="Date of birth"
          value={v.dateOfBirth}
          onChange={(dateOfBirth) => onChange({ dateOfBirth })}
          error={errors.dateOfBirth}
          maximumDate={maxDob}
          minimumDate={minDob}
          defaultDate={defaultDob}
        />
      </Section>

      <Section title="Body">
        <View style={styles.unitRow}>
          <AppText variant="caption" tone="secondary" style={styles.flex}>
            Height
          </AppText>
          <View style={styles.unitToggle}>
            <SegmentedControl
              accessibilityLabel="Height unit"
              options={[
                { value: 'cm', label: 'cm' },
                { value: 'ft', label: 'ft/in' },
              ]}
              value={units.height}
              onChange={(height) => onUnitsChange({ height })}
            />
          </View>
        </View>
        {units.height === 'cm' ? (
          <TextField
            value={v.heightCm}
            onChangeText={(heightCm) => onChange({ heightCm })}
            keyboardType="decimal-pad"
            suffix="cm"
            accessibilityLabel="Height in centimetres"
            error={errors.height}
          />
        ) : (
          <View>
            <View style={styles.row}>
              <TextField
                flex
                value={v.heightFt}
                onChangeText={(heightFt) => onChange({ heightFt })}
                keyboardType="number-pad"
                suffix="ft"
                accessibilityLabel="Height, feet"
              />
              <TextField
                flex
                value={v.heightIn}
                onChangeText={(heightIn) => onChange({ heightIn })}
                keyboardType="decimal-pad"
                suffix="in"
                accessibilityLabel="Height, inches"
              />
            </View>
            {errors.height ? (
              <AppText variant="caption" tone="danger">
                {errors.height}
              </AppText>
            ) : null}
          </View>
        )}

        <View style={styles.unitRow}>
          <AppText variant="caption" tone="secondary" style={styles.flex}>
            Weight
          </AppText>
          <View style={styles.unitToggle}>
            <SegmentedControl
              accessibilityLabel="Weight unit"
              options={[
                { value: 'kg', label: 'kg' },
                { value: 'lb', label: 'lb' },
              ]}
              value={wUnit}
              onChange={(weight) => onUnitsChange({ weight })}
            />
          </View>
        </View>
        <View style={styles.row}>
          <TextField
            flex
            label="Current"
            value={v.weight}
            onChangeText={(weight) => onChange({ weight })}
            keyboardType="decimal-pad"
            suffix={wUnit}
            error={errors.weight}
          />
          <TextField
            flex
            label="Target (optional)"
            value={v.targetWeight}
            onChangeText={(targetWeight) => onChange({ targetWeight })}
            keyboardType="decimal-pad"
            suffix={wUnit}
            error={errors.targetWeight}
          />
        </View>
      </Section>

      <Section title="Activity level">
        <ChoiceList
          accessibilityLabel="Activity level"
          choices={ACTIVITY_LEVELS}
          value={v.activityLevel}
          onChange={(activityLevel) => onChange({ activityLevel })}
        />
        {errors.activityLevel ? (
          <AppText variant="caption" tone="danger">
            {errors.activityLevel}
          </AppText>
        ) : null}
      </Section>

      <Section title="Goal">
        <SegmentedControl
          accessibilityLabel="Goal"
          options={[
            { value: 'lose', label: 'Lose' },
            { value: 'maintain', label: 'Maintain' },
            { value: 'gain', label: 'Gain' },
          ]}
          value={v.goal}
          onChange={(goal) => onChange({ goal })}
        />
        {errors.goal ? (
          <AppText variant="caption" tone="danger">
            {errors.goal}
          </AppText>
        ) : null}
        {v.goal && v.goal !== 'maintain' ? (
          <>
            <AppText variant="caption" tone="secondary">
              Rate per week
            </AppText>
            <SegmentedControl
              accessibilityLabel="Rate per week"
              options={GOAL_RATES_KG_PER_WEEK.map((r) => ({ value: r, label: rateLabel(r) }))}
              value={v.rateKgPerWeek}
              onChange={(rateKgPerWeek) => onChange({ rateKgPerWeek })}
            />
          </>
        ) : null}
      </Section>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.xl },
  section: { gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1 },
  unitRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  unitToggle: { width: 140 },
});
