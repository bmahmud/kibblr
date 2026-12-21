import type { Category } from '@kibblr/core';
import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { View } from 'react-native';

import { CATEGORY_DISPLAY } from '@/features/inventory/category';
import { useTheme } from '@/theme';

type Props = {
  /** The packshot from the barcode lookup. */
  imageUrl: string | null | undefined;
  /** My own photo (a JPEG data URI); wins over `imageUrl`. */
  photo?: string | null;
  /** Picks the tinted tile and icon shown when there is no image or it won't load. */
  category: Category;
  size: number;
};

/**
 * A product's picture in a rounded tile. Decorative: the name next to it says what it is.
 *
 * My own photo fills the tile. A lookup packshot is shown whole on a white
 * tile: they are shot on white in every shape, and cropping cuts off the label.
 */
export function ProductImage({ imageUrl, photo, category, size }: Props) {
  const { colors, radius, tiles } = useTheme();
  const display = CATEGORY_DISPLAY[category];
  const tile = tiles[display.tile];
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const packshot = !photo && imageUrl && imageUrl !== failedUrl ? imageUrl : null;
  const inset = Math.round(size * 0.08);

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: size >= 64 ? radius.lg : radius.md,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: photo ? colors.surfaceRaised : packshot ? colors.imageTile : tile.background,
      }}>
      {photo ? (
        <Image source={{ uri: photo }} style={{ width: size, height: size }} contentFit="cover" />
      ) : packshot ? (
        <Image
          source={{ uri: packshot }}
          style={{ width: size - inset * 2, height: size - inset * 2 }}
          contentFit="contain"
          transition={150}
          onError={() => setFailedUrl(packshot)}
        />
      ) : (
        <SymbolView name={display.symbol} tintColor={tile.ink} size={Math.round(size * 0.46)} />
      )}
    </View>
  );
}
