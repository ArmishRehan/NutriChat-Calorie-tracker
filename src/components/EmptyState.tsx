import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';

interface EmptyStateProps {
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  message?: string;
}

export function EmptyState({ icon, title, message }: EmptyStateProps) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.root} accessible accessibilityLabel={`${title}. ${message ?? ''}`}>
      <Ionicons name={icon} size={48} color={colors.accent} />
      <AppText variant="heading" style={styles.center}>
        {title}
      </AppText>
      {message ? (
        <AppText tone="secondary" style={styles.center}>
          {message}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxl },
  center: { textAlign: 'center' },
});
