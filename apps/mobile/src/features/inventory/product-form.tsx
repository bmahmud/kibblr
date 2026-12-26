import {
  CATEGORIES,
  CONTAINERS,
  CONTAINER_LABELS,
  PLANNED_CATEGORIES,
  defaultContainer,
  defaultSizeUnit,
  nameLooksSeafood,
  validateProductForm,
} from '@kibblr/core';
import type {
  Container,
  DisplayUnit,
  ProductFields,
  ProductFormErrors,
  ProductFormInput,
  WeightUnit,
} from '@kibblr/core';
import { useState } from 'react';
import { ScrollView, Switch, Text, View } from 'react-native';

import { AmountInput } from '@/components/amount-input';
import { Button } from '@/components/button';
import { Chips, MultiChips } from '@/components/chips';
import { ProductImage } from '@/components/product-image';
import { TextField } from '@/components/text-field';
import { useActivePets } from '@/features/pets/hooks';
import { useTheme } from '@/theme';

import { CATEGORY_DISPLAY } from './category';

const CONTAINER_OPTIONS = CONTAINERS.map((value) => ({
  value,
  label: CONTAINER_LABELS[value].one[0]?.toUpperCase() + CONTAINER_LABELS[value].one.slice(1),
}));

/** The household's own units first. */
const SIZE_UNITS: Record<WeightUnit, readonly DisplayUnit[]> = {
  lb: ['oz', 'lb', 'floz', 'cup', 'g', 'kg', 'ml'],
  kg: ['g', 'kg', 'ml', 'oz', 'lb', 'floz', 'cup'],
};

type Props = {
  initial: ProductFormInput;
  unit: WeightUnit;
  submitLabel: string;
  onSubmit: (fields: ProductFields, startingCount: number) => Promise<void>;
  /** A scanned barcode, shown read-only. */
  barcode?: string | null;
  /** Set when the barcode lookup filled the form in: its photo and which database it came from. */
  lookup?: { imageUrl: string | null; sourceLabel: string } | null;
};

/** New and Edit product (spec section 6.4). Stock is counted in packages; the size is just for reference. */
export function ProductForm({ initial, unit, submitLabel, onSubmit, barcode = null, lookup = null }: Props) {
  const { colors, spacing, typography } = useTheme();
  const [form, setForm] = useState<ProductFormInput>(initial);
  const [errors, setErrors] = useState<ProductFormErrors>({});
  const [saving, setSaving] = useState(false);
  // A new product's container follows its type until it is picked by hand.
  const [containerPicked, setContainerPicked] = useState(initial.mode === 'edit');
  const creating = form.mode === 'create';
  const container = CONTAINER_LABELS[form.container];
  const pets = useActivePets();

  function update(patch: Partial<ProductFormInput>) {
    setForm((current) => ({ ...current, ...patch }));
  }

  function changeContainer(next: Container) {
    update(form.sizeValue.trim() ? { container: next } : { container: next, sizeUnit: defaultSizeUnit(next, unit) });
  }

  async function submit() {
    const result = validateProductForm(form);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await onSubmit(result.fields, result.startingCount);
    } finally {
      setSaving(false);
    }
  }

  return (
    // Not KeyboardAvoidingView: inside a modal sheet it measures from the wrong
    // origin and left the Save button under the keyboard.
    <ScrollView
      style={{ backgroundColor: colors.background }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: spacing.xl, gap: spacing.lg }}>
      {lookup ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          {lookup.imageUrl ? (
            <ProductImage imageUrl={lookup.imageUrl} category={form.category} size={64} />
          ) : null}
          <Text style={[typography.caption, { color: colors.textMuted, flex: 1 }]}>
            Filled in from {lookup.sourceLabel}. Check the details before saving.
            {barcode ? `
Barcode ${barcode}` : ''}
          </Text>
        </View>
      ) : barcode ? (
        <Text style={[typography.caption, { color: colors.textMuted }]}>
          Barcode {barcode} · not in your inventory yet
        </Text>
      ) : null}
      <TextField
        label="Name"
        value={form.name}
        onChangeText={(name) => update({ name })}
        error={errors.name}
        placeholder="Salmon Feast"
        autoCapitalize="words"
      />
      <TextField
        label="Brand (optional)"
        value={form.brand}
        onChangeText={(brand) => update({ brand })}
        error={errors.brand}
        autoCapitalize="words"
        autoCorrect={false}
      />

      <View style={{ gap: spacing.xs }}>
        <Text style={[typography.caption, { color: colors.textMuted }]}>Type</Text>
        <Chips
          label="Type"
          options={CATEGORIES.map((value) => ({
            value,
            label: CATEGORY_DISPLAY[value].label,
          }))}
          selected={form.category}
          onSelect={(category) => {
            update({ category });
            if (!containerPicked) {
              changeContainer(defaultContainer(category));
            }
          }}
        />
      </View>

      <View style={{ gap: spacing.xs }}>
        <Text style={[typography.caption, { color: colors.textMuted }]}>Comes in a</Text>
        <Chips
          label="Comes in a"
          scroll
          options={CONTAINER_OPTIONS}
          selected={form.container}
          onSelect={(next) => {
            setContainerPicked(true);
            changeContainer(next);
          }}
        />
      </View>

      <AmountInput
        label={`Size of one ${container.one} (optional)`}
        units={SIZE_UNITS[unit]}
        value={form.sizeValue}
        onChangeValue={(sizeValue) => update({ sizeValue })}
        unit={form.sizeUnit}
        onChangeUnit={(sizeUnit) => update({ sizeUnit })}
        error={errors.size}
        placeholder={form.container === 'bag' ? '16' : '3'}
      />

      {pets.length > 0 ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={[typography.caption, { color: colors.textMuted }]}>Who eats it</Text>
          <MultiChips
            label="Who eats it"
            options={pets.map((pet) => ({ value: pet.id, label: pet.name }))}
            selected={form.petIds}
            onChange={(petIds) => update({ petIds })}
          />
        </View>
      ) : null}

      {PLANNED_CATEGORIES.has(form.category) ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <Text style={[typography.bodyStrong, { color: colors.text }]}>Seafood</Text>
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              Fish or shellfish. The meal plan suggests seafood first.
            </Text>
          </View>
          <Switch
            accessibilityLabel="Seafood"
            value={form.seafood ?? nameLooksSeafood(form.name)}
            onValueChange={(seafood) => update({ seafood })}
            trackColor={{ true: colors.primary, false: colors.border }}
            ios_backgroundColor={colors.border}
          />
        </View>
      ) : null}

      {PLANNED_CATEGORIES.has(form.category) ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <Text style={[typography.bodyStrong, { color: colors.text }]}>Dinner only</Text>
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              Never planned for breakfast. Can be dinner every day.
            </Text>
          </View>
          <Switch
            accessibilityLabel="Dinner only"
            value={form.dinnerOnly}
            onValueChange={(dinnerOnly) => update({ dinnerOnly })}
            trackColor={{ true: colors.primary, false: colors.border }}
            ios_backgroundColor={colors.border}
          />
        </View>
      ) : null}

      <TextField
        label="Store link (optional)"
        value={form.reorderUrl}
        onChangeText={(reorderUrl) => update({ reorderUrl })}
        error={errors.reorderUrl}
        placeholder="chewy.com/…"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
      />

      {creating ? (
        <TextField
          label={`How many ${container.many} on hand now`}
          value={form.startingCount}
          onChangeText={(startingCount) => update({ startingCount })}
          error={errors.startingCount}
          keyboardType="decimal-pad"
          placeholder="0"
        />
      ) : null}

      <Button label={submitLabel} onPress={() => void submit()} busy={saving} />
    </ScrollView>
  );
}
