import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';
import { fromDateKey, toDateKey, type DateKey } from '@/utils/date';

interface DateFieldProps {
  label: string;
  value: DateKey | null;
  onChange: (value: DateKey) => void;
  error?: string;
  maximumDate?: Date;
  minimumDate?: Date;
  /** Initial picker position when value is null. */
  defaultDate?: Date;
}

export function DateField({
  label,
  value,
  onChange,
  error,
  maximumDate,
  minimumDate,
  defaultDate,
}: DateFieldProps) {
  const { colors } = useAppTheme();
  const [open, setOpen] = useState(false);
  const display = value
    ? fromDateKey(value).toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : 'Select date';

  const onPicked = (event: DateTimePickerEvent, date?: Date) => {
    // Android dialog closes itself; iOS inline picker stays until the field is tapped again.
    if (Platform.OS === 'android') setOpen(false);
    if (event.type === 'set' && date) onChange(toDateKey(date));
  };

  return (
    <View style={styles.root}>
      <AppText variant="caption" tone="secondary">
        {label}
      </AppText>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${display}`}
        accessibilityHint="Opens a date picker"
        style={[
          styles.box,
          {
            backgroundColor: colors.surfaceAlt,
            borderColor: error ? colors.danger : colors.border,
          },
        ]}>
        <AppText tone={value ? 'default' : 'secondary'}>{display}</AppText>
      </Pressable>
      {error ? (
        <AppText variant="caption" tone="danger">
          {error}
        </AppText>
      ) : null}
      {open ? (
        <DateTimePicker
          mode="date"
          value={value ? fromDateKey(value) : (defaultDate ?? new Date())}
          maximumDate={maximumDate}
          minimumDate={minimumDate}
          onChange={onPicked}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.xs },
  box: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    minHeight: 48,
    justifyContent: 'center',
  },
});
