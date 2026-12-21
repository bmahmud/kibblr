import { Text, View } from 'react-native';

import { useTheme } from '@/theme';

/** "NEW" on a product added in the last 3 days (spec 6.2). */
export function NewBadge() {
  const { colors, radius, spacing, typography } = useTheme();
  return (
    <View
      accessibilityLabel="New"
      style={{ paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.primary }}>
      <Text style={[typography.caption, { color: colors.onPrimary, fontWeight: '700', letterSpacing: 0.5 }]}>NEW</Text>
    </View>
  );
}
