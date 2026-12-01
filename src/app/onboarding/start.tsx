import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Screen } from '@/components/Screen';
import { backupDateLabel, describeBackup } from '@/features/backup/backup';
import { pickBackup, restoreBackup } from '@/features/backup/backupFiles';
import { useSettingsStore } from '@/stores/settingsStore';
import { radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';

/**
 * "How do you want to start?" New users set up from scratch; people moving phones bring
 * their data back from a backup file. (Google sign-in will join this page later.)
 */
export default function StartChoice() {
  const { colors } = useAppTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const restore = async () => {
    setError(null);
    let picked: Awaited<ReturnType<typeof pickBackup>>;
    try {
      picked = await pickBackup();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return;
    }
    if (!picked) return;
    const { backup, summary } = picked;
    Alert.alert(
      'Restore this backup?',
      `From ${backupDateLabel(summary.createdAt)}: ${describeBackup(summary)}.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore',
          onPress: () => {
            setBusy(true);
            restoreBackup(backup)
              .then(() => {
                // A full backup includes the finished setup, so the app opens on Today by
                // itself. If it somehow didn't, carry on with the normal setup.
                if (!useSettingsStore.getState().onboardingComplete) {
                  router.push('/onboarding/api-key');
                }
              })
              .catch((err: unknown) =>
                setError(`Restore failed. ${err instanceof Error ? err.message : String(err)}`),
              )
              .finally(() => setBusy(false));
          },
        },
      ],
    );
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <Pressable
        onPress={() => router.back()}
        accessibilityRole="button"
        accessibilityLabel="Back"
        hitSlop={12}>
        <Ionicons name="arrow-back" size={24} color={colors.text} />
      </Pressable>
      <AppText variant="title">How do you want to start?</AppText>

      {error ? <Banner tone="error">{error}</Banner> : null}

      <Option
        icon="sparkles"
        title="I'm new here"
        body="Connect the AI and set your goal. Takes about 3 minutes."
        onPress={() => router.push('/onboarding/api-key')}
        disabled={busy}
      />
      <Option
        icon="cloud-download"
        title="Restore my data"
        body="Moving from another phone? Pick the NutriChat backup file you made there."
        onPress={() => void restore()}
        disabled={busy}
        loading={busy}
      />
    </Screen>
  );
}

function Option({
  icon,
  title,
  body,
  onPress,
  disabled,
  loading,
}: {
  icon: 'sparkles' | 'cloud-download';
  title: string;
  body: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
}) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${body}`}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      style={({ pressed }) => [
        styles.option,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          opacity: disabled && !loading ? 0.5 : pressed ? 0.85 : 1,
        },
      ]}>
      <View style={[styles.icon, { backgroundColor: colors.accentSoft }]}>
        <Ionicons name={icon} size={24} color={colors.accent} />
      </View>
      <View style={styles.flex}>
        <AppText variant="heading">{title}</AppText>
        <AppText variant="caption" tone="secondary">
          {body}
        </AppText>
      </View>
      {loading ? (
        <ActivityIndicator color={colors.accent} />
      ) : (
        <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 2 },
});
