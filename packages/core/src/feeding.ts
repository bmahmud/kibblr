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
