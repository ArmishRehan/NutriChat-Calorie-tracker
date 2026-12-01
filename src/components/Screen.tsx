import type { ReactNode, RefObject } from 'react';
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';

interface ScreenProps {
  children: ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  /** Pinned below the scroll area (e.g. a "Continue" button); stays above the keyboard. */
  footer?: ReactNode;
  /** Lets a screen scroll itself (e.g. back to the top when opened from a link). */
  scrollRef?: RefObject<ScrollViewInstance | null>;
}

/**
 * Standard screen container: safe-area aware, themed background, optional scrolling.
 * Android 15+ is edge-to-edge, so the window no longer resizes for the keyboard —
 * KeyboardAvoidingView with "padding" handles it on both platforms.
 */
export function Screen({
  children,
  scroll = true,
  edges = ['top'],
  footer,
  scrollRef,
}: ScreenProps) {
  const { colors } = useAppTheme();
  return (
    <SafeAreaView edges={edges} style={[styles.root, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView behavior="padding" style={styles.root}>
        {scroll ? (
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag">
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.content, styles.root]}>{children}</View>
        )}
        {footer ? (
          <View style={[styles.footer, { borderTopColor: colors.border }]}>{footer}</View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.lg },
  footer: {
    padding: spacing.lg,
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
