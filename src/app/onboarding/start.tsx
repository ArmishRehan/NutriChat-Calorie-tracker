import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Screen } from '@/components/Screen';
import { backupDateLabel, describeBackup } from '@/features/backup/backup';
import { pickBackup, restoreBackup } from '@/features/backup/backupFiles';
import { signInErrorMessage } from '@/features/google/googleAccount';
import { confirmDriveRestore } from '@/features/google/GoogleBackupCard';
import { useGoogleStore } from '@/features/google/googleStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';

/**
 * "How do you want to start?" New users set up from scratch; people moving phones bring
 * their data back from Google Drive or a backup file.
 */
export default function StartChoice() {
  const { colors } = useAppTheme();
  const [busy, setBusy] = useState<'google' | 'file' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const googleAvailable = useGoogleStore((s) => s.available);

  /** After a restore the app opens on Today by itself; if setup is still missing, do it. */
  const afterRestore = () => {
    if (!useSettingsStore.getState().onboardingComplete) router.push('/onboarding/api-key');
  };

  const continueWithGoogle = async () => {
    setError(null);
    setBusy('google');
    try {
      const google = useGoogleStore.getState();
      const account = await google.signIn();
      if (!account) return;
      const found = await google.findBackup();
      if (!found) {
        router.push('/onboarding/api-key'); // new here: backups start once setup is done
        return;
      }
      confirmDriveRestore(
        found,
        (r) => {
          if (r.ok) afterRestore();
          else setError(r.error);
        },
        { label: 'Start fresh', onPress: () => router.push('/onboarding/api-key') },
      );
    } catch (err) {
      setError(signInErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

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
            setBusy('file');
            restoreBackup(backup)
              .then(afterRestore)
              .catch((err: unknown) =>
                setError(`Restore failed. ${err instanceof Error ? err.message : String(err)}`),
              )
              .finally(() => setBusy(null));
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

      {googleAvailable ? (
        <Option
          icon="logo-google"
          title="Continue with Google"
          body="Brings back your data from Google Drive, and backs up every day from now on."
          onPress={() => void continueWithGoogle()}
          disabled={busy !== null}
          loading={busy === 'google'}
        />
      ) : null}
      <Option
        icon="sparkles"
        title="I'm new here"
        body="Connect the AI and set your goal. Takes about 3 minutes."
        onPress={() => router.push('/onboarding/api-key')}
        disabled={busy !== null}
      />
      <Option
        icon="cloud-download"
        title="Restore from a file"
        body="Moving from another phone? Pick the NutriChat backup file you made there."
        onPress={() => void restore()}
        disabled={busy !== null}
        loading={busy === 'file'}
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
  icon: 'sparkles' | 'cloud-download' | 'logo-google';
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
