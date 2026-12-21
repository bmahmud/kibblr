# Soft & warm redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle the app to direction A from the design canvas (https://claude.ai/artifact/M5CMykRrKnz9n43mcZnMrd). That means a rounded Nunito font, warm backgrounds, soft-shadowed cards with bigger corners, category-tinted icon tiles instead of emoji, a roomier Today card, and small press, haptic and badge motions. Behaviour does not change.

**Architecture:**
- **Theme first.** Most of the look comes from `src/theme`: font family, radius scale, shadow colour, category tile colours and a `label` text style. Every screen that already reads `useTheme()` picks those up.
- **Shared components.** Three new ones carry the rest: `Card`, `PressableScale` and `SectionLabel`. Screens swap their inline surface and section-header styles for them.
- **Contrast stays checked.** A Jest test checks text contrast for every theme, in light and dark, so the new colours can't quietly fail 4.5:1.

**Tech Stack:**
- Expo SDK 58 and React Native 0.88. Shadows use `boxShadow`; fonts load through `expo-font` `useFonts`; icons are `expo-symbols`; motion is `react-native-reanimated` 4; vibration is `expo-haptics`. All of these are already installed.
- One new dependency: `@expo-google-fonts/nunito`.
- Tests use Jest (`jest-expo`).

**Branch:** `soft-warm-redesign`, cut from `feeding-rotation`.
- **Why that base:** the Today card and the NEW badge only exist on `feeding-rotation`.
- **PR order:** open the PR after `feeding-rotation` is merged, or stack it on top.

**Shipping:** everything is JavaScript plus font files bundled by Metro.
- Expo Go loads them at runtime with `useFonts`; the config-plugin route needs a dev build, so it's not used.
- One EAS Update reaches TestFlight with no rebuild.

**Out of scope:**
- No change to the native tab bar. `NativeTabs` already follows the theme colours.
- No change to layouts, data, navigation or copy beyond what each task lists.

---

## Decisions (and why)

- **Font: Nunito only.** One family, weights 400/600/700/800, loaded under one name with the SDK 58 `useFonts([{ fontFamily, fontDefinitions }])` form.
  - The mockup used Nunito plus Nunito Sans. One rounded family is simpler, keeps the "one family" rule and needs one package instead of two.
  - The single-name form means `fontWeight` keeps working everywhere, including the 14 inline `fontWeight` overrides. Screens don't need a family name per weight.
- **New dependency, `@expo-google-fonts/nunito`.** The phone has no Nunito, and the package is Expo's official set of Google Fonts files. Install it with `npx expo install`.
- **Meal progress uses pips, not a ring.**
  - A partial ring needs `react-native-svg`, which isn't installed.
  - Pips are one small pill per meal, filled when fed. They read just as well for 1 to 4 meals, and they need no second dependency.
- **Shadows in light mode only.** In dark mode, shadows don't show on dark surfaces, so cards get a 1 px `border` instead.
- **Category tiles look the same in every theme.** This matches how `status` colours already work: a cool tile for wet and pâté, amber for dry, rose for treats, neutral for the rest. Icons are SF Symbols in a darker ink of the same hue.
- **Reduced motion is respected.** Reanimated's default `ReduceMotion.System` skips the springs when the phone's Reduce Motion setting is on.

---

## File map

- **Modify:**
  - `apps/mobile/package.json` (add the font package)
  - `apps/mobile/app/_layout.tsx` (load fonts, keep the splash up until they're ready)
  - `apps/mobile/src/theme/tokens.ts` (font, radius, new colour tokens, `label` style, category tiles)
  - `apps/mobile/src/theme/index.ts` (`elevation()` helper, export category tiles)
- **Create:**
  - `apps/mobile/src/theme/contrast.ts` and `contrast.test.ts`
  - `apps/mobile/src/theme/tokens.test.ts`
  - `apps/mobile/src/components/card.tsx`
  - `apps/mobile/src/components/pressable-scale.tsx`
  - `apps/mobile/src/components/section-label.tsx`
- **Modify (components):**
  - `button.tsx` (scale on press, pill shape, shadow on primary)
  - `tab-header.tsx`, `new-badge.tsx`, `product-image.tsx`, `chips.tsx`
- **Modify (features):**
  - `features/inventory/category.ts` (symbol per category instead of emoji)
  - `features/inventory/inventory-row.tsx`, `features/inventory/stock-summary.tsx`
  - `features/feeding/today-card.tsx`
- **Modify (screens):**
  - `app/(tabs)/index.tsx`, `shopping.tsx`, `pets.tsx`, `settings.tsx`
  - `app/feed/[petId].tsx` (haptic on Fed)
  - `app/archived.tsx`, `app/pet/[id]/index.tsx`, `app/product/[id]/index.tsx`
  - `features/inventory/product-form.tsx`
- **Docs:** `KIBBLR_DESIGN.md` gets a short "Look and feel" note.

---

### Task 1: Branch, font package, font loading

**Files:** `apps/mobile/package.json`, `apps/mobile/app/_layout.tsx`

- [ ] **Step 1: Cut the branch**

```bash
git checkout feeding-rotation && git checkout -b soft-warm-redesign
```

- [ ] **Step 2: Install the font package** (run from PowerShell in `apps/mobile`)

```powershell
npx expo install @expo-google-fonts/nunito
```

Expected: `package.json` gains `@expo-google-fonts/nunito`. The root `package-lock.json` updates. Commit only those two files; the untracked root `app.json` and `apps/mobile/.gitignore` are the user's.

- [ ] **Step 3: Load the four weights under one family and hold the splash until they're ready.** In `app/_layout.tsx`:

```tsx
import { useFonts } from 'expo-font';

/** Nunito, one family name for every weight so `fontWeight` picks the face (SDK 58 form). */
const FONTS = [
  {
    fontFamily: 'Nunito',
    fontDefinitions: [
      { path: require('@expo-google-fonts/nunito/400Regular/Nunito_400Regular.ttf'), weight: 400, style: 'normal' },
      { path: require('@expo-google-fonts/nunito/600SemiBold/Nunito_600SemiBold.ttf'), weight: 600, style: 'normal' },
      { path: require('@expo-google-fonts/nunito/700Bold/Nunito_700Bold.ttf'), weight: 700, style: 'normal' },
      { path: require('@expo-google-fonts/nunito/800ExtraBold/Nunito_800ExtraBold.ttf'), weight: 800, style: 'normal' },
    ],
  },
] as const;
```

- **Check the paths** against `node_modules/@expo-google-fonts/nunito` before using them.
- **ESLint:** if it rejects `require`, use `import` of the `.ttf` assets. The package also exports the module ids as `Nunito_400Regular` and so on, so `path: Nunito_400Regular` works too.
- **In `RootLayout`:** call `const [fontsLoaded, fontError] = useFonts(FONTS);` and pass `fontsReady = fontsLoaded || fontError !== null` into `RootStack`.
- **Splash:** `RootStack` hides the splash only when `state.status !== 'loading' && fontsReady`.
- **If a font fails to load:** the app falls back to the system font instead of hanging on the splash.

- [ ] **Step 4: Check the bundle builds** (PowerShell, `apps/mobile`)

```powershell
npx expo export --platform ios --output-dir $env:TEMP\kibblr-export; Remove-Item -Recurse -Force $env:TEMP\kibblr-export
```

Expected: the export succeeds and includes four `Nunito_*.ttf` assets.

- [ ] **Step 5: Commit**: "Load Nunito for the soft & warm redesign"

---

### Task 2: Contrast helper (test first)

**Files:** create `apps/mobile/src/theme/contrast.ts` and `contrast.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { contrastRatio } from './contrast';

describe('contrastRatio', () => {
  it('is 21 for black on white', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
  });
  it('is 1 for a colour on itself', () => {
    expect(contrastRatio('#A85A1C', '#A85A1C')).toBeCloseTo(1, 5);
  });
  it('does not depend on order', () => {
    expect(contrastRatio('#5F5C54', '#F7F3EE')).toBeCloseTo(contrastRatio('#F7F3EE', '#5F5C54'), 5);
  });
  it('matches a known WCAG value', () => {
    // #767676 on white is the classic 4.54:1.
    expect(contrastRatio('#767676', '#FFFFFF')).toBeCloseTo(4.54, 2);
  });
});
```

- [ ] **Step 2: Run it and see it fail**: `npm test -w @kibblr/mobile -- contrast`. Expected: it fails because the module isn't found.

- [ ] **Step 3: Implement**

```ts
/** WCAG 2 contrast ratio between two `#RRGGBB` colours, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}
```

- [ ] **Step 4: Run it and see it pass.**
- [ ] **Step 5: Commit**: "Contrast ratio helper for theme tests"

---

### Task 3: Theme tokens (test first)

**Files:** create `apps/mobile/src/theme/tokens.test.ts`; modify `tokens.ts` and `index.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { contrastRatio } from './contrast';
import { CATEGORY_TILES, THEMES, typography } from './tokens';

const schemes = THEMES.flatMap((t) => [
  [`${t.id} light`, t.light] as const,
  [`${t.id} dark`, t.dark] as const,
]);

describe.each(schemes)('%s', (_name, c) => {
  it.each([
    ['text on background', c.text, c.background],
    ['text on surface', c.text, c.surface],
    ['muted text on background', c.textMuted, c.background],
    ['muted text on surface', c.textMuted, c.surface],
    ['muted text on accentSoft', c.textMuted, c.accentSoft],
    ['text on accentSoft', c.text, c.accentSoft],
    ['button label on primary', c.onPrimary, c.primary],
    ['links on surface', c.primary, c.surface],
  ])('%s is at least 4.5:1', (_label, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('category tiles', () => {
  it.each(['light', 'dark'] as const)('icons stand out from their tile in %s (3:1 for graphics)', (scheme) => {
    for (const tile of Object.values(CATEGORY_TILES[scheme])) {
      expect(contrastRatio(tile.ink, tile.background)).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('typography', () => {
  it('uses Nunito for every style', () => {
    for (const style of Object.values(typography)) {
      expect(style.fontFamily).toBe('Nunito');
    }
  });
});
```

- [ ] **Step 2: Run it and see it fail**: `npm test -w @kibblr/mobile -- tokens`. Expected: it fails because `accentSoft`, `CATEGORY_TILES` and `fontFamily` don't exist.

- [ ] **Step 3: Change `tokens.ts`**

Colours:
- **New fields on `ColorTokens`:**
  - `accentSoft`: a primary-tinted soft background, for pet tiles in Today, the "Running low" tile and the NEW outline;
  - `shadow`: an `rgba()` string tinted from each theme's text colour, used only in light mode.
- **Light-mode values for each theme:**

| theme | background | border | accentSoft | shadow |
|---|---|---|---|---|
| kibble | `#F7F3EE` | `#EDE4DA` | `#FBEFE6` | `rgba(90,60,30,0.08)` |
| ocean | `#F2F6FA` (same) | `#D5E0EB` (same) | `#E7F0FA` | `rgba(20,50,90,0.08)` |
| sage | `#F3F6F1` (same) | `#D7DFD1` (same) | `#E9F2EA` | `rgba(30,60,35,0.08)` |
| berry | `#F8F4F8` (same) | `#E3D7E3` (same) | `#F6E8F5` | `rgba(80,30,75,0.08)` |

- **Dark mode:**
  - `accentSoft`: kibble `#2E2219`, ocean `#16263A`, sage `#1C2A1E`, berry `#2E1C2C`.
  - `shadow`: `'transparent'` for every theme.

Category tiles, the same in every theme (like `status`):

```ts
export type CategoryTile = { background: string; ink: string };
export type TileKind = 'wet' | 'dry' | 'treat' | 'other';
export const CATEGORY_TILES: Record<'light' | 'dark', Record<TileKind, CategoryTile>> = {
  light: {
    wet: { background: '#E6EEF7', ink: '#3B5E86' },
    dry: { background: '#F7EBD8', ink: '#8A6420' },
    treat: { background: '#FBE6EE', ink: '#93365C' },
    other: { background: '#ECEAE6', ink: '#5F5C54' },
  },
  dark: {
    wet: { background: '#1E2A38', ink: '#9DBEE3' },
    dry: { background: '#33291A', ink: '#E2BE7C' },
    treat: { background: '#3A2230', ink: '#EBA3C2' },
    other: { background: '#2A2925', ink: '#B5B2A8' },
  },
};
```

Radius and type:
- **Radius:** `{ sm: 8, md: 14, lg: 20, xl: 26, pill: 999 }`.
- **Typography:** every style gets `fontFamily: 'Nunito'`. Weights:
  - caption 400;
  - body 400;
  - bodyStrong 700;
  - title 800;
  - display 800.
- **New `label` style:** `{ fontFamily: 'Nunito', fontSize: 12, lineHeight: 16, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' }`, for section headers.

- **If a contrast assertion fails,** darken the foreground. For example, berry dark `textMuted` on `accentSoft` may need a lighter value. Never relax the test.

- [ ] **Step 4: Change `index.ts`.** Add `elevation` to `Theme`, re-export `CATEGORY_TILES` and the types, and add:

```ts
import type { ViewStyle } from 'react-native';

/** Soft card shadow in light mode; a hairline border in dark mode, where shadows don't show. */
function elevation(scheme: ColorScheme, colors: ColorTokens, level: 'card' | 'raised'): ViewStyle {
  if (scheme === 'dark') {
    return { borderWidth: 1, borderColor: colors.border };
  }
  return { boxShadow: level === 'card' ? `0 4px 14px ${colors.shadow}` : `0 10px 30px ${colors.shadow}` };
}
```

- **Exposed as:** `theme.elevation(level)`, built in `getTheme` with the scheme and colours bound.
- **Also in `Theme`:** a `tiles` field, `CATEGORY_TILES[scheme]`.

- [ ] **Step 5: Run the tests**: `npm test -w @kibblr/mobile -- tokens contrast`. Expected: they pass.
- [ ] **Step 6: `npm run check`.** Expected: typecheck passes; nothing else reads the radius keys by number.
- [ ] **Step 7: Commit**: "Theme: Nunito, softer radius, shadows, category tiles"

---

### Task 4: Shared components (Card, PressableScale, SectionLabel)

**Files:** create the three files in `apps/mobile/src/components/`

- [ ] **Step 1: `pressable-scale.tsx`**: a `Pressable` that springs to 0.97 while pressed.

```tsx
import type { ReactNode } from 'react';
import { Pressable } from 'react-native';
import type { PressableProps, StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const SPRING = { damping: 18, stiffness: 320, mass: 0.6 };

type Props = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  /** How far it shrinks while held; 0.97 by default, 0.98 for big cards. */
  pressedScale?: number;
};

/** Shrinks slightly under the finger and springs back: the press feedback for buttons and cards. */
export function PressableScale({ style, children, pressedScale = 0.97, onPressIn, onPressOut, ...rest }: Props) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => {
        scale.value = withSpring(pressedScale, SPRING);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.value = withSpring(1, SPRING);
        onPressOut?.(e);
      }}
      style={[style, animated]}>
      {children}
    </AnimatedPressable>
  );
}
```

- [ ] **Step 2: `card.tsx`**

```tsx
import type { ReactNode } from 'react';
import { View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

type Props = { children: ReactNode; style?: StyleProp<ViewStyle>; raised?: boolean };

/** A white rounded surface with a soft shadow (a border in dark mode). */
export function Card({ children, style, raised = false }: Props) {
  const { colors, radius, elevation } = useTheme();
  return (
    <View
      style={[
        { backgroundColor: colors.surface, borderRadius: raised ? radius.xl : radius.lg },
        elevation(raised ? 'raised' : 'card'),
        style,
      ]}>
      {children}
    </View>
  );
}
```

- [ ] **Step 3: `section-label.tsx`**: `<Text accessibilityRole="header" style={[typography.label, { color: colors.textMuted }, style]}>`, with an optional `style` prop for padding.
- [ ] **Step 4: `npm run check`**, then commit: "Card, PressableScale and SectionLabel"

---

### Task 5: Base components restyled

**Files:**
- `components/button.tsx`, `tab-header.tsx`, `new-badge.tsx`, `chips.tsx`, `product-image.tsx`
- `features/inventory/category.ts`
- every `ProductImage` caller (7 places, listed below)

- [ ] **Step 1: Button.** Use `PressableScale` and drop the `pressed` opacity, but keep the disabled opacity of 0.6.
  - Primary: `borderRadius: radius.pill` plus `elevation('card')`.
  - Secondary: `radius.pill` and a `colors.border` border.
  - Link: unchanged apart from the scale.
- [ ] **Step 2: TabHeader.**
  - The paw tile gets `borderRadius: radius.md` (14) and `elevation('card')`, at 44×44 with a 24 pt symbol.
  - "Kibblr" stays `typography.display` in `colors.primary`, so the change is the font only.
  - The screen name moves from `typography.title` to `typography.bodyStrong` in `textMuted`, matching the mockup's small subtitle. It stays the accessibility header.
- [ ] **Step 3: NewBadge.** Use `typography.label` (drop the inline `fontWeight` and `letterSpacing`). Wrap it in `Animated.View` with `entering={ZoomIn.springify().damping(14)}` from Reanimated, so it pops in once when the row mounts.
- [ ] **Step 4: Chips.**
  - Inactive: `backgroundColor: colors.surface`, `borderColor: colors.border`.
  - Active: `colors.text` background with `colors.background` label. This matches the mockup's dark "All" pill and looks the same in every theme. Add those two pairs to the contrast test as `['active chip', c.background, c.text]`.
  - Both chip variants use `PressableScale`.
- [ ] **Step 5: Category symbols.** In `category.ts`, replace `icon: string` with `symbol` and `tile`:

```ts
import type { SymbolViewProps } from 'expo-symbols';
import type { TileKind } from '@/theme';

type Display = { label: string; symbol: SymbolViewProps['name']; tile: TileKind };
export const CATEGORY_DISPLAY: Record<Category, Display> = {
  dry: { label: 'Dry', symbol: { ios: 'takeoutbag.and.cup.and.straw', android: 'set_meal', web: 'set_meal' }, tile: 'dry' },
  wet: { label: 'Wet', symbol: { ios: 'cylinder', android: 'lunch_dining', web: 'lunch_dining' }, tile: 'wet' },
  pate: { label: 'Pate', symbol: { ios: 'fish', android: 'set_meal', web: 'set_meal' }, tile: 'wet' },
  treat: { label: 'Treat', symbol: { ios: 'star.circle', android: 'cookie', web: 'cookie' }, tile: 'treat' },
  supplement: { label: 'Supplement', symbol: { ios: 'pills', android: 'medication', web: 'medication' }, tile: 'other' },
  other: { label: 'Other', symbol: { ios: 'shippingbox', android: 'inventory_2', web: 'inventory_2' }, tile: 'other' },
};
```

- **Check each SF Symbol name exists**, using Apple's SF Symbols list or the `expo-symbols` docs. If `takeoutbag.and.cup.and.straw` reads poorly, use `bag`.
- **Remove the emoji from chip labels** in `app/(tabs)/index.tsx:29` and `product-form.tsx:136`. Labels become plain `CATEGORY_DISPLAY[value].label`.
- **Product detail subtitle:** in `app/product/[id]/index.tsx:286`, drop the emoji from the joined text.

- [ ] **Step 6: ProductImage.**
  - Replace the `icon` prop with `category: Category`.
  - With no image, the tile background is `tiles[CATEGORY_DISPLAY[category].tile].background`, and it shows a `SymbolView` tinted with `.ink`, sized `Math.round(size * 0.46)`.
  - Radius: `size >= 64 ? radius.lg : radius.md`.
  - Packshots and own photos behave as today.
  - Update the 7 callers: `inventory-row.tsx:124`, `product-form.tsx:100`, `shopping.tsx:82`, `archived.tsx:105`, `feed/[petId].tsx:160`, `pet/[id]/index.tsx:256`, `product/[id]/index.tsx:261`.
- [ ] **Step 7: `npm run check`**, then commit: "Restyle buttons, header, chips and product tiles"

---

### Task 6: Inventory screen (rows, summary tiles, sections)

**Files:** `features/inventory/inventory-row.tsx`, `features/inventory/stock-summary.tsx`, `app/(tabs)/index.tsx`

- [ ] **Step 1: Section headers.** Replace the inline uppercase caption at `index.tsx:176-190` with `<SectionLabel style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: spacing.sm }}>`.
- [ ] **Step 2: Summary tiles.** `StockSummary` becomes two tiles in a row.
  - **Left tile:** a `Card` with the label "In stock" (`typography.label`, muted) over the counts line in `typography.title`, plus the weight line as today.
  - **Right tile:** a fixed 104 pt tile on `colors.accentSoft` with "Running low" over the number. It shows only when the count is above 0, and opens nothing.
  - **New prop `lowCount: number`:** in `index.tsx`, count the listed items whose status is `low` or `out` from the data the sections already use, and pass it in.
  - **Filtered note:** keep the existing `filtered` wording.
- [ ] **Step 3: Rows.**
  - The outer `View` becomes the card: `borderRadius: radius.lg`, `elevation('card')`, horizontal margin `spacing.lg`, bottom margin `spacing.md`. `Swipeable` needs `overflow: 'hidden'` for the actions, but that would clip the shadow, so wrap it in two views: the outer one carries the shadow, the inner one has the radius and `overflow: 'hidden'`.
  - Image size: 56.
  - Count: `typography.title` in tabular numbers.
  - New rows get a 2 pt `colors.accentSoft` border on the inner view: `borderWidth: isNew ? 2 : 0`.
  - **Runway bar**, only for `low` or `out` with a known runway: a 6 pt bar under the subtitle with track `colors.surfaceRaised`, fill `statusLow` or `statusOut`, `width: ${Math.max(6, Math.min(100, (runway / 14) * 100))}%`, and `accessibilityElementsHidden` because the label already reads the days. Name 14 as a constant, `RUNWAY_BAR_DAYS = 14`, with a comment.
  - **Swipe haptic:** call `Haptics.selectionAsync()` from `expo-haptics` when a swipe action is tapped, inside `action()` before `onAdd` or `onUse`.
- [ ] **Step 4: `npm run check`**, then commit: "Inventory rows and summary in the soft & warm style"

---

### Task 7: Today card

**Files:** `features/feeding/today-card.tsx`, `app/feed/[petId].tsx`

- [ ] **Step 1: The container** becomes `<Card raised style={{ padding: spacing.lg, gap: spacing.md }}>`. The header is "Today" in `typography.title` with the "7-day plan ›" link on the right.
- [ ] **Step 2: Pet tiles.**
  - With 1 or 2 pets, use a two-column row (`flexDirection: 'row', gap: spacing.md`, each tile `flex: 1`). With 3 or more, keep the horizontal `ScrollView` and fixed-width tiles of 148 pt.
  - Each tile has `backgroundColor: colors.accentSoft`, `borderRadius: radius.lg`, padding `spacing.md` and centred content.
  - Photo: `PHOTO = 84`. The selected ring stays on the photo's pressable.
  - Name in `bodyStrong`, the next line in `caption` muted (2 lines).
  - **Meal pips:** under the photo, a row of `pet.mealsPerDay` pills, 18×6, gap 4, `radius.pill`. Filled with `colors.primary` up to `done`, the rest `colors.border`, and `accessibilityElementsHidden` because the Fed button already reads "1 of 2 meals".
  - **Fed button:** full tile width, using `PressableScale`.
    - Not done: primary background, label `Fed · ${done} of ${mealsPerDay}`.
    - All done: transparent with a 2 pt `colors.statusOk` border and a `statusOk` label, `Fed ✓ ${done} of ${mealsPerDay}`.
    - Remove the separate "N of M" caption, since the button now carries it.
  - **Contrast:** add `['ok label on accentSoft', c.statusOk, c.accentSoft]` to the contrast test. If it fails, use `colors.text` for the label and keep the green border.
- [ ] **Step 3: Haptic on logging a feeding.** In `app/feed/[petId].tsx`, call `Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)` right after the confirm tap, next to the existing `router.back()`. It goes before the write, so it fires even offline.
- [ ] **Step 4: `npm run check`**, then commit: "Today card: pet tiles, meal pips, haptic on Fed"

---

### Task 8: The other tabs and detail screens

**Files:**
- `app/(tabs)/shopping.tsx`, `pets.tsx`, `settings.tsx`
- `app/archived.tsx`, `app/pet/[id]/index.tsx`, `app/product/[id]/index.tsx`
- `features/inventory/usage-section.tsx`, `features/ratings/feedback-section.tsx`, `features/scan/result-card.tsx`

- [ ] **Step 1: Section labels.** Replace the inline uppercase captions with `SectionLabel`:
  - `shopping.tsx:157`
  - `pets.tsx:131`
  - the `sectionTitle` style in `settings.tsx:84` and its six uses
  - `pet/[id]/index.tsx:150`
- [ ] **Step 2: Cards.** Where a screen draws a grouped surface (`backgroundColor: colors.surface` plus a radius), use `Card`, or spread `elevation('card')` where the element is a `Pressable` row. Inline badges that use `colors.surface` as a chip background (`verdict-badge`, `reaction-badge`, `pet-photo`, `offline-banner`, `text-field`) stay as they are. Find the surfaces with:

```bash
grep -rn "backgroundColor: colors.surface" apps/mobile/src apps/mobile/app --include=*.tsx
```

- [ ] **Step 3: Inline weights.** Change `product/[id]/index.tsx:301` (`fontWeight: '400'` on a title) only if it now looks wrong. Nunito 400 at 22 pt is fine. The other inline `fontWeight: '600'` captions keep working, because one family name covers all four weights.
- [ ] **Step 4: `npm run check`**, then commit: "Cards and section labels on the other screens"

---

### Task 9: Spec note, final checks

**Files:** `KIBBLR_DESIGN.md`

- [ ] **Step 1: Spec note.** Add a short "Look and feel" subsection near the start of section 6. Wording:

> Look and feel: rounded Nunito type, warm tinted backgrounds, white cards with soft shadows (a hairline border in dark mode), category-tinted icon tiles, and small motions: buttons and cards shrink under the finger, NEW pops in, a feeding gives a light haptic. Reduce Motion turns the springs off. Text meets 4.5:1 in every theme (checked by `src/theme/tokens.test.ts`).

- [ ] **Step 2:** `npm run check`. Expected: exit 0, with the Jest count up by the new theme tests.
- [ ] **Step 3:** `npx expo export --platform ios` from PowerShell, then delete the output.
- [ ] **Step 4: Commit**: "Spec: look and feel"

---

## Verification on your phone (Expo Go: `npm start -w @kibblr/mobile`)

1. **Font:** every screen is in rounded Nunito, with no flash of the system font at launch because the splash waits.
2. **Inventory:**
   - two summary tiles;
   - soft white cards with 56 pt tiles: products without a photo show a coloured category icon, not an emoji;
   - low and out rows have a runway bar;
   - a new product has an outline, and its NEW badge pops in;
   - swiping and tapping +1 or −1 gives a light tick.
3. **Today:**
   - two pet tiles side by side, with big photos and meal pips;
   - "Fed · 1 of 2" on the button;
   - tapping Fed in the sheet gives a success buzz;
   - when all meals are done, the button turns outlined green.
4. **Press feel:** buttons and chips shrink slightly when pressed. With Settings → Accessibility → Motion → Reduce Motion on, they don't.
5. **Themes:**
   - switch through Kibble, Ocean, Sage and Berry, in light and dark: text stays readable;
   - in dark mode, cards have a thin border instead of a shadow.
6. **Other tabs:** Shopping, Pets and Settings have matching cards and section labels, and the Kibblr header on every tab.

When you're happy, merge after `feeding-rotation`. Then one EAS Update from `apps/mobile` reaches TestFlight, with no rebuild and no rules deploy.
