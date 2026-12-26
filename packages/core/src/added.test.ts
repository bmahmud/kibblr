import { describe, expect, it } from 'vitest';

import { addedToday } from './added';
import type { AddedEvent } from './added';

const NOW = new Date(2026, 11, 26, 18, 0);
const at = (daysAgo: number, hour: number) => new Date(2026, 11, 26 - daysAgo, hour, 0);

function event(productId: string, delta: number, createdAt: Date, extra: Partial<AddedEvent> = {}): AddedEvent {
  return {
    productId,
    type: delta > 0 ? 'add' : 'remove',
    method: 'scan',
    delta,
    note: null,
    createdAt,
    ...extra,
  };
}

describe('addedToday', () => {
  it("totals each product's adds since the start of today", () => {
    const events = [event('a', 1, at(0, 9)), event('a', 2, at(0, 12), { method: 'manual' }), event('b', 12, at(0, 10))];
    expect(addedToday(events, NOW)).toEqual(new Map([['a', 3], ['b', 12]]));
  });

  it('leaves out yesterday, uses and counted adjustments', () => {
    const events = [
      event('a', 1, at(1, 20)),
      event('a', -1, at(0, 9)),
      event('a', 3, at(0, 10), { type: 'adjust' }),
    ];
    expect(addedToday(events, NOW)).toEqual(new Map());
  });

  it('takes back an undone add', () => {
    const events = [event('a', 2, at(0, 9)), event('a', -2, at(0, 9), { note: 'undo' })];
    expect(addedToday(events, NOW)).toEqual(new Map());
  });

  it('does not count stock put back by undoing a use or removing a feeding', () => {
    const events = [
      event('a', 1, at(0, 9), { note: 'undo' }),
      event('b', 1, at(0, 9), { method: 'feeding', note: 'undo' }),
    ];
    expect(addedToday(events, NOW)).toEqual(new Map());
  });

  it('rounds partial packages', () => {
    const events = [event('a', 0.1, at(0, 9)), event('a', 0.2, at(0, 10))];
    expect(addedToday(events, NOW).get('a')).toBe(0.3);
  });
});
