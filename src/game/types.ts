import type { PlayCtx, PlayCheckCtx, CostCtx } from './combat';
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

export type CardType = 'Attack' | 'Skill' | 'Power' | 'Status' | 'Curse';
export type CardRarity = 'Basic' | 'Common' | 'Uncommon' | 'Rare' | 'Status' | 'Curse' | 'Special';
export type TargetType = 'AnyEnemy' | 'AllEnemies' | 'Self' | 'RandomEnemy' | 'AnyAlly';
export type CardKeyword = 'Exhaust' | 'Ethereal' | 'Innate' | 'Retain' | 'Unplayable';
export type CardTag = 'Strike' | 'Defend';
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
  tags?: CardTag[];
  /** Numeric parameters before upgrade. */
  base: Record<string, number>;
  /** Applies upgrade deltas to a copy of base values. `cost` adjust is expressed via `upgradeCost`. */
  upgrade?: (vals: Record<string, number>) => void;
  /** New energy cost after upgrade (when a card gets cheaper instead of stronger). */
  upgradeCost?: number;
  /** Structured text fragments for card text rendering; evaluated with the (possibly upgraded) values. */
  fx: (vals: Record<string, number>, upgraded: boolean) => Fx[];
  /** Play effect. */
  play?: (ctx: PlayCtx) => Promise<void> | void;
  /** Extra conditions to play (besides cost/energy). Return null when playable, else an i18n reason key. */
  canPlay?: (ctx: PlayCheckCtx) => string | null;
  /** Effective cost override (called with already-resolved cost, after upgrade). */
  costFor?: (ctx: CostCtx) => number;
  /** Whether the card can appear from random generation in combat (default true). */
  canBeGeneratedInCombat?: boolean;
  gainsBlock?: boolean;
  /** True for cards whose play() needs no target picker (Self/AllEnemies/RandomEnemy). */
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
  modifyBlockAdditive?: (c: any, p: any, target: any, amount: number, props: number, card: any) => number;
  modifyBlockMultiplicative?: (c: any, p: any, target: any, amount: number, props: number, card: any) => number;
  shouldDraw?: (c: any, p: any, fromHandDraw: boolean) => boolean;
  shouldClearBlock?: (c: any, p: any, creature: any) => boolean;
  /** Returns new cost, or null when not applicable. */
  modifyEnergyCost?: (c: any, p: any, card: any, cost: number) => number | null;
  afterApplied?: (c: any, p: any, applier: any, card: any) => Promise<void> | void;
  beforeCardPlayed?: (c: any, p: any, play: any) => Promise<void> | void;
  afterCardPlayed?: (c: any, p: any, play: any) => Promise<void> | void;
  afterCardExhausted?: (c: any, p: any, card: any, causedByEthereal: boolean) => Promise<void> | void;
  afterCardDrawn?: (c: any, p: any, card: any, fromHandDraw: boolean) => Promise<void> | void;
  afterDamageReceived?: (c: any, p: any, target: any, result: any, props: number, dealer: any, card: any) => Promise<void> | void;
  afterDamageGiven?: (c: any, p: any, dealer: any, result: any, props: number, target: any, card: any) => Promise<void> | void;
  afterBlockGained?: (c: any, p: any, creature: any, amount: number, props: number, card: any) => Promise<void> | void;
  afterBlockBroken?: (c: any, p: any, creature: any, dealer: any) => Promise<void> | void;
  afterSideTurnStart?: (c: any, p: any, side: Side, participants: any[]) => Promise<void> | void;
  afterSideTurnEnd?: (c: any, p: any, side: Side, participants: any[]) => Promise<void> | void;
  afterPlayerTurnStart?: (c: any, p: any) => Promise<void> | void;
  /** Called when owner's HP drops from any source (after damage resolution). */
  onOwnerLostHp?: (c: any, p: any, amount: number) => Promise<void> | void;
  afterDeath?: (c: any, p: any, result: any) => Promise<void> | void;
  afterAutoPostPlay?: (c: any, p: any) => Promise<void> | void;
  afterBlockCleared?: (c: any, p: any, creature: any) => Promise<void> | void;
  /** Prevents death. Return true if death is prevented (and handle side effects). */
  preventDeath?: (c: any, p: any) => boolean;
  /** Data for description rendering: {amount} is p.amount. */
  describesPower?: string; // power id used for keyword lookup (defaults to id)
}

export interface RelicDef {
  id: string;
  /** Player-level combat hooks mirroring powers, using the same hook names. */
  onCombatStart?: (c: any, r: any) => Promise<void> | void;
  onCombatEnd?: (run: any, r: any, won: boolean) => Promise<void> | void;
  afterPlayerTurnStart?: (c: any, r: any) => Promise<void> | void;
  afterCardPlayed?: (c: any, r: any, play: any) => Promise<void> | void;
  afterDamageReceived?: (c: any, r: any, target: any, result: any, props: number, dealer: any, card: any) => Promise<void> | void;
  afterSideTurnStart?: (c: any, r: any, side: Side, participants: any[]) => Promise<void> | void;
  afterSideTurnEnd?: (c: any, r: any, side: Side, participants: any[]) => Promise<void> | void;
  modifyDamageAdditive?: (c: any, r: any, target: any, amount: number, props: number, dealer: any, card: any) => number;
  modifyBlockAdditive?: (c: any, r: any, target: any, amount: number, props: number, card: any) => number;
  onRest?: (run: any) => void;
}

export type MonsterMoveFn = (c: any, m: any, targets: any[]) => Promise<void> | void;
