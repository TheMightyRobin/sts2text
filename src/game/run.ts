/**
 * Run layer: seed, player, branching Act 1 map, rooms, rewards, rest sites, shops.
 *
 * Fidelity notes (alpha):
 *  - RNG streams and seed hashing are bit-exact with the game.
 *  - The map generator is a simplified branching generator (not yet the verbatim StandardActMap).
 *  - Encounter/reward/shop tables only cover the ported alpha content subset.
 */

import { Rng } from '../core/rng';
import { getDeterministicHashCode } from '../core/hash';
import { PlayerRngSet, RunRngSet } from '../core/rng-set';
import {
  Combat,
  makeCard,
  type CardInst,
  type CombatUi,
  type PlayerState,
  type RelicInst,
  type RunLike,
  type PotionInst,
  Cmd,
  VP,
} from './combat';
import {
  allCards,
  allEncounters,
  getCardDef,
  getCharacterDef,
  getEncounterDef,
  getPotionDef,
  getRelicDef,
  type EncounterDef,
} from './registry';
import { POTION_POOL } from './content/potions';
import { RELIC_POOL } from './content/relics';
import { t } from '../i18n';

export type RoomType = 'monster' | 'elite' | 'boss' | 'rest' | 'shop' | 'treasure' | 'unknown';
export type MapNodeType = RoomType;

export interface MapNode {
  id: number;
  col: number;
  row: number;
  type: MapNodeType;
  children: number[];
  parents: number[];
  visited: boolean;
}

export interface MapData {
  nodes: MapNode[];
  rows: number[][];
  bossId: number;
  height: number;
  width: number;
}

export interface RewardState {
  gold: number;
  cardChoices: string[] | null;
  relicId: string | null;
  potionId: string | null;
  cardTaken: boolean;
  /** Gold and relic are auto-claimed as soon as the reward room opens. */
  goldTaken: boolean;
  relicTaken: boolean;
  /** The potion reward is opt-in: only true once the player takes it (`potion`). */
  potionTaken: boolean;
}

export interface ShopItem {
  kind: 'card' | 'relic' | 'potion';
  id: string;
  price: number;
  sold: boolean;
}

export interface ShopState {
  items: ShopItem[];
  removePrice: number;
  removeUsed: boolean;
}

export interface RestState {
  used: boolean;
}

export interface TreasureState {
  gold: number;
  relicId: string | null;
}

export type RoomState =
  | { type: 'combat'; combat: Combat; encounter: EncounterDef }
  | { type: 'reward'; reward: RewardState; roomType: RoomType }
  | { type: 'rest'; rest: RestState }
  | { type: 'shop'; shop: ShopState }
  | { type: 'treasure'; treasure: TreasureState }
  | { type: 'unknown'; gold: number }
  | { type: 'over'; won: boolean };

export interface RunLogEntry {
  k: string;
  p?: Record<string, string | number>;
}

const MAP_HEIGHT = 15; // rows 0..14, boss at row 15
const MAP_WIDTH = 7;
const MAP_PATHS = 6;

export class RunState implements RunLike {
  readonly seedString: string;
  readonly rngSet: RunRngSet;
  readonly playerRng: PlayerRngSet;
  readonly ascension: number;
  readonly player: PlayerState;
  actIndex = 0;
  mapCoord = { col: 3, row: 0 };
  readonly map: MapData;
  current: MapNode | null = null;
  floor = 0;
  room: RoomState | null = null;
  /** UI bridge injected by the shell so card-selection effects can prompt the player. */
  ui?: CombatUi;
  log: RunLogEntry[] = [];
  stats = { combatsWon: 0, turns: 0, cardsPlayed: 0, damageDealt: 0, elitesKilled: 0 };

  private constructor(seedString: string, ascension: number, characterId: string) {
    this.seedString = seedString;
    this.ascension = Math.max(0, Math.min(10, Math.trunc(ascension)));
    this.rngSet = new RunRngSet(seedString);
    this.playerRng = new PlayerRngSet(this.rngSet.seed);
    const ch = getCharacterDef(characterId);
    const deck: CardInst[] = ch.startingDeck.map((id) => makeCard(id, false));
    const relics: RelicInst[] = ch.startingRelics.map((id) => ({ defId: id, counter: 0 }));
    const maxHp = ch.startingHp;
    this.player = {
      characterId,
      hp: maxHp,
      maxHp,
      gold: ch.startingGold,
      deck,
      relics,
      potions: [null, null, null],
      maxPotionSlots: this.ascension >= 4 ? 2 : 3, // TightBelt (A4) removes one potion slot
    };
    this.map = generateMap(this.rngSet.seed);
  }

  static newRun(opts: { seed: string; ascension: number; characterId?: string }): RunState {
    const seed = opts.seed.trim() === '' ? randomSeedString() : opts.seed.trim();
    return new RunState(seed, opts.ascension, opts.characterId ?? 'ironclad');
  }

  addLog(k: string, p?: Record<string, string | number>): void {
    this.log.push({ k, p });
    if (this.log.length > 200) this.log.splice(0, this.log.length - 200);
  }

  get character() {
    return getCharacterDef(this.player.characterId);
  }

  /** Nodes reachable from the current position. */
  selectable(): MapNode[] {
    if (this.room && this.room.type !== 'over') return [];
    if (!this.current) return this.map.rows[0]!.map((id) => this.node(id));
    return this.current.children.map((id) => this.node(id));
  }

  node(id: number): MapNode {
    return this.map.nodes[id]!;
  }

  /** Enter a map node; returns the resulting room state. */
  enter(nodeId: number): RoomState {
    const node = this.node(nodeId);
    node.visited = true;
    this.current = node;
    this.mapCoord = { col: node.col, row: node.row };
    this.floor++;
    if (node.type === 'boss') {
      this.room = this.createCombatRoom('boss');
    } else if (node.type === 'monster' || node.type === 'elite') {
      this.room = this.createCombatRoom(node.type);
    } else if (node.type === 'rest') {
      this.room = { type: 'rest', rest: { used: false } };
    } else if (node.type === 'shop') {
      this.room = { type: 'shop', shop: this.createShop() };
    } else if (node.type === 'treasure') {
      this.room = { type: 'treasure', treasure: this.createTreasure() };
    } else {
      const gold = this.rngSet.upFront.nextIntRange(12, 26);
      this.player.gold += gold;
      this.room = { type: 'unknown', gold };
    }
    return this.room;
  }

  // -------------------------------------------------------------------------
  // Combat rooms
  // -------------------------------------------------------------------------
  private createCombatRoom(kind: 'monster' | 'elite' | 'boss', ui?: CombatUi): Extract<RoomState, { type: 'combat' }> {
    const enc = this.pickEncounter(kind);
    const combat = new Combat(this, { encounterName: enc.id, roomType: kind, ui: this.ui });
    const built = enc.build(this.rngSet.upFront);
    for (const m of built) combat.addEnemy(m.id, m.props ?? {}, m.slot ?? null);
    return { type: 'combat', combat, encounter: enc };
  }

  private pickEncounter(kind: 'monster' | 'elite' | 'boss'): EncounterDef {
    if (kind === 'monster') {
      const weakPool = allEncounters().filter((e) => e.kind === 'monster' && e.weak);
      const normalPool = allEncounters().filter((e) => e.kind === 'monster' && !e.weak);
      // Overgrowth.NumberOfWeakEncounters = 3: the first three monster fights are weak encounters.
      let monsterFights = 0;
      for (const n of this.map.nodes) if (n.visited && n.type === 'monster') monsterFights++;
      const pool = monsterFights < 3 ? weakPool : normalPool;
      return this.rngSet.upFront.nextItem(pool)!;
    }
    const pool = allEncounters().filter((e) => e.kind === kind);
    return this.rngSet.upFront.nextItem(pool)!;
  }

  /** Called when the combat ends in victory: sync HP, relic hooks, build rewards. */
  completeCombat(combat: Combat): void {
    const room = this.room;
    if (!room || room.type !== 'combat') return;
    this.player.hp = Math.max(0, combat.playerCreature.hp);
    this.player.maxHp = combat.playerCreature.maxHp;
    this.stats.combatsWon++;
    this.stats.turns += combat.turn;
    this.stats.cardsPlayed += combat.cardsPlayedThisTurn;
    // Relic onCombatEnd hooks
    for (const r of this.player.relics) {
      const def = getRelicDef(r.defId);
      if (def?.onCombatEnd) def.onCombatEnd(this, r, combat.won);
    }
    if (!combat.won) {
      this.room = { type: 'over', won: false };
      return;
    }
    if (combat.roomType === 'elite') this.stats.elitesKilled++;
    if (combat.roomType === 'boss') {
      this.room = { type: 'over', won: true };
      return;
    }
    this.room = { type: 'reward', reward: this.rollRewards(combat.roomType as 'monster' | 'elite'), roomType: combat.roomType as RoomType };
    this.claimRewardItems();
  }

  /**
   * Claim the automatic rewards (gold / relic) of the current reward room.
   * The potion reward is not automatic — the player picks it up with `claimRewardPotion()`.
   * Idempotent: each item is granted at most once.
   */
  claimRewardItems(): void {
    const room = this.room;
    if (!room || room.type !== 'reward') return;
    const r = room.reward;
    if (!r.goldTaken) {
      this.player.gold += r.gold;
      r.goldTaken = true;
    }
    if (r.relicId && !r.relicTaken) {
      this.addRelic(r.relicId);
      r.relicTaken = true;
    }
  }

  /** True when at least one potion slot (within maxPotionSlots) is empty. */
  hasFreePotionSlot(): boolean {
    return this.player.potions.some((p, i) => i < this.player.maxPotionSlots && p === null);
  }

  /**
   * Discard the potion in `slot`. Returns the removed potion id, or null when the slot
   * is empty or out of range.
   */
  discardPotion(slot: number): string | null {
    if (!Number.isInteger(slot) || slot < 0 || slot >= this.player.maxPotionSlots) return null;
    const potion = this.player.potions[slot];
    if (!potion) return null;
    this.player.potions[slot] = null;
    return potion.defId;
  }

  /**
   * Take the current reward room's potion.
   * - without a slot: fills the first free slot, or reports 'full' when every slot is used;
   * - with a slot: places it in that slot, discarding whatever potion was there.
   */
  claimRewardPotion(
    slot?: number,
  ):
    | { ok: true; replaced: string | null }
    | { ok: false; reason: 'noReward' | 'taken' | 'full' | 'invalidSlot' } {
    const room = this.room;
    if (!room || room.type !== 'reward') return { ok: false, reason: 'noReward' };
    const r = room.reward;
    const potionId = r.potionId;
    if (!potionId) return { ok: false, reason: 'noReward' };
    if (r.potionTaken) return { ok: false, reason: 'taken' };
    if (slot !== undefined) {
      if (!Number.isInteger(slot) || slot < 0 || slot >= this.player.maxPotionSlots) {
        return { ok: false, reason: 'invalidSlot' };
      }
      const replaced = this.player.potions[slot]?.defId ?? null;
      this.player.potions[slot] = { defId: potionId };
      r.potionTaken = true;
      return { ok: true, replaced };
    }
    if (!this.hasFreePotionSlot()) return { ok: false, reason: 'full' };
    const free = this.player.potions.findIndex((p, i) => i < this.player.maxPotionSlots && p === null);
    this.player.potions[free] = { defId: potionId };
    r.potionTaken = true;
    return { ok: true, replaced: null };
  }

  private rollRewards(roomType: 'monster' | 'elite'): RewardState {
    const rng = this.playerRng.rewards;
    const [min, max] = roomType === 'elite' ? [35, 45] : [10, 20];
    let gold = rng.nextIntRange(min, max + 1);
    if (this.ascension >= 3) gold = Math.round(gold * 0.75); // Poverty
    let relicId: string | null = null;
    if (roomType === 'elite') {
      const candidates = RELIC_POOL.filter((id) => !this.player.relics.some((r) => r.defId === id));
      if (candidates.length > 0) relicId = rng.nextItem(candidates)!;
      else gold += 30;
    }
    let potionId: string | null = null;
    const potionChance = roomType === 'elite' ? 1 : 0.4;
    if (rng.nextFloat() < potionChance) {
      potionId = rng.nextItem(POTION_POOL)!;
    }
    const cardChoices = this.rollCardReward('regular', rng).map((c) => c.id);
    return {
      gold,
      cardChoices,
      relicId,
      potionId,
      cardTaken: false,
      goldTaken: false,
      relicTaken: false,
      potionTaken: false,
    };
  }

  private rollCardReward(oddsType: 'regular' | 'elite' | 'shop' | 'boss', rng: Rng): CardDefLike[] {
    const picks: CardDefLike[] = [];
    const used = new Set<string>();
    for (let i = 0; i < 3; i++) {
      for (let attempt = 0; attempt < 30; attempt++) {
        const rarity = rollRarity(oddsType, rng, this.ascension);
        const pool = ironcladRewardPool(rarity).filter((c) => !used.has(c.id));
        if (pool.length === 0) continue;
        const c = rng.nextItem(pool)!;
        used.add(c.id);
        picks.push(c);
        break;
      }
    }
    return picks;
  }

  // -------------------------------------------------------------------------
  // Reward room actions
  // -------------------------------------------------------------------------
  takeRewardGold(): void {
    this.claimRewardItems();
  }

  addRelic(id: string): boolean {
    if (this.player.relics.some((r) => r.defId === id)) return false;
    this.player.relics.push({ defId: id, counter: 0 });
    return true;
  }

  addPotion(id: string): boolean {
    const slot = this.player.potions.findIndex((p, i) => i < this.player.maxPotionSlots && p === null);
    if (slot < 0) return false;
    this.player.potions[slot] = { defId: id };
    return true;
  }

  takeRewardCard(index: number): boolean {
    const room = this.room;
    if (!room || room.type !== 'reward' || room.reward.cardTaken) return false;
    const id = room.reward.cardChoices?.[index];
    if (!id) return false;
    this.player.deck.push(makeCard(id, false));
    room.reward.cardTaken = true;
    return true;
  }

  skipRewardCard(): void {
    const room = this.room;
    if (room && room.type === 'reward') room.reward.cardTaken = true;
  }

  /** Leave the current non-combat room (reward / rest / shop / treasure / unknown). */
  leaveRoom(): void {
    this.room = null;
  }

  // -------------------------------------------------------------------------
  // Rest site
  // -------------------------------------------------------------------------
  restHeal(): number {
    if (this.player.hp >= this.player.maxHp) return 0;
    const amount = Math.floor(this.player.maxHp * 0.3);
    const before = this.player.hp;
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + amount);
    return this.player.hp - before;
  }

  restUpgrade(cardUid: number): boolean {
    const card = this.player.deck.find((c) => c.uid === cardUid);
    if (!card || card.upgraded) return false;
    const def = getCardDef(card.defId);
    if (!def.upgrade) return false;
    card.upgraded = true;
    def.upgrade(card.vals);
    if (def.upgradeCost !== undefined) card.cost = def.upgradeCost;
    return true;
  }

  // -------------------------------------------------------------------------
  // Shop
  // -------------------------------------------------------------------------
  private createShop(): ShopState {
    const rng = this.playerRng.shops;
    const items: ShopItem[] = [];
    for (const c of this.rollCardReward('shop', rng)) {
      const price = c.rarity === 'Rare' ? 150 : c.rarity === 'Uncommon' ? 75 : 50;
      items.push({ kind: 'card', id: c.id, price, sold: false });
    }
    const relicCandidates = RELIC_POOL.filter((id) => !this.player.relics.some((r) => r.defId === id));
    if (relicCandidates.length > 0) {
      items.push({ kind: 'relic', id: rng.nextItem(relicCandidates)!, price: 150, sold: false });
    }
    items.push({ kind: 'potion', id: rng.nextItem(POTION_POOL)!, price: 50, sold: false });
    return { items, removePrice: 75, removeUsed: false };
  }

  buyItem(index: number): boolean {
    const room = this.room;
    if (!room || room.type !== 'shop') return false;
    const item = room.shop.items[index];
    if (!item || item.sold || this.player.gold < item.price) return false;
    if (item.kind === 'card') {
      this.player.deck.push(makeCard(item.id, false));
    } else if (item.kind === 'relic') {
      if (!this.addRelic(item.id)) return false;
    } else {
      if (!this.addPotion(item.id)) return false;
    }
    this.player.gold -= item.price;
    item.sold = true;
    return true;
  }

  removeCardAtShop(cardUid: number): boolean {
    const room = this.room;
    if (!room || room.type !== 'shop' || room.shop.removeUsed) return false;
    if (this.player.gold < room.shop.removePrice) return false;
    const idx = this.player.deck.findIndex((c) => c.uid === cardUid);
    if (idx < 0) return false;
    this.player.deck.splice(idx, 1);
    this.player.gold -= room.shop.removePrice;
    room.shop.removeUsed = true;
    return true;
  }

  // -------------------------------------------------------------------------
  // Treasure
  // -------------------------------------------------------------------------
  private createTreasure(): TreasureState {
    const rng = this.rngSet.treasureRoomRelics;
    const gold = 25;
    this.player.gold += gold;
    const candidates = RELIC_POOL.filter((id) => !this.player.relics.some((r) => r.defId === id));
    let relicId: string | null = null;
    if (candidates.length > 0) {
      relicId = rng.nextItem(candidates)!;
      this.addRelic(relicId);
    } else {
      this.player.gold += 30;
    }
    return { gold, relicId };
  }

  // -------------------------------------------------------------------------
  // Potions in combat
  // -------------------------------------------------------------------------
  async usePotion(combat: Combat, slot: number, targetIndex?: number): Promise<boolean> {
    const potion = this.player.potions[slot];
    if (!potion || !combat.isInProgress || combat.phase !== 'player') return false;
    const def = getPotionDef(potion.defId);
    let target = null;
    if (def.target === 'enemy') {
      const enemies = combat.hittableEnemies();
      target = enemies[targetIndex ?? 0] ?? null;
      if (!target) return false;
    } else if (def.target === 'self') {
      target = combat.playerCreature;
    }
    if (def.use) await def.use({ c: combat, target });
    this.player.potions[slot] = null;
    combat.addLog('log.usePotion', { potion: t(`potion.${def.id}`) });
    return true;
  }
}

interface CardDefLike {
  id: string;
  rarity: string;
}

// ---------------------------------------------------------------------------
// Card rarity odds (ported from Odds/CardRarityOdds.cs; without pity-offset drift)
// ---------------------------------------------------------------------------

export function rollRarity(type: 'regular' | 'elite' | 'shop' | 'boss', rng: Rng, ascension: number): 'Common' | 'Uncommon' | 'Rare' {
  const scarce = ascension >= 7; // Scarcity
  let rare: number;
  let uncommon: number;
  let common: number;
  if (type === 'regular') {
    common = scarce ? 0.615 : 0.6;
    rare = scarce ? 0.0149 : 0.03;
    uncommon = 1 - common - rare;
  } else if (type === 'elite') {
    common = scarce ? 0.549 : 0.5;
    rare = scarce ? 0.05 : 0.1;
    uncommon = 1 - common - rare;
  } else if (type === 'shop') {
    common = scarce ? 0.585 : 0.54;
    rare = scarce ? 0.045 : 0.09;
    uncommon = 1 - common - rare;
  } else {
    common = 0;
    uncommon = 0;
    rare = 1;
  }
  const r = rng.nextFloat();
  if (r < rare) return 'Rare';
  if (r < rare + uncommon) return 'Uncommon';
  return 'Common';
}

function ironcladRewardPool(rarity: string): CardDefLike[] {
  return allCards().filter(
    (c) => c.rarity === rarity && (c.rarity === 'Common' || c.rarity === 'Uncommon' || c.rarity === 'Rare') && !c.id.startsWith('slimed'),
  );
}

// ---------------------------------------------------------------------------
// Map generation (simplified branching generator — see fidelity note at top)
// ---------------------------------------------------------------------------

function randomSeedString(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 10; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

export function generateMap(runSeed: bigint): MapData {
  const rng = new Rng(runSeed, 'act_1_map');
  const nodes: MapNode[] = [];
  const grid = new Map<string, MapNode>();
  const key = (c: number, r: number) => `${c},${r}`;
  const getOrCreate = (col: number, row: number): MapNode => {
    const k = key(col, row);
    let n = grid.get(k);
    if (!n) {
      n = { id: nodes.length, col, row, type: 'monster', children: [], parents: [], visited: false };
      nodes.push(n);
      grid.set(k, n);
    }
    return n;
  };
  const addEdge = (a: MapNode, b: MapNode) => {
    if (!a.children.includes(b.id)) a.children.push(b.id);
    if (!b.parents.includes(a.id)) b.parents.push(a.id);
  };

  const start = getOrCreate(3, 0);
  const hasInvalidCrossover = (cur: MapNode, targetCol: number): boolean => {
    const delta = targetCol - cur.col;
    if (delta === 0) return false;
    const existing = grid.get(key(targetCol, cur.row));
    if (!existing) return false;
    for (const childId of existing.children) {
      const child = nodes[childId]!;
      const childDelta = child.col - existing.col;
      if (childDelta === -delta) return true;
    }
    return false;
  };

  for (let p = 0; p < MAP_PATHS; p++) {
    let cur = start;
    while (cur.row < MAP_HEIGHT - 1) {
      const left = Math.max(0, cur.col - 1);
      const right = Math.min(MAP_WIDTH - 1, cur.col + 1);
      const offsets = [-1, 0, 1];
      // StableShuffle: sort + unstable shuffle (children consume one NextUnsignedLong from map rng)
      const child = new Rng(rng.nextUnsignedLong());
      let n = offsets.length;
      while (n > 1) {
        n--;
        const j = child.nextIntRange(0, n + 1);
        const tmp = offsets[n]!;
        offsets[n] = offsets[j]!;
        offsets[j] = tmp;
      }
      let chosenCol = cur.col;
      for (const off of offsets) {
        const cand = off === -1 ? left : off === 0 ? cur.col : right;
        if (!hasInvalidCrossover(cur, cand)) {
          chosenCol = cand;
          break;
        }
      }
      const next = getOrCreate(chosenCol, cur.row + 1);
      addEdge(cur, next);
      cur = next;
    }
  }

  // Row-based lists
  const rows: number[][] = Array.from({ length: MAP_HEIGHT }, () => []);
  for (const n of nodes) rows[n.row]!.push(n.id);
  for (const r of rows) r.sort((a, b) => nodes[a]!.col - nodes[b]!.col);

  // Boss node
  const bossNode: MapNode = { id: nodes.length, col: 3, row: MAP_HEIGHT, type: 'boss', children: [], parents: [], visited: false };
  nodes.push(bossNode);
  rows.push([bossNode.id]);
  for (const id of rows[MAP_HEIGHT - 1]!) addEdge(nodes[id]!, bossNode);

  // Type assignment
  const counts = { elite: 0, rest: 0, shop: 0 };
  const fixType = (n: MapNode, t: MapNodeType) => {
    n.type = t;
  };
  for (const id of rows[0]!) fixType(nodes[id]!, 'monster');
  for (const id of rows[8]!) fixType(nodes[id]!, 'treasure');
  for (const id of rows[MAP_HEIGHT - 1]!) fixType(nodes[id]!, 'rest');
  counts.rest += rows[MAP_HEIGHT - 1]!.length;

  const parentHas = (n: MapNode, type: MapNodeType): boolean => n.parents.some((pid) => nodes[pid]!.type === type);
  for (let row = 1; row < MAP_HEIGHT - 1; row++) {
    if (row === 8) continue;
    for (const id of rows[row]!) {
      const n = nodes[id]!;
      const r = rng.nextFloat();
      let chosen: MapNodeType = 'monster';
      const canElite = row >= 6 && counts.elite < 3 && !parentHas(n, 'elite');
      const canRest = row >= 5 && counts.rest < 6 && !parentHas(n, 'rest');
      const canShop = counts.shop < 3 && !parentHas(n, 'shop');
      if (r < 0.15 && canElite) chosen = 'elite';
      else if (r < 0.27 && canRest) chosen = 'rest';
      else if (r < 0.36 && canShop) chosen = 'shop';
      else if (r < 0.6) chosen = 'unknown';
      else chosen = 'monster';
      n.type = chosen;
      if (chosen === 'elite') counts.elite++;
      if (chosen === 'rest') counts.rest++;
      if (chosen === 'shop') counts.shop++;
    }
  }
  // Guarantee at least one elite and one shop on the map.
  if (counts.elite === 0) {
    const cand = nodes.find((n) => n.row >= 6 && n.row < MAP_HEIGHT - 1 && n.type === 'monster');
    if (cand) {
      cand.type = 'elite';
      counts.elite++;
    }
  }
  if (counts.shop === 0) {
    const cand = nodes.find((n) => n.row >= 2 && n.row < MAP_HEIGHT - 1 && n.row !== 8 && n.type === 'monster');
    if (cand) {
      cand.type = 'shop';
      counts.shop++;
    }
  }

  return { nodes, rows, bossId: bossNode.id, height: MAP_HEIGHT, width: MAP_WIDTH };
}

/** Never used at runtime; keeps TS aware that hash helper is part of the seeding pipeline. */
export function seedHash(seed: string): bigint {
  return getDeterministicHashCode(seed);
}

export { getCardDef, getPotionDef, getRelicDef, VP, Cmd };
