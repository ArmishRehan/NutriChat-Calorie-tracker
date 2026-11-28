import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { MealType } from '@/ai/schema';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { UndoBar } from '@/components/UndoBar';
import type { Favourite, RecentFood } from '@/db/favouritesRepo';
import { useChatStore } from '@/features/chat/chatStore';
import { useDaySync } from '@/features/day/useDaySync';
import {
  favouriteNames,
  norm,
  openFavouriteEditor,
  RECENT_DAYS,
  useFavouritesStore,
} from '@/features/favourites/favouritesStore';
import { MEAL_LABEL, MEAL_ORDER } from '@/features/today/entryDraft';
import { radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';
import { fmtKcal, fmtQty } from '@/utils/format';

type Tab = 'saved' | 'recent';
type Group = MealType | 'any';
const GROUPS: Group[] = [...MEAL_ORDER, 'any'];
const GROUP_LABEL: Record<Group, string> = { ...MEAL_LABEL, any: 'Any time' };

/** Buckets by meal in Breakfast → Lunch → Snacks → Dinner → Any time order, skipping empty ones. */
function groupBy<T>(list: T[], mealOf: (t: T) => MealType | null): [Group, T[]][] {
  const map = new Map<Group, T[]>();
  for (const t of list) {
    const g = mealOf(t) ?? 'any';
    map.set(g, [...(map.get(g) ?? []), t]);
  }
  return GROUPS.filter((g) => map.has(g)).map((g) => [g, map.get(g)!]);
}

export default function FavouritesScreen() {
  const { colors } = useAppTheme();
  useDaySync();
  const { favourites, recents, loaded, load, remove } = useFavouritesStore();
  const logQuick = useChatStore((s) => s.logQuick);
  const removeTurn = useChatStore((s) => s.removeTurn);
  // Favourites are not tied to a day: logging from here always goes to today.
  const today = useChatStore((s) => s.currentDay);
  const [tab, setTab] = useState<Tab>('saved');
  const [logged, setLogged] = useState<{ id: number; name: string } | null>(null);
  const [deleting, setDeleting] = useState<Favourite | null>(null);

  useFocusEffect(
    useCallback(() => {
      load().catch((err: unknown) => console.error('favourites load failed', err));
    }, [load]),
  );

  const logFavourite = async (f: Favourite) => {
    const id = await logQuick(
      { name: f.name, mealType: f.mealType, items: f.items, favouriteId: f.id },
      { save: true, date: today },
    );
    setLogged({ id, name: f.name });
    void load();
  };

  const logRecent = async (r: RecentFood) => {
    const id = await logQuick(
      { name: r.name, mealType: r.mealType, items: [r] },
      {
        save: true,
        date: today,
      },
    );
    setLogged({ id, name: r.name });
    void load();
  };

  const editFavourite = (f: Favourite) =>
    openFavouriteEditor(
      { id: f.id, name: f.name, mealType: f.mealType, items: f.items },
      router.push,
    );

  const starred = favouriteNames(favourites);
  const dismiss = useCallback(() => setLogged(null), []);

  return (
    <View style={styles.root}>
      <Screen>
        <View style={styles.titleRow}>
          <AppText variant="title" style={styles.flex}>
            Favourites
          </AppText>
          <Button
            label="New"
            onPress={() =>
              openFavouriteEditor({ name: '', mealType: null, items: [] }, router.push)
            }
          />
        </View>
        <SegmentedControl
          accessibilityLabel="Show"
          options={[
            { value: 'saved' as Tab, label: `My favourites (${favourites.length})` },
            { value: 'recent' as Tab, label: 'Most logged' },
          ]}
          value={tab}
          onChange={setTab}
        />

        {tab === 'saved' ? (
          <>
            {loaded && favourites.length === 0 ? (
              <EmptyState
                icon="star-outline"
                title="No favourites yet"
                message="Tap New to build a meal (describe it and the AI fills in the numbers), or tap ☆ on a saved card in the chat."
              />
            ) : null}
            {groupBy(favourites, (f) => f.mealType).map(([g, list]) => (
              <Card key={g}>
                <AppText variant="heading">{GROUP_LABEL[g]}</AppText>
                {list.map((f) => (
                  <View key={f.id} style={[styles.row, { borderTopColor: colors.border }]}>
                    <Pressable
                      onPress={() => editFavourite(f)}
                      accessibilityRole="button"
                      accessibilityHint="Edit this favourite"
                      style={styles.flex}>
                      <AppText style={styles.bold}>{f.name}</AppText>
                      <AppText variant="caption" tone="secondary" numberOfLines={2}>
                        {f.items.map((i) => `${fmtQty(i.quantity)} ${i.unit} ${i.name}`).join(', ')}
                      </AppText>
                      <AppText variant="caption" tone="secondary">
                        {fmtKcal(f.kcal)} kcal
                        {f.useCount > 0 ? ` · logged ${f.useCount}×` : ''}
                      </AppText>
                    </Pressable>
                    <Pressable
                      onPress={() => editFavourite(f)}
                      accessibilityRole="button"
                      accessibilityLabel={`Edit ${f.name}`}
                      hitSlop={4}
                      style={styles.iconBtn}>
                      <Ionicons name="pencil-outline" size={20} color={colors.textSecondary} />
                    </Pressable>
                    <Pressable
                      onPress={() => setDeleting(f)}
                      accessibilityRole="button"
                      accessibilityLabel={`Delete ${f.name}`}
                      hitSlop={4}
                      style={styles.iconBtn}>
                      <Ionicons name="trash-outline" size={20} color={colors.textSecondary} />
                    </Pressable>
                    <LogButton onPress={() => void logFavourite(f)} label={`Log ${f.name}`} />
                  </View>
                ))}
              </Card>
            ))}
          </>
        ) : (
          <>
            <AppText variant="caption" tone="secondary">
              Your most logged foods in the last {RECENT_DAYS} days, with the latest amounts, under
              the meal you last had them in.
            </AppText>
            {loaded && recents.length === 0 ? (
              <AppText tone="secondary">Nothing yet. Log some food first.</AppText>
            ) : null}
            {groupBy(recents, (r) => r.mealType).map(([g, list]) => (
              <Card key={g}>
                <AppText variant="heading">{GROUP_LABEL[g]}</AppText>
                {list.map((r) => (
                  <View key={norm(r.name)} style={[styles.row, { borderTopColor: colors.border }]}>
                    <View style={styles.flex}>
                      <AppText>{r.name}</AppText>
                      <AppText variant="caption" tone="secondary">
                        {fmtQty(r.quantity)} {r.unit} · {fmtKcal(r.kcal)} kcal · {r.timesLogged}×
                      </AppText>
                    </View>
                    {!starred.has(norm(r.name)) ? (
                      <Pressable
                        onPress={() =>
                          openFavouriteEditor(
                            { name: r.name, mealType: r.mealType, items: [r] },
                            router.push,
                          )
                        }
                        accessibilityRole="button"
                        accessibilityLabel={`Save ${r.name} as favourite`}
                        hitSlop={8}
                        style={styles.iconBtn}>
                        <Ionicons name="star-outline" size={20} color={colors.textSecondary} />
                      </Pressable>
                    ) : null}
                    <LogButton onPress={() => void logRecent(r)} label={`Log ${r.name}`} />
                  </View>
                ))}
              </Card>
            ))}
          </>
        )}
        <View style={styles.bottomSpace} />
      </Screen>

      <ConfirmDialog
        visible={deleting !== null}
        title={`Delete ${deleting?.name ?? 'favourite'}?`}
        message="Food you already logged is not affected."
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) void remove(deleting.id);
          setDeleting(null);
        }}
      />
      {logged ? (
        <UndoBar
          token={logged.id}
          message={`Logged ${logged.name} to today`}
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

const styles = StyleSheet.create({
  root: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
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
  bottomSpace: { height: 64 },
  flex: { flex: 1 },
  bold: { fontWeight: '600' },
});
