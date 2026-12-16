/**
 * Run-level and player-level RNG stream sets, ported from
 * MegaCrit.Sts2.Core.Runs.RunRngSet / PlayerRngSet (via sts2-sim).
 *
 * Each stream is seeded with (rootSeed + xxHash64(snake_case(enumName))) and draws independently.
 */

import { getDeterministicHashCode, getDeterministicHashCodeOld, snakeCase } from './hash';
import { Rng } from './rng';

const MASK64 = 0xffffffffffffffffn;

export const RUN_RNG_TYPES = [
  'UpFront',
  'Shuffle',
  'UnknownMapPoint',
  'CombatCardGeneration',
  'CombatPotionGeneration',
  'CombatCardSelection',
  'CombatEnergyCosts',
  'CombatTargets',
  'MonsterAi',
  'Niche',
  'CombatOrbs',
  'TreasureRoomRelics',
] as const;
export type RunRngType = (typeof RUN_RNG_TYPES)[number];

export const PLAYER_RNG_TYPES = ['Rewards', 'Shops', 'Transformations', 'NonCombatGeneration'] as const;
export type PlayerRngType = (typeof PLAYER_RNG_TYPES)[number];

export class RunRngSet {
  readonly stringSeed: string;
  readonly seed: bigint;
  private readonly rngs: Record<RunRngType, Rng>;

  constructor(seed: string) {
    this.stringSeed = seed;
    if (seed.startsWith('old')) {
      // (uint)GetDeterministicHashCodeOld(seed.Substring(3)) — zero-extended to ulong
      this.seed = BigInt(getDeterministicHashCodeOld(seed.substring(3)) >>> 0);
    } else {
      this.seed = getDeterministicHashCode(seed);
    }
    const table = {} as Record<RunRngType, Rng>;
    for (const t of RUN_RNG_TYPES) {
      table[t] = new Rng((this.seed + getDeterministicHashCode(snakeCase(t))) & MASK64);
    }
    this.rngs = table;
  }

  get(type: RunRngType): Rng {
    return this.rngs[type];
  }
  get upFront(): Rng { return this.rngs.UpFront; }
  get shuffle(): Rng { return this.rngs.Shuffle; }
  get unknownMapPoint(): Rng { return this.rngs.UnknownMapPoint; }
  get combatCardGeneration(): Rng { return this.rngs.CombatCardGeneration; }
  get combatPotionGeneration(): Rng { return this.rngs.CombatPotionGeneration; }
  get combatCardSelection(): Rng { return this.rngs.CombatCardSelection; }
  get combatEnergyCosts(): Rng { return this.rngs.CombatEnergyCosts; }
  get combatTargets(): Rng { return this.rngs.CombatTargets; }
  get monsterAi(): Rng { return this.rngs.MonsterAi; }
  get niche(): Rng { return this.rngs.Niche; }
  get combatOrbGeneration(): Rng { return this.rngs.CombatOrbs; }
  get treasureRoomRelics(): Rng { return this.rngs.TreasureRoomRelics; }
}

export class PlayerRngSet {
  readonly seed: bigint;
  private readonly rngs: Record<PlayerRngType, Rng>;

  constructor(seed: bigint) {
    this.seed = seed & MASK64;
    const table = {} as Record<PlayerRngType, Rng>;
    for (const t of PLAYER_RNG_TYPES) {
      table[t] = new Rng((this.seed + getDeterministicHashCode(snakeCase(t))) & MASK64);
    }
    this.rngs = table;
  }

  get(type: PlayerRngType): Rng {
    return this.rngs[type];
  }
  get rewards(): Rng { return this.rngs.Rewards; }
  get shops(): Rng { return this.rngs.Shops; }
  get transformations(): Rng { return this.rngs.Transformations; }
  get nonCombatGeneration(): Rng { return this.rngs.NonCombatGeneration; }
}
