import { activePets, eventsForPet } from '@kibblr/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';

import { Button } from '@/components/button';
import { Chips } from '@/components/chips';
import { EmptyState } from '@/components/empty-state';
import { EventRow } from '@/features/inventory/event-row';
import { useEvents, useProducts } from '@/features/inventory/hooks';
import { usePets } from '@/features/pets/hooks';
import { useTheme } from '@/theme';

const PAGE = 50;

/** Every stock change, newest first, optionally for one product or pet (spec section 6.9). */
export default function HistoryScreen() {
  const { productId, petId } = useLocalSearchParams<{ productId?: string; petId?: string }>();
  const { colors, spacing } = useTheme();
  const [max, setMax] = useState(PAGE);
  // Archived products too, so their old events still have names and containers.
  const products = useProducts({ includeArchived: true });
  const events = useEvents({ productId: productId ?? null, max });

  const byId = new Map(products.status === 'ready' ? products.data.map((p) => [p.id, p]) : []);
  const filterOptions = [
    { value: 'all', label: 'All products' },
    ...(products.status === 'ready'
      ? products.data
          .filter((p) => !p.archived || p.id === productId)
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((p) => ({ value: p.id, label: p.name }))
      : []),
  ];

  const pets = usePets();
  const petOptions =
    pets.status === 'ready' ? activePets(pets.data).map((pet) => ({ value: pet.id, label: pet.name })) : [];

  const petNames = new Map(pets.status === 'ready' ? pets.data.map((pet) => [pet.id, pet.name]) : []);

  const loaded = events.status === 'ready' ? events.data : [];
  // A pet's history: events naming it, or for the foods it eats or rated.
  const list =
    petId && products.status === 'ready' ? eventsForPet(loaded, products.data, petId) : loaded;

  return (
    <FlatList
      style={{ backgroundColor: colors.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl * 3 }}
      data={list}
      keyExtractor={(event) => event.id}
      ListHeaderComponent={
        <View style={{ paddingVertical: spacing.md, gap: spacing.sm }}>
          <Chips
            label="Product"
            scroll
            options={filterOptions}
            selected={productId ?? 'all'}
            onSelect={(value) => {
              setMax(PAGE);
              router.setParams({ productId: value === 'all' ? undefined : value });
            }}
          />
          {petOptions.length > 0 ? (
            <Chips
              label="Pet"
              scroll
              options={[{ value: 'all', label: 'All pets' }, ...petOptions]}
              selected={petId ?? 'all'}
              onSelect={(value) => router.setParams({ petId: value === 'all' ? undefined : value })}
            />
          ) : null}
        </View>
      }
      ListEmptyComponent={
        events.status === 'loading' ? (
          <ActivityIndicator style={{ marginTop: spacing.xxl }} color={colors.primary} />
        ) : events.status === 'error' ? (
          <EmptyState title="Couldn't load" body={events.message} />
        ) : (
          <EmptyState
            title="Nothing yet"
            body={petId ? 'No changes to this pet’s foods yet. Set who eats a product on its Edit page.' : 'Every add and use shows up here.'}
          />
        )
      }
      renderItem={({ item }) => {
        const product = byId.get(item.productId);
        // Containers come from the product; while products load, rows wait rather than guess.
        return product ? (
          <EventRow
            event={item}
            container={product.container}
            productName={productId ? undefined : product.name}
            petName={item.petId ? petNames.get(item.petId) : undefined}
          />
        ) : null;
      }}
      ListFooterComponent={
        loaded.length === max ? (
          <View style={{ paddingTop: spacing.lg }}>
            <Button label="Load more" variant="secondary" onPress={() => setMax((n) => n + PAGE)} />
          </View>
        ) : undefined
      }
    />
  );
}
