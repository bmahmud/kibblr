import AsyncStorage from '@react-native-async-storage/async-storage';
import { NEW_PRODUCT_DAYS } from '@kibblr/core';
import { useMemo, useSyncExternalStore } from 'react';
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
      // A block body, so the Promise that persist's set returns never leaks to callers (like an effect).
      markOpened: (productId) => {
        set((state) => {
          if (state.opened[productId]) return state;
          const now = Date.now();
          const kept = Object.fromEntries(Object.entries(state.opened).filter(([, at]) => now - at < KEEP_MS));
          return { opened: { ...kept, [productId]: now } };
        });
      },
    }),
    { name: 'kibblr.opened', storage: createJSONStorage(() => AsyncStorage), partialize: ({ opened }) => ({ opened }) },
  ),
);

/** The opened ids as a set, for `isNewProduct`. Stable until something is opened. */
export function useOpenedIds(): ReadonlySet<string> {
  const opened = useOpenedProducts((s) => s.opened);
  return useMemo(() => new Set(Object.keys(opened)), [opened]);
}

/** True once the opened list has been read from storage; before that `opened` is empty and would flash NEW badges. */
export function useOpenedHydrated(): boolean {
  return useSyncExternalStore(
    (onChange) => useOpenedProducts.persist.onFinishHydration(onChange),
    () => useOpenedProducts.persist.hasHydrated(),
  );
}
