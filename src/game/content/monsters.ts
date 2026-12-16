/**
 * Monster definitions for Act 1 (Overgrowth) alpha slice.
 * Ported 1:1 from sts2-sim Models/Monsters/*.cs (HP ranges, ascension values, move state machines).
 */

import { registerMonster, registerEncounter, type EncounterDef } from '../registry';
import { Cmd, VP, MoveState, RandomBranchState, ConditionalBranchState, MonsterMachine, type Combat, type MonsterInst, type Creature, type MonsterState } from '../combat';
import type { Rng } from '../../core/rng';

const UNPOWERED = VP.Unpowered;

/** Ascension thresholds: ToughEnemies = 8, DeadlyEnemies = 9. */
function asc(a: number, level: 'tough' | 'deadly', ascValue: number, fallback: number): number {
  const need = level === 'tough' ? 8 : 9;
  return a >= need ? ascValue : fallback;
}

/** Monster attack helper: attacks all player-side targets (single player). */
async function monsterAttack(c: Combat, m: MonsterInst, damage: number, hits = 1): Promise<void> {
  await Cmd.attack(c, { damage, hits, attacker: m.creature, card: null, all: true });
}

// ---------------------------------------------------------------------------
// Slimes
// ---------------------------------------------------------------------------

registerMonster({
  id: 'leaf_slime_s',
  minHp: (a) => asc(a, 'tough', 12, 11),
  maxHp: (a) => asc(a, 'tough', 16, 15),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const tackleDmg = asc(a, 'deadly', 4, 3);
    const tackle = new MoveState('TACKLE_MOVE', async (c, mm) => monsterAttack(c, mm, tackleDmg), [{ kind: 'attack', damage: tackleDmg }]);
    const goop = new MoveState(
      'GOOP_MOVE',
      async (c) => {
        c.generateCard('slimed', 'discard');
        c.addLog('log.enemyAddsCard', { card: 'Slimed' });
      },
      [{ kind: 'status', count: 1 }],
    );
    const random = new RandomBranchState('RAND');
    random.add('TACKLE_MOVE', 'CannotRepeat', 1);
    random.add('GOOP_MOVE', 'CannotRepeat', 1);
    tackle.followUpId = 'RAND';
    goop.followUpId = 'RAND';
    void tackle;
    return new MonsterMachine([tackle, goop, random], random);
  },
});

registerMonster({
  id: 'twig_slime_s',
  minHp: (a) => asc(a, 'tough', 8, 7),
  maxHp: (a) => asc(a, 'tough', 12, 11),
  generateMachine(m: MonsterInst) {
    const tackleDmg = asc(m.props.ascension as number, 'deadly', 5, 4);
    const tackle = new MoveState('TACKLE_MOVE', async (c, mm) => monsterAttack(c, mm, tackleDmg), [{ kind: 'attack', damage: tackleDmg }]);
    tackle.followUpId = 'TACKLE_MOVE';
    return new MonsterMachine([tackle], tackle);
  },
});

registerMonster({
  id: 'leaf_slime_m',
  minHp: (a) => asc(a, 'tough', 33, 32),
  maxHp: (a) => asc(a, 'tough', 36, 35),
  generateMachine(m: MonsterInst) {
    const clumpDmg = asc(m.props.ascension as number, 'deadly', 9, 8);
    const clump = new MoveState('CLUMP_SHOT', async (c, mm) => monsterAttack(c, mm, clumpDmg), [{ kind: 'attack', damage: clumpDmg }]);
    const sticky = new MoveState(
      'STICKY_SHOT',
      async (c) => {
        for (let i = 0; i < 2; i++) c.generateCard('slimed', 'discard');
        c.addLog('log.enemyAddsCard', { card: 'Slimed', n: 2 });
      },
      [{ kind: 'status', count: 2 }],
    );
    sticky.followUpId = 'CLUMP_SHOT';
    clump.followUpId = 'STICKY_SHOT';
    return new MonsterMachine([clump, sticky], sticky);
  },
});

registerMonster({
  id: 'twig_slime_m',
  minHp: (a) => asc(a, 'tough', 27, 26),
  maxHp: (a) => asc(a, 'tough', 29, 28),
  generateMachine(m: MonsterInst) {
    const clumpDmg = asc(m.props.ascension as number, 'deadly', 12, 11);
    const pounce = new MoveState('POKEY_POUNCE_MOVE', async (c, mm) => monsterAttack(c, mm, clumpDmg), [{ kind: 'attack', damage: clumpDmg }]);
    const sticky = new MoveState(
      'STICKY_SHOT_MOVE',
      async (c) => {
        c.generateCard('slimed', 'discard');
        c.addLog('log.enemyAddsCard', { card: 'Slimed' });
      },
      [{ kind: 'status', count: 1 }],
    );
    const random = new RandomBranchState('RAND');
    random.add('POKEY_POUNCE_MOVE', 'CanRepeatXTimes', 1, { maxTimes: 2 });
    random.add('STICKY_SHOT_MOVE', 'CannotRepeat', 1);
    pounce.followUpId = 'RAND';
    sticky.followUpId = 'RAND';
    return new MonsterMachine([pounce, sticky, random], sticky);
  },
});

// ---------------------------------------------------------------------------
// Nibbit
// ---------------------------------------------------------------------------

registerMonster({
  id: 'nibbit',
  minHp: (a) => asc(a, 'tough', 44, 42),
  maxHp: (a) => asc(a, 'tough', 48, 46),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const buttDmg = asc(a, 'deadly', 13, 12);
    const sliceDmg = asc(a, 'deadly', 7, 6);
    const sliceBlock = asc(a, 'tough', 6, 5);
    const hissStr = asc(a, 'deadly', 3, 2);
    const butt = new MoveState('BUTT_MOVE', async (c, mm) => monsterAttack(c, mm, buttDmg), [{ kind: 'attack', damage: buttDmg }]);
    const slice = new MoveState(
      'SLICE_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, sliceDmg);
        await Cmd.gainBlock(c, mm.creature, sliceBlock, VP.Move, null);
      },
      [{ kind: 'attack', damage: sliceDmg }, { kind: 'defend' }],
    );
    const hiss = new MoveState(
      'HISS_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'strength', hissStr, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    const initial = new ConditionalBranchState('INIT_MOVE');
    if (m.props.isAlone) {
      initial.add(() => true, 'BUTT_MOVE');
    } else {
      initial.add((_c, mm) => !mm.props.isFront, 'HISS_MOVE');
      initial.add((_c, mm) => !!mm.props.isFront, 'SLICE_MOVE');
    }
    butt.followUpId = 'SLICE_MOVE';
    slice.followUpId = 'HISS_MOVE';
    hiss.followUpId = 'BUTT_MOVE';
    return new MonsterMachine([initial, butt, slice, hiss], initial);
  },
});

// ---------------------------------------------------------------------------
// Fuzzy Wurm Crawler
// ---------------------------------------------------------------------------

registerMonster({
  id: 'fuzzy_wurm_crawler',
  minHp: (a) => asc(a, 'tough', 58, 55),
  maxHp: (a) => asc(a, 'tough', 59, 57),
  generateMachine(m: MonsterInst) {
    const dmg = asc(m.props.ascension as number, 'deadly', 6, 4);
    const first = new MoveState('FIRST_ACID_GOOP', async (c, mm) => monsterAttack(c, mm, dmg), [{ kind: 'attack', damage: dmg }]);
    const goop = new MoveState('ACID_GOOP', async (c, mm) => monsterAttack(c, mm, dmg), [{ kind: 'attack', damage: dmg }]);
    const inhale = new MoveState(
      'INHALE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'strength', 7, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    first.followUpId = 'INHALE';
    inhale.followUpId = 'ACID_GOOP';
    goop.followUpId = 'FIRST_ACID_GOOP';
    return new MonsterMachine([first, goop, inhale], first);
  },
});

// ---------------------------------------------------------------------------
// Shrinker Beetle
// ---------------------------------------------------------------------------

registerMonster({
  id: 'shrinker_beetle',
  minHp: (a) => asc(a, 'tough', 40, 38),
  maxHp: (a) => asc(a, 'tough', 42, 40),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const chompDmg = asc(a, 'deadly', 8, 7);
    const stompDmg = asc(a, 'deadly', 14, 13);
    const shrink = new MoveState(
      'SHRINKER_MOVE',
      async (c, mm) => {
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'shrink', -1, mm.creature);
        }
      },
      [{ kind: 'strongDebuff' }],
    );
    const chomp = new MoveState('CHOMP_MOVE', async (c, mm) => monsterAttack(c, mm, chompDmg), [{ kind: 'attack', damage: chompDmg }]);
    const stomp = new MoveState('STOMP_MOVE', async (c, mm) => monsterAttack(c, mm, stompDmg), [{ kind: 'attack', damage: stompDmg }]);
    shrink.followUpId = 'CHOMP_MOVE';
    chomp.followUpId = 'STOMP_MOVE';
    stomp.followUpId = 'CHOMP_MOVE';
    return new MonsterMachine([shrink, chomp, stomp], shrink);
  },
});

// ---------------------------------------------------------------------------
// Mawler
// ---------------------------------------------------------------------------

registerMonster({
  id: 'mawler',
  minHp: (a) => asc(a, 'tough', 76, 72),
  maxHp: (a) => asc(a, 'tough', 76, 72),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const ripDmg = asc(a, 'deadly', 16, 14);
    const clawDmg = asc(a, 'deadly', 5, 4);
    const rip = new MoveState('RIP_AND_TEAR_MOVE', async (c, mm) => monsterAttack(c, mm, ripDmg), [{ kind: 'attack', damage: ripDmg }]);
    const roar = new MoveState(
      'ROAR_MOVE',
      async (c, mm) => {
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'vulnerable', 3, mm.creature);
        }
      },
      [{ kind: 'debuff' }],
    );
    const claw = new MoveState('CLAW_MOVE', async (c, mm) => monsterAttack(c, mm, clawDmg, 2), [{ kind: 'attack', damage: clawDmg, hits: 2 }]);
    const random = new RandomBranchState('RAND');
    random.add('RIP_AND_TEAR_MOVE', 'CannotRepeat', 1);
    random.add('ROAR_MOVE', 'UseOnlyOnce', 1);
    random.add('CLAW_MOVE', 'CannotRepeat', 1);
    rip.followUpId = 'RAND';
    roar.followUpId = 'RAND';
    claw.followUpId = 'RAND';
    return new MonsterMachine([rip, roar, claw, random], claw);
  },
});

// ---------------------------------------------------------------------------
// Flyconid
// ---------------------------------------------------------------------------

registerMonster({
  id: 'flyconid',
  minHp: (a) => asc(a, 'tough', 51, 47),
  maxHp: (a) => asc(a, 'tough', 53, 49),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const smashDmg = asc(a, 'deadly', 12, 11);
    const sporeDmg = asc(a, 'deadly', 9, 8);
    const vulnSpores = new MoveState(
      'VULNERABLE_SPORES_MOVE',
      async (c, mm) => {
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'vulnerable', 2, mm.creature);
        }
      },
      [{ kind: 'debuff' }],
    );
    const frailSpores = new MoveState(
      'FRAIL_SPORES_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, sporeDmg);
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'frail', 2, mm.creature);
        }
      },
      [{ kind: 'attack', damage: sporeDmg }, { kind: 'debuff' }],
    );
    const smash = new MoveState('SMASH_MOVE', async (c, mm) => monsterAttack(c, mm, smashDmg), [{ kind: 'attack', damage: smashDmg }]);
    const random = new RandomBranchState('RAND');
    random.add('VULNERABLE_SPORES_MOVE', 'CannotRepeat', 1, { cooldown: 3 });
    random.add('FRAIL_SPORES_MOVE', 'CannotRepeat', 1, { cooldown: 2 });
    random.add('SMASH_MOVE', 'CannotRepeat', 1);
    const initial = new RandomBranchState('INITIAL');
    initial.add('FRAIL_SPORES_MOVE', 'CannotRepeat', 1, { cooldown: 2 });
    initial.add('SMASH_MOVE', 'CannotRepeat', 1);
    for (const s of [vulnSpores, frailSpores, smash]) s.followUpId = 'RAND';
    return new MonsterMachine([vulnSpores, frailSpores, smash, random, initial], initial);
  },
});

// ---------------------------------------------------------------------------
// Encounters (Overgrowth weak / normal pools that only use implemented monsters)
// ---------------------------------------------------------------------------

const M = 'monster';

const enc = (id: string, weak: boolean, build: EncounterDef['build'], kind: EncounterDef['kind'] = M): EncounterDef => ({
  id,
  nameKey: `encounter.${id}`,
  weak,
  kind,
  build,
});

// Weak encounters (first NumberOfWeakEncounters fights use only these)
registerEncounter(enc('fuzzy_wurm_crawler', true, () => [{ id: 'fuzzy_wurm_crawler' }]));
registerEncounter(enc('shrinker_beetle', true, () => [{ id: 'shrinker_beetle' }]));
registerEncounter(enc('lone_nibbit', true, () => [{ id: 'nibbit', props: { isAlone: true } }]));
registerEncounter(
  enc('slimes_weak', true, (rng: Rng) => {
    const small = ['leaf_slime_s', 'twig_slime_s'];
    const a = rng.nextItem(small)!;
    small.splice(small.indexOf(a), 1);
    const b = rng.nextItem(small)!;
    const medium = rng.nextItem(['leaf_slime_m', 'twig_slime_m'])!;
    return [{ id: a }, { id: medium }, { id: b }];
  }),
);

// Normal encounters
registerEncounter(enc('nibbits', false, () => [{ id: 'nibbit', props: { isFront: true }, slot: 'front' }, { id: 'nibbit', slot: 'back' }]));
registerEncounter(enc('shrinker_beetle_and_fuzzy_wurm_crawler', false, () => [{ id: 'shrinker_beetle' }, { id: 'fuzzy_wurm_crawler' }]));
registerEncounter(
  enc('flyconid', false, (rng: Rng) => [{ id: rng.nextItem(['leaf_slime_m', 'twig_slime_m'])! }, { id: 'flyconid' }]),
);
registerEncounter(
  enc('slimes_normal', false, (rng: Rng) => {
    const leafFirst = rng.nextBool();
    return [
      { id: 'twig_slime_m' },
      { id: 'leaf_slime_m' },
      { id: leafFirst ? 'leaf_slime_s' : 'twig_slime_s' },
      { id: leafFirst ? 'twig_slime_s' : 'leaf_slime_s' },
    ];
  }),
);
registerEncounter(enc('mawler', false, () => [{ id: 'mawler' }]));
