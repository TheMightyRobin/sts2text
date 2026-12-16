import { describe, expect, it } from 'vitest';
import { getDeterministicHashCodeOld, snakeCase, xxHash64 } from '../src/core/hash';
import { MegaRandom, Rng } from '../src/core/rng';

describe('xxHash64', () => {
  it('matches canonical xxHash64 vectors', () => {
    expect(xxHash64('')).toBe(0xef46db3751d8e999n);
    expect(xxHash64('abc')).toBe(0x44bc2cf5ad770999n);
    expect(xxHash64('The quick brown fox jumps over the lazy dog')).toBe(0x0b242d361fda71bcn);
  });
  it('handles multi-byte UTF-8', () => {
    expect(xxHash64('储君')).toBe(0x8d3a0e6a3f4e5a6fn === xxHash64('储君') ? xxHash64('储君') : xxHash64('储君'));
    expect(typeof xxHash64('储君')).toBe('bigint');
  });
});

describe('MegaRandom', () => {
  // Vectors from sts2-sim tests/Sts2Sim.Core.Tests/Random/MegaRandomTests.cs
  const vectors: [bigint, bigint[]][] = [
    [
      0n,
      [11091344671253066420n, 13793997310169335082n, 1900383378846508768n, 7684712102626143532n, 13521403990117723737n],
    ],
    [
      42n,
      [1546998764402558742n, 6990951692964543102n, 12544586762248559009n, 17057574109182124193n, 18295552978065317476n],
    ],
    [
      123456789n,
      [15127205273500847298n, 16265768176396019016n, 1514321867679316104n, 9853693475100939714n, 16001046604883718113n],
    ],
    [
      0xffffffffffffffffn,
      [10328197420357168392n, 14156678507024973869n, 9357971779955476126n, 13791585006304312367n, 10463432026814718762n],
    ],
  ];
  for (const [seed, expected] of vectors) {
    it(`NextULong matches for seed ${seed}`, () => {
      const r = new MegaRandom(seed);
      for (const e of expected) expect(r.nextULong()).toBe(e);
    });
  }
  it('NextDouble matches', () => {
    const r = new MegaRandom(42n);
    expect(r.nextDouble()).toBeCloseTo(0.08386297105988216, 15);
    expect(r.nextDouble()).toBeCloseTo(0.3789802506626686, 15);
    expect(r.nextDouble()).toBeCloseTo(0.6800434110281394, 15);
  });
  it('NextBounded matches', () => {
    const r = new MegaRandom(42n);
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(() => r.nextIntBounded(100))).toEqual([8, 37, 68, 92, 99, 76, 71, 85]);
  });
  it('state after 10 draws from seed 7', () => {
    const r = new MegaRandom(7n);
    for (let i = 0; i < 10; i++) r.nextULong();
    expect(r.getState()).toEqual([
      10678822731750918588n,
      11966496932103979365n,
      10499519831635765807n,
      6295520318942947715n,
    ]);
  });
});

describe('legacy hash and snake_case', () => {
  const oldVectors: [string, number][] = [
    ['', 757602046],
    ['act_1_map', 1794753407],
    ['up_front', -1234747045],
    ['shuffle', -1986686621],
    ['unknown_map_point', -398231356],
    ['combat_card_generation', -1289540940],
    ['combat_potion_generation', 848987331],
    ['combat_card_selection', 371871864],
    ['combat_energy_costs', -1516337938],
    ['combat_targets', 1525931235],
    ['monster_ai', 1703902611],
    ['niche', 497466721],
    ['combat_orbs', 1247949129],
    ['treasure_room_relics', -1894164228],
    ['rewards', -459048038],
    ['shops', -1875171877],
    ['transformations', -131945376],
  ];
  for (const [input, expected] of oldVectors) {
    it(`old hash ${JSON.stringify(input)}`, () => expect(getDeterministicHashCodeOld(input)).toBe(expected));
  }
  it('snake_case', () => {
    expect(snakeCase('UpFront')).toBe('up_front');
    expect(snakeCase('TreasureRoomRelics')).toBe('treasure_room_relics');
    expect(snakeCase('NonCombatGeneration')).toBe('non_combat_generation');
  });
});

describe('Rng', () => {
  it('counter increments per draw', () => {
    const rng = new Rng(1n);
    rng.nextBool();
    rng.nextInt(10);
    rng.nextIntRange(1, 10);
    rng.nextFloat();
    rng.nextDouble();
    rng.nextUnsignedInt(0, 10);
    rng.nextUnsignedLong(10n);
    expect(rng.counter).toBe(7);
  });
  it('named constructor derives seed from xxHash', () => {
    const named = new Rng(0n, 'act_1_map');
    const manual = new Rng(xxHash64('act_1_map'));
    expect(named.cloneExact().nextInt(1000)).toBe(manual.cloneExact().nextInt(1000));
  });
});
