import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { AppText } from '@/components/AppText';
import { radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';

interface ButtonProps {
  label: string;
  onPress: () => void;
  /** `subtleDanger`: grey button with muted red text, for quiet destructive actions. */
  variant?: 'primary' | 'secondary' | 'danger' | 'subtleDanger';
  size?: 'regular' | 'small';
  disabled?: boolean;
  loading?: boolean;
  accessibilityHint?: string;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'regular',
  disabled,
  loading,
  accessibilityHint,
}: ButtonProps) {
  const { colors } = useAppTheme();
  const bg = {
    primary: colors.accent,
    secondary: colors.surfaceAlt,
    danger: colors.danger,
    subtleDanger: colors.surfaceAlt,
  }[variant];
  const fg = {
    primary: colors.onAccent,
    secondary: colors.text,
    danger: colors.onAccent,
    subtleDanger: colors.danger,
  }[variant];
  const inactive = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        size === 'small' && styles.small,
        { backgroundColor: bg, opacity: inactive ? 0.5 : pressed ? 0.85 : 1 },
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <AppText style={[styles.label, { color: fg }]}>{label}</AppText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  small: { minHeight: 40, paddingHorizontal: spacing.md },
  label: { fontWeight: '600' },
});
