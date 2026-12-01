import NetInfo from '@react-native-community/netinfo';
import { Alert } from 'react-native';
import { create } from 'zustand';

import { createAIClient } from '@/ai';
import { getApiKey } from '@/ai/apiKeyStore';
import { AIError, userMessage } from '@/ai/errors';
import {
  deleteMessage,
  getMessage,
  insertMessage,
  listMessagesForDate,
  listPendingMessages,
  updateMessage,
  type AssistantPayload,
  type ChatMessage,
} from '@/db/chatRepo';
import {
  cardPartsForMessage,
  deleteEntriesForMessage,
  getDailyTotals,
  saveCard,
  type DailyTotals,
} from '@/db/logRepo';
import { getLatestWeightKg, getProfile, getTargetsFor } from '@/db/profileRepo';
import { buildHistory, buildPromptContext } from '@/features/chat/buildRequest';
import { mergeMessages } from '@/features/chat/mergeMessages';
import { isStalePending, NO_KEY_ERROR, STALE_ERROR } from '@/features/chat/queuePolicy';
import { useAiKeyStore } from '@/features/apiKey/aiKeyStore';
import { combineReply } from '@/features/chat/replyText';
import { deletePhoto, readPhotoBase64 } from '@/features/photo/photos';
import {
  blankFood,
  cardTotals,
  newId,
  cardFromAnalysis,
  defaultMealType,
  isCardEmpty,
  isHighConfidence,
  type DraftCard,
} from '@/features/log/draft';
import type { MealType } from '@/ai/schema';
import { listFavourites, markFavouriteUsed, type FavouriteItem } from '@/db/favouritesRepo';
import type { NutritionTargets } from '@/features/profile/types';
import { cardFromEntries } from '@/features/today/entryDraft';
import { appToday } from '@/stores/appDay';
import { useSettingsStore } from '@/stores/settingsStore';
import type { DateKey } from '@/utils/date';

const EMPTY_TOTALS: DailyTotals = {
  kcalIn: 0,
  kcalOut: 0,
  proteinG: 0,
  carbsG: 0,
  fatG: 0,
  fiberG: 0,
  waterMl: 0,
};

/**
 * One chat per log day. `day` is the day on screen; `messages`, `totals` and `targets` belong
 * to it. Anything typed is logged to that day, so past days can be filled in or corrected.
 */
interface ChatState {
  loaded: boolean;
  day: DateKey;
  /** The user's current log day (refreshed on load / focus). */
  currentDay: DateKey;
  /** True while the user is on the current day: the screen follows it past the day change. */
  followToday: boolean;
  messages: ChatMessage[];
  /** id of the user message currently being analysed */
  thinkingFor: number | null;
  totals: DailyTotals;
  targets: NutritionTargets | null;
  load: () => Promise<void>;
  /** Show another day's chat. */
  setDay: (day: DateKey) => Promise<void>;
  /** If the user was on "today" and the day has changed (or the day-start setting), move on. */
  syncToday: () => Promise<void>;
  refreshTotals: () => Promise<void>;
  /** Sends text and/or a stored photo (from pickMealPhoto). */
  send: (text: string, photoUri?: string | null) => Promise<void>;
  retry: (userMessageId: number) => Promise<void>;
  processQueue: () => Promise<void>;
  updateCard: (assistantId: number, card: DraftCard) => void;
  saveCard: (assistantId: number) => Promise<void>;
  discardCard: (assistantId: number) => Promise<void>;
  /** Saved card → removes its log entries and makes it editable again. */
  unsaveCard: (assistantId: number) => Promise<void>;
  /** Saved card → removes its log entries and marks it discarded. */
  deleteSavedCard: (assistantId: number) => Promise<void>;
  /** Deletes a user message that failed or is waiting (e.g. repeated attempts). */
  removeMessage: (userMessageId: number) => Promise<void>;
  /** The card just discarded/deleted, so the user can undo it for a few seconds. */
  lastRemoved: { id: number; wasSaved: boolean } | null;
  undoRemove: () => Promise<void>;
  clearLastRemoved: () => void;
  /**
   * After the Today tab edits/deletes/restores an entry: make the chat card show exactly what
   * is still logged (or hide it when nothing is left), then refresh the totals.
   */
  syncCardWithEntries: (chatMessageId: number | null) => Promise<void>;
  /** Adds an empty editable card for manual entry (e.g. after a malformed AI reply). */
  addManualCard: (afterUserMessageId?: number) => Promise<void>;
  /**
   * Logs a favourite / recent food to the day on screen as a chat card. `save: true` logs it at
   * once (Favourites tab); otherwise it is an editable draft (chat quick chips).
   * Returns the card's message id.
   */
  logQuick: (
    q: { name: string; mealType: MealType | null; items: FavouriteItem[]; favouriteId?: number },
    /** `date`: the day to log to (defaults to the day on screen). */
    opts: { save: boolean; date?: DateKey },
  ) => Promise<number>;
  /** Removes a card and its message entirely, with its log entries (undo of logQuick). */
  removeTurn: (assistantId: number) => Promise<void>;
}

let queueRunning = false;
/** Messages the user explicitly retried: sent even if old. */
const forcedIds = new Set<number>();
const persistTimers = new Map<number, ReturnType<typeof setTimeout>>();

export const useChatStore = create<ChatState>((set, get) => {
  /** Adds or replaces by id, but only if it belongs to the day on screen. */
  const upsertMessage = (msg: ChatMessage) => {
    if (msg.date !== get().day) return;
    set((s) => ({ messages: mergeMessages(s.messages, [msg]) }));
  };

  const patchMessage = (id: number, patch: Partial<ChatMessage>) =>
    set((s) => ({ messages: s.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)) }));

  const onlineNow = async (): Promise<boolean> => {
    const st = await NetInfo.fetch();
    // isInternetReachable is null while unknown — only treat an explicit false as offline.
    return st.isConnected !== false && st.isInternetReachable !== false;
  };

  const loadDay = async (day: DateKey) => {
    const [messages, totals, targets] = await Promise.all([
      listMessagesForDate(day),
      getDailyTotals(day),
      getTargetsFor(day),
    ]);
    if (get().day !== day) return; // the user switched again meanwhile
    set((s) => ({
      loaded: true,
      // Keep anything added while the DB read was in flight, without duplicating it.
      messages: mergeMessages(
        messages,
        s.messages.filter((m) => m.date === day),
      ),
      totals,
      targets,
    }));
  };

  /** Runs the AI for one user message and stores the assistant reply. Never throws. */
  const analyseMessage = async (userMsg: ChatMessage): Promise<void> => {
    set({ thinkingFor: userMsg.id });
    patchMessage(userMsg.id, { error: null });
    try {
      const now = new Date();
      const date = userMsg.date;
      const [profile, weightKg, targets, totals, dayMessages, favourites] = await Promise.all([
        getProfile(),
        getLatestWeightKg(date),
        getTargetsFor(date),
        getDailyTotals(date),
        listMessagesForDate(date),
        listFavourites().catch(() => []),
      ]);
      const { history, draftOpen } = buildHistory(dayMessages, userMsg);
      let imageBase64: string | undefined;
      if (userMsg.photoUri) {
        const b64 = await readPhotoBase64(userMsg.photoUri);
        if (!b64) throw new Error('This photo is no longer on the phone. Please add it again.');
        imageBase64 = b64;
      }
      const client = await createAIClient(undefined, { forPhoto: !!imageBase64 });
      const result = await client.analyse({
        message: userMsg.text ?? '',
        imageBase64,
        history,
        context: buildPromptContext({
          now,
          logDay: date,
          currentDay: appToday(now),
          glassMl: useSettingsStore.getState().glassMl,
          favourites,
          profile,
          weightKg,
          targets,
          today: totals,
          draftOpen,
        }),
      });

      const ai = result.data;
      const card = cardFromAnalysis(ai, now);
      const hasCard = !isCardEmpty(card);
      const payload: AssistantPayload = {
        ai,
        card,
        usedModel: result.usedModel,
        latencyMs: result.latencyMs,
        photoUri: userMsg.photoUri,
      };

      await updateMessage(userMsg.id, { status: 'sent', error: null });
      patchMessage(userMsg.id, { status: 'sent', error: null });
      const reply = await insertMessage({
        role: 'assistant',
        text: combineReply(ai.reply_text, ai.clarifying_question),
        payload,
        cardState: hasCard ? 'draft' : null,
        date,
      });

      // "Actually 3 roti" → the new card replaces that day's open draft.
      if (ai.replaces_draft && hasCard) {
        const prev = [...dayMessages]
          .reverse()
          .find((m) => m.role === 'assistant' && m.cardState === 'draft' && m.id < reply.id);
        if (prev?.payload) {
          const shown = get().messages.find((m) => m.id === prev.id);
          const prevPayload = { ...(shown?.payload ?? prev.payload), supersededBy: reply.id };
          await updateMessage(prev.id, { cardState: 'discarded', payload: prevPayload });
          patchMessage(prev.id, { cardState: 'discarded', payload: prevPayload });
        }
      }

      upsertMessage(reply);

      const autoSave = useSettingsStore.getState().autoSaveHighConfidence;
      if (hasCard && autoSave && !ai.clarifying_question && isHighConfidence(card)) {
        await saveMessageCard(reply);
      }
    } catch (err) {
      const e = err instanceof AIError ? err : null;
      const offline = e?.kind === 'network';
      // No key yet: the message waits (not failed) and is sent once the user connects.
      const noKey = e?.kind === 'no_key';
      const msg = e ? userMessage(e) : err instanceof Error ? err.message : String(err);
      const status = offline || noKey ? 'pending' : 'failed';
      const error = noKey
        ? NO_KEY_ERROR
        : e?.kind === 'malformed_output'
          ? `malformed:${msg}`
          : offline
            ? 'Waiting for internet… will send automatically.'
            : msg;
      if (noKey) {
        useAiKeyStore.getState().setHasKey(false);
      } else {
        // Technical detail for Settings > Advanced (the chat shows only the friendly text).
        const parts = [msg, e?.message, e?.detail].filter((x): x is string => !!x);
        useAiKeyStore.getState().setLastError([...new Set(parts)].join('\n\n'));
      }
      console.warn('analyse failed', e?.kind, e?.detail ?? e?.message ?? err);
      await updateMessage(userMsg.id, { status, error }).catch(() => undefined);
      patchMessage(userMsg.id, { status, error });
    } finally {
      set({ thinkingFor: null });
    }
  };

  /** Writes a card's entries to its day, then marks it saved. */
  const saveMessageCard = async (m: ChatMessage): Promise<boolean> => {
    if (!m.payload) return false;
    const photoUri = m.payload.photoUri ?? null;
    const source =
      m.payload.usedModel === 'manual'
        ? 'manual'
        : m.payload.usedModel === 'favourite'
          ? 'favourite'
          : photoUri
            ? 'ai_photo'
            : 'ai_text';
    try {
      await saveCard(m.payload.card, { date: m.date, source, chatMessageId: m.id, photoUri });
      await updateMessage(m.id, { cardState: 'saved', payload: m.payload });
      patchMessage(m.id, { cardState: 'saved' });
      return true;
    } catch (err) {
      console.error('save failed', err);
      Alert.alert(
        'Could not save',
        `Nothing was logged. Please try again.\n\n${err instanceof Error ? err.message : String(err)}`,
      );
      return false;
    }
  };

  return {
    loaded: false,
    day: appToday(),
    currentDay: appToday(),
    followToday: true,
    messages: [],
    thinkingFor: null,
    totals: EMPTY_TOTALS,
    targets: null,
    lastRemoved: null,

    load: async () => {
      const currentDay = appToday();
      const day = get().followToday ? currentDay : get().day;
      set(day !== get().day ? { day, currentDay, messages: [] } : { currentDay });
      await loadDay(day);
    },

    setDay: async (day) => {
      const currentDay = appToday();
      const followToday = day === currentDay;
      if (day === get().day) {
        set({ followToday, currentDay });
        return;
      }
      set({ day, currentDay, followToday, messages: [], loaded: false });
      await loadDay(day);
    },

    syncToday: async () => {
      const today = appToday();
      if (get().currentDay !== today) set({ currentDay: today });
      if (get().followToday && get().day !== today) {
        set({ day: today, messages: [], loaded: false });
        await loadDay(today);
        return;
      }
      // Goals or entries may have changed on another screen (e.g. Settings).
      await get().refreshTotals();
    },

    refreshTotals: async () => {
      const day = get().day;
      const [totals, targets] = await Promise.all([getDailyTotals(day), getTargetsFor(day)]);
      if (get().day === day) set({ totals, targets });
    },

    send: async (text, photoUri) => {
      const trimmed = text.trim();
      if (!trimmed && !photoUri) return;
      const userMsg = await insertMessage({
        role: 'user',
        text: trimmed || null,
        photoUri: photoUri ?? null,
        status: 'pending',
        date: get().day,
      });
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
     * Sends waiting messages (from any day) one at a time, oldest first. Every user message
     * starts as "pending"; it becomes "sent" once answered, stays "pending" with a note while
     * offline, or becomes "failed". Old ones are not sent automatically. Safe to call repeatedly.
     */
    processQueue: async () => {
      if (queueRunning) return;
      queueRunning = true;
      try {
        for (;;) {
          const next = (await listPendingMessages()).find((m) => m.role === 'user');
          if (!next) break;
          if (!forcedIds.has(next.id) && isStalePending(next)) {
            await updateMessage(next.id, { status: 'failed', error: STALE_ERROR });
            patchMessage(next.id, { status: 'failed', error: STALE_ERROR });
            continue;
          }
          if (!(await getApiKey())) {
            // Nothing to send with: every waiting message shows "Connect the AI" and is sent
            // automatically once a key is saved (connect.ts calls processQueue).
            useAiKeyStore.getState().setHasKey(false);
            for (const m of await listPendingMessages()) {
              if (m.role !== 'user' || m.error === NO_KEY_ERROR) continue;
              await updateMessage(m.id, { error: NO_KEY_ERROR });
              patchMessage(m.id, { error: NO_KEY_ERROR });
            }
            break;
          }
          if (!(await onlineNow())) {
            const error = 'Waiting for internet… will send automatically.';
            await updateMessage(next.id, { error });
            patchMessage(next.id, { error });
            break;
          }
          await analyseMessage(next);
          forcedIds.delete(next.id);
          const stillPending = (await listPendingMessages()).some((m) => m.id === next.id);
          if (stillPending) break; // offline — tried again on reconnect
        }
      } finally {
        queueRunning = false;
      }
      await get().refreshTotals();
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
      if (await saveMessageCard(m)) await get().refreshTotals();
    },

    discardCard: async (id) => {
      await updateMessage(id, { cardState: 'discarded' });
      patchMessage(id, { cardState: 'discarded' });
      set({ lastRemoved: { id, wasSaved: false } });
    },

    undoRemove: async () => {
      const r = get().lastRemoved;
      set({ lastRemoved: null });
      if (!r) return;
      await updateMessage(r.id, { cardState: 'draft' });
      patchMessage(r.id, { cardState: 'draft' });
      if (r.wasSaved) await get().saveCard(r.id);
    },

    clearLastRemoved: () => set({ lastRemoved: null }),

    syncCardWithEntries: async (chatMessageId) => {
      if (chatMessageId !== null) {
        const m =
          get().messages.find((x) => x.id === chatMessageId) ?? (await getMessage(chatMessageId));
        if (m?.payload && m.cardState !== 'draft') {
          const parts = await cardPartsForMessage(chatMessageId);
          const card = cardFromEntries(parts, m.payload.card.mealType);
          const cardState = isCardEmpty(card) ? 'discarded' : 'saved';
          const payload = { ...m.payload, card: isCardEmpty(card) ? m.payload.card : card };
          await updateMessage(m.id, { cardState, payload });
          patchMessage(m.id, { cardState, payload });
        }
      }
      await get().refreshTotals();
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
      set({ lastRemoved: { id, wasSaved: true } });
      await get().refreshTotals();
    },

    removeMessage: async (id) => {
      if (get().thinkingFor === id) return;
      forcedIds.delete(id);
      const m = get().messages.find((x) => x.id === id);
      await deleteMessage(id);
      deletePhoto(m?.photoUri);
      set((s) => ({ messages: s.messages.filter((m) => m.id !== id) }));
    },

    logQuick: async (q, { save, date = get().day }) => {
      const card: DraftCard = {
        mealType: q.mealType ?? defaultMealType(),
        foods: q.items.map((it) => ({
          ...it,
          id: newId(),
          confidence: 'high',
          assumptions: null,
        })),
        exercises: [],
        weightKg: null,
        waterMl: null,
      };
      const kcal = cardTotals(card).kcal;
      const replyText = save
        ? `Logged ${q.name}, ${kcal} kcal.`
        : `${q.name}, ${kcal} kcal. Adjust if needed, then tap Save.`;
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
          reply_text: replyText,
        },
        card,
        usedModel: 'favourite',
      };
      const userMsg = await insertMessage({ role: 'user', text: `⭐ ${q.name}`, date });
      upsertMessage(userMsg);
      const reply = await insertMessage({
        role: 'assistant',
        text: replyText,
        payload,
        cardState: 'draft',
        date,
      });
      upsertMessage(reply);
      if (q.favouriteId) await markFavouriteUsed(q.favouriteId);
      if (save && (await saveMessageCard(reply))) await get().refreshTotals();
      return reply.id;
    },

    removeTurn: async (assistantId) => {
      // The turn may belong to a day that is not on screen (e.g. logged from Favourites).
      let all = get().messages;
      if (!all.some((m) => m.id === assistantId)) {
        const msg = await getMessage(assistantId);
        all = msg ? await listMessagesForDate(msg.date) : [];
      }
      const idx = all.findIndex((m) => m.id === assistantId);
      const prev = idx > 0 ? all[idx - 1] : undefined;
      await deleteEntriesForMessage(assistantId);
      await deleteMessage(assistantId);
      const drop = new Set([assistantId]);
      if (prev?.role === 'user') {
        await deleteMessage(prev.id);
        drop.add(prev.id);
      }
      set((s) => ({ messages: s.messages.filter((m) => !drop.has(m.id)) }));
      await get().refreshTotals();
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
          reply_text: 'Enter the item manually. Tap it to edit.',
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
        date: user?.date ?? get().day,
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
