import type { ChatTurn } from '@/ai/NutritionAI';
import type { PromptContext } from '@/ai/prompts';
import type { ChatMessage } from '@/db/chatRepo';
import type { Favourite } from '@/db/favouritesRepo';
import type { DailyTotals } from '@/db/logRepo';
import { visibleMessages } from '@/features/chat/chatRows';
import { cardToAIJson } from '@/features/log/draft';
import { ageOn } from '@/features/profile/calc';
import { fromDateKey, type DateKey } from '@/utils/date';
import type { NutritionTargets, Profile } from '@/features/profile/types';

export const HISTORY_TURNS = 6;
/** Keeps the prompt short: the most used favourites only. */
export const MAX_FAVOURITES_IN_PROMPT = 8;

/** "Usual breakfast (breakfast): 2 piece Paratha (520 kcal), 1 cup Chai (110 kcal)" */
export function favouriteLine(f: Favourite): string {
  const items = f.items
    .map((i) => `${i.quantity} ${i.unit} ${i.name} (${Math.round(i.kcal)} kcal)`)
    .join(', ');
  return `"${f.name}"${f.mealType ? ` (${f.mealType})` : ''}: ${items}`;
}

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
  // What the user discarded or deleted is gone from the conversation, for the AI too.
  const before = visibleMessages(messages).filter(
    (m) =>
      m.id < current.id &&
      m.date === current.date &&
      m.status === 'sent' &&
      !(m.role === 'assistant' && m.payload?.supersededBy),
  );
  const recent = before.slice(-HISTORY_TURNS);
  const lastAssistant = [...recent].reverse().find((m) => m.role === 'assistant');
  const openDraftId = lastAssistant?.cardState === 'draft' ? lastAssistant.id : null;

  const history: ChatTurn[] = recent.map((m) => {
    if (m.role === 'assistant' && m.payload) {
      // Only the open draft is sent with its items (so it can be corrected). Saved/discarded
      // cards become a one-line summary with EMPTY item lists — otherwise models tend to copy
      // the earlier items (e.g. breakfast) into the next reply.
      if (m.id === openDraftId) {
        return {
          role: 'assistant',
          text: cardToAIJson(m.payload.card, m.payload.ai.reply_text, m.payload.ai.intent),
        };
      }
      return { role: 'assistant', text: summaryJson(m) };
    }
    return { role: m.role, text: m.text ?? (m.photoUri ? '(photo)' : '') };
  });
  return { history, draftOpen: openDraftId !== null };
}

/** A previous card reduced to a sentence, in the same JSON shape the model replies with. */
function summaryJson(m: ChatMessage): string {
  const p = m.payload!;
  const c = p.card;
  const parts = [
    ...c.foods.map((f) => `${f.quantity} ${f.unit} ${f.name} (${Math.round(f.kcal)} kcal)`),
    ...c.exercises.map((e) => `${e.name} (−${Math.round(e.kcalBurned)} kcal)`),
    ...(c.weightKg !== null ? [`weight ${c.weightKg} kg`] : []),
    ...(c.waterMl !== null ? [`water ${c.waterMl} ml`] : []),
  ];
  const what = parts.length ? parts.join(', ') : 'nothing';
  const status =
    m.cardState === 'saved'
      ? `ALREADY SAVED to the log (${c.mealType}): ${what}. Do not repeat these items.`
      : m.cardState === 'discarded'
        ? `Discarded by the user (not logged): ${what}.`
        : p.ai.reply_text;
  return cardToAIJson(
    { ...c, foods: [], exercises: [], weightKg: null, waterMl: null },
    status,
    p.ai.intent,
  );
}

export function buildPromptContext(args: {
  now: Date;
  /** The day the message is logged to. */
  logDay: DateKey;
  /** The user's current log day (honours "New day starts at"). */
  currentDay: DateKey;
  glassMl?: number;
  favourites?: Favourite[];
  profile: Profile | null;
  weightKg: number | null;
  targets: NutritionTargets | null;
  today: DailyTotals;
  draftOpen: boolean;
}): PromptContext {
  const { now, logDay, currentDay, profile, weightKg, targets, today, draftOpen } = args;
  return {
    logDayText: fromDateKey(logDay).toLocaleDateString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }),
    pastDay: logDay < currentDay,
    glassMl: args.glassMl,
    favourites: args.favourites?.slice(0, MAX_FAVOURITES_IN_PROMPT).map(favouriteLine),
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
      fiberG: today.fiberG,
      waterMl: today.waterMl,
    },
    draftOpen,
  };
}
