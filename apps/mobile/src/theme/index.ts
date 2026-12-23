import { useColorScheme } from 'react-native';
import type { ViewStyle } from 'react-native';

import { useThemePreferences } from './preferences';
import {
  CATEGORY_TILES,
  DEFAULT_THEME,
  THEMES,
  darkColors,
  lightColors,
  radius,
  spacing,
  themeById,
  touchTarget,
  typography,
} from './tokens';
import type { CategoryTile, ColorTheme, ColorTokens, ThemeId, TileKind } from './tokens';

export type ColorScheme = 'light' | 'dark';

export type Elevation = 'card' | 'raised';

export type Theme = {
  scheme: ColorScheme;
  colors: ColorTokens;
  spacing: typeof spacing;
  radius: typeof radius;
  typography: typeof typography;
  touchTarget: typeof touchTarget;
  /** Tile colors behind products with no picture. */
  tiles: Record<TileKind, CategoryTile>;
  /** A card's depth: a soft shadow in light mode, a hairline border in dark mode. */
  elevation: (level: Elevation) => ViewStyle;
};

function elevation(scheme: ColorScheme, colors: ColorTokens, level: Elevation): ViewStyle {
  // Shadows don't show on dark surfaces, so dark cards get a border instead.
  if (scheme === 'dark') {
    return { borderWidth: 1, borderColor: colors.border };
  }
  return { boxShadow: level === 'card' ? `0 4px 14px ${colors.shadow}` : `0 10px 30px ${colors.shadow}` };
}

export function getTheme(scheme: ColorScheme, themeId: ThemeId = DEFAULT_THEME): Theme {
  const theme = themeById(themeId);
  const colors = scheme === 'dark' ? theme.dark : theme.light;
  return {
    scheme,
    colors,
    spacing,
    radius,
    typography,
    touchTarget,
    tiles: CATEGORY_TILES[scheme],
    elevation: (level) => elevation(scheme, colors, level),
  };
}

/**
 * The current theme. Light or dark comes from `useColorScheme()`, which
 * follows the Appearance override set in the root layout.
 */
export function useTheme(): Theme {
  const themeId = useThemePreferences((state) => state.themeId);
  return getTheme(useColorScheme() === 'dark' ? 'dark' : 'light', themeId);
}

export { useThemePreferences } from './preferences';
export type { Appearance } from './preferences';
export { CATEGORY_TILES, DEFAULT_THEME, THEMES, darkColors, lightColors, radius, spacing, themeById, touchTarget, typography };
export type { CategoryTile, ColorTheme, ColorTokens, ThemeId, TileKind };
