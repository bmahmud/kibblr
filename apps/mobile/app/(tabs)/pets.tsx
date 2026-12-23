import { SPECIES_LABELS, activePets, petFoods } from '@kibblr/core';
import type { Pet, WithId } from '@kibblr/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PatternBackground } from '@/components/pattern-background';
import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { TabHeader } from '@/components/tab-header';
import { useProducts } from '@/features/inventory/hooks';
import { usePets } from '@/features/pets/hooks';
import { PetPhoto } from '@/features/pets/pet-photo';
import { useTheme } from '@/theme';

/** Pets (spec section 6.7): add, open, and archived ones kept out of the way. */
export default function PetsScreen() {
  const { colors, radius, spacing, typography, touchTarget, elevation } = useTheme();
  const insets = useSafeAreaInsets();
  const pets = usePets();
  const products = useProducts();
  const [showArchived, setShowArchived] = useState(false);

  const all = pets.status === 'ready' ? pets.data : [];
  const active = activePets(all);
  const archived = all
    .filter((pet) => pet.archived)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  const foodCount = (petId: string) => (products.status === 'ready' ? petFoods(products.data, petId).length : null);

  function row(pet: WithId<Pet>, index: number) {
    const count = foodCount(pet.id);
    const detail = [SPECIES_LABELS[pet.species], count === null ? null : `${count} ${count === 1 ? 'food' : 'foods'}`]
      .filter(Boolean)
      .join(' · ');
    return (
      <Pressable
        key={pet.id}
        accessibilityRole="button"
        accessibilityLabel={`${pet.name}, ${detail}`}
        onPress={() => router.push({ pathname: '/pet/[id]', params: { id: pet.id } })}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          paddingLeft: spacing.lg,
          backgroundColor: pressed ? colors.surfaceRaised : colors.surface,
          opacity: pet.archived ? 0.7 : 1,
        })}>
        <PetPhoto pet={pet} size={48} />
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            minHeight: touchTarget + spacing.xl,
            paddingRight: spacing.lg,
            // Separator inset past the photo, like an iOS grouped list.
            borderTopWidth: index === 0 ? 0 : 1,
            borderTopColor: colors.border,
          }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[typography.bodyStrong, { color: colors.text }]}>{pet.name}</Text>
            <Text style={[typography.caption, { color: colors.textMuted }]}>{detail}</Text>
          </View>
          <Text style={[typography.body, { color: colors.textMuted }]}>›</Text>
        </View>
      </Pressable>
    );
  }

  function group(list: WithId<Pet>[]) {
    return (
      <View style={[{ borderRadius: radius.lg }, elevation('card')]}>
        <View style={{ borderRadius: radius.lg, backgroundColor: colors.surface, overflow: 'hidden' }}>
          {list.map(row)}
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <PatternBackground />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          padding: spacing.lg,
          paddingTop: (Platform.OS === 'android' ? insets.top : 0) + spacing.lg,
          gap: spacing.sm,
          paddingBottom: spacing.xxl * 3,
        }}>
        <TabHeader title="Pets">
          {active.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add pet"
              hitSlop={{ top: 4, bottom: 4 }}
              onPress={() => router.push('/pet/new')}
              style={{
                minHeight: touchTarget - 8,
                justifyContent: 'center',
                paddingHorizontal: spacing.lg,
                borderRadius: radius.pill,
                backgroundColor: colors.primary,
              }}>
              <Text style={[typography.bodyStrong, { color: colors.onPrimary }]}>+ Add</Text>
            </Pressable>
          ) : null}
        </TabHeader>

        {pets.status === 'loading' ? (
          <ActivityIndicator style={{ marginTop: spacing.xxl }} color={colors.primary} />
        ) : null}
        {pets.status === 'error' ? <EmptyState title="Couldn't load" body={pets.message} /> : null}
        {pets.status === 'ready' && active.length === 0 ? (
          <EmptyState
            title="Add your first pet"
            body="Then pick who eats each food, and Kibblr will ask how they liked it when it runs out.">
            <Button label="Add a pet" onPress={() => router.push('/pet/new')} />
          </EmptyState>
        ) : null}

        {active.length > 0 ? group(active) : null}

        {archived.length > 0 ? (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: showArchived }}
              onPress={() => setShowArchived((open) => !open)}
              style={{ minHeight: touchTarget, justifyContent: 'center', marginTop: spacing.md }}>
              <Text
                style={[typography.label, { color: colors.textMuted }]}>
                {showArchived ? '▾' : '▸'} Archived · {archived.length}
              </Text>
            </Pressable>
            {showArchived ? group(archived) : null}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}
