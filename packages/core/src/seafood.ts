/**
 * Seafood detection for the meal plan (spec section 8). A product counts as
 * seafood when I said so, or, with no choice saved, when its name has a
 * seafood word in it.
 */

const SEAFOOD_WORDS = [
  'tuna',
  'salmon',
  'fish',
  'whitefish',
  'catfish',
  'ocean',
  'sardine',
  'mackerel',
  'shrimp',
  'prawn',
  'crab',
  'cod',
  'trout',
  'tilapia',
  'pollock',
  'anchovy',
  'anchovies',
  'herring',
  'seafood',
  'shellfish',
  'mussel',
  'clam',
  'krill',
];

/** Whole words only, with an optional plural "s" or "es": "seasoned" and "codex" don't count. */
const SEAFOOD_PATTERN = new RegExp(`\\b(?:${SEAFOOD_WORDS.join('|')})(?:e?s)?\\b`, 'i');

export function nameLooksSeafood(name: string): boolean {
  return SEAFOOD_PATTERN.test(name);
}

export function isSeafood(product: { name: string; seafood?: boolean | null }): boolean {
  return product.seafood ?? nameLooksSeafood(product.name);
}
