import { formatCount, undoDelta } from '@kibblr/core';
import type { EventMethod, Feeding } from '@kibblr/core';

import { useToast } from '@/components/toast';
import type { ToastOptions } from '@/components/toast';
import { useSignedIn } from '@/features/auth/auth-provider';
import { maybePromptRating } from '@/features/ratings/prompt';

import { inventoryErrorMessage } from './errors';
import { stockChangeMessage } from './messages';
import { applyStockChange, setOnHand } from './stock';
import type { StockChangeResult } from './stock';

/**
 * Stock changes with the toast and Undo (spec section 6.10). Each action
 * resolves to the result, or null if it failed (the message already says why).
 *
 * Undo of a feeding keeps its pet, so `mealsToday` can pair them (spec 8).
 *
 * A use that empties a product, or is its first, then asks for a rating
 * (spec section 6.5).
 *
 * `notify` replaces the toast where it can't be seen, such as the scanner,
 * a full-screen modal that covers it.
 */
export function useStockActions(notify?: (options: ToastOptions) => void) {
  const { user, householdId } = useSignedIn();
  const toast = useToast();
  const show = notify ?? toast.show;
  const ctx = { householdId, uid: user.uid };

  async function undo(result: StockChangeResult, method: EventMethod, petId: string | null) {
    try {
      await applyStockChange(ctx, {
        productId: result.product.id,
        delta: undoDelta(result.change.applied),
        method,
        petId,
        note: 'undo',
      });
      show({ message: `Undid the change to ${result.product.name}.` });
    } catch (error) {
      show({ message: inventoryErrorMessage(error), tone: 'error' });
    }
  }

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
      // Undo comes through `undo` above, so it never prompts.
      void maybePromptRating(householdId, result, method, petId);
      return result;
    } catch (error) {
      show({ message: inventoryErrorMessage(error), tone: 'error' });
      return null;
    }
  }

  return {
    /** Adds (positive) or removes (negative) packages; `petId` names who ate it (feeding). */
    change: (
      productId: string,
      delta: number,
      method: EventMethod = 'manual',
      petId: string | null = null,
      extra: Pick<ToastOptions, 'secondary'> = {},
    ) => run(() => applyStockChange(ctx, { productId, delta, method, petId }), method, petId, extra),
    setOnHand: (productId: string, target: number) => run(() => setOnHand(ctx, { productId, target }), 'manual'),
    /**
     * Removes an earlier feeding (spec 6.11): puts the portion back in stock
     * as a feeding "undo", which `standingFeedings` pairs with it. Never
     * prompts for a rating. Resolves to false if it failed.
     */
    removeFeeding: async (feeding: Feeding, productName: string) => {
      try {
        const result = await applyStockChange(ctx, {
          productId: feeding.productId,
          delta: feeding.portion,
          method: 'feeding',
          petId: feeding.petId,
          note: 'undo',
        });
        show({
          message: `Removed the feeding. ${formatCount(result.change.applied, result.product.container)} of ${productName} back in stock.`,
        });
        return true;
      } catch (error) {
        show({ message: inventoryErrorMessage(error), tone: 'error' });
        return false;
      }
    },
  };
}
