import Ionicons from '@expo/vector-icons/Ionicons';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Toggle } from '@/components/Toggle';
import {
  formatTime,
  REMINDER_LABEL,
  type ReminderKey,
  type ReminderSettings,
  type TimeOfDay,
} from '@/features/reminders/reminderConfig';
import { applyReminders, ensureNotificationPermission } from '@/features/reminders/reminders';
import { useDataPrefsStore } from '@/stores/dataPrefsStore';
import { spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';

const KEYS: ReminderKey[] = ['breakfast', 'lunch', 'dinner', 'evening', 'weighIn'];

type Picking = { kind: 'simple'; key: ReminderKey } | { kind: 'waterFrom' } | { kind: 'waterTo' };

export default function RemindersScreen() {
  const { colors } = useAppTheme();
  const reminders = useDataPrefsStore((s) => s.reminders);
  const setReminders = useDataPrefsStore((s) => s.setReminders);
  const [picking, setPicking] = useState<Picking | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Flips the switch straight away, then asks for permission and reschedules. If permission
   * is refused or scheduling fails, the change is undone and the reason is shown.
   */
  const update = async (next: ReminderSettings, turningOn: boolean) => {
    const previous = reminders;
    setError(null);
    await setReminders(next);
    try {
      if (turningOn && !(await ensureNotificationPermission())) {
        setBlocked(true);
        await setReminders(previous);
        return;
      }
      setBlocked(false);
      await applyReminders(next);
    } catch (err) {
      console.warn('reminders failed', err);
      await setReminders(previous);
      setError(`Could not set the reminder. ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const pickedTime = (): TimeOfDay => {
    if (!picking) return { hour: 9, minute: 0 };
    if (picking.kind === 'simple') return reminders[picking.key];
    return {
      hour: picking.kind === 'waterFrom' ? reminders.water.fromHour : reminders.water.toHour,
      minute: 0,
    };
  };

  const onPicked = (e: DateTimePickerEvent, date?: Date) => {
    const p = picking;
    setPicking(null);
    if (!p || e.type !== 'set' || !date) return;
    const hour = date.getHours();
    const minute = date.getMinutes();
    if (p.kind === 'simple') {
      void update({ ...reminders, [p.key]: { ...reminders[p.key], hour, minute, on: true } }, true);
    } else {
      const water =
        p.kind === 'waterFrom'
          ? { ...reminders.water, fromHour: hour }
          : { ...reminders.water, toHour: hour };
      if (water.toHour <= water.fromHour) return; // "until" must be after "from"
      void update({ ...reminders, water }, water.on);
    }
  };

  const pickerValue = () => {
    const t = pickedTime();
    const d = new Date();
    d.setHours(t.hour, t.minute, 0, 0);
    return d;
  };

  return (
    <Screen>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={12}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <AppText variant="title">Reminders</AppText>
      </View>
      <AppText tone="secondary">
        Gentle nudges to log. They may arrive a few minutes late, which saves battery.
      </AppText>

      {error ? <Banner tone="error">{error}</Banner> : null}
      {blocked ? (
        <Banner tone="warning">
          Notifications are off for NutriChat. Turn them on in your phone settings, then try again.
        </Banner>
      ) : null}
      {blocked ? (
        <Button
          label="Open phone settings"
          variant="secondary"
          onPress={() => void Linking.openSettings()}
        />
      ) : null}

      <Card>
        {KEYS.map((key, i) => {
          const r = reminders[key];
          return (
            <View
              key={key}
              style={[
                styles.row,
                i > 0 && {
                  borderTopColor: colors.border,
                  borderTopWidth: StyleSheet.hairlineWidth,
                },
              ]}>
              <View style={styles.flex}>
                <AppText>{REMINDER_LABEL[key]}</AppText>
                <Pressable
                  onPress={() => setPicking({ kind: 'simple', key })}
                  accessibilityRole="button"
                  accessibilityLabel={`${REMINDER_LABEL[key]} time ${formatTime(r)}. Change`}
                  hitSlop={8}>
                  <AppText variant="caption" tone="accent">
                    {formatTime(r)}
                  </AppText>
                </Pressable>
              </View>
              <Toggle
                value={r.on}
                onValueChange={(on) => void update({ ...reminders, [key]: { ...r, on } }, on)}
                accessibilityLabel={`${REMINDER_LABEL[key]} reminder`}
              />
            </View>
          );
        })}
      </Card>

      <Card>
        <View style={styles.row}>
          <View style={styles.flex}>
            <AppText>Water</AppText>
            <AppText variant="caption" tone="secondary">
              Every {reminders.water.everyHours} hours,{' '}
              {formatTime({ hour: reminders.water.fromHour, minute: 0 })} to{' '}
              {formatTime({ hour: reminders.water.toHour, minute: 0 })}
            </AppText>
          </View>
          <Toggle
            value={reminders.water.on}
            onValueChange={(on) =>
              void update({ ...reminders, water: { ...reminders.water, on } }, on)
            }
            accessibilityLabel="Water reminders"
          />
        </View>
        <SegmentedControl
          accessibilityLabel="How often"
          options={[
            { value: 2 as const, label: 'Every 2 h' },
            { value: 3 as const, label: 'Every 3 h' },
            { value: 4 as const, label: 'Every 4 h' },
          ]}
          value={reminders.water.everyHours}
          onChange={(everyHours) =>
            void update(
              { ...reminders, water: { ...reminders.water, everyHours } },
              reminders.water.on,
            )
          }
        />
        <View style={styles.waterTimes}>
          <Pressable
            onPress={() => setPicking({ kind: 'waterFrom' })}
            accessibilityRole="button"
            hitSlop={8}>
            <AppText variant="caption" tone="accent">
              From {formatTime({ hour: reminders.water.fromHour, minute: 0 })}
            </AppText>
          </Pressable>
          <Pressable
            onPress={() => setPicking({ kind: 'waterTo' })}
            accessibilityRole="button"
            hitSlop={8}>
            <AppText variant="caption" tone="accent">
              Until {formatTime({ hour: reminders.water.toHour, minute: 0 })}
            </AppText>
          </Pressable>
        </View>
      </Card>

      {picking ? <DateTimePicker mode="time" value={pickerValue()} onChange={onPicked} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingVertical: spacing.xs,
  },
  waterTimes: { flexDirection: 'row', justifyContent: 'space-between' },
  flex: { flex: 1 },
});
