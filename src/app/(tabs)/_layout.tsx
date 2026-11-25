import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';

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
