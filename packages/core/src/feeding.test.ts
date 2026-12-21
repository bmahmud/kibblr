import { describe, expect, it } from 'vitest';

import { isNewProduct, lastPortion, mealsToday, NEW_PRODUCT_DAYS, planMeals } from './feeding';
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
    ...extra,
  });
  const coco = { id: 'coco', mealsPerDay: 2 };
  const base = { refused: new Map<string, ReadonlySet<string>>(), loved: new Map<string, ReadonlySet<string>>() };
  const ids = (slots: { productId: string | null }[]) => slots.map((s) => s.productId);

  it('rotates through foods never eaten, by name', () => {
    const plan = planMeals({ ...base, pets: [coco], products: [food('b'), food('a'), food('c')], events: [], now: NOW, days: 2 });
    expect(ids(plan.get('coco') ?? [])).toEqual(['a', 'b', 'c', 'a']);
    expect(plan.get('coco')?.[0]).toEqual({ day: 0, meal: 1, productId: 'a', portion: 1 });
  });

  it('starts with the food eaten least recently', () => {
    const events = [fed('coco', 'a', 1, at(1, 8)), fed('coco', 'b', 1, at(2, 8))];
    const plan = planMeals({ ...base, pets: [{ id: 'coco', mealsPerDay: 3 }], products: [food('a'), food('b'), food('c')], events, now: NOW, days: 1 });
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
      pets: [{ id: 'coco', mealsPerDay: 3 }],
      products: [food('a', { onHand: 1 }), food('b', { onHand: 1 })],
      events: [],
      now: NOW,
      days: 1,
    });
    expect(ids(plan.get('coco') ?? [])).toEqual(['a', 'b', null]);
  });

  it('shares stock between pets', () => {
    const plan = planMeals({
      ...base,
      pets: [{ id: 'coco', mealsPerDay: 1 }, { id: 'milo', mealsPerDay: 1 }],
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
    const plan = planMeals({ ...base, loved, pets: [{ id: 'coco', mealsPerDay: 3 }], products, events: [], now: NOW, days: 1 });
    expect(ids(plan.get('coco') ?? [])).toEqual(['c', 'b', 'a']);
  });

  it('plans a loved food about twice as often, never twice in a row', () => {
    const loved = new Map([['coco', new Set(['a'])]]);
    const products = [food('a'), food('b'), food('c'), food('d')];
    const plan = planMeals({ ...base, loved, pets: [{ id: 'coco', mealsPerDay: 1 }], products, events: [], now: NOW, days: 12 });
    expect(ids(plan.get('coco') ?? []).join('')).toBe('abcdabacdaba');
  });

  it('counts a loved food eaten before as twice as overdue', () => {
    // a (loved) was 2 meals ago, b 3 meals ago: a's gap counts as 4, so it comes first.
    const loved = new Map([['coco', new Set(['a'])]]);
    const events = [fed('coco', 'b', 1, at(3, 8)), fed('coco', 'a', 1, at(2, 8)), fed('coco', 'c', 1, at(1, 8))];
    const plan = planMeals({ ...base, loved, pets: [{ id: 'coco', mealsPerDay: 1 }], products: [food('a'), food('b'), food('c')], events, now: NOW, days: 1 });
    expect(ids(plan.get('coco') ?? [])).toEqual(['a']);
  });

  it("uses the pet's last portion and plans stock by it", () => {
    const events = [fed('coco', 'a', 0.5, at(3, 8))];
    const plan = planMeals({ ...base, pets: [{ id: 'coco', mealsPerDay: 1 }], products: [food('a', { onHand: 1 })], events, now: NOW, days: 3 });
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
      pets: [{ id: 'coco', mealsPerDay: 1 }, { id: 'milo', mealsPerDay: 1 }],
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
});
