import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { MealType } from '@/ai/schema';
import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { UndoBar } from '@/components/UndoBar';
import {
  addWaterEntry,
  deleteEntry,
  listDayEntries,
  restoreEntry,
  updateExerciseEntry,
  updateFoodEntry,
  type DayEntries,
  type EntryTable,
  type ExerciseEntry,
  type FoodEntry,
  type RawRow,
} from '@/db/logRepo';
import { toFavouriteItem } from '@/db/favouritesRepo';
import { useChatStore } from '@/features/chat/chatStore';
import { DaySwitcher } from '@/features/day/DaySwitcher';
import { useDaySync } from '@/features/day/useDaySync';
import { openFavouriteEditor } from '@/features/favourites/favouritesStore';
import { ExerciseEditor } from '@/features/log/ExerciseEditor';
import { FoodEditor } from '@/features/log/FoodEditor';
import { CalorieRing } from '@/features/today/CalorieRing';
import {
  exerciseEntryToDraft,
  foodEntryToDraft,
  groupByMeal,
  MEAL_LABEL,
  MEAL_ORDER,
} from '@/features/today/entryDraft';
import { MacroBars, ProgressBar } from '@/features/today/MacroBars';
import { useSettingsStore } from '@/stores/settingsStore';
import { spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';
import { fmtKcal, fmtQty } from '@/utils/format';
import { formatVolume, formatWeight } from '@/utils/units';

const EMPTY: DayEntries = { foods: [], exercises: [], water: [], weight: null };

type Editing = { kind: 'food'; entry: FoodEntry } | { kind: 'exercise'; entry: ExerciseEntry };
interface Removed {
  table: EntryTable;
  row: RawRow;
  chatMessageId: number | null;
  label: string;
}

export default function TodayScreen() {
  const { colors } = useAppTheme();
  useDaySync();
  const day = useChatStore((s) => s.day);
  const totals = useChatStore((s) => s.totals);
  const targets = useChatStore((s) => s.targets);
  const syncCard = useChatStore((s) => s.syncCardWithEntries);
  const units = useSettingsStore((s) => s.units);
  const glassMl = useSettingsStore((s) => s.glassMl);
  const [entries, setEntries] = useState<DayEntries>(EMPTY);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [removed, setRemoved] = useState<Removed | null>(null);

  // Reload whenever the day changes or anything is logged/edited (totals change then too).
  useEffect(() => {
    let alive = true;
    listDayEntries(day)
      .then((e) => {
        if (alive) setEntries(e);
      })
      .catch((err: unknown) => console.error('load day failed', err));
    return () => {
      alive = false;
    };
  }, [day, totals]);

  const remove = async (
    table: EntryTable,
    id: number,
    chatMessageId: number | null,
    label: string,
  ) => {
    setEditing(null);
    const row = await deleteEntry(table, id);
    if (row) setRemoved({ table, row, chatMessageId, label });
    await syncCard(chatMessageId);
  };

  const undo = async () => {
    const r = removed;
    setRemoved(null);
    if (!r) return;
    await restoreEntry(r.table, r.row);
    await syncCard(r.chatMessageId);
  };

  const dismissUndo = useCallback(() => setRemoved(null), []);

  const saveFood = async (
    entry: FoodEntry,
    f: ReturnType<typeof foodEntryToDraft>,
    meal?: MealType,
  ) => {
    setEditing(null);
    await updateFoodEntry(entry.id, { ...f, mealType: meal ?? entry.mealType });
    await syncCard(entry.chatMessageId);
  };

  const saveExercise = async (entry: ExerciseEntry, e: ReturnType<typeof exerciseEntryToDraft>) => {
    setEditing(null);
    await updateExerciseEntry(entry.id, e);
    await syncCard(entry.chatMessageId);
  };

  const addGlass = async () => {
    await addWaterEntry(day, glassMl);
    await syncCard(null);
  };

  const lastWater = entries.water[entries.water.length - 1];
  const meals = groupByMeal(entries.foods);
  const goal = targets?.kcal ?? 0;
  const waterTarget = targets?.waterMl ?? 0;
  const nothingLogged =
    entries.foods.length === 0 && entries.exercises.length === 0 && entries.water.length === 0;

  return (
    <View style={styles.root}>
      <Screen>
        <DaySwitcher />

        <Card style={styles.ringCard}>
          <CalorieRing eaten={totals.kcalIn} burned={totals.kcalOut} goal={goal} />
          <View style={styles.statsRow}>
            <Stat label="Goal" value={fmtKcal(goal)} />
            <Stat label="Eaten" value={fmtKcal(totals.kcalIn)} />
            <Stat label="Exercise" value={`+${fmtKcal(totals.kcalOut)}`} />
          </View>
        </Card>

        <Card>
          <MacroBars
            proteinG={totals.proteinG}
            carbsG={totals.carbsG}
            fatG={totals.fatG}
            fiberG={totals.fiberG}
            targets={targets}
          />
        </Card>

        {MEAL_ORDER.map((meal) => {
          const g = meals.byMeal[meal];
          return (
            <Card key={meal}>
              <View style={styles.sectionHead}>
                <AppText variant="heading" style={styles.flex}>
                  {MEAL_LABEL[meal]}
                </AppText>
                <AppText tone="secondary">{g.kcal > 0 ? `${fmtKcal(g.kcal)} kcal` : ''}</AppText>
              </View>
              {g.items.map((f) => (
                <Pressable
                  key={f.id}
                  onPress={() => setEditing({ kind: 'food', entry: f })}
                  accessibilityRole="button"
                  accessibilityHint="Edit or delete"
                  style={styles.itemRow}>
                  <View style={styles.flex}>
                    <AppText>{f.name}</AppText>
                    <AppText variant="caption" tone="secondary">
                      {fmtQty(f.quantity)} {f.unit}
                      {f.grams ? ` · ${Math.round(f.grams)} g` : ''}
                    </AppText>
                  </View>
                  <AppText>{fmtKcal(f.kcal)}</AppText>
                  <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
                </Pressable>
              ))}
              <View style={styles.mealActions}>
                <Pressable
                  onPress={() => router.navigate('/log')}
                  accessibilityRole="button"
                  accessibilityLabel={`Add to ${MEAL_LABEL[meal]}`}
                  style={styles.addRow}>
                  <Ionicons name="add-circle-outline" size={18} color={colors.accent} />
                  <AppText tone="accent">Add food</AppText>
                </Pressable>
                {g.items.length > 0 ? (
                  <Pressable
                    onPress={() =>
                      openFavouriteEditor(
                        {
                          name: `My usual ${MEAL_LABEL[meal].toLowerCase()}`,
                          mealType: meal,
                          items: g.items.map((f) => toFavouriteItem(foodEntryToDraft(f))),
                        },
                        router.push,
                      )
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`Save ${MEAL_LABEL[meal]} as a favourite`}
                    style={styles.addRow}>
                    <Ionicons name="star-outline" size={18} color={colors.accent} />
                    <AppText tone="accent">Save as favourite</AppText>
                  </Pressable>
                ) : null}
              </View>
            </Card>
          );
        })}

        <Card>
          <AppText variant="heading">Water</AppText>
          <ProgressBar
            label={formatVolume(totals.waterMl, units.volume)}
            value={totals.waterMl}
            target={waterTarget}
            unit="ml"
            color={colors.water}
          />
          <View style={styles.waterButtons}>
            <Pressable
              onPress={() => void addGlass()}
              accessibilityRole="button"
              style={[styles.waterBtn, { borderColor: colors.water }]}>
              <Ionicons name="water-outline" size={18} color={colors.water} />
              <AppText>+ 1 glass ({formatVolume(glassMl, units.volume)})</AppText>
            </Pressable>
            {lastWater ? (
              <Pressable
                onPress={() =>
                  void remove(
                    'water_entries',
                    lastWater.id,
                    lastWater.chatMessageId,
                    'Water removed',
                  )
                }
                accessibilityRole="button"
                accessibilityLabel="Remove the last water entry"
                style={[styles.waterBtn, { borderColor: colors.border }]}>
                <AppText tone="secondary">− last</AppText>
              </Pressable>
            ) : null}
          </View>
          <Pressable
            onPress={() => router.navigate('/settings')}
            accessibilityRole="button"
            accessibilityLabel="Change glass size in Settings"
            hitSlop={8}>
            <AppText variant="caption" tone="accent">
              Change glass size
            </AppText>
          </Pressable>
        </Card>

        <Card>
          <AppText variant="heading">Exercise</AppText>
          {entries.exercises.length === 0 ? (
            <AppText tone="secondary">None logged. Tell the Log tab, e.g. “walked 30 min”.</AppText>
          ) : (
            entries.exercises.map((e) => (
              <Pressable
                key={e.id}
                onPress={() => setEditing({ kind: 'exercise', entry: e })}
                accessibilityRole="button"
                accessibilityHint="Edit or delete"
                style={styles.itemRow}>
                <View style={styles.flex}>
                  <AppText>{e.name}</AppText>
                  {e.durationMin ? (
                    <AppText variant="caption" tone="secondary">
                      {fmtQty(e.durationMin)} min
                    </AppText>
                  ) : null}
                </View>
                <AppText>−{fmtKcal(e.kcalBurned)}</AppText>
                <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
              </Pressable>
            ))
          )}
        </Card>

        {entries.weight ? (
          <Card>
            <View style={styles.sectionHead}>
              <AppText variant="heading" style={styles.flex}>
                Weight
              </AppText>
              <AppText>{formatWeight(entries.weight.weightKg, units.weight)}</AppText>
              <Pressable
                onPress={() => {
                  const w = entries.weight;
                  if (w) void remove('weight_entries', w.id, w.chatMessageId, 'Weight removed');
                }}
                accessibilityRole="button"
                accessibilityLabel="Delete weight entry"
                hitSlop={12}>
                <Ionicons name="trash-outline" size={18} color={colors.danger} />
              </Pressable>
            </View>
          </Card>
        ) : null}

        {nothingLogged ? (
          <AppText tone="secondary" style={styles.hint}>
            Nothing logged on this day yet. Use the Log tab to tell NutriChat what you ate.
          </AppText>
        ) : null}
        {/* Room for the undo bar. */}
        <View style={styles.bottomSpace} />
      </Screen>

      {editing?.kind === 'food' ? (
        <FoodEditor
          item={foodEntryToDraft(editing.entry)}
          meal={editing.entry.mealType}
          onSave={(f, meal) => void saveFood(editing.entry, f, meal)}
          onCancel={() => setEditing(null)}
          onDelete={() =>
            void remove(
              'food_entries',
              editing.entry.id,
              editing.entry.chatMessageId,
              `${editing.entry.name} deleted`,
            )
          }
        />
      ) : null}
      {editing?.kind === 'exercise' ? (
        <ExerciseEditor
          item={exerciseEntryToDraft(editing.entry)}
          onSave={(e) => void saveExercise(editing.entry, e)}
          onCancel={() => setEditing(null)}
          onDelete={() =>
            void remove(
              'exercise_entries',
              editing.entry.id,
              editing.entry.chatMessageId,
              `${editing.entry.name} deleted`,
            )
          }
        />
      ) : null}

      {removed ? (
        <UndoBar
          token={String(removed.row.id)}
          message={removed.label}
          onUndo={() => void undo()}
          onDismiss={dismissUndo}
        />
      ) : null}
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <AppText style={styles.bold}>{value}</AppText>
      <AppText variant="caption" tone="secondary">
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  ringCard: { alignItems: 'center', gap: spacing.lg },
  statsRow: { flexDirection: 'row', alignSelf: 'stretch', justifyContent: 'space-around' },
  stat: { alignItems: 'center' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    minHeight: 44,
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    minHeight: 44,
  },
  mealActions: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap' },
  waterButtons: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  waterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: spacing.md,
    minHeight: 44,
  },
  hint: { textAlign: 'center' },
  bottomSpace: { height: 64 },
  flex: { flex: 1 },
  bold: { fontWeight: '600' },
});
