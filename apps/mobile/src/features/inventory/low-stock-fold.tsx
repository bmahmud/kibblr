import { SymbolView } from 'expo-symbols';
import { Text, View } from 'react-native';

import { PressableScale } from '@/components/pressable-scale';
import { useTheme } from '@/theme';

type Props = {
  lowCount: number;
  outCount: number;
  open: boolean;
  onToggle: () => void;
};

/**
 * The folded Low / Out group on Inventory: one row, "1 out · 3 running low",
 * that opens the list in place. Closed by default to keep the page calm.
 */
export function LowStockFold({ lowCount, outCount, open, onToggle }: Props) {
  const { colors, radius, spacing, typography, touchTarget, elevation } = useTheme();
  const summary = [
    outCount > 0 ? `${String(outCount)} out` : null,
    lowCount > 0 ? `${String(lowCount)} running low` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: open ? spacing.sm : 0 }}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={summary}
        accessibilityHint={open ? 'Hides these products' : 'Shows these products'}
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={[
          {
            minHeight: touchTarget,
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.md,
            borderRadius: radius.lg,
            backgroundColor: colors.surface,
          },
          elevation('card'),
        ]}>
        <SymbolView
          name={{ ios: 'exclamationmark.triangle.fill', android: 'warning', web: 'warning' }}
          tintColor={outCount > 0 ? colors.statusOut : colors.statusLow}
          size={20}
        />
        <Text style={[typography.bodyStrong, { color: colors.text, flex: 1 }]}>{summary}</Text>
        <SymbolView
          name={
            open
              ? { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' }
              : { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }
          }
          tintColor={colors.textMuted}
          size={16}
        />
      </PressableScale>
    </View>
  );
}
