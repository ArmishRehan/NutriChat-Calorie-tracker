import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { useSettingsStore } from '@/stores/settingsStore';
import { spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';

/** Milestone 1 placeholder. Milestone 2 replaces this with the full API-key + profile flow. */
export default function Onboarding() {
  const { colors } = useAppTheme();
  const setOnboardingComplete = useSettingsStore((s) => s.setOnboardingComplete);

  return (
    <Screen scroll={false} edges={['top', 'bottom']}>
      <View style={styles.hero}>
        <Ionicons name="leaf" size={72} color={colors.accent} />
        <AppText variant="title">Welcome to NutriChat</AppText>
        <AppText tone="secondary" style={styles.center}>
          Log meals by chatting or snapping a photo. Desi food welcome.
        </AppText>
      </View>
      <Button label="Get started" onPress={() => void setOnboardingComplete(true)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  center: { textAlign: 'center' },
});
