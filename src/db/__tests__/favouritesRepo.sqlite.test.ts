/**
 * @jest-environment node
 */
import { createNodeDb } from '@/db/testing/nodeSqlite';

const mockDb = createNodeDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockDb }));

/* eslint-disable import/first */
import { buildContextBlock } from '@/ai/prompts';
import {
  createFavourite,
  deleteFavourite,
  listFavourites,
  listRecentFoods,
  markFavouriteUsed,
  renameFavourite,
  updateFavourite,
  type FavouriteItem,
} from '@/db/favouritesRepo';
import { saveCard } from '@/db/logRepo';
import { runMigrations } from '@/db/migrate';
import { migrations } from '@/db/migrations';
import { buildPromptContext, favouriteLine } from '@/features/chat/buildRequest';
import { blankFood, type DraftCard } from '@/features/log/draft';
/* eslint-enable import/first */

const item = (name: string, kcal: number, quantity = 1, unit = 'piece'): FavouriteItem => ({
  name,
  quantity,
  unit,
  grams: null,
  kcal,
  proteinG: 5,
  carbsG: 30,
  fatG: 10,
  fiberG: null,
  sugarG: null,
  sodiumMg: null,
});

const card = (foods: [string, number][]): DraftCard => ({
  mealType: 'breakfast',
  foods: foods.map(([name, kcal]) => ({ ...blankFood(), name, kcal })),
  exercises: [],
  weightKg: null,
  waterMl: null,
});

beforeAll(async () => {
  await runMigrations(mockDb as never, migrations);
});

describe('favourites', () => {
  it('saves a meal, lists it with totals, renames, ranks by use and deletes', async () => {
    const breakfast = await createFavourite({
      name: 'My usual breakfast',
      mealType: 'breakfast',
      items: [item('Aloo paratha', 290, 2), item('Chai', 110, 1, 'cup')],
    });
    const chai = await createFavourite({
      name: 'Chai',
      mealType: null,
      items: [item('Chai', 110)],
    });

    let favs = await listFavourites();
    const b = favs.find((f) => f.id === breakfast)!;
    expect(b.kind).toBe('meal');
    expect(b.kcal).toBe(400);
    expect(b.items.map((i) => i.name)).toEqual(['Aloo paratha', 'Chai']);
    expect(favs.find((f) => f.id === chai)!.kind).toBe('item');

    await markFavouriteUsed(chai);
    await markFavouriteUsed(chai);
    favs = await listFavourites();
    expect(favs[0]!.id).toBe(chai); // most used first
    expect(favs[0]!.useCount).toBe(2);

    await renameFavourite(breakfast, 'Sunday breakfast');
    expect((await listFavourites()).some((f) => f.name === 'Sunday breakfast')).toBe(true);

    await deleteFavourite(breakfast);
    favs = await listFavourites();
    expect(favs.map((f) => f.id)).toEqual([chai]);
    const orphans = await mockDb.getAllAsync(
      'SELECT * FROM favourite_items WHERE favourite_id = ?',
      breakfast,
    );
    expect(orphans).toHaveLength(0);
  });

  it('edits a favourite built from scratch: name, meal and items replaced, usage kept', async () => {
    const id = await createFavourite({
      name: 'Office lunch',
      mealType: null,
      items: [item('Chicken biryani', 650)],
    });
    await markFavouriteUsed(id);
    await updateFavourite(id, {
      name: 'Office lunch (half)',
      mealType: 'lunch',
      items: [item('Chicken biryani', 325, 0.5, 'plate'), item('Raita', 60, 1, 'katori')],
    });
    const f = (await listFavourites()).find((x) => x.id === id)!;
    expect(f).toMatchObject({ name: 'Office lunch (half)', mealType: 'lunch', kind: 'meal' });
    expect(f.items.map((i) => i.name)).toEqual(['Chicken biryani', 'Raita']);
    expect(f.kcal).toBe(385);
    expect(f.useCount).toBe(1);
  });

  it('refuses an empty favourite', async () => {
    await expect(createFavourite({ name: 'x', mealType: null, items: [] })).rejects.toThrow();
  });
});

describe('recent foods', () => {
  it('groups by name (case-insensitive), most logged first, with the latest values', async () => {
    await saveCard(card([['Roti', 120]]), { date: '2026-11-20', source: 'ai_text' });
    await saveCard(
      card([
        ['roti ', 125],
        ['Daal', 180],
      ]),
      { date: '2026-11-25', source: 'ai_text' },
    );
    await saveCard(card([['ROTI', 130]]), { date: '2026-11-27', source: 'ai_text' });
    await saveCard(card([['Old biryani', 600]]), { date: '2026-09-01', source: 'ai_text' });

    const recents = await listRecentFoods('2026-10-29');
    expect(recents.map((r) => r.name)).toEqual(['ROTI', 'Daal']);
    expect(recents[0]).toMatchObject({
      mealType: 'breakfast',
      kcal: 130,
      timesLogged: 3,
      lastLoggedOn: '2026-11-27',
    });
  });
});

describe('favourites in the AI context', () => {
  it('lists them so "my usual breakfast" can be matched', () => {
    const fav = {
      id: 1,
      name: 'My usual breakfast',
      kind: 'meal' as const,
      mealType: 'breakfast' as const,
      useCount: 0,
      lastUsedAt: null,
      items: [item('Aloo paratha', 580, 2)],
      kcal: 580,
    };
    expect(favouriteLine(fav)).toBe(
      '"My usual breakfast" (breakfast): 2 piece Aloo paratha (580 kcal)',
    );
    const ctx = buildPromptContext({
      now: new Date(2026, 10, 28, 9),
      logDay: '2026-11-28',
      currentDay: '2026-11-28',
      profile: null,
      weightKg: null,
      targets: null,
      today: { kcalIn: 0, kcalOut: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, waterMl: 0 },
      draftOpen: false,
      favourites: [fav],
    });
    expect(buildContextBlock(ctx)).toContain('Saved favourites:\n- "My usual breakfast"');
  });
});
