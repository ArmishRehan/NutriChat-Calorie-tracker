import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import type { MealType } from '@/ai/schema';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { SegmentedControl } from '@/components/SegmentedControl';
import { TextField } from '@/components/TextField';
import type { CardState } from '@/db/chatRepo';
import {
  blankFood,
  cardTotals,
  type DraftCard,
  type DraftExercise,
  type DraftFood,
} from '@/features/log/draft';
import { ExerciseEditor } from '@/features/log/ExerciseEditor';
import { FoodEditor } from '@/features/log/FoodEditor';
import { radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';
import { fmtKcal, fmtMacro, fmtQty } from '@/utils/format';
import { parseDecimal } from '@/utils/units';

const MEALS: { value: MealType; label: string }[] = [
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' },
  { value: 'snack', label: 'Snack' },
];

const MEAL_LABEL: Record<MealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snacks',
};

interface LogCardProps {
  card: DraftCard;
  state: CardState;
  superseded?: boolean;
  onChange: (card: DraftCard) => void;
  onSave: () => void;
  onDiscard: () => void;
  onRestore: () => void;
  /** Saved card: take the entries out of the log and edit the card again. */
  onEditSaved?: () => void;
  /** Saved card: remove the entries from the log. */
  onDeleteSaved?: () => void;
  /** Shown on the saved badge when the entries are not on today, e.g. "Fri 27 Nov". */
  otherDayLabel?: string | null;
}

function ConfidenceDot({ level }: { level: DraftFood['confidence'] }) {
  const { colors } = useAppTheme();
  if (!level) return null;
  const color = { high: colors.accent, medium: colors.warning, low: colors.danger }[level];
  return (
    <View style={styles.conf} accessibilityLabel={`${level} confidence`}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <AppText variant="caption" tone="secondary">
        {level}
      </AppText>
    </View>
  );
}

export function LogCard({
  card,
  state,
  superseded,
  onChange,
  onSave,
  onDiscard,
  onRestore,
  onEditSaved,
  onDeleteSaved,
  otherDayLabel,
}: LogCardProps) {
  const { colors } = useAppTheme();
  const [editing, setEditing] = useState<{ item: DraftFood; isNew: boolean } | null>(null);
  const [editingEx, setEditingEx] = useState<DraftExercise | null>(null);
  const [removed, setRemoved] = useState<{ item: DraftFood; index: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const editable = state === 'draft';
  const totals = cardTotals(card);

  if (state === 'discarded') {
    return (
      <View style={[styles.collapsed, { borderColor: colors.border }]}>
        <AppText variant="caption" tone="secondary" style={styles.flex}>
          {superseded ? 'Replaced by the updated card below.' : 'Discarded — nothing was logged.'}
        </AppText>
        {!superseded ? (
          <Pressable onPress={onRestore} accessibilityRole="button" hitSlop={8}>
            <AppText variant="caption" tone="accent">
              Restore
            </AppText>
          </Pressable>
        ) : null}
      </View>
    );
  }

  const updateFood = (item: DraftFood) => {
    const exists = card.foods.some((f) => f.id === item.id);
    onChange({
      ...card,
      foods: exists ? card.foods.map((f) => (f.id === item.id ? item : f)) : [...card.foods, item],
    });
  };

  const removeFood = (item: DraftFood) => {
    const index = card.foods.findIndex((f) => f.id === item.id);
    setRemoved({ item, index });
    onChange({ ...card, foods: card.foods.filter((f) => f.id !== item.id) });
  };

  const undoRemove = () => {
    if (!removed) return;
    const foods = [...card.foods];
    foods.splice(removed.index, 0, removed.item);
    onChange({ ...card, foods });
    setRemoved(null);
  };

  const save = async () => {
    setSaving(true);
    try {
      await onSave();
    } finally {
      setSaving(false);
    }
  };

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: state === 'saved' ? colors.accent : colors.border,
        },
      ]}>
      {state === 'saved' ? (
        <View style={styles.savedBadge}>
          <Ionicons name="checkmark-circle" size={18} color={colors.accent} />
          <AppText variant="caption" tone="accent" style={styles.bold}>
            {card.foods.length > 0 ? `Saved to ${MEAL_LABEL[card.mealType]}` : 'Saved'}
            {otherDayLabel ? ` · ${otherDayLabel}` : ''}
          </AppText>
          <View style={styles.flex} />
          {onEditSaved ? (
            <Pressable
              onPress={onEditSaved}
              accessibilityRole="button"
              accessibilityLabel="Edit this saved entry"
              hitSlop={8}>
              <AppText variant="caption" tone="accent" style={styles.bold}>
                Edit
              </AppText>
            </Pressable>
          ) : null}
          {onDeleteSaved ? (
            <Pressable
              onPress={() =>
                Alert.alert('Delete these entries?', 'They will be removed from today’s log.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Delete', style: 'destructive', onPress: onDeleteSaved },
                ])
              }
              accessibilityRole="button"
              accessibilityLabel="Delete this saved entry"
              hitSlop={8}>
              <AppText variant="caption" tone="danger" style={styles.bold}>
                Delete
              </AppText>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {editable && card.foods.length > 0 ? (
        <SegmentedControl
          accessibilityLabel="Meal"
          options={MEALS}
          value={card.mealType}
          onChange={(mealType) => onChange({ ...card, mealType })}
        />
      ) : null}

      {card.foods.map((f) => (
        <Pressable
          key={f.id}
          disabled={!editable}
          onPress={() => setEditing({ item: f, isNew: false })}
          accessibilityRole="button"
          accessibilityLabel={`${f.name}, ${fmtKcal(f.kcal)} kilocalories. Tap to edit.`}
          style={[styles.item, { borderBottomColor: colors.border }]}>
          <View style={styles.itemTop}>
            <AppText style={[styles.flex, styles.bold]}>{f.name || 'Unnamed item'}</AppText>
            <AppText style={styles.bold}>{fmtKcal(f.kcal)} kcal</AppText>
            {editable ? (
              <Pressable
                onPress={() => removeFood(f)}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${f.name}`}
                hitSlop={10}>
                <Ionicons name="trash-outline" size={18} color={colors.textSecondary} />
              </Pressable>
            ) : null}
          </View>
          <View style={styles.itemMeta}>
            <AppText variant="caption" tone="secondary">
              {fmtQty(f.quantity)} {f.unit}
              {f.grams !== null ? ` · ${fmtKcal(f.grams)} g` : ''}
            </AppText>
            <ConfidenceDot level={f.confidence} />
          </View>
          <AppText variant="caption">
            <AppText variant="caption" style={{ color: colors.protein }}>
              P {fmtMacro(f.proteinG)}
            </AppText>
            {'  '}
            <AppText variant="caption" style={{ color: colors.carbs }}>
              C {fmtMacro(f.carbsG)}
            </AppText>
            {'  '}
            <AppText variant="caption" style={{ color: colors.fat }}>
              F {fmtMacro(f.fatG)}
            </AppText>
          </AppText>
          {f.assumptions ? (
            <AppText variant="caption" tone="secondary" style={styles.italic}>
              {f.assumptions}
            </AppText>
          ) : null}
        </Pressable>
      ))}

      {removed && editable ? (
        <View style={styles.undoRow}>
          <AppText variant="caption" tone="secondary" style={styles.flex}>
            Removed {removed.item.name}.
          </AppText>
          <Pressable onPress={undoRemove} accessibilityRole="button" hitSlop={8}>
            <AppText variant="caption" tone="accent" style={styles.bold}>
              Undo
            </AppText>
          </Pressable>
        </View>
      ) : null}

      {card.exercises.map((e) => (
        <Pressable
          key={e.id}
          disabled={!editable}
          onPress={() => setEditingEx(e)}
          accessibilityRole="button"
          accessibilityLabel={`${e.name}, burned ${e.kcalBurned} kilocalories. Tap to edit.`}
          style={[styles.item, { borderBottomColor: colors.border }]}>
          <View style={styles.itemTop}>
            <Ionicons name="walk" size={18} color={colors.accent} />
            <AppText style={[styles.flex, styles.bold]}>{e.name}</AppText>
            <AppText style={[styles.bold, { color: colors.accent }]}>
              −{fmtKcal(e.kcalBurned)} kcal
            </AppText>
            {editable ? (
              <Pressable
                onPress={() =>
                  onChange({ ...card, exercises: card.exercises.filter((x) => x.id !== e.id) })
                }
                accessibilityRole="button"
                accessibilityLabel={`Remove ${e.name}`}
                hitSlop={10}>
                <Ionicons name="trash-outline" size={18} color={colors.textSecondary} />
              </Pressable>
            ) : null}
          </View>
          <View style={styles.itemMeta}>
            <AppText variant="caption" tone="secondary">
              {e.durationMin !== null ? `${fmtQty(e.durationMin)} min` : ''}
              {e.intensity ? ` · ${e.intensity}` : ''}
            </AppText>
            <ConfidenceDot level={e.confidence} />
          </View>
        </Pressable>
      ))}

      {card.weightKg !== null ? (
        <View style={styles.inlineRow}>
          <Ionicons name="scale-outline" size={18} color={colors.accent} />
          <AppText style={styles.flex}>Weight</AppText>
          {editable ? (
            <View style={styles.inlineInput}>
              <TextField
                value={String(card.weightKg)}
                onChangeText={(t) => {
                  const n = parseDecimal(t);
                  if (n !== null) onChange({ ...card, weightKg: n });
                }}
                keyboardType="decimal-pad"
                suffix="kg"
                accessibilityLabel="Weight in kilograms"
              />
            </View>
          ) : (
            <AppText style={styles.bold}>{card.weightKg} kg</AppText>
          )}
        </View>
      ) : null}

      {card.waterMl !== null ? (
        <View style={styles.inlineRow}>
          <Ionicons name="water-outline" size={18} color={colors.water} />
          <AppText style={styles.flex}>Water</AppText>
          {editable ? (
            <View style={styles.inlineInput}>
              <TextField
                value={String(card.waterMl)}
                onChangeText={(t) => {
                  const n = parseDecimal(t);
                  if (n !== null) onChange({ ...card, waterMl: Math.round(n) });
                }}
                keyboardType="number-pad"
                suffix="ml"
                accessibilityLabel="Water in millilitres"
              />
            </View>
          ) : (
            <AppText style={styles.bold}>{card.waterMl} ml</AppText>
          )}
        </View>
      ) : null}

      {card.foods.length > 0 ? (
        <View style={styles.totalRow} accessibilityRole="summary">
          <AppText style={[styles.flex, styles.bold]}>Total</AppText>
          <AppText style={styles.bold}>{fmtKcal(totals.kcal)} kcal</AppText>
        </View>
      ) : null}
      {card.foods.length > 0 ? (
        <AppText variant="caption" tone="secondary">
          Protein {fmtMacro(totals.proteinG)} g · Carbs {fmtMacro(totals.carbsG)} g · Fat{' '}
          {fmtMacro(totals.fatG)} g
        </AppText>
      ) : null}

      {editable ? (
        <>
          <Pressable
            onPress={() => setEditing({ item: blankFood(), isNew: true })}
            accessibilityRole="button"
            style={styles.addRow}>
            <Ionicons name="add-circle-outline" size={20} color={colors.accent} />
            <AppText tone="accent">Add item manually</AppText>
          </Pressable>
          <View style={styles.actions}>
            <View style={styles.flex}>
              <Button label="Discard" variant="secondary" onPress={onDiscard} />
            </View>
            <View style={styles.flex2}>
              <Button
                label="Save"
                onPress={() => void save()}
                loading={saving}
                disabled={
                  card.foods.length === 0 &&
                  card.exercises.length === 0 &&
                  card.weightKg === null &&
                  card.waterMl === null
                }
              />
            </View>
          </View>
        </>
      ) : null}

      {editing ? (
        <FoodEditor
          item={editing.item}
          isNew={editing.isNew}
          onCancel={() => setEditing(null)}
          onSave={(item) => {
            updateFood(item);
            setEditing(null);
          }}
        />
      ) : null}
      {editingEx ? (
        <ExerciseEditor
          item={editingEx}
          onCancel={() => setEditingEx(null)}
          onSave={(item) => {
            onChange({
              ...card,
              exercises: card.exercises.map((x) => (x.id === item.id ? item : x)),
            });
            setEditingEx(null);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  collapsed: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderStyle: 'dashed',
    borderRadius: radius.md,
    padding: spacing.sm,
    gap: spacing.sm,
  },
  savedBadge: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  item: { gap: 2, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  itemMeta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  conf: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  inlineInput: { width: 130 },
  totalRow: { flexDirection: 'row', alignItems: 'center', paddingTop: spacing.xs },
  undoRow: { flexDirection: 'row', alignItems: 'center' },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
  },
  actions: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  flex2: { flex: 2 },
  bold: { fontWeight: '600' },
  italic: { fontStyle: 'italic' },
});
