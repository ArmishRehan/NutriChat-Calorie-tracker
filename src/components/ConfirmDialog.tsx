import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';

interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  /** Shows the confirm button in muted red. */
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Themed yes/no dialog; replaces the native Alert confirmation. */
export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  destructive,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { colors } = useAppTheme();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}>
      <Pressable
        style={styles.backdrop}
        onPress={onCancel}
        accessibilityRole="button"
        accessibilityLabel="Cancel">
        <Pressable onPress={() => {}} style={[styles.card, { backgroundColor: colors.surface }]}>
          <AppText variant="heading">{title}</AppText>
          {message ? <AppText tone="secondary">{message}</AppText> : null}
          <View style={styles.actions}>
            <View style={styles.flex}>
              <Button label="Cancel" variant="secondary" size="small" onPress={onCancel} />
            </View>
            <View style={styles.flex}>
              <Button
                label={confirmLabel}
                variant={destructive ? 'subtleDanger' : 'primary'}
                size="small"
                onPress={onConfirm}
              />
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: radius.lg + 8,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  flex: { flex: 1 },
});
