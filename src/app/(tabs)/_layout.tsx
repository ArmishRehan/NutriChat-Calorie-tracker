import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { useEffect, type ComponentProps } from 'react';
import type { ColorValue } from 'react-native';

import { startOfflineQueueWatcher, useChatStore } from '@/features/chat/chatStore';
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
