import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { CompanyLogo } from '@/components/CompanyLogo';
import { Screen } from '@/components/Screen';
import { INTRO_SLIDES } from '@/features/onboarding/introSlides';
import { spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';

/** Swipeable intro: what the app does, then on to "How do you want to start?". */
export default function Welcome() {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const list = useRef<FlatList<(typeof INTRO_SLIDES)[number]>>(null);
  const [index, setIndex] = useState(0);
  const last = index === INTRO_SLIDES.length - 1;

  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) =>
    setIndex(Math.round(e.nativeEvent.contentOffset.x / width));

  const start = () => router.push('/onboarding/start');
  const next = () => {
    if (last) return start();
    list.current?.scrollToIndex({ index: index + 1 });
    setIndex(index + 1);
  };

  return (
    <Screen
      scroll={false}
      edges={['top', 'bottom']}
      footer={
        <>
          <View
            style={styles.dots}
            accessibilityLabel={`Page ${index + 1} of ${INTRO_SLIDES.length}`}>
            {INTRO_SLIDES.map((s, i) => (
              <View
                key={s.key}
                style={[
                  styles.dot,
                  { backgroundColor: i === index ? colors.accent : colors.border },
                  i === index && styles.dotActive,
                ]}
              />
            ))}
          </View>
          <Button label={last ? 'Get started' : 'Next'} onPress={next} />
        </>
      }>
      <View style={styles.top}>
        {last ? null : (
          <Pressable onPress={start} accessibilityRole="button" hitSlop={12}>
            <AppText tone="secondary">Skip</AppText>
          </Pressable>
        )}
      </View>
      <FlatList
        ref={list}
        data={INTRO_SLIDES}
        keyExtractor={(s) => s.key}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScrollEnd}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        style={[styles.list, { width }]}
        renderItem={({ item }) => (
          <View style={[styles.slide, { width }]}>
            <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}>
              <Ionicons name={item.icon} size={56} color={colors.accent} />
            </View>
            <AppText variant="title" style={styles.center}>
              {item.title}
            </AppText>
            <AppText tone="secondary" style={styles.center}>
              {item.body}
            </AppText>
            {'byline' in item ? (
              <View style={styles.byline}>
                <CompanyLogo width={140} />
              </View>
            ) : null}
          </View>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { minHeight: 24, alignItems: 'flex-end' },
  // The screen has side padding; the pager spans the full width so pages line up.
  list: { flex: 1, marginHorizontal: -spacing.lg },
  slide: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
  },
  badge: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  center: { textAlign: 'center' },
  byline: { marginTop: spacing.lg },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xs },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotActive: { width: 20 },
});
