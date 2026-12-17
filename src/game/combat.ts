/**
 * Combat engine — a TypeScript port of the Slay the Spire 2 combat rules as reflected in
 * sts2-sim (CombatEngine / CombatState / CreatureCmd / CardPileCmd / Hook.ModifyDamage).
 *
 * Single-player scope. The engine is async (like the C# original) because card effects await
 * UI decisions (card selection) and hook chains.
 */

import { Rng } from '../core/rng';
import type { RunRngSet, PlayerRngSet } from '../core/rng-set';
import {
  allCards,
  getCardDef,
  getMonsterDef,
  getPowerDef,
  getRelicDef,
} from './registry';
import {
  VP,
  isPoweredAttack,
  isPoweredBlock,
  type CardDef,
  type CardKeyword,
  type CardType,
  type Fx,
  type PileType,
  type PowerDef,
  type PowerType,
  type Side,
  type TargetType,
} from './types';
import { t } from '../i18n';

export { VP, isPoweredAttack, isPoweredBlock };

// ---------------------------------------------------------------------------
// Instances
// ---------------------------------------------------------------------------

export interface CardInst {
  uid: number;
  defId: string;
  upgraded: boolean;
  /** Numeric values after upgrade. */
  vals: Record<string, number>;
  /** Energy cost after upgrade (before combat modifiers). -1 = X. */
  cost: number;
  /** Number of upgrades applied (1 for normal upgraded cards; Dingy Dagger can go higher). */
  upgradeLevel?: number;
  pile: PileType;
  /** Set for the master deck copy to link combat copies. */
  masterUid?: number;
  /** Temporary modifiers. */
  freeThisTurn?: boolean;
  retainThisTurn?: boolean;
  exhaustOnNextPlay?: boolean;
  /** Runtime damage rampage counter etc. */
  runtime?: Record<string, number>;
  /** Temporary cost change applied to this card until played / end of turn. */
  costModThisTurn?: number;
  /** Set-cost for this turn or until played (Enlightenment). */
  costOverrideThisTurn?: number;
  /** Free for the rest of combat (Metamorphosis). */
  freeThisCombat?: boolean;
  /** Mad Science type/rider configuration (Attack|Skill|Power + rider id). */
  madType?: 'Attack' | 'Skill' | 'Power';
  madRider?: string;
  /** Permanent energy-cost increase for the rest of this combat (Frantic Escape). */
  costModCombat?: number;
  /** Temporary cost override for the rest of this combat (Slither enchantment). */
  costOverrideCombat?: number;
  /** Enchantment (e.g. 'glam' from Silken Tress). */
  enchant?: string;
  /** Enchantment magnitude (Goopy / Swift / Clone ...). */
  enchantMag?: number;
  /** Enchantment exhausted for this combat instance (Glam). */
  enchantDisabled?: boolean;
  /** Extra keywords granted to this combat copy (Music Box Ethereal, Choices Paradox Retain ...). */
  extraKeywords?: CardKeyword[];
}

export interface PowerInst {
  defId: string;
  amount: number;
  owner: Creature;
  applier?: Creature | null;
  justApplied?: boolean;
  data?: Record<string, any>;
}

export interface RelicInst {
  defId: string;
  counter: number;
  data?: Record<string, any>;
}

export interface PotionInst {
  defId: string;
}

export interface PlayerState {
  characterId: string;
  hp: number;
  maxHp: number;
  gold: number;
  deck: CardInst[];
  relics: RelicInst[];
  potions: (PotionInst | null)[];
  maxPotionSlots: number;
}

export interface CombatUi {
  /** Ask the player to pick one card from a list (hand or a pile). Return null to cancel/skip. */
  chooseCard(purpose: string, cards: CardInst[]): Promise<CardInst | null>;
  /** Ask the player to pick one bundle of cards (Scroll Boxes). Return null to cancel. */
  chooseBundle?(bundles: CardInst[][]): Promise<CardInst[] | null>;
}

export const NULL_UI: CombatUi = {
  async chooseCard(_purpose, cards) {
    return cards[0] ?? null;
  },
};

export interface RunLike {
  rngSet: RunRngSet;
  playerRng: PlayerRngSet;
  ascension: number;
  player: PlayerState;
  actIndex: number;
  mapCoord: { col: number; row: number };
}

let nextUid = 1;
export function allocUid(): number {
  return nextUid++;
}

export function maxUpgradeLevelOf(def: CardDef): number {
  if (def.maxUpgradeLevel !== undefined) return def.maxUpgradeLevel;
  return def.upgrade ? 1 : 0;
}

/** Recompute a card's values/cost from its base values and upgrade level. */
export function recalcCardValues(card: CardInst): void {
  const def = getCardDef(card.defId);
  const level = card.upgradeLevel ?? (card.upgraded ? 1 : 0);
  const vals: Record<string, number> = { ...def.base };
  for (let i = 1; i <= level; i++) def.upgrade?.(vals, i);
  card.vals = vals;
  card.cost = level > 0 && def.upgradeCost !== undefined ? def.upgradeCost : def.cost;
  card.upgraded = level > 0;
  card.upgradeLevel = level;
}

/** Apply one more upgrade level; returns false when the card cannot be upgraded further. */
export function upgradeCardInstance(card: CardInst): boolean {
  const def = getCardDef(card.defId);
  if (!def.upgrade) return false;
  const level = card.upgradeLevel ?? (card.upgraded ? 1 : 0);
  if (level >= maxUpgradeLevelOf(def)) return false;
  card.upgradeLevel = level + 1;
  recalcCardValues(card);
  return true;
}

/** Remove one upgrade level (Reflections / Wongo's). Returns false when not upgraded. */
export function downgradeCardInstance(card: CardInst): boolean {
  const level = card.upgradeLevel ?? (card.upgraded ? 1 : 0);
  if (level <= 0) return false;
  card.upgradeLevel = level - 1;
  recalcCardValues(card);
  return true;
}

export function cardTargetType(card: Pick<CardInst, 'defId' | 'madType'>): TargetType {
  const def = getCardDef(card.defId);
  if (def.targetFor) return def.targetFor(card as CardInst);
  return def.target;
}

export function makeCard(defId: string, upgraded = false): CardInst {
  const def = getCardDef(defId);
  const vals: Record<string, number> = { ...def.base };
  if (upgraded && def.upgrade) def.upgrade(vals, 1);
  const cost = upgraded && def.upgradeCost !== undefined ? def.upgradeCost : def.cost;
  return {
    uid: allocUid(),
    defId,
    upgraded,
    upgradeLevel: upgraded ? 1 : 0,
    vals,
    cost,
    pile: 'none',
    runtime: {},
  };
}

export function cloneCardForCombat(src: CardInst): CardInst {
  return {
    ...src,
    uid: allocUid(),
    pile: 'draw',
    masterUid: src.uid,
    upgradeLevel: src.upgradeLevel ?? (src.upgraded ? 1 : 0),
    runtime: { ...(src.runtime ?? {}) },
    costOverrideThisTurn: undefined,
    enchantDisabled: false,
    extraKeywords: src.extraKeywords ? [...src.extraKeywords] : undefined,
  };
}

export class Creature {
  side: Side;
  hp: number;
  maxHp: number;
  block = 0;
  powers: PowerInst[] = [];
  isPlayer: boolean;
  monster?: MonsterInst;
  slotName: string | null = null;
  combatId = 0;
  /** IllusionPower: dead but waiting to revive on the next enemy turn end (untargetable). */
  reviving = false;
  /** For unique-name display: key + index. */
  constructor(side: Side, hp: number, maxHp: number, isPlayer = false) {
    this.side = side;
    this.hp = hp;
    this.maxHp = maxHp;
    this.isPlayer = isPlayer;
  }
  get alive(): boolean {
    return this.hp > 0;
  }
  getPower(id: string): PowerInst | undefined {
    return this.powers.find((p) => p.defId === id);
  }
  powerAmount(id: string): number {
    return this.getPower(id)?.amount ?? 0;
  }
  hasPower(id: string): boolean {
    return this.powers.some((p) => p.defId === id);
  }
  addPower(id: string): PowerInst {
    let p = this.getPower(id);
    if (!p) {
      p = { defId: id, amount: 0, owner: this };
      this.powers.push(p);
    }
    return p;
  }
}

// ---------------------------------------------------------------------------
// Monster state machine (ported from MonsterMoves/*)
// ---------------------------------------------------------------------------

export interface MonsterInst {
  defId: string;
  creature: Creature;
  props: Record<string, any>;
  machine: MonsterMachine | null;
  nextMove: MoveState | null;
  spawnedThisTurn: boolean;
  rng: Rng;
  isPerformingMove: boolean;
  /** Generic stun (Whistle): skips this many enemy turns (CreatureCmd.Stun). */
  stunnedTurns?: number;
}

export abstract class MonsterState {
  abstract readonly id: string;
  get shouldAppearInLogs(): boolean {
    return true;
  }
  get canTransitionAway(): boolean {
    return true;
  }
  get isMove(): boolean {
    return false;
  }
  abstract getNextState(c: Combat, m: MonsterInst, rng: Rng): string | null;
  onEnterState(_c: Combat, _m: MonsterInst): void {}
  onExitState(_c: Combat, _m: MonsterInst): void {}
}

export class MoveState extends MonsterState {
  performedAtLeastOnce = false;
  followUpId: string | null;
  constructor(
    readonly id: string,
    readonly onPerform: (c: Combat, m: MonsterInst, targets: Creature[]) => Promise<void> | void,
    readonly intents: IntentSpec[] = [],
    followUpId: string | null = null,
    readonly mustPerformOnce = false,
  ) {
    super();
    this.followUpId = followUpId;
  }
  override get isMove(): boolean {
    return true;
  }
  override get canTransitionAway(): boolean {
    return this.mustPerformOnce ? this.performedAtLeastOnce : true;
  }
  getNextState(): string | null {
    return this.followUpId;
  }
  override onExitState(): void {
    this.performedAtLeastOnce = false;
  }
  async perform(c: Combat, m: MonsterInst, targets: Creature[]): Promise<void> {
    this.performedAtLeastOnce = true;
    await this.onPerform(c, m, targets);
  }
}

export type RepeatType = 'CannotRepeat' | 'CanRepeatForever' | 'UseOnlyOnce' | 'CanRepeatXTimes';

export interface IntentSpec {
  kind: 'attack' | 'attackDebuff' | 'attackDefend' | 'defend' | 'buff' | 'debuff' | 'strongDebuff' | 'status' | 'stun' | 'sleep' | 'heal' | 'escape' | 'summon' | 'unknown' | 'deathBlow';
  damage?: number;
  hits?: number;
  count?: number;
}

export class RandomBranchState extends MonsterState {
  branches: { stateId: string; repeatType: RepeatType; maxTimes: number; weight: number; cooldown: number }[] = [];
  constructor(readonly id: string) {
    super();
  }
  override get shouldAppearInLogs(): boolean {
    return false;
  }
  override get isMove(): boolean {
    return false;
  }
  add(stateId: string, repeatType: RepeatType = 'CannotRepeat', weight = 1, opts: { cooldown?: number; maxTimes?: number } = {}): this {
    this.branches.push({
      stateId,
      repeatType,
      maxTimes: opts.maxTimes ?? 0,
      weight,
      cooldown: opts.cooldown ?? 0,
    });
    return this;
  }
  getNextState(c: Combat, m: MonsterInst, rng: Rng): string | null {
    const machine = m.machine!;
    const weightOf = (b: (typeof this.branches)[number]): number => {
      let repeatWeight = 1;
      if (b.repeatType === 'UseOnlyOnce') {
        if (machine.stateLog.includes(b.stateId)) repeatWeight = 0;
      } else if (b.repeatType !== 'CanRepeatForever') {
        const limit = b.repeatType === 'CannotRepeat' ? 1 : b.maxTimes;
        repeatWeight = machine.stateLog.length < limit ? 1 : 0;
        let checked = 0;
        while (machine.stateLog.length >= limit && checked < limit && machine.stateLog.length - checked > 0) {
          if (machine.stateLog[machine.stateLog.length - 1 - checked] !== b.stateId) {
            repeatWeight = 1;
            break;
          }
          checked++;
        }
      }
      if (b.cooldown > 0) {
        const recent = machine.stateLog
          .filter((id) => machine.states[id]?.isMove)
          .slice(-b.cooldown);
        if (recent.includes(b.stateId)) return 0;
      }
      return repeatWeight * b.weight;
    };
    let total = 0;
    for (const b of this.branches) total = Math.fround(total + weightOf(b));
    let r = rng.nextFloat(0, total);
    for (const b of this.branches) {
      r = Math.fround(r - weightOf(b));
      if (r <= 0) return b.stateId;
    }
    // float rounding edge: fall back to the last branch with positive weight
    for (let i = this.branches.length - 1; i >= 0; i--) {
      if (weightOf(this.branches[i]!) > 0) return this.branches[i]!.stateId;
    }
    throw new Error(`No valid state found in RandomBranchState ${this.id}`);
  }
}

export class ConditionalBranchState extends MonsterState {
  branches: { test: (c: Combat, m: MonsterInst) => boolean; stateId: string }[] = [];
  constructor(readonly id: string) {
    super();
  }
  override get shouldAppearInLogs(): boolean {
    return false;
  }
  override get isMove(): boolean {
    return false;
  }
  add(test: (c: Combat, m: MonsterInst) => boolean, stateId: string): this {
    this.branches.push({ test, stateId });
    return this;
  }
  getNextState(c: Combat, m: MonsterInst): string | null {
    for (const b of this.branches) if (b.test(c, m)) return b.stateId;
    return null;
  }
}

export class MonsterMachine {
  readonly states: Record<string, MonsterState> = {};
  current: MonsterState;
  performedFirstMove = false;
  stateLog: string[] = [];
  constructor(states: MonsterState[], readonly initialState: MonsterState) {
    for (const s of states) this.states[s.id] = s;
    this.current = initialState;
    if (initialState.shouldAppearInLogs) this.stateLog.push(initialState.id);
  }
  rollMove(c: Combat, m: MonsterInst, rng: Rng): MoveState {
    this.findNextMove(c, m, rng);
    if (!(this.current instanceof MoveState)) throw new Error(`${this.current.id} is not a valid move state`);
    return this.current;
  }
  private findNextMove(c: Combat, m: MonsterInst, rng: Rng): void {
    if (!this.current.canTransitionAway || (!this.performedFirstMove && this.current.isMove)) return;
    let logged: string | null = null;
    do {
      const nextId = this.current.getNextState(c, m, rng);
      if (nextId && !this.states[nextId]) throw new Error('no valid state found: ' + nextId);
      this.setState(nextId && this.states[nextId] ? this.states[nextId]! : this.initialState, c, m);
      if (logged === null && this.current.shouldAppearInLogs) logged = this.current.id;
    } while (!this.current.isMove);
    if (logged !== null) this.stateLog.push(logged);
  }
  private setState(s: MonsterState, c: Combat, m: MonsterInst): void {
    this.current.onExitState(c, m);
    this.current = s;
    this.current.onEnterState(c, m);
  }
  onMovePerformed(): void {
    this.performedFirstMove = true;
  }
}

// ---------------------------------------------------------------------------
// Logging
// ---------------------------------------------------------------------------

export interface LogEntry {
  k: string;
  p?: Record<string, string | number>;
  tone?: 'info' | 'player' | 'enemy' | 'turn' | 'good' | 'bad' | 'system';
}

// ---------------------------------------------------------------------------
// Combat
// ---------------------------------------------------------------------------

export interface DamageResult {
  target: Creature;
  blocked: number;
  unblocked: number;
  /** Total damage after modifiers and before block (DamageResult.TotalDamage). */
  totalDamage?: number;
  killed: boolean;
  wasBlockBroken: boolean;
}

export interface PlayCtx {
  c: Combat;
  card: CardInst;
  target: Creature | null;
  /** Energy X captured at play time (for X-cost cards). */
  xValue: number;
  def: CardDef;
}

export interface CostCtx {
  c: Combat;
  card: CardInst;
  cost: number;
}

export interface PlayCheckCtx {
  c: Combat;
  card: CardInst;
  target: Creature | null;
}

type Listener =
  | { kind: 'power'; def: PowerDef; inst: PowerInst; owner: Creature }
  | { kind: 'relic'; def: any; inst: RelicInst };

export class Combat {
  readonly run: RunLike;
  readonly rngs: RunRngSet;
  readonly player: PlayerState;
  readonly ui: CombatUi;
  readonly encounterName: string;
  readonly roomType: string;

  playerCreature: Creature;
  enemies: Creature[] = [];
  hand: CardInst[] = [];
  drawPile: CardInst[] = [];
  discardPile: CardInst[] = [];
  exhaustPile: CardInst[] = [];
  playPile: CardInst[] = [];

  energy = 0;
  maxEnergy = 3;
  turn = 1;
  playerTurnNumber = 1;
  side: Side = 'player';
  phase: 'starting' | 'player' | 'enemy' | 'over' = 'starting';
  isInProgress = false;
  won = false;
  lost = false;
  /** True when an enemy escaped mid-combat (Battleworn Dummy timeout). */
  escaped = false;
  /** Forced event combats: rewards are generated by the run layer from the event's definitions. */
  eventCombat = false;
  /** Override the reward gold for forced event combats (Fake Merchant: 300). */
  forcedGold: number | null = null;
  /** Extra rewards granted after a forced event combat (relic ids / special cards / potions). */
  forcedExtraRewards: { relicIds?: string[]; cardIds?: string[]; potionIds?: string[] } = {};
  /** True when the event's forced combat should still roll normal combat rewards (GenerateForcedCombatRewards). */
  forcedGenerateRewards = true;
  log: LogEntry[] = [];

  /** per-turn counters */
  cardsPlayedThisTurn = 0;
  /** Cards played manually this turn (auto-plays excluded; Pael's Eye / Brilliant Scarf). */
  manualCardsPlayedThisTurn = 0;
  attacksPlayedThisTurn = 0;
  skillsPlayedThisTurn = 0;
  cardsDiscardedThisTurn = 0;
  cardsExhaustedThisTurn = 0;
  /** Cards exhausted during the whole combat (Midnight, Ashen Strike, Pact's End). */
  cardsExhaustedThisCombat = 0;
  /** Cards drawn over the whole combat (Murder, Silent). */
  cardsDrawnThisCombat = 0;
  /** HP loss events (unblocked damage) used by Spite / Tear Asunder. */
  hpLossLog: { turn: number; target: Creature; amount: number }[] = [];
  /** Powered block gains from cards this turn (Unmovable). */
  cardBlockGainsThisTurn = 0;

  private nextCombatId = 0;
  private started = false;
  private snapshotOfDeck: CardInst[] | null = null;

  constructor(run: RunLike, opts: { encounterName: string; roomType: string; ui?: CombatUi }) {
    this.run = run;
    this.rngs = run.rngSet;
    this.player = run.player;
    this.encounterName = opts.encounterName;
    this.roomType = opts.roomType;
    this.ui = opts.ui ?? NULL_UI;
    const p = this.player;
    this.playerCreature = new Creature('player', p.hp, p.maxHp, true);
    this.playerCreature.combatId = this.nextCombatId++;
    this.maxEnergy = 3;
  }

  // ----- logging -----
  addLog(k: string, p?: Record<string, string | number>, tone?: LogEntry['tone']): void {
    this.log.push({ k, p, tone });
    if (this.log.length > 300) this.log.splice(0, this.log.length - 300);
  }

  // ----- listener iteration: player powers, player relics, enemy powers -----
  listeners(): Listener[] {
    const out: Listener[] = [];
    for (const inst of this.playerCreature.powers) out.push({ kind: 'power', def: getPowerDef(inst.defId), inst, owner: this.playerCreature });
    for (const r of this.player.relics) {
      const def = getRelicDef(r.defId);
      if (def) out.push({ kind: 'relic', def, inst: r });
    }
    for (const e of this.enemies) {
      if (!e.alive) continue;
      for (const inst of e.powers) out.push({ kind: 'power', def: getPowerDef(inst.defId), inst, owner: e });
    }
    return out;
  }

  hittableEnemies(): Creature[] {
    return this.enemies.filter((e) => e.alive && !e.reviving);
  }

  creatureName(cr: Creature): string {
    if (cr.isPlayer) return t('ui.you');
    return monsterName(cr);
  }

  // ----- combat setup -----
  addEnemy(monsterId: string, props: Record<string, any> = {}, slotName: string | null = null): Creature {
    const def = getMonsterDef(monsterId);
    const min = def.minHp(this.run.ascension);
    const max = def.maxHp(this.run.ascension);
    const asc = this.run.ascension;
    // Unique HP roll on the Niche stream (Creature.SetUniqueMonsterHpValue).
    const used = new Set<number>();
    for (const other of this.enemies) {
      if (other.monster && other.maxHp >= min && other.maxHp <= max) used.add(other.maxHp);
    }
    const range = max - min + 1;
    const available = range - used.size;
    const niche = this.rngs.niche;
    let hp: number;
    if (typeof props.fixedHp === 'number') {
      hp = props.fixedHp as number;
    } else if (available > 0) {
      const ordinal = niche.nextIntRange(0, available);
      let candidate = min;
      let ord = ordinal;
      let chosen: number | null = null;
      const sorted = [...used].sort((a, b) => a - b);
      for (const u of sorted) {
        const gap = u - candidate;
        if (ord < gap) {
          chosen = candidate + ord;
          break;
        }
        ord -= gap;
        candidate = u + 1;
      }
      hp = chosen ?? candidate + ord;
    } else {
      hp = niche.nextIntRange(min, max + 1);
    }
    void asc;
    const cr = new Creature('enemy', hp, hp, false);
    cr.combatId = this.nextCombatId++;
    cr.slotName = slotName;
    const coord = this.run.mapCoord;
    const rng = new Rng(
      this.rngs.seed + BigInt(coord.col + coord.row + this.run.actIndex + cr.combatId),
    );
    const inst: MonsterInst = {
      defId: monsterId,
      creature: cr,
      props: { ...props, ascension: this.run.ascension },
      machine: null,
      nextMove: null,
      spawnedThisTurn: false,
      rng,
      isPerformingMove: false,
    };
    cr.monster = inst;
    this.enemies.push(cr);
    return cr;
  }

  /** Summon a new enemy mid-combat (InfestedPower, IllusionPower, Fogmog). */
  async summonMonster(monsterId: string, props: Record<string, any> = {}, slotName: string | null = null): Promise<Creature> {
    const cr = this.addEnemy(monsterId, props, slotName);
    const m = cr.monster!;
    const def = getMonsterDef(monsterId);
    cr.powers = [];
    cr.block = 0;
    m.machine = def.generateMachine(m);
    m.nextMove = null;
    m.spawnedThisTurn = true;
    if (def.afterAddedToRoom) await def.afterAddedToRoom(this, m);
    for (const l of this.listeners()) {
      if (l.kind === 'relic' && l.def.afterCreatureAddedToCombat) {
        await l.def.afterCreatureAddedToCombat(this, l.inst, cr);
      }
    }
    this.addLog('log.enemySummon', { target: this.creatureName(cr) });
    return cr;
  }

  /** Force an enemy into a specific move next (CreatureCmd.Stun / Ceremonial Beast stun). */
  stunMonster(m: MonsterInst, stateId: string): void {
    const machine = m.machine;
    if (!machine) return;
    const state = machine.states[stateId];
    if (!state) return;
    machine.current = state;
    machine.stateLog.push(stateId);
    if (state instanceof MoveState) m.nextMove = state;
  }

  /** Start combat: shuffle deck into draw pile, set up monsters, run start-of-combat hooks, enter turn 1. */
  async start(): Promise<void> {
    if (this.started) return;
    this.started = true;
    this.phase = 'starting';
    this.isInProgress = true;
    const p = this.player;
    this.playerCreature.hp = p.hp;
    this.playerCreature.maxHp = p.maxHp;
    this.playerCreature.block = 0;
    this.playerCreature.powers = [];
    this.drawPile = p.deck.map((c) => cloneCardForCombat(c));
    for (const c of this.drawPile) c.pile = 'draw';
    unstableShuffle(this.drawPile, this.rngs.shuffle);
    // Imbued enchantment (Electric Shrymp): start at the bottom of the draw pile.
    const imbued = this.drawPile.filter((c) => c.enchant === 'imbued');
    if (imbued.length > 0) {
      this.drawPile = [...this.drawPile.filter((c) => c.enchant !== 'imbued'), ...imbued];
    }

    for (const e of this.enemies) {
      const def = getMonsterDef(e.monster!.defId);
      e.powers = [];
      e.block = 0;
      e.monster!.machine = def.generateMachine(e.monster!);
    }
    for (const e of [...this.enemies]) {
      const def = getMonsterDef(e.monster!.defId);
      if (def.afterAddedToRoom) await def.afterAddedToRoom(this, e.monster!);
    }
    for (const e of [...this.enemies]) {
      for (const l of this.listeners()) {
        if (l.kind === 'relic' && l.def.afterCreatureAddedToCombat) {
          await l.def.afterCreatureAddedToCombat(this, l.inst, e);
        }
      }
    }
    this.side = 'player';
    // Relic combat-start hooks
    for (const l of this.listeners()) {
      if (l.kind === 'relic' && l.def.onCombatStart) await l.def.onCombatStart(this, l.inst);
    }
    this.addLog('log.combatStart', {}, 'system');
    await this.startPlayerTurn();
  }

  private async startPlayerTurn(): Promise<void> {
    this.side = 'player';
    let bonusEnergy = 0;
    for (const l of this.listeners()) {
      if (l.kind === 'power' && l.def.modifyMaxEnergy) bonusEnergy += l.def.modifyMaxEnergy(this, l.inst);
      if (l.kind === 'relic' && l.def.modifyMaxEnergy) bonusEnergy += l.def.modifyMaxEnergy(this, l.inst);
    }
    this.energy = Math.max(0, this.maxEnergy + bonusEnergy);
    this.cardsPlayedThisTurn = 0;
    this.manualCardsPlayedThisTurn = 0;
    this.attacksPlayedThisTurn = 0;
    this.skillsPlayedThisTurn = 0;
    this.cardsDiscardedThisTurn = 0;
    this.cardsExhaustedThisTurn = 0;
    this.cardBlockGainsThisTurn = 0;
    for (const card of [...this.hand, ...this.drawPile, ...this.discardPile, ...this.exhaustPile, ...this.playPile]) {
      card.freeThisTurn = false;
      card.retainThisTurn = false;
      card.costModThisTurn = 0;
      card.costOverrideThisTurn = undefined;
    }
    // AfterEnergyReset (EnergyNextTurnPower / Pael's Tears).
    for (const l of this.listeners()) {
      if (l.kind === 'power' && l.def.afterEnergyReset) await l.def.afterEnergyReset(this, l.inst);
      if (l.kind === 'relic' && l.def.afterEnergyReset) await l.def.afterEnergyReset(this, l.inst);
    }
    // Enemies roll their next move at the start of the player's turn.
    for (const e of this.enemies) {
      if (!e.alive) continue;
      this.rollMonsterMove(e);
    }
    // Block clearing (skipped on the very first player turn).
    const isFirstTurn = this.playerTurnNumber === 1;
    if (!isFirstTurn) {
      const prevented = this.listeners().some(
        (l) => l.kind === 'power' && l.def.shouldClearBlock && l.owner === this.playerCreature && l.def.shouldClearBlock(this, l.inst, this.playerCreature),
      );
      if (!prevented) {
        const hadBlock = this.playerCreature.block > 0;
        this.playerCreature.block = 0;
        if (hadBlock) {
          for (const l of this.listeners()) {
            if (l.kind === 'power' && l.def.afterBlockCleared) await l.def.afterBlockCleared(this, l.inst, this.playerCreature);
          }
        }
      }
    }

    // BeforeHandDraw (HelloWorldPower / Pollinous Core).
    for (const l of this.listeners()) {
      if (l.kind === 'power' && l.def.beforeHandDraw) await l.def.beforeHandDraw(this, l.inst);
    }
    for (const l of this.listeners()) {
      if (l.kind === 'relic' && l.def.beforeHandDraw) await l.def.beforeHandDraw(this, l.inst);
    }
    // SetupPlayerTurn: draw 5 modified by hand-draw hooks (first turn: innates go on top).
    let drawCount = 5;
    const modifiedBy: any[] = [];
    for (const l of this.listeners()) {
      if (l.kind === 'power' && l.def.modifyHandDraw) {
        const before = drawCount;
        drawCount = l.def.modifyHandDraw(this, l.inst, drawCount);
        if (drawCount !== before) modifiedBy.push(l);
      }
      if (l.kind === 'relic' && l.def.modifyHandDraw) {
        const before = drawCount;
        drawCount = l.def.modifyHandDraw(this, l.inst, drawCount);
        if (drawCount !== before) modifiedBy.push(l);
      }
    }
    for (const l of modifiedBy) {
      if (l.kind === 'power' && l.def.afterModifyingHandDraw) await l.def.afterModifyingHandDraw(this, l.inst);
      if (l.kind === 'relic' && l.def.afterModifyingHandDraw) await l.def.afterModifyingHandDraw(this, l.inst);
    }
    drawCount = Math.max(0, drawCount);
    const handDrawModified = drawCount !== 5;
    if (this.playerTurnNumber === 1) {
      const innate = this.drawPile.filter((c) => cardHasKeyword(c, 'Innate'));
      for (const card of innate.reverse()) {
        const idx = this.drawPile.indexOf(card);
        if (idx >= 0) {
          this.drawPile.splice(idx, 1);
          this.drawPile.unshift(card);
        }
      }
    }
    // History Course: auto-play a copy of last turn's last Attack before drawing.
    if (this.playerTurnNumber > 1) {
      for (const l of this.listeners()) {
        if (l.kind === 'relic' && l.def.afterAutoPrePlay) await l.def.afterAutoPrePlay(this, l.inst);
        if (!this.isInProgress) return;
      }
    }
    await this.drawCards(drawCount, false);
    for (const l of this.listeners()) {
      if (l.kind === 'relic' && l.def.afterHandDraw) await l.def.afterHandDraw(this, l.inst);
    }
    if (handDrawModified) {
      for (const l of this.listeners()) {
        if (l.kind === 'power' && l.def.afterHandDraw) await l.def.afterHandDraw(this, l.inst);
        if (l.kind === 'relic' && l.def.afterHandDraw) await l.def.afterHandDraw(this, l.inst);
      }
    }

    // Imbued enchantment: auto-play the enchanted Skill on turn 1.
    if (this.playerTurnNumber === 1) {
      for (const card of [...this.hand]) {
        if (card.enchant !== 'imbued' || card.enchantDisabled) continue;
        card.enchantDisabled = true;
        await this.autoPlayCard(card);
        if (!this.isInProgress) return;
      }
    }
    // AfterPlayerTurnStart
    for (const l of this.listeners()) {
      if (l.kind === 'power' && l.def.afterPlayerTurnStart) await l.def.afterPlayerTurnStart(this, l.inst);
      if (l.kind === 'relic' && l.def.afterPlayerTurnStart) await l.def.afterPlayerTurnStart(this, l.inst);
    }
    // BeforeSideTurnStart(player) (Fake Happy Flower, Tormentous Collar).
    for (const l of this.listeners()) {
      if (l.kind === 'relic' && l.def.beforeSideTurnStart) await l.def.beforeSideTurnStart(this, l.inst, 'player', [this.playerCreature]);
    }
    // AfterSideTurnStart(player)
    await this.callHook('afterSideTurnStart', 'player', [this.playerCreature]);

    this.phase = 'player';
    this.addLog('log.turnStart', { turn: this.turn }, 'turn');
    this.checkWin();
  }

  rollMonsterMove(enemy: Creature): void {
    const m = enemy.monster!;
    if (!m.machine) return;
    m.nextMove = m.machine.rollMove(this, m, this.rngs.monsterAi);
  }

  // ----- turn end -----
  async endTurn(): Promise<void> {
    if (this.phase !== 'player' || !this.isInProgress) return;
    // Pael's Eye (ShouldTakeExtraTurnEarly): end of turn arrives with no cards played; exhaust the
    // hand and immediately take another player turn without the enemy acting.
    const extraEarly = this.listeners().some(
      (l) => l.kind === 'relic' && l.def.shouldTakeExtraTurnEarly && l.def.shouldTakeExtraTurnEarly(this, l.inst),
    );
    if (extraEarly) {
      for (const card of [...this.hand]) await this.exhaustCard(card, false);
      for (const l of this.listeners()) {
        if (l.kind === 'relic' && l.def.afterTakingExtraTurn) l.def.afterTakingExtraTurn(this, l.inst);
      }
      this.addLog('log.turnStart', { turn: this.turn + 1 }, 'turn');
      this.turn++;
      this.playerTurnNumber++;
      if (this.playerCreature.hp <= 0) return;
      await this.startPlayerTurn();
      return;
    }
    await this.callHook('beforeSideTurnEnd', 'player', [this.playerCreature]);
    this.phase = 'enemy';
    // Auto post-play phase: cards that replay themselves from exhaust (Howl from Beyond etc.) hook here.
    for (const l of this.listeners()) {
      if (l.kind === 'power' && l.def.afterAutoPostPlay) await l.def.afterAutoPostPlay(this, l.inst);
    }
    for (const card of [...this.exhaustPile]) {
      if (!this.isInProgress) break;
      if (card.pile !== 'exhaust') continue;
      const def = getCardDef(card.defId);
      if (def.onAutoPostPlay) await def.onAutoPostPlay(this, card);
    }
    if (this.checkWin()) return;

    // Ethereal cards exhaust; hand flush. HexPower makes ALL the player's cards Ethereal.
    const hexed = this.playerCreature.hasPower('hex');
    for (const card of this.hand.filter((c) => hexed || cardHasKeyword(c, 'Ethereal'))) {
      await this.exhaustCard(card, true);
    }
    if (this.checkWin()) return;
    // End-of-turn in-hand card effects (Infection etc.), mirroring Hook.BeforeSideTurnEnd.
    for (const card of [...this.hand]) {
      if (!this.isInProgress || this.playerCreature.hp <= 0) break;
      const def = getCardDef(card.defId);
      if (def.onTurnEndInHand && card.pile === 'hand') await def.onTurnEndInHand(this, card);
    }
    if (this.checkWin()) return;
    const flushAllowed = !this.listeners().some(
      (l) => (l.kind === 'power' || l.kind === 'relic') && l.def.shouldFlush && !l.def.shouldFlush(this, l.inst),
    );
    const toDiscard = flushAllowed ? this.hand.filter((c) => !cardHasKeyword(c, 'Retain') && !c.retainThisTurn) : [];
    for (const card of toDiscard) {
      await this.discardCard(card);
    }
    await this.callHook('afterSideTurnEnd', 'player', [this.playerCreature]);
    if (this.checkWin()) return;

    // ---- enemy side turn ----
    this.side = 'enemy';
    const enemies = this.enemies.filter((e) => e.alive);
    // Enemy block clears at the start of the enemy turn (unless Barricade-like effect).
    for (const e of enemies) {
      const prevented = this.listeners().some(
        (l) => l.kind === 'power' && l.def.shouldClearBlock && l.owner === e && l.def.shouldClearBlock(this, l.inst, e),
      );
      if (!prevented) {
        const hadBlock = e.block > 0;
        e.block = 0;
        if (hadBlock) {
          for (const l of this.listeners()) {
            if (l.kind === 'power' && l.def.afterBlockCleared && l.owner === e) await l.def.afterBlockCleared(this, l.inst, e);
          }
        }
      }
    }
    await this.callHook('afterSideTurnStart', 'enemy', enemies);
    if (this.checkWin()) return;

    for (const enemy of [...this.enemies]) {
      if (!enemy.alive) {
        // Dead creatures stay in combat when their death was prevented (Test Subject revives by performing
        // RESPAWN_MOVE while at 0 HP, mirroring ExecuteEnemyTurn's ShouldCreatureBeRemovedFromCombatAfterDeath).
        if (!(enemy.reviving && enemy.monster?.defId === 'test_subject')) continue;
      }
      const m = enemy.monster!;
      if ((m.stunnedTurns ?? 0) > 0) {
        m.stunnedTurns = (m.stunnedTurns ?? 1) - 1;
        continue;
      }
      if (m.spawnedThisTurn) continue;
      if (!m.nextMove) continue;
      m.isPerformingMove = true;
      try {
        await m.nextMove.perform(this, m, [this.playerCreature]);
        m.machine?.onMovePerformed();
      } finally {
        m.isPerformingMove = false;
      }
      if (this.playerCreature.hp <= 0 || !this.isInProgress) break;
    }
    if (this.checkWin()) return;

    // IllusionPower: dead illusions revive at the end of the enemy side's turn.
    for (const e of this.enemies) {
      if (e.reviving && !e.alive) {
        // Test Subject revives by acting (RESPAWN_MOVE), never through the generic end-of-turn revive.
        if (e.monster?.defId === 'test_subject') continue;
        e.reviving = false;
        if (e.monster?.defId.startsWith('decimillipede')) {
          // ReattachPower.DoReattach: heals 25 HP instead of returning at full health.
          e.hp = Math.min(e.maxHp, 25);
        } else {
          e.hp = e.maxHp;
          const m = e.monster!;
          const def = getMonsterDef(m.defId);
          if (!m.machine) m.machine = def.generateMachine(m);
        }
        this.addLog('log.damage', { target: this.creatureName(e), amount: 0, hp: e.hp, maxHp: e.maxHp }, 'info');
      }
    }
    const aliveEnemies = this.enemies.filter((e) => e.alive);
    for (const e of aliveEnemies) e.monster!.spawnedThisTurn = false;
    await this.callHook('afterSideTurnEnd', 'enemy', aliveEnemies);
    for (const e of aliveEnemies) {
      if (!e.alive || !this.isInProgress) continue;
      const def = getMonsterDef(e.monster!.defId);
      if (def.afterEnemyTurnEnd) await def.afterEnemyTurnEnd(this, e.monster!);
    }
    this.checkWin();
    if (!this.isInProgress) return;

    // back to player
    this.turn++;
    this.playerTurnNumber++;
    await this.startPlayerTurn();
  }

  checkWin(): boolean {
    if (!this.isInProgress) return true;
    if (this.playerCreature.hp <= 0) {
      this.isInProgress = false;
      this.lost = true;
      this.won = false;
      this.phase = 'over';
      this.addLog('log.defeat', {}, 'bad');
      return true;
    }
    if (!this.enemies.some((e) => e.alive || e.reviving)) {
      this.isInProgress = false;
      this.won = true;
      this.lost = false;
      this.phase = 'over';
      this.addLog('log.victory', {}, 'good');
      return true;
    }
    return false;
  }

  // ----- playing cards -----
  canAfford(card: CardInst): boolean {
    const cost = this.effectiveCost(card);
    return cost === -1 || this.energy >= cost;
  }

  effectiveCost(card: CardInst): number {
    const def = getCardDef(card.defId);
    let cost = card.costOverrideCombat ?? card.cost;
    // Tezcatara's Ember: the enchanted card costs 0.
    if (card.enchant === 'tezcat_ember' && card.cost !== -1) cost = 0;
    if (card.freeThisTurn || card.freeThisCombat) return 0;
    if (card.costOverrideThisTurn !== undefined) cost = card.costOverrideThisTurn;
    if (card.costModThisTurn) cost = Math.max(0, cost + card.costModThisTurn);
    if (card.costModCombat) cost = Math.max(0, cost + card.costModCombat);
    if (def.costFor) cost = def.costFor({ c: this, card, cost });
    for (const l of this.listeners()) {
      if (l.kind === 'power' && l.def.modifyEnergyCost) {
        const r = l.def.modifyEnergyCost(this, l.inst, card, cost);
        if (r !== null && r !== undefined) cost = r;
      } else if (l.kind === 'relic' && l.def.modifyEnergyCost) {
        const r = l.def.modifyEnergyCost(this, l.inst, card, cost);
        if (r !== null && r !== undefined) cost = r;
      }
    }
    return cost;
  }

  /** Effective cost capped by the player's lowest costOverrideCombat (reduceOnly overrides, Enlightenment+). */
  capCostOverride(card: CardInst, value: number): void {
    card.costOverrideCombat = card.costOverrideCombat === undefined ? value : Math.min(card.costOverrideCombat, value);
  }

  canPlayCard(card: CardInst, target: Creature | null): string | null {
    if (this.phase !== 'player' || !this.isInProgress) return 'reason.notYourTurn';
    if (card.pile !== 'hand') return 'reason.notInHand';
    const def = getCardDef(card.defId);
    if (cardHasKeyword(card, 'Unplayable')) return 'reason.unplayable';
    // Enthralled: while it sits in hand, every other card must wait until it is played.
    if (card.defId !== 'enthralled' && this.hand.some((h) => h.defId === 'enthralled')) return 'reason.enthralled';
    // Normality: cannot play more than 3 cards this turn while it is in hand.
    if (card.defId !== 'normality' && this.cardsPlayedThisTurn >= 3 && this.hand.some((h) => h.defId === 'normality')) {
      return 'reason.normality';
    }
    for (const l of this.listeners()) {
      if (l.kind === 'power' && l.owner === this.playerCreature && l.def.canPlay) {
        const ok = l.def.canPlay(this, l.inst, card);
        if (ok) return ok;
      }
    }
    // Velvet Choker: at most 6 cards may be started each turn.
    if (this.cardsPlayedThisTurn >= 6 && this.player.relics.some((r) => r.defId === 'velvet_choker')) {
      return 'reason.velvetChoker';
    }
    if (def.canPlay) {
      const r = def.canPlay({ c: this, card, target });
      if (r) return r;
    }
    if (!this.canAfford(card)) return 'reason.notEnoughEnergy';
    if (cardTargetType(card) === 'AnyEnemy') {
      if (!target || !this.enemies.includes(target) || !target.alive) return 'reason.needsTarget';
    }
    return null;
  }

  /** Play a card from hand. Target must be resolved by the caller for AnyEnemy cards. */
  async playCard(card: CardInst, target: Creature | null = null): Promise<boolean> {
    const reason = this.canPlayCard(card, target);
    if (reason) {
      this.addLog('log.cannotPlay', { reason: t(reason) }, 'bad');
      return false;
    }
    const def = getCardDef(card.defId);
    this.hand.splice(this.hand.indexOf(card), 1);
    card.pile = 'play';
    this.playPile.push(card);

    const cost = card.cost === -1 ? -1 : Math.max(0, this.effectiveCost(card));
    let xValue = 0;
    let spent = 0;
    if (cost === -1) {
      xValue = this.energy;
      spent = this.energy;
      this.energy = 0;
    } else {
      spent = Math.min(cost, this.energy);
      this.energy -= spent;
      xValue = spent;
    }
    void spent;

    // Sown enchantment (Sapphire Seed): the first play each combat gains 1 energy, then disables.
    if (card.enchant === 'sown' && !card.enchantDisabled) {
      card.enchantDisabled = true;
      await Cmd.gainEnergy(this, 1);
    }

    const play = { card, target, player: this.playerCreature, playIndex: 0, isAutoPlay: false };
    this.manualCardsPlayedThisTurn++;
    await this.callHook('beforeCardPlayed', play);
    let extraPlays = 0;
    for (const l of this.listeners()) {
      if (l.kind === 'power' && l.def.modifyCardPlayCount) extraPlays += l.def.modifyCardPlayCount(this, l.inst, card);
      if (l.kind === 'relic' && l.def.modifyCardPlayCount) extraPlays += l.def.modifyCardPlayCount(this, l.inst, card);
    }
    for (const l of this.listeners()) {
      if (l.kind === 'power' && l.def.afterModifyingCardPlayCount) await l.def.afterModifyingCardPlayCount(this, l.inst, card);
      if (l.kind === 'relic' && l.def.afterModifyingCardPlayCount) await l.def.afterModifyingCardPlayCount(this, l.inst, card);
    }
    // Glam enchantment (Silken Tress): played one extra time, then disabled.
    if (card.enchant === 'glam' && !card.enchantDisabled) extraPlays += 1;
    // Spiral enchantment (Spiraling Whirlpool): every play is repeated once.
    if (card.enchant === 'spiral') extraPlays += 1;
    if (def.play) {
      for (let rep = 0; rep <= extraPlays; rep++) {
        if (rep > 0 && this.checkWin()) break;
        await def.play({ c: this, card, target, xValue, def });
        if (this.playerCreature.hp <= 0 || !this.isInProgress) break;
      }
    }
    // Enchantment OnPlay (after the card effect, before AfterCardPlayed hooks).
    if (this.playerCreature.hp > 0 && this.isInProgress) {
      if (card.enchant === 'swift' && !card.enchantDisabled) {
        card.enchantDisabled = true;
        await this.drawCards(card.enchantMag ?? 1, false);
      } else if (card.enchant === 'goopy') {
        card.enchantMag = (card.enchantMag ?? 1) + 1;
      } else if (card.enchant === 'corrupted') {
        // Corrupted (Symbiote): lose 2 HP when the enchanted Attack is played.
        await Cmd.loseHp(this, this.playerCreature, 2, card);
      }
      if (card.enchant === 'vigorous') card.enchantDisabled = true;
    }
    if (this.playerCreature.hp > 0) {
      this.cardsPlayedThisTurn++;
      if (def.type === 'Attack') this.attacksPlayedThisTurn++;
      if (def.type === 'Skill') this.skillsPlayedThisTurn++;
      await this.callHook('afterCardPlayed', play);
    }
    if (card.enchant === 'glam') card.enchantDisabled = true;
    card.costModThisTurn = 0;

    // Result pile (with Corruption-style overrides)
    if (card.pile === 'play') {
      this.playPile.splice(this.playPile.indexOf(card), 1);
      let dest: PileType =
        def.type === 'Power'
          ? 'none'
          : cardHasKeyword(card, 'Exhaust') || card.exhaustOnNextPlay || card.enchant === 'goopy'
            ? 'exhaust'
            : 'discard';
      for (const l of this.listeners()) {
        if (l.kind === 'power' && l.def.modifyPlayResultPile) {
          const r = l.def.modifyPlayResultPile(this, l.inst, card, dest);
          if (r) dest = r as PileType;
        }
      }
      if (dest === 'none') {
        card.pile = 'none';
      } else if (dest === 'exhaust') {
        card.exhaustOnNextPlay = false;
        card.pile = 'exhaust';
        this.exhaustPile.push(card);
        await this.onCardExhausted(card, false);
      } else if (dest === 'hand') {
        card.pile = 'hand';
        if (this.hand.length < 10) this.hand.push(card);
        else {
          card.pile = 'discard';
          this.discardPile.push(card);
        }
      } else if (dest === 'draw') {
        // ReboundPower: the played card goes to the top of the draw pile instead of the discard pile.
        card.pile = 'draw';
        this.drawPile.unshift(card);
      } else {
        card.pile = 'discard';
        this.discardPile.push(card);
      }
    }
    this.checkWin();
    return true;
  }

  // ----- hooks -----
  async callHook(
    name: 'afterSideTurnStart' | 'afterSideTurnEnd' | 'beforeSideTurnEnd' | 'beforeCardPlayed' | 'afterCardPlayed',
    a: any,
    b?: any,
  ): Promise<void> {
    for (const l of this.listeners()) {
      const fn = (l.def as any)[name];
      if (!fn) continue;
      if (l.kind === 'power') await fn.call(l.def, this, l.inst, a, b);
      else await fn.call(l.def, this, l.inst, a, b);
    }
  }

  async onCardExhausted(card: CardInst, causedByEthereal: boolean): Promise<void> {
    this.cardsExhaustedThisTurn++;
    this.cardsExhaustedThisCombat++;
    this.addLog('log.exhaust', { card: cardDisplayName(card) });
    for (const l of this.listeners()) {
      if (l.kind === 'power' && l.def.afterCardExhausted) await l.def.afterCardExhausted(this, l.inst, card, causedByEthereal);
      if (l.kind === 'relic' && l.def.afterCardExhausted) await l.def.afterCardExhausted(this, l.inst, card, causedByEthereal);
    }
    const def = getCardDef(card.defId);
    if (def.onExhaust) await def.onExhaust(this, card);
  }

  /** Reset/apply cost deltas on hand cards (Expect a Fight) and similar helpers. */
  addCardCostThisTurn(card: CardInst, delta: number): void {
    card.costModThisTurn = (card.costModThisTurn ?? 0) + delta;
  }

  playerLostHpThisTurn(): boolean {
    return this.hpLossLog.some((e) => e.turn === this.turn && e.target === this.playerCreature && e.amount > 0);
  }

  playerHpLossCountThisCombat(): number {
    return this.hpLossLog.filter((e) => e.target === this.playerCreature && e.amount > 0).length;
  }

  /** Choose a random playable card from the character pool for combat generation. */
  generateRandomCombatCard(filter: (def: CardDef) => boolean, upgraded = false): CardInst | null {
    const pool = allCards().filter(
      (d) =>
        (d.rarity === 'Common' || d.rarity === 'Uncommon' || d.rarity === 'Rare') &&
        !d.multiplayerOnly &&
        d.canBeGeneratedInCombat !== false &&
        filter(d),
    );
    const def = this.rngs.combatCardGeneration.nextItem(pool);
    if (!def) return null;
    return makeCard(def.id, upgraded);
  }

  /** Copy an existing combat card into a pile (Music Box), optionally granting extra keywords. */
  generateCardCopy(src: CardInst, pile: PileType, extraKeywords: CardKeyword[] = []): CardInst {
    const copy: CardInst = {
      ...src,
      uid: allocUid(),
      masterUid: undefined,
      pile,
      runtime: { ...(src.runtime ?? {}) },
      enchantDisabled: false,
      extraKeywords: [...(src.extraKeywords ?? []), ...extraKeywords],
      freeThisTurn: false,
      retainThisTurn: false,
      costModThisTurn: 0,
      exhaustOnNextPlay: false,
    };
    if (pile === 'hand' && this.hand.length >= 10) {
      copy.pile = 'discard';
      this.discardPile.push(copy);
    } else if (pile === 'draw') {
      this.drawPile.unshift(copy);
    } else if (pile === 'hand') this.hand.push(copy);
    else if (pile === 'discard') this.discardPile.push(copy);
    else if (pile === 'exhaust') this.exhaustPile.push(copy);
    else if (pile === 'play') this.playPile.push(copy);
    return copy;
  }

  /** Lose max HP (Brightest Flame). Mirrors CreatureCmd.LoseMaxHp. */
  async loseMaxHp(target: Creature, amount: number, card: CardInst | null = null): Promise<void> {
    const newMax = Math.max(1, target.maxHp - Math.trunc(amount));
    if (newMax < target.hp) {
      await this.damage([target], target.hp - newMax, VP.Unblockable | VP.Unpowered | (card ? VP.Move : 0), card ? this.playerCreature : null, card);
    }
    target.maxHp = newMax;
    if (target.isPlayer) {
      this.player.maxHp = newMax;
      this.player.hp = Math.min(this.player.hp, newMax);
    }
  }

  /** Generic stun (CreatureCmd.Stun): the monster skips its next enemy turn. */
  stunCreature(target: Creature): void {
    const m = target.monster;
    if (!m) return;
    m.stunnedTurns = (m.stunnedTurns ?? 0) + 1;
  }

  addGeneratedCardToHand(card: CardInst): CardInst {
    card.pile = 'hand';
    if (this.hand.length >= 10) {
      card.pile = 'discard';
      this.discardPile.push(card);
    } else this.hand.push(card);
    return card;
  }

  /** Auto-play a card without paying its energy cost (Hellraiser / Havoc / Stampede / Howl). */
  async autoPlayCard(card: CardInst, opts: { forceExhaust?: boolean } = {}): Promise<boolean> {
    if (!this.isInProgress || !card || card.pile === 'none' || card.pile === 'play') return false;
    const def = getCardDef(card.defId);
    if (this.cardsPlayedThisTurn >= 6 && this.player.relics.some((r) => r.defId === 'velvet_choker')) return false;
    removeFromPile(this, card);
    let target: Creature | null = null;
    if (cardTargetType(card) === 'AnyEnemy') {
      const es = this.hittableEnemies();
      if (es.length === 0) {
        card.pile = 'discard';
        this.discardPile.push(card);
        return false;
      }
      target = this.rngs.combatTargets.nextItem(es)!;
    }
    card.pile = 'play';
    this.playPile.push(card);
    const play = { card, target, player: this.playerCreature, playIndex: 0, isAutoPlay: true };
    await this.callHook('beforeCardPlayed', play);
    if (def.play) await def.play({ c: this, card, target, xValue: 0, def });
    if (this.playerCreature.hp > 0 && this.isInProgress) {
      this.cardsPlayedThisTurn++;
      if (def.type === 'Attack') this.attacksPlayedThisTurn++;
      if (def.type === 'Skill') this.skillsPlayedThisTurn++;
      await this.callHook('afterCardPlayed', play);
    }
    if (card.pile === 'play') {
      this.playPile.splice(this.playPile.indexOf(card), 1);
      if (def.type === 'Power') {
        card.pile = 'none';
      } else if (opts.forceExhaust || cardHasKeyword(card, 'Exhaust') || card.exhaustOnNextPlay || card.enchant === 'goopy') {
        card.exhaustOnNextPlay = false;
        card.pile = 'exhaust';
        this.exhaustPile.push(card);
        await this.onCardExhausted(card, false);
      } else {
        card.pile = 'discard';
        this.discardPile.push(card);
      }
    }
    this.checkWin();
    return true;
  }

  /** Auto-play the top card(s) of the draw pile (Havoc / Cascade). */
  async autoPlayTopOfDraw(count: number, forceExhaust = false): Promise<void> {
    for (let i = 0; i < count; i++) {
      if (!this.isInProgress) break;
      if (this.drawPile.length === 0 && this.discardPile.length > 0) await this.shuffleDiscardIntoDraw();
      const card = this.drawPile[0];
      if (!card) break;
      const ok = await this.autoPlayCard(card, { forceExhaust });
      if (!ok) break;
    }
  }

  /** Upgrade a card instance in combat (Aggression, etc.). */
  upgradeCardInCombat(card: CardInst): void {
    upgradeCardInstance(card);
  }

  /** CreatureCmd.Escape: remove an enemy from combat without resolving a death. */
  escapeEnemy(target: Creature): void {
    const idx = this.enemies.indexOf(target);
    if (idx < 0) return;
    this.enemies.splice(idx, 1);
    target.hp = 0;
    target.block = 0;
    target.powers = [];
    this.escaped = true;
    this.addLog('log.enemyFled', { target: this.creatureName(target) }, 'info');
    this.checkWin();
  }

  // ----- damage -----
  /** Modified damage amount (additive then multiplicative), as Hook.ModifyDamage. */
  calcDamage(target: Creature, dealer: Creature | null, base: number, props: number, card: CardInst | null): number {
    let amount = base;
    // Enchantment damage hooks run before every listener (Hook.ModifyDamage).
    if (card && (props & (VP.Move | VP.Unpowered)) === VP.Move) {
      if (card.enchant === 'tezcat_ember') amount += 3;
      if (card.enchant === 'instinct') amount *= 2;
      if (card.enchant === 'sharp') amount += card.enchantMag ?? 1;
      if (card.enchant === 'vigorous' && !card.enchantDisabled) amount += card.enchantMag ?? 1;
      if (card.enchant === 'corrupted') amount *= 1.5;
    }
    for (const l of this.listeners()) {
      if (l.kind === 'power' && l.def.modifyDamageAdditive) {
        amount += l.def.modifyDamageAdditive(this, l.inst, target, amount, props, dealer, card);
      } else if (l.kind === 'relic' && l.def.modifyDamageAdditive) {
        amount += l.def.modifyDamageAdditive(this, l.inst, target, amount, props, dealer, card);
      }
    }
    for (const l of this.listeners()) {
      if (l.kind === 'power' && l.def.modifyDamageMultiplicative) {
        amount *= l.def.modifyDamageMultiplicative(this, l.inst, target, amount, props, dealer, card);
      } else if (l.kind === 'relic' && l.def.modifyDamageMultiplicative) {
        amount *= l.def.modifyDamageMultiplicative(this, l.inst, target, amount, props, dealer, card);
      }
    }
    for (const l of this.listeners()) {
      if (l.kind === 'power' && l.def.modifyDamageCap) {
        amount = Math.min(amount, l.def.modifyDamageCap(this, l.inst, target, amount, props, dealer, card));
      }
    }
    return amount;
  }

  /** Preview shown on cards / intents: calcDamage without randomness. */
  previewDamage(target: Creature, dealer: Creature | null, base: number, props: number, card: CardInst | null): number {
    return Math.trunc(this.calcDamage(target, dealer, base, props, card));
  }

  /**
   * Damage resolution for one hit on a list of targets (CreatureCmd.Damage).
   * All targets are processed, then after-damage hooks run, then deaths resolve.
   */
  async damage(targets: Creature[], baseAmount: number, props: number, dealer: Creature | null, card: CardInst | null): Promise<DamageResult[]> {
    if (dealer && !dealer.alive) return [];
    const results: DamageResult[] = [];
    const deadOnes: DamageResult[] = [];
    for (const target of targets) {
      if (!target.alive) continue;
      const modified = this.calcDamage(target, dealer, baseAmount, props, card);
      const blockOwner = target;
      const canBlock = (props & VP.Unblockable) === 0;
      const blockBefore = blockOwner.block;
      const blockedRaw = canBlock ? Math.min(blockBefore, modified) : 0;
      const blockedInt = Math.trunc(blockedRaw);
      blockOwner.block = blockBefore - blockedInt;
      const remaining = Math.max(modified - blockedRaw, 0);
      let lossRaw = remaining;
      if (lossRaw >= 1) {
        for (const l of this.listeners()) {
          if (l.kind === 'power' && l.def.modifyHpLost) {
            const r = l.def.modifyHpLost(this, l.inst, target, lossRaw, props, dealer);
            if (r !== undefined && r !== null) lossRaw = Math.min(lossRaw, r);
          } else if (l.kind === 'relic' && l.def.modifyHpLost) {
            // The Boot replaces the amount outright (raising small powered hits to 5).
            const r = l.def.modifyHpLost(this, l.inst, target, lossRaw, props, dealer);
            if (r !== undefined && r !== null) lossRaw = r;
          }
        }
      }
      const loss = Math.trunc(Math.min(Math.max(lossRaw, 0), 999999999));
      const hpBefore = target.hp;
      target.hp = Math.max(hpBefore - loss, 0);
      const wasBlockBroken = blockBefore <= blockedRaw && blockedRaw > 0;
      const res: DamageResult = {
        target,
        blocked: blockedInt,
        unblocked: loss,
        totalDamage: blockedRaw + lossRaw,
        killed: target.hp <= 0 && hpBefore > 0,
        wasBlockBroken,
      };
      results.push(res);
      if (loss > 0) {
        this.hpLossLog.push({ turn: this.turn, target, amount: loss });
        this.addLog(
          'log.damage',
          { target: this.creatureName(target), amount: loss, hp: target.hp, maxHp: target.maxHp },
          target.isPlayer ? 'bad' : 'info',
        );
      } else if (blockedInt > 0) {
        this.addLog('log.blocked', { target: this.creatureName(target), amount: blockedInt }, 'info');
      }
    }
    // After-damage hooks
    for (const res of results) {
      if (res.wasBlockBroken) {
        for (const l of this.listeners()) {
          if (l.kind === 'power' && l.def.afterBlockBroken) await l.def.afterBlockBroken(this, l.inst, res.target, dealer);
          else if (l.kind === 'relic' && l.def.afterBlockBroken) await l.def.afterBlockBroken(this, l.inst, res.target, dealer);
        }
      }
      for (const l of this.listeners()) {
        if (l.kind === 'power' && l.def.afterDamageGiven) await l.def.afterDamageGiven(this, l.inst, dealer, res, props, res.target, card);
        else if (l.kind === 'relic' && l.def.afterDamageGiven) await l.def.afterDamageGiven(this, l.inst, dealer, res, props, res.target, card);
      }
      if (res.killed) {
        deadOnes.push(res);
        continue;
      }
      for (const l of this.listeners()) {
        if (l.kind === 'power' && l.def.afterDamageReceived) await l.def.afterDamageReceived(this, l.inst, res.target, res, props, dealer, card);
        else if (l.kind === 'relic' && l.def.afterDamageReceived) await l.def.afterDamageReceived(this, l.inst, res.target, res, props, dealer, card);
      }
    }
    for (const res of deadOnes) await this.resolveDeath(res.target, res, card);
    if (dealer) {
      for (const l of [...this.listeners()]) {
        if (l.kind === 'power' && l.def.afterDamageDealt && l.owner === dealer) {
          await l.def.afterDamageDealt(this, l.inst, dealer, props);
        }
      }
    }
    return results;
  }

  private async resolveDeath(target: Creature, res: DamageResult, _card: CardInst | null): Promise<void> {
    // Death prevention hooks must read target.powers directly: the owner is already at 0 HP,
    // so listeners() would skip its powers.
    for (const p of [...target.powers]) {
      const def = getPowerDef(p.defId);
      if (def.preventDeath && def.preventDeath(this, p)) {
        res.killed = false;
        return;
      }
    }
    if (target.isPlayer) {
      this.addLog('log.playerDied', {}, 'bad');
      return;
    }
    const deadDefId = target.monster?.defId;
    const deadWasMinion = target.powers.some((p) => p.defId === 'minion');
    let revived = false;
    this.addLog('log.enemyDied', { target: this.creatureName(target) }, 'good');
    // Owner is at 0 HP so `listeners()` skips its powers; fire the dead creature's own powers directly.
    for (const p of [...target.powers]) {
      const def = getPowerDef(p.defId);
      if (def.afterDeath) await def.afterDeath(this, p, res);
      if ((p.defId === 'illusion' || p.defId === 'reattach') && this.enemies.includes(target) && target.reviving) {
        revived = true;
      }
    }
    if (revived) {
      target.block = 0;
      return;
    }
    target.powers = [];
    target.block = 0;
    // Notify surviving enemies that an ally died (RavenousPower / Queen's AfterDeath).
    for (const other of [...this.enemies]) {
      if (other === target || !other.alive) continue;
      for (const pw of [...other.powers]) {
        const pd = getPowerDef(pw.defId);
        if (pd.afterAllyDied) await pd.afterAllyDied(this, pw, target);
      }
      const om = other.monster;
      if (om) {
        const md = getMonsterDef(om.defId);
        if (md.afterAllyDied) await md.afterAllyDied(this, om, target);
      }
    }
    // Any-death notifications on every living creature's powers (Hex, Dampen casters).
    for (const other of [this.playerCreature, ...this.enemies]) {
      if (other === target || !other.alive) continue;
      for (const pw of [...other.powers]) {
        const pd = getPowerDef(pw.defId);
        if (pd.afterAnyDeath) await pd.afterAnyDeath(this, pw, target);
      }
    }
    // Minions abandon combat when their leader dies (no non-minion enemy left alive).
    const leaderAlive = this.enemies.some(
      (e) => e !== target && e.alive && !e.reviving && !e.hasPower('minion'),
    );
    if (!deadWasMinion && !leaderAlive) {
      for (const e of [...this.enemies]) {
        if (e !== target && (e.hasPower('minion') || e.monster?.defId === 'eye_with_teeth')) {
          e.hp = 0;
          e.reviving = false;
          e.powers = [];
          e.block = 0;
        }
      }
    }
    void deadDefId;
  }

  // ----- powers -----
  async applyPower(target: Creature, powerId: string, amount: number, applier: Creature | null, card: CardInst | null = null): Promise<void> {
    if (!target.alive) return;
    const def = getPowerDef(powerId);
    // ArtifactPower: negate the next visible debuff and consume one stack.
    if (def.type === 'Debuff' && amount > 0) {
      const art = target.getPower('artifact');
      if (art) {
        art.amount -= 1;
        if (art.amount <= 0) target.powers.splice(target.powers.indexOf(art), 1);
        this.addLog('log.applyPower', {
          target: this.creatureName(target),
          power: t(`power.${def.id}`),
          amount: 0,
        });
        return;
      }
    }
    let p = target.getPower(powerId);
    if (!p) {
      p = { defId: powerId, amount: 0, owner: target, applier, justApplied: true };
      target.powers.push(p);
    }
    let newAmount = def.stack === 'single' ? (amount > 0 ? 1 : 0) : p.amount + amount;
    if (!def.allowNegative && newAmount < 0) newAmount = 0;
    p.amount = newAmount;
    if (p.amount <= 0 && !def.allowNegative) {
      target.powers.splice(target.powers.indexOf(p), 1);
      return;
    }
    this.addLog('log.applyPower', {
      target: this.creatureName(target),
      power: t(`power.${def.id}`),
      amount: p.amount,
    });
    if (p.justApplied && def.afterApplied) {
      p.justApplied = false;
      await def.afterApplied(this, p, applier, card);
    }
    for (const l of this.listeners()) {
      if (l.kind === 'power' && l.def.afterPowerApplied) {
        await l.def.afterPowerApplied(this, l.inst, target, powerId, amount, applier);
      }
    }
    void applier;
    void card;
  }

  /** PowerCmd.TickDownDuration: reduce by 1, remove at 0. */
  tickDownDuration(p: PowerInst): void {
    if (p.data?.skipTick) {
      p.data.skipTick = false;
      return;
    }
    p.amount -= 1;
    if (p.amount <= 0) {
      const owner = p.owner;
      owner.powers.splice(owner.powers.indexOf(p), 1);
    }
  }

  removePower(p: PowerInst): void {
    const owner = p.owner;
    const idx = owner.powers.indexOf(p);
    if (idx >= 0) owner.powers.splice(idx, 1);
  }

  // ----- block / heal -----
  async gainBlock(target: Creature, baseAmount: number, props: number, card: CardInst | null): Promise<number> {
    if (!target.alive) return 0;
    let amount = baseAmount;
    // Goopy enchantment: + (magnitude - 1) block.
    if (card && card.enchant === 'goopy' && target.isPlayer) amount += (card.enchantMag ?? 1) - 1;
    // Nimble enchantment (Fresnel Lens): + magnitude block.
    if (card && card.enchant === 'nimble' && target.isPlayer) amount += card.enchantMag ?? 1;
    for (const l of this.listeners()) {
      if (l.kind === 'power' && l.def.modifyBlockAdditive) {
        amount += l.def.modifyBlockAdditive(this, l.inst, target, amount, props, card);
      } else if (l.kind === 'relic' && l.def.modifyBlockAdditive) {
        amount += l.def.modifyBlockAdditive(this, l.inst, target, amount, props, card);
      }
    }
    for (const l of this.listeners()) {
      if (l.kind === 'power' && l.def.modifyBlockMultiplicative) {
        amount *= l.def.modifyBlockMultiplicative(this, l.inst, target, amount, props, card);
      } else if (l.kind === 'relic' && l.def.modifyBlockMultiplicative) {
        amount *= l.def.modifyBlockMultiplicative(this, l.inst, target, amount, props, card);
      }
    }
    const gained = Math.trunc(amount);
    if (gained <= 0) {
      // Still notify? C# calls AfterBlockGained with amount even if <= 0; Juggernaut ignores <= 0.
      return 0;
    }
    target.block = Math.max(0, target.block + gained);
    if (card && target.isPlayer && (props & VP.Move) === VP.Move) this.cardBlockGainsThisTurn++;
    this.addLog('log.gainBlock', { target: this.creatureName(target), amount: gained }, 'info');
    for (const l of this.listeners()) {
      if (l.kind === 'power' && l.def.afterBlockGained) await l.def.afterBlockGained(this, l.inst, target, gained, props, card);
      if (l.kind === 'relic' && l.def.afterBlockGained) await l.def.afterBlockGained(this, l.inst, target, gained, props, card);
    }
    return gained;
  }

  async heal(target: Creature, amount: number): Promise<void> {
    if (!target.alive) return;
    const before = target.hp;
    target.hp = Math.min(target.maxHp, target.hp + Math.trunc(amount));
    if (target.hp > before) {
      this.addLog('log.heal', { target: this.creatureName(target), amount: target.hp - before }, 'good');
    }
  }

  // ----- card piles -----
  async drawCards(count: number, fromHandDraw = false): Promise<CardInst[]> {
    if (!this.isInProgress) return [];
    for (const l of this.listeners()) {
      if (l.kind === 'power' && l.def.shouldDraw) {
        if (!l.def.shouldDraw(this, l.inst, fromHandDraw)) return [];
      } else if (l.kind === 'relic' && l.def.shouldDraw) {
        if (!l.def.shouldDraw(this, l.inst, fromHandDraw)) return [];
      }
    }
    const drawn: CardInst[] = [];
    for (let i = 0; i < count; i++) {
      if (this.hand.length >= 10) break;
      if (!this.isInProgress) break;
      if (this.drawPile.length === 0 && this.discardPile.length > 0) await this.shuffleDiscardIntoDraw();
      const card = this.drawPile.shift();
      if (!card) break;
      this.hand.push(card);
      card.pile = 'hand';
      drawn.push(card);
      this.cardsDrawnThisCombat++;
      this.addLog('log.draw', { card: cardDisplayName(card) });
      // Slither enchantment: on draw, override this card's cost for the rest of the combat.
      if (card.enchant === 'slither') {
        card.costOverrideCombat = this.rngs.combatEnergyCosts.nextInt(4);
      }
      const drawnDef = getCardDef(card.defId);
      if (drawnDef.onDrawn) await drawnDef.onDrawn(this, card);
      for (const l of this.listeners()) {
        if (l.kind === 'power' && l.def.afterCardDrawn) await l.def.afterCardDrawn(this, l.inst, card, fromHandDraw);
      }
    }
    if (drawn.length > 0) this.addLog('log.drewCards', { n: drawn.length }, 'info');
    return drawn;
  }

  async shuffleDiscardIntoDraw(): Promise<void> {
    const combined = [...this.discardPile, ...this.drawPile];
    for (const card of combined) card.pile = 'draw';
    // stable sort by uid, then unstable shuffle (CardPileCmd.Shuffle)
    combined.sort((a, b) => a.uid - b.uid);
    unstableShuffle(combined, this.rngs.shuffle);
    // Perfect Fit enchantment: the enchanted card is put on top of the draw pile on every shuffle.
    const fitIdx = combined.findIndex((c) => c.enchant === 'perfect_fit');
    if (fitIdx > 0) {
      const [fit] = combined.splice(fitIdx, 1);
      combined.unshift(fit!);
    }
    this.discardPile = [];
    this.drawPile = combined;
    this.addLog('log.shuffle', { n: combined.length }, 'info');
    for (const l of this.listeners()) {
      if (l.kind === 'relic' && l.def.afterShuffle) await l.def.afterShuffle(this, l.inst);
    }
  }

  /** Draw from discard pile top to hand (e.g. Headbutt puts a card on top of draw pile). */
  async exhaustCard(card: CardInst, causedByEthereal = false): Promise<void> {
    if (card.pile === 'none' || card.pile === 'exhaust') return;
    removeFromPile(this, card);
    card.pile = 'exhaust';
    this.exhaustPile.push(card);
    await this.onCardExhausted(card, causedByEthereal);
  }

  async discardCard(card: CardInst): Promise<void> {
    if (card.pile !== 'hand') return;
    removeFromPile(this, card);
    card.pile = 'discard';
    this.discardPile.push(card);
    this.cardsDiscardedThisTurn++;
    for (const l of this.listeners()) {
      if (l.kind === 'power' && l.def.afterCardDiscarded) await l.def.afterCardDiscarded(this, l.inst, card);
      if (l.kind === 'relic' && l.def.afterCardDiscarded) await l.def.afterCardDiscarded(this, l.inst, card);
    }
    const def = getCardDef(card.defId);
    if (def.onDiscard) await def.onDiscard(this, card);
  }

  /** Generate a fresh card into a pile (CardPileCmd.Generate). */
  generateCard(defId: string, pile: PileType, opts: { upgraded?: boolean } = {}): CardInst {
    const card = makeCard(defId, opts.upgraded ?? false);
    card.pile = pile;
    if (pile === 'hand' && this.hand.length >= 10) {
      card.pile = 'discard';
      this.discardPile.push(card);
    } else if (pile === 'draw') this.drawPile.unshift(card);
    else if (pile === 'hand') this.hand.push(card);
    else if (pile === 'discard') this.discardPile.push(card);
    else if (pile === 'exhaust') this.exhaustPile.push(card);
    else if (pile === 'play') this.playPile.push(card);
    return card;
  }

  /** Insert a freshly generated card at a random position in the draw pile (CardPilePosition.Random). */
  insertRandomIntoDraw(card: CardInst): void {
    const pos = this.drawPile.length === 0 ? 0 : this.rngs.shuffle.nextIntRange(0, this.drawPile.length + 1);
    card.pile = 'draw';
    this.drawPile.splice(pos, 0, card);
  }

  /** Sum of Strike-tagged cards across all piles (PerfectedStrike). */
  countStrikeCards(): number {
    let n = 0;
    for (const pile of [this.hand, this.drawPile, this.discardPile, this.exhaustPile, this.playPile]) {
      for (const c of pile) if (cardHasTag(c, 'Strike')) n++;
    }
    return n;
  }

  addCardToDrawTop(card: CardInst): void {
    if (card.pile === 'discard') {
      this.discardPile.splice(this.discardPile.indexOf(card), 1);
    } else if (card.pile === 'draw') {
      this.drawPile.splice(this.drawPile.indexOf(card), 1);
    } else if (card.pile === 'exhaust') {
      this.exhaustPile.splice(this.exhaustPile.indexOf(card), 1);
    } else if (card.pile === 'hand') {
      this.hand.splice(this.hand.indexOf(card), 1);
    }
    card.pile = 'draw';
    this.drawPile.unshift(card);
  }
}

// ---------------------------------------------------------------------------
// Card helpers
// ---------------------------------------------------------------------------

export function cardKeywords(
  card: Pick<CardInst, 'defId' | 'upgraded'> & { enchant?: string; extraKeywords?: CardKeyword[] },
): CardKeyword[] {
  const def = getCardDef(card.defId);
  let kws = [...(def.keywords ?? [])];
  if (card.upgraded) {
    for (const k of def.upgradeAddKeywords ?? []) if (!kws.includes(k)) kws.push(k);
    if (def.upgradeRemoveKeywords?.length) kws = kws.filter((k) => !def.upgradeRemoveKeywords!.includes(k));
  }
  if (card.enchant === 'tezcat_ember' && !kws.includes('Eternal')) kws.push('Eternal');
  if (card.enchant === 'steady' && !kws.includes('Retain')) kws.push('Retain');
  if (card.enchant === 'souls_power') kws = kws.filter((k) => k !== 'Exhaust');
  for (const k of card.extraKeywords ?? []) if (!kws.includes(k)) kws.push(k);
  return kws;
}

export function cardHasKeyword(
  card: Pick<CardInst, 'defId' | 'upgraded'> & { enchant?: string; extraKeywords?: CardKeyword[] },
  kw: CardKeyword,
): boolean {
  return cardKeywords(card).includes(kw);
}

export function cardHasTag(card: CardInst, tag: string): boolean {
  const def = getCardDef(card.defId);
  return def.tags?.includes(tag as any) ?? false;
}

export function removeFromPile(c: Combat, card: CardInst): void {
  const pile =
    card.pile === 'hand'
      ? c.hand
      : card.pile === 'draw'
        ? c.drawPile
        : card.pile === 'discard'
          ? c.discardPile
          : card.pile === 'exhaust'
            ? c.exhaustPile
            : card.pile === 'play'
              ? c.playPile
              : null;
  if (!pile) return;
  const i = pile.indexOf(card);
  if (i >= 0) pile.splice(i, 1);
}

/** UnstableShuffle (ListExtensions.UnstableShuffle): one NextUnsignedLong on the parent stream + Fisher-Yates on a child. */
export function unstableShuffle<T>(list: T[], rng: Rng): T[] {
  const child = new Rng(rng.nextUnsignedLong());
  let n = list.length;
  while (n > 1) {
    n--;
    const j = child.nextIntRange(0, n + 1);
    const tmp = list[n]!;
    list[n] = list[j]!;
    list[j] = tmp;
  }
  return list;
}

/** Display name used inside log strings (uses i18n card names). */
export function cardDisplayName(card: CardInst): string {
  const base = t(`card.${card.defId}`);
  const level = card.upgradeLevel ?? (card.upgraded ? 1 : 0);
  return level > 0 ? `${base}+${level > 1 ? level : ''}` : base;
}

export function monsterName(cr: Creature): string {
  const defId = cr.monster?.defId;
  return defId ? t(`monster.${defId}`) : '???';
}

// ---------------------------------------------------------------------------
// Commands (thin wrappers mirroring sts2-sim Commands/*)
// ---------------------------------------------------------------------------

export interface AttackOpts {
  damage: number;
  attacker: Creature;
  card: CardInst | null;
  target?: Creature | null;
  /** All opponents of attacker. */
  all?: boolean;
  /** Random opponents (CombatTargets stream); hits may repeat on the same target. */
  random?: boolean;
  hits?: number;
  props?: number;
  /** X-cost hit count computed by caller. */
  alreadyModified?: boolean;
}

export const Cmd = {
  /** DamageCmd.Attack(...).FromCard(...).Targeting(...).Execute() */
  async attack(c: Combat, opts: AttackOpts): Promise<DamageResult[][]> {
    const props = opts.props ?? VP.Move;
    let hits = opts.hits ?? 1;
    if (opts.card && opts.attacker.side === 'player' && hits > 1) {
      for (const l of c.listeners()) {
        if (l.kind === 'relic' && l.def.modifyAttackHitCount) hits = l.def.modifyAttackHitCount(c, l.inst, opts.card, hits);
      }
    }
    const out: DamageResult[][] = [];
    const attacker = opts.attacker;
    if (!attacker.alive) return out;
    for (let h = 0; h < hits; h++) {
      if (!attacker.alive) break;
      if (opts.random) {
        const possible = (attacker.side === 'player' ? c.enemies : [c.playerCreature]).filter((e) => e.alive);
        if (possible.length === 0) break;
        const tgt = c.rngs.combatTargets.nextItem(possible)!;
        out.push(await c.damage([tgt], opts.damage, props, attacker, opts.card));
      } else if (opts.all) {
        const possible = attacker.side === 'player' ? c.hittableEnemies() : [c.playerCreature].filter((e) => e.alive);
        if (possible.length === 0) break;
        out.push(await c.damage(possible, opts.damage, props, attacker, opts.card));
      } else if (opts.target) {
        if (!opts.target.alive) break;
        out.push(await c.damage([opts.target], opts.damage, props, attacker, opts.card));
      } else {
        break;
      }
      if (c.isInProgress === false) break;
    }
    return out;
  },

  async damage(c: Combat, targets: Creature[], amount: number, props: number, dealer: Creature | null, card: CardInst | null): Promise<DamageResult[]> {
    return c.damage(targets, amount, props, dealer, card);
  },

  async gainBlock(c: Combat, target: Creature, amount: number, props: number, card: CardInst | null): Promise<number> {
    return c.gainBlock(target, amount, props, card);
  },

  async applyPower(c: Combat, target: Creature, powerId: string, amount: number, applier: Creature | null, card: CardInst | null = null): Promise<void> {
    return c.applyPower(target, powerId, amount, applier, card);
  },

  async draw(c: Combat, count: number): Promise<CardInst[]> {
    return c.drawCards(count, false);
  },

  async gainEnergy(c: Combat, n: number): Promise<void> {
    c.energy += n;
    c.addLog('log.gainEnergy', { n }, 'good');
  },

  async heal(c: Combat, target: Creature, amount: number): Promise<void> {
    return c.heal(target, amount);
  },

  async gainMaxHp(c: Combat, target: Creature, amount: number): Promise<void> {
    target.maxHp += amount;
    target.hp += amount;
    if (target.isPlayer) {
      c.player.maxHp += amount;
      c.player.hp = Math.min(c.player.maxHp, c.player.hp + amount);
    }
    c.addLog('log.gainMaxHp', { target: c.creatureName(target), amount }, 'good');
  },

  async exhaust(c: Combat, card: CardInst, causedByEthereal = false): Promise<void> {
    return c.exhaustCard(card, causedByEthereal);
  },

  /** Self-damage / HP loss bypassing block (CreatureCmd.Damage with Unblockable|Unpowered|Move). */
  async loseHp(c: Combat, target: Creature, amount: number, card: CardInst | null = null): Promise<void> {
    await c.damage([target], amount, VP.Unblockable | VP.Unpowered | VP.Move, card ? c.playerCreature : null, card);
  },

  /** Player hand card selection; returns null if cancelled. */
  async selectFromHand(c: Combat, purpose: string, cards: CardInst[]): Promise<CardInst | null> {
    if (cards.length === 0) return null;
    return c.ui.chooseCard(purpose, cards);
  },
};

export type { CardDef, Fx, TargetType, PowerDef, PowerType, CardType };
