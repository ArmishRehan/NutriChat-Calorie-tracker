import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { TextField } from '@/components/TextField';
import type { DraftExercise } from '@/features/log/draft';
import { radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';
import { parseDecimal } from '@/utils/units';

interface ExerciseEditorProps {
  item: DraftExercise;
  onSave: (item: DraftExercise) => void;
  onCancel: () => void;
  /** Shows a Delete button. */
  onDelete?: () => void;
}

/** Edit an exercise line. Changing duration scales kcal burned proportionally. */
export function ExerciseEditor({ item, onSave, onCancel, onDelete }: ExerciseEditorProps) {
  const { colors } = useAppTheme();
  const [name, setName] = useState(item.name);
  const [duration, setDuration] = useState(
    item.durationMin === null ? '' : String(item.durationMin),
  );
  const [kcal, setKcal] = useState(String(item.kcalBurned));
  const [error, setError] = useState<string | null>(null);

  const onDuration = (t: string) => {
    setDuration(t);
    const d = parseDecimal(t);
    if (d !== null && d > 0 && item.durationMin) {
      setKcal(String(Math.round((item.kcalBurned * d) / item.durationMin)));
    }
  };

  const save = () => {
    const k = parseDecimal(kcal);
    if (!name.trim()) return setError('Enter a name.');
    if (k === null || k < 0) return setError('Calories burned must be a number ≥ 0.');
    const d = duration.trim() === '' ? null : parseDecimal(duration);
    onSave({ ...item, name: name.trim(), durationMin: d, kcalBurned: Math.round(k) });
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onCancel} transparent>
      <View style={styles.backdrop}>
        <SafeAreaView
          edges={['bottom']}
          style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <View style={styles.content}>
            <View style={styles.header}>
              <AppText variant="heading">Edit exercise</AppText>
              <Pressable
                onPress={onCancel}
                accessibilityRole="button"
                accessibilityLabel="Close"
                hitSlop={12}>
                <AppText tone="accent">Cancel</AppText>
              </Pressable>
            </View>
            <TextField label="Activity" value={name} onChangeText={setName} />
            <View style={styles.row}>
              <TextField
                flex
                label="Duration"
                value={duration}
                onChangeText={onDuration}
                keyboardType="decimal-pad"
                suffix="min"
              />
              <TextField
                flex
                label="Burned"
                value={kcal}
                onChangeText={setKcal}
                keyboardType="number-pad"
                suffix="kcal"
              />
            </View>
            {error ? <AppText tone="danger">{error}</AppText> : null}
            <Button label="Done" onPress={save} />
            {onDelete ? <Button label="Delete" variant="danger" onPress={onDelete} /> : null}
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  content: { padding: spacing.lg, gap: spacing.md },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { flexDirection: 'row', gap: spacing.sm },
});
