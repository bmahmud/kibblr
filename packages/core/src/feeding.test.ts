import { describe, expect, it } from 'vitest';

import { isNewProduct, lastPortion, mealsToday, NEW_PRODUCT_DAYS } from './feeding';
import type { FeedEvent } from './feeding';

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
  });

  it('stops being new once opened on this phone', () => {
    expect(isNewProduct(product(0.1), NOW, new Set(['p1']))).toBe(false);
  });
});
