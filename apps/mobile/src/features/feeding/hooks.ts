import { PLANNED_CATEGORIES, activePets, latestRatingByPet, planMeals } from '@kibblr/core';
import type { Pet, Product, Rating, StockEvent, WithId } from '@kibblr/core';
import { useMemo, useState } from 'react';

import { useSignedIn } from '@/features/auth/auth-provider';
import { useProducts, useRecentEvents } from '@/features/inventory/hooks';
import { usePets } from '@/features/pets/hooks';
import { watchRatingsOf } from '@/firebase/repositories/ratings';
import { useSubscription } from '@/lib/use-subscription';

/** How many days ahead the meal plan covers. */
export const PLAN_DAYS = 7;

type Signals = { refused: Map<string, Set<string>>; loved: Map<string, Set<string>> };
const NO_SIGNALS: Signals = { refused: new Map(), loved: new Map() };

// Stable empties, so memos below don't see a new array on every render while loading.
const NO_PRODUCTS: WithId<Product>[] = [];
const NO_PETS: WithId<Pet>[] = [];
const NO_EVENTS: WithId<StockEvent>[] = [];

/**
 * Per pet, the planned foods it last rated "refused" or "loved". Reads ratings
 * only for wet and pate products whose `ratedBy` includes an active pet.
 */
export function useRatingSignals(
  products: readonly WithId<Product>[],
  pets: readonly WithId<Pet>[],
): { signals: Signals; ready: boolean } {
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
  const fresh = ratings.status === 'ready' ? ratings.data : null;
  // While a new key loads (a product's ratedBy changed), keep the last data so the plan doesn't blink away.
  const [last, setLast] = useState<Map<string, WithId<Rating>[]> | null>(null);
  if (fresh && fresh !== last) {
    setLast(fresh);
  }
  const data = fresh ?? last;
  const signals = useMemo(() => {
    if (!data) {
      return NO_SIGNALS;
    }
    const signals: Signals = { refused: new Map(), loved: new Map() };
    for (const [productId, list] of data) {
      for (const [petId, rating] of latestRatingByPet(list)) {
        const bucket =
          rating.reaction === 'refused' ? signals.refused : rating.reaction === 'loved' ? signals.loved : null;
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
  // An error counts as ready (with empty signals), so a failed read doesn't block the plan.
  // Once ready, stay ready: later key changes keep the last signals instead of hiding the plan.
  return { signals, ready: data !== null || ratings.status !== 'loading' };
}

/**
 * Live meal plan for every active pet (spec 6.11). The plan is recomputed only
 * when the products, pets, events or rating signals change, not on every render.
 */
export function useMealPlan() {
  const products = useProducts();
  const petsState = usePets();
  const events = useRecentEvents();
  const productData = products.status === 'ready' ? products.data : null;
  const petData = petsState.status === 'ready' ? petsState.data : null;
  const eventData = events.status === 'ready' ? events.data : NO_EVENTS;
  const allProducts = productData ?? NO_PRODUCTS;
  const pets = useMemo(() => (petData ? activePets(petData) : NO_PETS), [petData]);
  const { signals, ready: signalsReady } = useRatingSignals(allProducts, pets);
  const ready =
    products.status === 'ready' && petsState.status === 'ready' && events.status === 'ready' && signalsReady;

  const plan = useMemo(
    () =>
      planMeals({
        pets: pets.map((p) => ({ id: p.id, species: p.species, mealsPerDay: p.mealsPerDay })),
        products: allProducts,
        events: eventData,
        refused: signals.refused,
        loved: signals.loved,
        now: new Date(),
        days: PLAN_DAYS,
      }),
    [pets, allProducts, eventData, signals],
  );

  return { ready, pets, products: allProducts, events: eventData, plan };
}
