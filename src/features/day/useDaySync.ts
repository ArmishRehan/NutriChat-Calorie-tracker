import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';

import { useChatStore } from '@/features/chat/chatStore';

/**
 * Keeps the shown day current: loads it once, and after the day changes (or the
 * "New day starts at" setting) moves on from yesterday when the screen or app comes back.
 */
export function useDaySync(): void {
  const loaded = useChatStore((s) => s.loaded);
  const load = useChatStore((s) => s.load);
  const syncToday = useChatStore((s) => s.syncToday);

  useEffect(() => {
    if (!loaded) load().catch((err: unknown) => console.error('day load failed', err));
  }, [loaded, load]);

  useFocusEffect(
    useCallback(() => {
      void syncToday();
    }, [syncToday]),
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void syncToday();
    });
    return () => sub.remove();
  }, [syncToday]);
}
