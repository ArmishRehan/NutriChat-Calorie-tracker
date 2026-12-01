import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';

const MINUTE_STEP = 5;

interface TimePickerModalProps {
  visible: boolean;
  title: string;
  /** Minutes after midnight. */
  value: number;
  /** Latest selectable time, in minutes after midnight (default 11:55 AM, i.e. mornings only). */
  max?: number;
  onSet: (minutes: number) => void;
  onClose: () => void;
}

/** Themed morning clock (hours and 5-minute steps); replaces the native time dialog. */
export function TimePickerModal(props: TimePickerModalProps) {
  // Remount on open so it always starts at the saved time.
  return props.visible ? <TimePickerDialog {...props} /> : null;
}

function TimePickerDialog({
  title,
  value,
  max = 11 * 60 + 55,
  onSet,
  onClose,
}: TimePickerModalProps) {
  const { colors } = useAppTheme();
  const [hour, setHour] = useState(Math.floor(value / 60)); // 0..11
  const [minute, setMinute] = useState((Math.round((value % 60) / MINUTE_STEP) * MINUTE_STEP) % 60);
  const maxHour = Math.floor(max / 60);

  const stepHour = (d: number) => setHour((h) => (h + d + maxHour + 1) % (maxHour + 1));
  const stepMinute = (d: number) => setMinute((m) => (m + d * MINUTE_STEP + 60) % 60);
  const total = Math.min(hour * 60 + minute, max);

  const column = (label: string, text: string, onStep: (d: number) => void) => (
    <View style={styles.column}>
      <Pressable
        onPress={() => onStep(1)}
        accessibilityRole="button"
        accessibilityLabel={`${label} up`}
        hitSlop={8}
        style={styles.arrow}>
        <Ionicons name="chevron-up" size={26} color={colors.textSecondary} />
      </Pressable>
      <View style={[styles.digits, { backgroundColor: colors.surfaceAlt }]}>
        <AppText variant="title" accessibilityLabel={`${label} ${text}`}>
          {text}
        </AppText>
      </View>
      <Pressable
        onPress={() => onStep(-1)}
        accessibilityRole="button"
        accessibilityLabel={`${label} down`}
        hitSlop={8}
        style={styles.arrow}>
        <Ionicons name="chevron-down" size={26} color={colors.textSecondary} />
      </Pressable>
    </View>
  );

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close">
        <Pressable onPress={() => {}} style={[styles.card, { backgroundColor: colors.surface }]}>
          <AppText variant="heading">{title}</AppText>
          <View style={styles.clock}>
            {column('Hour', String(hour === 0 ? 12 : hour), stepHour)}
            <AppText variant="title" tone="secondary">
              :
            </AppText>
            {column('Minutes', String(minute).padStart(2, '0'), stepMinute)}
            <AppText variant="heading" tone="secondary" style={styles.ampm}>
              AM
            </AppText>
          </View>
          <View style={styles.actions}>
            <View style={styles.flex}>
              <Button label="Cancel" variant="secondary" size="small" onPress={onClose} />
            </View>
            <View style={styles.flex}>
              <Button
                label="Set"
                size="small"
                onPress={() => {
                  onSet(total);
                  onClose();
                }}
              />
            </View>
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
    padding: spacing.xl,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  card: {
    width: '100%',
    maxWidth: 340,
    borderRadius: radius.lg + 8,
    padding: spacing.lg,
    gap: spacing.lg,
  },
  clock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  column: { alignItems: 'center', gap: spacing.xs },
  arrow: { width: 48, height: 36, alignItems: 'center', justifyContent: 'center' },
  digits: {
    width: 72,
    height: 64,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ampm: { marginLeft: spacing.xs },
  actions: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
});
