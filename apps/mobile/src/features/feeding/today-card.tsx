import { mealsToday } from '@kibblr/core';
import { Link, router } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { PetPhoto } from '@/features/pets/pet-photo';
import { useTheme } from '@/theme';

import { useMealPlan } from './hooks';

type Props = {
  /** The pet the list is filtered by, or null for all. */
  selectedPetId: string | null;
  onSelectPet: (petId: string | null) => void;
};

const PHOTO = 72;

/**
 * Today (spec 6.2, 6.11): each active pet's photo, next suggested meal and a
 * Fed button. Tapping a photo filters Inventory by that pet; tap again for all.
 */
export function TodayCard({ selectedPetId, onSelectPet }: Props) {
  const { colors, radius, spacing, typography, touchTarget } = useTheme();
  const { ready, pets, products, events, plan } = useMealPlan();

  if (!ready) {
    return null;
  }

  const names = new Map(products.map((p) => [p.id, p.name]));
  const now = new Date();

  return (
    <View style={{ gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text accessibilityRole="header" style={[typography.bodyStrong, { color: colors.text }]}>
          Today
        </Text>
        {pets.length > 0 ? (
          <Link href="/plan" asChild>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="7-day meal plan"
              hitSlop={8}
              style={{ minHeight: touchTarget - 16, justifyContent: 'center' }}>
              <Text style={[typography.bodyStrong, { color: colors.primary }]}>7-day plan ›</Text>
            </Pressable>
          </Link>
        ) : null}
      </View>

      {pets.length === 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add a pet to plan meals"
          onPress={() => router.push('/pet/new')}
          style={{ minHeight: touchTarget, justifyContent: 'center' }}>
          <Text style={[typography.body, { color: colors.textMuted }]}>
            Add your pets to plan meals. <Text style={{ color: colors.primary, fontWeight: '600' }}>Add a pet</Text>
          </Text>
        </Pressable>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing.lg, alignItems: 'flex-start' }}>
          {pets.map((pet) => {
            const done = mealsToday(events, pet.id, now);
            const next = plan.get(pet.id)?.[0];
            const nextName = next?.productId ? names.get(next.productId) : null;
            const allDone = done >= pet.mealsPerDay;
            const selected = selectedPetId === pet.id;
            return (
              <View key={pet.id} style={{ width: PHOTO + spacing.xxl, alignItems: 'center', gap: spacing.xs }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${pet.name}, ${selected ? 'showing only their food' : 'show only their food'}`}
                  onPress={() => onSelectPet(selected ? null : pet.id)}
                  style={({ pressed }) => ({
                    padding: 3,
                    borderRadius: radius.pill,
                    borderWidth: 3,
                    borderColor: selected ? colors.primary : 'transparent',
                    opacity: pressed ? 0.8 : 1,
                  })}>
                  <PetPhoto pet={pet} size={PHOTO} />
                </Pressable>
                <Text style={[typography.bodyStrong, { color: colors.text }]} numberOfLines={1}>
                  {pet.name}
                </Text>
                <Text style={[typography.caption, { color: colors.textMuted, textAlign: 'center' }]} numberOfLines={2}>
                  {allDone ? 'All fed today' : nextName ? `Next: ${nextName}` : 'Nothing to rotate'}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Log a feeding for ${pet.name}, ${String(done)} of ${String(pet.mealsPerDay)} meals today`}
                  onPress={() =>
                    router.push({
                      pathname: '/feed/[petId]',
                      params: next?.productId ? { petId: pet.id, productId: next.productId } : { petId: pet.id },
                    })
                  }
                  style={({ pressed }) => ({
                    minHeight: touchTarget - 4,
                    minWidth: PHOTO,
                    paddingHorizontal: spacing.md,
                    borderRadius: radius.pill,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: allDone ? colors.surfaceRaised : colors.primary,
                    opacity: pressed ? 0.85 : 1,
                  })}>
                  <Text style={[typography.bodyStrong, { color: allDone ? colors.text : colors.onPrimary }]}>
                    {allDone ? 'Fed ✓' : 'Fed'}
                  </Text>
                </Pressable>
                <Text style={[typography.caption, { color: colors.textMuted, fontVariant: ['tabular-nums'] }]}>
                  {done} of {pet.mealsPerDay}
                </Text>
              </View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}
