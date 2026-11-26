import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { AppText } from '@/components/AppText';
import { fontSize, radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';

interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label?: string;
  error?: string;
  hint?: string;
  suffix?: string;
  flex?: boolean;
}

export function TextField({ label, error, hint, suffix, flex, ...input }: TextFieldProps) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.root, flex && styles.flex]}>
      {label ? (
        <AppText variant="caption" tone="secondary">
          {label}
        </AppText>
      ) : null}
      <View
        style={[
          styles.box,
          {
            backgroundColor: colors.surfaceAlt,
            borderColor: error ? colors.danger : colors.border,
          },
        ]}>
        <TextInput
          placeholderTextColor={colors.textSecondary}
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          style={[styles.input, { color: colors.text }]}
          {...input}
        />
        {suffix ? <AppText tone="secondary">{suffix}</AppText> : null}
      </View>
      {error ? (
        <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" tone="secondary">
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.xs },
  flex: { flex: 1 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    minHeight: 48,
    gap: spacing.sm,
  },
  input: { flex: 1, fontSize: fontSize.md, paddingVertical: spacing.sm },
});
