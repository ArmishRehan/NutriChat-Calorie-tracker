import { useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { MealType } from '@/ai/schema';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { TextField } from '@/components/TextField';
import type { FavouriteItem } from '@/db/favouritesRepo';
import { useFavouritesStore } from '@/features/favourites/favouritesStore';
import { MEAL_LABEL } from '@/features/today/entryDraft';
import { radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';
import { fmtKcal, fmtQty } from '@/utils/format';

interface SaveFavouriteModalProps {
  items: FavouriteItem[];
  mealType: MealType | null;
  onClose: () => void;
}

/** Names and saves one item or a whole meal as a favourite. */
export function SaveFavouriteModal({ items, mealType, onClose }: SaveFavouriteModalProps) {
  const { colors } = useAppTheme();
  const add = useFavouritesStore((s) => s.add);
  const single = items.length === 1;
  const [name, setName] = useState(
    single
      ? (items[0]?.name ?? '')
      : `My usual ${mealType ? MEAL_LABEL[mealType].toLowerCase() : 'meal'}`,
  );
  const [saving, setSaving] = useState(false);
  const kcal = Math.round(items.reduce((a, i) => a + i.kcal, 0));

  const save = async () => {
    setSaving(true);
    try {
      await add({ name: name.trim() || (items[0]?.name ?? 'Favourite'), mealType, items });
      onClose();
    } catch (err) {
      Alert.alert('Could not save', err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} transparent>
      <View style={styles.backdrop}>
        <SafeAreaView
          edges={['bottom']}
          style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <View style={styles.header}>
            <AppText variant="heading">
              {single ? 'Save as favourite' : 'Save meal as favourite'}
            </AppText>
            <Pressable onPress={onClose} accessibilityRole="button" hitSlop={12}>
              <AppText tone="accent">Cancel</AppText>
            </Pressable>
          </View>
          <TextField
            label="Name"
            value={name}
            onChangeText={setName}
            autoCapitalize="sentences"
            hint="You can also type this name in the chat, e.g. “had my usual breakfast”."
          />
          <View style={styles.items}>
            {items.map((i, idx) => (
              <View key={`${i.name}-${idx}`} style={styles.itemRow}>
                <AppText style={styles.flex}>
                  {fmtQty(i.quantity)} {i.unit} {i.name}
                </AppText>
                <AppText tone="secondary">{fmtKcal(i.kcal)} kcal</AppText>
              </View>
            ))}
            <View style={styles.itemRow}>
              <AppText style={[styles.flex, styles.bold]}>Total</AppText>
              <AppText style={styles.bold}>{fmtKcal(kcal)} kcal</AppText>
            </View>
          </View>
          <Button label="Save favourite" onPress={() => void save()} loading={saving} />
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  items: { gap: spacing.xs },
  itemRow: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1 },
  bold: { fontWeight: '600' },
});
