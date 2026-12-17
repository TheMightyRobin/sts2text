import type { PlayCtx, PlayCheckCtx, CostCtx, CardInst } from './combat';
/**
 * Shared type definitions for the game engine and content definitions.
 * Everything in this file is type-only (no runtime imports) to keep module graphs acyclic.
 */

export const VP = {
  Unblockable: 2,
  Unpowered: 4,
  Move: 8,
  FromArrow: 0x20,
  IsAoe: 0x40,
} as const;

export function isPoweredAttack(props: number): boolean {
  return (props & (VP.Move | VP.Unpowered)) === VP.Move;
}

export function isPoweredBlock(props: number): boolean {
  return (props & (VP.Move | VP.Unpowered)) === VP.Move;
}

export type CardType = 'Attack' | 'Skill' | 'Power' | 'Status' | 'Curse' | 'Quest';
export type CardRarity = 'Basic' | 'Common' | 'Uncommon' | 'Rare' | 'Ancient' | 'Event' | 'Quest' | 'Status' | 'Curse' | 'Special';
export type TargetType = 'AnyEnemy' | 'AllEnemies' | 'Self' | 'RandomEnemy' | 'AnyAlly';
export type CardKeyword = 'Exhaust' | 'Ethereal' | 'Eternal' | 'Innate' | 'Retain' | 'Unplayable' | 'Sly';
export type CardTag = 'Strike' | 'Defend' | 'Shiv';
export type PileType = 'draw' | 'hand' | 'discard' | 'exhaust' | 'play' | 'none';

export type PowerType = 'Buff' | 'Debuff';
export type StackType = 'counter' | 'single';

export type Side = 'player' | 'enemy';

/** Structured description fragment used to render localized card text and inspect blurbs. */
export type Fx =
  | { k: 'dmg'; v: number; hits?: number; all?: boolean; random?: boolean }
  | { k: 'blk'; v: number }
  | { k: 'draw'; v: number }
  | { k: 'energy'; v: number }
  | { k: 'apply'; power: string; v: number; to?: 'enemy' | 'all' | 'self' }
  | { k: 'gain'; power: string; v: number }
  | { k: 'heal'; v: number }
  | { k: 'loseHp'; v: number }
  | { k: 'maxHp'; v: number }
  | { k: 'exhaustHand'; v?: number }
  | { k: 'exhaustRandom'; v: number }
  | { k: 'text'; key: string; v?: number }
  | { k: 'custom'; text: (vals: Record<string, number>) => string };

export interface CardDef {
  id: string;
  type: CardType;
  rarity: CardRarity;
  target: TargetType;
  /** -1 means X cost. */
  cost: number;
  keywords?: CardKeyword[];
  /** Keywords added when upgraded (e.g. Innate). */
  upgradeAddKeywords?: CardKeyword[];
  /** Keywords removed when upgraded (e.g. Exhaust). */
  upgradeRemoveKeywords?: CardKeyword[];
  /** Multiplayer-only cards never appear in single-player rewards/generation. */
  multiplayerOnly?: boolean;
  tags?: CardTag[];
  /** Numeric parameters before upgrade. */
  base: Record<string, number>;
  /** Applies upgrade deltas to a copy of base values. `level` is the upgrade level being applied (1-based). */
  upgrade?: (vals: Record<string, number>, level?: number) => void;
  /** Maximum upgrade level (Dingy Dagger can be upgraded indefinitely). Defaults to 1 when `upgrade` exists. */
  maxUpgradeLevel?: number;
  /** Dynamic targeting (Mad Science's type is configured per card instance). */
  targetFor?: (card: CardInst) => TargetType;
  /** New energy cost after upgrade (when a card gets cheaper instead of stronger). */
  upgradeCost?: number;
  /** Structured text fragments for card text rendering; evaluated with the (possibly upgraded) values. */
  fx: (vals: Record<string, number>, upgraded: boolean) => Fx[];
  /** Play effect. */
  play?: (ctx: PlayCtx) => Promise<void> | void;
  /** Hook fired when this card is exhausted (Drum of Battle etc.). */
  onExhaust?: (c: any, card: CardInst) => Promise<void> | void;
  /** Hook fired when this card is discarded from the hand (Reflex, Tactician). */
  onDiscard?: (c: any, card: CardInst) => Promise<void> | void;
  /** End-of-turn auto-post-play hook (Howl from Beyond etc.). */
  onAutoPostPlay?: (c: any, card: CardInst) => Promise<void> | void;
  /** Fires while this card sits in hand at player turn end (Infection). */
  onTurnEndInHand?: (c: any, card: CardInst) => Promise<void> | void;
  /** Fires when this card is drawn into the player's hand (Slither-style card hooks). */
  onDrawn?: (c: any, card: CardInst) => Promise<void> | void;
  /** Fires after each combat ends, for every copy of this card sitting in the persistent deck (Guilty). */
  afterCombatEndInDeck?: (run: any, card: CardInst) => Promise<void> | void;
  /** Extra conditions to play (besides cost/energy). Return null when playable, else an i18n reason key. */
  canPlay?: (ctx: PlayCheckCtx) => string | null;
  /** Effective cost override (called with already-resolved cost, after upgrade). */
  costFor?: (ctx: CostCtx) => number;
  /** Whether the card can appear from random generation in combat (default true). */
  canBeGeneratedInCombat?: boolean;
  gainsBlock?: boolean;
}

export interface PowerDef {
  id: string;
  type: PowerType;
  stack: StackType;
  allowNegative?: boolean;
  /** Descriptions / display */
  // --- hooks ---
  modifyDamageAdditive?: (c: any, p: any, target: any, amount: number, props: number, dealer: any, card: any) => number;
  modifyDamageMultiplicative?: (c: any, p: any, target: any, amount: number, props: number, dealer: any, card: any) => number;
  /** Hard cap on incoming damage after multiplicative modifiers (Intangible). */
  modifyDamageCap?: (c: any, p: any, target: any, amount: number, props: number, dealer: any, card: any) => number;
  modifyBlockAdditive?: (c: any, p: any, target: any, amount: number, props: number, card: any) => number;
  modifyBlockMultiplicative?: (c: any, p: any, target: any, amount: number, props: number, card: any) => number;
  shouldDraw?: (c: any, p: any, fromHandDraw: boolean) => boolean;
  /** Modify cards drawn at the start of the player's turn (Mind Rot). */
  modifyHandDraw?: (c: any, p: any, count: number) => number;
  shouldClearBlock?: (c: any, p: any, creature: any) => boolean;
  /** Returns new cost, or null when not applicable. */
  modifyEnergyCost?: (c: any, p: any, card: any, cost: number) => number | null;
  afterApplied?: (c: any, p: any, applier: any, card: any) => Promise<void> | void;
  beforeCardPlayed?: (c: any, p: any, play: any) => Promise<void> | void;
  afterCardPlayed?: (c: any, p: any, play: any) => Promise<void> | void;
  afterCardExhausted?: (c: any, p: any, card: any, causedByEthereal: boolean) => Promise<void> | void;
  afterCardDiscarded?: (c: any, p: any, card: any) => Promise<void> | void;
  afterCardDrawn?: (c: any, p: any, card: any, fromHandDraw: boolean) => Promise<void> | void;
  afterDamageReceived?: (c: any, p: any, target: any, result: any, props: number, dealer: any, card: any) => Promise<void> | void;
  afterDamageGiven?: (c: any, p: any, dealer: any, result: any, props: number, target: any, card: any) => Promise<void> | void;
  /** Fired once per damage call after all targets resolved (Vigor consumption). */
  afterDamageDealt?: (c: any, p: any, dealer: any, props: number) => Promise<void> | void;
  /** Fired on surviving enemies when another enemy dies (Ravenous). */
  afterAllyDied?: (c: any, p: any, dead: any) => Promise<void> | void;
  afterBlockGained?: (c: any, p: any, creature: any, amount: number, props: number, card: any) => Promise<void> | void;
  afterBlockBroken?: (c: any, p: any, creature: any, dealer: any) => Promise<void> | void;
  afterSideTurnStart?: (c: any, p: any, side: Side, participants: any[]) => Promise<void> | void;
  afterSideTurnEnd?: (c: any, p: any, side: Side, participants: any[]) => Promise<void> | void;
  afterPlayerTurnStart?: (c: any, p: any) => Promise<void> | void;
  /** Called right before the player draws their hand each turn (Hello World, Ancient-touched powers). */
  beforeHandDraw?: (c: any, p: any) => Promise<void> | void;
  /** Called after the hand is drawn at the start of the player's turn (DrawCardsNextTurnPower). */
  afterHandDraw?: (c: any, p: any) => Promise<void> | void;
  /** Called right after the turn's energy is reset (EnergyNextTurnPower). */
  afterEnergyReset?: (c: any, p: any) => Promise<void> | void;
  /** Called when owner's HP drops from any source (after damage resolution). */
  onOwnerLostHp?: (c: any, p: any, amount: number) => Promise<void> | void;
  afterDeath?: (c: any, p: any, result: any) => Promise<void> | void;
  /** Fired on every power of a living creature whenever any enemy dies (Hex, Dampen casters). */
  afterAnyDeath?: (c: any, p: any, dead: any) => Promise<void> | void;
  afterAutoPostPlay?: (c: any, p: any) => Promise<void> | void;
  afterBlockCleared?: (c: any, p: any, creature: any) => Promise<void> | void;
  /** Prevents death. Return true if death is prevented (and handle side effects). */
  preventDeath?: (c: any, p: any) => boolean;
  /** Modify max energy (Pyre). Returns the bonus added to the base max energy. */
  modifyMaxEnergy?: (c: any, p: any) => number;
  /** Extra times a card is played (One-Two Punch). */
  modifyCardPlayCount?: (c: any, p: any, card: any) => number;
  /** Fired after play-count modifiers were consulted for a card (Burst ticks down). */
  afterModifyingCardPlayCount?: (c: any, p: any, card: any) => Promise<void> | void;
  /** Return false to keep the hand from being discarded at end of turn (Well Laid Plans, RetainHand). */
  shouldFlush?: (c: any, p: any) => boolean;
  /** Fired after any power is applied (Vicious). */
  afterPowerApplied?: (c: any, p: any, target: any, powerId: string, amount: number, applier: any) => Promise<void> | void;
  /** Caps unblocked HP loss per hit (SlipperyPower). */
  modifyHpLost?: (c: any, p: any, target: any, amount: number, props: number, dealer: any) => number | null | undefined;
  /** Return a reason key when this power forbids playing the card (RingingPower). */
  canPlay?: (c: any, p: any, card: CardInst) => string | null | undefined;
  /** Override where a played card goes instead of its default pile (Corruption). */
  modifyPlayResultPile?: (c: any, p: any, card: any, defaultPile: string) => string | null;
  /** ImprovementPower: fires once when combat ends while the power is still on the player. */
  onCombatEnd?: (run: any, p: any, won: boolean) => Promise<void> | void;
  /** Data for description rendering: {amount} is p.amount. */
  describesPower?: string; // power id used for keyword lookup (defaults to id)
}

export interface RelicDef {
  id: string;
  /** Player-level combat hooks mirroring powers, using the same hook names. */
  onCombatStart?: (c: any, r: any) => Promise<void> | void;
  onCombatEnd?: (run: any, r: any, won: boolean) => Promise<void> | void;
  afterPlayerTurnStart?: (c: any, r: any) => Promise<void> | void;
  beforeCardPlayed?: (c: any, r: any, play: any) => Promise<void> | void;
  afterCardPlayed?: (c: any, r: any, play: any) => Promise<void> | void;
  afterCardExhausted?: (c: any, r: any, card: any, causedByEthereal: boolean) => Promise<void> | void;
  afterDamageReceived?: (c: any, r: any, target: any, result: any, props: number, dealer: any, card: any) => Promise<void> | void;
  afterSideTurnStart?: (c: any, r: any, side: Side, participants: any[]) => Promise<void> | void;
  afterSideTurnEnd?: (c: any, r: any, side: Side, participants: any[]) => Promise<void> | void;
  /** Called before the player's hand is flushed at the end of their turn (Pael's Tears). */
  beforeSideTurnEnd?: (c: any, r: any, side: Side, participants: any[]) => Promise<void> | void;
  /** Called right after the player's energy is reset at the start of a turn (Pael's Tears). */
  afterEnergyReset?: (c: any, r: any) => Promise<void> | void;
  /** Called after the player's hand is drawn in the start phase (Fake Blood Vial, Bath Towel, Mr. Struggles). */
  afterHandDraw?: (c: any, r: any) => Promise<void> | void;
  /** Called before the player's side turn starts (Fake Happy Flower, Tormentous Collar). */
  beforeSideTurnStart?: (c: any, r: any, side: Side, participants: any[]) => Promise<void> | void;
  modifyDamageAdditive?: (c: any, r: any, target: any, amount: number, props: number, dealer: any, card: any) => number;
  modifyDamageMultiplicative?: (c: any, r: any, target: any, amount: number, props: number, dealer: any, card: any) => number;
  modifyBlockAdditive?: (c: any, r: any, target: any, amount: number, props: number, card: any) => number;
  modifyBlockMultiplicative?: (c: any, r: any, target: any, amount: number, props: number, card: any) => number;
  afterBlockGained?: (c: any, r: any, creature: any, amount: number, props: number, card: any) => Promise<void> | void;
  /** Adjust the number of cards drawn at the start of the player's turn. */
  modifyHandDraw?: (c: any, r: any, count: number) => number;
  /** Called after ModifyHandDraw actually changed the count (Pollinous Core resets its counter). */
  afterModifyingHandDraw?: (c: any, r: any) => Promise<void> | void;
  /** Return false to prevent drawing (Fiddle). */
  shouldDraw?: (c: any, r: any, fromHandDraw: boolean) => boolean;
  /** Modify a card's energy cost during combat (Brilliant Scarf / Spiked Gauntlets). */
  modifyEnergyCost?: (c: any, r: any, card: any, cost: number) => number | null;
  /** Extra max energy for this combat (Prismatic Gem, Blessed Antler, Pael's Flesh ...). */
  modifyMaxEnergy?: (c: any, r: any) => number;
  /** Extra times a card is played (Throwing Axe). */
  modifyCardPlayCount?: (c: any, r: any, card: any) => number;
  /** Fired after the play-count modifiers were consulted for a card. */
  afterModifyingCardPlayCount?: (c: any, r: any, card: any) => void;
  /** Return false to keep the hand from being discarded at end of turn (Runic Pyramid). */
  shouldFlush?: (c: any, r: any) => boolean;
  /** Fired after the discard pile is shuffled back into the draw pile (Biiig Hug). */
  afterShuffle?: (c: any, r: any) => Promise<void> | void;
  /** Fired for every enemy added to the combat (Philosopher's Stone, Fur Coat). */
  afterCreatureAddedToCombat?: (c: any, r: any, creature: any) => Promise<void> | void;
  /** Pael's Eye: take an extra turn before the enemy acts when the player ended with no cards played. */
  shouldTakeExtraTurnEarly?: (c: any, r: any) => boolean;
  afterTakingExtraTurn?: (c: any, r: any) => void;
  /** One-shot pickup effect (Neow relics etc.). Awaited by RunState.obtainRelic. */
  onObtain?: (run: any, r: any) => Promise<void> | void;
  /** Called after resting at a rest site (restHeal). */
  onRest?: (run: any, r: any) => Promise<void> | void;
  /** Called after the player enters a map room (RelicModel.AfterRoomEntered). */
  afterRoomEntered?: (run: any, r: any) => Promise<void> | void;
  /** Called after the player purchases a merchant item (Maw Bank). */
  afterItemPurchased?: (run: any, r: any, goldSpent: number) => void;
  /** Relic has no tradable value (RelicTrader / Ranwid). */
  tradable?: boolean;
  /** Called before the player's hand is drawn each turn (PollinousCore). */
  beforeHandDraw?: (c: any, r: any) => Promise<void> | void;
  /** Called after a carried card is added to the deck (Fresnel Lens, Bing Bong, Darkstone Periapt are handled in RunState). */
  /** Called at the start of the turn before drawing, for turns after the first (History Course). */
  afterAutoPrePlay?: (c: any, r: any) => Promise<void> | void;
  /** Called when combat ends in victory for every relic (no-op holders allowed). */
  /** Modify unblocked HP loss after block (The Boot). */
  modifyHpLost?: (c: any, r: any, target: any, amount: number, props: number, dealer: any) => number | null | undefined;
  /** Modify the hit count of multi-hit Attack cards (Thumbscrew). */
  modifyAttackHitCount?: (c: any, r: any, card: any, hitCount: number) => number;
  afterDamageGiven?: (c: any, r: any, dealer: any, result: any, props: number, target: any, card: any) => Promise<void> | void;
  afterBlockBroken?: (c: any, r: any, target: any, breaker: any) => Promise<void> | void;
}

export type MonsterMoveFn = (c: any, m: any, targets: any[]) => Promise<void> | void;
