import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import type { MealType } from '@/ai/schema';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { TextField } from '@/components/TextField';
import { toFavouriteItem, type FavouriteItem } from '@/db/favouritesRepo';
import { estimateFavouriteItems } from '@/features/favourites/estimateItems';
import { useFavouritesStore } from '@/features/favourites/favouritesStore';
import { blankFood, newId, type DraftFood } from '@/features/log/draft';
import { FoodEditor } from '@/features/log/FoodEditor';
import { MEAL_LABEL, MEAL_ORDER } from '@/features/today/entryDraft';
import { spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';
import { fmtKcal, fmtQty } from '@/utils/format';

type MealChoice = MealType | 'any';
const MEAL_OPTIONS: { value: MealChoice; label: string }[] = [
  ...MEAL_ORDER.map((m) => ({ value: m as MealChoice, label: MEAL_LABEL[m] })),
  { value: 'any', label: 'Any' },
];

const toDraft = (i: FavouriteItem): DraftFood => ({
  ...i,
  id: newId(),
  confidence: null,
  assumptions: null,
});

/** Create a favourite from scratch, or edit one (also opened from a chat card / Today meal). */
export default function FavouriteEditScreen() {
  const { colors } = useAppTheme();
  const draft = useFavouritesStore((s) => s.draft);
  const add = useFavouritesStore((s) => s.add);
  const update = useFavouritesStore((s) => s.update);
  const editingId = draft?.id;

  const [name, setName] = useState(draft?.name ?? '');
  const [meal, setMeal] = useState<MealChoice>(draft?.mealType ?? 'any');
  const [items, setItems] = useState<DraftFood[]>(() => (draft?.items ?? []).map(toDraft));
  const [editing, setEditing] = useState<{ item: DraftFood; isNew: boolean } | null>(null);
  const [describe, setDescribe] = useState('');
  const [estimating, setEstimating] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const kcal = Math.round(items.reduce((a, i) => a + i.kcal, 0));
  const canSave = items.length > 0 && name.trim().length > 0;

  const estimate = async () => {
    if (!describe.trim()) return;
    setEstimating(true);
    setNote(null);
    try {
      const res = await estimateFavouriteItems(describe);
      if (res.items.length === 0) {
        setNote(res.note || 'No food found in that description.');
        return;
      }
      setItems((cur) => [...cur, ...res.items.map(toDraft)]);
      if (meal === 'any' && res.mealType) setMeal(res.mealType);
      if (!name.trim()) setName(describe.trim().slice(0, 40));
      setDescribe('');
      setNote('Added — tap an item to adjust it.');
    } catch (err) {
      setNote(err instanceof Error ? err.message : String(err));
    } finally {
      setEstimating(false);
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const input = {
        name: name.trim(),
        mealType: meal === 'any' ? null : meal,
        items: items.map(toFavouriteItem),
      };
      if (editingId) await update(editingId, input);
      else await add(input);
      useFavouritesStore.getState().setDraft(null);
      router.back();
    } catch (err) {
      Alert.alert('Could not save', err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Screen
        footer={
          <Button
            label={editingId ? 'Save changes' : 'Save favourite'}
            onPress={() => void save()}
            disabled={!canSave}
            loading={saving}
          />
        }>
        <View style={styles.header}>
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Back"
            hitSlop={12}>
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </Pressable>
          <AppText variant="title">{editingId ? 'Edit favourite' : 'New favourite'}</AppText>
        </View>

        <TextField
          label="Name"
          value={name}
          onChangeText={setName}
          placeholder="e.g. My usual breakfast"
          autoCapitalize="sentences"
          hint="You can type this name in the chat later, e.g. “had my usual breakfast”."
        />

        <View style={styles.gap}>
          <AppText variant="caption" tone="secondary">
            Meal
          </AppText>
          <SegmentedControl
            accessibilityLabel="Meal"
            options={MEAL_OPTIONS}
            value={meal}
            onChange={setMeal}
          />
        </View>

        <Card>
          <AppText variant="heading">Items</AppText>
          {items.length === 0 ? (
            <AppText tone="secondary">
              Describe the meal below and let the AI fill in the numbers, or add items yourself.
            </AppText>
          ) : null}
          {items.map((i) => (
            <Pressable
              key={i.id}
              onPress={() => setEditing({ item: i, isNew: false })}
              accessibilityRole="button"
              accessibilityHint="Edit or delete"
              style={styles.itemRow}>
              <View style={styles.flex}>
                <AppText>{i.name}</AppText>
                <AppText variant="caption" tone="secondary">
                  {fmtQty(i.quantity)} {i.unit}
                  {i.grams ? ` · ${Math.round(i.grams)} g` : ''}
                </AppText>
              </View>
              <AppText>{fmtKcal(i.kcal)} kcal</AppText>
              <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
            </Pressable>
          ))}
          {items.length > 0 ? (
            <View style={styles.itemRow}>
              <AppText style={[styles.flex, styles.bold]}>Total</AppText>
              <AppText style={styles.bold}>{fmtKcal(kcal)} kcal</AppText>
            </View>
          ) : null}
          <Pressable
            onPress={() => setEditing({ item: blankFood(), isNew: true })}
            accessibilityRole="button"
            style={styles.addRow}>
            <Ionicons name="add-circle-outline" size={20} color={colors.accent} />
            <AppText tone="accent">Add item manually</AppText>
          </Pressable>
        </Card>

        <Card>
          <AppText variant="heading">Describe it (AI)</AppText>
          <TextField
            label="What is in it?"
            value={describe}
            onChangeText={setDescribe}
            placeholder="2 aloo paratha with butter, 1 cup chai with sugar"
            multiline
          />
          <Button
            label="Estimate with AI"
            variant="secondary"
            onPress={() => void estimate()}
            loading={estimating}
            disabled={!describe.trim()}
          />
          {note ? (
            <AppText variant="caption" tone="secondary">
              {note}
            </AppText>
          ) : null}
        </Card>
      </Screen>

      {editing ? (
        <FoodEditor
          item={editing.item}
          isNew={editing.isNew}
          onCancel={() => setEditing(null)}
          onSave={(item) => {
            setItems((cur) =>
              editing.isNew ? [...cur, item] : cur.map((x) => (x.id === item.id ? item : x)),
            );
            setEditing(null);
          }}
          onDelete={
            editing.isNew
              ? undefined
              : () => {
                  setItems((cur) => cur.filter((x) => x.id !== editing.item.id));
                  setEditing(null);
                }
          }
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  gap: { gap: spacing.xs },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    paddingVertical: spacing.xs,
  },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 44 },
  flex: { flex: 1 },
  bold: { fontWeight: '600' },
});
