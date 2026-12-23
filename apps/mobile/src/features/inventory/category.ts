import type { Category } from '@kibblr/core';
import type { SymbolViewProps } from 'expo-symbols';

import type { TileKind } from '@/theme';

type CategoryDisplay = {
  label: string;
  /** The icon on a product with no picture: an SF Symbol on iOS, a Material symbol elsewhere. */
  symbol: SymbolViewProps['name'];
  /** Which tinted tile it sits on (`CATEGORY_TILES`). */
  tile: TileKind;
};

/** How each food type is named and pictured across the app. */
export const CATEGORY_DISPLAY: Record<Category, CategoryDisplay> = {
  dry: { label: 'Dry', symbol: { ios: 'bag', android: 'set_meal', web: 'set_meal' }, tile: 'dry' },
  wet: { label: 'Wet', symbol: { ios: 'cylinder', android: 'lunch_dining', web: 'lunch_dining' }, tile: 'wet' },
  pate: { label: 'Pate', symbol: { ios: 'fish', android: 'set_meal', web: 'set_meal' }, tile: 'wet' },
  treat: { label: 'Treat', symbol: { ios: 'star.circle', android: 'cookie', web: 'cookie' }, tile: 'treat' },
  supplement: { label: 'Supplement', symbol: { ios: 'pills', android: 'medication', web: 'medication' }, tile: 'other' },
  other: { label: 'Other', symbol: { ios: 'shippingbox', android: 'inventory_2', web: 'inventory_2' }, tile: 'other' },
};
