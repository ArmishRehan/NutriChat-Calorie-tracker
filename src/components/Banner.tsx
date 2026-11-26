import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';

type Tone = 'info' | 'success' | 'warning' | 'error';

const ICONS = {
  info: 'information-circle',
  success: 'checkmark-circle',
  warning: 'warning',
  error: 'alert-circle',
} as const;

export function Banner({ tone, children }: { tone: Tone; children: ReactNode }) {
  const { colors } = useAppTheme();
  const color = {
    info: colors.textSecondary,
    success: colors.accent,
    warning: colors.warning,
    error: colors.danger,
  }[tone];
  return (
    <View
      style={[styles.root, { borderColor: color, backgroundColor: colors.surfaceAlt }]}
      accessibilityRole={tone === 'error' || tone === 'warning' ? 'alert' : undefined}>
      <Ionicons name={ICONS[tone]} size={20} color={color} />
      <View style={styles.body}>
        {typeof children === 'string' ? <AppText variant="caption">{children}</AppText> : children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    borderLeftWidth: 4,
  },
  body: { flex: 1, gap: spacing.xs },
});
