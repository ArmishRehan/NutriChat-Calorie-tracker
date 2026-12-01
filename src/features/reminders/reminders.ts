import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { plannedNotifications, type ReminderSettings } from '@/features/reminders/reminderConfig';

const CHANNEL_ID = 'reminders';

/** Show reminders even while the app is open (quietly). Call once at startup. */
export function initNotifications(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  // Android 13+ only shows the permission prompt once a channel exists.
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Reminders',
    importance: AndroidImportance.DEFAULT,
  });
}

/** Asks for notification permission if needed. Returns whether reminders can be shown. */
export async function ensureNotificationPermission(): Promise<boolean> {
  await ensureChannel();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

/**
 * Replaces all scheduled reminders with the ones these settings ask for. Daily reminders
 * may arrive a few minutes late (Android batches them to save battery); that is fine here
 * and avoids the "exact alarm" permission.
 */
export async function applyReminders(s: ReminderSettings): Promise<number> {
  await Notifications.cancelAllScheduledNotificationsAsync();
  const planned = plannedNotifications(s);
  if (planned.length === 0) return 0;
  await ensureChannel();
  for (const p of planned) {
    await Notifications.scheduleNotificationAsync({
      identifier: p.id,
      content: {
        title: p.title,
        body: p.body,
        data: { open: p.id === 'weighIn' ? 'progress' : 'log' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: p.hour,
        minute: p.minute,
        channelId: CHANNEL_ID,
      },
    });
  }
  return planned.length;
}

export async function cancelAllReminders(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
}
