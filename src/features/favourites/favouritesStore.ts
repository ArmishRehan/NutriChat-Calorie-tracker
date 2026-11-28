import { create } from 'zustand';

import {
  createFavourite,
  deleteFavourite,
  listFavourites,
  listRecentFoods,
  renameFavourite,
  updateFavourite,
  type Favourite,
  type FavouriteInput,
  type RecentFood,
} from '@/db/favouritesRepo';
import { appToday } from '@/stores/appDay';
import { addDays } from '@/utils/date';

/** Recents look back this many days. */
export const RECENT_DAYS = 30;

/** What the favourite editor screen opens with (new, from a card/meal, or an existing one). */
export interface FavouriteDraft extends FavouriteInput {
  id?: number;
}

interface FavouritesState {
  loaded: boolean;
  /** Set before navigating to /favourite-edit. */
  draft: FavouriteDraft | null;
  setDraft: (d: FavouriteDraft | null) => void;
  update: (id: number, f: FavouriteInput) => Promise<void>;
  favourites: Favourite[];
  recents: RecentFood[];
  load: () => Promise<void>;
  add: (f: FavouriteInput) => Promise<void>;
  rename: (id: number, name: string) => Promise<void>;
  remove: (id: number) => Promise<void>;
}

export const useFavouritesStore = create<FavouritesState>((set, get) => ({
  loaded: false,
  favourites: [],
  recents: [],
  draft: null,

  setDraft: (draft) => set({ draft }),

  update: async (id, f) => {
    await updateFavourite(id, f);
    await get().load();
  },

  load: async () => {
    const [favourites, recents] = await Promise.all([
      listFavourites(),
      listRecentFoods(addDays(appToday(), -RECENT_DAYS)),
    ]);
    set({ loaded: true, favourites, recents });
  },

  add: async (f) => {
    await createFavourite(f);
    await get().load();
  },

  rename: async (id, name) => {
    if (!name.trim()) return;
    await renameFavourite(id, name);
    await get().load();
  },

  remove: async (id) => {
    await deleteFavourite(id);
    await get().load();
  },
}));

/** Lower-cased names that are already a single-item favourite (to avoid duplicate chips). */
export function favouriteNames(favs: Favourite[]): Set<string> {
  return new Set(favs.flatMap((f) => [f.name, ...f.items.map((i) => i.name)]).map(norm));
}

export const norm = (s: string): string => s.trim().toLowerCase();

/** Opens the favourite editor screen with the given starting point. */
export function openFavouriteEditor(
  draft: FavouriteDraft,
  push: (path: '/favourite-edit') => void,
) {
  useFavouritesStore.getState().setDraft(draft);
  push('/favourite-edit');
}
