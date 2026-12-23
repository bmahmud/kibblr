import { describe, expect, it } from 'vitest';

import { activePets, newPetDraft, petDeletePlan, petFoods, petInitials, validatePetForm } from './pets';
import { PHOTO_MAX, petSchema } from './schemas';

describe('validatePetForm', () => {
  it('trims the name and keeps the species', () => {
    expect(validatePetForm({ name: '  Miso ', species: 'cat', photo: null, mealsPerDay: 2 })).toEqual({
      ok: true,
      fields: { name: 'Miso', species: 'cat', photo: null, mealsPerDay: 2 },
    });
  });

  it('requires a name of at most 40 characters', () => {
    expect(validatePetForm({ name: '  ', species: 'dog', photo: null, mealsPerDay: 2 })).toEqual({
      ok: false,
      errors: { name: 'Enter a name.' },
    });
    expect(validatePetForm({ name: 'x'.repeat(41), species: 'dog', photo: null, mealsPerDay: 2 })).toEqual({
      ok: false,
      errors: { name: 'Keep the name under 40 characters.' },
    });
  });

  it('keeps the photo', () => {
    const photo = 'data:image/jpeg;base64,AAAA';
    expect(validatePetForm({ name: 'Miso', species: 'cat', photo, mealsPerDay: 2 })).toEqual({
      ok: true,
      fields: { name: 'Miso', species: 'cat', photo, mealsPerDay: 2 },
    });
  });
});

describe('newPetDraft', () => {
  it('is a valid pet once it has a timestamp', () => {
    const draft = newPetDraft({ name: 'Miso', species: 'cat', photo: null, mealsPerDay: 2 });
    expect(draft).toEqual({ name: 'Miso', species: 'cat', photo: null, mealsPerDay: 2, archived: false });
    expect(petSchema.safeParse({ ...draft, createdAt: new Date() }).success).toBe(true);
  });
});

describe('petSchema photo', () => {
  const pet = { name: 'Miso', species: 'cat', archived: false, createdAt: new Date() };

  it('defaults to no photo for pets saved before photos existed', () => {
    expect(petSchema.parse(pet).photo).toBeNull();
  });

  it('accepts a small JPEG data URI only', () => {
    expect(petSchema.safeParse({ ...pet, photo: 'data:image/jpeg;base64,AAAA' }).success).toBe(true);
    expect(petSchema.safeParse({ ...pet, photo: 'https://example.com/miso.jpg' }).success).toBe(false);
    const huge = 'data:image/jpeg;base64,' + 'A'.repeat(PHOTO_MAX);
    expect(petSchema.safeParse({ ...pet, photo: huge }).success).toBe(false);
  });
});

describe('petSchema mealsPerDay', () => {
  it('reads a pet saved without it as 2 meals', () => {
    const parsed = petSchema.parse({ name: 'Miso', species: 'cat', photo: null, archived: false, createdAt: new Date() });
    expect(parsed.mealsPerDay).toBe(2);
  });

  it('allows 1 to 4', () => {
    const pet = { name: 'Miso', species: 'cat', photo: null, archived: false, createdAt: new Date() };
    expect(petSchema.safeParse({ ...pet, mealsPerDay: 0 }).success).toBe(false);
    expect(petSchema.safeParse({ ...pet, mealsPerDay: 4 }).success).toBe(true);
    expect(petSchema.safeParse({ ...pet, mealsPerDay: 5 }).success).toBe(false);
  });
});

it('validatePetForm keeps meals a day', () => {
  expect(validatePetForm({ name: 'Miso', species: 'cat', photo: null, mealsPerDay: 3 })).toEqual({
    ok: true,
    fields: { name: 'Miso', species: 'cat', photo: null, mealsPerDay: 3 },
  });
});

describe('petFoods', () => {
  const product = (id: string, name: string, petIds: string[], ratedBy: string[]) => ({ id, name, petIds, ratedBy });

  it('lists products the pet eats or has rated, by name', () => {
    const products = [
      product('1', 'Turkey', ['miso'], []),
      product('2', 'cod feast', [], ['miso', 'pickle']),
      product('3', 'Beef', ['pickle'], ['pickle']),
      product('4', 'Anchovy', ['miso'], ['miso']),
    ];
    expect(petFoods(products, 'miso').map((p) => p.id)).toEqual(['4', '2', '1']);
  });
});

describe('activePets', () => {
  it('drops archived pets and sorts by name, ignoring case', () => {
    const pets = [
      { id: '1', name: 'pickle', archived: false },
      { id: '2', name: 'Biscuit', archived: true },
      { id: '3', name: 'Miso', archived: false },
    ];
    expect(activePets(pets).map((p) => p.id)).toEqual(['3', '1']);
  });
});

describe('petInitials', () => {
  it.each([
    ['Miso', 'M'],
    ['mr whiskers', 'MW'],
    ['Sir Fluffy Pants', 'SF'],
    ['  Émile ', 'É'],
  ])('%s → %s', (name, initials) => {
    expect(petInitials(name)).toBe(initials);
  });
});

describe('petDeletePlan', () => {
  const products = [
    { id: 'eats', petIds: ['miso', 'kiki'], ratedBy: [] },
    { id: 'rated', petIds: [], ratedBy: ['miso'] },
    { id: 'both', petIds: ['miso'], ratedBy: ['miso', 'kiki'] },
    { id: 'other', petIds: ['kiki'], ratedBy: ['kiki'] },
  ];

  it('lists the products that name the pet, so its tag can be removed', () => {
    expect(petDeletePlan(products, 'miso').untag).toEqual(['both', 'eats', 'rated']);
  });

  it('lists the products whose ratings include the pet', () => {
    expect(petDeletePlan(products, 'miso').ratingsOn).toEqual(['both', 'rated']);
  });

  it('is empty for a pet nothing refers to', () => {
    expect(petDeletePlan(products, 'nobody')).toEqual({ untag: [], ratingsOn: [] });
  });
});
