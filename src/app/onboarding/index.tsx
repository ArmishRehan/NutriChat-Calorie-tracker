import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';

const POINTS = [
  { icon: 'chatbubble-ellipses', text: 'Type what you ate, like “2 roti with daal mash”' },
  { icon: 'camera', text: 'Or snap a photo of your plate' },
  { icon: 'lock-closed', text: 'Your data stays on this phone' },
] as const;

export default function Welcome() {
  const { colors } = useAppTheme();
  return (
    <Screen
      scroll={false}
      edges={['top', 'bottom']}
      footer={<Button label="Get started" onPress={() => router.push('/onboarding/api-key')} />}>
      <View style={styles.hero}>
        <Ionicons name="leaf" size={72} color={colors.accent} />
        <AppText variant="title">NutriChat</AppText>
        <AppText tone="secondary" style={styles.center}>
          Your AI calorie & macro tracker that understands desi food.
        </AppText>
        <View style={styles.points}>
          {POINTS.map((p) => (
            <View key={p.icon} style={styles.point}>
              <Ionicons name={p.icon} size={22} color={colors.accent} />
              <AppText style={styles.flex}>{p.text}</AppText>
            </View>
          ))}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  center: { textAlign: 'center' },
  points: { gap: spacing.md, marginTop: spacing.xl, alignSelf: 'stretch' },
  point: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  flex: { flex: 1 },
});
