import type { ChatTurn } from '@/ai/NutritionAI';
import type { PromptContext } from '@/ai/prompts';
import type { ChatMessage } from '@/db/chatRepo';
import type { DailyTotals } from '@/db/logRepo';
import { cardToAIJson } from '@/features/log/draft';
import { ageOn } from '@/features/profile/calc';
import type { NutritionTargets, Profile } from '@/features/profile/types';

export const HISTORY_TURNS = 6;

/**
 * The last few completed turns before `current`, oldest first. Assistant turns carry the JSON of
 * their *current* card (including user edits), so follow-ups apply to what the user sees.
 * Failed/pending messages and superseded drafts are skipped; only the same day is used.
 */
export function buildHistory(
  messages: ChatMessage[],
  current: ChatMessage,
): {
  history: ChatTurn[];
  draftOpen: boolean;
} {
  const before = messages.filter(
    (m) =>
      m.id < current.id &&
      m.date === current.date &&
      m.status === 'sent' &&
      !(m.role === 'assistant' && m.payload?.supersededBy),
  );
  const recent = before.slice(-HISTORY_TURNS);
  const history: ChatTurn[] = recent.map((m) => {
    if (m.role === 'assistant' && m.payload) {
      const state =
        m.cardState === 'saved'
          ? ' [this was SAVED to the log]'
          : m.cardState === 'discarded'
            ? ' [discarded by user]'
            : '';
      return {
        role: 'assistant',
        text: cardToAIJson(m.payload.card, m.payload.ai.reply_text + state, m.payload.ai.intent),
      };
    }
    return { role: m.role, text: m.text ?? (m.photoUri ? '(photo)' : '') };
  });
  const lastAssistant = [...recent].reverse().find((m) => m.role === 'assistant');
  return { history, draftOpen: lastAssistant?.cardState === 'draft' };
}

export function buildPromptContext(args: {
  now: Date;
  profile: Profile | null;
  weightKg: number | null;
  targets: NutritionTargets | null;
  today: DailyTotals;
  draftOpen: boolean;
}): PromptContext {
  const { now, profile, weightKg, targets, today, draftOpen } = args;
  return {
    nowText: now.toLocaleString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }),
    profile: profile
      ? {
          sex: profile.sex,
          age: ageOn(profile.dateOfBirth, now),
          heightCm: profile.heightCm,
          weightKg,
          activityLevel: profile.activityLevel,
          goal:
            profile.goal === 'maintain'
              ? 'maintain'
              : `${profile.goal} ${profile.targetRateKgPerWeek} kg/week`,
        }
      : null,
    targets: targets
      ? {
          kcal: targets.kcal,
          proteinG: targets.proteinG,
          carbsG: targets.carbsG,
          fatG: targets.fatG,
        }
      : null,
    today: {
      kcalIn: today.kcalIn,
      kcalOut: today.kcalOut,
      proteinG: today.proteinG,
      carbsG: today.carbsG,
      fatG: today.fatG,
      waterMl: today.waterMl,
    },
    draftOpen,
  };
}
