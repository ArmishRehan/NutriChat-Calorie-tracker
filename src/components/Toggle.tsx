import { Switch, type SwitchProps } from 'react-native';

import { useAppTheme } from '@/theme/useAppTheme';

/**
 * On/off switch in the app's colours. Android's default switch paints the knob in the
 * system accent (often blue), which clashed with our green track; both are set here.
 */
export function Toggle({
  value,
  onValueChange,
  disabled,
  accessibilityLabel,
}: Pick<SwitchProps, 'value' | 'onValueChange' | 'disabled' | 'accessibilityLabel'>) {
  const { colors } = useAppTheme();
  return (
    <Switch
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel}
      trackColor={{ false: colors.border, true: colors.accent }}
      thumbColor={value ? colors.onAccent : colors.surface}
      ios_backgroundColor={colors.border}
    />
  );
}
