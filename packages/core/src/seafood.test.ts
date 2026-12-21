import { describe, expect, it } from 'vitest';

import { isSeafood, nameLooksSeafood } from './seafood';

describe('nameLooksSeafood', () => {
  it.each([
    'Tuna Feast',
    'Wild Salmon Pâté',
    'Ocean Whitefish Dinner',
    'Sardines in Jelly',
    'Shrimp & Crab Medley',
    'COD AND KRILL',
    'Fish Flakes',
    'Catfish Stew',
    'Anchovies & Mussels',
  ])('finds seafood in %s', (name) => {
    expect(nameLooksSeafood(name)).toBe(true);
  });

  it.each(['Seasoned Chicken', 'Turkey & Giblets', 'Codex Beef', 'Selfish Lamb', ''])('finds none in %s', (name) => {
    expect(nameLooksSeafood(name)).toBe(false);
  });
});

describe('isSeafood', () => {
  it('follows the name when there is no choice saved', () => {
    expect(isSeafood({ name: 'Tuna', seafood: null })).toBe(true);
    expect(isSeafood({ name: 'Chicken' })).toBe(false);
  });

  it('lets my choice override the name both ways', () => {
    expect(isSeafood({ name: 'Tuna', seafood: false })).toBe(false);
    expect(isSeafood({ name: 'Chicken', seafood: true })).toBe(true);
  });
});
