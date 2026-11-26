import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';

interface Choice<T extends string> {
  value: T;
  label: string;
  description?: string;
}

interface ChoiceListProps<T extends string> {
  choices: readonly Choice<T>[];
  value: T | null;
  onChange: (value: T) => void;
  accessibilityLabel: string;
}

/** Vertical single-select list with descriptions (e.g. activity level). */
export function ChoiceList<T extends string>({
  choices,
  value,
  onChange,
  accessibilityLabel,
}: ChoiceListProps<T>) {
  const { colors } = useAppTheme();
  return (
    <View
      style={styles.root}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}>
      {choices.map((c) => {
        const selected = c.value === value;
        return (
          <Pressable
            key={c.value}
            onPress={() => onChange(c.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={c.description ? `${c.label}. ${c.description}` : c.label}
            style={[
              styles.item,
              {
                borderColor: selected ? colors.accent : colors.border,
                backgroundColor: selected ? colors.accentSoft : colors.surfaceAlt,
              },
            ]}>
            <View style={styles.text}>
              <AppText style={styles.label}>{c.label}</AppText>
              {c.description ? (
                <AppText variant="caption" tone="secondary">
                  {c.description}
                </AppText>
              ) : null}
            </View>
            <Ionicons
              name={selected ? 'radio-button-on' : 'radio-button-off'}
              size={22}
              color={selected ? colors.accent : colors.textSecondary}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.sm },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.md,
  },
  text: { flex: 1, gap: 2 },
  label: { fontWeight: '600' },
});
