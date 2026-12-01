import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { getAllSettings, setSetting } from '@/db/settingsRepo';
import type { BackupSummary } from '@/features/backup/backup';
import {
  deleteAllData,
  exportBackup,
  photoStorage,
  pickBackup,
  restoreBackup,
} from '@/features/backup/backupFiles';
import { cleanUpPhotos } from '@/features/photo/cleanup';
import { appToday } from '@/stores/appDay';
import { PHOTO_KEEP_OPTIONS, useDataPrefsStore, type PhotoKeepDays } from '@/stores/dataPrefsStore';
import { spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';
import { fromDateKey, toDateKey } from '@/utils/date';

const mb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
const when = (iso: string) =>
  fromDateKey(toDateKey(new Date(iso))).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
const describe = (s: BackupSummary) =>
  `${s.foods} food entries over ${s.days} day${s.days === 1 ? '' : 's'}, ${s.favourites} favourites, ${s.weights} weigh-ins${s.photos ? `, ${s.photos} photos` : ''}`;

export default function DataScreen() {
  const { colors } = useAppTheme();
  const photoKeepDays = useDataPrefsStore((s) => s.photoKeepDays);
  const setPhotoKeepDays = useDataPrefsStore((s) => s.setPhotoKeepDays);
  const [includePhotos, setIncludePhotos] = useState(false);
  const [busy, setBusy] = useState<'backup' | 'restore' | 'clean' | 'delete' | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [storage, setStorage] = useState({ count: 0, bytes: 0 });
  const [lastBackup, setLastBackup] = useState<string | null>(null);

  const refresh = useCallback(() => {
    try {
      setStorage(photoStorage());
    } catch {
      setStorage({ count: 0, bytes: 0 });
    }
    getAllSettings()
      .then((s) => setLastBackup(typeof s.lastBackupAt === 'string' ? s.lastBackupAt : null))
      .catch(() => undefined);
  }, []);
  useFocusEffect(refresh);

  const backup = async () => {
    setBusy('backup');
    setMessage(null);
    try {
      const s = await exportBackup(includePhotos);
      await setSetting('lastBackupAt', s.createdAt);
      setMessage({
        tone: 'success',
        text: `Backup ready: ${describe(s)}. Keep the file somewhere safe, for example Google Drive or WhatsApp to yourself.`,
      });
      refresh();
    } catch (err) {
      setMessage({ tone: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(null);
    }
  };

  const restore = async () => {
    setMessage(null);
    let picked: Awaited<ReturnType<typeof pickBackup>>;
    try {
      picked = await pickBackup();
    } catch (err) {
      setMessage({ tone: 'error', text: err instanceof Error ? err.message : String(err) });
      return;
    }
    if (!picked) return;
    const { backup: b, summary } = picked;
    Alert.alert(
      'Replace everything?',
      `This replaces all data on this phone with the backup from ${when(summary.createdAt)}: ${describe(summary)}. Your AI key stays.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore',
          style: 'destructive',
          onPress: () => {
            setBusy('restore');
            restoreBackup(b)
              .then(() => {
                setMessage({ tone: 'success', text: `Restored: ${describe(summary)}.` });
                refresh();
              })
              .catch((err: unknown) =>
                setMessage({
                  tone: 'error',
                  text: `Restore failed, nothing was changed. ${err instanceof Error ? err.message : String(err)}`,
                }),
              )
              .finally(() => setBusy(null));
          },
        },
      ],
    );
  };

  const cleanNow = async () => {
    setBusy('clean');
    try {
      const removed = await cleanUpPhotos(photoKeepDays, appToday());
      setMessage({
        tone: 'success',
        text: removed ? `Removed ${removed} old photos.` : 'Nothing to remove.',
      });
      refresh();
    } finally {
      setBusy(null);
    }
  };

  const confirmDelete = () =>
    Alert.alert(
      'Delete all your data?',
      'Every meal, weigh-in, favourite, chat and photo on this phone will be deleted. This cannot be undone. Make a backup first if you might want it back.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete everything',
          style: 'destructive',
          onPress: () =>
            Alert.alert(
              'Keep your AI key?',
              'You can keep it so you do not have to paste it again.',
              [
                { text: 'Keep key', onPress: () => void runDelete(true) },
                {
                  text: 'Remove key too',
                  style: 'destructive',
                  onPress: () => void runDelete(false),
                },
              ],
            ),
        },
      ],
    );

  const runDelete = async (keepKey: boolean) => {
    setBusy('delete');
    try {
      await deleteAllData(keepKey); // onboarding takes over when the profile is gone
    } catch (err) {
      setBusy(null);
      setMessage({ tone: 'error', text: err instanceof Error ? err.message : String(err) });
    }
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
        <AppText variant="title">Data & backup</AppText>
      </View>

      {message ? <Banner tone={message.tone}>{message.text}</Banner> : null}

      <Card>
        <AppText variant="heading">Back up</AppText>
        <AppText tone="secondary">
          Saves everything into one file you can keep anywhere. Use it to move to a new phone or
          after reinstalling. Your AI key is not included.
        </AppText>
        <View style={styles.row}>
          <View style={styles.flex}>
            <AppText>Include photos</AppText>
            <AppText variant="caption" tone="secondary">
              {storage.count} photos, {mb(storage.bytes)}
            </AppText>
          </View>
          <Switch
            value={includePhotos}
            onValueChange={setIncludePhotos}
            trackColor={{ true: colors.accent, false: colors.border }}
            accessibilityLabel="Include photos in the backup"
          />
        </View>
        <Button
          label="Create backup file"
          onPress={() => void backup()}
          loading={busy === 'backup'}
          disabled={busy !== null}
        />
        <AppText variant="caption" tone="secondary">
          {lastBackup ? `Last backup: ${when(lastBackup)}` : 'No backup yet.'} Automatic Google
          Drive backup comes with the installed app.
        </AppText>
      </Card>

      <Card>
        <AppText variant="heading">Restore</AppText>
        <AppText tone="secondary">
          Choose a NutriChat backup file. It replaces all data on this phone.
        </AppText>
        <Button
          label="Restore from a backup file"
          variant="secondary"
          onPress={() => void restore()}
          loading={busy === 'restore'}
          disabled={busy !== null}
        />
      </Card>

      <Card>
        <AppText variant="heading">Meal photos</AppText>
        <AppText tone="secondary">
          Old photos are deleted automatically to save space. Your logged food stays.
        </AppText>
        <SegmentedControl
          accessibilityLabel="Keep photos for"
          options={PHOTO_KEEP_OPTIONS.map((d) => ({
            value: d as PhotoKeepDays,
            label: d === 0 ? 'Forever' : `${d} days`,
          }))}
          value={photoKeepDays}
          onChange={(d) => void setPhotoKeepDays(d)}
        />
        <Button
          label="Clean up now"
          variant="secondary"
          onPress={() => void cleanNow()}
          loading={busy === 'clean'}
          disabled={busy !== null}
        />
      </Card>

      <Card>
        <AppText variant="heading">Delete all my data</AppText>
        <AppText tone="secondary">Removes everything from this phone and starts fresh.</AppText>
        <Button
          label="Delete all data"
          variant="danger"
          onPress={confirmDelete}
          loading={busy === 'delete'}
          disabled={busy !== null}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 },
  flex: { flex: 1 },
});
