/**
 * Card enchantment eligibility rules (Models/Enchantments/*.cs).
 * Kept in its own module so the run layer and relic definitions can share them
 * without importing each other.
 */

import { cardHasTag, type CardInst } from './combat';
import { getCardDef } from './registry';

export type EnchantKind =
  | 'imbued'
  | 'goopy'
  | 'swift'
  | 'instinct'
  | 'tezcat_ember'
  | 'clone'
  | 'glam'
  | 'sown'
  | 'slither'
  | 'spiral'
  | 'steady'
  | 'perfect_fit'
  | 'sharp'
  | 'nimble'
  | 'corrupted'
  | 'vigorous'
  | 'souls_power';

export const ENCHANT_NAMES: Record<EnchantKind, string> = {
  imbued: 'Imbued',
  goopy: 'Goopy',
  swift: 'Swift',
  instinct: 'Instinct',
  tezcat_ember: "Tezcatara's Ember",
  clone: 'Clone',
  glam: 'Glam',
  sown: 'Sown',
  slither: 'Slither',
  spiral: 'Spiral',
  steady: 'Steady',
  perfect_fit: 'Perfect Fit',
  sharp: 'Sharp',
  nimble: 'Nimble',
  corrupted: 'Corrupted',
  vigorous: 'Vigorous',
  souls_power: "Soul's Power",
};

/** EnchantmentModel.CanEnchant + per-enchantment restrictions. */
export function canEnchantCard(card: CardInst, kind: EnchantKind): boolean {
  const def = getCardDef(card.defId);
  if (def.type === 'Status' || def.type === 'Curse' || def.type === 'Quest') return false;
  if (card.enchant) return false;
  switch (kind) {
    case 'imbued':
      return def.type === 'Skill';
    case 'goopy':
      return cardHasTag(card, 'Defend');
    case 'instinct':
      return def.type === 'Attack';
    case 'spiral':
      return def.rarity === 'Basic' && (cardHasTag(card, 'Strike') || cardHasTag(card, 'Defend'));
    case 'sharp':
    case 'vigorous':
    case 'corrupted':
      return def.type === 'Attack';
    case 'nimble':
      return !!def.gainsBlock;
    case 'souls_power':
      return (def.keywords ?? []).includes('Exhaust') || !!def.upgradeAddKeywords?.includes('Exhaust');
    default:
      return true;
  }
}

/** Apply an enchantment to a persistent deck card. */
export function applyEnchant(card: CardInst, kind: EnchantKind, magnitude = 1): boolean {
  if (!canEnchantCard(card, kind)) return false;
  card.enchant = kind;
  card.enchantMag = magnitude;
  return true;
}

/** Trancendence starter-card mapping (ArchaicTooth). */
export const TRANSCENDENCE_STARTERS: Record<string, string> = {
  bash: 'break',
  neutralize: 'suppress',
  unleash: 'protector',
  falling_star: 'meteor_shower',
  dualcast: 'quadcast',
  foolish_shot: 'divine_shot',
};

export const TRANSCENDENCE_CARDS: string[] = Object.values(TRANSCENDENCE_STARTERS);
