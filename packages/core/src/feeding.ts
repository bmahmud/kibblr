import { roundCount } from './count';
import { startOfLocalDay } from './prediction';
import type { Product, StockEvent } from './schemas';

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
    .filter((e): e is FeedEvent & { petId: string } => e.method === 'feeding' && e.petId !== null)
    // Same instant: the feeding (remove) comes before its undo (add).
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || Number(b.type === 'remove') - Number(a.type === 'remove'));
  const standing: Feeding[] = [];
  for (const event of sorted) {
    const petId = event.petId;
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

/** A loved food counts as this many times as overdue, so it comes up about twice as often (spec 8). */
const LOVED_WEIGHT = 2;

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
 * `mealsPerDay` a day, rotating foods (loved ones about twice as often) and
 * never planning more than is on hand. Deterministic for the same input.
 */
export function planMeals(input: PlanInput): Map<string, MealSlot[]> {
  const feedings = standingFeedings(input.events);
  const todayStart = startOfLocalDay(input.now).getTime();
  const stock = new Map(input.products.map((p) => [p.id, p.onHand]));

  type PetState = {
    pet: PlanPet;
    candidates: PlanProduct[];
    /** Meal number (counting this pet's past and planned meals) when each food was last eaten. */
    lastMeal: Map<string, number>;
    /** The number the next meal gets. */
    nextMeal: number;
    portion: Map<string, number>;
    previous: string | null;
    eatenOnDay: Set<string>;
    doneToday: number;
    slots: MealSlot[];
  };

  const states: PetState[] = input.pets.map((pet) => {
    const mine = feedings.filter((f) => f.petId === pet.id);
    const lastMeal = new Map<string, number>();
    const portion = new Map<string, number>();
    mine.forEach((f, index) => {
      lastMeal.set(f.productId, index);
      portion.set(f.productId, f.portion);
    });
    const today = mine.filter((f) => f.at.getTime() >= todayStart);
    return {
      pet,
      candidates: input.products.filter((p) => eligible(p, pet.id, input.refused.get(pet.id))),
      lastMeal,
      nextMeal: mine.length,
      portion,
      previous: mine.at(-1)?.productId ?? null,
      eatenOnDay: new Set(today.map((f) => f.productId)),
      doneToday: today.length,
      slots: [],
    };
  });

  const maxMeals = Math.max(0, ...input.pets.map((p) => p.mealsPerDay));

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
        // How overdue a food is: meals since this pet last had it (never: Infinity), doubled when loved.
        const overdue = (id: string) => {
          const last = state.lastMeal.get(id);
          const gap = last === undefined ? Infinity : state.nextMeal - last;
          return loved?.has(id) ? gap * LOVED_WEIGHT : gap;
        };
        const options = state.candidates.filter((p) => (stock.get(p.id) ?? 0) >= portionOf(p.id));
        options.sort(
          (a, b) =>
            Number(a.id === state.previous) - Number(b.id === state.previous) ||
            Number(state.eatenOnDay.has(a.id)) - Number(state.eatenOnDay.has(b.id)) ||
            // Two never-eaten foods give Infinity - Infinity = NaN, which is falsy, so the next rule decides.
            overdue(b.id) - overdue(a.id) ||
            Number(!loved?.has(a.id)) - Number(!loved?.has(b.id)) ||
            (stock.get(a.id) ?? 0) - (stock.get(b.id) ?? 0) ||
            a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) ||
            a.id.localeCompare(b.id),
        );
        const pick = options[0];
        if (!pick) {
          state.slots.push({ day, meal, productId: null, portion: 1 });
          continue;
        }
        const portion = portionOf(pick.id);
        stock.set(pick.id, roundCount((stock.get(pick.id) ?? 0) - portion));
        state.lastMeal.set(pick.id, state.nextMeal);
        state.nextMeal += 1;
        state.previous = pick.id;
        state.eatenOnDay.add(pick.id);
        state.slots.push({ day, meal, productId: pick.id, portion });
      }
    }
  }
  return new Map(states.map((state) => [state.pet.id, state.slots]));
}
