import { CONTAINER_LABELS, PLANNED_CATEGORIES, feedingsToday, formatCount, lastPortion, parseNumber } from '@kibblr/core';
import type { Feeding } from '@kibblr/core';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Chips } from '@/components/chips';
import { ProductImage } from '@/components/product-image';
import { TextField } from '@/components/text-field';
import { useToast } from '@/components/toast';
import { useSignedIn } from '@/features/auth/auth-provider';
import { useAutoDeductOffers } from '@/features/feeding/auto-deduct-offer-store';
import { useMealPlan } from '@/features/feeding/hooks';
import { mealName } from '@/features/feeding/meal-label';
import { inventoryErrorMessage } from '@/features/inventory/errors';
import { useStockActions } from '@/features/inventory/use-stock-actions';
import { PetPhoto } from '@/features/pets/pet-photo';
import { updateProduct } from '@/firebase/repositories/products';
import { useTheme } from '@/theme';

const PORTIONS = [
  { value: '0.5', label: '½' },
  { value: '1', label: '1' },
  { value: 'custom', label: 'Other' },
] as const;
type PortionChoice = (typeof PORTIONS)[number]['value'];

/** Log a feeding (spec 6.11): the suggested food is picked; Log takes the portion out of stock. */
export default function FeedScreen() {
  const params = useLocalSearchParams<{ petId: string; productId?: string }>();
  const { colors, radius, spacing, typography, touchTarget } = useTheme();
  const { householdId } = useSignedIn();
  const toast = useToast();
  const actions = useStockActions();
  const { ready, pets, products, events, plan } = useMealPlan();
  // `null` means "not touched yet": the food and portion then follow the suggestion and the pet's last portion.
  const [picked, setPicked] = useState<string | null>(params.productId ?? null);
  const [choice, setChoice] = useState<PortionChoice | null>(null);
  const [custom, setCustom] = useState<string | null>(null);
  const [error, setError] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  const pet = pets.find((p) => p.id === params.petId);

  if (!ready) {
    return <ActivityIndicator style={{ marginTop: spacing.xxl }} color={colors.primary} />;
  }
  if (!pet) {
    return (
      <Text style={[typography.body, { color: colors.textMuted, padding: spacing.xl }]}>This pet no longer exists.</Text>
    );
  }

  const petId = pet.id;
  const suggested = plan.get(petId)?.[0]?.productId ?? null;
  const foods = products
    .filter((p) => !p.archived && p.onHand > 0 && PLANNED_CATEGORIES.has(p.category))
    .sort((a, b) => Number(b.id === suggested) - Number(a.id === suggested) || a.name.localeCompare(b.name));
  // A picked food that ran out or was archived no longer counts.
  const pickedFood = foods.find((p) => p.id === picked)?.id ?? null;
  const productId = pickedFood ?? suggested ?? foods[0]?.id ?? null;
  const product = foods.find((p) => p.id === productId) ?? null;

  // Portion: this pet's last portion of this food (1 if none). 0.5 and 1 have chips; anything else is "Other".
  const remembered = product ? (lastPortion(events, petId, product.id) ?? 1) : 1;
  const defaultChoice: PortionChoice = remembered === 0.5 ? '0.5' : remembered === 1 ? '1' : 'custom';
  const portionChoice = choice ?? defaultChoice;
  const customText = custom ?? String(remembered);
  const portionText = portionChoice === 'custom' ? customText : portionChoice;
  const logged = feedingsToday(events, petId, new Date());
  const done = logged.length;
  const byId = new Map(products.map((p) => [p.id, p]));

  function feedingLabel(feeding: Feeding) {
    const food = byId.get(feeding.productId);
    const name = food?.name ?? 'A deleted food';
    const amount = food ? formatCount(feeding.portion, food.container) : String(feeding.portion);
    return { name, amount };
  }

  // A wrong or extra feeding comes out here: its portion goes back in stock (spec 6.11).
  function confirmRemove(feeding: Feeding) {
    const { name, amount } = feedingLabel(feeding);
    Alert.alert('Remove this feeding?', `${amount} of ${name} goes back into stock.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => void actions.removeFeeding(feeding, name) },
    ]);
  }

  function confirmRemoveAll() {
    Alert.alert(
      `Remove all of today's feedings for ${pet?.name ?? 'this pet'}?`,
      'Their food goes back into stock and today starts over.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove all',
          style: 'destructive',
          onPress: () =>
            void (async () => {
              // Newest first, one at a time: each is its own stock transaction.
              for (const feeding of [...logged].reverse()) {
                if (!(await actions.removeFeeding(feeding, feedingLabel(feeding).name))) return;
              }
            })(),
        },
      ],
    );
  }

  async function log() {
    if (!product) return;
    const portion = parseNumber(portionText);
    if (portion === null || portion <= 0) {
      setError('Enter how much, like 0.5.');
      return;
    }
    setError(undefined);
    setSaving(true);
    const { id, name, autoDeduct } = product;
    // A feeding is the moment the app is for; mark it, even offline, before the write.
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    // Close the sheet first: a feeding that empties the food opens the rating sheet, and
    // going back afterwards would close that one instead.
    router.back();
    const result = await actions.change(id, -portion, 'feeding', petId);
    if (!result || !autoDeduct || useAutoDeductOffers.getState().declined.includes(id)) return;
    // The alert is global, so it stays up after the sheet closes.
    Alert.alert(
      'Turn off auto-deduct?',
      `${name} is also taken out of stock every day automatically. Turn that off so feedings aren't counted twice?`,
      [
        { text: 'Keep it', style: 'cancel', onPress: () => useAutoDeductOffers.getState().decline(id) },
        {
          text: 'Turn off',
          onPress: () =>
            void updateProduct(householdId, id, { autoDeduct: false }).catch((e: unknown) =>
              toast.show({ message: inventoryErrorMessage(e), tone: 'error' }),
            ),
        },
      ],
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{ padding: spacing.xl, gap: spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <PetPhoto pet={pet} size={56} />
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
            Feed {pet.name}
          </Text>
          <Text style={[typography.caption, { color: colors.textMuted }]}>
            {done >= pet.mealsPerDay
              ? `All ${String(pet.mealsPerDay)} meals logged today`
              : `${mealName(done + 1, pet.mealsPerDay)} · ${String(done)} of ${String(pet.mealsPerDay)} today`}
          </Text>
        </View>
      </View>

      {logged.length > 0 ? (
        <View style={{ gap: spacing.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text accessibilityRole="header" style={[typography.caption, { color: colors.textMuted }]}>
              Logged today
            </Text>
            {logged.length > 1 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove all of today's feedings for ${pet.name}`}
                onPress={confirmRemoveAll}
                hitSlop={8}
                style={{ minHeight: touchTarget - 16, justifyContent: 'center' }}>
                <Text style={[typography.caption, { color: colors.statusOut, fontWeight: '700' }]}>Remove all</Text>
              </Pressable>
            ) : null}
          </View>
          {logged.map((feeding, i) => {
            const { name, amount } = feedingLabel(feeding);
            const time = feeding.at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
            return (
              <View
                key={`${feeding.productId}-${String(feeding.at.getTime())}-${String(i)}`}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  paddingVertical: spacing.sm,
                  paddingHorizontal: spacing.md,
                  borderRadius: radius.lg,
                  backgroundColor: colors.surface,
                }}>
                <View style={{ flex: 1 }}>
                  <Text style={[typography.bodyStrong, { color: colors.text }]} numberOfLines={1}>
                    {name}
                  </Text>
                  <Text style={[typography.caption, { color: colors.textMuted }]}>
                    {mealName(i + 1, pet.mealsPerDay)} · {time} · {amount}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${mealName(i + 1, pet.mealsPerDay)}: ${amount} of ${name} at ${time}`}
                  onPress={() => confirmRemove(feeding)}
                  hitSlop={8}
                  style={({ pressed }) => ({
                    minHeight: touchTarget - 8,
                    justifyContent: 'center',
                    paddingHorizontal: spacing.sm,
                    opacity: pressed ? 0.6 : 1,
                  })}>
                  <Text style={[typography.bodyStrong, { color: colors.statusOut }]}>Remove</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}

      {foods.length === 0 ? (
        <Text style={[typography.body, { color: colors.textMuted }]}>
          No wet food in stock. Add some, or check Shopping.
        </Text>
      ) : (
        <View accessibilityRole="radiogroup" accessibilityLabel="Food" style={{ gap: spacing.sm }}>
          {foods.map((food) => {
            const active = food.id === productId;
            return (
              <Pressable
                key={food.id}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${food.name}${food.id === suggested ? ', suggested' : ''}, ${formatCount(food.onHand, food.container)} left`}
                onPress={() => {
                  setPicked(food.id);
                  setChoice(null);
                  setCustom(null);
                  setError(undefined);
                }}
                style={({ pressed }) => ({
                  minHeight: touchTarget + spacing.md,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  padding: spacing.md,
                  borderRadius: radius.lg,
                  borderWidth: 2,
                  borderColor: active ? colors.primary : 'transparent',
                  backgroundColor: pressed ? colors.surfaceRaised : colors.surface,
                })}>
                <ProductImage
                  imageUrl={food.imageUrl}
                  photo={food.photo}
                  category={food.category}
                  size={40}
                />
                <View style={{ flex: 1 }}>
                  <Text style={[typography.bodyStrong, { color: colors.text }]} numberOfLines={2}>
                    {food.name}
                  </Text>
                  <Text style={[typography.caption, { color: colors.textMuted }]}>
                    {food.id === suggested ? 'Suggested · ' : ''}
                    {formatCount(food.onHand, food.container)} left
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}

      {product ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={[typography.caption, { color: colors.textMuted }]}>
            How much ({CONTAINER_LABELS[product.container].many})
          </Text>
          <Chips label="Portion" options={PORTIONS} selected={portionChoice} onSelect={setChoice} />
          {portionChoice === 'custom' ? (
            <TextField
              label="Amount"
              hideLabel
              value={customText}
              onChangeText={setCustom}
              keyboardType="decimal-pad"
              placeholder="0.75"
              error={error}
            />
          ) : null}
        </View>
      ) : null}

      <Button label="Log feeding" onPress={() => void log()} busy={saving} disabled={!product} />
    </ScrollView>
  );
}
