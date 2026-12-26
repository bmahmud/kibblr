import { CONTAINER_LABELS, formatCount, formatRunway, formatSize, roundCount } from '@kibblr/core';
import type { Product, StockStatus, WeightUnit, WithId } from '@kibblr/core';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, Text, View } from 'react-native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import type { SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';

import { AddedBadge } from '@/components/added-badge';
import { NewBadge } from '@/components/new-badge';
import { PetAvatars } from '@/components/pet-avatars';
import { ProductImage } from '@/components/product-image';
import { StatusBadge } from '@/components/status-badge';
import { VerdictBadge } from '@/components/verdict-badge';
import { useTheme } from '@/theme';

type Props = {
  product: WithId<Product>;
  status: StockStatus;
  /** Days left, when the usage rate is known (spec section 6.2). */
  runway: number | null;
  /** Only for the size line. */
  unit: WeightUnit;
  /** The pets that eat it, for the avatars. */
  pets: ComponentProps<typeof PetAvatars>['pets'];
  /** Added in the last 3 days and not yet opened (spec 6.2). */
  isNew: boolean;
  /** Packages added today by scan or by hand, if any (spec 6.2). */
  addedToday: number | null;
  /** One package either way (the swipe step). */
  onAdd: () => void;
  onUse: () => void;
};

const ACTION_WIDTH = 88;

/** The runway bar is full at two weeks or more; a low product is well short of that. */
const RUNWAY_BAR_DAYS = 14;

/**
 * A product card. Swipe right to reveal +1, left to reveal −1, then tap the
 * action (spec section 6.2). The same two actions are offered to screen
 * readers as accessibility actions.
 *
 * The card is a plain Pressable, not `<Link asChild>`: Link's slot drops a
 * style function, which loses the card's background and layout.
 */
export function InventoryRow({ product, status, runway, unit, pets, isNew, addedToday, onAdd, onUse }: Props) {
  const { colors, radius, spacing, typography, touchTarget, elevation } = useTheme();
  const label = CONTAINER_LABELS[product.container];
  const count = roundCount(product.onHand);
  const onHand = formatCount(product.onHand, product.container);
  const left = runway === null || status === 'out' ? null : formatRunway(runway);
  const subtitle = [product.brand, product.size ? `${formatSize(product.size, unit)} ${label.one}` : null]
    .filter(Boolean)
    .join(' · ');

  function action(kind: 'add' | 'use', methods: SwipeableMethods) {
    const add = kind === 'add';
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${add ? 'Add' : 'Use'} 1 ${label.one}`}
        onPress={() => {
          methods.close();
          void Haptics.selectionAsync();
          (add ? onAdd : onUse)();
        }}
        style={({ pressed }) => ({
          width: ACTION_WIDTH,
          justifyContent: 'center',
          alignItems: 'center',
          gap: 2,
          backgroundColor: add ? colors.statusOk : colors.primary,
          opacity: pressed ? 0.85 : product.onHand === 0 && !add ? 0.5 : 1,
        })}>
        <Text style={[typography.title, { color: colors.onPrimary }]}>{add ? '+1' : '−1'}</Text>
        <Text style={[typography.caption, { color: colors.onPrimary, fontWeight: '600' }]}>{label.one}</Text>
      </Pressable>
    );
  }

  // The bar only means something for a product that is running out.
  const bar = runway !== null && status !== 'ok' ? Math.max(6, Math.min(100, (runway / RUNWAY_BAR_DAYS) * 100)) : null;

  // Two layers: the outer one casts the shadow, the inner one clips the swipe actions to the corners.
  return (
    <View style={[{ marginHorizontal: spacing.lg, marginBottom: spacing.md, borderRadius: radius.lg }, elevation('card')]}>
      <View
        style={{
          borderRadius: radius.lg,
          overflow: 'hidden',
          backgroundColor: colors.surface,
          borderWidth: isNew ? 2 : 0,
          borderColor: colors.primary,
        }}>
        <Swipeable
          friction={2}
          leftThreshold={48}
          rightThreshold={48}
          renderLeftActions={(_progress, _translation, methods) => action('add', methods)}
          renderRightActions={(_progress, _translation, methods) => action('use', methods)}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${isNew ? 'new, ' : ''}${product.name}${subtitle ? `, ${subtitle}` : ''}, ${onHand} on hand${addedToday ? `, ${formatCount(addedToday, product.container)} added today` : ''}${left ? `, ${left} left` : ''}, ${status}`}
            accessibilityHint="Opens the product. Swipe for quick add or use."
            accessibilityActions={[
              { name: 'increment', label: `Add 1 ${label.one}` },
              { name: 'decrement', label: `Use 1 ${label.one}` },
            ]}
            onAccessibilityAction={(event) => {
              if (event.nativeEvent.actionName === 'increment') {
                onAdd();
              } else if (event.nativeEvent.actionName === 'decrement') {
                onUse();
              }
            }}
            onPress={() =>
              router.push({
                pathname: '/product/[id]',
                params: { id: product.id },
              })
            }
            style={({ pressed }) => ({
              minHeight: touchTarget + spacing.xl,
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.md,
              backgroundColor: pressed ? colors.surfaceRaised : colors.surface,
            })}>
            <ProductImage imageUrl={product.imageUrl} photo={product.photo} category={product.category} size={56} />

            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[typography.bodyStrong, { color: colors.text }]} numberOfLines={2}>
                {product.name}
              </Text>
              {subtitle ? (
                <Text style={[typography.caption, { color: colors.textMuted }]} numberOfLines={1}>
                  {subtitle}
                </Text>
              ) : null}
              {bar !== null ? (
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={{ height: 6, marginTop: spacing.xs, borderRadius: radius.pill, backgroundColor: colors.surfaceRaised }}>
                  <View
                    style={{
                      width: `${bar}%`,
                      height: 6,
                      borderRadius: radius.pill,
                      backgroundColor: status === 'out' ? colors.statusOut : colors.statusLow,
                    }}
                  />
                </View>
              ) : null}
              {status === 'ok' && product.verdict === 'undecided' && pets.length === 0 && !isNew && !addedToday ? null : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs }}>
                  {isNew ? <NewBadge /> : null}
                  {addedToday ? <AddedBadge count={addedToday} container={product.container} /> : null}
                  {status === 'ok' ? null : <StatusBadge status={status} />}
                  <VerdictBadge verdict={product.verdict} />
                  <PetAvatars pets={pets} />
                </View>
              )}
            </View>

            <View style={{ alignItems: 'flex-end', minWidth: 48 }}>
              <Text
                style={[
                  typography.title,
                  {
                    color: status === 'out' ? colors.statusOut : colors.text,
                    fontVariant: ['tabular-nums'],
                  },
                ]}>
                {String(count)}
              </Text>
              <Text style={[typography.caption, { color: colors.textMuted }]}>
                {count === 1 ? label.one : label.many}
              </Text>
              {left ? (
                <Text style={[typography.caption, { color: status === 'ok' ? colors.textMuted : colors.statusLow }]}>
                  {left}
                </Text>
              ) : null}
            </View>
          </Pressable>
        </Swipeable>
      </View>
    </View>
  );
}
