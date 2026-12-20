# Feeding log, meal rotation, Today card and NEW items — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Log which pet ate which wet food, suggest a rotating 7-day meal plan from that history, show pet photos with the next meal on Inventory, and make newly added products easy to find.

**Architecture:** All decisions live in a new pure module `packages/core/src/feeding.ts` (Vitest, tests first): `mealsToday`, `lastPortion`, `isNewProduct`, `planMeals`. The app reads the 30-day event window it already loads, the pets, the products and a few ratings, and renders: a Today card on Inventory, a Fed sheet (`app/feed/[petId].tsx`), a 7-day plan screen (`app/plan.tsx`), a New section with a NEW badge. A feeding is an ordinary `applyStockChange` with `method: 'feeding'` and the pet id; nothing about the plan is stored.

**Tech Stack:** TypeScript strict, Zod v4, Vitest (core), Expo SDK 58 + expo-router, React Native, Firebase JS SDK (Firestore), zustand + AsyncStorage (already installed). No new dependencies, no rules change, no native change (ships by EAS Update).

**Spec:** `KIBBLR_DESIGN.md` sections 4, 5.1, 6.2, 6.3, 6.7, 6.11, 8.

**Conventions to keep (CLAUDE.md):** no hex in components (use `useTheme()`), Firestore only through `src/firebase/repositories`, stock only through `applyStockChange`, run `npm run check` from the repo root before every commit, commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Run Expo commands from PowerShell, not Git Bash (Metro can't resolve `@kibblr/core` from Git Bash on this machine).

---

## File map

| File | Change | Responsibility |
|---|---|---|
| `packages/core/src/feeding.ts` | create | Pure feeding logic: undo pairing, meals today, last portion, NEW, meal plan |
| `packages/core/src/feeding.test.ts` | create | Its tests |
| `packages/core/src/schemas.ts` | modify | `mealsPerDay` on pets |
| `packages/core/src/pets.ts` (+ test) | modify | `PetFields` carries `mealsPerDay` |
| `packages/core/src/index.ts` | modify | Exports |
| `apps/mobile/src/features/pets/pet-form.tsx` | modify | Meals-a-day chips |
| `apps/mobile/app/pet/new.tsx`, `app/pet/[id]/edit.tsx` | modify | Pass `mealsPerDay` |
| `apps/mobile/src/features/inventory/use-stock-actions.ts` | modify | Optional `petId`, carried into Undo |
| `apps/mobile/src/features/inventory/hooks.ts` | modify | `useRecentEvents` (shared by learned rates and feeding) |
| `apps/mobile/src/firebase/repositories/ratings.ts` | modify | `watchLatestRatings` for several products |
| `apps/mobile/src/features/feeding/hooks.ts` | create | `useRatingSignals`, `useMealPlan` |
| `apps/mobile/src/features/feeding/opened-store.ts` | create | Per-phone opened product ids |
| `apps/mobile/src/features/feeding/today-card.tsx` | create | Pet photos, next meal, Fed, filter |
| `apps/mobile/src/features/feeding/meal-label.ts` | create | "Breakfast"/"Meal 2", day names |
| `apps/mobile/app/feed/[petId].tsx` | create | Fed sheet |
| `apps/mobile/app/plan.tsx` | create | 7-day plan |
| `apps/mobile/app/_layout.tsx` | modify | Register the two routes |
| `apps/mobile/app/(tabs)/index.tsx` | modify | Today card, New section, drop pet chips |
| `apps/mobile/src/features/inventory/inventory-row.tsx` | modify | NEW badge |
| `apps/mobile/src/components/new-badge.tsx` | create | The badge |
| `apps/mobile/app/product/[id]/index.tsx` | modify | Mark opened |
| `apps/mobile/src/components/toast.tsx`, `src/features/scan/result-card.tsx` | modify | Optional second action |
| `apps/mobile/app/product/new.tsx` | modify | "View" on the new product's toast |
| `KIBBLR_DESIGN.md` | modify | "fewest on hand" tie-break wording |

---

### Task 1: `mealsToday` and `lastPortion` (core)

**Files:**
- Create: `packages/core/src/feeding.ts`
- Create: `packages/core/src/feeding.test.ts`

Undo rule (spec 8): an undo of a feeding is an `add` event with note `"undo"`, method `feeding`, the same pet and product, recorded after it. Task 6 makes the app write the pet id on that undo.

- [ ] **Step 1: Write the failing tests**

```ts
// packages/core/src/feeding.test.ts
import { describe, expect, it } from 'vitest';

import { lastPortion, mealsToday } from './feeding';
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
```

- [ ] **Step 2: Run the tests to see them fail**

Run (repo root): `npm test -w @kibblr/core -- feeding`
Expected: FAIL, `Cannot find module './feeding'` (or "does not provide an export").

- [ ] **Step 3: Write the implementation**

```ts
// packages/core/src/feeding.ts
import { startOfLocalDay } from './prediction';
import type { StockEvent } from './schemas';

/**
 * Feeding log and meal plan (spec sections 6.11 and 8). All pure: the app
 * passes the last 30 days of events, the pets and the products.
 */

/** The event fields feeding needs; a subset of `StockEvent`. */
export type FeedEvent = Pick<StockEvent, 'productId' | 'petId' | 'type' | 'method' | 'delta' | 'note' | 'createdAt'>;

/** One feeding that still stands (not undone). */
export type Feeding = { petId: string; productId: string; portion: number; at: Date };

/**
 * Feedings that were not undone, oldest first. An undo is an `add` with note
 * "undo", method `feeding`, the same pet and product; it cancels the latest
 * earlier feeding of that pet and product.
 */
export function standingFeedings(events: readonly FeedEvent[]): Feeding[] {
  const sorted = [...events]
    .filter((e) => e.method === 'feeding' && e.petId !== null)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const standing: Feeding[] = [];
  for (const event of sorted) {
    const petId = event.petId as string;
    if (event.type === 'remove') {
      standing.push({ petId, productId: event.productId, portion: -event.delta, at: event.createdAt });
    } else if (event.type === 'add' && event.note === 'undo') {
      for (let i = standing.length - 1; i >= 0; i--) {
        const f = standing[i];
        if (f && f.petId === petId && f.productId === event.productId) {
          standing.splice(i, 1);
          break;
        }
      }
    }
  }
  return standing;
}

/** Meals the pet has had since the start of today (spec 6.11). */
export function mealsToday(events: readonly FeedEvent[], petId: string, now: Date): number {
  const start = startOfLocalDay(now).getTime();
  return standingFeedings(events).filter((f) => f.petId === petId && f.at.getTime() >= start).length;
}

/** The pet's latest standing portion of a product, in packages; null if never fed. */
export function lastPortion(events: readonly FeedEvent[], petId: string, productId: string): number | null {
  const mine = standingFeedings(events).filter((f) => f.petId === petId && f.productId === productId);
  return mine.at(-1)?.portion ?? null;
}
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `npm test -w @kibblr/core -- feeding`
Expected: PASS (6 tests).

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/feeding.ts packages/core/src/feeding.test.ts
git commit -m "Core: meals today and last portion from feedings

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: `isNewProduct` (core)

**Files:**
- Modify: `packages/core/src/feeding.ts`
- Modify: `packages/core/src/feeding.test.ts`

- [ ] **Step 1: Write the failing tests** (append to `feeding.test.ts`; add `isNewProduct, NEW_PRODUCT_DAYS` to the import)

```ts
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
```

- [ ] **Step 2: Run to see it fail**

Run: `npm test -w @kibblr/core -- feeding`
Expected: FAIL, `isNewProduct is not a function`.

- [ ] **Step 3: Implement** (append to `feeding.ts`)

```ts
/** How long a product counts as new (spec 6.2). */
export const NEW_PRODUCT_DAYS = 3;

/** New: added in the last 3 days and not yet opened on this phone. */
export function isNewProduct(
  product: { id: string; createdAt: Date },
  now: Date,
  openedIds: ReadonlySet<string>,
): boolean {
  const age = now.getTime() - product.createdAt.getTime();
  return age < NEW_PRODUCT_DAYS * 86_400_000 && !openedIds.has(product.id);
}
```

- [ ] **Step 4: Run to see it pass**

Run: `npm test -w @kibblr/core -- feeding`
Expected: PASS (8 tests).

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/feeding.ts packages/core/src/feeding.test.ts
git commit -m "Core: isNewProduct

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: `planMeals` (core)

**Files:**
- Modify: `packages/core/src/feeding.ts`
- Modify: `packages/core/src/feeding.test.ts`

Rules (spec 8): candidates are wet or pate, not archived, `onHand > 0`, verdict not `skip`, `petIds` empty or including the pet, not refused by the pet. Slots in time order (day, meal, then pet order), sharing a projected stock. Pick by, in order: not the pet's previous meal; not already eaten or planned by that pet that day; least recently eaten or planned (never first); loved; fewest on hand; name. Portion is `lastPortion ?? 1`. No candidate → `productId: null`.

- [ ] **Step 1: Write the failing tests** (append; add `planMeals` and type `PlanProduct` to the import)

```ts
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

  it("uses the pet's last portion and plans stock by it", () => {
    const events = [fed('coco', 'a', 0.5, at(3, 8))];
    const plan = planMeals({ ...base, pets: [{ id: 'coco', mealsPerDay: 1 }], products: [food('a', { onHand: 1 })], events, now: NOW, days: 3 });
    expect(plan.get('coco')?.map((s) => [s.productId, s.portion])).toEqual([
      ['a', 0.5],
      ['a', 0.5],
      [null, 1],
    ]);
  });
});
```

- [ ] **Step 2: Run to see it fail**

Run: `npm test -w @kibblr/core -- feeding`
Expected: FAIL, `planMeals is not a function`.

- [ ] **Step 3: Implement** (append to `feeding.ts`; add `import { roundCount } from './count';` and `Product` to the schemas type import)

```ts
/** Food types the plan rotates (spec 6.11); dry food, treats and supplements are not planned. */
export const PLANNED_CATEGORIES: ReadonlySet<string> = new Set(['wet', 'pate']);

export type PlanProduct = Pick<Product, 'name' | 'category' | 'onHand' | 'archived' | 'verdict' | 'petIds'> & {
  id: string;
};
export type PlanPet = { id: string; mealsPerDay: number };

/** One planned meal: day 0 is today; meal is 1-based within the day. */
export type MealSlot = { day: number; meal: number; productId: string | null; portion: number };

export type PlanInput = {
  pets: readonly PlanPet[];
  products: readonly PlanProduct[];
  events: readonly FeedEvent[];
  /** Per pet, products whose latest rating by that pet is "refused". */
  refused: ReadonlyMap<string, ReadonlySet<string>>;
  /** Per pet, products whose latest rating by that pet is "loved". */
  loved: ReadonlyMap<string, ReadonlySet<string>>;
  now: Date;
  days: number;
};

/** True when `product` can be planned for `petId` at all (ignoring stock left in the plan). */
function eligible(product: PlanProduct, petId: string, refused: ReadonlySet<string> | undefined): boolean {
  return (
    PLANNED_CATEGORIES.has(product.category) &&
    !product.archived &&
    product.onHand > 0 &&
    product.verdict !== 'skip' &&
    (product.petIds.length === 0 || product.petIds.includes(petId)) &&
    !refused?.has(product.id)
  );
}

/**
 * The meal plan (spec section 8): per pet, today's remaining meals and then
 * `mealsPerDay` a day, rotating foods and never planning more than is on hand.
 * Deterministic for the same input.
 */
export function planMeals(input: PlanInput): Map<string, MealSlot[]> {
  const feedings = standingFeedings(input.events);
  const todayStart = startOfLocalDay(input.now).getTime();
  const stock = new Map(input.products.map((p) => [p.id, p.onHand]));

  type PetState = {
    pet: PlanPet;
    candidates: PlanProduct[];
    lastEaten: Map<string, number>;
    portion: Map<string, number>;
    previous: string | null;
    eatenOnDay: Set<string>;
    doneToday: number;
  };

  const states: PetState[] = input.pets.map((pet) => {
    const mine = feedings.filter((f) => f.petId === pet.id);
    const lastEaten = new Map<string, number>();
    const portion = new Map<string, number>();
    for (const f of mine) {
      lastEaten.set(f.productId, f.at.getTime());
      portion.set(f.productId, f.portion);
    }
    const today = mine.filter((f) => f.at.getTime() >= todayStart);
    return {
      pet,
      candidates: input.products.filter((p) => eligible(p, pet.id, input.refused.get(pet.id))),
      lastEaten,
      portion,
      previous: mine.at(-1)?.productId ?? null,
      eatenOnDay: new Set(today.map((f) => f.productId)),
      doneToday: today.length,
    };
  });

  const plan = new Map<string, MealSlot[]>(input.pets.map((pet) => [pet.id, []]));
  const maxMeals = Math.max(0, ...input.pets.map((p) => p.mealsPerDay));
  // Planned meals sort after every real feeding.
  let clock = input.now.getTime();

  for (let day = 0; day < input.days; day++) {
    if (day > 0) {
      for (const state of states) {
        state.eatenOnDay = new Set();
      }
    }
    for (let meal = 1; meal <= maxMeals; meal++) {
      for (const state of states) {
        if (meal > state.pet.mealsPerDay || (day === 0 && meal <= state.doneToday)) {
          continue;
        }
        const loved = input.loved.get(state.pet.id);
        const portionOf = (id: string) => state.portion.get(id) ?? 1;
        const options = state.candidates.filter((p) => (stock.get(p.id) ?? 0) >= portionOf(p.id));
        options.sort(
          (a, b) =>
            Number(a.id === state.previous) - Number(b.id === state.previous) ||
            Number(state.eatenOnDay.has(a.id)) - Number(state.eatenOnDay.has(b.id)) ||
            (state.lastEaten.get(a.id) ?? -Infinity) - (state.lastEaten.get(b.id) ?? -Infinity) ||
            Number(!loved?.has(a.id)) - Number(!loved?.has(b.id)) ||
            (stock.get(a.id) ?? 0) - (stock.get(b.id) ?? 0) ||
            a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) ||
            a.id.localeCompare(b.id),
        );
        const pick = options[0];
        const slots = plan.get(state.pet.id) as MealSlot[];
        if (!pick) {
          slots.push({ day, meal, productId: null, portion: 1 });
          continue;
        }
        const portion = portionOf(pick.id);
        stock.set(pick.id, roundCount((stock.get(pick.id) ?? 0) - portion));
        clock += 1;
        state.lastEaten.set(pick.id, clock);
        state.previous = pick.id;
        state.eatenOnDay.add(pick.id);
        slots.push({ day, meal, productId: pick.id, portion });
      }
    }
  }
  return plan;
}
```

Note on the "fewest on hand" tie-break: it compares the projected stock, so a food that is nearly gone gets used up first.

- [ ] **Step 4: Run to see it pass**

Run: `npm test -w @kibblr/core -- feeding`
Expected: PASS (18 tests). If "breaks ties" fails because `c` (loved) is not first, check the comparator order: previous → same day → last eaten → loved → stock → name.

- [ ] **Step 5: Export from core** — add to `packages/core/src/index.ts` (after the pets exports):

```ts
export {
  NEW_PRODUCT_DAYS,
  PLANNED_CATEGORIES,
  isNewProduct,
  lastPortion,
  mealsToday,
  planMeals,
  standingFeedings,
} from './feeding';
export type { FeedEvent, Feeding, MealSlot, PlanInput, PlanPet, PlanProduct } from './feeding';
```

- [ ] **Step 6: Spec wording** — in `KIBBLR_DESIGN.md` section 8, `planMeals` bullet, replace `then loved, then the shortest runway, then name.` with `then loved, then fewest left in the plan's stock, then name.`

- [ ] **Step 7: Check and commit**

Run (repo root): `npm run check`
Expected: lint, typecheck and all tests pass.

```bash
git add packages/core/src KIBBLR_DESIGN.md
git commit -m "Core: planMeals rotation

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Pets get `mealsPerDay`

**Files:**
- Modify: `packages/core/src/schemas.ts:49-55`
- Modify: `packages/core/src/pets.ts:12` (and `validatePetForm`)
- Modify: `packages/core/src/pets.test.ts`
- Modify: `apps/mobile/src/features/pets/pet-form.tsx`
- Modify: `apps/mobile/app/pet/new.tsx`, `apps/mobile/app/pet/[id]/edit.tsx`

- [ ] **Step 1: Failing tests** — in `pets.test.ts`, change every `{ name, species, photo }` literal passed to `validatePetForm` / `newPetDraft` / expected `fields` to include `mealsPerDay: 2`, and add:

```ts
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
```

- [ ] **Step 2: Run to see failures**

Run: `npm test -w @kibblr/core -- pets`
Expected: FAIL (type errors / `mealsPerDay` undefined).

- [ ] **Step 3: Implement**

`schemas.ts`, in `petSchema` after `photo: photoSchema,`:

```ts
  /** Meals a day, for the meal plan (spec 6.7); older pets read as 2. */
  mealsPerDay: z.int().min(1).max(4).default(2),
```

`pets.ts`:

```ts
export type PetFields = Pick<Pet, 'name' | 'species' | 'photo' | 'mealsPerDay'>;
```

and in `validatePetForm` return `{ ok: true, fields: { name, species: input.species, photo: input.photo, mealsPerDay: input.mealsPerDay } }`.

- [ ] **Step 4: Run to see pass**

Run: `npm test -w @kibblr/core -- pets`
Expected: PASS.

- [ ] **Step 5: Pet form** — in `pet-form.tsx` add, after the Species block:

```tsx
const MEAL_OPTIONS = (['1', '2', '3', '4'] as const).map((value) => ({ value, label: value }));
```

(at module level, next to `SPECIES_OPTIONS`) and in the JSX after the Species `<View>`:

```tsx
      <View style={{ gap: spacing.xs }}>
        <Text style={[typography.caption, { color: colors.textMuted }]}>Meals a day</Text>
        <Chips
          label="Meals a day"
          options={MEAL_OPTIONS}
          selected={String(form.mealsPerDay) as (typeof MEAL_OPTIONS)[number]['value']}
          onSelect={(value) => setForm((current) => ({ ...current, mealsPerDay: Number(value) }))}
        />
      </View>
```

`app/pet/new.tsx`: `initial={{ name: '', species: 'cat', photo: null, mealsPerDay: 2 }}`.
`app/pet/[id]/edit.tsx`: `initial={{ name: pet.name, species: pet.species, photo: pet.photo, mealsPerDay: pet.mealsPerDay }}`.

- [ ] **Step 6: Check and commit**

Run (repo root): `npm run check` → all pass.

```bash
git add packages/core/src apps/mobile/src/features/pets/pet-form.tsx apps/mobile/app/pet
git commit -m "Meals a day on pets

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Stock actions carry the pet (and into Undo)

**Files:**
- Modify: `apps/mobile/src/features/inventory/use-stock-actions.ts`

- [ ] **Step 1: Implement** — change `undo` and `change`:

```ts
  async function undo(result: StockChangeResult, method: EventMethod, petId: string | null) {
    try {
      await applyStockChange(ctx, {
        productId: result.product.id,
        delta: undoDelta(result.change.applied),
        method,
        petId,
        note: 'undo',
      });
```

```ts
  async function run(write: () => Promise<StockChangeResult>, method: EventMethod, petId: string | null = null) {
    try {
      const result = await write();
      const message = stockChangeMessage(result.change, result.product);
      show(
        result.eventId === null
          ? { message }
          : { message, action: { label: 'Undo', onPress: () => void undo(result, method, petId) } },
      );
```

```ts
    /** Adds (positive) or removes (negative) packages; `petId` names who ate it (feeding). */
    change: (productId: string, delta: number, method: EventMethod = 'manual', petId: string | null = null) =>
      run(() => applyStockChange(ctx, { productId, delta, method, petId }), method, petId),
```

Also update the doc comment: "Undo of a feeding keeps its pet, so `mealsToday` can pair them (spec 8)."

- [ ] **Step 2: Check and commit**

Run (repo root): `npm run check` → pass (existing callers pass 2–3 args; still valid).

```bash
git add apps/mobile/src/features/inventory/use-stock-actions.ts
git commit -m "Feeding stock changes keep the pet, Undo too

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Data hooks — recent events, rating signals, meal plan

**Files:**
- Modify: `apps/mobile/src/features/inventory/hooks.ts:62-76`
- Modify: `apps/mobile/src/firebase/repositories/ratings.ts`
- Create: `apps/mobile/src/features/feeding/hooks.ts`

- [ ] **Step 1: `useRecentEvents`** — in `inventory/hooks.ts`, split `useLearnedRates`:

```ts
/** The household's events from the last 30 days, live (learned rates and feeding). */
export function useRecentEvents() {
  const { householdId } = useSignedIn();
  const today = startOfLocalDay(new Date());
  const since = new Date(today.getTime() - LEARN_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  return useSubscription<WithId<StockEvent>[]>(
    `recentEvents:${householdId}:${String(today.getTime())}`,
    (onNext, onError) => watchRecentEvents(householdId, since, onNext, onError),
    "Couldn't load recent use.",
  );
}

export function useLearnedRates(): ReadonlyMap<string, number> {
  const events = useRecentEvents();
  const data = events.status === 'ready' ? events.data : null;
  // A new map only when the events change, so effects that depend on it don't rerun every render.
  return useMemo(() => (data ? learnedRates(data, new Date()) : NO_RATES), [data]);
}
```

(Keep the existing doc comment on `useLearnedRates`. Two identical listeners on one screen are shared by the Firestore SDK.)

- [ ] **Step 2: Repository** — append to `firebase/repositories/ratings.ts`:

```ts
/**
 * Live latest ratings of several products, at most `max` each (meal plan
 * refusals, spec 6.11). Calls `onNext` with every product's list each time
 * one changes. Returns one function that stops them all.
 */
export function watchRatingsOf(
  householdId: string,
  productIds: readonly string[],
  max: number,
  onNext: (byProduct: Map<string, WithId<Rating>[]>) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const byProduct = new Map<string, WithId<Rating>[]>();
  if (productIds.length === 0) {
    onNext(byProduct);
    return () => {};
  }
  const stops = productIds.map((productId) =>
    watchRatings(
      householdId,
      productId,
      { max },
      (ratings) => {
        byProduct.set(productId, ratings);
        if (byProduct.size === productIds.length) {
          onNext(new Map(byProduct));
        }
      },
      onError,
    ),
  );
  return () => stops.forEach((stop) => stop());
}
```

- [ ] **Step 3: Feeding hooks** — create `apps/mobile/src/features/feeding/hooks.ts`:

```ts
import { PLANNED_CATEGORIES, activePets, latestRatingByPet, planMeals } from '@kibblr/core';
import type { MealSlot, Pet, Product, Rating, WithId } from '@kibblr/core';
import { useMemo } from 'react';

import { useSignedIn } from '@/features/auth/auth-provider';
import { useProducts, useRecentEvents } from '@/features/inventory/hooks';
import { usePets } from '@/features/pets/hooks';
import { watchRatingsOf } from '@/firebase/repositories/ratings';
import { useSubscription } from '@/lib/use-subscription';

export const PLAN_DAYS = 7;

type Signals = { refused: Map<string, Set<string>>; loved: Map<string, Set<string>> };
const NO_SIGNALS: Signals = { refused: new Map(), loved: new Map() };

/**
 * Per pet, the planned foods it last rated "refused" or "loved". Reads ratings
 * only for wet and pate products whose `ratedBy` includes an active pet.
 */
export function useRatingSignals(products: readonly WithId<Product>[], pets: readonly WithId<Pet>[]): Signals {
  const { householdId } = useSignedIn();
  const petIds = new Set(pets.map((p) => p.id));
  const productIds = products
    .filter((p) => !p.archived && PLANNED_CATEGORIES.has(p.category) && p.ratedBy.some((id) => petIds.has(id)))
    .map((p) => p.id)
    .sort();
  const ratings = useSubscription<Map<string, WithId<Rating>[]>>(
    `ratingsOf:${householdId}:${productIds.join(',')}`,
    (onNext, onError) => watchRatingsOf(householdId, productIds, 20, onNext, onError),
    "Couldn't load ratings.",
  );
  const data = ratings.status === 'ready' ? ratings.data : null;
  return useMemo(() => {
    if (!data) {
      return NO_SIGNALS;
    }
    const signals: Signals = { refused: new Map(), loved: new Map() };
    for (const [productId, list] of data) {
      for (const [petId, rating] of latestRatingByPet(list)) {
        const bucket = rating.reaction === 'refused' ? signals.refused : rating.reaction === 'loved' ? signals.loved : null;
        if (!bucket) {
          continue;
        }
        const set = bucket.get(petId) ?? new Set<string>();
        set.add(productId);
        bucket.set(petId, set);
      }
    }
    return signals;
  }, [data]);
}

/** Live meal plan for every active pet (spec 6.11). */
export function useMealPlan() {
  const products = useProducts();
  const petsState = usePets();
  const events = useRecentEvents();
  const allProducts = products.status === 'ready' ? products.data : [];
  const pets = petsState.status === 'ready' ? activePets(petsState.data) : [];
  const signals = useRatingSignals(allProducts, pets);
  const eventData = events.status === 'ready' ? events.data : [];
  const ready = products.status === 'ready' && petsState.status === 'ready' && events.status === 'ready';

  const plan = useMemo(
    () =>
      planMeals({
        pets: pets.map((p) => ({ id: p.id, mealsPerDay: p.mealsPerDay })),
        products: allProducts,
        events: eventData,
        refused: signals.refused,
        loved: signals.loved,
        now: new Date(),
        days: PLAN_DAYS,
      }),
    // `pets` is rebuilt each render; key on its content.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(pets.map((p) => [p.id, p.mealsPerDay])), allProducts, eventData, signals],
  );

  return { ready, pets, products: allProducts, events: eventData, plan };
}
```

Drop `MealSlot` from the type import if lint reports it unused. If the repo's ESLint config has no `react-hooks/exhaustive-deps` rule, drop the disable comment.

- [ ] **Step 4: Check and commit**

Run (repo root): `npm run check` → pass.

```bash
git add apps/mobile/src/features/inventory/hooks.ts apps/mobile/src/firebase/repositories/ratings.ts apps/mobile/src/features/feeding/hooks.ts
git commit -m "Hooks for the meal plan: recent events, rating signals

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Fed sheet (`app/feed/[petId].tsx`)

**Files:**
- Create: `apps/mobile/src/features/feeding/meal-label.ts`
- Create: `apps/mobile/app/feed/[petId].tsx`
- Modify: `apps/mobile/app/_layout.tsx`

- [ ] **Step 1: Labels** — create `meal-label.ts`:

```ts
const NAMES: Record<number, string[]> = {
  1: ['Dinner'],
  2: ['Breakfast', 'Dinner'],
  3: ['Breakfast', 'Lunch', 'Dinner'],
  4: ['Breakfast', 'Lunch', 'Dinner', 'Late snack'],
};

/** "Breakfast", "Dinner", … for meal `meal` (1-based) of `perDay`. */
export function mealName(meal: number, perDay: number): string {
  return NAMES[perDay]?.[meal - 1] ?? `Meal ${String(meal)}`;
}

/** "Today", "Tomorrow", then the weekday ("Wednesday"). */
export function dayName(day: number, now: Date = new Date()): string {
  if (day === 0) return 'Today';
  if (day === 1) return 'Tomorrow';
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + day);
  return date.toLocaleDateString(undefined, { weekday: 'long' });
}
```

- [ ] **Step 2: Screen** — create `app/feed/[petId].tsx`:

```tsx
import { CONTAINER_LABELS, PLANNED_CATEGORIES, formatCount, lastPortion, mealsToday, parseNumber } from '@kibblr/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Chips } from '@/components/chips';
import { ProductImage } from '@/components/product-image';
import { TextField } from '@/components/text-field';
import { useToast } from '@/components/toast';
import { useSignedIn } from '@/features/auth/auth-provider';
import { useMealPlan } from '@/features/feeding/hooks';
import { mealName } from '@/features/feeding/meal-label';
import { CATEGORY_DISPLAY } from '@/features/inventory/category';
import { inventoryErrorMessage } from '@/features/inventory/errors';
import { useStockActions } from '@/features/inventory/use-stock-actions';
import { PetPhoto } from '@/features/pets/pet-photo';
import { updateProduct } from '@/firebase/repositories/products';
import { useTheme } from '@/theme';

const PORTIONS = [
  { value: '0.5', label: '½' },
  { value: '1', label: '1' },
  { value: 'custom', label: 'Other' },
] as const;
type PortionChoice = (typeof PORTIONS)[number]['value'];

/** Log a feeding (spec 6.11): the suggested food is picked; Log takes the portion out of stock. */
export default function FeedScreen() {
  const params = useLocalSearchParams<{ petId: string; productId?: string }>();
  const { colors, radius, spacing, typography, touchTarget } = useTheme();
  const { householdId } = useSignedIn();
  const toast = useToast();
  const actions = useStockActions();
  const { ready, pets, products, events, plan } = useMealPlan();
  const pet = pets.find((p) => p.id === params.petId);
  const suggested = plan.get(params.petId)?.[0]?.productId ?? null;
  const [picked, setPicked] = useState<string | null>(params.productId ?? null);
  const [choice, setChoice] = useState<PortionChoice | null>(null);
  const [custom, setCustom] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  if (!ready) {
    return <ActivityIndicator style={{ marginTop: spacing.xxl }} color={colors.primary} />;
  }
  if (!pet) {
    return <Text style={[typography.body, { color: colors.textMuted, padding: spacing.xl }]}>This pet no longer exists.</Text>;
  }

  const foods = products
    .filter((p) => !p.archived && p.onHand > 0 && PLANNED_CATEGORIES.has(p.category))
    .sort((a, b) => Number(b.id === suggested) - Number(a.id === suggested) || a.name.localeCompare(b.name));
  const productId = picked ?? suggested ?? foods[0]?.id ?? null;
  const product = foods.find((p) => p.id === productId) ?? null;
  const remembered = product ? (lastPortion(events, pet.id, product.id) ?? 1) : 1;
  const portionChoice: PortionChoice = choice ?? (remembered === 0.5 ? '0.5' : remembered === 1 ? '1' : 'custom');
  const portionText = portionChoice === 'custom' ? (choice === null ? String(remembered) : custom) : portionChoice;
  const done = mealsToday(events, pet.id, new Date());

  const petId = pet.id;

  async function log() {
    if (!product) return;
    const portion = parseNumber(portionText);
    if (portion === null || portion <= 0) {
      setError('Enter how much, like 0.5.');
      return;
    }
    setError(undefined);
    setSaving(true);
    const result = await actions.change(product.id, -portion, 'feeding', petId);
    setSaving(false);
    if (!result) return;
    if (product.autoDeduct) {
      Alert.alert(
        'Turn off auto-deduct?',
        `${product.name} is also taken out of stock every day automatically. Turn that off so feedings aren't counted twice?`,
        [
          { text: 'Keep it', style: 'cancel' },
          {
            text: 'Turn off',
            onPress: () =>
              void updateProduct(householdId, product.id, { autoDeduct: false }).catch((e: unknown) =>
                toast.show({ message: inventoryErrorMessage(e), tone: 'error' }),
              ),
          },
        ],
      );
    }
    router.back();
  }

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{ padding: spacing.xl, gap: spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <PetPhoto pet={pet} size={56} />
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
            Feed {pet.name}
          </Text>
          <Text style={[typography.caption, { color: colors.textMuted }]}>
            {done >= pet.mealsPerDay
              ? `All ${String(pet.mealsPerDay)} meals logged today`
              : `${mealName(done + 1, pet.mealsPerDay)} · ${String(done)} of ${String(pet.mealsPerDay)} today`}
          </Text>
        </View>
      </View>

      {foods.length === 0 ? (
        <Text style={[typography.body, { color: colors.textMuted }]}>No wet food in stock. Add some, or check Shopping.</Text>
      ) : (
        <View accessibilityRole="radiogroup" accessibilityLabel="Food" style={{ gap: spacing.sm }}>
          {foods.map((food) => {
            const active = food.id === productId;
            return (
              <Pressable
                key={food.id}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${food.name}${food.id === suggested ? ', suggested' : ''}, ${formatCount(food.onHand, food.container)} left`}
                onPress={() => {
                  setPicked(food.id);
                  setChoice(null);
                }}
                style={({ pressed }) => ({
                  minHeight: touchTarget + spacing.md,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  padding: spacing.md,
                  borderRadius: radius.lg,
                  borderWidth: 2,
                  borderColor: active ? colors.primary : 'transparent',
                  backgroundColor: pressed ? colors.surfaceRaised : colors.surface,
                })}>
                <ProductImage imageUrl={food.imageUrl} photo={food.photo} icon={CATEGORY_DISPLAY[food.category].icon} size={40} />
                <View style={{ flex: 1 }}>
                  <Text style={[typography.bodyStrong, { color: colors.text }]} numberOfLines={2}>
                    {food.name}
                  </Text>
                  <Text style={[typography.caption, { color: colors.textMuted }]}>
                    {food.id === suggested ? 'Suggested · ' : ''}
                    {formatCount(food.onHand, food.container)} left
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}

      {product ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={[typography.caption, { color: colors.textMuted }]}>
            How much ({CONTAINER_LABELS[product.container].many})
          </Text>
          <Chips label="Portion" options={PORTIONS} selected={portionChoice} onSelect={(v) => setChoice(v)} />
          {portionChoice === 'custom' ? (
            <TextField
              label="Amount"
              hideLabel
              value={portionText}
              onChangeText={(text) => {
                setChoice('custom');
                setCustom(text);
              }}
              keyboardType="decimal-pad"
              placeholder="0.75"
              error={error}
            />
          ) : null}
        </View>
      ) : null}

      <Button label="Log feeding" onPress={() => void log()} busy={saving} disabled={!product} />
    </ScrollView>
  );
}
```

If `TextField` has no `error` prop when `hideLabel` is set, keep `error` as it is (it exists on the product form).

- [ ] **Step 3: Register** — in `app/_layout.tsx`, after the `rate/[productId]` screen:

```tsx
        <Stack.Screen
          name="feed/[petId]"
          options={{ presentation: 'formSheet', headerShown: false, sheetAllowedDetents: [0.75, 1], sheetGrabberVisible: true }}
        />
        <Stack.Screen name="plan" options={{ title: 'Meal plan' }} />
```

- [ ] **Step 4: Typed routes** — `/feed/[petId]` and `/plan` must exist in `.expo/types/router.d.ts` before typecheck passes on links to them. Create a placeholder `app/plan.tsx` now so the route exists:

```tsx
export { default } from '@/features/feeding/plan-screen';
```

…and create `apps/mobile/src/features/feeding/plan-screen.tsx` in Task 9. Until then, temporarily write `app/plan.tsx` as:

```tsx
import { Text } from 'react-native';
export default function PlanScreen() {
  return <Text>Meal plan</Text>;
}
```

Then regenerate the types from PowerShell: in `apps/mobile`, run `npx expo start --offline --port 8099`, wait until `.expo/types/router.d.ts` contains `/feed/[petId]` and `/plan`, then stop it.

- [ ] **Step 5: Check and commit**

Run (repo root): `npm run check` → pass.

```bash
git add apps/mobile/app/feed apps/mobile/app/plan.tsx apps/mobile/app/_layout.tsx apps/mobile/src/features/feeding/meal-label.ts
git commit -m "Fed sheet: log a feeding with the suggested food

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Opened store and NEW badge

**Files:**
- Create: `apps/mobile/src/features/feeding/opened-store.ts`
- Create: `apps/mobile/src/components/new-badge.tsx`
- Modify: `apps/mobile/app/product/[id]/index.tsx`
- Modify: `apps/mobile/src/features/inventory/inventory-row.tsx`

- [ ] **Step 1: Store** — `opened-store.ts`:

```ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NEW_PRODUCT_DAYS } from '@kibblr/core';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type OpenedState = {
  /** Product id → when it was first opened on this phone (ms). */
  opened: Record<string, number>;
  markOpened: (productId: string) => void;
};

const KEEP_MS = NEW_PRODUCT_DAYS * 86_400_000;

/** Products opened on this phone, so their NEW badge goes away (spec 6.2). Entries older than 3 days are dropped. */
export const useOpenedProducts = create<OpenedState>()(
  persist(
    (set) => ({
      opened: {},
      markOpened: (productId) =>
        set((state) => {
          if (state.opened[productId]) return state;
          const now = Date.now();
          const kept = Object.fromEntries(Object.entries(state.opened).filter(([, at]) => now - at < KEEP_MS));
          return { opened: { ...kept, [productId]: now } };
        }),
    }),
    { name: 'kibblr.opened', storage: createJSONStorage(() => AsyncStorage), partialize: ({ opened }) => ({ opened }) },
  ),
);

/** The opened ids as a set, for `isNewProduct`. */
export function useOpenedIds(): ReadonlySet<string> {
  const opened = useOpenedProducts((s) => s.opened);
  return new Set(Object.keys(opened));
}
```

- [ ] **Step 2: Badge** — `components/new-badge.tsx`:

```tsx
import { Text, View } from 'react-native';

import { useTheme } from '@/theme';

/** "NEW" on a product added in the last 3 days (spec 6.2). */
export function NewBadge() {
  const { colors, radius, spacing, typography } = useTheme();
  return (
    <View
      accessibilityLabel="New"
      style={{ paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.primary }}>
      <Text style={[typography.caption, { color: colors.onPrimary, fontWeight: '700', letterSpacing: 0.5 }]}>NEW</Text>
    </View>
  );
}
```

- [ ] **Step 3: Mark opened** — in `app/product/[id]/index.tsx`, inside `ProductDetail` add:

```tsx
  const markOpened = useOpenedProducts((s) => s.markOpened);
  useEffect(() => markOpened(product.id), [markOpened, product.id]);
```

with imports `import { useEffect, useState } from 'react';` (merge with the existing `useState` import) and `import { useOpenedProducts } from '@/features/feeding/opened-store';`.

- [ ] **Step 4: Row** — in `inventory-row.tsx` add prop `isNew: boolean` to `Props` (doc: `/** Added in the last 3 days and not yet opened (spec 6.2). */`), destructure it, and change the badge row so a new product always shows it:

```tsx
            {status === 'ok' && product.verdict === 'undecided' && pets.length === 0 && !isNew ? null : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs }}>
                {isNew ? <NewBadge /> : null}
                {status === 'ok' ? null : <StatusBadge status={status} />}
                <VerdictBadge verdict={product.verdict} />
                <PetAvatars pets={pets} />
              </View>
            )}
```

Add `isNew ? 'new, ' : ''` at the start of the card's `accessibilityLabel`, and `import { NewBadge } from '@/components/new-badge';`.

- [ ] **Step 5: Check and commit** (Inventory passes `isNew` in Task 10; until then pass `isNew={false}` in `app/(tabs)/index.tsx` so typecheck passes.)

Run (repo root): `npm run check` → pass.

```bash
git add apps/mobile/src/features/feeding/opened-store.ts apps/mobile/src/components/new-badge.tsx apps/mobile/app/product apps/mobile/src/features/inventory/inventory-row.tsx "apps/mobile/app/(tabs)/index.tsx"
git commit -m "NEW badge for products added in the last 3 days

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: 7-day plan screen

**Files:**
- Create: `apps/mobile/src/features/feeding/plan-screen.tsx`
- Modify: `apps/mobile/app/plan.tsx`

- [ ] **Step 1: Screen** — `plan-screen.tsx`:

```tsx
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, SectionList, Text, View } from 'react-native';

import { EmptyState } from '@/components/empty-state';
import { PetPhoto } from '@/features/pets/pet-photo';
import { useTheme } from '@/theme';

import { PLAN_DAYS, useMealPlan } from './hooks';
import { dayName, mealName } from './meal-label';

/** Each day with every pet's planned meals (spec 6.11). Tap a meal to log it. */
export default function PlanScreen() {
  const { colors, radius, spacing, typography, touchTarget } = useTheme();
  const { ready, pets, products, plan } = useMealPlan();
  const names = new Map(products.map((p) => [p.id, p.name]));

  if (!ready) {
    return <ActivityIndicator style={{ marginTop: spacing.xxl }} color={colors.primary} />;
  }
  if (pets.length === 0) {
    return <EmptyState title="No pets yet" body="Add your pets on the Pets tab to plan their meals." />;
  }

  const sections = Array.from({ length: PLAN_DAYS }, (_, day) => ({
    title: dayName(day),
    data: pets.flatMap((pet) =>
      (plan.get(pet.id) ?? []).filter((s) => s.day === day).map((slot) => ({ pet, slot })),
    ),
  })).filter((s) => s.data.length > 0);

  return (
    <SectionList
      style={{ backgroundColor: colors.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: spacing.xxl }}
      sections={sections}
      keyExtractor={({ pet, slot }) => `${pet.id}:${String(slot.day)}:${String(slot.meal)}`}
      stickySectionHeadersEnabled={false}
      renderSectionHeader={({ section }) => (
        <Text
          accessibilityRole="header"
          style={[typography.bodyStrong, { color: colors.text, paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.sm }]}>
          {section.title}
        </Text>
      )}
      renderItem={({ item: { pet, slot } }) => {
        const food = slot.productId ? names.get(slot.productId) : null;
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${pet.name}, ${mealName(slot.meal, pet.mealsPerDay)}: ${food ?? 'nothing left to rotate'}`}
            accessibilityHint={food ? 'Logs this feeding' : 'Opens Shopping'}
            onPress={() =>
              slot.productId
                ? router.push({ pathname: '/feed/[petId]', params: { petId: pet.id, productId: slot.productId } })
                : router.push('/shopping')
            }
            style={({ pressed }) => ({
              minHeight: touchTarget + spacing.sm,
              marginHorizontal: spacing.lg,
              marginBottom: spacing.xs,
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              paddingHorizontal: spacing.md,
              borderRadius: radius.md,
              backgroundColor: pressed ? colors.surfaceRaised : colors.surface,
            })}>
            <PetPhoto pet={pet} size={32} />
            <View style={{ flex: 1 }}>
              <Text style={[typography.caption, { color: colors.textMuted }]}>
                {pet.name} · {mealName(slot.meal, pet.mealsPerDay)}
              </Text>
              <Text style={[typography.body, { color: food ? colors.text : colors.statusLow }]} numberOfLines={1}>
                {food ?? 'Nothing left to rotate'}
              </Text>
            </View>
          </Pressable>
        );
      }}
    />
  );
}
```

- [ ] **Step 2: Route** — replace `app/plan.tsx` with:

```tsx
export { default } from '@/features/feeding/plan-screen';
```

- [ ] **Step 3: Check and commit**

Run (repo root): `npm run check` → pass. (If `/shopping` is not a typed route, use `router.push('/(tabs)/shopping')`; check `.expo/types/router.d.ts`.)

```bash
git add apps/mobile/app/plan.tsx apps/mobile/src/features/feeding/plan-screen.tsx
git commit -m "7-day meal plan screen

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Today card and the new Inventory layout

**Files:**
- Create: `apps/mobile/src/features/feeding/today-card.tsx`
- Modify: `apps/mobile/app/(tabs)/index.tsx`

- [ ] **Step 1: Card** — `today-card.tsx`:

```tsx
import { mealsToday } from '@kibblr/core';
import { Link, router } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { PetPhoto } from '@/features/pets/pet-photo';
import { useTheme } from '@/theme';

import { useMealPlan } from './hooks';

type Props = {
  /** The pet the list is filtered by, or null for all. */
  selectedPetId: string | null;
  onSelectPet: (petId: string | null) => void;
};

const PHOTO = 72;

/**
 * Today (spec 6.2, 6.11): each active pet's photo, next suggested meal and a
 * Fed button. Tapping a photo filters Inventory by that pet; tap again for all.
 */
export function TodayCard({ selectedPetId, onSelectPet }: Props) {
  const { colors, radius, spacing, typography, touchTarget } = useTheme();
  const { ready, pets, products, events, plan } = useMealPlan();
  const names = new Map(products.map((p) => [p.id, p.name]));
  const now = new Date();

  if (!ready) {
    return null;
  }

  return (
    <View style={{ gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text accessibilityRole="header" style={[typography.bodyStrong, { color: colors.text }]}>
          Today
        </Text>
        {pets.length > 0 ? (
          <Link href="/plan" asChild>
            <Pressable accessibilityRole="button" hitSlop={8} style={{ minHeight: touchTarget - 16, justifyContent: 'center' }}>
              <Text style={[typography.bodyStrong, { color: colors.primary }]}>7-day plan ›</Text>
            </Pressable>
          </Link>
        ) : null}
      </View>

      {pets.length === 0 ? (
        <Pressable accessibilityRole="button" onPress={() => router.push('/pet/new')}>
          <Text style={[typography.body, { color: colors.textMuted }]}>
            Add your pets to plan meals. <Text style={{ color: colors.primary, fontWeight: '600' }}>Add a pet</Text>
          </Text>
        </Pressable>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.lg }}>
          {pets.map((pet) => {
            const done = mealsToday(events, pet.id, now);
            const next = plan.get(pet.id)?.[0];
            const nextName = next?.productId ? names.get(next.productId) : null;
            const allDone = done >= pet.mealsPerDay;
            const selected = selectedPetId === pet.id;
            return (
              <View key={pet.id} style={{ width: PHOTO + spacing.xxl, alignItems: 'center', gap: spacing.xs }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${pet.name}, ${selected ? 'showing only their food' : 'show only their food'}`}
                  onPress={() => onSelectPet(selected ? null : pet.id)}
                  style={({ pressed }) => ({
                    padding: 3,
                    borderRadius: radius.pill,
                    borderWidth: 3,
                    borderColor: selected ? colors.primary : 'transparent',
                    opacity: pressed ? 0.8 : 1,
                  })}>
                  <PetPhoto pet={pet} size={PHOTO} />
                </Pressable>
                <Text style={[typography.bodyStrong, { color: colors.text }]} numberOfLines={1}>
                  {pet.name}
                </Text>
                <Text style={[typography.caption, { color: colors.textMuted, textAlign: 'center' }]} numberOfLines={2}>
                  {allDone ? 'All fed today' : nextName ? `Next: ${nextName}` : 'Nothing to rotate'}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Log a feeding for ${pet.name}, ${String(done)} of ${String(pet.mealsPerDay)} meals today`}
                  onPress={() =>
                    router.push({
                      pathname: '/feed/[petId]',
                      params: next?.productId ? { petId: pet.id, productId: next.productId } : { petId: pet.id },
                    })
                  }
                  style={({ pressed }) => ({
                    minHeight: touchTarget - 8,
                    minWidth: PHOTO,
                    paddingHorizontal: spacing.md,
                    borderRadius: radius.pill,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: allDone ? colors.surfaceRaised : colors.primary,
                    opacity: pressed ? 0.85 : 1,
                  })}>
                  <Text style={[typography.bodyStrong, { color: allDone ? colors.text : colors.onPrimary }]}>
                    {allDone ? 'Fed ✓' : 'Fed'}
                  </Text>
                </Pressable>
                <Text style={[typography.caption, { color: colors.textMuted, fontVariant: ['tabular-nums'] }]}>
                  {done} of {pet.mealsPerDay}
                </Text>
              </View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}
```

- [ ] **Step 2: Inventory** — in `app/(tabs)/index.tsx`:

1. Imports: add `isNewProduct` to the `@kibblr/core` import; add `import { TodayCard } from '@/features/feeding/today-card';` and `import { useOpenedIds } from '@/features/feeding/opened-store';`; remove the now-unused `Chips` import only if nothing else uses it (the category chips still do — keep it).
2. After `const actions = useStockActions();` add `const openedIds = useOpenedIds();` and `const now = new Date();`.
3. Replace the sections block with:

```tsx
  const isNew = (item: { product: { id: string; createdAt: Date } }) => isNewProduct(item.product, now, openedIds);
  const fresh = [...lowOrOut, ...ok]
    .filter(isNew)
    .sort((a, b) => b.product.createdAt.getTime() - a.product.createdAt.getTime());
  const sections = [
    { title: `New · ${fresh.length}`, data: fresh },
    { title: `Low / Out · ${lowOrOut.filter((i) => !isNew(i)).length}`, data: lowOrOut.filter((i) => !isNew(i)) },
    { title: `In stock · ${ok.filter((i) => !isNew(i)).length}`, data: ok.filter((i) => !isNew(i)) },
  ].filter((section) => section.data.length > 0);
```

4. In `header`, put `<TodayCard selectedPetId={petId} onSelectPet={(id) => setPetFilter(id ?? 'all')} />` directly after `</TabHeader>` (outside the `all.length > 0` condition, so pets show before the first product), and delete the whole `filterPets.length > 0 ? (<Chips label="Pet" … />) : null` block.
5. In `renderItem`, pass `isNew={isNew(item)}` to `InventoryRow` (replacing Task 8's `isNew={false}`).

- [ ] **Step 3: Check and commit**

Run (repo root): `npm run check` → pass.

```bash
git add apps/mobile/src/features/feeding/today-card.tsx "apps/mobile/app/(tabs)/index.tsx"
git commit -m "Today card with pet photos on Inventory, New section

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: "View" on a new product's toast

**Files:**
- Modify: `apps/mobile/src/components/toast.tsx`
- Modify: `apps/mobile/src/features/scan/result-card.tsx`
- Modify: `apps/mobile/src/features/inventory/use-stock-actions.ts`
- Modify: `apps/mobile/app/product/new.tsx`

- [ ] **Step 1: Second action on toasts** — `toast.tsx`:

```ts
export type ToastOptions = {
  message: string;
  action?: { label: string; onPress: () => void };
  /** Shown before `action`, e.g. View next to Undo. */
  secondary?: { label: string; onPress: () => void };
  tone?: 'default' | 'error';
};
```

In `ToastView`, render before the `toast.action` button (same styles as it):

```tsx
        {toast.secondary ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={toast.secondary.label}
            onPress={() => {
              onDismiss();
              toast.secondary?.onPress();
            }}
            style={({ pressed }) => ({
              minHeight: touchTarget,
              minWidth: touchTarget,
              paddingHorizontal: spacing.md,
              justifyContent: 'center',
              alignItems: 'center',
              opacity: pressed ? 0.7 : 1,
            })}>
            <Text style={[typography.bodyStrong, { color: colors.primary }]}>{toast.secondary.label}</Text>
          </Pressable>
        ) : null}
```

and change `paddingRight: toast.action ? spacing.xs : spacing.lg` to `paddingRight: toast.action || toast.secondary ? spacing.xs : spacing.lg`.

`result-card.tsx`: render `result.secondary` the same way, before `result.action`:

```tsx
      {result.secondary ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            const secondary = result.secondary;
            onDismiss();
            secondary?.onPress();
          }}
          style={{ minHeight: touchTarget, justifyContent: 'center', paddingHorizontal: spacing.sm }}>
          <Text style={[typography.bodyStrong, { color: colors.primary }]}>{result.secondary.label}</Text>
        </Pressable>
      ) : null}
```

- [ ] **Step 2: Let callers add it** — in `use-stock-actions.ts`, give `run` and `change` an optional `extra?: Pick<ToastOptions, 'secondary'>` merged into the toast:

```ts
  async function run(
    write: () => Promise<StockChangeResult>,
    method: EventMethod,
    petId: string | null = null,
    extra: Pick<ToastOptions, 'secondary'> = {},
  ) {
    try {
      const result = await write();
      const message = stockChangeMessage(result.change, result.product);
      show(
        result.eventId === null
          ? { message, ...extra }
          : { message, ...extra, action: { label: 'Undo', onPress: () => void undo(result, method, petId) } },
      );
```

```ts
    change: (
      productId: string,
      delta: number,
      method: EventMethod = 'manual',
      petId: string | null = null,
      extra: Pick<ToastOptions, 'secondary'> = {},
    ) => run(() => applyStockChange(ctx, { productId, delta, method, petId }), method, petId, extra),
```

- [ ] **Step 3: New product** — in `app/product/new.tsx` `save`, after `productId` is known:

```ts
    const view = {
      label: 'View',
      onPress: () => router.push({ pathname: '/product/[id]', params: { id: productId } }),
    };
    if (startingCount > 0) {
      await actions.change(productId, startingCount, fromScan ? 'scan' : 'manual', null, { secondary: view });
    } else {
      notify({ message: `Added ${fields.name}.`, secondary: view });
    }
    router.back();
```

(From the scanner, View opens the product over the scanner; back returns to scanning.)

- [ ] **Step 4: Check and commit**

Run (repo root): `npm run check` → pass.

```bash
git add apps/mobile/src/components/toast.tsx apps/mobile/src/features/scan/result-card.tsx apps/mobile/src/features/inventory/use-stock-actions.ts apps/mobile/app/product/new.tsx
git commit -m "View button on a new product's toast

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: Verify, bundle, PR

- [ ] **Step 1: Full checks** (repo root): `npm run check` → lint, typecheck, core (~290), app and Worker tests pass.
- [ ] **Step 2: Bundle** (PowerShell, `apps/mobile`): `npx expo export --platform ios --output-dir $env:TEMP\kibblr-export` → "Exported". Delete the output folder afterwards.
- [ ] **Step 3: Phone checklist for the user (Expo Go):**
  1. Edit a pet: Meals a day shows 1–4; saving 3 sticks.
  2. Inventory: Today card shows each pet's photo, "Next: …", Fed, "0 of 2". Tapping a photo filters the list and rings the photo; tapping again clears it.
  3. Fed → suggested food is preselected; Log takes ½ or 1 out of stock; the toast Undo puts it back and the count goes back down.
  4. Feed the same pet again: the suggestion changes to a different food.
  5. A food with auto-deduct on asks to turn it off after logging.
  6. 7-day plan lists days with each pet's meals; no food twice in a row when there are two or more in stock; tapping a meal opens Fed with it picked.
  7. Scan a new barcode and save: toast shows View and Undo; the product appears under "New" with a NEW badge; opening it removes the badge.
- [ ] **Step 4: Push and open a PR** (only once the user asks): branch `feeding-rotation`; PR body ends with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`. Ships by EAS Update (JS only); no rules deploy.
