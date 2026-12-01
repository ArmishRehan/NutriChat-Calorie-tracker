import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { fibreTargetG } from '@/features/profile/calc';
import { radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';
import { fmtMacro } from '@/utils/format';

interface Bar {
  label: string;
  value: number;
  target: number;
  unit: string;
  color: string;
}

/** A labelled horizontal progress bar; turns into a full bar with an "over" note past 100%. */
export function ProgressBar({ label, value, target, unit, color }: Bar) {
  const { colors } = useAppTheme();
  const pct = target > 0 ? Math.min(value / target, 1) : 0;
  return (
    <View
      style={styles.item}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`${label}: ${fmtMacro(value)} of ${fmtMacro(target)} ${unit}`}>
      <View style={styles.labels}>
        <AppText variant="caption" style={styles.bold}>
          {label}
        </AppText>
        <AppText variant="caption" tone="secondary">
          {fmtMacro(value)} / {fmtMacro(target)} {unit}
        </AppText>
      </View>
      <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]}>
        <View style={[styles.fill, { width: `${pct * 100}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

interface MacroBarsProps {
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  targets: { kcal: number; proteinG: number; carbsG: number; fatG: number } | null;
}

export function MacroBars({ proteinG, carbsG, fatG, fiberG, targets }: MacroBarsProps) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.root}>
      <ProgressBar
        label="Protein"
        value={proteinG}
        target={targets?.proteinG ?? 0}
        unit="g"
        color={colors.protein}
      />
      <ProgressBar
        label="Carbs"
        value={carbsG}
        target={targets?.carbsG ?? 0}
        unit="g"
        color={colors.carbs}
      />
      <ProgressBar
        label="Fat"
        value={fatG}
        target={targets?.fatG ?? 0}
        unit="g"
        color={colors.fat}
      />
      <ProgressBar
        label="Fibre"
        value={fiberG}
        target={fibreTargetG(targets?.kcal ?? 0)}
        unit="g"
        color={colors.fibre}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  item: { gap: spacing.xs },
  labels: { flexDirection: 'row', justifyContent: 'space-between' },
  track: { height: 8, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
  bold: { fontWeight: '600' },
});
