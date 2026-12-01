import { useSettingsStore } from '@/stores/settingsStore';
import { logDayFor, type DateKey } from '@/utils/date';

/** The user's current log day, honouring Settings → "New day starts at". */
export function appToday(now: Date = new Date()): DateKey {
  return logDayFor(now, useSettingsStore.getState().dayStartMinutes);
}
