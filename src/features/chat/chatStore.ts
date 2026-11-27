import NetInfo from '@react-native-community/netinfo';
import { Alert } from 'react-native';
import { create } from 'zustand';

import { createAIClient } from '@/ai';
import { AIError, userMessage } from '@/ai/errors';
import {
  deleteMessage,
  insertMessage,
  listPendingMessages,
  listRecentMessages,
  updateMessage,
  type AssistantPayload,
  type ChatMessage,
} from '@/db/chatRepo';
import { deleteEntriesForMessage, getDailyTotals, saveCard, type DailyTotals } from '@/db/logRepo';
import { getLatestWeightKg, getProfile, getTargetsFor } from '@/db/profileRepo';
import { mergeMessages } from '@/features/chat/mergeMessages';
import {
  isStalePending,
  replyDateFor,
  saveDateFor,
  STALE_ERROR,
} from '@/features/chat/queuePolicy';
import { buildHistory, buildPromptContext } from '@/features/chat/buildRequest';
import {
  blankFood,
  cardFromAnalysis,
  defaultMealType,
  isCardEmpty,
  isHighConfidence,
  type DraftCard,
} from '@/features/log/draft';
import type { NutritionTargets } from '@/features/profile/types';
import { useSettingsStore } from '@/stores/settingsStore';
import { toDateKey } from '@/utils/date';

const EMPTY_TOTALS: DailyTotals = {
  kcalIn: 0,
  kcalOut: 0,
  proteinG: 0,
  carbsG: 0,
  fatG: 0,
  fiberG: 0,
  waterMl: 0,
};

interface ChatState {
  loaded: boolean;
  messages: ChatMessage[];
  /** id of the user message currently being analysed */
  thinkingFor: number | null;
  today: DailyTotals;
  targets: NutritionTargets | null;
  load: () => Promise<void>;
  refreshTotals: () => Promise<void>;
  send: (text: string) => Promise<void>;
  retry: (userMessageId: number) => Promise<void>;
  processQueue: () => Promise<void>;
  updateCard: (assistantId: number, card: DraftCard) => void;
  saveCard: (assistantId: number) => Promise<void>;
  discardCard: (assistantId: number) => Promise<void>;
  restoreCard: (assistantId: number) => Promise<void>;
  /** Saved card → removes its log entries and makes it editable again. */
  unsaveCard: (assistantId: number) => Promise<void>;
  /** Saved card → removes its log entries and marks it discarded. */
  deleteSavedCard: (assistantId: number) => Promise<void>;
  /** Deletes a user message that failed or is waiting (e.g. repeated attempts). */
  removeMessage: (userMessageId: number) => Promise<void>;
  /** Adds an empty editable card for manual entry (e.g. after a malformed AI reply). */
  addManualCard: (afterUserMessageId?: number) => Promise<void>;
}

let queueRunning = false;
/** Messages the user explicitly retried: sent even if old. */
const forcedIds = new Set<number>();
const persistTimers = new Map<number, ReturnType<typeof setTimeout>>();

export const useChatStore = create<ChatState>((set, get) => {
  /** Adds or replaces by id — a message can arrive twice (e.g. load() racing with send()). */
  const upsertMessage = (msg: ChatMessage) =>
    set((s) => ({ messages: mergeMessages(s.messages, [msg]) }));

  const patchMessage = (id: number, patch: Partial<ChatMessage>) =>
    set((s) => ({ messages: s.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)) }));

  const onlineNow = async (): Promise<boolean> => {
    const st = await NetInfo.fetch();
    // isInternetReachable is null while unknown — only treat an explicit false as offline.
    return st.isConnected !== false && st.isInternetReachable !== false;
  };

  /** Runs the AI for one user message and appends the assistant reply. Never throws. */
  const analyseMessage = async (userMsg: ChatMessage): Promise<void> => {
    set({ thinkingFor: userMsg.id });
    patchMessage(userMsg.id, { error: null });
    try {
      const now = new Date();
      const date = replyDateFor(userMsg, now);
      const [profile, weightKg, targets, today] = await Promise.all([
        getProfile(),
        getLatestWeightKg(date),
        getTargetsFor(date),
        getDailyTotals(date),
      ]);
      const { history, draftOpen } = buildHistory(get().messages, userMsg);
      const client = await createAIClient();
      const result = await client.analyse({
        message: userMsg.text ?? '',
        history,
        context: buildPromptContext({ now, profile, weightKg, targets, today, draftOpen }),
      });

      const ai = result.data;
      const card = cardFromAnalysis(ai, now);
      const hasCard = !isCardEmpty(card);
      const payload: AssistantPayload = {
        ai,
        card,
        usedModel: result.usedModel,
        latencyMs: result.latencyMs,
      };

      await updateMessage(userMsg.id, { status: 'sent', error: null });
      const reply = await insertMessage({
        role: 'assistant',
        text: ai.clarifying_question
          ? `${ai.reply_text}\n\n${ai.clarifying_question}`
          : ai.reply_text,
        payload,
        cardState: hasCard ? 'draft' : null,
        date,
      });

      // "Actually 3 roti" → the new card replaces the open draft.
      if (ai.replaces_draft && hasCard) {
        const prev = [...get().messages]
          .reverse()
          .find((m) => m.role === 'assistant' && m.cardState === 'draft' && m.id < reply.id);
        if (prev?.payload) {
          const prevPayload = { ...prev.payload, supersededBy: reply.id };
          await updateMessage(prev.id, { cardState: 'discarded', payload: prevPayload });
          patchMessage(prev.id, { cardState: 'discarded', payload: prevPayload });
        }
      }

      upsertMessage(reply);

      const autoSave = useSettingsStore.getState().autoSaveHighConfidence;
      if (hasCard && autoSave && !ai.clarifying_question && isHighConfidence(card)) {
        await get().saveCard(reply.id);
      }
    } catch (err) {
      const e = err instanceof AIError ? err : null;
      const offline = e?.kind === 'network';
      const msg = e ? userMessage(e) : err instanceof Error ? err.message : String(err);
      const status = offline ? 'pending' : 'failed';
      const error =
        e?.kind === 'malformed_output'
          ? `malformed:${msg}`
          : offline
            ? 'Waiting for internet… will send automatically.'
            : msg;
      console.warn('analyse failed', e?.kind, e?.detail ?? e?.message ?? err);
      await updateMessage(userMsg.id, { status, error }).catch(() => undefined);
      patchMessage(userMsg.id, { status, error });
    } finally {
      set({ thinkingFor: null });
    }
  };

  return {
    loaded: false,
    messages: [],
    thinkingFor: null,
    today: EMPTY_TOTALS,
    targets: null,

    load: async () => {
      const [messages, today, targets] = await Promise.all([
        listRecentMessages(),
        getDailyTotals(toDateKey()),
        getTargetsFor(),
      ]);
      // Keep anything added while the DB read was in flight, without duplicating it.
      set((s) => ({ loaded: true, messages: mergeMessages(messages, s.messages), today, targets }));
    },

    refreshTotals: async () => {
      const [today, targets] = await Promise.all([getDailyTotals(toDateKey()), getTargetsFor()]);
      set({ today, targets });
    },

    send: async (text) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const userMsg = await insertMessage({ role: 'user', text: trimmed, status: 'pending' });
      upsertMessage(userMsg);
      await get().processQueue();
    },

    retry: async (id) => {
      const m = get().messages.find((x) => x.id === id);
      if (!m) return;
      forcedIds.add(id);
      await updateMessage(id, { status: 'pending', error: null });
      patchMessage(id, { status: 'pending', error: null });
      await get().processQueue();
    },

    /**
     * Sends waiting messages one at a time, oldest first. Every user message starts as
     * "pending" (= awaiting a reply); it becomes "sent" once answered, stays "pending" with an
     * error note while offline, or becomes "failed". Safe to call repeatedly.
     */
    processQueue: async () => {
      if (queueRunning) return;
      queueRunning = true;
      try {
        for (;;) {
          const next = get().messages.find((m) => m.role === 'user' && m.status === 'pending');
          if (!next) break;
          if (!forcedIds.has(next.id) && isStalePending(next)) {
            await updateMessage(next.id, { status: 'failed', error: STALE_ERROR });
            patchMessage(next.id, { status: 'failed', error: STALE_ERROR });
            continue;
          }
          if (!(await onlineNow())) {
            const error = 'Waiting for internet… will send automatically.';
            await updateMessage(next.id, { error });
            patchMessage(next.id, { error });
            break;
          }
          await analyseMessage(next);
          forcedIds.delete(next.id);
          if (get().messages.find((m) => m.id === next.id)?.status === 'pending') break; // still offline
        }
      } finally {
        queueRunning = false;
      }
    },

    updateCard: (id, card) => {
      const m = get().messages.find((x) => x.id === id);
      if (!m?.payload) return;
      const payload = { ...m.payload, card };
      patchMessage(id, { payload });
      // Debounce DB writes while the user is typing in the editor.
      clearTimeout(persistTimers.get(id));
      persistTimers.set(
        id,
        setTimeout(() => {
          persistTimers.delete(id);
          updateMessage(id, { payload }).catch((err: unknown) => console.warn('persist card', err));
        }, 400),
      );
    },

    saveCard: async (id) => {
      const m = get().messages.find((x) => x.id === id);
      if (!m?.payload || m.cardState !== 'draft') return;
      clearTimeout(persistTimers.get(id));
      const date = saveDateFor(m);
      const source = m.payload.usedModel === 'manual' ? 'manual' : 'ai_text';
      try {
        await saveCard(m.payload.card, { date, source, chatMessageId: id });
        await updateMessage(id, { cardState: 'saved', payload: m.payload, date });
        patchMessage(id, { cardState: 'saved', date });
      } catch (err) {
        console.error('save failed', err);
        Alert.alert(
          'Could not save',
          `Nothing was logged. Please try again.

${err instanceof Error ? err.message : String(err)}`,
        );
        return;
      }
      await get().refreshTotals();
    },

    discardCard: async (id) => {
      await updateMessage(id, { cardState: 'discarded' });
      patchMessage(id, { cardState: 'discarded' });
    },

    unsaveCard: async (id) => {
      await deleteEntriesForMessage(id);
      await updateMessage(id, { cardState: 'draft' });
      patchMessage(id, { cardState: 'draft' });
      await get().refreshTotals();
    },

    deleteSavedCard: async (id) => {
      await deleteEntriesForMessage(id);
      await updateMessage(id, { cardState: 'discarded' });
      patchMessage(id, { cardState: 'discarded' });
      await get().refreshTotals();
    },

    removeMessage: async (id) => {
      if (get().thinkingFor === id) return;
      forcedIds.delete(id);
      await deleteMessage(id);
      set((s) => ({ messages: s.messages.filter((m) => m.id !== id) }));
    },

    restoreCard: async (id) => {
      await updateMessage(id, { cardState: 'draft' });
      patchMessage(id, { cardState: 'draft' });
    },

    addManualCard: async (afterUserMessageId) => {
      const user = get().messages.find((m) => m.id === afterUserMessageId);
      const food = { ...blankFood(), name: user?.text?.slice(0, 60) ?? '' };
      const card: DraftCard = {
        mealType: defaultMealType(),
        foods: [food],
        exercises: [],
        weightKg: null,
        waterMl: null,
      };
      const payload: AssistantPayload = {
        ai: {
          intent: 'log_food',
          meal_type: card.mealType,
          replaces_draft: false,
          food_items: [],
          exercise_items: [],
          weight_kg: null,
          water_ml: null,
          clarifying_question: null,
          reply_text: 'Enter the item manually — tap it to edit.',
        },
        card,
        usedModel: 'manual',
      };
      if (afterUserMessageId) {
        await updateMessage(afterUserMessageId, { status: 'sent', error: null });
        patchMessage(afterUserMessageId, { status: 'sent', error: null });
      }
      const reply = await insertMessage({
        role: 'assistant',
        text: payload.ai.reply_text,
        payload,
        cardState: 'draft',
        date: user?.date,
      });
      upsertMessage(reply);
    },
  };
});

/** Re-send queued messages whenever connectivity comes back. Call once at startup. */
export function startOfflineQueueWatcher(): () => void {
  let wasOnline = true;
  return NetInfo.addEventListener((state) => {
    const online = state.isConnected !== false && state.isInternetReachable !== false;
    if (online && !wasOnline) void useChatStore.getState().processQueue();
    wasOnline = online;
  });
}

/** For startup: anything left pending from a previous session is retried when online. */
export async function hasPendingMessages(): Promise<boolean> {
  return (await listPendingMessages()).length > 0;
}
