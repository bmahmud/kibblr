import { formatCountDelta } from '@kibblr/core';
import type { Container } from '@kibblr/core';
import { Text } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { useTheme } from '@/theme';

/** "+2 today" on a product I added to today (spec 6.2), so a scan into existing stock is easy to spot. */
export function AddedBadge({ count, container }: { count: number; container: Container }) {
  const { colors, radius, spacing, typography } = useTheme();
  return (
    <Animated.View
      entering={ZoomIn.springify().damping(14)}
      accessibilityLabel={`${formatCountDelta(count, container)} added today`}
      style={{
        paddingHorizontal: spacing.sm,
        paddingVertical: 2,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: colors.statusOk,
      }}>
      <Text style={[typography.caption, { color: colors.statusOk, fontWeight: '700', fontVariant: ['tabular-nums'] }]}>
        +{String(count)} today
      </Text>
    </Animated.View>
  );
}
