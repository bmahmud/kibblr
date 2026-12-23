/**
 * Design tokens. Screens read colors through `useTheme()` so dark mode and
 * the color themes work everywhere; never hard-code a hex value in a component.
 */

/** Stock status and verdict colors mean the same thing in every theme. */
const status = {
  light: { ok: '#237347', low: '#8A6200', out: '#B23434', muted: '#5F5C54' },
  dark: { ok: '#4CB27A', low: '#E3A92B', out: '#EE7373', muted: '#9C998F' },
} as const;

const BARCODE_INK = '#111111';

export type TileKind = 'wet' | 'dry' | 'treat' | 'other';
export type CategoryTile = { background: string; ink: string };

/**
 * Behind a product with no picture: a tint per kind of food, with its icon in
 * a darker ink of the same hue. The same in every color theme, like `status`.
 */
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

export type ColorTokens = {
  background: string;
  surface: string;
  surfaceRaised: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string;
  onPrimary: string;
  /** A soft tint of the primary color: pet tiles in Today, the Running low tile, the NEW outline. */
  accentSoft: string;
  /** Card shadow color (rgba), tinted to the theme. Transparent in dark mode, where cards get a border instead. */
  shadow: string;
  /** Behind product packshots, which are usually shot on white, and the barcode. */
  imageTile: string;
  /** Barcode bars: near-black on `imageTile` in every theme, so scanners can read it. */
  barcodeInk: string;
  /** stock status */
  statusOk: string;
  statusLow: string;
  statusOut: string;
  /** verdict badges */
  verdictReorder: string;
  verdictSkip: string;
  verdictUndecided: string;
};

type Base = Omit<
  ColorTokens,
  'barcodeInk' | 'statusOk' | 'statusLow' | 'statusOut' | 'verdictReorder' | 'verdictSkip' | 'verdictUndecided'
>;

function light(base: Base): ColorTokens {
  return {
    ...base,
    barcodeInk: BARCODE_INK,
    statusOk: status.light.ok,
    statusLow: status.light.low,
    statusOut: status.light.out,
    verdictReorder: status.light.ok,
    verdictSkip: status.light.out,
    verdictUndecided: base.textMuted,
  };
}

function dark(base: Base): ColorTokens {
  return {
    ...base,
    barcodeInk: BARCODE_INK,
    statusOk: status.dark.ok,
    statusLow: status.dark.low,
    statusOut: status.dark.out,
    verdictReorder: status.dark.ok,
    verdictSkip: status.dark.out,
    verdictUndecided: base.textMuted,
  };
}

export type ThemeId = 'kibble' | 'ocean' | 'peach' | 'berry';

export type ColorTheme = { id: ThemeId; label: string; light: ColorTokens; dark: ColorTokens };

/** The color themes offered in Settings. Each tints the backgrounds as well as the accent. */
export const THEMES: readonly ColorTheme[] = [
  {
    id: 'kibble',
    label: 'Kibble',
    light: light({
      background: '#F7F3EE',
      surface: '#FFFFFF',
      surfaceRaised: '#EFECE6',
      border: '#EDE4DA',
      text: '#161513',
      textMuted: '#5F5C54',
      primary: '#A85A1C',
      onPrimary: '#FFFFFF',
      imageTile: '#FFFFFF',
      accentSoft: '#FBEFE6',
      shadow: 'rgba(90,60,30,0.08)',
    }),
    dark: dark({
      background: '#161513',
      surface: '#1F1E1B',
      surfaceRaised: '#2A2925',
      border: '#2A2925',
      text: '#F7F7F5',
      textMuted: '#A3A096',
      primary: '#E08E45',
      onPrimary: '#161513',
      imageTile: '#F2F0EB',
      accentSoft: '#2E2219',
      shadow: 'transparent',
    }),
  },
  {
    id: 'ocean',
    label: 'Ocean',
    light: light({
      background: '#F2F6FA',
      surface: '#FFFFFF',
      surfaceRaised: '#E6EDF5',
      border: '#D5E0EB',
      text: '#0F1720',
      textMuted: '#4F5E6E',
      primary: '#1F62AE',
      onPrimary: '#FFFFFF',
      imageTile: '#FFFFFF',
      accentSoft: '#E7F0FA',
      shadow: 'rgba(20,50,90,0.08)',
    }),
    dark: dark({
      background: '#0D1318',
      surface: '#151D24',
      surfaceRaised: '#1F2A34',
      border: '#1F2A34',
      text: '#F1F5F9',
      textMuted: '#98A6B5',
      primary: '#62A6F0',
      onPrimary: '#0D1318',
      imageTile: '#EEF2F6',
      accentSoft: '#16263A',
      shadow: 'transparent',
    }),
  },
  {
    id: 'peach',
    label: 'Peach',
    light: light({
      background: '#FBF3EC',
      surface: '#FFFFFF',
      surfaceRaised: '#F7E9E0',
      border: '#F3DED3',
      text: '#2B1D17',
      textMuted: '#6B564D',
      primary: '#BF4A33',
      onPrimary: '#FFFFFF',
      imageTile: '#FFFFFF',
      accentSoft: '#FDE7DD',
      shadow: 'rgba(190,90,60,0.10)',
    }),
    dark: dark({
      background: '#1A1210',
      surface: '#251B17',
      surfaceRaised: '#31241F',
      border: '#31241F',
      text: '#FBF1EB',
      textMuted: '#B9A69D',
      primary: '#FF9478',
      onPrimary: '#1A1210',
      imageTile: '#F7EFEA',
      accentSoft: '#3A221A',
      shadow: 'transparent',
    }),
  },
  {
    id: 'berry',
    label: 'Berry',
    light: light({
      background: '#F8F4F8',
      surface: '#FFFFFF',
      surfaceRaised: '#F0E7F0',
      border: '#E3D7E3',
      text: '#1A1219',
      textMuted: '#625761',
      primary: '#8A3786',
      onPrimary: '#FFFFFF',
      imageTile: '#FFFFFF',
      accentSoft: '#F6E8F5',
      shadow: 'rgba(80,30,75,0.08)',
    }),
    dark: dark({
      background: '#161115',
      surface: '#201A1F',
      surfaceRaised: '#2C242B',
      border: '#2C242B',
      text: '#F7F2F6',
      textMuted: '#ADA1AB',
      primary: '#D990D4',
      onPrimary: '#161115',
      imageTile: '#F3EEF2',
      accentSoft: '#2E1C2C',
      shadow: 'transparent',
    }),
  },
];

export const DEFAULT_THEME: ThemeId = 'kibble';

export function themeById(id: ThemeId): ColorTheme {
  return THEMES.find((theme) => theme.id === id) ?? (THEMES[0] as ColorTheme);
}

/** The default theme's colors. */
export const lightColors: ColorTokens = themeById(DEFAULT_THEME).light;
export const darkColors: ColorTokens = themeById(DEFAULT_THEME).dark;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 14,
  lg: 20,
  xl: 26,
  pill: 999,
} as const;

/** Loaded in the root layout; one family name covers every weight, so `fontWeight` picks the face. */
const FONT = 'Nunito';

export const typography = {
  caption: { fontFamily: FONT, fontSize: 13, lineHeight: 18, fontWeight: '400' },
  body: { fontFamily: FONT, fontSize: 16, lineHeight: 22, fontWeight: '400' },
  bodyStrong: { fontFamily: FONT, fontSize: 16, lineHeight: 22, fontWeight: '700' },
  title: { fontFamily: FONT, fontSize: 22, lineHeight: 28, fontWeight: '800' },
  display: { fontFamily: FONT, fontSize: 32, lineHeight: 38, fontWeight: '800' },
  /** Section headers: small, bold, uppercase. */
  label: {
    fontFamily: FONT,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
} as const;

/** Minimum tappable size for one-handed use (Apple HIG minimum is 44). */
export const touchTarget = 48;
