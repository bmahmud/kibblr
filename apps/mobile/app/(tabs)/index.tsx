import { CATEGORIES, activePets, addedToday, groupInventory, isNewProduct, runwayDays } from '@kibblr/core';
import type { Category } from '@kibblr/core';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Platform, SectionList, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Chips } from '@/components/chips';
import { EmptyState } from '@/components/empty-state';
import { PatternBackground } from '@/components/pattern-background';
import { PressableScale } from '@/components/pressable-scale';
import { SectionLabel } from '@/components/section-label';
import { TextField } from '@/components/text-field';
import { TabHeader } from '@/components/tab-header';
import { useOpenedHydrated, useOpenedIds } from '@/features/feeding/opened-store';
import { TodayCard } from '@/features/feeding/today-card';
import { CATEGORY_DISPLAY } from '@/features/inventory/category';
import { rateOf, useHouseholdSettings, useLearnedRates, useProducts, useRecentEvents } from '@/features/inventory/hooks';
import { InventoryRow } from '@/features/inventory/inventory-row';
import { LowStockFold } from '@/features/inventory/low-stock-fold';
import { StockSummary } from '@/features/inventory/stock-summary';
import { useStockActions } from '@/features/inventory/use-stock-actions';
import { usePets } from '@/features/pets/hooks';
import { useTheme } from '@/theme';

type CategoryFilter = Category | 'all';

const CATEGORY_FILTERS: { value: CategoryFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  ...CATEGORIES.map((value) => ({
    value,
    label: CATEGORY_DISPLAY[value].label,
  })),
];

const NO_ADDED: ReadonlyMap<string, number> = new Map();

export default function InventoryScreen() {
  const { scheme, colors, radius, spacing, typography, touchTarget, elevation } = useTheme();
  const insets = useSafeAreaInsets();
  const products = useProducts();
  const settings = useHouseholdSettings();
  const learned = rateOf(useLearnedRates());
  // "+2 today" badges (spec 6.2); shares the recent-events listener with the learned rates.
  const recent = useRecentEvents();
  const recentData = recent.status === 'ready' ? recent.data : null;
  const added = useMemo(() => (recentData ? addedToday(recentData, new Date()) : NO_ADDED), [recentData]);
  const actions = useStockActions();
  const openedIds = useOpenedIds();
  const openedLoaded = useOpenedHydrated();
  const now = new Date();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const pets = usePets();
  const [petFilter, setPetFilter] = useState<string>('all');
  const [lowOpen, setLowOpen] = useState(false);

  const allPets = pets.status === 'ready' ? pets.data : [];
  const filterPets = activePets(allPets);
  // Archived pets drop out of the avatars too.
  const petsById = new Map(filterPets.map((pet) => [pet.id, pet]));
  // A pet archived while selected falls back to everyone.
  const petId = filterPets.some((pet) => pet.id === petFilter) ? petFilter : null;

  const all = products.status === 'ready' ? products.data : [];
  const { lowOrOut, ok } = groupInventory(
    all,
    settings,
    { query, category: category === 'all' ? null : category, petId },
    learned,
  );
  // Nothing counts as new until the opened list has loaded, or opened products would flash NEW.
  // Work out which products are new once per render, not once per use.
  const newIds = new Set(
    [...lowOrOut, ...ok].filter((item) => openedLoaded && isNewProduct(item.product, now, openedIds)).map((item) => item.product.id),
  );
  const isNew = (item: { product: { id: string } }) => newIds.has(item.product.id);
  const fresh = [...lowOrOut, ...ok]
    .filter(isNew)
    .sort((a, b) => b.product.createdAt.getTime() - a.product.createdAt.getTime());
  const lowOrOutRest = lowOrOut.filter((item) => !isNew(item));
  const okRest = ok.filter((item) => !isNew(item));
  const filtered = query.trim() !== '' || category !== 'all' || petId !== null;
  // Low / Out is folded into one row until opened; a search or filter always shows its matches.
  const lowShown = lowOpen || filtered;
  const sections = [
    { kind: 'new' as const, title: `New · ${fresh.length}`, data: fresh, count: fresh.length },
    {
      kind: 'low' as const,
      title: `Low / Out · ${lowOrOutRest.length}`,
      data: lowShown ? lowOrOutRest : [],
      count: lowOrOutRest.length,
    },
    { kind: 'ok' as const, title: `In stock · ${okRest.length}`, data: okRest, count: okRest.length },
  ].filter((section) => section.count > 0);

  const header = (
    <View
      style={{
        padding: spacing.lg,
        gap: spacing.md,
      }}>
      <TabHeader title="Inventory">
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Scan"
          onPress={() => router.push('/scan')}
          style={[
            {
              width: touchTarget - 4,
              height: touchTarget - 4,
              borderRadius: radius.md,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.surface,
            },
            elevation('card'),
          ]}>
          <SymbolView name={{ ios: 'barcode.viewfinder', android: 'barcode_scanner', web: 'barcode_scanner' }} tintColor={colors.text} size={22} />
        </PressableScale>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Add product"
          onPress={() => router.push('/product/new')}
          style={[
            {
              height: touchTarget - 4,
              justifyContent: 'center',
              paddingHorizontal: spacing.lg,
              borderRadius: radius.md,
              backgroundColor: colors.primary,
            },
            scheme === 'light' ? elevation('card') : null,
          ]}>
          <Text style={[typography.bodyStrong, { color: colors.onPrimary }]}>+ Add</Text>
        </PressableScale>
      </TabHeader>
      <TodayCard selectedPetId={petId} onSelectPet={(id) => setPetFilter(id ?? 'all')} />
      {all.length > 0 ? (
        <>
          <StockSummary
            products={[...lowOrOut, ...ok].map((item) => item.product)}
            unit={settings.preferredWeightUnit}
            filtered={filtered}
          />
          <TextField
            label="Search"
            hideLabel
            value={query}
            onChangeText={setQuery}
            placeholder="Search name or brand"
            autoCorrect={false}
            spellCheck={false}
            clearButtonMode="while-editing"
            returnKeyType="search"
          />
          <Chips label="Category" options={CATEGORY_FILTERS} selected={category} onSelect={setCategory} scroll />
        </>
      ) : null}
    </View>
  );

  function empty() {
    if (products.status === 'loading') {
      return <ActivityIndicator style={{ marginTop: spacing.xxl }} color={colors.primary} />;
    }
    if (products.status === 'error') {
      return <EmptyState title="Couldn't load" body={products.message} />;
    }
    if (all.length === 0) {
      return (
        <EmptyState
          title="Add your first product"
          body="Add the cans and bags you have at home, then count them down as you use them.">
          <Button label="Add a product" onPress={() => router.push('/product/new')} />
        </EmptyState>
      );
    }
    return <EmptyState title="No matches" body="Try another search, category or pet." />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <PatternBackground />
      <SectionList
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingTop: Platform.OS === 'android' ? insets.top : 0,
          // Room for the tab bar and the undo toast.
          paddingBottom: spacing.xxl * 3,
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        sections={sections}
        keyExtractor={(item) => item.product.id}
        ListHeaderComponent={header}
        ListEmptyComponent={empty()}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) =>
          section.kind === 'low' && !filtered ? (
            <LowStockFold
              outCount={lowOrOutRest.filter((item) => item.status === 'out').length}
              lowCount={lowOrOutRest.filter((item) => item.status === 'low').length}
              open={lowOpen}
              onToggle={() => setLowOpen((open) => !open)}
            />
          ) : (
            <SectionLabel style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: spacing.sm }}>
              {section.title}
            </SectionLabel>
          )
        }
        renderItem={({ item }) => (
          <InventoryRow
            product={item.product}
            status={item.status}
            runway={runwayDays(item.product, learned(item.product))}
            unit={settings.preferredWeightUnit}
            isNew={isNew(item)}
            addedToday={added.get(item.product.id) ?? null}
            pets={item.product.petIds.flatMap((id) => {
              const pet = petsById.get(id);
              return pet ? [pet] : [];
            })}
            onAdd={() => void actions.change(item.product.id, 1)}
            onUse={() => void actions.change(item.product.id, -1)}
          />
        )}
      />
    </View>
  );
}
