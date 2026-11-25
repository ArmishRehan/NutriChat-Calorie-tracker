import { Text, type TextProps } from 'react-native';

import { fontSize } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';

type Variant = 'display' | 'title' | 'heading' | 'body' | 'caption';
type Tone = 'default' | 'secondary' | 'accent' | 'danger';

const variantStyle = {
  display: { fontSize: fontSize.display, fontWeight: '700' },
  title: { fontSize: fontSize.xl, fontWeight: '700' },
  heading: { fontSize: fontSize.lg, fontWeight: '600' },
  body: { fontSize: fontSize.md, fontWeight: '400' },
  caption: { fontSize: fontSize.sm, fontWeight: '400' },
} as const;

export interface AppTextProps extends TextProps {
  variant?: Variant;
  tone?: Tone;
}

export function AppText({ variant = 'body', tone = 'default', style, ...rest }: AppTextProps) {
  const { colors } = useAppTheme();
  const color = {
    default: colors.text,
    secondary: colors.textSecondary,
    accent: colors.accent,
    danger: colors.danger,
  }[tone];
  return <Text style={[variantStyle[variant], { color }, style]} {...rest} />;
}
