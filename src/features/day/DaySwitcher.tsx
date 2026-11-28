import Ionicons from '@expo/vector-icons/Ionicons';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { useChatStore } from '@/features/chat/chatStore';
import { spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';
import { addDays, fromDateKey, relativeDayLabel, toDateKey } from '@/utils/date';

/**
 * ‹ Yesterday · Today › with a calendar on tap. Shared by the Today and Log tabs, so both
 * always show the same day.
 */
export function DaySwitcher() {
  const { colors } = useAppTheme();
  const day = useChatStore((s) => s.day);
  const today = useChatStore((s) => s.currentDay);
  const setDay = useChatStore((s) => s.setDay);
  const [picking, setPicking] = useState(false);
  const isToday = day === today;
  const label = relativeDayLabel(day, today);

  const onPicked = (event: DateTimePickerEvent, date?: Date) => {
    setPicking(false);
    if (event.type === 'set' && date) void setDay(toDateKey(date));
  };

  return (
    <View>
      <View style={styles.row}>
        <Pressable
          onPress={() => void setDay(addDays(day, -1))}
          accessibilityRole="button"
          accessibilityLabel="Previous day"
          hitSlop={12}
          style={styles.arrow}>
          <Ionicons name="chevron-back" size={24} color={colors.accent} />
        </Pressable>
        <Pressable
          onPress={() => setPicking(true)}
          accessibilityRole="button"
          accessibilityLabel={`Showing ${label}. Pick another day`}
          style={styles.label}>
          <View style={styles.title}>
            <AppText style={styles.bold}>{label}</AppText>
            <Ionicons name="calendar-outline" size={16} color={colors.textSecondary} />
          </View>
          {!isToday ? (
            <AppText variant="caption" tone="secondary">
              {fromDateKey(day).toLocaleDateString(undefined, {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              })}
              {' · '}
              <AppText
                variant="caption"
                tone="accent"
                style={styles.bold}
                onPress={() => void setDay(today)}
                accessibilityRole="button">
                Back to today
              </AppText>
            </AppText>
          ) : null}
        </Pressable>
        <Pressable
          onPress={() => void setDay(addDays(day, 1))}
          disabled={isToday}
          accessibilityRole="button"
          accessibilityLabel="Next day"
          accessibilityState={{ disabled: isToday }}
          hitSlop={12}
          style={styles.arrow}>
          <Ionicons
            name="chevron-forward"
            size={24}
            color={isToday ? colors.border : colors.accent}
          />
        </Pressable>
      </View>
      {picking ? (
        <DateTimePicker
          mode="date"
          value={fromDateKey(day)}
          maximumDate={fromDateKey(today)}
          onChange={onPicked}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  label: { flex: 1, alignItems: 'center', paddingVertical: spacing.xs },
  title: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  bold: { fontWeight: '600' },
});
