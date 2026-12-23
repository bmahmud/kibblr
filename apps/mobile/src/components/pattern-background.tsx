import { SymbolView } from 'expo-symbols';
import type { SymbolViewProps } from 'expo-symbols';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { useTheme } from '@/theme';

type SymbolName = SymbolViewProps['name'];

/** Pet and food doodles, in the order they repeat. */
const DOODLES: readonly SymbolName[] = [
  { ios: 'pawprint.fill', android: 'pets', web: 'pets' },
  { ios: 'fish.fill', android: 'set_meal', web: 'set_meal' },
  { ios: 'cylinder.fill', android: 'takeout_dining', web: 'takeout_dining' },
  { ios: 'cat.fill', android: 'pets', web: 'pets' },
  { ios: 'heart.fill', android: 'favorite', web: 'favorite' },
  { ios: 'dog.fill', android: 'pets', web: 'pets' },
];

/** A gentle tilt per doodle, so the grid doesn't look stamped. */
const TILTS = [-18, 12, -6, 20, -12, 8, 15];

const STEP_X = 88;
const STEP_Y = 84;
const SIZE = 26;

/**
 * A faint wallpaper of paw prints, fish, cans and pets behind a tab (Inventory
 * and Pets). Tinted with the theme's accent at low opacity so text and cards
 * stay readable; it doesn't scroll, take touches or reach screen readers.
 */
export function PatternBackground() {
  const { colors, scheme } = useTheme();
  const { width, height } = useWindowDimensions();
  const columns = Math.ceil(width / STEP_X) + 1;
  const rows = Math.ceil(height / STEP_Y) + 1;

  const doodles = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const index = row * columns + column;
      // Every other row shifts half a step, like a brick wall.
      const left = column * STEP_X + (row % 2 === 1 ? STEP_X / 2 : 0) - SIZE / 2;
      doodles.push(
        <View
          key={index}
          style={{
            position: 'absolute',
            left,
            top: row * STEP_Y + 12,
            transform: [{ rotate: `${String(TILTS[index % TILTS.length] ?? 0)}deg` }],
          }}>
          <SymbolView name={DOODLES[(row * 2 + column) % DOODLES.length] ?? 'pawprint.fill'} tintColor={colors.primary} size={SIZE} />
        </View>,
      );
    }
  }

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { opacity: scheme === 'dark' ? 0.07 : 0.09, overflow: 'hidden' }]}>
      {doodles}
    </View>
  );
}
