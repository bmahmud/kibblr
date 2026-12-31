import { describe, expect, it } from 'vitest';

import { feedingsToday, isNewProduct, lastPortion, mealsToday, NEW_PRODUCT_DAYS, planMeals } from './feeding';
import type { FeedEvent, PlanProduct } from './feeding';

const NOW = new Date(2026, 11, 20, 18, 0);
const at = (daysAgo: number, hour: number) => new Date(2026, 11, 20 - daysAgo, hour, 0);

function fed(petId: string, productId: string, portion: number, createdAt: Date): FeedEvent {
  return { productId, petId, type: 'remove', method: 'feeding', delta: -portion, note: null, createdAt };
}
function undo(petId: string, productId: string, portion: number, createdAt: Date): FeedEvent {
  return { productId, petId, type: 'add', method: 'feeding', delta: portion, note: 'undo', createdAt };
}

describe('mealsToday', () => {
  it("counts the pet's feedings since the start of today", () => {
    const events = [fed('coco', 'a', 1, at(0, 8)), fed('coco', 'b', 0.5, at(0, 13)), fed('coco', 'a', 1, at(1, 19))];
    expect(mealsToday(events, 'coco', NOW)).toBe(2);
  });

  it('ignores other pets and other methods', () => {
    const events: FeedEvent[] = [
      fed('milo', 'a', 1, at(0, 8)),
      { productId: 'a', petId: null, type: 'remove', method: 'manual', delta: -1, note: null, createdAt: at(0, 9) },
    ];
    expect(mealsToday(events, 'coco', NOW)).toBe(0);
  });

  it('subtracts undone feedings', () => {
    const events = [fed('coco', 'a', 1, at(0, 8)), undo('coco', 'a', 1, at(0, 9)), fed('coco', 'b', 1, at(0, 12))];
    expect(mealsToday(events, 'coco', NOW)).toBe(1);
  });
});

describe('mealsToday edge cases', () => {
  it('ignores an undo with no earlier feeding', () => {
    expect(mealsToday([undo('coco', 'a', 1, at(0, 9))], 'coco', NOW)).toBe(0);
  });

  it('cancels a feeding even when the undo has the same time and is listed first', () => {
    const t = at(0, 9);
    expect(mealsToday([undo('coco', 'a', 1, t), fed('coco', 'a', 1, t)], 'coco', NOW)).toBe(0);
  });
});

describe('feedingsToday', () => {
  it("lists the pet's standing feedings since the start of today, oldest first", () => {
    const events = [
      fed('coco', 'b', 0.5, at(0, 13)),
      fed('coco', 'a', 1, at(0, 8)),
      fed('coco', 'a', 1, at(1, 19)),
      fed('milo', 'a', 1, at(0, 9)),
    ];
    expect(feedingsToday(events, 'coco', NOW)).toEqual([
      { petId: 'coco', productId: 'a', portion: 1, at: at(0, 8) },
      { petId: 'coco', productId: 'b', portion: 0.5, at: at(0, 13) },
    ]);
  });

  it('leaves out a removed feeding', () => {
    const events = [fed('coco', 'a', 1, at(0, 8)), undo('coco', 'a', 1, at(0, 9))];
    expect(feedingsToday(events, 'coco', NOW)).toEqual([]);
  });
});

describe('removing an earlier feeding', () => {
  it('cancels the feeding with the same portion, not just the latest one', () => {
    const events = [fed('coco', 'a', 0.5, at(0, 8)), fed('coco', 'a', 1, at(0, 13)), undo('coco', 'a', 0.5, at(0, 14))];
    expect(feedingsToday(events, 'coco', NOW)).toEqual([{ petId: 'coco', productId: 'a', portion: 1, at: at(0, 13) }]);
    expect(lastPortion(events, 'coco', 'a')).toBe(1);
  });

  it('falls back to the latest feeding of that food when no portion matches', () => {
    const events = [fed('coco', 'a', 0.5, at(0, 8)), fed('coco', 'a', 1, at(0, 13)), undo('coco', 'a', 0.75, at(0, 14))];
    expect(feedingsToday(events, 'coco', NOW)).toEqual([{ petId: 'coco', productId: 'a', portion: 0.5, at: at(0, 8) }]);
  });
});

describe('lastPortion', () => {
  it("is the pet's latest portion of that product", () => {
    const events = [fed('coco', 'a', 1, at(2, 8)), fed('coco', 'a', 0.5, at(1, 8)), fed('milo', 'a', 2, at(0, 8))];
    expect(lastPortion(events, 'coco', 'a')).toBe(0.5);
  });

  it('skips a feeding that was undone', () => {
    const events = [fed('coco', 'a', 1, at(2, 8)), fed('coco', 'a', 0.5, at(1, 8)), undo('coco', 'a', 0.5, at(1, 9))];
    expect(lastPortion(events, 'coco', 'a')).toBe(1);
  });

  it('is null without a feeding', () => {
    expect(lastPortion([], 'coco', 'a')).toBeNull();
  });
});

describe('isNewProduct', () => {
  const product = (daysAgo: number) => ({ id: 'p1', createdAt: new Date(NOW.getTime() - daysAgo * 86_400_000) });

  it('is new for 3 days after it was added', () => {
    expect(NEW_PRODUCT_DAYS).toBe(3);
    expect(isNewProduct(product(0.1), NOW, new Set())).toBe(true);
    expect(isNewProduct(product(2.9), NOW, new Set())).toBe(true);
    expect(isNewProduct(product(3.1), NOW, new Set())).toBe(false);
    expect(isNewProduct(product(3), NOW, new Set())).toBe(false);
  });

  it('stops being new once opened on this phone', () => {
    expect(isNewProduct(product(0.1), NOW, new Set(['p1']))).toBe(false);
  });
});

describe('planMeals', () => {
  const food = (id: string, extra: Partial<PlanProduct> = {}): PlanProduct => ({
    id,
    name: id.toUpperCase(),
    category: 'wet',
    onHand: 10,
    archived: false,
    verdict: 'undecided',
    petIds: [],
    seafood: null,
    dinnerOnly: false,
    ...extra,
  });
  const cat = (id: string, mealsPerDay = 2) => ({ id, species: 'cat' as const, mealsPerDay });
  const dog = (id: string, mealsPerDay = 2) => ({ id, species: 'dog' as const, mealsPerDay });
  const coco = cat('coco');
  const base = { refused: new Map<string, ReadonlySet<string>>(), loved: new Map<string, ReadonlySet<string>>() };
  const ids = (slots: { productId: string | null }[]) => slots.map((s) => s.productId);

  it('rotates through foods never eaten, by name', () => {
    const plan = planMeals({ ...base, pets: [coco], products: [food('b'), food('a'), food('c')], events: [], now: NOW, days: 2 });
    expect(ids(plan.get('coco') ?? [])).toEqual(['a', 'b', 'c', 'a']);
    expect(plan.get('coco')?.[0]).toEqual({ day: 0, meal: 1, productId: 'a', portion: 1 });
  });

  it('starts with the food eaten least recently', () => {
    const events = [fed('coco', 'a', 1, at(1, 8)), fed('coco', 'b', 1, at(2, 8))];
    const plan = planMeals({ ...base, pets: [cat('coco', 3)], products: [food('a'), food('b'), food('c')], events, now: NOW, days: 1 });
    expect(ids(plan.get('coco') ?? [])).toEqual(['c', 'b', 'a']);
  });

  it('never repeats the previous meal when there is another food', () => {
    const events = [fed('coco', 'a', 1, at(1, 19))];
    const plan = planMeals({ ...base, pets: [coco], products: [food('a'), food('b')], events, now: NOW, days: 2 });
    expect(ids(plan.get('coco') ?? [])).toEqual(['b', 'a', 'b', 'a']);
  });

  it('repeats the only food there is', () => {
    const plan = planMeals({ ...base, pets: [coco], products: [food('a')], events: [], now: NOW, days: 1 });
    expect(ids(plan.get('coco') ?? [])).toEqual(['a', 'a']);
  });

  it('leaves out foods that do not qualify', () => {
    const products = [
      food('dry', { category: 'dry' }),
      food('skip', { verdict: 'skip' }),
      food('arch', { archived: true }),
      food('out', { onHand: 0 }),
      food('milo', { petIds: ['milo'] }),
      food('nope'),
      food('ok', { category: 'pate', petIds: ['coco'] }),
    ];
    const refused = new Map([['coco', new Set(['nope'])]]);
    const plan = planMeals({ ...base, refused, pets: [coco], products, events: [], now: NOW, days: 1 });
    expect(ids(plan.get('coco') ?? [])).toEqual(['ok', 'ok']);
  });

  it('never plans more than is on hand', () => {
    const plan = planMeals({
      ...base,
      pets: [cat('coco', 3)],
      products: [food('a', { onHand: 1 }), food('b', { onHand: 1 })],
      events: [],
      now: NOW,
      days: 1,
    });
    expect(ids(plan.get('coco') ?? [])).toEqual(['a', 'b', null]);
  });

  it('shares stock between species', () => {
    const plan = planMeals({
      ...base,
      pets: [cat('coco', 1), dog('milo', 1)],
      products: [food('a', { onHand: 1 }), food('b', { onHand: 5 })],
      events: [],
      now: NOW,
      days: 1,
    });
    expect(ids(plan.get('coco') ?? [])).toEqual(['a']);
    expect(ids(plan.get('milo') ?? [])).toEqual(['b']);
  });

  it("skips today's meals already eaten", () => {
    const events = [fed('coco', 'a', 1, at(0, 8))];
    const plan = planMeals({ ...base, pets: [coco], products: [food('a'), food('b')], events, now: NOW, days: 2 });
    expect(plan.get('coco')?.map((s) => [s.day, s.meal, s.productId])).toEqual([
      [0, 2, 'b'],
      [1, 1, 'a'],
      [1, 2, 'b'],
    ]);
  });

  it('breaks ties with loved, then fewest on hand', () => {
    const loved = new Map([['coco', new Set(['c'])]]);
    const products = [food('a', { onHand: 5 }), food('b', { onHand: 2 }), food('c', { onHand: 9 })];
    const plan = planMeals({ ...base, loved, pets: [cat('coco', 3)], products, events: [], now: NOW, days: 1 });
    expect(ids(plan.get('coco') ?? [])).toEqual(['c', 'b', 'a']);
  });

  it('plans a loved food about twice as often, never twice in a row', () => {
    const loved = new Map([['coco', new Set(['a'])]]);
    const products = [food('a'), food('b'), food('c'), food('d')];
    const plan = planMeals({ ...base, loved, pets: [cat('coco', 1)], products, events: [], now: NOW, days: 12 });
    expect(ids(plan.get('coco') ?? []).join('')).toBe('abcdabacdaba');
  });

  it('counts a loved food eaten before as twice as overdue', () => {
    // a (loved) was 2 meals ago, b 3 meals ago: a's gap counts as 4, so it comes first.
    const loved = new Map([['coco', new Set(['a'])]]);
    const events = [fed('coco', 'b', 1, at(3, 8)), fed('coco', 'a', 1, at(2, 8)), fed('coco', 'c', 1, at(1, 8))];
    const plan = planMeals({ ...base, loved, pets: [cat('coco', 1)], products: [food('a'), food('b'), food('c')], events, now: NOW, days: 1 });
    expect(ids(plan.get('coco') ?? [])).toEqual(['a']);
  });

  it("uses the pet's last portion and plans stock by it", () => {
    const events = [fed('coco', 'a', 0.5, at(3, 8))];
    const plan = planMeals({ ...base, pets: [cat('coco', 1)], products: [food('a', { onHand: 1 })], events, now: NOW, days: 3 });
    expect(plan.get('coco')?.map((s) => [s.productId, s.portion])).toEqual([
      ['a', 0.5],
      ['a', 0.5],
      [null, 1],
    ]);
  });

  it('still plans a food one pet refused for another pet', () => {
    const refused = new Map([['coco', new Set(['a'])]]);
    const plan = planMeals({
      ...base,
      refused,
      pets: [cat('coco', 1), dog('milo', 1)],
      products: [food('a')],
      events: [],
      now: NOW,
      days: 1,
    });
    expect(ids(plan.get('coco') ?? [])).toEqual([null]);
    expect(ids(plan.get('milo') ?? [])).toEqual(['a']);
  });

  it('leaves no day-0 slots once the pet has had all its meals', () => {
    const events = [fed('coco', 'a', 1, at(0, 8)), fed('coco', 'b', 1, at(0, 12))];
    const plan = planMeals({ ...base, pets: [coco], products: [food('a'), food('b')], events, now: NOW, days: 2 });
    expect(plan.get('coco')?.filter((s) => s.day === 0)).toEqual([]);
  });

  it("brings back meal 1 on day 0 when today's only feeding is undone", () => {
    const events = [fed('coco', 'a', 1, at(0, 8)), undo('coco', 'a', 1, at(0, 9))];
    const plan = planMeals({ ...base, pets: [coco], products: [food('a'), food('b')], events, now: NOW, days: 1 });
    expect(plan.get('coco')?.map((s) => [s.day, s.meal])).toEqual([
      [0, 1],
      [0, 2],
    ]);
  });

  it('does not mutate its input and is deterministic', () => {
    const input = {
      ...base,
      refused: new Map([['coco', new Set(['c'])]]),
      loved: new Map([['coco', new Set(['b'])]]),
      pets: [coco],
      products: [food('a'), food('b'), food('c')],
      events: [fed('coco', 'a', 1, at(1, 8))],
      now: NOW,
      days: 2,
    };
    const copy = structuredClone(input);
    const first = planMeals(input);
    expect(input).toEqual(copy);
    expect(planMeals(input)).toEqual(first);
  });

  describe('pets of one species', () => {
    it('get the same food at every meal', () => {
      const plan = planMeals({ ...base, pets: [cat('coco'), cat('milo')], products: [food('a'), food('b'), food('c')], events: [], now: NOW, days: 2 });
      expect(ids(plan.get('coco') ?? [])).toEqual(['a', 'b', 'c', 'a']);
      expect(ids(plan.get('milo') ?? [])).toEqual(['a', 'b', 'c', 'a']);
    });

    it('get the same food even when they ate different foods before', () => {
      const events = [fed('coco', 'a', 1, at(1, 18)), fed('milo', 'b', 1, at(1, 18))];
      const plan = planMeals({ ...base, pets: [cat('coco'), cat('milo')], products: [food('a'), food('b'), food('c')], events, now: NOW, days: 2 });
      expect(ids(plan.get('coco') ?? [])).toEqual(ids(plan.get('milo') ?? []));
      expect(plan.get('coco')?.[0]?.productId).toBe('c');
    });

    it('need enough stock for both portions', () => {
      const plan = planMeals({ ...base, pets: [cat('coco', 1), cat('milo', 1)], products: [food('a', { onHand: 1 }), food('b')], events: [], now: NOW, days: 1 });
      expect(ids(plan.get('coco') ?? [])).toEqual(['b']);
      expect(ids(plan.get('milo') ?? [])).toEqual(['b']);
    });

    it('can share one can when each has half', () => {
      const events = [fed('coco', 'a', 0.5, at(2, 8)), fed('milo', 'a', 0.5, at(2, 8))];
      const plan = planMeals({ ...base, pets: [cat('coco', 1), cat('milo', 1)], products: [food('a', { onHand: 1 })], events, now: NOW, days: 1 });
      expect(plan.get('coco')?.map((s) => [s.productId, s.portion])).toEqual([['a', 0.5]]);
      expect(plan.get('milo')?.map((s) => [s.productId, s.portion])).toEqual([['a', 0.5]]);
    });

    it('skip a food either of them refused', () => {
      const refused = new Map([['coco', new Set(['a'])]]);
      const plan = planMeals({ ...base, refused, pets: [cat('coco', 1), cat('milo', 1)], products: [food('a'), food('b')], events: [], now: NOW, days: 1 });
      expect(ids(plan.get('milo') ?? [])).toEqual(['b']);
    });

    it('are planned alone when no food suits them both', () => {
      const refused = new Map([['coco', new Set(['a'])], ['milo', new Set(['b'])]]);
      const plan = planMeals({ ...base, refused, pets: [cat('coco', 1), cat('milo', 1)], products: [food('a'), food('b')], events: [], now: NOW, days: 1 });
      expect(ids(plan.get('coco') ?? [])).toEqual(['b']);
      expect(ids(plan.get('milo') ?? [])).toEqual(['a']);
    });

    it('share the meals they both have when meals a day differ', () => {
      const plan = planMeals({ ...base, pets: [cat('coco', 3), cat('milo', 2)], products: [food('a'), food('b'), food('c'), food('d')], events: [], now: NOW, days: 1 });
      expect(ids(plan.get('coco') ?? [])).toEqual(['a', 'b', 'c']);
      expect(ids(plan.get('milo') ?? [])).toEqual(['a', 'b']);
    });

    it('get back in step after only one was fed this morning', () => {
      const events = [fed('coco', 'a', 1, at(0, 8))];
      const plan = planMeals({ ...base, pets: [cat('coco'), cat('milo')], products: [food('a'), food('b'), food('c')], events, now: NOW, days: 1 });
      expect(plan.get('coco')?.map((s) => [s.meal, s.productId])).toEqual([[2, 'b']]);
      expect(plan.get('milo')?.map((s) => [s.meal, s.productId])).toEqual([[1, 'a'], [2, 'b']]);
    });

    it('give the other one the food the first one just had, not their own pick', () => {
      const events = [fed('coco', 'b', 0.5, at(0, 8))];
      const plan = planMeals({ ...base, pets: [cat('coco'), cat('milo')], products: [food('a'), food('b'), food('c')], events, now: NOW, days: 1 });
      expect(plan.get('milo')?.map((s) => [s.meal, s.productId])).toEqual([[1, 'b'], [2, 'a']]);
      expect(plan.get('coco')?.map((s) => [s.meal, s.productId])).toEqual([[2, 'a']]);
    });

    it("keep to the first one's food even when the other's history points elsewhere", () => {
      const events = [
        fed('milo', 'a', 1, at(3, 8)),
        fed('milo', 'b', 1, at(1, 19)),
        fed('coco', 'b', 0.5, at(0, 8)),
      ];
      const plan = planMeals({ ...base, pets: [cat('coco'), cat('milo')], products: [food('a'), food('b'), food('c')], events, now: NOW, days: 1 });
      expect(plan.get('milo')?.[0]?.productId).toBe('b');
    });

    it("plan the other one's own food when the first one's does not suit them", () => {
      const events = [fed('coco', 'b', 1, at(0, 8))];
      const refused = new Map([['milo', new Set(['b'])]]);
      const plan = planMeals({ ...base, refused, pets: [cat('coco'), cat('milo')], products: [food('a'), food('b'), food('c')], events, now: NOW, days: 1 });
      expect(plan.get('milo')?.[0]?.productId).toBe('a');
    });

    it("plan the other one's own food when too little of the first one's is left", () => {
      const events = [fed('coco', 'b', 1, at(0, 8))];
      const plan = planMeals({ ...base, pets: [cat('coco'), cat('milo')], products: [food('a'), food('b', { onHand: 0.5 }), food('c')], events, now: NOW, days: 1 });
      expect(plan.get('milo')?.[0]?.productId).toBe('a');
    });
  });

  it('never groups pets of species "other"', () => {
    const pets = [{ id: 'bun', species: 'other' as const, mealsPerDay: 1 }, { id: 'tweet', species: 'other' as const, mealsPerDay: 1 }];
    const plan = planMeals({ ...base, pets, products: [food('a', { onHand: 1 }), food('b')], events: [], now: NOW, days: 1 });
    expect(ids(plan.get('bun') ?? [])).toEqual(['a']);
    expect(ids(plan.get('tweet') ?? [])).toEqual(['b']);
  });

  describe('dinner only', () => {
    const broth = food('m', { name: 'Mackerel, Shrimp & Mussel in Broth', dinnerOnly: true });

    it('is never planned for breakfast', () => {
      const plan = planMeals({ ...base, pets: [coco], products: [broth, food('a')], events: [], now: NOW, days: 3 });
      expect(ids(plan.get('coco') ?? [])).toEqual(['a', 'm', 'a', 'm', 'a', 'm']);
    });

    it('comes first at dinner every day while breakfast rotates', () => {
      const products = [broth, food('a'), food('b'), food('c')];
      const plan = planMeals({ ...base, pets: [coco], products, events: [], now: NOW, days: 3 });
      expect(ids(plan.get('coco') ?? [])).toEqual(['a', 'm', 'b', 'm', 'c', 'm']);
    });

    it('repeats every day for a pet fed once a day', () => {
      const events = [fed('coco', 'm', 1, at(1, 19))];
      const plan = planMeals({ ...base, pets: [cat('coco', 1)], products: [broth, food('a')], events, now: NOW, days: 3 });
      expect(ids(plan.get('coco') ?? [])).toEqual(['m', 'm', 'm']);
    });

    it('leaves breakfast empty when it is the only food', () => {
      const plan = planMeals({ ...base, pets: [coco], products: [broth], events: [], now: NOW, days: 1 });
      expect(ids(plan.get('coco') ?? [])).toEqual([null, 'm']);
    });

    it('is the third meal for a pet fed four times a day', () => {
      const products = [broth, food('a'), food('b'), food('c')];
      const plan = planMeals({ ...base, pets: [cat('coco', 4)], products, events: [], now: NOW, days: 1 });
      expect(ids(plan.get('coco') ?? [])).toEqual(['a', 'b', 'm', 'c']);
    });

    it('is not planned for pets sharing a meal when it is not dinner for all of them', () => {
      const pets = [cat('coco', 2), cat('kiki', 3)];
      const products = [broth, food('a'), food('b'), food('c')];
      const plan = planMeals({ ...base, pets, products, events: [], now: NOW, days: 1 });
      expect(ids(plan.get('coco') ?? [])).toEqual(['a', 'b']);
      expect(ids(plan.get('kiki') ?? [])).toEqual(['a', 'b', 'm']);
    });
  });

  describe('not the same food every day', () => {
    const chicken = food('chicken', { name: 'Chicken' });
    const tuna = food('tuna', { name: 'Tuna' });
    const salmon = food('salmon', { name: 'Salmon' });

    it("avoids yesterday's foods, even over seafood", () => {
      const plan = planMeals({ ...base, pets: [coco], products: [chicken, tuna, salmon], events: [], now: NOW, days: 2 });
      expect(ids(plan.get('coco') ?? [])).toEqual(['salmon', 'tuna', 'chicken', 'salmon']);
    });

    it('reads yesterday from the feeding history', () => {
      const events = [fed('coco', 'tuna', 1, at(1, 8)), fed('coco', 'salmon', 1, at(1, 19))];
      const plan = planMeals({ ...base, pets: [coco], products: [chicken, tuna, salmon], events, now: NOW, days: 1 });
      expect(ids(plan.get('coco') ?? [])).toEqual(['chicken', 'tuna']);
    });
  });

  describe('seafood', () => {
    const chicken = food('chicken', { name: 'Chicken' });
    const tuna = food('tuna', { name: 'Tuna' });
    const salmon = food('salmon', { name: 'Salmon' });

    it('comes first', () => {
      const plan = planMeals({ ...base, pets: [cat('coco', 1)], products: [chicken, tuna], events: [], now: NOW, days: 1 });
      expect(ids(plan.get('coco') ?? [])).toEqual(['tuna']);
    });

    it('alternates with other food when there is only one seafood', () => {
      const plan = planMeals({ ...base, pets: [cat('coco', 1)], products: [chicken, tuna], events: [], now: NOW, days: 4 });
      expect(ids(plan.get('coco') ?? [])).toEqual(['tuna', 'chicken', 'tuna', 'chicken']);
    });

    it('rotates among seafood foods and leaves other food out', () => {
      const plan = planMeals({ ...base, pets: [cat('coco', 1)], products: [chicken, tuna, salmon], events: [], now: NOW, days: 4 });
      expect(ids(plan.get('coco') ?? [])).toEqual(['salmon', 'tuna', 'salmon', 'tuna']);
    });

    it('follows my seafood choice over the name', () => {
      const products = [food('t', { name: 'Tuna', seafood: false }), food('c', { name: 'Chicken', seafood: true })];
      const plan = planMeals({ ...base, pets: [cat('coco', 1)], products, events: [], now: NOW, days: 1 });
      expect(ids(plan.get('coco') ?? [])).toEqual(['c']);
    });
  });
});
