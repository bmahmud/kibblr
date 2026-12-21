import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

type OfferState = {
  /** Product ids whose "Turn off auto-deduct?" offer was answered "Keep it". */
  declined: string[];
  decline: (productId: string) => void;
};

/**
 * The Fed sheet offers to turn off auto-deduct once per food (spec 6.11). "Keep it"
 * is remembered per phone; "Turn off" needs no entry because the flag is then off.
 */
export const useAutoDeductOffers = create<OfferState>()(
  persist(
    (set) => ({
      declined: [],
      decline: (productId) =>
        set((state) =>
          state.declined.includes(productId)
            ? state
            : { declined: [...state.declined, productId] },
        ),
    }),
    {
      name: "kibblr.autoDeductOffers",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ declined }) => ({ declined }),
    },
  ),
);
