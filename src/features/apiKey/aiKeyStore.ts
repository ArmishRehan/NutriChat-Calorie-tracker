import { create } from 'zustand';

import { getApiKey } from '@/ai/apiKeyStore';

/**
 * Whether an AI key is saved (null = not checked yet) and the last technical AI error, for the
 * simple "AI: Connected" row, the Log banner and Settings > Advanced. The key itself never
 * leaves SecureStore.
 */
interface AiKeyState {
  hasKey: boolean | null;
  /** Full technical detail of the last failure (shown only under Advanced). */
  lastError: string | null;
  refresh: () => Promise<void>;
  setHasKey: (hasKey: boolean) => void;
  setLastError: (detail: string | null) => void;
}

export const useAiKeyStore = create<AiKeyState>((set) => ({
  hasKey: null,
  lastError: null,
  refresh: async () => {
    const key = await getApiKey().catch(() => null);
    set({ hasKey: !!key });
  },
  setHasKey: (hasKey) => set({ hasKey }),
  setLastError: (lastError) => set({ lastError }),
}));
