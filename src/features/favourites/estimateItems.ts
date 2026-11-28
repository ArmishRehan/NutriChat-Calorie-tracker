import { createAIClient } from '@/ai';
import { AIError, userMessage } from '@/ai/errors';
import type { MealType } from '@/ai/schema';
import { toFavouriteItem, type FavouriteItem } from '@/db/favouritesRepo';
import { buildPromptContext } from '@/features/chat/buildRequest';
import { cardFromAnalysis } from '@/features/log/draft';
import { appToday } from '@/stores/appDay';
import { useSettingsStore } from '@/stores/settingsStore';

/**
 * Asks the AI to turn a description ("2 aloo paratha, 1 cup chai") into items for a favourite.
 * Nothing is logged. Throws an Error with a user-facing message on failure.
 */
export async function estimateFavouriteItems(
  description: string,
): Promise<{ items: FavouriteItem[]; mealType: MealType | null; note: string }> {
  const now = new Date();
  const today = appToday(now);
  try {
    const client = await createAIClient();
    const res = await client.analyse({
      message:
        'The user is building a saved favourite meal (not logging it). Estimate one usual ' +
        'portion of each item; do not ask questions — state assumptions instead.\n\n' +
        description,
      history: [],
      context: buildPromptContext({
        now,
        logDay: today,
        currentDay: today,
        profile: null,
        weightKg: null,
        targets: null,
        today: { kcalIn: 0, kcalOut: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, waterMl: 0 },
        draftOpen: false,
        glassMl: useSettingsStore.getState().glassMl,
      }),
    });
    const card = cardFromAnalysis(res.data, now);
    return {
      items: card.foods.map(toFavouriteItem),
      mealType: res.data.meal_type,
      note: res.data.clarifying_question ?? res.data.reply_text,
    };
  } catch (err) {
    throw new Error(err instanceof AIError ? userMessage(err) : String(err));
  }
}
