import { mealsToday } from '@kibblr/core';
import { Link, router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Card } from '@/components/card';
import { PressableScale } from '@/components/pressable-scale';
import { PetPhoto } from '@/features/pets/pet-photo';
import { useTheme } from '@/theme';

import { useMealPlan } from './hooks';

type Props = {
  /** The pet the list is filtered by, or null for all. */
  selectedPetId: string | null;
  onSelectPet: (petId: string | null) => void;
};

const PHOTO = 84;
/** Tile width when there are too many pets to share the row and it scrolls. */
const SCROLL_TILE = 148;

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
    <Card raised style={{ gap: spacing.md, padding: spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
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
            Add your pets to plan meals. <Text style={{ color: colors.primary, fontWeight: '700' }}>Add a pet</Text>
          </Text>
        </Pressable>
      ) : (
        <PetRow scroll={pets.length > 2}>
          {pets.map((pet) => {
            const done = mealsToday(events, pet.id, now);
            const next = plan.get(pet.id)?.[0];
            const nextName = next?.productId ? names.get(next.productId) : null;
            const allDone = done >= pet.mealsPerDay;
            const selected = selectedPetId === pet.id;
            const count = `${String(done)} of ${String(pet.mealsPerDay)}`;
            return (
              <View
                key={pet.id}
                style={[
                  {
                    alignItems: 'center',
                    gap: spacing.xs,
                    padding: spacing.md,
                    borderRadius: radius.lg,
                    backgroundColor: colors.accentSoft,
                  },
                  pets.length > 2 ? { width: SCROLL_TILE } : { flex: 1 },
                ]}>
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
                {/* One pip per meal, filled as they're fed. The Fed button reads the count aloud. */}
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={{ flexDirection: 'row', gap: 4 }}>
                  {Array.from({ length: pet.mealsPerDay }, (_, i) => (
                    <View
                      key={i}
                      style={{
                        width: 18,
                        height: 6,
                        borderRadius: radius.pill,
                        backgroundColor: i < done ? colors.primary : colors.border,
                      }}
                    />
                  ))}
                </View>
                <Text style={[typography.bodyStrong, { color: colors.text }]} numberOfLines={1}>
                  {pet.name}
                </Text>
                <Text style={[typography.caption, { color: colors.textMuted, textAlign: 'center' }]} numberOfLines={2}>
                  {allDone ? 'All fed today' : nextName ? `Next: ${nextName}` : 'Nothing to rotate'}
                </Text>
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel={`Log a feeding for ${pet.name}, ${count} meals today`}
                  onPress={() =>
                    router.push({
                      pathname: '/feed/[petId]',
                      params: next?.productId ? { petId: pet.id, productId: next.productId } : { petId: pet.id },
                    })
                  }
                  style={{
                    alignSelf: 'stretch',
                    minHeight: touchTarget - 4,
                    marginTop: spacing.xs,
                    paddingHorizontal: spacing.sm,
                    borderRadius: radius.pill,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: allDone ? 'transparent' : colors.primary,
                    borderWidth: allDone ? 2 : 0,
                    borderColor: colors.statusOk,
                  }}>
                  <Text
                    style={[
                      typography.bodyStrong,
                      { color: allDone ? colors.statusOk : colors.onPrimary, fontVariant: ['tabular-nums'] },
                    ]}>
                    {allDone ? `Fed ✓ ${count}` : `Fed · ${count}`}
                  </Text>
                </PressableScale>
              </View>
            );
          })}
        </PetRow>
      )}
    </Card>
  );
}

/** Two pets share the row; more than that scroll sideways. */
function PetRow({ scroll, children }: { scroll: boolean; children: ReactNode }) {
  const { spacing } = useTheme();
  if (scroll) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: spacing.md, alignItems: 'stretch' }}>
        {children}
      </ScrollView>
    );
  }
  return <View style={{ flexDirection: 'row', gap: spacing.md }}>{children}</View>;
}
