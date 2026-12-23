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
