import { Text } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { useTheme } from '@/theme';

/** "NEW" on a product added in the last 3 days (spec 6.2). Pops in once when its row appears. */
export function NewBadge() {
  const { colors, radius, spacing, typography } = useTheme();
  return (
    <Animated.View
      entering={ZoomIn.springify().damping(14)}
      accessibilityLabel="New"
      style={{ paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.primary }}>
      <Text style={[typography.label, { color: colors.onPrimary }]}>NEW</Text>
    </Animated.View>
  );
}
