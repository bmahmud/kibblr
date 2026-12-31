import { roundCount } from './count';
import { startOfLocalDay } from './prediction';
import type { Product, Species, StockEvent } from './schemas';
import { isSeafood } from './seafood';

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
 * earlier feeding of that pet and product with the same portion, or failing
 * that the latest one of that pet and product. Matching the portion lets an
 * earlier feeding be removed later, not only the last one (spec 6.11).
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
      let exact = -1;
      let latest = -1;
      for (let i = standing.length - 1; i >= 0 && exact < 0; i--) {
        const f = standing[i];
        if (!f || f.petId !== petId || f.productId !== event.productId) continue;
        if (latest < 0) latest = i;
        if (f.portion === event.delta) exact = i;
      }
      const index = exact >= 0 ? exact : latest;
      if (index >= 0) standing.splice(index, 1);
    }
  }
  return standing;
}

/** The pet's standing feedings since the start of today, oldest first (spec 6.11). */
export function feedingsToday(events: readonly FeedEvent[], petId: string, now: Date): Feeding[] {
  const start = startOfLocalDay(now).getTime();
  return standingFeedings(events).filter((f) => f.petId === petId && f.at.getTime() >= start);
}

/** Meals the pet has had since the start of today (spec 6.11). */
export function mealsToday(events: readonly FeedEvent[], petId: string, now: Date): number {
  return feedingsToday(events, petId, now).length;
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

export type PlanProduct = Pick<Product, 'name' | 'category' | 'onHand' | 'archived' | 'verdict' | 'petIds' | 'seafood' | 'dinnerOnly'> & {
  id: string;
};
export type PlanPet = { id: string; species: Species; mealsPerDay: number };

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

const NO_FOODS: ReadonlySet<string> = new Set();

/** A loved food counts as this many times as overdue, so it comes up about twice as often (spec 8). */
const LOVED_WEIGHT = 2;

/** True when `meal` (1-based) is dinner for a pet fed `perDay` times: the last meal, or the third of four (spec 6.11). */
export function isDinner(meal: number, perDay: number): boolean {
  return meal === (perDay >= 4 ? 3 : perDay);
}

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
 * `mealsPerDay` a day. Cats share one plan and dogs share one plan;
 * dinner-only foods are kept for dinner, where they lead and may repeat
 * daily; foods already eaten that day, then those eaten the day before, wait;
 * then seafood comes first; foods rotate (loved ones about twice as often); and the plan
 * never uses more than is on hand. Deterministic for the same input.
 */
export function planMeals(input: PlanInput): Map<string, MealSlot[]> {
  const feedings = standingFeedings(input.events);
  const todayStart = startOfLocalDay(input.now).getTime();
  const yesterdayStart = startOfLocalDay(
    new Date(input.now.getFullYear(), input.now.getMonth(), input.now.getDate() - 1, 12),
  ).getTime();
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
    /** Foods eaten (or planned) the day before the day being planned. */
    eatenYesterday: Set<string>;
    doneToday: number;
    /** Today's logged meals in order: the food of meal 1, meal 2, … */
    todayFoods: string[];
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
    const yesterday = mine.filter((f) => f.at.getTime() >= yesterdayStart && f.at.getTime() < todayStart);
    return {
      pet,
      candidates: input.products.filter((p) => eligible(p, pet.id, input.refused.get(pet.id))),
      lastMeal,
      nextMeal: mine.length,
      portion,
      previous: mine.at(-1)?.productId ?? null,
      eatenOnDay: new Set(today.map((f) => f.productId)),
      eatenYesterday: new Set(yesterday.map((f) => f.productId)),
      doneToday: today.length,
      todayFoods: today.map((f) => f.productId),
      slots: [],
    };
  });

  // Cats plan together and dogs plan together; each "other" pet plans alone.
  const groups = new Map<string, PetState[]>();
  for (const state of states) {
    const key = state.pet.species === 'other' ? `pet:${state.pet.id}` : state.pet.species;
    groups.set(key, [...(groups.get(key) ?? []), state]);
  }

  /**
   * Plans one meal for `members` together; false when no food fits all of them.
   * `follow`: foods others in the group already had for this meal today, which
   * come first, so a pet fed later gets the same food (spec 6.11).
   */
  function planTogether(
    members: readonly PetState[],
    day: number,
    meal: number,
    follow: ReadonlySet<string> = NO_FOODS,
  ): boolean {
    const [first, ...rest] = members;
    if (!first) {
      return false;
    }
    const portionOf = (state: PetState, id: string) => state.portion.get(id) ?? 1;
    const need = (id: string) => roundCount(members.reduce((sum, state) => sum + portionOf(state, id), 0));
    const lovedBy = (id: string) => members.some((state) => input.loved.get(state.pet.id)?.has(id) === true);
    const wasPrevious = (id: string) => members.some((state) => state.previous === id);
    const eatenToday = (id: string) => members.some((state) => state.eatenOnDay.has(id));
    const dinner = members.every((state) => isDinner(meal, state.pet.mealsPerDay));
    // A dinner-only food leads at dinner and may repeat daily; any other food yesterday waits.
    const dinnerFirst = (p: PlanProduct) => dinner && p.dinnerOnly;
    const eatenYesterday = (p: PlanProduct) =>
      !p.dinnerOnly && members.some((state) => state.eatenYesterday.has(p.id));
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
        (dinner || !p.dinnerOnly) &&
        rest.every((state) => state.candidates.some((c) => c.id === p.id)) &&
        (stock.get(p.id) ?? 0) >= need(p.id),
    );
    options.sort(
      (a, b) =>
        Number(follow.has(b.id)) - Number(follow.has(a.id)) ||
        Number(dinnerFirst(b)) - Number(dinnerFirst(a)) ||
        Number(wasPrevious(a.id)) - Number(wasPrevious(b.id)) ||
        Number(eatenToday(a.id)) - Number(eatenToday(b.id)) ||
        Number(eatenYesterday(a)) - Number(eatenYesterday(b)) ||
        Number(!isSeafood(a)) - Number(!isSeafood(b)) ||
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
        state.eatenYesterday = state.eatenOnDay;
        state.eatenOnDay = new Set();
      }
    }
    for (let meal = 1; meal <= maxMeals; meal++) {
      for (const group of groups.values()) {
        const members = group.filter((state) => meal <= state.pet.mealsPerDay && !(day === 0 && meal <= state.doneToday));
        // Today, a pet still to have this meal follows what the rest of the group already ate for it.
        const follow = new Set(
          day === 0
            ? group.flatMap((state) => {
                const food = meal <= state.doneToday ? state.todayFoods[meal - 1] : undefined;
                return food === undefined ? [] : [food];
              })
            : [],
        );
        if (members.length === 0 || planTogether(members, day, meal, follow)) {
          continue;
        }
        // No food fits them all: plan each one alone.
        for (const state of members) {
          if (members.length === 1 || !planTogether([state], day, meal, follow)) {
            state.slots.push({ day, meal, productId: null, portion: 1 });
          }
        }
      }
    }
  }
  return new Map(states.map((state) => [state.pet.id, state.slots]));
}
