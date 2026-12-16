/**
 * Localized text builders for cards, powers, relics and potions.
 *
 * Descriptions prefer the official game text (official/*.json, resolved through
 * smart.ts so placeholders like `{Damage:diff()}`, `{Cards:plural:card|cards}` or
 * `{IfUpgraded:show:ALL cards|a card}` receive the live values). When an official
 * template cannot be resolved we fall back to the structured `fx` wording from our
 * own dictionaries.
 */

import { getCardDef, getPotionDef } from '../game/registry';
import { VP, type CardInst, type Combat, type Creature } from '../game/combat';
import type { CardDef, Fx } from '../game/types';
import { getLocale, t } from './index';
import {
  OFFICIAL_CARDS,
  OFFICIAL_POTIONS,
  OFFICIAL_POWERS,
  OFFICIAL_RELICS,
  officialGet,
} from './official';
import { formatOfficial } from './smart';

export function describeFx(fx: Fx, vals: Record<string, number> = {}): string {
  switch (fx.k) {
    case 'dmg': {
      const v = fx.v;
      const hits = fx.hits ?? 1;
      if (hits === -1) return t('fx.dmgAllX', { v });
      if (hits > 1 && fx.all) return t('fx.dmgAllHits', { v, hits });
      if (hits > 1 && fx.random) return t('fx.dmgRandom', { v, hits });
      if (fx.all) return t('fx.dmgAll', { v });
      if (hits > 1) return t('fx.dmgHits', { v, hits });
      return t('fx.dmg', { v });
    }
    case 'blk':
      return t('fx.blk', { v: fx.v });
    case 'draw':
      return fx.v === 1 ? t('fx.drawOne', { v: fx.v }) : t('fx.draw', { v: fx.v, plural: 's' });
    case 'energy':
      return t('fx.energy', { v: fx.v });
    case 'apply': {
      const power = t(`power.${fx.power}`);
      if (fx.to === 'all') return t('fx.applyAll', { v: fx.v, power });
      return t('fx.apply', { v: fx.v, power });
    }
    case 'gain':
      return t('fx.gain', { v: fx.v, power: t(`power.${fx.power}`) });
    case 'heal':
      return t('fx.heal', { v: fx.v });
    case 'loseHp':
      return t('fx.loseHp', { v: fx.v });
    case 'maxHp':
      return t('fx.maxHp', { v: fx.v });
    case 'exhaustHand':
      return t('fx.exhaustHand');
    case 'exhaustRandom':
      return t('fx.exhaustRandom');
    case 'text':
      return t(fx.key, { ...vals, v: fx.v ?? vals.v ?? 0 });
    case 'custom':
      return fx.text(vals);
    default:
      return '';
  }
}

// ---------------------------------------------------------------------------
// Official card text
// ---------------------------------------------------------------------------

export interface CardTextOptions {
  withKeywords?: boolean;
  /** Current combat, when available: lets effects like Body Slam / Perfected Strike
   *  resolve their computed damage and `{InCombat:…}` sections. */
  combat?: Combat | null;
}

/**
 * Damage this card would deal right now, taking the player's additive/multiplicative
 * modifiers (Strength, Weak, …) and each living enemy's modifiers (Vulnerable, Shrink, …)
 * into account. Returns a plain number when all targets would take the same amount, or a
 * `min-max` range when enemies differ.
 */
function previewAttackDamage(
  combat: Combat,
  card: Pick<CardInst, 'defId' | 'upgraded' | 'vals'>,
  base: number,
): number | string {
  const targets: Creature[] = combat.hittableEnemies();
  if (targets.length === 0) return base;
  const dealer = combat.playerCreature;
  const vals = targets.map((tgt) => combat.previewDamage(tgt, dealer, base, VP.Move, card as CardInst));
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  return min === max ? min : `${min}-${max}`;
}

/** Wrap a modified value in `*…*` so the UI can highlight that it was computed live. */
function markIfChanged(value: number | string, base: number): number | string {
  const changed = typeof value === 'number' ? value !== base : true;
  return changed ? `*${value}*` : value;
}

/** Build the placeholder context for official card descriptions from card values. */
export function cardFormatCtx(
  card: Pick<CardInst, 'defId' | 'upgraded' | 'vals'>,
  combat: Combat | null = null,
): Record<string, unknown> {
  const v = card.vals;
  const ctx: Record<string, unknown> = {
    IfUpgraded: card.upgraded,
    InCombat: !!combat,
    energyPrefix: 1,
  };
  const set = (name: string, val: number | undefined) => {
    if (val !== undefined) ctx[name] = val;
  };
  if (combat && v.damage !== undefined) {
    // Live preview: Strike 6 becomes *9* against a Vulnerable enemy, *4* while Weak, etc.
    ctx.Damage = markIfChanged(previewAttackDamage(combat, card, v.damage), v.damage);
  } else {
    set('Damage', v.damage);
  }
  set('Block', v.block);
  set('VulnerablePower', v.vulnerable);
  set('Repeat', v.repeat);
  set('Cards', v.cards);
  set('HpLoss', v.hpLoss);
  set('Energy', v.energy);
  set('MaxHp', v.maxHp);
  set('DamageBack', v.damageBack);
  set('StrengthPower', v.strength ?? v.strengthPerTurn);
  set('JuggernautPower', v.damage);
  set('ExtraDamage', v.extraDamagePerStrike);
  set('Power', v.power ?? v.blockPerExhaust);

  if (card.defId === 'body_slam') {
    const base = combat ? combat.playerCreature.block : 0;
    ctx.CalculatedDamage = combat ? markIfChanged(previewAttackDamage(combat, card, base), base) : 0;
  } else if (card.defId === 'perfected_strike') {
    const strikes = combat ? combat.countStrikeCards() : 0;
    const base = 6 + (v.extraDamagePerStrike ?? 0) * strikes;
    ctx.CalculatedDamage = combat ? markIfChanged(previewAttackDamage(combat, card, base), base) : base;
  }
  return ctx;
}

/** Official description template for a card (current locale, English fallback). */
export function officialCardTemplate(defId: string): string | undefined {
  const key = OFFICIAL_CARDS[defId];
  if (!key) return undefined;
  return officialGet(getLocale(), `${key}.description`);
}

function fxCardText(card: Pick<CardInst, 'defId' | 'upgraded' | 'vals'>, def: CardDef, withKeywords: boolean): string {
  const fxs = def.fx(card.vals, card.upgraded);
  const parts = fxs.map((f) => describeFx(f, card.vals)).filter((s) => s.length > 0);
  if (withKeywords && def.keywords) {
    for (const kw of def.keywords) {
      if (kw === 'Exhaust' || kw === 'Ethereal' || kw === 'Innate' || kw === 'Retain' || kw === 'Unplayable') {
        const line = t(`kw.${kw}`);
        // Avoid duplicating the "Exhaust a card" wording for cards that mention exhaust in text.
        if (!(kw === 'Exhaust' && /exhaust/i.test(parts.join(' ')) && def.type === 'Skill' && card.defId === 'burning_pact')) {
          parts.push(line);
        }
      }
    }
  }
  return parts.join(' ');
}

/** Card rules text in the current locale. */
export function cardText(
  card: Pick<CardInst, 'defId' | 'upgraded' | 'vals'>,
  opts: CardTextOptions = {},
): string {
  const def = getCardDef(card.defId);
  const locale = getLocale();
  const tpl = officialCardTemplate(card.defId);
  if (tpl) {
    const text = formatOfficial(tpl, cardFormatCtx(card, opts.combat ?? null), { locale, newline: ' ' });
    if (text !== null && text.length > 0) {
      let out = text;
      if (opts.withKeywords && def.keywords) {
        for (const kw of def.keywords) {
          const title = t(`kw.${kw}`);
          // Keywords already highlighted in the description (e.g. "Exhaust your Hand") are not repeated.
          if (title && !out.toLowerCase().includes(title.toLowerCase())) out += ` ${title}`;
        }
      }
      return out;
    }
  }
  return fxCardText(card, def, opts.withKeywords === true);
}

export function cardName(card: Pick<CardInst, 'defId' | 'upgraded'>): string {
  const base = t(`card.${card.defId}`);
  return card.upgraded ? `${base}+` : base;
}

// ---------------------------------------------------------------------------
// Official power / relic / potion text
// ---------------------------------------------------------------------------

export function powerDesc(powerId: string, amount: number): string {
  const locale = getLocale();
  const key = OFFICIAL_POWERS[powerId];
  if (key) {
    const ctx: Record<string, unknown> = {
      Amount: amount,
      OnPlayer: true,
      DamageIncrease: 0.5,
      DamageDecrease: 30,
      energyPrefix: 1,
    };
    for (const field of ['smartDescription', 'description']) {
      const tpl = officialGet(locale, `${key}.${field}`);
      if (!tpl) continue;
      const text = formatOfficial(tpl, ctx, { locale });
      // Skip templates with placeholders we cannot fill (e.g. non-smart `description` left-overs).
      if (text !== null && text.length > 0 && !/[{}]/.test(text)) return text;
    }
  }
  return t(`power.desc.${powerId}`, { amount });
}

/**
 * Placeholder values for official relic descriptions, mirroring the relic implementations
 * in src/game/content/relics.ts (keep in sync when values change).
 */
const RELIC_TEXT_VARS: Record<string, Record<string, number>> = {
  burning_blood: { Heal: 6 },
  vajra: { StrengthPower: 1 },
  oddly_smooth_stone: { DexterityPower: 1 },
  anchor: { Block: 10 },
  blood_vial: { Heal: 2 },
};

export function relicDesc(relicId: string): string {
  const locale = getLocale();
  const key = OFFICIAL_RELICS[relicId];
  if (key) {
    const tpl = officialGet(locale, `${key}.description`);
    if (tpl) {
      const text = formatOfficial(tpl, { ...(RELIC_TEXT_VARS[relicId] ?? {}) }, { locale });
      if (text !== null && text.length > 0) return text;
    }
  }
  return t(`relic.desc.${relicId}`);
}

/** Placeholder values for official potion descriptions, derived from the potion's `fx`. */
function potionTextVars(potionId: string): Record<string, number> {
  const def = getPotionDef(potionId);
  const vars: Record<string, number> = {};
  if (!def) return vars;
  for (const fx of def.fx ?? []) {
    switch (fx.k) {
      case 'dmg':
        vars.Damage = fx.v;
        break;
      case 'blk':
        vars.Block = fx.v;
        break;
      case 'draw':
        vars.Cards = fx.v;
        break;
      case 'energy':
        vars.Energy = fx.v;
        break;
      case 'heal':
        vars.Heal = fx.v;
        break;
      case 'maxHp':
        vars.MaxHp = fx.v;
        break;
      case 'loseHp':
        vars.HpLoss = fx.v;
        break;
      case 'gain':
      case 'apply':
        if (fx.power === 'strength') vars.StrengthPower = fx.v;
        else if (fx.power === 'dexterity') vars.DexterityPower = fx.v;
        else if (fx.power === 'vulnerable') vars.VulnerablePower = fx.v;
        else if (fx.power === 'weak') vars.WeakPower = fx.v;
        else if (fx.power === 'frail') vars.FrailPower = fx.v;
        else if (fx.power === 'poison') vars.PoisonPower = fx.v;
        break;
      default:
        break;
    }
  }
  return vars;
}

export function potionDesc(potionId: string): string {
  const locale = getLocale();
  const key = OFFICIAL_POTIONS[potionId];
  if (key) {
    const tpl = officialGet(locale, `${key}.description`);
    if (tpl) {
      const text = formatOfficial(tpl, potionTextVars(potionId), { locale });
      if (text !== null && text.length > 0) return text;
    }
  }
  return t(`potion.desc.${potionId}`);
}

export function cardTypeIcon(type: string): string {
  switch (type) {
    case 'Attack':
      return '⚔';
    case 'Skill':
      return '✧';
    case 'Power':
      return '★';
    case 'Status':
      return '▪';
    case 'Curse':
      return '☠';
    default:
      return '·';
  }
}

/** Cost label: "1", "X", "0"... */
export function costLabel(cost: number): string {
  return cost === -1 ? 'X' : String(cost);
}
