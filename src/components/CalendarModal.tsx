import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';
import { fromDateKey, toDateKey, type DateKey } from '@/utils/date';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
/** Fixed sizes (not percentages) so every month lays out identically on every device. */
const CELL = 40;
const DOT = 34;
const PAD = spacing.lg;

interface CalendarModalProps {
  visible: boolean;
  /** The selected day. */
  value: DateKey;
  /** Days after this cannot be picked. */
  maxDate?: DateKey;
  /** Marked with a ring and offered as a shortcut. */
  today: DateKey;
  onSelect: (day: DateKey) => void;
  onClose: () => void;
}

/**
 * Month grid, Monday first; `null` cells pad the edges. Always 6 weeks, so the dialog keeps the
 * same height from month to month.
 */
function monthCells(year: number, month: number): (DateKey | null)[] {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (DateKey | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= days; d++) cells.push(toDateKey(new Date(year, month, d)));
  while (cells.length < 42) cells.push(null);
  return cells;
}

/** Themed date picker; replaces the native Android dialog, which cannot be restyled at runtime. */
export function CalendarModal(props: CalendarModalProps) {
  // Remount on open so the grid starts at the selected day's month each time.
  return props.visible ? <CalendarDialog {...props} /> : null;
}

function CalendarDialog({ value, maxDate, today, onSelect, onClose }: CalendarModalProps) {
  const { colors } = useAppTheme();
  const start = fromDateKey(value);
  const [view, setView] = useState({ year: start.getFullYear(), month: start.getMonth() });
  const cells = monthCells(view.year, view.month);
  const title = new Date(view.year, view.month, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
  const max = maxDate ? fromDateKey(maxDate) : null;
  const canGoNext =
    !max ||
    view.year < max.getFullYear() ||
    (view.year === max.getFullYear() && view.month < max.getMonth());

  const shift = (delta: number) =>
    setView(({ year, month }) => {
      const d = new Date(year, month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });

  const pick = (day: DateKey) => {
    onSelect(day);
    onClose();
  };

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close calendar">
        <Pressable onPress={() => {}} style={[styles.card, { backgroundColor: colors.surface }]}>
          <View style={styles.header}>
            <Pressable
              onPress={() => shift(-1)}
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              hitSlop={8}
              style={styles.nav}>
              <Ionicons name="chevron-back" size={22} color={colors.accent} />
            </Pressable>
            <AppText variant="heading" style={styles.title}>
              {title}
            </AppText>
            <Pressable
              onPress={() => shift(1)}
              disabled={!canGoNext}
              accessibilityRole="button"
              accessibilityLabel="Next month"
              accessibilityState={{ disabled: !canGoNext }}
              hitSlop={8}
              style={styles.nav}>
              <Ionicons
                name="chevron-forward"
                size={22}
                color={canGoNext ? colors.accent : colors.border}
              />
            </Pressable>
          </View>

          <View style={styles.grid}>
            {WEEKDAYS.map((w, i) => (
              <View key={`w${i}`} style={styles.cell}>
                <AppText variant="caption" tone="secondary" style={styles.bold}>
                  {w}
                </AppText>
              </View>
            ))}
            {cells.map((day, i) => {
              if (!day) return <View key={`e${i}`} style={styles.cell} />;
              const disabled = !!maxDate && day > maxDate;
              const selected = day === value;
              const isToday = day === today;
              return (
                <View key={day} style={styles.cell}>
                  <Pressable
                    onPress={() => pick(day)}
                    disabled={disabled}
                    accessibilityRole="button"
                    accessibilityState={{ selected, disabled }}
                    accessibilityLabel={fromDateKey(day).toLocaleDateString(undefined, {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                    })}
                    style={[
                      styles.day,
                      selected && { backgroundColor: colors.accent },
                      !selected && isToday && { borderWidth: 1.5, borderColor: colors.accent },
                    ]}>
                    <AppText
                      style={[
                        styles.dayText,
                        selected && { color: colors.onAccent, fontWeight: '700' },
                        disabled && { color: colors.border },
                      ]}>
                      {fromDateKey(day).getDate()}
                    </AppText>
                  </Pressable>
                </View>
              );
            })}
          </View>

          <View style={styles.footer}>
            <Pressable onPress={() => pick(today)} accessibilityRole="button" hitSlop={8}>
              <AppText tone="accent" style={styles.bold}>
                Today
              </AppText>
            </Pressable>
            <Pressable onPress={onClose} accessibilityRole="button" hitSlop={8}>
              <AppText tone="secondary" style={styles.bold}>
                Cancel
              </AppText>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  card: {
    width: CELL * 7 + PAD * 2,
    borderRadius: radius.lg + 8,
    padding: PAD,
    gap: spacing.md,
  },
  header: { flexDirection: 'row', alignItems: 'center' },
  nav: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center' },
  grid: { width: CELL * 7, flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: CELL, height: CELL, alignItems: 'center', justifyContent: 'center' },
  day: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: { fontSize: 15, textAlign: 'center', includeFontPadding: false },
  footer: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: spacing.xs },
  bold: { fontWeight: '600' },
});
