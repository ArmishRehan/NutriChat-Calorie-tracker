import { DarkTheme, DefaultTheme, Stack, ThemeProvider, type Theme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AppText } from '@/components/AppText';
import { getDb } from '@/db/client';
import { useAiKeyStore } from '@/features/apiKey/aiKeyStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

function useBootstrap(): { ready: boolean; error: string | null } {
  const hydrate = useSettingsStore((s) => s.hydrate);
  const [state, setState] = useState<{ ready: boolean; error: string | null }>({
    ready: false,
    error: null,
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await getDb(); // opens + migrates
        await hydrate();
        await useAiKeyStore.getState().refresh();
        if (!cancelled) setState({ ready: true, error: null });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error('Bootstrap failed', err);
        if (!cancelled) setState({ ready: true, error: msg });
      } finally {
        SplashScreen.hideAsync().catch(() => undefined);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrate]);

  return state;
}

export default function RootLayout() {
  const { ready, error } = useBootstrap();
  const onboardingComplete = useSettingsStore((s) => s.onboardingComplete);
  const { scheme, colors } = useAppTheme();

  // The window behind every screen follows the theme, so dark mode has no light flashes during
  // screen transitions or while the keyboard opens.
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.background).catch(() => undefined);
  }, [colors.background]);

  const navTheme = useMemo<Theme>(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.accent,
        background: colors.background,
        card: colors.surface,
        text: colors.text,
        border: colors.border,
      },
    };
  }, [scheme, colors]);

  if (!ready) return null; // splash screen is still visible

  if (error) {
    return (
      <View style={[styles.error, { backgroundColor: colors.background }]}>
        <AppText variant="heading">NutriChat couldn’t start</AppText>
        <AppText tone="danger">{error}</AppText>
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={styles.root}>
      <ThemeProvider value={navTheme}>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Protected guard={onboardingComplete}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="edit-profile" />
            <Stack.Screen name="favourite-edit" />
            <Stack.Screen name="connect-ai" options={{ presentation: 'modal' }} />
            {/* Listed here so "Delete all data" leaves them and returns to the welcome pages. */}
            <Stack.Screen name="data" />
            <Stack.Screen name="reminders" />
          </Stack.Protected>
          <Stack.Protected guard={!onboardingComplete}>
            <Stack.Screen name="onboarding" />
          </Stack.Protected>
        </Stack>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  error: { flex: 1, justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
});
