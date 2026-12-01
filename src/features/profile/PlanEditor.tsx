import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { TextField } from '@/components/TextField';
import { fibreTargetG, type PlanBreakdown } from '@/features/profile/calc';
import type { TargetsDraft } from '@/features/profile/targetsDraft';
import { spacing } from '@/theme/colors';

interface PlanEditorProps {
  breakdown: PlanBreakdown;
  draft: TargetsDraft;
  errors: Partial<TargetsDraft>;
  warnings: string[];
  onChange: (patch: Partial<TargetsDraft>) => void;
  onRedistribute: () => void;
  onReset: () => void;
}

/** Fibre follows the calorie target; null while the calories box isn't a number yet. */
function fibreForDraft(kcal: string): number | null {
  const n = Number(kcal.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? fibreTargetG(n) : null;
}

function MathRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.mathRow}>
      <AppText tone={strong ? 'default' : 'secondary'} style={strong && styles.strong}>
        {label}
      </AppText>
      <AppText style={strong && styles.strong}>{value}</AppText>
    </View>
  );
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');

export function PlanEditor({
  breakdown: b,
  draft,
  errors,
  warnings,
  onChange,
  onRedistribute,
  onReset,
}: PlanEditorProps) {
  return (
    <View style={styles.root}>
      <Card>
        <AppText variant="heading">How it’s calculated</AppText>
        <MathRow label="BMR (Mifflin-St Jeor)" value={`${b.bmr} kcal`} />
        <MathRow label={`× activity (${b.multiplier})`} value={`${b.tdee} kcal`} />
        <MathRow
          label={
            b.dailyAdjustment === 0
              ? 'Maintain (no adjustment)'
              : `${b.dailyAdjustment < 0 ? 'Deficit' : 'Surplus'} for ${b.effectiveRateKgPerWeek} kg/week`
          }
          value={`${signed(b.dailyAdjustment)} kcal`}
        />
        <MathRow label="Suggested daily target" value={`${b.targets.kcal} kcal`} strong />
        <AppText variant="caption" tone="secondary">
          1 kg of body weight ≈ 7,700 kcal. Protein 1.6 g per kg, fat 27.5% of calories, the rest
          carbs.
        </AppText>
        {b.adjustments.map((a) => (
          <Banner key={a} tone="info">
            {a}
          </Banner>
        ))}
      </Card>

      <Card>
        <AppText variant="heading">Your daily targets</AppText>
        <AppText variant="caption" tone="secondary">
          Edit any value to override the suggestion.
        </AppText>
        <TextField
          label="Calories"
          value={draft.kcal}
          onChangeText={(kcal) => onChange({ kcal })}
          keyboardType="number-pad"
          suffix="kcal"
          error={errors.kcal}
        />
        <View style={styles.row}>
          <TextField
            flex
            label="Protein"
            value={draft.proteinG}
            onChangeText={(proteinG) => onChange({ proteinG })}
            keyboardType="number-pad"
            suffix="g"
            error={errors.proteinG}
          />
          <TextField
            flex
            label="Carbs"
            value={draft.carbsG}
            onChangeText={(carbsG) => onChange({ carbsG })}
            keyboardType="number-pad"
            suffix="g"
            error={errors.carbsG}
          />
          <TextField
            flex
            label="Fat"
            value={draft.fatG}
            onChangeText={(fatG) => onChange({ fatG })}
            keyboardType="number-pad"
            suffix="g"
            error={errors.fatG}
          />
        </View>
        <MathRow
          label="Fibre (14 g per 1,000 kcal)"
          value={fibreForDraft(draft.kcal) === null ? '...' : `${fibreForDraft(draft.kcal)} g`}
        />
        <TextField
          label="Water"
          value={draft.waterMl}
          onChangeText={(waterMl) => onChange({ waterMl })}
          keyboardType="number-pad"
          suffix="ml"
          error={errors.waterMl}
        />
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button label="Fit macros to kcal" variant="secondary" onPress={onRedistribute} />
          </View>
          <View style={styles.flex}>
            <Button label="Reset" variant="secondary" onPress={onReset} />
          </View>
        </View>
      </Card>

      {warnings.map((w) => (
        <Banner key={w} tone="warning">
          {w}
        </Banner>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.lg },
  mathRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  strong: { fontWeight: '700' },
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
});
