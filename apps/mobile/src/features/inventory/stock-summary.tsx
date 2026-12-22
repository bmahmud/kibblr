import { formatCount, formatSize, stockTotals } from '@kibblr/core';
import type { StockTotalsProduct, WeightUnit } from '@kibblr/core';
import { Text, View } from 'react-native';

import { useTheme } from '@/theme';

type Props = {
  /** The products the list shows, so the totals follow search and filters. */
  products: readonly StockTotalsProduct[];
  unit: WeightUnit;
  filtered: boolean;
};

/** Everything on hand in one line at the top of Inventory: "18 cans · 2 bags · about 25 lb". */
export function StockSummary({ products, unit, filtered }: Props) {
  const { colors, spacing, typography } = useTheme();
  const totals = stockTotals(products);
  const counts = totals.containers.map((c) => formatCount(c.count, c.container)).join(' · ');
  const amounts = [totals.weight, totals.volume].filter((size) => size !== null).map((size) => formatSize(size, unit));
  const amount = amounts.length > 0 ? `${totals.unsized > 0 ? 'at least' : 'about'} ${amounts.join(' and ')}` : null;
  const extra = [amount, filtered ? 'matching filters' : null].filter(Boolean).join(' · ');

  return (
    <View
      accessible
      accessibilityLabel={['In stock', counts || 'Nothing', extra].filter(Boolean).join('. ')}
      style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: spacing.xs, paddingHorizontal: spacing.xs }}>
      <Text style={[typography.bodyStrong, { color: colors.text }]}>{counts || 'Nothing in stock'}</Text>
      {extra ? <Text style={[typography.caption, { color: colors.textMuted }]}>· {extra}</Text> : null}
    </View>
  );
}
