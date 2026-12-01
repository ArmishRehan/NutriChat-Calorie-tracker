import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Toggle } from '@/components/Toggle';
import { describeBackup } from '@/features/backup/backup';
import { signInErrorMessage } from '@/features/google/googleAccount';
import { useGoogleStore, type DriveBackupFound } from '@/features/google/googleStore';
import { spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';

/** "1 Dec 2026, 9:14 AM" */
export const backupTimeLabel = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

const errText = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** Confirms, then restores a backup found in Drive. Shared with onboarding. */
export function confirmDriveRestore(
  found: DriveBackupFound,
  onDone: (result: { ok: true } | { ok: false; error: string }) => void,
  cancel: { label: string; onPress: () => void } = { label: 'Cancel', onPress: () => undefined },
): void {
  Alert.alert(
    'Restore from Google Drive?',
    `Backup from ${backupTimeLabel(found.file.modifiedTime)}: ${describeBackup(found.summary)}. This replaces what is on this phone.`,
    [
      { text: cancel.label, style: 'cancel', onPress: cancel.onPress },
      {
        text: 'Restore',
        onPress: () => {
          useGoogleStore
            .getState()
            .restore(found)
            .then(() => onDone({ ok: true }))
            .catch((err: unknown) =>
              onDone({ ok: false, error: `Restore failed. ${errText(err)}` }),
            );
        },
      },
    ],
  );
}

export function GoogleBackupCard() {
  const { colors } = useAppTheme();
  const g = useGoogleStore();
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  if (!g.available) {
    return (
      <Card>
        <AppText variant="heading">Google account</AppText>
        <AppText tone="secondary">
          Sign in with Google works in the installed NutriChat app. Here in Expo Go, use backup
          files below.
        </AppText>
      </Card>
    );
  }

  const signIn = async () => {
    setMessage(null);
    try {
      const account = await g.signIn();
      if (!account) return;
      await useGoogleStore.getState().autoBackupIfDue();
      const conflict = useGoogleStore.getState().conflictAt;
      setMessage(
        conflict
          ? null
          : { tone: 'success', text: `Connected. Your data now backs up to Google Drive daily.` },
      );
    } catch (err) {
      setMessage({ tone: 'error', text: signInErrorMessage(err) });
    }
  };

  const backUp = async () => {
    setMessage(null);
    try {
      const f = await g.backupNow();
      setMessage({ tone: 'success', text: `Backed up at ${backupTimeLabel(f.modifiedTime)}.` });
    } catch (err) {
      setMessage({ tone: 'error', text: errText(err) });
    }
  };

  const confirmBackUp = () => {
    if (!g.conflictAt) return void backUp();
    Alert.alert(
      'Replace the backup in Drive?',
      `Your Drive has a backup from ${backupTimeLabel(g.conflictAt)} that this phone did not make. Backing up now replaces it with what is on this phone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Replace', style: 'destructive', onPress: () => void backUp() },
      ],
    );
  };

  const restore = async () => {
    setMessage(null);
    try {
      const found = await g.findBackup();
      if (!found) {
        setMessage({
          tone: 'error',
          text: 'There is no NutriChat backup in this Google account yet.',
        });
        return;
      }
      confirmDriveRestore(found, (r) =>
        setMessage(
          r.ok
            ? { tone: 'success', text: `Restored: ${describeBackup(found.summary)}.` }
            : { tone: 'error', text: r.error },
        ),
      );
    } catch (err) {
      setMessage({ tone: 'error', text: errText(err) });
    }
  };

  const signOut = () =>
    Alert.alert('Sign out of Google?', 'Automatic backups stop. Your backup stays in Drive.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', onPress: () => void g.signOut().catch(() => undefined) },
    ]);

  return (
    <Card>
      <AppText variant="heading">Google account</AppText>
      {message ? <Banner tone={message.tone}>{message.text}</Banner> : null}

      {!g.account ? (
        <>
          <AppText tone="secondary">
            Back up to your Google Drive every day, and get everything back on a new phone.
          </AppText>
          <Button
            label="Sign in with Google"
            onPress={() => void signIn()}
            loading={g.busy === 'signin'}
          />
        </>
      ) : (
        <>
          <View style={styles.account}>
            <Ionicons name="logo-google" size={20} color={colors.accent} />
            <View style={styles.flex}>
              <AppText>{g.account.email}</AppText>
              <AppText variant="caption" tone="secondary">
                {g.busy === 'backup'
                  ? 'Backing up…'
                  : g.lastBackupAt
                    ? `Last backup ${backupTimeLabel(g.lastBackupAt)}`
                    : 'Not backed up yet'}
              </AppText>
            </View>
          </View>

          {g.conflictAt ? (
            <Banner tone="warning">
              {`Your Drive has a backup from ${backupTimeLabel(g.conflictAt)} that this phone did not make. Restore it, or back up now to replace it. Daily backups are paused until then.`}
            </Banner>
          ) : null}

          <View style={styles.row}>
            <AppText style={styles.flex}>Back up daily</AppText>
            <Toggle
              value={g.autoBackup}
              onValueChange={(on) => void g.setAutoBackup(on)}
              accessibilityLabel="Back up daily"
            />
          </View>
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText>Include photos</AppText>
              <AppText variant="caption" tone="secondary">
                Bigger backups. Uses more data.
              </AppText>
            </View>
            <Toggle
              value={g.includePhotos}
              onValueChange={(on) => void g.setIncludePhotos(on)}
              accessibilityLabel="Include photos in Google Drive backups"
            />
          </View>

          <Button
            label="Back up now"
            onPress={confirmBackUp}
            loading={g.busy === 'backup'}
            disabled={g.busy !== null}
          />
          <Button
            label="Restore from Google Drive"
            variant="secondary"
            onPress={() => void restore()}
            loading={g.busy === 'restore'}
            disabled={g.busy !== null}
          />
          <Pressable
            onPress={signOut}
            accessibilityRole="button"
            hitSlop={8}
            style={styles.signOut}>
            <AppText tone="secondary">Sign out</AppText>
          </Pressable>
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  account: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 },
  signOut: { alignItems: 'center', paddingVertical: spacing.xs },
  flex: { flex: 1 },
});
