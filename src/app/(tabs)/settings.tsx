import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { getDb } from '@/db/client';
import { getSchemaVersion } from '@/db/migrate';
import { useSettingsStore, type ThemePreference } from '@/stores/settingsStore';
import { radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export default function SettingsScreen() {
  const { colors } = useAppTheme();
  const theme = useSettingsStore((s) => s.theme);
  const setTheme = useSettingsStore((s) => s.setTheme);
  const [schemaVersion, setSchemaVersion] = useState<number | null>(null);

  useEffect(() => {
    getDb()
      .then(getSchemaVersion)
      .then(setSchemaVersion)
      .catch((err: unknown) => console.error('Failed to read schema version', err));
  }, []);

  return (
    <Screen>
      <AppText variant="title">Settings</AppText>

      <Card>
        <AppText variant="heading">Theme</AppText>
        <View
          style={[styles.segment, { backgroundColor: colors.surfaceAlt }]}
          accessibilityRole="radiogroup">
          {THEME_OPTIONS.map((opt) => {
            const selected = opt.value === theme;
            return (
              <Pressable
                key={opt.value}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={`${opt.label} theme`}
                onPress={() => void setTheme(opt.value)}
                style={[styles.segmentItem, selected && { backgroundColor: colors.accent }]}>
                <AppText style={{ color: selected ? colors.onAccent : colors.text }}>
                  {opt.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Card>
        <AppText variant="heading">About</AppText>
        <AppText tone="secondary">Database schema version: {schemaVersion ?? '…'}</AppText>
        <AppText tone="secondary">
          Profile, API key, reminders and data export arrive in later milestones.
        </AppText>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: 'row', borderRadius: radius.md, padding: spacing.xs },
  segmentItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
  },
});
