import { contrastRatio } from './contrast';
import { CATEGORY_TILES, THEMES, typography } from './tokens';

const schemes = THEMES.flatMap((theme) => [
  [`${theme.id} light`, theme.light] as const,
  [`${theme.id} dark`, theme.dark] as const,
]);

describe.each(schemes)('%s', (_name, c) => {
  it.each([
    ['text on background', c.text, c.background],
    ['text on surface', c.text, c.surface],
    ['muted text on background', c.textMuted, c.background],
    ['muted text on surface', c.textMuted, c.surface],
    ['text on accentSoft', c.text, c.accentSoft],
    ['muted text on accentSoft', c.textMuted, c.accentSoft],
    ['button label on primary', c.onPrimary, c.primary],
    ['links on surface', c.primary, c.surface],
    ['active chip', c.background, c.text],
    ['done label on accentSoft', c.statusOk, c.accentSoft],
    ['ok text on surface', c.statusOk, c.surface],
    ['low text on surface', c.statusLow, c.surface],
    ['out text on surface', c.statusOut, c.surface],
    ['out text on background', c.statusOut, c.background],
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
