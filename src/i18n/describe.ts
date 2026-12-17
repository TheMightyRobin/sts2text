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
import { VP, cardKeywords, type CardInst, type Combat, type Creature } from '../game/combat';
import type { CardDef, Fx } from '../game/types';
import { getLocale, t, uiDictGet } from './index';
import {
  OFFICIAL_CARDS,
  OFFICIAL_POTIONS,
  OFFICIAL_POWERS,
  OFFICIAL_RELICS,
  officialGet,
} from './official';
import { formatOfficial } from './smart';

/** Local dictionary lookup with English fallback; undefined when neither has the key. */
function localGet(locale: string, key: string): string | undefined {
  return uiDictGet(locale, key) ?? uiDictGet('en', key);
}

function localKeyHas(key: string): boolean {
  return localGet(getLocale(), key) !== undefined;
}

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
function upgradedOf(card: Pick<CardInst, 'upgraded'>): boolean {
  return !!card.upgraded;
}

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
  if (combat && v.damage !== undefined && card.defId !== 'ashen_strike' && card.defId !== 'bully' && card.defId !== 'inferno') {
    // Live preview: Strike 6 becomes *9* against a Vulnerable enemy, *4* while Weak, etc.
    ctx.Damage = markIfChanged(previewAttackDamage(combat, card, v.damage), v.damage);
  } else {
    set('Damage', v.damage);
  }
  set('Block', v.block);
  set('VulnerablePower', v.vulnerable);
  set('WeakPower', v.weak);
  set('IntangiblePower', v.intangible);
  set('Repeat', v.repeats ?? v.repeat);
  set('Cards', v.cards);
  set('HpLoss', v.hpLoss);
  set('Energy', v.energy);
  set('MaxHp', v.maxHp);
  set('DamageBack', v.damageBack);
  set('StrengthPower', v.strength ?? v.strengthPerTurn);
  set('JuggernautPower', v.damage);
  set('ExtraDamage', v.extraDamagePerStrike ?? v.extraDamage);
  set('Power', v.power ?? v.blockPerExhaust);
  set('Heal', v.heal);
  set('Increase', v.increase);
  set('Attacks', v.attacks);
  set('StrengthLoss', v.strengthLoss);
  set('PlatingPower', v.plating);
  set('Turns', v.turns);
  // Event cards / curses
  set('Frail', v.frail ?? 1);
  set('ThornsPower', v.thorns);
  set('PoisonPower', v.poison);
  set('Shivs', v.shivs);
  set('DexterityPower', v.dexterity);
  if (card.defId === 'dual_wield') ctx.Cards = upgradedOf(card) ? (v.copies ?? 2) : 1;
  if (card.defId === 'stack') ctx.CalculationBase = v.bonus ?? 0;
  if (card.defId === 'debt') ctx.Gold = v.gold ?? 10;
  if (card.defId === 'bad_luck') ctx.HpLoss = v.damage ?? 13;
  if (card.defId === 'spoils_map') ctx.Gold = 600;
  if (card.defId === 'decay') ctx.Damage = v.damage ?? 2;
  if (card.defId === 'shame') ctx.Frail = v.frail ?? 1;
  if (card.defId === 'doubt') ctx.WeakPower = v.weak ?? 1;
  if (card.defId === 'mad_science') {
    // Official Mad Science template is a single line with a trailing "???" placeholder we
    // cannot fill; the local cardfx.madScience wording is used instead (see officialCardTemplate).
    ctx.CalculatedCards = 3;
  }

  switch (card.defId) {
    case 'body_slam': {
      const base = combat ? combat.playerCreature.block : 0;
      ctx.CalculatedDamage = combat ? markIfChanged(previewAttackDamage(combat, card, base), base) : 0;
      break;
    }
    case 'perfected_strike': {
      const strikes = combat ? combat.countStrikeCards() : 0;
      const base = 6 + (v.extraDamagePerStrike ?? 0) * strikes;
      ctx.CalculatedDamage = combat ? markIfChanged(previewAttackDamage(combat, card, base), base) : base;
      break;
    }
    case 'ashen_strike': {
      const base = (v.damage ?? 0) + (v.extraDamage ?? 0) * (combat ? combat.exhaustPile.length : 0);
      ctx.CalculatedDamage = combat ? markIfChanged(previewAttackDamage(combat, card, base), base) : base;
      break;
    }
    case 'bully': {
      let vuln = 0;
      if (combat) for (const e of combat.hittableEnemies()) vuln = Math.max(vuln, e.powerAmount('vulnerable'));
      const base = (v.damage ?? 0) + (v.extraDamage ?? 0) * vuln;
      ctx.CalculatedDamage = combat ? markIfChanged(previewAttackDamage(combat, card, base), base) : base;
      break;
    }
    case 'crimson_mantle':
      ctx.CrimsonMantlePower = v.block;
      break;
    case 'cruelty':
      ctx.CrueltyPower = v.bonus;
      break;
    case 'inferno':
      ctx.InfernoPower = v.damage;
      break;
    case 'stone_armor':
      ctx.PlatingPower = v.plating;
      break;
    case 'protector':
      ctx.CalculatedDamage = v.damage;
      break;
    case 'tank':
      ctx.DamageIncrease = 0.5;
      ctx.DamageDecrease = 0.5;
      break;
    case 'expect_a_fight': {
      const str = combat ? combat.playerCreature.powerAmount('strength') : 0;
      ctx.CalculatedBlock = Math.max(0, (v.block ?? 0) + (v.perStrength ?? 0) * str);
      ctx.CalculationExtra = v.perStrength;
      break;
    }
    case 'dominate':
      ctx.StrengthPerVulnerable = 1;
      break;
    case 'fight_me':
      ctx.EnemyStrength = 1;
      break;
    case 'demonic_shield':
      ctx.CalculatedBlock = combat ? combat.playerCreature.block : 0;
      break;
    case 'tear_asunder':
      ctx.CalculatedHits = combat ? 1 + combat.playerHpLossCountThisCombat() : 1;
      break;
    case 'guilty':
      ctx.Combats = Math.max(0, 5 - (((card as any).runtime?.combats as number | undefined) ?? 0));
      break;

    // --- Silent ---
    case 'anticipate':
      ctx.DexterityPower = v.amount;
      break;
    case 'blade_dance':
    case 'cloak_and_dagger':
    case 'up_my_sleeve':
    case 'blade_of_ink':
      ctx.Cards = v.shivs;
      break;
    case 'hidden_daggers':
      ctx.Cards = 2;
      ctx.Shivs = v.shivs;
      break;
    case 'piercing_wail':
      ctx.StrengthLoss = v.amount;
      break;
    case 'accelerant':
      ctx.Accelerant = v.amount;
      break;
    case 'accuracy':
      ctx.AccuracyPower = v.amount;
      break;
    case 'bouncing_flask':
      ctx.PoisonPower = 3;
      ctx.Repeat = v.repeats;
      break;
    case 'expose':
      ctx.Power = v.vulnerable;
      break;
    case 'sidestep':
      ctx.Energy = v.amount;
      break;
    case 'footwork':
      ctx.DexterityPower = v.amount;
      break;
    case 'memento_mori': {
      const base = (v.damage ?? 0) + (v.extraDamage ?? 0) * (combat ? combat.cardsDiscardedThisTurn : 0);
      ctx.CalculatedDamage = combat ? markIfChanged(previewAttackDamage(combat, card, base), base) : base;
      ctx.ExtraDamage = v.extraDamage;
      break;
    }
    case 'noxious_fumes':
      ctx.PoisonPerTurn = v.amount;
      break;
    case 'phantom_blades':
      ctx.PhantomBladesPower = v.amount;
      break;
    case 'precise_cut': {
      const base = (v.damage ?? 0) - (v.extraDamage ?? 0) * (combat ? combat.hand.length : 0);
      ctx.CalculatedDamage = combat ? markIfChanged(previewAttackDamage(combat, card, base), base) : base;
      ctx.ExtraDamage = v.extraDamage;
      break;
    }
    case 'strangle':
      ctx.StranglePower = v.amount;
      break;
    case 'abrasive':
      ctx.DexterityPower = 1;
      break;
    case 'afterimage':
      ctx.AfterimagePower = 1;
      break;
    case 'burst':
      ctx.Skills = v.amount;
      break;
    case 'corrosive_wave':
      ctx.CorrosiveWave = v.amount;
      break;
    case 'envenom':
      ctx.EnvenomPower = v.amount;
      break;
    case 'murder': {
      const base = (v.damage ?? 0) + (v.extraDamage ?? 0) * (combat ? combat.cardsDrawnThisCombat : 0);
      ctx.CalculatedDamage = combat ? markIfChanged(previewAttackDamage(combat, card, base), base) : base;
      ctx.ExtraDamage = v.extraDamage;
      break;
    }
    case 'serpent_form':
      ctx.SerpentFormPower = v.amount;
      break;
    case 'speedster':
      ctx.SpeedsterPower = v.speedster ?? 3;
      break;
    case 'wraith_form':
      ctx.IntangiblePower = v.amount;
      ctx.WraithFormPower = 1;
      break;
    case 'shiv':
      ctx.TargetType = 'AnyEnemy';
      break;
    case 'blade_symphony':
      ctx.Cards = 2;
      break;
    case 'concoct':
      ctx.ConcoctPower = v.amount;
      break;
    case 'fade':
      ctx.DexterityPower = v.amount;
      break;
    case 'sneaky':
      ctx.SneakyPower = v.amount;
      break;
    default:
      break;
  }
  return ctx;
}

/** Official description template for a card (current locale, English fallback). */
export function officialCardTemplate(defId: string): string | undefined {
  const key = OFFICIAL_CARDS[defId];
  if (!key) return undefined;
  return officialGet(getLocale(), `${key}.description`);
}

/** Local description template for cards without an official key (card.desc.<id> if present). */
export function localCardTemplate(defId: string): string | undefined {
  return localGet(getLocale(), `card.desc.${defId}`);
}

/** Cards whose official template never resolves in any locale (Mad Science's "???" line). */
const LOCAL_ONLY_CARDS = new Set(['mad_science']);

/** Format the official template for a card; returns null when unavailable or unresolvable. */
function formatCardTemplate(defId: string, card: Pick<CardInst, 'defId' | 'upgraded' | 'vals'>, combat: Combat | null, locale: string): string | null {
  const tpl = officialCardTemplate(defId);
  if (!tpl) return null;
  const text = formatOfficial(tpl, cardFormatCtx(card, combat), { locale, newline: ' ' });
  if (text === null || text.length === 0 || /[{}]/.test(text)) return null;
  return text;
}

function fxCardText(card: Pick<CardInst, 'defId' | 'upgraded' | 'vals'>, def: CardDef, withKeywords: boolean): string {
  const fxs = def.fx(card.vals, card.upgraded);
  const parts = fxs.map((f) => describeFx(f, card.vals)).filter((s) => s.length > 0);
  if (withKeywords) {
    for (const kw of cardKeywords(card)) {
      if (kw === 'Exhaust' || kw === 'Ethereal' || kw === 'Eternal' || kw === 'Innate' || kw === 'Retain' || kw === 'Unplayable') {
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
  // Local description template (for cards the v0.111.1 official tables lack, e.g. Dingy Dagger).
  const localTpl = localCardTemplate(card.defId);
  if (localTpl) {
    const text = formatOfficial(localTpl, cardFormatCtx(card, opts.combat ?? null), { locale, newline: ' ' });
    if (text) {
      let out = text;
      if (opts.withKeywords) {
        for (const kw of cardKeywords(card)) {
          const title = t(`kw.${kw}`);
          if (title && !out.toLowerCase().includes(title.toLowerCase())) out += ` ${title}`;
        }
      }
      return out;
    }
  }
  // Mad Science's official template carries a "???" placeholder that never resolves in any
  // locale; its wording comes from the structured fx text instead.
  if (!LOCAL_ONLY_CARDS.has(def.id)) {
    const text = formatCardTemplate(card.defId, card, opts.combat ?? null, locale);
    if (text !== null) {
      let out = text;
      if (opts.withKeywords) {
        for (const kw of cardKeywords(card)) {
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

/** Official Ancient (Neow etc.) name/epithet from ancients.json (falls back to locale dict). */
export function ancientName(eventId: string): string {
  return officialGet(getLocale(), `${eventId.toUpperCase()}.title`) ?? t(`event.${eventId}`);
}

export function ancientEpithet(eventId: string): string {
  return officialGet(getLocale(), `${eventId.toUpperCase()}.epithet`) ?? '';
}

// ---------------------------------------------------------------------------
// Map-point events (official <EVENT_ID>.pages.<PAGE>.* texts)
// ---------------------------------------------------------------------------

/** Event title from the official text table (falls back to the local dictionary). */
export function eventTitle(eventId: string): string {
  const id = eventId.toUpperCase();
  return officialGet(getLocale(), `${id}.title`) ?? t(`event.${eventId}`);
}

/** Narrative text for one event page, with the event's display variables substituted. */
export function eventPageText(eventId: string, page: string, vars: Record<string, unknown> = {}): string {
  const locale = getLocale();
  const id = eventId.toUpperCase();
  // Trial pages: the verdict narrative is TRIAL.trialFormat with the page's story spliced in.
  if (id === 'TRIAL' && page !== 'INITIAL' && page !== 'REJECT') {
    const story = vars.TrialStory ?? localGet(locale, `trial.story.${page.toLowerCase()}`);
    const format = officialGet(locale, 'TRIAL.trialFormat');
    if (format && story) {
      const full = format.replace('{TrialStory}', String(story));
      const out = formatOfficial(full, { ...vars, TrialStory: story }, { locale, newline: '\n' });
      if (out) return out;
    }
  }
  // Events with no official v0.111.1 text fall back to the local dictionary (eventPage.<ID>.<PAGE>).
  const tpl =
    officialGet(locale, `${id}.pages.${page}.description`) ??
    localGet(locale, `eventPage.${id}.${page}`) ??
    localGet(locale, `eventPage.${id}.${page}.description`);
  if (!tpl) return '';
  const out = formatOfficial(tpl, vars, { locale, newline: '\n' });
  if (out === null || out.length === 0) {
    // Templates with placeholders we cannot fill (e.g. missing vars) fall back to the local text if any.
    const local = localGet(locale, `eventPage.${id}.${page}`);
    if (local && local !== tpl) return local;
  }
  return out ?? '';
}

/** Whether the locale has a local fallback page for this event/page. */
function localPageKey(id: string, page: string): string | undefined {
  const k = `eventPage.${id}.${page}`;
  return localKeyHas(k) ? k : localKeyHas(`${k}.description`) ? `${k}.description` : undefined;
}

/** Title or description of an event option on a page. */
export function eventOptionText(
  eventId: string,
  page: string,
  optionKey: string,
  field: 'title' | 'description',
  vars: Record<string, unknown> = {},
): string {
  const locale = getLocale();
  const id = eventId.toUpperCase();
  // Official template first; local fallbacks are consulted only when the official one is absent
  // (getLocale()'s English fallback would otherwise shadow the current locale's local text).
  const official = officialGet(locale, `${id}.pages.${page}.options.${optionKey}.${field}`);
  let tpl: string | undefined = official;
  if (!tpl) {
    const key = `eventOption.${id}.${page}.${optionKey}.${field}`;
    tpl = localGet(locale, key);
  }
  if (!tpl) return '';
  const out = formatOfficial(tpl, vars, { locale, newline: ' ' });
  if (out === null || out.length === 0) {
    const key = `eventOption.${id}.${page}.${optionKey}.${field}`;
    return localGet(locale, key) ?? '';
  }
  return out;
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
      DamageDecrease: 0.5,
      energyPrefix: 1,
    };
    for (const field of ['smartDescription', 'description']) {
      const tpl = officialGet(locale, `${key}.${field}`);
      if (!tpl) continue;
      const text = formatOfficial(tpl, ctx, { locale });
      // Skip templates with placeholders we cannot fill (e.g. non-smart `description` left-overs).
      if (text !== null && text.length > 0 && !/[{}[\]]/.test(text)) return text;
    }
  }
  return t(`power.desc.${powerId}`, { amount });
}

/**
 * Placeholder values for official relic descriptions, mirroring the relic implementations
 * in src/game/content/relics.ts (keep in sync when values change).
 */
const RELIC_TEXT_VARS: Record<string, Record<string, string | number>> = {
  sword_of_stone: { Elites: 5 },
  sword_of_jade: { StrengthPower: 3 },
  burning_blood: { Heal: 6 },
  vajra: { StrengthPower: 1 },
  oddly_smooth_stone: { DexterityPower: 1 },
  anchor: { Block: 10 },
  blood_vial: { Heal: 2 },
  // Neow relics
  arcane_scroll: { Cards: 1 },
  booming_conch: { Cards: 2, Energy: 1 },
  fishing_rod: { Combats: 3 },
  golden_pearl: { Gold: 150 },
  kaleidoscope: { Cards: 2 },
  lead_paperweight: {},
  lost_coffer: {},
  massive_scroll: {},
  neows_torment: {},
  new_leaf: { Cards: 1 },
  phial_holster: { PotionSlots: 1, Potions: 2 },
  precise_scissors: { Cards: 1 },
  scroll_boxes: {},
  winged_boots: { Rooms: 3 },
  cursed_pearl: { Gold: 333 },
  hefty_tablet: { Cards: 3 },
  large_capsule: { Relics: 2 },
  leafy_poultice: { MaxHp: 12 },
  neows_bones: { Relics: 2, Curses: 1 },
  precarious_shears: { Cards: 2, Damage: 16 },
  silken_tress: {},
  silver_crucible: { Cards: 3 },
  lava_rock: { Relics: 2 },
  neows_talisman: {},
  nutritious_oyster: { MaxHp: 11 },
  pomander: { Cards: 1 },
  small_capsule: {},
  stone_humidifier: { MaxHp: 5 },
  // Orobas (Hive)
  electric_shrymp: {},
  glass_eye: {},
  alchemical_coffer: { PotionSlots: 4 },
  driftwood: {},
  radiant_pearl: { Cards: 1 },
  sand_castle: { Cards: 6 },
  // Dynamic string placeholders left empty so the official sentence uses its generic branch.
  touch_of_orobas: { StarterRelic: '' },
  archaic_tooth: { StarterCard: '' },
  sea_glass: { Cards: 15, Character: '' },
  prismatic_gem: { Energy: 1 },
  // Pael (Hive)
  paels_flesh: { Energy: 1 },
  paels_horn: {},
  paels_tears: { Energy: 2, energyPrefix: 1 },
  paels_wing: { Sacrifices: 2 },
  paels_eye: {},
  paels_blood: { Cards: 1 },
  paels_claw: { EnchantmentName: 'Goopy' },
  paels_tooth: { Cards: 5, CardTitles: '' },
  paels_legion: { Turns: 2 },
  paels_growth: { EnchantmentName: 'Clone' },
  // Tezcatara (Hive)
  very_hot_cocoa: { Energy: 4 },
  yummy_cookie: { Cards: 4 },
  biiig_hug: { Cards: 4 },
  storybook: {},
  toasty_mittens: { StrengthPower: 1 },
  golden_compass: {},
  pumpkin_candle: { Energy: 1, CombatCount: 5 },
  toy_box: { Relics: 5, Combats: 3 },
  seal_of_gold: { Gold: 3, Energy: 1 },
  nutritious_soup: {},
  // Nonupeipe (Glory)
  blessed_antler: { Energy: 1, Cards: 3 },
  brilliant_scarf: {},
  delicate_frond: {},
  diamond_diadem: { Block: 20 },
  fur_coat: { Combats: 8 },
  glitter: {},
  jewelry_box: {},
  looming_fruit: { MaxHp: 31 },
  signet_ring: { Gold: 888 },
  beautiful_bracelet: { Cards: 4 },
  // Tanx (Glory)
  claws: { Cards: 6 },
  crossbow: {},
  iron_club: { Cards: 4 },
  meat_cleaver: {},
  sai: { Block: 7 },
  spiked_gauntlets: { Energy: 1, energyPrefix: 1 },
  tanxs_whistle: {},
  throwing_axe: {},
  war_hammer: { Cards: 4 },
  tri_boomerang: { Cards: 3 },
  // Vakuu (Glory)
  blood_soaked_rose: { Energy: 1 },
  whispering_earring: { Energy: 1 },
  fiddle: { Cards: 2 },
  preserved_fog: { Cards: 3 },
  sere_talon: { Wishes: 3 },
  distinguished_cape: { Curses: 2, Cards: 3 },
  choices_paradox: { Cards: 5 },
  music_box: {},
  lords_parasol: {},
  jeweled_mask: {},
  // Darv (shared)
  astrolabe: { Cards: 3 },
  black_star: {},
  calling_bell: { Relics: 3 },
  empty_cage: { Cards: 2 },
  pandoras_box: {},
  runic_pyramid: {},
  snecko_eye: { Cards: 2 },
  ectoplasm: { Energy: 1 },
  sozu: { Energy: 1 },
  philosophers_stone: { Energy: 1, StrengthPower: 1 },
  velvet_choker: { Energy: 1, Cards: 6 },
  dusty_tome: { AncientCard: '' },
  black_blood: { Heal: 12 },
  circlet: {},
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
  const local = t(`relic.desc.${relicId}` as any);
  // Local descriptions may contain {Placeholder} variables filled from RELIC_TEXT_VARS.
  const vars = RELIC_TEXT_VARS[relicId];
  if (vars && /\{[A-Za-z]/.test(local)) {
    const filled = formatOfficial(local, { ...vars }, { locale });
    if (filled) return filled;
  }
  return local;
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
