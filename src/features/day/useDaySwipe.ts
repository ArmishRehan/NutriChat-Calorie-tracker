import { usePanGesture } from 'react-native-gesture-handler';

import { useChatStore } from '@/features/chat/chatStore';
import { addDays } from '@/utils/date';

/** How far (points) or how fast (points/s) a horizontal swipe must go to change the day. */
const MIN_DISTANCE = 60;
const MIN_VELOCITY = 500;

/**
 * Horizontal swipe between days: right → previous day, left → next day (never past today).
 * Only activates on a clearly sideways drag, so vertical scrolling and taps still work.
 */
export function useDaySwipe() {
  const day = useChatStore((s) => s.day);
  const today = useChatStore((s) => s.currentDay);
  const setDay = useChatStore((s) => s.setDay);

  return usePanGesture({
    runOnJS: true,
    activeOffsetX: [-24, 24],
    failOffsetY: [-16, 16],
    onDeactivate: (e) => {
      if (e.canceled) return;
      const far = Math.abs(e.translationX) >= MIN_DISTANCE;
      const fast = Math.abs(e.velocityX) >= MIN_VELOCITY;
      if (!far && !fast) return;
      if (e.translationX > 0) void setDay(addDays(day, -1));
      else if (day < today) void setDay(addDays(day, 1));
    },
  });
}
