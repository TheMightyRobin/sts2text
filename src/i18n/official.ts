/**
 * Official Slay the Spire 2 localization text bundled from the player's own game install
 * (see tools/extract-official-loc.mjs). Keys are the game's own keys such as
 * `BASH.title`, `BASH.description`, `VULNERABLE_POWER.smartDescription`, `NIBBIT.name`.
 *
 * The `official/*.json` files are merged subsets (cards, powers, relics, potions, monsters,
 * encounters, card_keywords, intents, characters, acts, static_hover_tips) for all
 * 16 official languages: en, de, es-ES, es-419, fr, id, it, ja, ko, pl, pt-BR, ru, th, tr,
 * zh-CN, zh-TW.
 */

import en from './official/en.json';
import de from './official/de.json';
import esES from './official/es-ES.json';
import es419 from './official/es-419.json';
import fr from './official/fr.json';
import id from './official/id.json';
import it from './official/it.json';
import ja from './official/ja.json';
import ko from './official/ko.json';
import pl from './official/pl.json';
import ptBR from './official/pt-BR.json';
import ru from './official/ru.json';
import th from './official/th.json';
import tr from './official/tr.json';
import zhCN from './official/zh-CN.json';
import zhTW from './official/zh-TW.json';

export type OfficialDict = Record<string, string>;

export const OFFICIAL: Record<string, OfficialDict> = {
  en: en as OfficialDict,
  'zh-CN': zhCN as OfficialDict,
  'zh-TW': zhTW as OfficialDict,
  de: de as OfficialDict,
  'es-ES': esES as OfficialDict,
  'es-419': es419 as OfficialDict,
  fr: fr as OfficialDict,
  id: id as OfficialDict,
  it: it as OfficialDict,
  ja: ja as OfficialDict,
  ko: ko as OfficialDict,
  pl: pl as OfficialDict,
  'pt-BR': ptBR as OfficialDict,
  ru: ru as OfficialDict,
  th: th as OfficialDict,
  tr: tr as OfficialDict,
};

/** Look up an official key; falls back to English when a locale lacks the key. */
export function officialGet(locale: string, key: string): string | undefined {
  return OFFICIAL[locale]?.[key] ?? OFFICIAL.en?.[key];
}

// ---------------------------------------------------------------------------
// Project content id -> official key mapping
// ---------------------------------------------------------------------------

export const OFFICIAL_CARDS: Record<string, string> = {
  strike_ironclad: 'STRIKE_IRONCLAD',
  defend_ironclad: 'DEFEND_IRONCLAD',
  bash: 'BASH',
  anger: 'ANGER',
  pommel_strike: 'POMMEL_STRIKE',
  shrug_it_off: 'SHRUG_IT_OFF',
  twin_strike: 'TWIN_STRIKE',
  iron_wave: 'IRON_WAVE',
  thunderclap: 'THUNDERCLAP',
  headbutt: 'HEADBUTT',
  sword_boomerang: 'SWORD_BOOMERANG',
  breakthrough: 'BREAKTHROUGH',
  blood_wall: 'BLOOD_WALL',
  taunt: 'TAUNT',
  tremble: 'TREMBLE',
  true_grit: 'TRUE_GRIT',
  armaments: 'ARMAMENTS',
  body_slam: 'BODY_SLAM',
  molten_fist: 'MOLTEN_FIST',
  perfected_strike: 'PERFECTED_STRIKE',
  battle_trance: 'BATTLE_TRANCE',
  bloodletting: 'BLOODLETTING',
  burning_pact: 'BURNING_PACT',
  bludgeon: 'BLUDGEON',
  uppercut: 'UPPERCUT',
  whirlwind: 'WHIRLWIND',
  flame_barrier: 'FLAME_BARRIER',
  feel_no_pain: 'FEEL_NO_PAIN',
  rage: 'RAGE',
  rupture: 'RUPTURE',
  hemokinesis: 'HEMOKINESIS',
  unrelenting: 'UNRELENTING',
  offering: 'OFFERING',
  impervious: 'IMPERVIOUS',
  demon_form: 'DEMON_FORM',
  fiend_fire: 'FIEND_FIRE',
  barricade: 'BARRICADE',
  feed: 'FEED',
  juggernaut: 'JUGGERNAUT',
  dark_embrace: 'DARK_EMBRACE',
  slimed: 'SLIMED',
};

export const OFFICIAL_POWERS: Record<string, string> = {
  strength: 'STRENGTH_POWER',
  dexterity: 'DEXTERITY_POWER',
  vulnerable: 'VULNERABLE_POWER',
  weak: 'WEAK_POWER',
  frail: 'FRAIL_POWER',
  shrink: 'SHRINK_POWER',
  poison: 'POISON_POWER',
  ritual: 'RITUAL_POWER',
  no_draw: 'NO_DRAW_POWER',
  flame_barrier: 'FLAME_BARRIER_POWER',
  feel_no_pain: 'FEEL_NO_PAIN_POWER',
  rage: 'RAGE_POWER',
  rupture: 'RUPTURE_POWER',
  free_attack: 'FREE_ATTACK_POWER',
  demon_form: 'DEMON_FORM_POWER',
  barricade: 'BARRICADE_POWER',
  juggernaut: 'JUGGERNAUT_POWER',
  dark_embrace: 'DARK_EMBRACE_POWER',
  curl_up: 'CURL_UP_POWER',
};

export const OFFICIAL_RELICS: Record<string, string> = {
  burning_blood: 'BURNING_BLOOD',
  vajra: 'VAJRA',
  oddly_smooth_stone: 'ODDLY_SMOOTH_STONE',
  anchor: 'ANCHOR',
  blood_vial: 'BLOOD_VIAL',
};

export const OFFICIAL_POTIONS: Record<string, string> = {
  fire_potion: 'FIRE_POTION',
  block_potion: 'BLOCK_POTION',
  strength_potion: 'STRENGTH_POTION',
  swift_potion: 'SWIFT_POTION',
  energy_potion: 'ENERGY_POTION',
};

export const OFFICIAL_MONSTERS: Record<string, string> = {
  leaf_slime_s: 'LEAF_SLIME_S',
  twig_slime_s: 'TWIG_SLIME_S',
  leaf_slime_m: 'LEAF_SLIME_M',
  twig_slime_m: 'TWIG_SLIME_M',
  nibbit: 'NIBBIT',
  fuzzy_wurm_crawler: 'FUZZY_WURM_CRAWLER',
  shrinker_beetle: 'SHRINKER_BEETLE',
  mawler: 'MAWLER',
  flyconid: 'FLYCONID',
};

export const OFFICIAL_ENCOUNTERS: Record<string, string> = {
  fuzzy_wurm_crawler: 'FUZZY_WURM_CRAWLER_WEAK',
  shrinker_beetle: 'SHRINKER_BEETLE_WEAK',
  lone_nibbit: 'NIBBITS_WEAK',
  slimes_weak: 'SLIMES_WEAK',
  nibbits: 'NIBBITS_NORMAL',
  // Not present in the official v0.111.1 localization tables (the encounter itself is
  // defined in newer builds); falls back to the English encounter name.
  shrinker_beetle_and_fuzzy_wurm_crawler: '',
  flyconid: 'FLYCONID_NORMAL',
  slimes_normal: 'SLIMES_NORMAL',
  mawler: 'MAWLER_NORMAL',
};

export const OFFICIAL_KEYWORDS: Record<string, string> = {
  Exhaust: 'EXHAUST',
  Ethereal: 'ETHEREAL',
  Innate: 'INNATE',
  Retain: 'RETAIN',
  Unplayable: 'UNPLAYABLE',
  Eternal: 'ETERNAL',
  Sly: 'SLY',
};

/**
 * Official text for the "content" keys used by `t()` (card / power / relic / potion /
 * monster / encounter / keyword names). Descriptions are resolved separately in
 * describe.ts because they need placeholder values.
 */
export function contentOverlay(locale: string): Record<string, string> {
  const out: Record<string, string> = {};
  const put = (myKey: string, officialKey: string | undefined, field: string) => {
    if (!officialKey) return;
    const v = officialGet(locale, `${officialKey}.${field}`);
    if (v) out[myKey] = v;
  };
  for (const [id, key] of Object.entries(OFFICIAL_CARDS)) put(`card.${id}`, key, 'title');
  for (const [id, key] of Object.entries(OFFICIAL_POWERS)) put(`power.${id}`, key, 'title');
  for (const [id, key] of Object.entries(OFFICIAL_RELICS)) put(`relic.${id}`, key, 'title');
  for (const [id, key] of Object.entries(OFFICIAL_POTIONS)) put(`potion.${id}`, key, 'title');
  for (const [id, key] of Object.entries(OFFICIAL_MONSTERS)) put(`monster.${id}`, key, 'name');
  for (const [id, key] of Object.entries(OFFICIAL_ENCOUNTERS)) put(`encounter.${id}`, key, 'title');
  for (const [kw, key] of Object.entries(OFFICIAL_KEYWORDS)) put(`kw.${kw}`, key, 'title');
  return out;
}
