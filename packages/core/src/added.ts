import { roundCount } from './count';
import { startOfLocalDay } from './prediction';
import type { StockEvent } from './schemas';

/** The event fields `addedToday` needs; a subset of `StockEvent`. */
export type AddedEvent = Pick<StockEvent, 'productId' | 'type' | 'method' | 'delta' | 'note' | 'createdAt'>;

/**
 * Packages added to each product since the start of today (spec 6.2), for
 * the "+2 today" badge. Counts scan and manual adds, less their undos.
 * Stock put back by an undo (a use or a feeding), and counted adjustments,
 * are not additions. Products with nothing added are left out.
 */
export function addedToday(events: readonly AddedEvent[], now: Date): Map<string, number> {
  const start = startOfLocalDay(now).getTime();
  const totals = new Map<string, number>();
  for (const e of events) {
    if (e.createdAt.getTime() < start || (e.method !== 'scan' && e.method !== 'manual')) continue;
    const undo = e.note === 'undo';
    const change = e.type === 'add' && !undo ? e.delta : e.type === 'remove' && undo ? e.delta : 0;
    if (change !== 0) totals.set(e.productId, (totals.get(e.productId) ?? 0) + change);
  }
  const added = new Map<string, number>();
  for (const [id, total] of totals) {
    const rounded = roundCount(total);
    if (rounded > 0) added.set(id, rounded);
  }
  return added;
}
