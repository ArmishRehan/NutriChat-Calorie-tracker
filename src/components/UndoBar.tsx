import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';

interface UndoBarProps {
  message: string;
  onUndo: () => void;
  /** Called when the bar times out. */
  onDismiss: () => void;
  /** Changes for every new removal so the timer restarts. */
  token: string | number;
  timeoutMs?: number;
}

/** "Deleted · Undo" bar shown for a few seconds after something is removed. */
export function UndoBar({ message, onUndo, onDismiss, token, timeoutMs = 5000 }: UndoBarProps) {
  const { colors, scheme } = useAppTheme();
  // Light: a dark strip. Dark: a softly raised grey strip (an inverted light bar is too harsh).
  const dark = scheme === 'dark';
  const bar = dark ? colors.elevated : colors.text;
  const label = dark ? colors.text : colors.background;
  const action = dark ? colors.accent : colors.accentSoft;
  useEffect(() => {
    const t = setTimeout(onDismiss, timeoutMs);
    return () => clearTimeout(t);
  }, [token, timeoutMs, onDismiss]);

  return (
    <View
      style={[styles.bar, { backgroundColor: bar }]}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert">
      <AppText style={[styles.flex, { color: label }]}>{message}</AppText>
      <Pressable onPress={onUndo} accessibilityRole="button" hitSlop={12}>
        <AppText style={[styles.undo, { color: action }]}>Undo</AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    elevation: 4,
  },
  flex: { flex: 1 },
  undo: { fontWeight: '700' },
});
