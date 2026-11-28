import { create } from 'zustand';

import type { MealType } from '@/ai/schema';
import {
  createFavourite,
  deleteFavourite,
  listFavourites,
  listRecentFoods,
  renameFavourite,
  type Favourite,
  type FavouriteItem,
  type RecentFood,
} from '@/db/favouritesRepo';
import { appToday } from '@/stores/appDay';
import { addDays } from '@/utils/date';

/** Recents look back this many days. */
export const RECENT_DAYS = 30;

interface FavouritesState {
  loaded: boolean;
  favourites: Favourite[];
  recents: RecentFood[];
  load: () => Promise<void>;
  add: (f: { name: string; mealType: MealType | null; items: FavouriteItem[] }) => Promise<void>;
  rename: (id: number, name: string) => Promise<void>;
  remove: (id: number) => Promise<void>;
}

export const useFavouritesStore = create<FavouritesState>((set, get) => ({
  loaded: false,
  favourites: [],
  recents: [],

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
