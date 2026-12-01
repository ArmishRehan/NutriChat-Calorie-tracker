import Ionicons from '@expo/vector-icons/Ionicons';
import * as Notifications from 'expo-notifications';
import { router, Tabs } from 'expo-router';
import { useEffect, type ComponentProps } from 'react';
import { AppState, type ColorValue } from 'react-native';

import { startOfflineQueueWatcher, useChatStore } from '@/features/chat/chatStore';
import { useGoogleStore } from '@/features/google/googleStore';
import { cleanUpPhotos } from '@/features/photo/cleanup';
import { applyReminders, initNotifications } from '@/features/reminders/reminders';
import { appToday } from '@/stores/appDay';
import { useDataPrefsStore } from '@/stores/dataPrefsStore';
import { useAppTheme } from '@/theme/useAppTheme';

type IconName = ComponentProps<typeof Ionicons>['name'];
type TabIconProps = { color: ColorValue; size: number };

function TabIcon({ name, color, size }: TabIconProps & { name: IconName }) {
  return <Ionicons name={name} color={typeof color === 'string' ? color : undefined} size={size} />;
}

const iconFor = (name: IconName) =>
  function TabBarIcon(props: TabIconProps) {
    return <TabIcon name={name} {...props} />;
  };

export default function TabLayout() {
  const { colors } = useAppTheme();

  // Load chat history and send anything still queued from offline use; resend on reconnect.
  useEffect(() => {
    const chat = useChatStore.getState();
    chat
      .load()
      .then(() => useChatStore.getState().processQueue())
      .catch((err: unknown) => console.error('chat startup failed', err));
    return startOfflineQueueWatcher();
  }, []);

  // Reminders and photo clean-up (Milestone 8). Re-applying reminders on start keeps them
  // right after a restore or reinstall.
  useEffect(() => {
    initNotifications();
    const prefs = useDataPrefsStore.getState();
    prefs
      .hydrate()
      .then(async () => {
        const { reminders, photoKeepDays } = useDataPrefsStore.getState();
        const perm = await Notifications.getPermissionsAsync();
        if (perm.granted) await applyReminders(reminders);
        const removed = await cleanUpPhotos(photoKeepDays, appToday());
        if (removed) console.log(`photo clean-up: removed ${removed}`);
      })
      .catch((err: unknown) => console.warn('startup housekeeping failed', err));

    // Tapping a reminder opens the right tab.
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const open = r.notification.request.content.data?.open;
      router.navigate(open === 'progress' ? '/progress' : '/log');
    });
    return () => sub.remove();
  }, []);

  // Google Drive: reconnect the account, then back up once a day (on start and whenever the
  // app comes back to the front).
  useEffect(() => {
    const google = useGoogleStore.getState();
    if (!google.available) return;
    google
      .hydrate()
      .then(() => useGoogleStore.getState().autoBackupIfDue())
      .catch((err: unknown) => console.warn('Google startup failed', err));
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void useGoogleStore.getState().autoBackupIfDue();
    });
    return () => sub.remove();
  }, []);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Today', tabBarIcon: iconFor('today') }} />
      <Tabs.Screen name="log" options={{ title: 'Log', tabBarIcon: iconFor('chatbubbles') }} />
      <Tabs.Screen
        name="favourites"
        options={{ title: 'Favourites', tabBarIcon: iconFor('star') }}
      />
      <Tabs.Screen
        name="progress"
        options={{ title: 'Progress', tabBarIcon: iconFor('stats-chart') }}
      />
      <Tabs.Screen
        name="settings"
        options={{ title: 'Settings', tabBarIcon: iconFor('settings') }}
      />
    </Tabs>
  );
}
