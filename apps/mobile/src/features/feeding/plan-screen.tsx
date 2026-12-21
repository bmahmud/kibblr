import { router } from 'expo-router';
import { ActivityIndicator, Pressable, SectionList, Text, View } from 'react-native';

import { EmptyState } from '@/components/empty-state';
import { PetPhoto } from '@/features/pets/pet-photo';
import { useTheme } from '@/theme';

import { PLAN_DAYS, useMealPlan } from './hooks';
import { dayName, mealName } from './meal-label';

/** Each day with every pet's planned meals (spec 6.11). Tap a meal to log it. */
export default function PlanScreen() {
  const { colors, radius, spacing, typography, touchTarget } = useTheme();
  const { ready, pets, products, plan } = useMealPlan();
  const names = new Map(products.map((p) => [p.id, p.name]));

  if (!ready) {
    return <ActivityIndicator style={{ marginTop: spacing.xxl }} color={colors.primary} />;
  }
  if (pets.length === 0) {
    return <EmptyState title="No pets yet" body="Add your pets on the Pets tab to plan their meals." />;
  }

  const sections = Array.from({ length: PLAN_DAYS }, (_, day) => ({
    title: dayName(day),
    data: pets.flatMap((pet) =>
      (plan.get(pet.id) ?? []).filter((s) => s.day === day).map((slot) => ({ pet, slot })),
    ),
  })).filter((s) => s.data.length > 0);

  return (
    <SectionList
      style={{ backgroundColor: colors.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: spacing.xxl }}
      sections={sections}
      keyExtractor={({ pet, slot }) => `${pet.id}:${String(slot.day)}:${String(slot.meal)}`}
      stickySectionHeadersEnabled={false}
      renderSectionHeader={({ section }) => (
        <Text
          accessibilityRole="header"
          style={[typography.bodyStrong, { color: colors.text, paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.sm }]}>
          {section.title}
        </Text>
      )}
      renderItem={({ item: { pet, slot } }) => {
        const food = slot.productId ? names.get(slot.productId) : null;
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${pet.name}, ${mealName(slot.meal, pet.mealsPerDay)}: ${food ?? 'nothing left to rotate'}`}
            accessibilityHint={food ? 'Logs this feeding' : 'Opens Shopping'}
            onPress={() =>
              slot.productId
                ? router.push({ pathname: '/feed/[petId]', params: { petId: pet.id, productId: slot.productId } })
                : router.push('/shopping')
            }
            style={({ pressed }) => ({
              minHeight: touchTarget + spacing.sm,
              marginHorizontal: spacing.lg,
              marginBottom: spacing.xs,
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              paddingHorizontal: spacing.md,
              borderRadius: radius.md,
              backgroundColor: pressed ? colors.surfaceRaised : colors.surface,
            })}>
            <PetPhoto pet={pet} size={32} />
            <View style={{ flex: 1 }}>
              <Text style={[typography.caption, { color: colors.textMuted }]}>
                {pet.name} · {mealName(slot.meal, pet.mealsPerDay)}
              </Text>
              <Text style={[typography.body, { color: food ? colors.text : colors.statusLow }]} numberOfLines={1}>
                {food ?? 'Nothing left to rotate'}
              </Text>
            </View>
          </Pressable>
        );
      }}
    />
  );
}
