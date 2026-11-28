import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { UndoBar } from '@/components/UndoBar';
import type { Favourite, RecentFood } from '@/db/favouritesRepo';
import { useChatStore } from '@/features/chat/chatStore';
import { DaySwitcher } from '@/features/day/DaySwitcher';
import { useDaySync } from '@/features/day/useDaySync';
import {
  favouriteNames,
  norm,
  RECENT_DAYS,
  useFavouritesStore,
} from '@/features/favourites/favouritesStore';
import { SaveFavouriteModal } from '@/features/favourites/SaveFavouriteModal';
import { MEAL_LABEL } from '@/features/today/entryDraft';
import { radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';
import { fmtKcal, fmtQty } from '@/utils/format';

export default function FavouritesScreen() {
  const { colors } = useAppTheme();
  useDaySync();
  const { favourites, recents, loaded, load, rename, remove } = useFavouritesStore();
  const logQuick = useChatStore((s) => s.logQuick);
  const removeTurn = useChatStore((s) => s.removeTurn);
  const [logged, setLogged] = useState<{ id: number; name: string } | null>(null);
  const [renaming, setRenaming] = useState<Favourite | null>(null);
  const [starring, setStarring] = useState<RecentFood | null>(null);

  useFocusEffect(
    useCallback(() => {
      load().catch((err: unknown) => console.error('favourites load failed', err));
    }, [load]),
  );

  const logFavourite = async (f: Favourite) => {
    const id = await logQuick(
      { name: f.name, mealType: f.mealType, items: f.items, favouriteId: f.id },
      { save: true },
    );
    setLogged({ id, name: f.name });
    void load();
  };

  const logRecent = async (r: RecentFood) => {
    const id = await logQuick({ name: r.name, mealType: null, items: [r] }, { save: true });
    setLogged({ id, name: r.name });
    void load();
  };

  const more = (f: Favourite) =>
    Alert.alert(f.name, undefined, [
      { text: 'Rename', onPress: () => setRenaming(f) },
      {
        text: 'Delete favourite',
        style: 'destructive',
        onPress: () =>
          Alert.alert('Delete this favourite?', 'Food you already logged is not affected.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete', style: 'destructive', onPress: () => void remove(f.id) },
          ]),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);

  const starred = favouriteNames(favourites);
  const dismiss = useCallback(() => setLogged(null), []);

  return (
    <View style={styles.root}>
      <Screen>
        <AppText variant="title">Favourites</AppText>
        <DaySwitcher />
        <AppText variant="caption" tone="secondary">
          Tap Log to add straight to the day shown above. Change amounts afterwards on the Today
          tab, or in the chat.
        </AppText>

        <Card>
          <AppText variant="heading">Saved</AppText>
          {loaded && favourites.length === 0 ? (
            <EmptyState
              icon="star-outline"
              title="No favourites yet"
              message="Tap ☆ on a saved card in the chat, or “Save as favourite” under a meal on Today."
            />
          ) : null}
          {favourites.map((f) => (
            <View key={f.id} style={[styles.row, { borderTopColor: colors.border }]}>
              <Pressable
                onPress={() => more(f)}
                accessibilityRole="button"
                accessibilityHint="Rename or delete"
                style={styles.flex}>
                <AppText style={styles.bold}>
                  {f.name}
                  {f.mealType ? (
                    <AppText variant="caption" tone="secondary">
                      {'  '}
                      {MEAL_LABEL[f.mealType]}
                    </AppText>
                  ) : null}
                </AppText>
                <AppText variant="caption" tone="secondary" numberOfLines={2}>
                  {f.items.map((i) => `${fmtQty(i.quantity)} ${i.unit} ${i.name}`).join(', ')}
                </AppText>
                <AppText variant="caption" tone="secondary">
                  {fmtKcal(f.kcal)} kcal
                  {f.useCount > 0 ? ` · logged ${f.useCount}×` : ''}
                </AppText>
              </Pressable>
              <LogButton onPress={() => void logFavourite(f)} label={`Log ${f.name}`} />
            </View>
          ))}
        </Card>

        <Card>
          <AppText variant="heading">Recent foods</AppText>
          <AppText variant="caption" tone="secondary">
            What you logged most in the last {RECENT_DAYS} days, with the latest amounts.
          </AppText>
          {loaded && recents.length === 0 ? (
            <AppText tone="secondary">Nothing yet — log some food first.</AppText>
          ) : null}
          {recents.map((r) => (
            <View key={norm(r.name)} style={[styles.row, { borderTopColor: colors.border }]}>
              <View style={styles.flex}>
                <AppText>{r.name}</AppText>
                <AppText variant="caption" tone="secondary">
                  {fmtQty(r.quantity)} {r.unit} · {fmtKcal(r.kcal)} kcal · {r.timesLogged}×
                </AppText>
              </View>
              {!starred.has(norm(r.name)) ? (
                <Pressable
                  onPress={() => setStarring(r)}
                  accessibilityRole="button"
                  accessibilityLabel={`Save ${r.name} as favourite`}
                  hitSlop={8}
                  style={styles.iconBtn}>
                  <Ionicons name="star-outline" size={20} color={colors.accent} />
                </Pressable>
              ) : null}
              <LogButton onPress={() => void logRecent(r)} label={`Log ${r.name}`} />
            </View>
          ))}
        </Card>
        <View style={styles.bottomSpace} />
      </Screen>

      {renaming ? (
        <RenameModal
          initial={renaming.name}
          onCancel={() => setRenaming(null)}
          onSave={(name) => {
            void rename(renaming.id, name);
            setRenaming(null);
          }}
        />
      ) : null}
      {starring ? (
        <SaveFavouriteModal items={[starring]} mealType={null} onClose={() => setStarring(null)} />
      ) : null}
      {logged ? (
        <UndoBar
          token={logged.id}
          message={`Logged ${logged.name}`}
          onUndo={() => {
            void removeTurn(logged.id);
            setLogged(null);
          }}
          onDismiss={dismiss}
        />
      ) : null}
    </View>
  );
}

function LogButton({ onPress, label }: { onPress: () => void; label: string }) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.logBtn, { backgroundColor: colors.accent }]}>
      <Ionicons name="add" size={18} color={colors.onAccent} />
      <AppText style={[styles.bold, { color: colors.onAccent }]}>Log</AppText>
    </Pressable>
  );
}

function RenameModal({
  initial,
  onSave,
  onCancel,
}: {
  initial: string;
  onSave: (name: string) => void;
  onCancel: () => void;
}) {
  const { colors } = useAppTheme();
  const [name, setName] = useState(initial);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={[styles.dialog, { backgroundColor: colors.surface }]}>
          <AppText variant="heading">Rename favourite</AppText>
          <TextField label="Name" value={name} onChangeText={setName} autoFocus />
          <View style={styles.dialogButtons}>
            <View style={styles.flex}>
              <Button label="Cancel" variant="secondary" onPress={onCancel} />
            </View>
            <View style={styles.flex}>
              <Button label="Save" onPress={() => onSave(name)} disabled={!name.trim()} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    minHeight: 56,
  },
  logBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: spacing.md,
    minHeight: 40,
    borderRadius: radius.pill,
  },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  dialog: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  dialogButtons: { flexDirection: 'row', gap: spacing.sm },
  bottomSpace: { height: 64 },
  flex: { flex: 1 },
  bold: { fontWeight: '600' },
});
