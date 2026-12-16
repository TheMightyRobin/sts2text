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
  ascenders_bane: 'ASCENDERS_BANE',
  greed: 'GREED',
  injury: 'INJURY',
  neows_fury: 'NEOWS_FURY',
  aggression: 'AGGRESSION',
  ashen_strike: 'ASHEN_STRIKE',
  blaze: 'BLAZE',
  brand: 'BRAND',
  break: 'BREAK',
  bully: 'BULLY',
  cascade: 'CASCADE',
  cinder: 'CINDER',
  colossus: 'COLOSSUS',
  conflagration: 'CONFLAGRATION',
  corruption: 'CORRUPTION',
  crimson_mantle: 'CRIMSON_MANTLE',
  cruelty: 'CRUELTY',
  demonic_shield: 'DEMONIC_SHIELD',
  dismantle: 'DISMANTLE',
  dominate: 'DOMINATE',
  drum_of_battle: 'DRUM_OF_BATTLE',
  evil_eye: 'EVIL_EYE',
  expect_a_fight: 'EXPECT_A_FIGHT',
  fight_me: 'FIGHT_ME',
  forgotten_ritual: 'FORGOTTEN_RITUAL',
  giant_rock: 'GIANT_ROCK',
  havoc: 'HAVOC',
  hellraiser: 'HELLRAISER',
  howl_from_beyond: 'HOWL_FROM_BEYOND',
  infernal_blade: 'INFERNAL_BLADE',
  inferno: 'INFERNO',
  inflame: 'INFLAME',
  juggling: 'JUGGLING',
  mangle: 'MANGLE',
  midnight: 'MIDNIGHT',
  not_yet: 'NOT_YET',
  one_two_punch: 'ONE_TWO_PUNCH',
  outrage: 'OUTRAGE',
  pacts_end: 'PACTS_END',
  pillage: 'PILLAGE',
  primal_force: 'PRIMAL_FORCE',
  pyre: 'PYRE',
  rampage: 'RAMPAGE',
  second_wind: 'SECOND_WIND',
  setup_strike: 'SETUP_STRIKE',
  spite: 'SPITE',
  stampede: 'STAMPEDE',
  stoke: 'STOKE',
  stomp: 'STOMP',
  stone_armor: 'STONE_ARMOR',
  tank: 'TANK',
  tear_asunder: 'TEAR_ASUNDER',
  thrash: 'THRASH',
  unmovable: 'UNMOVABLE',
  vicious: 'VICIOUS',
  dazed: 'DAZED',
  wound: 'WOUND',
  infection: 'INFECTION',
  beckon: 'BECKON',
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
  aggression: 'AGGRESSION_POWER',
  colossus: 'COLOSSUS_POWER',
  corruption: 'CORRUPTION_POWER',
  crimson_mantle: 'CRIMSON_MANTLE_POWER',
  cruelty: 'CRUELTY_POWER',
  hellraiser: 'HELLRAISER_POWER',
  inferno: 'INFERNO_POWER',
  juggling: 'JUGGLING_POWER',
  one_two_punch: 'ONE_TWO_PUNCH_POWER',
  plating: 'PLATING_POWER',
  pyre: 'PYRE_POWER',
  stampede: 'STAMPEDE_POWER',
  tank: 'TANK_POWER',
  unmovable: 'UNMOVABLE_POWER',
  vicious: 'VICIOUS_POWER',
  no_energy_gain: 'NO_ENERGY_GAIN_POWER',
  guarded: 'GUARDED_POWER',
  artifact: 'ARTIFACT_POWER',
  slippery: 'SLIPPERY_POWER',
  illusion: 'ILLUSION_POWER',
  minion: 'MINION_POWER',
  constrict: 'CONSTRICT_POWER',
  tangled: 'TANGLED_POWER',
  slow: 'SLOW_POWER',
  territorial: 'TERRITORIAL_POWER',
  infested: 'INFESTED_POWER',
  plow: 'PLOW_POWER',
  ringing: 'RINGING_POWER',
  steam_eruption: 'STEAM_ERUPTION_POWER',
  thorns: 'THORNS_POWER',
  vigor: 'VIGOR_POWER',
  thievery: 'THIEVERY_POWER',
  surprise: 'SURPRISE_POWER',
  suck: 'SUCK_POWER',
  smoggy: 'SMOGGY_POWER',
  skittish: 'SKITTISH_POWER',
  shriek: 'SHRIEK_POWER',
  ravenous: 'RAVENOUS_POWER',
  intangible: 'INTANGIBLE_POWER',
  hardened_shell: 'HARDENED_SHELL_POWER',
  asleep: 'ASLEEP_POWER',
  heist: 'HEIST_POWER',
};

export const OFFICIAL_RELICS: Record<string, string> = {
  burning_blood: 'BURNING_BLOOD',
  vajra: 'VAJRA',
  oddly_smooth_stone: 'ODDLY_SMOOTH_STONE',
  anchor: 'ANCHOR',
  blood_vial: 'BLOOD_VIAL',
  // Neow (Ancient) relic options
  arcane_scroll: 'ARCANE_SCROLL',
  booming_conch: 'BOOMING_CONCH',
  fishing_rod: 'FISHING_ROD',
  golden_pearl: 'GOLDEN_PEARL',
  kaleidoscope: 'KALEIDOSCOPE',
  lead_paperweight: 'LEAD_PAPERWEIGHT',
  lost_coffer: 'LOST_COFFER',
  massive_scroll: 'MASSIVE_SCROLL',
  neows_torment: 'NEOWS_TORMENT',
  new_leaf: 'NEW_LEAF',
  phial_holster: 'PHIAL_HOLSTER',
  precise_scissors: 'PRECISE_SCISSORS',
  scroll_boxes: 'SCROLL_BOXES',
  winged_boots: 'WINGED_BOOTS',
  cursed_pearl: 'CURSED_PEARL',
  hefty_tablet: 'HEFTY_TABLET',
  large_capsule: 'LARGE_CAPSULE',
  leafy_poultice: 'LEAFY_POULTICE',
  neows_bones: 'NEOWS_BONES',
  precarious_shears: 'PRECARIOUS_SHEARS',
  silken_tress: 'SILKEN_TRESS',
  silver_crucible: 'SILVER_CRUCIBLE',
  lava_rock: 'LAVA_ROCK',
  neows_talisman: 'NEOWS_TALISMAN',
  nutritious_oyster: 'NUTRITIOUS_OYSTER',
  pomander: 'POMANDER',
  small_capsule: 'SMALL_CAPSULE',
  stone_humidifier: 'STONE_HUMIDIFIER',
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
  cubex_construct: 'CUBEX_CONSTRUCT',
  fogmog: 'FOGMOG',
  eye_with_teeth: 'EYE_WITH_TEETH',
  inklet: 'INKLET',
  axe_ruby_raider: 'AXE_RUBY_RAIDER',
  assassin_ruby_raider: 'ASSASSIN_RUBY_RAIDER',
  brute_ruby_raider: 'BRUTE_RUBY_RAIDER',
  crossbow_ruby_raider: 'CROSSBOW_RUBY_RAIDER',
  tracker_ruby_raider: 'TRACKER_RUBY_RAIDER',
  slithering_strangler: 'SLITHERING_STRANGLER',
  snapping_jaxfruit: 'SNAPPING_JAXFRUIT',
  vine_shambler: 'VINE_SHAMBLER',
  bygone_effigy: 'BYGONE_EFFIGY',
  byrdonis: 'BYRDONIS',
  phrog_parasite: 'PHROG_PARASITE',
  wriggler: 'WRIGGLER',
  ceremonial_beast: 'CEREMONIAL_BEAST',
  kin_priest: 'KIN_PRIEST',
  kin_follower: 'KIN_FOLLOWER',
  vantom: 'VANTOM',
  corpse_slug: 'CORPSE_SLUG',
  calcified_cultist: 'CALCIFIED_CULTIST',
  damp_cultist: 'DAMP_CULTIST',
  fossil_stalker: 'FOSSIL_STALKER',
  gremlin_merc: 'GREMLIN_MERC',
  fat_gremlin: 'FAT_GREMLIN',
  sneaky_gremlin: 'SNEAKY_GREMLIN',
  haunted_ship: 'HAUNTED_SHIP',
  living_fog: 'LIVING_FOG',
  gas_bomb: 'GAS_BOMB',
  punch_construct: 'PUNCH_CONSTRUCT',
  seapunk: 'SEAPUNK',
  sewer_clam: 'SEWER_CLAM',
  two_tailed_rat: 'TWO_TAILED_RAT',
  sludge_spinner: 'SLUDGE_SPINNER',
  toadpole: 'TOADPOLE',
  lagavulin_matriarch: 'LAGAVULIN_MATRIARCH',
  soul_fysh: 'SOUL_FYSH',
  waterfall_giant: 'WATERFALL_GIANT',
  phantasmal_gardener: 'PHANTASMAL_GARDENER',
  skulking_colony: 'SKULKING_COLONY',
  terror_eel: 'TERROR_EEL',

};

export const OFFICIAL_ENCOUNTERS: Record<string, string> = {
  fuzzy_wurm_crawler: 'FUZZY_WURM_CRAWLER_WEAK',
  shrinker_beetle: 'SHRINKER_BEETLE_WEAK',
  lone_nibbit: 'NIBBITS_WEAK',
  slimes_weak: 'SLIMES_WEAK',
  nibbits: 'NIBBITS_NORMAL',
  // Not present in the official v0.111.1 localization tables (the encounter itself is
  // defined in newer builds); falls back to the English encounter name.
  shrinker_beetle_and_fuzzy_wurm_crawler: 'OVERGROWTH_CRAWLERS',
  flyconid: 'FLYCONID_NORMAL',
  slimes_normal: 'SLIMES_NORMAL',
  mawler: 'MAWLER_NORMAL',
  cubex_construct: 'CUBEX_CONSTRUCT_NORMAL',
  fogmog: 'FOGMOG_NORMAL',
  inklets: 'INKLETS_NORMAL',
  ruby_raiders: 'RUBY_RAIDERS_NORMAL',
  slithering_strangler: 'SLITHERING_STRANGLER_NORMAL',
  snapping_jaxfruit_and_flyconid: 'SNAPPING_JAXFRUIT_NORMAL',
  vine_shambler: 'VINE_SHAMBLER_NORMAL',
  bygone_effigy: 'BYGONE_EFFIGY_ELITE',
  byrdonis: 'BYRDONIS_ELITE',
  phrog_parasite: 'PHROG_PARASITE_ELITE',
  ceremonial_beast: 'CEREMONIAL_BEAST_BOSS',
  the_kin: 'THE_KIN_BOSS',
  vantom: 'VANTOM_BOSS',
  corpse_slugs_normal: 'CORPSE_SLUGS_NORMAL',
  cultists_normal: 'CULTISTS_NORMAL',
  fossil_stalker: 'FOSSIL_STALKER_NORMAL',
  gremlin_merc: 'GREMLIN_MERC_NORMAL',
  haunted_ship: 'HAUNTED_SHIP_NORMAL',
  living_fog: 'LIVING_FOG_NORMAL',
  punch_construct: 'PUNCH_CONSTRUCT_NORMAL',
  seapunk_normal: 'SEAPUNK_NORMAL',
  sewer_clam: 'SEWER_CLAM_NORMAL',
  two_tailed_rats: 'TWO_TAILED_RATS_NORMAL',
  corpse_slugs_weak: 'CORPSE_SLUGS_WEAK',
  seapunk_weak: 'SEAPUNK_WEAK',
  sludge_spinner: 'SLUDGE_SPINNER_WEAK',
  toadpoles_weak: 'TOADPOLES_WEAK',
  phantasmal_gardeners: 'PHANTASMAL_GARDENERS_ELITE',
  skulking_colony: 'SKULKING_COLONY_ELITE',
  terror_eel: 'TERROR_EEL_ELITE',
  lagavulin_matriarch: 'LAGAVULIN_MATRIARCH_BOSS',
  soul_fysh: 'SOUL_FYSH_BOSS',
  waterfall_giant: 'WATERFALL_GIANT_BOSS',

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
