import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { MealType } from '@/ai/schema';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { SegmentedControl } from '@/components/SegmentedControl';
import { TextField } from '@/components/TextField';
import { editFood, type DraftFood } from '@/features/log/draft';
import { MEAL_LABEL, MEAL_ORDER } from '@/features/today/entryDraft';
import { radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';
import { parseDecimal } from '@/utils/units';

type NumField =
  'quantity' | 'grams' | 'kcal' | 'proteinG' | 'carbsG' | 'fatG' | 'fiberG' | 'sugarG' | 'sodiumMg';
type Strings = Record<NumField, string> & { name: string; unit: string };

const toStr = (n: number | null) => (n === null ? '' : String(n));

/** The typed values as numbers; blanks fall back to `base` for amounts and 0 / null otherwise. */
function fromStrings(base: DraftFood, v: Strings): DraftFood {
  const num = (s: string) => parseDecimal(s);
  const opt = (s: string) => (s.trim() === '' ? null : num(s));
  return {
    ...base,
    quantity: num(v.quantity) ?? base.quantity,
    grams: opt(v.grams),
    kcal: num(v.kcal) ?? 0,
    proteinG: num(v.proteinG) ?? 0,
    carbsG: num(v.carbsG) ?? 0,
    fatG: num(v.fatG) ?? 0,
    fiberG: opt(v.fiberG),
    sugarG: opt(v.sugarG),
    sodiumMg: opt(v.sodiumMg),
  };
}

function toStrings(f: DraftFood): Strings {
  return {
    name: f.name,
    unit: f.unit,
    quantity: toStr(f.quantity),
    grams: toStr(f.grams),
    kcal: toStr(f.kcal),
    proteinG: toStr(f.proteinG),
    carbsG: toStr(f.carbsG),
    fatG: toStr(f.fatG),
    fiberG: toStr(f.fiberG),
    sugarG: toStr(f.sugarG),
    sodiumMg: toStr(f.sodiumMg),
  };
}

interface FoodEditorProps {
  item: DraftFood;
  isNew?: boolean;
  onSave: (item: DraftFood, meal?: MealType) => void;
  onCancel: () => void;
  /** Shows a meal picker (Today tab: move an item to another meal). */
  meal?: MealType;
  /** Shows a Delete button. */
  onDelete?: () => void;
}

/**
 * Edit one food line. With "Scale nutrition" on, changing quantity or grams rescales every
 * nutrient proportionally from a fixed base (no compounding rounding). The base is the values
 * the editor opened with, or the user's own numbers once they type a nutrient by hand.
 * New items start empty, so there is nothing to scale and the toggle is hidden.
 */
export function FoodEditor({ item, isNew, onSave, onCancel, meal, onDelete }: FoodEditorProps) {
  const { colors } = useAppTheme();
  const [base, setBase] = useState(item);
  /** A nutrient was typed by hand since the base was taken. */
  const [edited, setEdited] = useState(false);
  const [v, setV] = useState<Strings>(() => toStrings(item));
  const [scale, setScale] = useState(!isNew);
  const [error, setError] = useState<string | null>(null);
  const [mealType, setMealType] = useState(meal);

  const setAmount = (field: 'quantity' | 'grams', text: string) => {
    const n = parseDecimal(text);
    if (scale && n !== null && n > 0) {
      let from = base;
      if (edited) {
        from = fromStrings(base, v);
        setBase(from);
        setEdited(false);
      }
      const scaled = editFood(from, { [field]: n });
      setV({ ...toStrings(scaled), name: v.name, unit: v.unit, [field]: text });
    } else {
      setV({ ...v, [field]: text });
    }
  };

  const save = () => {
    const num = (s: string) => parseDecimal(s);
    const required: NumField[] = ['quantity', 'kcal', 'proteinG', 'carbsG', 'fatG'];
    if (!v.name.trim()) return setError('Enter a name.');
    for (const f of required) {
      const n = num(v[f]);
      if (n === null || n < 0)
        return setError('Quantity, calories and macros must be numbers ≥ 0.');
    }
    const values = fromStrings(base, v);
    onSave(
      {
        // Keeps the AI's confidence/assumptions so the user still sees what it assumed.
        ...values,
        name: v.name.trim(),
        unit: v.unit.trim() || 'serving',
        quantity: num(v.quantity) ?? 1,
        kcal: Math.round(values.kcal),
      },
      mealType,
    );
  };

  const field = (key: NumField, label: string, suffix: string, flex = true) => (
    <TextField
      flex={flex}
      label={label}
      value={v[key]}
      onChangeText={(t) => {
        if (key === 'quantity' || key === 'grams') return setAmount(key, t);
        setV({ ...v, [key]: t });
        setEdited(true);
      }}
      keyboardType="decimal-pad"
      suffix={suffix}
    />
  );

  return (
    <Modal visible animationType="slide" onRequestClose={onCancel} transparent>
      <View style={styles.backdrop}>
        <SafeAreaView
          edges={['bottom']}
          style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.header}>
              <AppText variant="heading">{isNew ? 'Add item' : 'Edit item'}</AppText>
              <Pressable
                onPress={onCancel}
                accessibilityRole="button"
                accessibilityLabel="Close"
                hitSlop={12}>
                <AppText tone="accent">Cancel</AppText>
              </Pressable>
            </View>
            {mealType ? (
              <SegmentedControl
                accessibilityLabel="Meal"
                options={MEAL_ORDER.map((m) => ({ value: m, label: MEAL_LABEL[m] }))}
                value={mealType}
                onChange={setMealType}
              />
            ) : null}
            <TextField
              label="Name"
              value={v.name}
              onChangeText={(name) => setV({ ...v, name })}
              autoCapitalize="sentences"
            />
            <View style={styles.row}>
              {field('quantity', 'Quantity', '')}
              <TextField
                flex
                label="Unit"
                value={v.unit}
                onChangeText={(unit) => setV({ ...v, unit })}
                autoCapitalize="none"
              />
              {field('grams', 'Weight', 'g')}
            </View>
            {!isNew ? (
              <View style={styles.switchRow}>
                <AppText variant="caption" tone="secondary" style={styles.flex}>
                  Scale nutrition with quantity / weight
                </AppText>
                <Switch
                  value={scale}
                  onValueChange={setScale}
                  trackColor={{ true: colors.accent, false: colors.border }}
                  thumbColor={colors.surface}
                  ios_backgroundColor={colors.border}
                  accessibilityLabel="Scale nutrition with quantity or weight"
                />
              </View>
            ) : null}
            {field('kcal', 'Calories', 'kcal', false)}
            <View style={styles.row}>
              {field('proteinG', 'Protein', 'g')}
              {field('carbsG', 'Carbs', 'g')}
              {field('fatG', 'Fat', 'g')}
            </View>
            <View style={styles.row}>
              {field('fiberG', 'Fibre', 'g')}
              {field('sugarG', 'Sugar', 'g')}
              {field('sodiumMg', 'Sodium', 'mg')}
            </View>
            {base.assumptions ? (
              <AppText variant="caption" tone="secondary">
                AI assumed: {base.assumptions}
              </AppText>
            ) : null}
            {error ? <AppText tone="danger">{error}</AppText> : null}
            <View style={styles.actions}>
              {onDelete ? (
                <View style={styles.flex}>
                  <Button label="Delete" variant="subtleDanger" size="small" onPress={onDelete} />
                </View>
              ) : null}
              <View style={styles.flex}>
                <Button label={isNew ? 'Add' : 'Done'} size="small" onPress={save} />
              </View>
            </View>
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, maxHeight: '92%' },
  content: { padding: spacing.lg, gap: spacing.md },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { flexDirection: 'row', gap: spacing.sm },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  actions: { flexDirection: 'row', gap: spacing.sm, paddingTop: spacing.xs },
  flex: { flex: 1 },
});
