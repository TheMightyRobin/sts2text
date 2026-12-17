/**
 * Content registry: cards, powers, monsters, encounters, relics and potions register themselves here.
 * Keeps the engine free of direct imports from content modules (no circular imports).
 */

import type { CardDef, Fx, PowerDef, RelicDef } from './types';

export interface MonsterDef {
  id: string;
  minHp: (ascension: number) => number;
  maxHp: (ascension: number) => number;
  generateMachine: (m: any) => any;
  /** Called once when the monster enters combat (AfterAddedToRoom). */
  afterAddedToRoom?: (c: any, m: any) => Promise<void> | void;
  /** MonsterModel.AfterDeath: fired on surviving enemies when another enemy dies (Queen). */
  afterAllyDied?: (c: any, m: any, dead: any) => Promise<void> | void;
  /** Fired after each enemy side turn end for living monsters (time-limited dummies escape). */
  afterEnemyTurnEnd?: (c: any, m: any) => Promise<void> | void;
  /** Monster-level description fragments for the inspect view. */
  info?: Fx[];
}

export interface EncounterDef {
  id: string;
  nameKey: string;
  /** Which act this encounter belongs to (defaults to act 1 Overgrowth in the helper). */
  act?: 'overgrowth' | 'underdocks' | 'hive' | 'glory';
  /** weak encounters appear in the first NumberOfWeakEncounters fights of the act */
  weak: boolean;
  kind: 'monster' | 'elite' | 'boss';
  /** Build the list of monsters for this encounter using the encounter-creation RNG. */
  build: (rng: any) => { id: string; props?: Record<string, any>; slot?: string | null }[];
  /** optional fixed title override */
  titleKey?: string;
}

export interface PotionDef {
  id: string;
  rarity: 'Common' | 'Uncommon' | 'Rare' | 'Event';
  target: 'self' | 'enemy' | 'none';
  fx: Fx[];
  use?: (ctx: { c: any; card?: any; target?: any; xValue?: number }) => Promise<void> | void;
}

export interface CharacterDef {
  id: string;
  startingHp: number;
  startingGold: number;
  maxEnergy: number;
  startingDeck: string[];
  startingRelics: string[];
  cardPool: string[];
  color: string;
}

const cards = new Map<string, CardDef>();
const powers = new Map<string, PowerDef>();
const monsters = new Map<string, MonsterDef>();
const encounters = new Map<string, EncounterDef>();
const relics = new Map<string, RelicDef>();
const potions = new Map<string, PotionDef>();
const characters = new Map<string, CharacterDef>();

export function registerCard(def: CardDef): void {
  if (cards.has(def.id)) throw new Error(`duplicate card id ${def.id}`);
  cards.set(def.id, def);
}
export function registerPower(def: PowerDef): void {
  if (powers.has(def.id)) throw new Error(`duplicate power id ${def.id}`);
  powers.set(def.id, def);
}
export function registerMonster(def: MonsterDef): void {
  if (monsters.has(def.id)) throw new Error(`duplicate monster id ${def.id}`);
  monsters.set(def.id, def);
}
export function registerEncounter(def: EncounterDef): void {
  if (encounters.has(def.id)) throw new Error(`duplicate encounter id ${def.id}`);
  encounters.set(def.id, def);
}
export function registerRelic(def: RelicDef): void {
  if (relics.has(def.id)) throw new Error(`duplicate relic id ${def.id}`);
  relics.set(def.id, def);
}
export function registerPotion(def: PotionDef): void {
  if (potions.has(def.id)) throw new Error(`duplicate potion id ${def.id}`);
  potions.set(def.id, def);
}
export function registerCharacter(def: CharacterDef): void {
  if (characters.has(def.id)) throw new Error(`duplicate character id ${def.id}`);
  characters.set(def.id, def);
}

export function getCardDef(id: string): CardDef {
  const d = cards.get(id);
  if (!d) throw new Error(`unknown card definition: ${id}`);
  return d;
}
export function hasCardDef(id: string): boolean {
  return cards.has(id);
}
export function getPowerDef(id: string): PowerDef {
  const d = powers.get(id);
  if (!d) throw new Error(`unknown power definition: ${id}`);
  return d;
}
export function getMonsterDef(id: string): MonsterDef {
  const d = monsters.get(id);
  if (!d) throw new Error(`unknown monster definition: ${id}`);
  return d;
}
export function getEncounterDef(id: string): EncounterDef {
  const d = encounters.get(id);
  if (!d) throw new Error(`unknown encounter definition: ${id}`);
  return d;
}
export function getRelicDef(id: string): RelicDef | undefined {
  return relics.get(id);
}
export function getPotionDef(id: string): PotionDef {
  const d = potions.get(id);
  if (!d) throw new Error(`unknown potion definition: ${id}`);
  return d;
}
export function getCharacterDef(id: string): CharacterDef {
  const d = characters.get(id);
  if (!d) throw new Error(`unknown character definition: ${id}`);
  return d;
}
export function allCards(): CardDef[] {
  return [...cards.values()];
}
export function allMonsters(): MonsterDef[] {
  return [...monsters.values()];
}
export function allEncounters(): EncounterDef[] {
  return [...encounters.values()];
}
export function allRelics(): RelicDef[] {
  return [...relics.values()];
}
export function allPotions(): PotionDef[] {
  return [...potions.values()];
}
export function allCharacters(): CharacterDef[] {
  return [...characters.values()];
}
export function allPowers(): PowerDef[] {
  return [...powers.values()];
}
