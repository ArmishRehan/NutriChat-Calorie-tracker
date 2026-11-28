import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { AppText } from '@/components/AppText';
import { useAppTheme } from '@/theme/useAppTheme';
import { fmtKcal } from '@/utils/format';

interface CalorieRingProps {
  eaten: number;
  burned: number;
  goal: number;
  size?: number;
}

/**
 * Ring of calories eaten against the day's budget (goal + exercise). The centre shows what is
 * left — or how much over, in red.
 */
export function CalorieRing({ eaten, burned, goal, size = 200 }: CalorieRingProps) {
  const { colors } = useAppTheme();
  const stroke = 16;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const budget = Math.max(goal + burned, 1);
  const progress = Math.min(eaten / budget, 1);
  const left = goal + burned - eaten;
  const over = left < 0;

  return (
    <View
      style={{ width: size, height: size }}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={
        over
          ? `${fmtKcal(-left)} calories over your goal`
          : `${fmtKcal(left)} calories left of ${fmtKcal(goal + burned)}`
      }>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.surfaceAlt}
          strokeWidth={stroke}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={over ? colors.danger : colors.accent}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={circumference * (1 - progress)}
          // Start at 12 o'clock.
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.centre]}>
        <AppText variant="display" style={{ color: over ? colors.danger : colors.text }}>
          {fmtKcal(Math.abs(left))}
        </AppText>
        <AppText variant="caption" tone="secondary">
          {over ? 'kcal over' : 'kcal left'}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center' },
});
