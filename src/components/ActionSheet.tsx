import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef, type ComponentProps } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';

export interface ActionSheetOption {
  label: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
}

interface ActionSheetProps {
  visible: boolean;
  title: string;
  message?: string;
  options: ActionSheetOption[];
  onClose: () => void;
}

/** Themed bottom sheet with a few choices; replaces the native Alert menu. */
export function ActionSheet({ visible, title, message, options, onClose }: ActionSheetProps) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  // iOS cannot present another screen (camera, gallery) while this modal is still closing,
  // so the chosen action waits for onDismiss there.
  const pending = useRef<(() => void) | null>(null);
  const choose = (o: ActionSheetOption) => {
    onClose();
    if (Platform.OS === 'ios') pending.current = o.onPress;
    else o.onPress();
  };
  const onDismiss = () => {
    const run = pending.current;
    pending.current = null;
    run?.();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
      onDismiss={onDismiss}>
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close">
        <Pressable
          // Swallows taps so pressing the sheet itself does not close it.
          onPress={() => {}}
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, paddingBottom: insets.bottom + spacing.lg },
          ]}>
          <View style={[styles.handle, { backgroundColor: colors.border }]} />
          <AppText variant="heading">{title}</AppText>
          {message ? (
            <AppText variant="caption" tone="secondary">
              {message}
            </AppText>
          ) : null}
          <View style={styles.options}>
            {options.map((o) => (
              <Pressable
                key={o.label}
                onPress={() => choose(o)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.option,
                  { backgroundColor: colors.surfaceAlt, opacity: pressed ? 0.7 : 1 },
                ]}>
                <Ionicons name={o.icon} size={22} color={colors.accent} />
                <AppText>{o.label}</AppText>
              </Pressable>
            ))}
          </View>
          <Pressable onPress={onClose} accessibilityRole="button" style={styles.cancel}>
            <AppText tone="secondary" style={styles.bold}>
              Cancel
            </AppText>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    borderTopLeftRadius: radius.lg + 8,
    borderTopRightRadius: radius.lg + 8,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: spacing.sm },
  options: { gap: spacing.sm, marginTop: spacing.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
  },
  cancel: { alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  bold: { fontWeight: '600' },
});
