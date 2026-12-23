# Shared meal plan and seafood first: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:subagent-driven-development or superpowers:executing-plans to work through this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** pets of the same species get the same food at each meal, and the plan prefers seafood foods.

**Architecture:** all of the logic is pure and lives in `@kibblr/core`:
- `seafood.ts` holds the detection.
- `planMeals` plans one slot per species group instead of one per pet.

The products get an optional `seafood` override, edited with a switch in the product form. The plan's output shape (a `Map` from pet id to `MealSlot[]`) doesn't change, so the Today card, the plan screen and the Fed sheet need no changes.

**Tech stack:** TypeScript, Zod v4, Vitest (core), Jest (app), Expo SDK 58.

**Spec:** `KIBBLR_DESIGN.md` §5 (`seafood` field), §6.4 (switch), §6.11 and §8 (`planMeals`, `isSeafood`). These sections are already updated on this branch.

**Branch:** `shared-meal-plan`, cut from `soft-warm-redesign`.

## Files

| File | Change | Why |
|---|---|---|
| `packages/core/src/seafood.ts` (+ test) | create | `nameLooksSeafood`, `isSeafood` |
| `packages/core/src/schemas.ts` (+ test) | modify | `seafood: boolean \| null`, default null |
| `packages/core/src/product-form.ts` (+ test) | modify | Form input and fields carry `seafood` |
| `packages/core/src/lookup.ts` | modify | Lookup prefill passes `seafood: null` |
| `packages/core/src/feeding.ts` (+ test) | modify | `PlanPet.species`, `PlanProduct.seafood`, species groups, seafood rule |
| `packages/core/src/index.ts` | modify | Export the seafood helpers |
| `apps/mobile/src/features/feeding/hooks.ts` | modify | Pass `species` to `planMeals` |
| `apps/mobile/app/product/new.tsx` | modify | `seafood: null` in the blank form |
| `apps/mobile/src/features/inventory/product-form.tsx` | modify | Seafood switch |
| `apps/mobile/app/product/[id]/index.tsx` | modify | "Seafood" in the subtitle |

No Firestore rules change: product writes aren't key-whitelisted (`firebase/firestore.rules`, `match /products/{id}` checks stock and photo only).

---

### Task 1: Seafood detection (core)

**Files:** create `packages/core/src/seafood.ts` and `packages/core/src/seafood.test.ts`; modify `packages/core/src/index.ts`.

- [ ] **Step 1: Write the failing tests** (`seafood.test.ts`)

```ts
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

  it.each(['Seasoned Chicken', 'Turkey & Giblets', 'Codex Beef', 'Selfish Lamb', ''])(
    'finds none in %s',
    (name) => {
      expect(nameLooksSeafood(name)).toBe(false);
    },
  );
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
```

- [ ] **Step 2: Run the tests and watch them fail.** Run `npx vitest run src/seafood.test.ts` from `packages/core`. Expected: FAIL, cannot find `./seafood`.

- [ ] **Step 3: Implement** (`seafood.ts`)

```ts
/**
 * Seafood detection for the meal plan (spec section 8). A product counts as
 * seafood when I said so, or, with no choice saved, when its name has a
 * seafood word in it.
 */

const SEAFOOD_WORDS = [
  'tuna', 'salmon', 'fish', 'whitefish', 'catfish', 'ocean', 'sardine', 'mackerel', 'shrimp', 'prawn',
  'crab', 'cod', 'trout', 'tilapia', 'pollock', 'anchovy', 'anchovies', 'herring', 'seafood',
  'shellfish', 'mussel', 'clam', 'krill',
];

/** Whole words only, with an optional plural "s" or "es": "seasoned" and "codex" don't count. */
const SEAFOOD_PATTERN = new RegExp(`\\b(?:${SEAFOOD_WORDS.join('|')})(?:e?s)?\\b`, 'i');

export function nameLooksSeafood(name: string): boolean {
  return SEAFOOD_PATTERN.test(name);
}

export function isSeafood(product: { name: string; seafood?: boolean | null }): boolean {
  return product.seafood ?? nameLooksSeafood(product.name);
}
```

The repo isn't Prettier-clean, so don't run Prettier on the file. If ESLint asks for one word per line, follow it.

- [ ] **Step 4: Export.** In `packages/core/src/index.ts` add `export { isSeafood, nameLooksSeafood } from './seafood';`.

- [ ] **Step 5: Run the tests again.** Same command. Expected: PASS.

- [ ] **Step 6: Commit.** Message: "Core: seafood detection from the name".

### Task 2: `seafood` on products (core)

**Files:** modify `packages/core/src/schemas.ts`, `schemas.test.ts`, `product-form.ts`, `product-form.test.ts` and `lookup.ts`.

- [ ] **Step 1: Write the failing tests**
  - In `schemas.test.ts`, next to the `ratedBy` default test:

    ```ts
    it('reads a product saved before seafood existed as "from the name"', () => {
      const older: Record<string, unknown> = { ...product };
      delete older.seafood;
      expect(productSchema.parse(older).seafood).toBeNull();
    });

    it('keeps a seafood choice', () => {
      expect(productSchema.parse({ ...product, seafood: true }).seafood).toBe(true);
      expect(productSchema.safeParse({ ...product, seafood: 'yes' }).success).toBe(false);
    });
    ```

    Use the file's existing product fixture name. If the fixture is typed, add `seafood: null` to it.
  - In `product-form.test.ts`:
    - Add `seafood: null` to every `ProductFormInput` literal and to every expected `fields` object.
    - Add `seafood: null` to the expected `newProductDraft` output.
    - Add these tests:

    ```ts
    it('passes the seafood choice through', () => {
      const result = validateProductForm({ ...input, seafood: true });
      expect(result.ok && result.fields.seafood).toBe(true);
    });
    ```

    In `describe('productFormValues')`:

    ```ts
    it('prefills the seafood choice', () => {
      expect(productFormValues({ ...fields, seafood: false }, 'lb').seafood).toBe(false);
    });
    ```

    Use the file's existing input and fields fixture names.

- [ ] **Step 2: Run the tests and watch them fail.** Run `npx vitest run src/schemas.test.ts src/product-form.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement**
  - `schemas.ts`, after `photo` in `productSchema`:

    ```ts
    /** Seafood for the meal plan; null means "from the name" (spec 8). */
    seafood: z.boolean().nullable().default(null),
    ```

  - `product-form.ts`:
    - `ProductFormInput` gets `/** My seafood choice; null means "from the name". */ seafood: boolean | null;`.
    - `ProductFields` adds `'seafood'` to the `Pick`.
    - `validateProductForm` returns `seafood: input.seafood` in `fields`.
    - `productFormValues` returns `seafood: product.seafood`.
    - `newProductDraft` already spreads `fields`, so it needs no change.
  - `lookup.ts`: add `seafood: null` to the object passed to `productFormValues`.

- [ ] **Step 4: Run the core tests.** Run `npm test -w @kibblr/core` and `npx tsc --noEmit -p packages/core`. Expected: PASS. Fix any other fixture the type change breaks by adding `seafood: null`.

- [ ] **Step 5: Commit.** Message: "Core: optional seafood choice on products".

### Task 3: Species groups and seafood first in `planMeals` (core)

**Files:** modify `packages/core/src/feeding.ts` and `feeding.test.ts`.

- [ ] **Step 1: Update the existing tests to the new types**
  - In `describe('planMeals')`:
    - Add `seafood: null` to `food()`.
    - Replace `const coco = { id: 'coco', mealsPerDay: 2 };` with:

      ```ts
      const cat = (id: string, mealsPerDay = 2) => ({ id, species: 'cat' as const, mealsPerDay });
      const dog = (id: string, mealsPerDay = 2) => ({ id, species: 'dog' as const, mealsPerDay });
      const coco = cat('coco');
      ```

  - Replace every inline `{ id: 'coco', mealsPerDay: n }` with `cat('coco', n)`.
  - In "shares stock between pets" and "still plans a food one pet refused for another pet", use `cat('coco', 1)` and `dog('milo', 1)`. Rename the first test to "shares stock between species".

- [ ] **Step 2: Write the failing tests** (append inside `describe('planMeals')`)

```ts
  describe('pets of one species', () => {
    it('get the same food at every meal', () => {
      const plan = planMeals({ ...base, pets: [cat('coco'), cat('milo')], products: [food('a'), food('b'), food('c')], events: [], now: NOW, days: 2 });
      expect(ids(plan.get('coco') ?? [])).toEqual(['a', 'b', 'c', 'a']);
      expect(ids(plan.get('milo') ?? [])).toEqual(['a', 'b', 'c', 'a']);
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
  });

  it('never groups pets of species "other"', () => {
    const pets = [{ id: 'bun', species: 'other' as const, mealsPerDay: 1 }, { id: 'tweet', species: 'other' as const, mealsPerDay: 1 }];
    const plan = planMeals({ ...base, pets, products: [food('a', { onHand: 1 }), food('b')], events: [], now: NOW, days: 1 });
    expect(ids(plan.get('bun') ?? [])).toEqual(['a']);
    expect(ids(plan.get('tweet') ?? [])).toEqual(['b']);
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
```

- [ ] **Step 3: Run the tests and watch them fail.** Run `npx vitest run src/feeding.test.ts`. Expected: type errors (no `species` on `PlanPet`, no `seafood` on `PlanProduct`) and the new tests failing.

- [ ] **Step 4: Implement** (in `feeding.ts`)

Add the imports `import { isSeafood } from './seafood';` and `import type { Product, Species, StockEvent } from './schemas';`.

Change the types:

```ts
export type PlanProduct = Pick<Product, 'name' | 'category' | 'onHand' | 'archived' | 'verdict' | 'petIds' | 'seafood'> & {
  id: string;
};
export type PlanPet = { id: string; species: Species; mealsPerDay: number };
```

Replace the doc comment and body of `planMeals` from `const maxMeals` to the end:

```ts
/**
 * The meal plan (spec section 8): per pet, today's remaining meals and then
 * `mealsPerDay` a day. Cats share one plan and dogs share one plan; seafood
 * comes first; foods rotate (loved ones about twice as often); and the plan
 * never uses more than is on hand. Deterministic for the same input.
 */
```

```ts
  // Cats plan together and dogs plan together; each "other" pet plans alone.
  const groups = new Map<string, PetState[]>();
  for (const state of states) {
    const key = state.pet.species === 'other' ? `pet:${state.pet.id}` : state.pet.species;
    groups.set(key, [...(groups.get(key) ?? []), state]);
  }

  /** Plans one meal for `members` together; false when no food fits all of them. */
  function planTogether(members: readonly PetState[], day: number, meal: number): boolean {
    const [first, ...rest] = members;
    if (!first) {
      return false;
    }
    const portionOf = (state: PetState, id: string) => state.portion.get(id) ?? 1;
    const need = (id: string) => roundCount(members.reduce((sum, state) => sum + portionOf(state, id), 0));
    const lovedBy = (id: string) => members.some((state) => input.loved.get(state.pet.id)?.has(id) === true);
    const wasPrevious = (id: string) => members.some((state) => state.previous === id);
    const eatenToday = (id: string) => members.some((state) => state.eatenOnDay.has(id));
    // How overdue a food is: meals since a member last had it (the most recent member counts;
    // never: Infinity), doubled when any member loved it.
    const overdue = (id: string) => {
      const gap = Math.min(
        ...members.map((state) => {
          const last = state.lastMeal.get(id);
          return last === undefined ? Infinity : state.nextMeal - last;
        }),
      );
      return lovedBy(id) ? gap * LOVED_WEIGHT : gap;
    };
    const options = first.candidates.filter(
      (p) =>
        rest.every((state) => state.candidates.some((c) => c.id === p.id)) && (stock.get(p.id) ?? 0) >= need(p.id),
    );
    options.sort(
      (a, b) =>
        Number(wasPrevious(a.id)) - Number(wasPrevious(b.id)) ||
        Number(!isSeafood(a)) - Number(!isSeafood(b)) ||
        Number(eatenToday(a.id)) - Number(eatenToday(b.id)) ||
        // Two never-eaten foods give Infinity - Infinity = NaN, which is falsy, so the next rule decides.
        overdue(b.id) - overdue(a.id) ||
        Number(!lovedBy(a.id)) - Number(!lovedBy(b.id)) ||
        (stock.get(a.id) ?? 0) - (stock.get(b.id) ?? 0) ||
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) ||
        a.id.localeCompare(b.id),
    );
    const pick = options[0];
    if (!pick) {
      return false;
    }
    stock.set(pick.id, roundCount((stock.get(pick.id) ?? 0) - need(pick.id)));
    for (const state of members) {
      state.lastMeal.set(pick.id, state.nextMeal);
      state.nextMeal += 1;
      state.previous = pick.id;
      state.eatenOnDay.add(pick.id);
      state.slots.push({ day, meal, productId: pick.id, portion: portionOf(state, pick.id) });
    }
    return true;
  }

  const maxMeals = Math.max(0, ...input.pets.map((p) => p.mealsPerDay));

  for (let day = 0; day < input.days; day++) {
    if (day > 0) {
      for (const state of states) {
        state.eatenOnDay = new Set();
      }
    }
    for (let meal = 1; meal <= maxMeals; meal++) {
      for (const group of groups.values()) {
        const members = group.filter(
          (state) => meal <= state.pet.mealsPerDay && !(day === 0 && meal <= state.doneToday),
        );
        if (members.length === 0 || planTogether(members, day, meal)) {
          continue;
        }
        // No food fits them all: plan each one alone.
        for (const state of members) {
          if (members.length === 1 || !planTogether([state], day, meal)) {
            state.slots.push({ day, meal, productId: null, portion: 1 });
          }
        }
      }
    }
  }
  return new Map(states.map((state) => [state.pet.id, state.slots]));
```

Also remove the now-unused `loved`, `portionOf` and `overdue` locals from the old loop. The whole old `for (let day …)` block is replaced by the block above.

- [ ] **Step 5: Run the tests again.** Run `npx vitest run src/feeding.test.ts`, then `npm test -w @kibblr/core` and `npx tsc --noEmit -p packages/core`. Expected: PASS. If an expected sequence in a new test is off, trace the sort rules by hand before changing the test or the code, and say which one you changed and why.

- [ ] **Step 6: Commit.** Message: "Core: shared plan per species, seafood first".

### Task 4: App wiring

**Files:**
- `apps/mobile/src/features/feeding/hooks.ts`
- `apps/mobile/app/product/new.tsx`
- `apps/mobile/src/features/inventory/product-form.tsx`
- `apps/mobile/app/product/[id]/index.tsx`

- [ ] **Step 1: Plan hook.** In `useMealPlan`, change the pets mapping to `pets.map((p) => ({ id: p.id, species: p.species, mealsPerDay: p.mealsPerDay }))`.

- [ ] **Step 2: Blank form.** In `app/product/new.tsx`, add `seafood: null,` after `reorderUrl: '',` in the blank `initial`.

- [ ] **Step 3: Seafood switch.** In `product-form.tsx`:
  - Add `PLANNED_CATEGORIES` and `nameLooksSeafood` to the `@kibblr/core` import.
  - Add `Switch` to the `react-native` import.
  - Insert this after the "Who eats it" block:

```tsx
      {PLANNED_CATEGORIES.has(form.category) ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <Text style={[typography.bodyStrong, { color: colors.text }]}>Seafood</Text>
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              Fish or shellfish. The meal plan suggests seafood first.
            </Text>
          </View>
          <Switch
            accessibilityLabel="Seafood"
            value={form.seafood ?? nameLooksSeafood(form.name)}
            onValueChange={(seafood) => update({ seafood })}
            trackColor={{ true: colors.primary, false: colors.border }}
            ios_backgroundColor={colors.border}
          />
        </View>
      ) : null}
```

  While `seafood` is null the switch follows the name as it's typed. The first flip saves an explicit choice.

- [ ] **Step 4: Detail subtitle.** In `app/product/[id]/index.tsx`:
  - Add `isSeafood` and `PLANNED_CATEGORIES` to the `@kibblr/core` import.
  - Replace the subtitle text `{product.brand || CATEGORY_DISPLAY[product.category].label}` with:

```tsx
            {[
              product.brand || CATEGORY_DISPLAY[product.category].label,
              PLANNED_CATEGORIES.has(product.category) && isSeafood(product) ? 'Seafood' : null,
            ]
              .filter(Boolean)
              .join(' · ')}
```

- [ ] **Step 5: Check.**
  - From `apps/mobile`, run `npx tsc --noEmit` and `npx eslint src app`.
  - From the repo root, run `npm run check`. Expected: exit 0.
  - Fix any app test fixture that now needs `seafood: null` or `species`.

- [ ] **Step 6: Commit.** Message: "App: seafood switch, species in the meal plan".

### Task 5: Verify

- [ ] Run `npm run check` from the root. Expected: exit 0.
- [ ] Bundle check: from PowerShell in `apps/mobile`, run `npx expo export --platform ios --output-dir <scratchpad>`. Expected: success. Then delete the output.
- [ ] Phone checklist (Expo Go):
  1. With two cats, the Today card suggests the same food for both. The 7-day plan shows the same food for both at each meal.
  2. With a tuna or salmon food in stock, it's suggested before chicken. With one seafood food, it alternates with chicken.
  3. Edit a food called "Chicken & Tuna": the Seafood switch is on. Flip it off and save: the subtitle loses "Seafood" and the plan stops preferring it.
  4. Feed one cat only. The other cat's suggestion is unchanged. After both are fed, the next meal matches again.
- [ ] Ship as an EAS Update once merged. This is JS-only, with no rules deploy.
