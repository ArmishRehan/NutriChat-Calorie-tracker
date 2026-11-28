import { createAIClient } from '@/ai';
import { AIError, userMessage } from '@/ai/errors';
import { buildPromptContext } from '@/features/chat/buildRequest';
import type { WeeklyReport } from '@/features/progress/report';
import { appToday } from '@/stores/appDay';
import { plainDashes } from '@/utils/format';

/** One AI request: 2–3 friendly, practical tips from the week's numbers. Nothing is logged. */
export async function weeklyTips(r: WeeklyReport): Promise<string> {
  const now = new Date();
  const today = appToday(now);
  const facts = [
    `Week ${r.from} to ${r.to}. Logged ${r.daysLogged}/7 days, on target ${r.daysOnTarget}.`,
    `Average eaten ${r.avgKcal} kcal vs goal ${r.avgGoal} kcal` +
      (r.prevAvgKcal !== null ? ` (previous week ${r.prevAvgKcal}).` : '.'),
    `Protein average ${r.avgProteinG} g vs target ${r.proteinTarget} g (hit on ${r.proteinDaysHit} days).`,
    `Exercise ${r.exerciseKcal} kcal total. Water average ${r.avgWaterMl} ml.`,
    r.weightChangeKg !== null
      ? `Weight trend change ${r.weightChangeKg} kg.`
      : 'Not weighed twice.',
  ].join('\n');
  try {
    const client = await createAIClient();
    const res = await client.analyse({
      message:
        'This is a question, not a log: set intent "question" and empty item lists. Based on my ' +
        'week below, give 2–3 short, specific, encouraging tips in reply_text (Pakistani food ' +
        'swaps welcome, no medical advice, no em dashes):\n' +
        facts,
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
      }),
    });
    return plainDashes(res.data.reply_text);
  } catch (err) {
    throw new Error(err instanceof AIError ? userMessage(err) : String(err));
  }
}
