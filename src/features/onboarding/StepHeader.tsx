import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';

export const ONBOARDING_STEPS = 3;

export function StepHeader({
  step,
  title,
  subtitle,
}: {
  step: number;
  title: string;
  subtitle?: string;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.root}>
      <View style={styles.top}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={12}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <AppText variant="caption" tone="secondary">
          Step {step} of {ONBOARDING_STEPS}
        </AppText>
      </View>
      <View style={styles.progress}>
        {Array.from({ length: ONBOARDING_STEPS }, (_, i) => (
          <View
            key={i}
            style={[styles.bar, { backgroundColor: i < step ? colors.accent : colors.surfaceAlt }]}
          />
        ))}
      </View>
      <AppText variant="title">{title}</AppText>
      {subtitle ? <AppText tone="secondary">{subtitle}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.sm },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progress: { flexDirection: 'row', gap: spacing.xs, marginVertical: spacing.sm },
  bar: { flex: 1, height: 4, borderRadius: 2 },
});
