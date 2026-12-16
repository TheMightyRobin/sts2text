/**
 * Monster definitions for Act 1 (Overgrowth) alpha slice.
 * Ported 1:1 from sts2-sim Models/Monsters/*.cs (HP ranges, ascension values, move state machines).
 */

import { registerMonster, registerEncounter, type EncounterDef } from '../registry';
import { Cmd, VP, MoveState, RandomBranchState, ConditionalBranchState, MonsterMachine, MonsterState, type Combat, type MonsterInst, type Creature } from '../combat';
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
  act: 'overgrowth',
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

// ---------------------------------------------------------------------------
// Remaining Overgrowth (Act 1) monsters — ported from sts2-sim Models/Monsters
// ---------------------------------------------------------------------------

// Cubex Construct: starts with 13 Block + 1 Artifact; cycle Charge Up -> Blasts -> Expel.
registerMonster({
  id: 'cubex_construct',
  minHp: (a) => asc(a, 'tough', 70, 65),
  maxHp: (a) => asc(a, 'tough', 70, 65),
  async afterAddedToRoom(c, m) {
    await Cmd.gainBlock(c, m.creature, 13, VP.Move, null);
    await Cmd.applyPower(c, m.creature, 'artifact', 1, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const blastDmg = asc(a, 'deadly', 8, 7);
    const expelDmg = asc(a, 'deadly', 6, 5);
    const gainStr = async (c: Combat, mm: MonsterInst) => {
      await Cmd.applyPower(c, mm.creature, 'strength', 2, mm.creature);
    };
    const charge = new MoveState('CHARGE_UP_MOVE', gainStr, [{ kind: 'buff' }]);
    const blastOne = new MoveState(
      'REPEATER_BLAST_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, blastDmg);
        await gainStr(c, mm);
      },
      [{ kind: 'attack', damage: blastDmg }, { kind: 'buff' }],
    );
    const blastTwo = new MoveState(
      'REPEATER_BLAST_MOVE_2',
      async (c, mm) => {
        await monsterAttack(c, mm, blastDmg);
        await gainStr(c, mm);
      },
      [{ kind: 'attack', damage: blastDmg }, { kind: 'buff' }],
    );
    const expel = new MoveState('EXPEL_MOVE', async (c, mm) => monsterAttack(c, mm, expelDmg, 2), [
      { kind: 'attack', damage: expelDmg, hits: 2 },
    ]);
    charge.followUpId = 'REPEATER_BLAST_MOVE';
    blastOne.followUpId = 'REPEATER_BLAST_MOVE_2';
    blastTwo.followUpId = 'EXPEL_MOVE';
    expel.followUpId = 'REPEATER_BLAST_MOVE';
    return new MonsterMachine([charge, blastOne, blastTwo, expel], charge);
  },
});

// Eye with Teeth: illusion minion summoned by Fogmog's opening move.
registerMonster({
  id: 'eye_with_teeth',
  minHp: () => 6,
  maxHp: () => 6,
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'illusion', 1, m.creature);
  },
  generateMachine() {
    const distract = new MoveState(
      'DISTRACT_MOVE',
      async (c) => {
        for (let i = 0; i < 3; i++) c.generateCard('dazed', 'discard');
        c.addLog('log.enemyAddsCards', { n: 3, card: 'Dazed' });
      },
      [{ kind: 'status', count: 3 }],
    );
    distract.followUpId = 'DISTRACT_MOVE';
    return new MonsterMachine([distract], distract);
  },
});

// Fogmog: opens with Illusory Spores (summon an Eye with Teeth), then Swipe/Headbutt.
registerMonster({
  id: 'fogmog',
  minHp: (a) => asc(a, 'tough', 78, 74),
  maxHp: (a) => asc(a, 'tough', 78, 74),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const swipeDmg = asc(a, 'deadly', 9, 8);
    const headbuttDmg = asc(a, 'deadly', 16, 14);
    const illusion = new MoveState(
      'ILLUSION_MOVE',
      async (c) => {
        if (!c.isInProgress) return;
        await c.summonMonster('eye_with_teeth', {}, 'illusion');
      },
      [{ kind: 'summon' }],
    );
    const swipe = new MoveState(
      'SWIPE_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, swipeDmg);
        await Cmd.applyPower(c, mm.creature, 'strength', 1, mm.creature);
      },
      [{ kind: 'attack', damage: swipeDmg }, { kind: 'buff' }],
    );
    const swipeRandom = new MoveState(
      'SWIPE_RANDOM_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, swipeDmg);
        await Cmd.applyPower(c, mm.creature, 'strength', 1, mm.creature);
      },
      [{ kind: 'attack', damage: swipeDmg }, { kind: 'buff' }],
    );
    const headbutt = new MoveState('HEADBUTT_MOVE', async (c, mm) => monsterAttack(c, mm, headbuttDmg), [
      { kind: 'attack', damage: headbuttDmg },
    ]);
    const branch = new RandomBranchState('BRANCH');
    branch.add('SWIPE_RANDOM_MOVE', 'CannotRepeat', 0.4);
    branch.add('HEADBUTT_MOVE', 'CannotRepeat', 0.6);
    illusion.followUpId = 'SWIPE_MOVE';
    swipe.followUpId = 'BRANCH';
    swipeRandom.followUpId = 'HEADBUTT_MOVE';
    headbutt.followUpId = 'SWIPE_MOVE';
    return new MonsterMachine([illusion, swipe, swipeRandom, branch, headbutt], illusion);
  },
});

// Inklet: starts with Slippery 1. The middle Inklet opens with Whirlwind.
registerMonster({
  id: 'inklet',
  minHp: (a) => asc(a, 'tough', 12, 11),
  maxHp: (a) => asc(a, 'tough', 18, 17),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'slippery', 1, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const jabDmg = asc(a, 'deadly', 4, 3);
    const whirlDmg = asc(a, 'deadly', 3, 2);
    const gazeDmg = asc(a, 'deadly', 11, 10);
    const jab = new MoveState('JAB_MOVE', async (c, mm) => monsterAttack(c, mm, jabDmg), [{ kind: 'attack', damage: jabDmg }]);
    const whirlwind = new MoveState('WHIRLWIND_MOVE', async (c, mm) => monsterAttack(c, mm, whirlDmg, 3), [
      { kind: 'attack', damage: whirlDmg, hits: 3 },
    ]);
    const piercingGaze = new MoveState('PIERCING_GAZE_MOVE', async (c, mm) => monsterAttack(c, mm, gazeDmg), [
      { kind: 'attack', damage: gazeDmg },
    ]);
    const random = new RandomBranchState('RAND');
    random.add('PIERCING_GAZE_MOVE', 'CannotRepeat', 1);
    random.add('WHIRLWIND_MOVE', 'CannotRepeat', 1);
    jab.followUpId = 'RAND';
    whirlwind.followUpId = 'JAB_MOVE';
    piercingGaze.followUpId = 'JAB_MOVE';
    return new MonsterMachine([jab, whirlwind, piercingGaze, random], m.props.middle ? whirlwind : jab);
  },
});

// Ruby Raiders (five variants; each encounter picks three distinct ones).
registerMonster({
  id: 'axe_ruby_raider',
  minHp: (a) => asc(a, 'tough', 21, 20),
  maxHp: (a) => asc(a, 'tough', 23, 22),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const swingDmg = asc(a, 'deadly', 6, 5);
    const swingBlock = asc(a, 'deadly', 6, 5);
    const bigDmg = asc(a, 'deadly', 13, 12);
    const swing = async (c: Combat, mm: MonsterInst) => {
      await monsterAttack(c, mm, swingDmg);
      await Cmd.gainBlock(c, mm.creature, swingBlock, VP.Move, null);
    };
    const swing1 = new MoveState('SWING_1', swing, [{ kind: 'attack', damage: swingDmg }, { kind: 'defend' }]);
    const swing2 = new MoveState('SWING_2', swing, [{ kind: 'attack', damage: swingDmg }, { kind: 'defend' }]);
    const bigSwing = new MoveState('BIG_SWING', async (c, mm) => monsterAttack(c, mm, bigDmg), [{ kind: 'attack', damage: bigDmg }]);
    swing1.followUpId = 'SWING_2';
    swing2.followUpId = 'BIG_SWING';
    bigSwing.followUpId = 'SWING_1';
    return new MonsterMachine([swing1, swing2, bigSwing], swing1);
  },
});

registerMonster({
  id: 'assassin_ruby_raider',
  minHp: (a) => asc(a, 'tough', 19, 18),
  maxHp: (a) => asc(a, 'tough', 24, 23),
  generateMachine(m: MonsterInst) {
    const dmg = asc(m.props.ascension as number, 'deadly', 11, 10);
    const killshot = new MoveState('KILLSHOT_MOVE', async (c, mm) => monsterAttack(c, mm, dmg), [{ kind: 'attack', damage: dmg }]);
    killshot.followUpId = 'KILLSHOT_MOVE';
    return new MonsterMachine([killshot], killshot);
  },
});

registerMonster({
  id: 'brute_ruby_raider',
  minHp: (a) => asc(a, 'tough', 31, 30),
  maxHp: (a) => asc(a, 'tough', 34, 33),
  generateMachine(m: MonsterInst) {
    const dmg = asc(m.props.ascension as number, 'deadly', 8, 7);
    const beat = new MoveState('BEAT_MOVE', async (c, mm) => monsterAttack(c, mm, dmg), [{ kind: 'attack', damage: dmg }]);
    const roar = new MoveState(
      'ROAR_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'strength', 3, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    beat.followUpId = 'ROAR_MOVE';
    roar.followUpId = 'BEAT_MOVE';
    return new MonsterMachine([beat, roar], beat);
  },
});

registerMonster({
  id: 'crossbow_ruby_raider',
  minHp: (a) => asc(a, 'tough', 19, 18),
  maxHp: (a) => asc(a, 'tough', 22, 21),
  generateMachine(m: MonsterInst) {
    const dmg = asc(m.props.ascension as number, 'deadly', 16, 14);
    const fire = new MoveState('FIRE_MOVE', async (c, mm) => monsterAttack(c, mm, dmg), [{ kind: 'attack', damage: dmg }]);
    const reload = new MoveState(
      'RELOAD_MOVE',
      async (c, mm) => {
        await Cmd.gainBlock(c, mm.creature, 3, VP.Move, null);
      },
      [{ kind: 'defend' }],
    );
    fire.followUpId = 'RELOAD_MOVE';
    reload.followUpId = 'FIRE_MOVE';
    return new MonsterMachine([reload, fire], reload);
  },
});

registerMonster({
  id: 'tracker_ruby_raider',
  minHp: (a) => asc(a, 'tough', 22, 21),
  maxHp: (a) => asc(a, 'tough', 26, 25),
  generateMachine(m: MonsterInst) {
    const hits = asc(m.props.ascension as number, 'deadly', 9, 8);
    const track = new MoveState(
      'TRACK_MOVE',
      async (c, mm) => {
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'frail', 2, mm.creature);
        }
      },
      [{ kind: 'debuff' }],
    );
    const hounds = new MoveState('HOUNDS_MOVE', async (c, mm) => monsterAttack(c, mm, 1, hits), [
      { kind: 'attack', damage: 1, hits },
    ]);
    track.followUpId = 'HOUNDS_MOVE';
    hounds.followUpId = 'HOUNDS_MOVE';
    return new MonsterMachine([track, hounds], track);
  },
});

// Slithering Strangler: Constrict -> (Thwack | Lash) -> Constrict...
registerMonster({
  id: 'slithering_strangler',
  minHp: (a) => asc(a, 'tough', 54, 53),
  maxHp: (a) => asc(a, 'tough', 56, 55),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const thwackDmg = asc(a, 'deadly', 8, 7);
    const lashDmg = asc(a, 'deadly', 13, 12);
    const constrict = new MoveState(
      'CONSTRICT',
      async (c, mm) => {
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'constrict', 3, mm.creature);
        }
      },
      [{ kind: 'debuff' }],
    );
    const thwack = new MoveState(
      'THWACK',
      async (c, mm) => {
        await monsterAttack(c, mm, thwackDmg);
        await Cmd.gainBlock(c, mm.creature, 5, VP.Move, null);
      },
      [{ kind: 'attack', damage: thwackDmg }, { kind: 'defend' }],
    );
    const lash = new MoveState('LASH', async (c, mm) => monsterAttack(c, mm, lashDmg), [{ kind: 'attack', damage: lashDmg }]);
    const random = new RandomBranchState('rand');
    random.add('THWACK', 'CanRepeatForever', 1);
    random.add('LASH', 'CanRepeatForever', 1);
    constrict.followUpId = 'rand';
    thwack.followUpId = 'CONSTRICT';
    lash.followUpId = 'CONSTRICT';
    return new MonsterMachine([constrict, thwack, lash, random], constrict);
  },
});

// Snapping Jaxfruit: Energy Orb forever (damage + 2 Strength).
registerMonster({
  id: 'snapping_jaxfruit',
  minHp: (a) => asc(a, 'tough', 34, 31),
  maxHp: (a) => asc(a, 'tough', 36, 33),
  generateMachine(m: MonsterInst) {
    const dmg = asc(m.props.ascension as number, 'deadly', 4, 3);
    const orb = new MoveState(
      'ENERGY_ORB_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, dmg);
        await Cmd.applyPower(c, mm.creature, 'strength', 2, mm.creature);
      },
      [{ kind: 'attack', damage: dmg }, { kind: 'buff' }],
    );
    orb.followUpId = 'ENERGY_ORB_MOVE';
    return new MonsterMachine([orb], orb);
  },
});

// Vine Shambler: Swipe -> Grasping Vines (Tangled) -> Chomp -> Swipe.
registerMonster({
  id: 'vine_shambler',
  minHp: (a) => asc(a, 'tough', 64, 61),
  maxHp: (a) => asc(a, 'tough', 64, 61),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const vinesDmg = asc(a, 'deadly', 9, 8);
    const swipeDmg = asc(a, 'deadly', 7, 6);
    const chompDmg = asc(a, 'deadly', 18, 16);
    const vines = new MoveState(
      'GRASPING_VINES_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, vinesDmg);
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'tangled', 1, mm.creature);
        }
      },
      [{ kind: 'attack', damage: vinesDmg }, { kind: 'debuff' }],
    );
    const swipe = new MoveState('SWIPE_MOVE', async (c, mm) => monsterAttack(c, mm, swipeDmg, 2), [
      { kind: 'attack', damage: swipeDmg, hits: 2 },
    ]);
    const chomp = new MoveState('CHOMP_MOVE', async (c, mm) => monsterAttack(c, mm, chompDmg), [{ kind: 'attack', damage: chompDmg }]);
    swipe.followUpId = 'GRASPING_VINES_MOVE';
    vines.followUpId = 'CHOMP_MOVE';
    chomp.followUpId = 'SWIPE_MOVE';
    return new MonsterMachine([vines, swipe, chomp], swipe);
  },
});

// ---------------------------------------------------------------------------
// Overgrowth elites
// ---------------------------------------------------------------------------

// Bygone Effigy: Slow 1; Sleep -> Wake (+10 Strength) -> Slashes forever.
registerMonster({
  id: 'bygone_effigy',
  minHp: (a) => asc(a, 'tough', 132, 127),
  maxHp: (a) => asc(a, 'tough', 132, 127),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'slow', 1, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const dmg = asc(m.props.ascension as number, 'deadly', 15, 13);
    const sleep = new MoveState('SLEEP_MOVE', () => {}, [{ kind: 'sleep' }]);
    const wake = new MoveState(
      'WAKE_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'strength', 10, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    const slashes = new MoveState('SLASHES_MOVE', async (c, mm) => monsterAttack(c, mm, dmg), [{ kind: 'attack', damage: dmg }]);
    sleep.followUpId = 'WAKE_MOVE';
    wake.followUpId = 'SLASHES_MOVE';
    slashes.followUpId = 'SLASHES_MOVE';
    return new MonsterMachine([sleep, wake, slashes], sleep);
  },
});

// Byrdonis: Territorial 1; Swoop -> Peck x3 -> Swoop.
registerMonster({
  id: 'byrdonis',
  minHp: (a) => asc(a, 'tough', 90, 81),
  maxHp: (a) => asc(a, 'tough', 90, 84),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'territorial', 1, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const peckDmg = asc(a, 'deadly', 4, 3);
    const swoopDmg = asc(a, 'deadly', 19, 17);
    const peck = new MoveState('PECK_MOVE', async (c, mm) => monsterAttack(c, mm, peckDmg, 3), [
      { kind: 'attack', damage: peckDmg, hits: 3 },
    ]);
    const swoop = new MoveState('SWOOP_MOVE', async (c, mm) => monsterAttack(c, mm, swoopDmg), [
      { kind: 'attack', damage: swoopDmg },
    ]);
    swoop.followUpId = 'PECK_MOVE';
    peck.followUpId = 'SWOOP_MOVE';
    return new MonsterMachine([swoop, peck], swoop);
  },
});

// Wriggler: spawned stunned by Infested, then Bite <-> Wriggle.
registerMonster({
  id: 'wriggler',
  minHp: (a) => asc(a, 'tough', 18, 17),
  maxHp: (a) => asc(a, 'tough', 22, 21),
  generateMachine(m: MonsterInst) {
    const dmg = asc(m.props.ascension as number, 'deadly', 7, 6);
    const bite = new MoveState('NASTY_BITE_MOVE', async (c, mm) => monsterAttack(c, mm, dmg), [{ kind: 'attack', damage: dmg }]);
    const wriggle = new MoveState(
      'WRIGGLE_MOVE',
      async (c, mm) => {
        c.generateCard('infection', 'discard');
        await Cmd.applyPower(c, mm.creature, 'strength', 2, mm.creature);
      },
      [{ kind: 'buff' }, { kind: 'status', count: 1 }],
    );
    const spawned = new MoveState('SPAWNED_MOVE', () => {}, [{ kind: 'stun' }]);
    const initial = new ConditionalBranchState('INIT_MOVE');
    initial.add((_c, mm) => mm.creature.slotName === 'wriggler1' || mm.creature.slotName === 'wriggler3', 'NASTY_BITE_MOVE');
    initial.add((_c, mm) => mm.creature.slotName === 'wriggler2' || mm.creature.slotName === 'wriggler4', 'WRIGGLE_MOVE');
    bite.followUpId = 'WRIGGLE_MOVE';
    wriggle.followUpId = 'NASTY_BITE_MOVE';
    spawned.followUpId = 'INIT_MOVE';
    return new MonsterMachine([initial, bite, wriggle, spawned], m.props.startStunned ? spawned : initial);
  },
});

// Phrog Parasite: Infested 4; Infect -> Lash x4 -> Infect.
registerMonster({
  id: 'phrog_parasite',
  minHp: (a) => asc(a, 'tough', 66, 61),
  maxHp: (a) => asc(a, 'tough', 68, 64),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'infested', 4, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const dmg = asc(m.props.ascension as number, 'deadly', 5, 4);
    const infect = new MoveState(
      'INFECT_MOVE',
      async (c) => {
        for (let i = 0; i < 3; i++) c.generateCard('infection', 'discard');
        c.addLog('log.enemyAddsCards', { n: 3, card: 'Infection' });
      },
      [{ kind: 'status', count: 3 }],
    );
    const lash = new MoveState('LASH_MOVE', async (c, mm) => monsterAttack(c, mm, dmg, 4), [
      { kind: 'attack', damage: dmg, hits: 4 },
    ]);
    infect.followUpId = 'LASH_MOVE';
    lash.followUpId = 'INFECT_MOVE';
    return new MonsterMachine([infect, lash], infect);
  },
});

// ---------------------------------------------------------------------------
// Overgrowth bosses
// ---------------------------------------------------------------------------

// Ceremonial Beast: Stamp (Plow) -> Plow; on threshold trigger Stun -> Beast Cry -> Stomp/Crush cycle.
registerMonster({
  id: 'ceremonial_beast',
  minHp: (a) => asc(a, 'tough', 262, 252),
  maxHp: (a) => asc(a, 'tough', 262, 252),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const plowAmt = asc(a, 'deadly', 160, 150);
    const plowDmg = asc(a, 'deadly', 20, 18);
    const stompDmg = asc(a, 'deadly', 17, 15);
    const crushDmg = asc(a, 'deadly', 19, 17);
    const crushStr = asc(a, 'deadly', 4, 3);
    const stamp = new MoveState(
      'STAMP_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'plow', plowAmt, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    const plow = new MoveState(
      'PLOW_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, plowDmg);
        if (mm.creature.hasPower('plow') && mm.creature.alive) {
          await Cmd.applyPower(c, mm.creature, 'strength', 2, mm.creature);
        }
      },
      [{ kind: 'attack', damage: plowDmg }, { kind: 'buff' }],
    );
    const stun = new MoveState('STUN_MOVE', () => {}, [{ kind: 'stun' }], null, true);
    const beastCry = new MoveState(
      'BEAST_CRY_MOVE',
      async (c) => {
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'ringing', 1, c.enemies.find((e) => e.alive) ?? null);
        }
      },
      [{ kind: 'debuff' }],
    );
    const stomp = new MoveState('STOMP_MOVE', async (c, mm) => monsterAttack(c, mm, stompDmg), [
      { kind: 'attack', damage: stompDmg },
    ]);
    const crush = new MoveState(
      'CRUSH_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, crushDmg);
        await Cmd.applyPower(c, mm.creature, 'strength', crushStr, mm.creature);
      },
      [{ kind: 'attack', damage: crushDmg }, { kind: 'buff' }],
    );
    stamp.followUpId = 'PLOW_MOVE';
    plow.followUpId = 'PLOW_MOVE';
    stun.followUpId = 'BEAST_CRY_MOVE';
    beastCry.followUpId = 'STOMP_MOVE';
    stomp.followUpId = 'CRUSH_MOVE';
    crush.followUpId = 'BEAST_CRY_MOVE';
    return new MonsterMachine([plow, stamp, stun, beastCry, stomp, crush], stamp);
  },
});

// The Kin: Kin Priest (leader) + Kin Followers (Minion).
registerMonster({
  id: 'kin_follower',
  minHp: (a) => asc(a, 'tough', 62, 58),
  maxHp: (a) => asc(a, 'tough', 63, 59),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'minion', 1, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const danceStr = asc(m.props.ascension as number, 'deadly', 3, 2);
    const quick = new MoveState('QUICK_SLASH_MOVE', async (c, mm) => monsterAttack(c, mm, 5), [
      { kind: 'attack', damage: 5 },
    ]);
    const boomerang = new MoveState('BOOMERANG_MOVE', async (c, mm) => monsterAttack(c, mm, 2, 2), [
      { kind: 'attack', damage: 2, hits: 2 },
    ]);
    const powerDance = new MoveState(
      'POWER_DANCE_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'strength', danceStr, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    quick.followUpId = 'BOOMERANG_MOVE';
    boomerang.followUpId = 'POWER_DANCE_MOVE';
    powerDance.followUpId = 'QUICK_SLASH_MOVE';
    const index = (m.props.index as number) ?? 1;
    const initial = index === 0 ? powerDance : index === 1 ? quick : index === 2 ? boomerang : quick;
    return new MonsterMachine([quick, boomerang, powerDance], initial);
  },
});

registerMonster({
  id: 'kin_priest',
  minHp: (a) => asc(a, 'tough', 199, 190),
  maxHp: (a) => asc(a, 'tough', 199, 190),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const orbDmg = asc(a, 'deadly', 9, 8);
    const ritualStr = asc(a, 'deadly', 3, 2);
    const orbFrailty = new MoveState(
      'ORB_OF_FRAILTY_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, orbDmg);
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'frail', 1, mm.creature);
        }
      },
      [{ kind: 'attack', damage: orbDmg }, { kind: 'debuff', count: 1 }],
    );
    const orbWeakness = new MoveState(
      'ORB_OF_WEAKNESS_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, orbDmg);
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'weak', 1, mm.creature);
        }
      },
      [{ kind: 'attack', damage: orbDmg }, { kind: 'debuff', count: 1 }],
    );
    const beam = new MoveState('BEAM_MOVE', async (c, mm) => monsterAttack(c, mm, 3, 3), [
      { kind: 'attack', damage: 3, hits: 3 },
    ]);
    const ritual = new MoveState(
      'RITUAL_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'strength', ritualStr, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    orbFrailty.followUpId = 'ORB_OF_WEAKNESS_MOVE';
    orbWeakness.followUpId = 'BEAM_MOVE';
    beam.followUpId = 'RITUAL_MOVE';
    ritual.followUpId = 'ORB_OF_FRAILTY_MOVE';
    return new MonsterMachine([orbFrailty, orbWeakness, beam, ritual], orbFrailty);
  },
});

// Vantom: Slippery 8(9); Ink Blot -> Inky Lance x2 -> Dismember (+3 Wounds) -> Prepare -> ...
registerMonster({
  id: 'vantom',
  minHp: (a) => asc(a, 'tough', 183, 173),
  maxHp: (a) => asc(a, 'tough', 183, 173),
  async afterAddedToRoom(c, m) {
    const amount = asc(m.props.ascension as number, 'tough', 9, 8);
    await Cmd.applyPower(c, m.creature, 'slippery', amount, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const inkDmg = asc(a, 'deadly', 8, 7);
    const lanceDmg = asc(a, 'deadly', 7, 6);
    const dismemberDmg = asc(a, 'deadly', 30, 26);
    const prepareStr = 2;
    const inkBlot = new MoveState('INK_BLOT_MOVE', async (c, mm) => monsterAttack(c, mm, inkDmg), [
      { kind: 'attack', damage: inkDmg },
    ]);
    const inkyLance = new MoveState('INKY_LANCE_MOVE', async (c, mm) => monsterAttack(c, mm, lanceDmg, 2), [
      { kind: 'attack', damage: lanceDmg, hits: 2 },
    ]);
    const dismember = new MoveState(
      'DISMEMBER_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, dismemberDmg);
        for (let i = 0; i < 3; i++) c.generateCard('wound', 'discard');
        c.addLog('log.enemyAddsCards', { n: 3, card: 'Wound' });
      },
      [{ kind: 'attack', damage: dismemberDmg }, { kind: 'status', count: 3 }],
    );
    const prepare = new MoveState(
      'PREPARE_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'strength', prepareStr, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    inkBlot.followUpId = 'INKY_LANCE_MOVE';
    inkyLance.followUpId = 'DISMEMBER_MOVE';
    dismember.followUpId = 'PREPARE_MOVE';
    prepare.followUpId = 'INK_BLOT_MOVE';
    return new MonsterMachine([inkBlot, inkyLance, dismember, prepare], inkBlot);
  },
});

// ---------------------------------------------------------------------------
// Remaining Overgrowth encounters
// ---------------------------------------------------------------------------

// Normal pool
registerEncounter(enc('cubex_construct', false, () => [{ id: 'cubex_construct' }]));
registerEncounter(enc('fogmog', false, () => [{ id: 'fogmog', slot: 'fogmog' }]));
registerEncounter(
  enc('inklets', false, () => [
    { id: 'inklet' },
    { id: 'inklet', props: { middle: true } },
    { id: 'inklet' },
  ]),
);
registerEncounter(
  enc('ruby_raiders', false, (rng: Rng) => {
    const candidates = ['axe_ruby_raider', 'assassin_ruby_raider', 'brute_ruby_raider', 'crossbow_ruby_raider', 'tracker_ruby_raider'];
    const out: { id: string }[] = [];
    for (let i = 0; i < 3; i++) {
      const id = rng.nextItem(candidates)!;
      candidates.splice(candidates.indexOf(id), 1);
      out.push({ id });
    }
    return out;
  }),
);
registerEncounter(
  enc('slithering_strangler', false, (rng: Rng) => {
    const secondaries: { id: string }[] = [];
    const type = rng.nextItem(['snapping_jaxfruit', 'medium_slime', 'small_slimes'])!;
    if (type === 'snapping_jaxfruit') secondaries.push({ id: 'snapping_jaxfruit' });
    else if (type === 'medium_slime') secondaries.push({ id: rng.nextItem(['leaf_slime_m', 'twig_slime_m'])! });
    else {
      const small = ['leaf_slime_s', 'twig_slime_s'];
      secondaries.push({ id: rng.nextItem(small)! });
      secondaries.push({ id: rng.nextItem(small)! });
    }
    secondaries.push({ id: 'slithering_strangler' });
    return secondaries;
  }),
);
registerEncounter(enc('snapping_jaxfruit_and_flyconid', false, () => [{ id: 'snapping_jaxfruit' }, { id: 'flyconid' }]));
registerEncounter(enc('vine_shambler', false, () => [{ id: 'vine_shambler' }]));

// Elite pool
registerEncounter(enc('bygone_effigy', false, () => [{ id: 'bygone_effigy' }], 'elite'));
registerEncounter(enc('byrdonis', false, () => [{ id: 'byrdonis' }], 'elite'));
registerEncounter(enc('phrog_parasite', false, () => [{ id: 'phrog_parasite', slot: 'phrog' }], 'elite'));

// Boss pool
registerEncounter(enc('ceremonial_beast', false, () => [{ id: 'ceremonial_beast' }], 'boss'));
registerEncounter(
  enc('the_kin', false, () => [
    { id: 'kin_follower', props: { index: 0 }, slot: 'slot1' },
    { id: 'kin_follower', props: { index: 1 }, slot: 'slot2' },
    { id: 'kin_priest', slot: 'leaderSlot' },
  ], 'boss'),
);
registerEncounter(enc('vantom', false, () => [{ id: 'vantom' }], 'boss'));

// ---------------------------------------------------------------------------
// Underdocks (Act 2) monsters — ported from sts2-sim Models/Monsters
// ---------------------------------------------------------------------------

// Calcified Cultist: Incantation (Ritual 2) then Dark Strike forever.
registerMonster({
  id: 'calcified_cultist',
  minHp: (a) => asc(a, 'tough', 39, 38),
  maxHp: (a) => asc(a, 'tough', 42, 41),
  generateMachine(m: MonsterInst) {
    const dmg = asc(m.props.ascension as number, 'deadly', 11, 9);
    const incantation = new MoveState(
      'INCANTATION_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'ritual', 2, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    const darkStrike = new MoveState('DARK_STRIKE_MOVE', async (c, mm) => monsterAttack(c, mm, dmg), [{ kind: 'attack', damage: dmg }]);
    incantation.followUpId = 'DARK_STRIKE_MOVE';
    darkStrike.followUpId = 'DARK_STRIKE_MOVE';
    return new MonsterMachine([incantation, darkStrike], incantation);
  },
});

// Damp Cultist: Incantation (Ritual 5/6) then 1(3) damage Dark Strike forever.
registerMonster({
  id: 'damp_cultist',
  minHp: (a) => asc(a, 'tough', 52, 51),
  maxHp: (a) => asc(a, 'tough', 54, 53),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const dmg = asc(a, 'deadly', 3, 1);
    const ritualAmt = asc(a, 'deadly', 6, 5);
    const incantation = new MoveState(
      'INCANTATION_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'ritual', ritualAmt, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    const darkStrike = new MoveState('DARK_STRIKE_MOVE', async (c, mm) => monsterAttack(c, mm, dmg), [{ kind: 'attack', damage: dmg }]);
    incantation.followUpId = 'DARK_STRIKE_MOVE';
    darkStrike.followUpId = 'DARK_STRIKE_MOVE';
    return new MonsterMachine([incantation, darkStrike], incantation);
  },
});

// Fossil Stalker: Suck 3; opens with Latch then random Latch (12)/Tackle (9 + Frail)/Lash (3x2).
registerMonster({
  id: 'fossil_stalker',
  minHp: (a) => asc(a, 'tough', 54, 51),
  maxHp: (a) => asc(a, 'tough', 56, 53),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'suck', 3, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const tackleDmg = asc(a, 'deadly', 11, 9);
    const latchDmg = asc(a, 'deadly', 14, 12);
    const lashDmg = asc(a, 'deadly', 4, 3);
    const tackle = new MoveState(
      'TACKLE_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, tackleDmg);
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'frail', 1, mm.creature);
        }
      },
      [{ kind: 'attack', damage: tackleDmg }, { kind: 'debuff' }],
    );
    const latch = new MoveState('LATCH_MOVE', async (c, mm) => monsterAttack(c, mm, latchDmg), [{ kind: 'attack', damage: latchDmg }]);
    const lash = new MoveState('LASH_MOVE', async (c, mm) => monsterAttack(c, mm, lashDmg, 2), [
      { kind: 'attack', damage: lashDmg, hits: 2 },
    ]);
    const random = new RandomBranchState('RAND');
    random.add('LATCH_MOVE', 'CanRepeatForever', 2);
    random.add('TACKLE_MOVE', 'CanRepeatForever', 2);
    random.add('LASH_MOVE', 'CanRepeatForever', 2);
    tackle.followUpId = 'RAND';
    latch.followUpId = 'RAND';
    lash.followUpId = 'RAND';
    return new MonsterMachine([random, tackle, latch, lash], latch);
  },
});

// Haunted Ship: Haunt (Weak 3 + 5 Dazed), Swipe 13/14, Stomp 4/5 x3; then Swipe <-> Stomp.
registerMonster({
  id: 'haunted_ship',
  minHp: (a) => asc(a, 'tough', 67, 63),
  maxHp: (a) => asc(a, 'tough', 67, 63),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const swipeDmg = asc(a, 'deadly', 14, 13);
    const stompDmg = asc(a, 'deadly', 5, 4);
    const haunt = new MoveState(
      'HAUNT_MOVE',
      async (c, mm) => {
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'weak', 3, mm.creature);
        }
        for (let i = 0; i < 5; i++) c.generateCard('dazed', 'discard');
        c.addLog('log.enemyAddsCards', { n: 5, card: 'Dazed' });
      },
      [{ kind: 'debuff' }, { kind: 'status', count: 5 }],
    );
    const swipe = new MoveState('SWIPE_MOVE', async (c, mm) => monsterAttack(c, mm, swipeDmg), [{ kind: 'attack', damage: swipeDmg }]);
    const stomp = new MoveState('STOMP_MOVE', async (c, mm) => monsterAttack(c, mm, stompDmg, 3), [
      { kind: 'attack', damage: stompDmg, hits: 3 },
    ]);
    haunt.followUpId = 'SWIPE_MOVE';
    swipe.followUpId = 'STOMP_MOVE';
    stomp.followUpId = 'SWIPE_MOVE';
    return new MonsterMachine([swipe, stomp, haunt], haunt);
  },
});

// Gas Bomb: minion summoned by Living Fog; explodes once then dies.
registerMonster({
  id: 'gas_bomb',
  minHp: (a) => asc(a, 'tough', 8, 7),
  maxHp: (a) => asc(a, 'tough', 8, 7),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'minion', 1, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const dmg = asc(m.props.ascension as number, 'deadly', 9, 8);
    const explode = new MoveState(
      'EXPLODE_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, dmg);
        // Self-destruct without death-triggered rewards.
        const cr = mm.creature;
        cr.hp = 0;
        cr.block = 0;
        cr.powers = [];
      },
      [{ kind: 'deathBlow', damage: dmg }],
    );
    return new MonsterMachine([explode], explode);
  },
});

// Living Fog: Advanced Gas (8/9 + Smoggy 1), Bloat (summon Gas Bomb + 5/6), Super Gas Blast (8/9);
// after Bloat it alternates Super Gas Blast and Bloat.
registerMonster({
  id: 'living_fog',
  minHp: (a) => asc(a, 'tough', 82, 80),
  maxHp: (a) => asc(a, 'tough', 82, 80),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const advancedDmg = asc(a, 'deadly', 9, 8);
    const bloatDmg = asc(a, 'deadly', 6, 5);
    const superDmg = asc(a, 'deadly', 9, 8);
    const advanced = new MoveState(
      'ADVANCED_GAS_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, advancedDmg);
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'smoggy', 1, mm.creature);
        }
      },
      [{ kind: 'attack', damage: advancedDmg }, { kind: 'debuff' }],
    );
    const bloat = new MoveState(
      'BLOAT_MOVE',
      async (c, mm) => {
        for (const slot of ['bomb1', 'bomb2', 'bomb3', 'bomb4', 'bomb5']) {
          if (c.enemies.some((e) => e.alive && e.slotName === slot)) continue;
          await c.summonMonster('gas_bomb', {}, slot);
          break;
        }
        await monsterAttack(c, mm, bloatDmg);
      },
      [{ kind: 'attack', damage: bloatDmg }, { kind: 'summon' }],
    );
    const superGas = new MoveState('SUPER_GAS_BLAST_MOVE', async (c, mm) => monsterAttack(c, mm, superDmg), [
      { kind: 'attack', damage: superDmg },
    ]);
    advanced.followUpId = 'BLOAT_MOVE';
    bloat.followUpId = 'SUPER_GAS_BLAST_MOVE';
    superGas.followUpId = 'BLOAT_MOVE';
    return new MonsterMachine([advanced, superGas, bloat], advanced);
  },
});

// Punch Construct: Artifact 1, READY (10 Block) -> Fast Punch (5/6 x2 + Frail) -> Strong Punch (14/16).
registerMonster({
  id: 'punch_construct',
  minHp: (a) => asc(a, 'tough', 60, 55),
  maxHp: (a) => asc(a, 'tough', 60, 55),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'artifact', 1, m.creature);
    const reduction = (m.props.startingHpReduction as number) ?? 0;
    if (reduction > 0) m.creature.hp = Math.max(1, m.creature.hp - reduction);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const strongDmg = asc(a, 'deadly', 16, 14);
    const fastDmg = asc(a, 'deadly', 6, 5);
    const ready = new MoveState(
      'READY_MOVE',
      async (c, mm) => {
        await Cmd.gainBlock(c, mm.creature, 10, VP.Move, null);
      },
      [{ kind: 'defend' }],
    );
    const fast = new MoveState(
      'FAST_PUNCH_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, fastDmg, 2);
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'frail', 1, mm.creature);
        }
      },
      [{ kind: 'attack', damage: fastDmg, hits: 2 }, { kind: 'debuff' }],
    );
    const strong = new MoveState('STRONG_PUNCH_MOVE', async (c, mm) => monsterAttack(c, mm, strongDmg), [
      { kind: 'attack', damage: strongDmg },
    ]);
    ready.followUpId = 'FAST_PUNCH_MOVE';
    fast.followUpId = 'STRONG_PUNCH_MOVE';
    strong.followUpId = 'READY_MOVE';
    return new MonsterMachine([ready, fast, strong], m.props.startsWithFastPunch ? fast : ready);
  },
});

// Seapunk: Sea Kick 11/13 -> Spinning Kick 2x4 -> Bubble Burp (Block 7/8 + Strength 1/2).
registerMonster({
  id: 'seapunk',
  minHp: (a) => asc(a, 'tough', 47, 44),
  maxHp: (a) => asc(a, 'tough', 49, 46),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const kickDmg = asc(a, 'deadly', 13, 11);
    const bubbleBlock = asc(a, 'tough', 8, 7);
    const bubbleStr = asc(a, 'deadly', 2, 1);
    const seaKick = new MoveState('SEA_KICK_MOVE', async (c, mm) => monsterAttack(c, mm, kickDmg), [
      { kind: 'attack', damage: kickDmg },
    ]);
    const spinning = new MoveState('SPINNING_KICK_MOVE', async (c, mm) => monsterAttack(c, mm, 2, 4), [
      { kind: 'attack', damage: 2, hits: 4 },
    ]);
    const bubbleBurp = new MoveState(
      'BUBBLE_BURP_MOVE',
      async (c, mm) => {
        await Cmd.gainBlock(c, mm.creature, bubbleBlock, VP.Move, null);
        await Cmd.applyPower(c, mm.creature, 'strength', bubbleStr, mm.creature);
      },
      [{ kind: 'buff' }, { kind: 'defend' }],
    );
    seaKick.followUpId = 'SPINNING_KICK_MOVE';
    spinning.followUpId = 'BUBBLE_BURP_MOVE';
    bubbleBurp.followUpId = 'SEA_KICK_MOVE';
    return new MonsterMachine([seaKick, spinning, bubbleBurp], seaKick);
  },
});

// Sewer Clam: Plating 8/9; opens Jet (10/11) <-> Pressurize (+4 Strength).
registerMonster({
  id: 'sewer_clam',
  minHp: (a) => asc(a, 'tough', 58, 56),
  maxHp: (a) => asc(a, 'tough', 58, 56),
  async afterAddedToRoom(c, m) {
    const amt = asc(m.props.ascension as number, 'tough', 9, 8);
    await Cmd.applyPower(c, m.creature, 'plating', amt, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const dmg = asc(m.props.ascension as number, 'deadly', 11, 10);
    const pressurize = new MoveState(
      'PRESSURIZE_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'strength', 4, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    const jet = new MoveState('JET_MOVE', async (c, mm) => monsterAttack(c, mm, dmg), [{ kind: 'attack', damage: dmg }]);
    pressurize.followUpId = 'JET_MOVE';
    jet.followUpId = 'PRESSURIZE_MOVE';
    return new MonsterMachine([pressurize, jet], jet);
  },
});

// Sludge Spinner: random (CannotRepeat) Oil Spray (8/9 + Weak 1), Slam (11/12), Rage (6/7 + Strength 3).
registerMonster({
  id: 'sludge_spinner',
  minHp: (a) => asc(a, 'tough', 41, 37),
  maxHp: (a) => asc(a, 'tough', 42, 39),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const oilDmg = asc(a, 'deadly', 9, 8);
    const slamDmg = asc(a, 'deadly', 12, 11);
    const rageDmg = asc(a, 'deadly', 7, 6);
    const oil = new MoveState(
      'OIL_SPRAY_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, oilDmg);
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'weak', 1, mm.creature);
        }
      },
      [{ kind: 'attack', damage: oilDmg }, { kind: 'debuff' }],
    );
    const slam = new MoveState('SLAM_MOVE', async (c, mm) => monsterAttack(c, mm, slamDmg), [{ kind: 'attack', damage: slamDmg }]);
    const rage = new MoveState(
      'RAGE_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, rageDmg);
        await Cmd.applyPower(c, mm.creature, 'strength', 3, mm.creature);
      },
      [{ kind: 'attack', damage: rageDmg }, { kind: 'buff' }],
    );
    const random = new RandomBranchState('RAND');
    random.add('OIL_SPRAY_MOVE', 'CannotRepeat', 1);
    random.add('SLAM_MOVE', 'CannotRepeat', 1);
    random.add('RAGE_MOVE', 'CannotRepeat', 1);
    oil.followUpId = 'RAND';
    slam.followUpId = 'RAND';
    rage.followUpId = 'RAND';
    return new MonsterMachine([random, oil, slam, rage], oil);
  },
});

// Toadpole: front starts Spiken (+2 Thorns) -> Spike Spit (-2 Thorns, 3/4 x3) -> Whirl (7/8);
// rear starts Whirl -> Spiken -> Spike Spit -> Whirl.
registerMonster({
  id: 'toadpole',
  minHp: (a) => asc(a, 'tough', 22, 21),
  maxHp: (a) => asc(a, 'tough', 26, 25),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const spitDmg = asc(a, 'deadly', 4, 3);
    const whirlDmg = asc(a, 'deadly', 8, 7);
    const spit = new MoveState(
      'SPIKE_SPIT_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'thorns', -2, mm.creature);
        await monsterAttack(c, mm, spitDmg, 3);
      },
      [{ kind: 'attack', damage: spitDmg, hits: 3 }],
    );
    const whirl = new MoveState('WHIRL_MOVE', async (c, mm) => monsterAttack(c, mm, whirlDmg), [
      { kind: 'attack', damage: whirlDmg },
    ]);
    const spiken = new MoveState(
      'SPIKEN_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'thorns', 2, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    const initial = new ConditionalBranchState('INIT_MOVE');
    initial.add((_c, mm) => !mm.props.isFront, 'WHIRL_MOVE');
    initial.add((_c, mm) => !!mm.props.isFront, 'SPIKEN_MOVE');
    whirl.followUpId = 'SPIKEN_MOVE';
    spiken.followUpId = 'SPIKE_SPIT_MOVE';
    spit.followUpId = 'WHIRL_MOVE';
    return new MonsterMachine([initial, spiken, spit, whirl], initial);
  },
});

// Corpse Slug: Ravenous 4/5; starts at one of Whip Slap (3x2)/Glomp (8/9)/Goop (Frail 2).
registerMonster({
  id: 'corpse_slug',
  minHp: (a) => asc(a, 'tough', 27, 25),
  maxHp: (a) => asc(a, 'tough', 29, 27),
  async afterAddedToRoom(c, m) {
    const amt = asc(m.props.ascension as number, 'deadly', 5, 4);
    await Cmd.applyPower(c, m.creature, 'ravenous', amt, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const glompDmg = asc(m.props.ascension as number, 'deadly', 9, 8);
    const whip = new MoveState('WHIP_SLAP_MOVE', async (c, mm) => monsterAttack(c, mm, 3, 2), [
      { kind: 'attack', damage: 3, hits: 2 },
    ]);
    const glomp = new MoveState('GLOMP_MOVE', async (c, mm) => monsterAttack(c, mm, glompDmg), [
      { kind: 'attack', damage: glompDmg },
    ]);
    const goop = new MoveState(
      'GOOP_MOVE',
      async (c, mm) => {
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'frail', 2, mm.creature);
        }
      },
      [{ kind: 'debuff' }],
    );
    whip.followUpId = 'GLOMP_MOVE';
    glomp.followUpId = 'GOOP_MOVE';
    goop.followUpId = 'WHIP_SLAP_MOVE';
    const idx = ((m.props.starterMoveIdx as number) ?? 0) % 3;
    const initial = idx === 0 ? whip : idx === 1 ? glomp : goop;
    return new MonsterMachine([whip, glomp, goop], initial);
  },
});

// Gremlin Merc: Surprise + Thievery 20; Gimme (7/8 x2 + steal) -> Double Smash (6/7 x2 + Weak 2 + steal)
// -> Hehe (8/9 + steal + Strength 2).
registerMonster({
  id: 'gremlin_merc',
  minHp: (a) => asc(a, 'tough', 51, 47),
  maxHp: (a) => asc(a, 'tough', 53, 49),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'surprise', 1, m.creature);
    await Cmd.applyPower(c, m.creature, 'thievery', 20, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const gimmeDmg = asc(a, 'tough', 8, 7);
    const smashDmg = asc(a, 'tough', 7, 6);
    const heheDmg = asc(a, 'tough', 9, 8);
    const gimme = new MoveState(
      'GIMME_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, gimmeDmg, 2);
        stealFromPlayer(c, mm);
      },
      [{ kind: 'attack', damage: gimmeDmg, hits: 2 }],
    );
    const smash = new MoveState(
      'DOUBLE_SMASH_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, smashDmg, 2);
        stealFromPlayer(c, mm);
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'weak', 2, mm.creature);
        }
      },
      [{ kind: 'attack', damage: smashDmg, hits: 2 }, { kind: 'debuff' }],
    );
    const hehe = new MoveState(
      'HEHE_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, heheDmg);
        stealFromPlayer(c, mm);
        await Cmd.applyPower(c, mm.creature, 'strength', 2, mm.creature);
      },
      [{ kind: 'attack', damage: heheDmg }, { kind: 'buff' }],
    );
    gimme.followUpId = 'DOUBLE_SMASH_MOVE';
    smash.followUpId = 'HEHE_MOVE';
    hehe.followUpId = 'GIMME_MOVE';
    return new MonsterMachine([gimme, smash, hehe], gimme);
  },
});

function stealFromPlayer(c: Combat, mm: MonsterInst): void {
  const thievery = mm.creature.powers.find((p) => p.defId === 'thievery');
  if (!thievery) return;
  const gold = c.run.player.gold;
  if (gold <= 0) return;
  const stolen = Math.min(thievery.amount, gold);
  if (stolen <= 0) return;
  c.run.player.gold -= stolen;
  thievery.data = { ...(thievery.data ?? {}), stolen: ((thievery.data?.stolen as number) ?? 0) + stolen };
}

// Fat Gremlin: spawns asleep then flees (gold already stolen is lost if it escapes).
registerMonster({
  id: 'fat_gremlin',
  minHp: (a) => asc(a, 'tough', 14, 13),
  maxHp: (a) => asc(a, 'tough', 18, 17),
  generateMachine() {
    const spawned = new MoveState('SPAWNED_MOVE', () => {}, [{ kind: 'stun' }]);
    const flee = new MoveState(
      'FLEE_MOVE',
      async (c, mm) => {
        const cr = mm.creature;
        cr.hp = 0;
        cr.block = 0;
        cr.powers = [];
        c.addLog('log.enemyDied', { target: c.creatureName(cr) }, 'info');
      },
      [{ kind: 'escape' }],
    );
    spawned.followUpId = 'FLEE_MOVE';
    flee.followUpId = 'FLEE_MOVE';
    return new MonsterMachine([spawned, flee], spawned);
  },
});

registerMonster({
  id: 'sneaky_gremlin',
  minHp: (a) => asc(a, 'tough', 11, 10),
  maxHp: (a) => asc(a, 'tough', 15, 14),
  generateMachine(m: MonsterInst) {
    const dmg = asc(m.props.ascension as number, 'deadly', 10, 9);
    const spawned = new MoveState('SPAWNED_MOVE', () => {}, [{ kind: 'stun' }]);
    const tackle = new MoveState('TACKLE_MOVE', async (c, mm) => monsterAttack(c, mm, dmg), [{ kind: 'attack', damage: dmg }]);
    spawned.followUpId = 'TACKLE_MOVE';
    tackle.followUpId = 'TACKLE_MOVE';
    return new MonsterMachine([spawned, tackle], spawned);
  },
});

// Dynamic weighted branch for Two-Tailed Rat's Call for Backup logic.
class RatBranchState extends MonsterState {
  readonly id: string = 'RAND';
  override get shouldAppearInLogs(): boolean {
    return false;
  }
  override get isMove(): boolean {
    return false;
  }
  getNextState(c: Combat, m: MonsterInst, rng: Rng): string | null {
    const can = ratCanSummon(c, m);
    const log = m.machine!.stateLog;
    const last = log[log.length - 1];
    const opts: { id: string; w: number }[] = [];
    for (const [sid, base] of [
      ['SCRATCH_MOVE', 1 / 12],
      ['DISEASE_BITE_MOVE', 1 / 12],
      ['SCREECH_MOVE', 1 / 12],
    ] as const) {
      if (last === sid) continue;
      opts.push({ id: sid, w: can ? base : 1 });
    }
    if (can && !log.includes('CALL_FOR_BACKUP_MOVE')) opts.push({ id: 'CALL_FOR_BACKUP_MOVE', w: 0.75 });
    const total = opts.reduce((s, o) => s + o.w, 0);
    if (total <= 0) return null;
    let r = rng.nextFloat(0, total);
    for (const o of opts) {
      r -= o.w;
      if (r < 0) return o.id;
    }
    return opts[opts.length - 1]!.id;
  }
}

function ratFreeSlot(c: Combat): string | null {
  const slots = ['first', 'second', 'third', 'fourth', 'fifth'];
  for (let i = slots.length - 1; i >= 0; i--) {
    const slot = slots[i]!;
    if (!c.enemies.some((e) => e.alive && e.slotName === slot)) return slot;
  }
  return null;
}

function ratCanSummon(c: Combat, m: MonsterInst): boolean {
  const turns = (m.props.turnsUntilSummonable as number) ?? 2;
  const count = (m.props.callCount as number) ?? 0;
  if (turns > 0 || count >= 3 || !ratFreeSlot(c)) return false;
  return c.enemies
    .filter((e) => e !== m.creature && e.alive && e.monster?.defId === 'two_tailed_rat')
    .every((e) => e.monster!.nextMove?.id !== 'CALL_FOR_BACKUP_MOVE');
}

// Two-Tailed Rat: Scratch (8/9), Disease Bite (6/7), Screech (Frail 1), Call for Backup (summons another rat).
registerMonster({
  id: 'two_tailed_rat',
  minHp: (a) => asc(a, 'tough', 18, 17),
  maxHp: (a) => asc(a, 'tough', 22, 21),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const scratchDmg = asc(a, 'deadly', 9, 8);
    const diseaseDmg = asc(a, 'deadly', 7, 6);
    m.props.turnsUntilSummonable = 2;
    m.props.callCount = 0;
    const scratch = new MoveState(
      'SCRATCH_MOVE',
      async (c, mm) => {
        mm.props.turnsUntilSummonable = ((mm.props.turnsUntilSummonable as number) ?? 2) - 1;
        await monsterAttack(c, mm, scratchDmg);
      },
      [{ kind: 'attack', damage: scratchDmg }],
    );
    const disease = new MoveState(
      'DISEASE_BITE_MOVE',
      async (c, mm) => {
        mm.props.turnsUntilSummonable = ((mm.props.turnsUntilSummonable as number) ?? 2) - 1;
        await monsterAttack(c, mm, diseaseDmg);
      },
      [{ kind: 'attack', damage: diseaseDmg }],
    );
    const screech = new MoveState(
      'SCREECH_MOVE',
      async (c, mm) => {
        mm.props.turnsUntilSummonable = ((mm.props.turnsUntilSummonable as number) ?? 2) - 1;
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'frail', 1, mm.creature);
        }
      },
      [{ kind: 'debuff' }],
    );
    const call = new MoveState(
      'CALL_FOR_BACKUP_MOVE',
      async (c, mm) => {
        const slot = ratFreeSlot(c);
        if (slot) await c.summonMonster('two_tailed_rat', { starterMoveIndex: -1 }, slot);
        let nextCount = ((mm.props.callCount as number) ?? 0) + 1;
        for (const e of c.enemies) {
          if (e.monster?.defId === 'two_tailed_rat') {
            nextCount = Math.max(nextCount, ((e.monster.props.callCount as number) ?? 0) + 1);
          }
        }
        for (const e of c.enemies) {
          if (e.monster?.defId === 'two_tailed_rat') e.monster.props.callCount = nextCount;
        }
      },
      [{ kind: 'summon' }],
    );
    const random = new RatBranchState();
    scratch.followUpId = 'RAND';
    disease.followUpId = 'RAND';
    screech.followUpId = 'RAND';
    call.followUpId = 'RAND';
    const starter = (m.props.starterMoveIndex as number) ?? -1;
    let initial = random;
    if (starter !== -1) {
      const idx = ((starter % 3) + 3) % 3;
      initial = idx === 0 ? scratch : idx === 1 ? disease : screech;
    }
    return new MonsterMachine([random, scratch, disease, screech, call], initial);
  },
});

// ---------------------------------------------------------------------------
// Underdocks elites & bosses
// ---------------------------------------------------------------------------

// Phantasmal Gardener: Skittish 6/7; slot decides opener (flail/bite/lash/enlarge).
registerMonster({
  id: 'phantasmal_gardener',
  minHp: (a) => asc(a, 'tough', 27, 26),
  maxHp: (a) => asc(a, 'tough', 32, 31),
  async afterAddedToRoom(c, m) {
    const amt = asc(m.props.ascension as number, 'tough', 7, 6);
    await Cmd.applyPower(c, m.creature, 'skittish', amt, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const biteDmg = 5;
    const lashDmg = 7;
    const enlargeStr = asc(a, 'deadly', 3, 2);
    const bite = new MoveState('BITE_MOVE', async (c, mm) => monsterAttack(c, mm, biteDmg), [{ kind: 'attack', damage: biteDmg }]);
    const lash = new MoveState('LASH_MOVE', async (c, mm) => monsterAttack(c, mm, lashDmg), [{ kind: 'attack', damage: lashDmg }]);
    const flail = new MoveState('FLAIL_MOVE', async (c, mm) => monsterAttack(c, mm, 1, 3), [
      { kind: 'attack', damage: 1, hits: 3 },
    ]);
    const enlarge = new MoveState(
      'ENLARGE_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'strength', enlargeStr, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    const initial = new ConditionalBranchState('INIT_MOVE');
    initial.add((_c, mm) => mm.creature.slotName === 'first', 'FLAIL_MOVE');
    initial.add((_c, mm) => mm.creature.slotName === 'second', 'BITE_MOVE');
    initial.add((_c, mm) => mm.creature.slotName === 'third', 'LASH_MOVE');
    initial.add((_c, mm) => mm.creature.slotName === 'fourth', 'ENLARGE_MOVE');
    bite.followUpId = 'LASH_MOVE';
    lash.followUpId = 'FLAIL_MOVE';
    flail.followUpId = 'ENLARGE_MOVE';
    enlarge.followUpId = 'BITE_MOVE';
    return new MonsterMachine([initial, bite, lash, flail, enlarge], initial);
  },
});

// Skulking Colony: Hardened Shell 20; Zoom -> Zoom -> Inertia (+Strength) -> Piercing Stabs x2 -> Zoom.
registerMonster({
  id: 'skulking_colony',
  minHp: (a) => asc(a, 'tough', 80, 75),
  maxHp: (a) => asc(a, 'tough', 80, 75),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'hardened_shell', 20, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const zoomDmg = asc(a, 'deadly', 16, 14);
    const inertiaDmg = asc(a, 'deadly', 11, 9);
    const stabsDmg = asc(a, 'deadly', 8, 7);
    const inertiaStr = asc(a, 'deadly', 4, 2);
    const zoom = new MoveState('ZOOM_MOVE', async (c, mm) => monsterAttack(c, mm, zoomDmg), [
      { kind: 'attack', damage: zoomDmg },
    ]);
    const zoom2 = new MoveState('ZOOM_MOVE_2', async (c, mm) => monsterAttack(c, mm, zoomDmg), [
      { kind: 'attack', damage: zoomDmg },
    ]);
    const inertia = new MoveState(
      'INERTIA_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, inertiaDmg);
        await Cmd.applyPower(c, mm.creature, 'strength', inertiaStr, mm.creature);
      },
      [{ kind: 'attack', damage: inertiaDmg }, { kind: 'buff' }],
    );
    const stabs = new MoveState('PIERCING_STABS_MOVE', async (c, mm) => monsterAttack(c, mm, stabsDmg, 2), [
      { kind: 'attack', damage: stabsDmg, hits: 2 },
    ]);
    zoom.followUpId = 'ZOOM_MOVE_2';
    zoom2.followUpId = 'INERTIA_MOVE';
    inertia.followUpId = 'PIERCING_STABS_MOVE';
    stabs.followUpId = 'ZOOM_MOVE';
    return new MonsterMachine([zoom, zoom2, inertia, stabs], zoom);
  },
});

// Terror Eel: Shriek 70/75; Crash (16/18) -> Thrash (3/4 x3 + Vigor 6) -> Crash.
// Crossing the Shriek threshold stuns it for a turn, then Terrorize (99 Vulnerable) -> Crash.
registerMonster({
  id: 'terror_eel',
  minHp: (a) => asc(a, 'tough', 150, 140),
  maxHp: (a) => asc(a, 'tough', 150, 140),
  async afterAddedToRoom(c, m) {
    const amt = asc(m.props.ascension as number, 'tough', 75, 70);
    await Cmd.applyPower(c, m.creature, 'shriek', amt, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const crashDmg = asc(a, 'deadly', 18, 16);
    const thrashDmg = asc(a, 'deadly', 4, 3);
    const crash = new MoveState('CRASH_MOVE', async (c, mm) => monsterAttack(c, mm, crashDmg), [
      { kind: 'attack', damage: crashDmg },
    ]);
    const thrash = new MoveState(
      'THRASH_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, thrashDmg, 3);
        await Cmd.applyPower(c, mm.creature, 'vigor', 6, mm.creature);
      },
      [{ kind: 'attack', damage: thrashDmg, hits: 3 }, { kind: 'buff' }],
    );
    const stun = new MoveState('STUN_MOVE', () => {}, [{ kind: 'stun' }]);
    const terror = new MoveState(
      'TERROR_MOVE',
      async (c, mm) => {
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'vulnerable', 99, mm.creature);
        }
      },
      [{ kind: 'debuff' }],
    );
    crash.followUpId = 'THRASH_MOVE';
    thrash.followUpId = 'CRASH_MOVE';
    stun.followUpId = 'TERROR_MOVE';
    terror.followUpId = 'CRASH_MOVE';
    return new MonsterMachine([crash, thrash, stun, terror], crash);
  },
});

// Lagavulin Matriarch: Plating 12 + Asleep 3; wakes when damaged or after sleeping.
registerMonster({
  id: 'lagavulin_matriarch',
  minHp: (a) => asc(a, 'tough', 233, 222),
  maxHp: (a) => asc(a, 'tough', 233, 222),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'plating', 12, m.creature);
    await Cmd.applyPower(c, m.creature, 'asleep', 3, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const slashDmg = asc(a, 'deadly', 21, 19);
    const slash2Dmg = asc(a, 'deadly', 14, 12);
    const slash2Block = asc(a, 'tough', 14, 12);
    const disDmg = asc(a, 'deadly', 10, 9);
    const sleep = new MoveState('SLEEP_MOVE', () => {}, [{ kind: 'sleep' }]);
    const slash = new MoveState('SLASH_MOVE', async (c, mm) => monsterAttack(c, mm, slashDmg), [
      { kind: 'attack', damage: slashDmg },
    ]);
    const slash2 = new MoveState(
      'SLASH2_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, slash2Dmg);
        await Cmd.gainBlock(c, mm.creature, slash2Block, VP.Move, null);
      },
      [{ kind: 'attack', damage: slash2Dmg }, { kind: 'defend' }],
    );
    const disembowel = new MoveState('DISEMBOWEL_MOVE', async (c, mm) => monsterAttack(c, mm, disDmg, 2), [
      { kind: 'attack', damage: disDmg, hits: 2 },
    ]);
    const soulSiphon = new MoveState(
      'SOUL_SIPHON_MOVE',
      async (c, mm) => {
        for (const target of [c.playerCreature]) {
          if (!target.alive) continue;
          await Cmd.applyPower(c, target, 'strength', -2, mm.creature);
          await Cmd.applyPower(c, target, 'dexterity', -2, mm.creature);
        }
        await Cmd.applyPower(c, mm.creature, 'strength', 2, mm.creature);
      },
      [{ kind: 'debuff' }, { kind: 'buff' }],
    );
    const stunned = new MoveState('STUNNED', () => {}, [{ kind: 'stun' }], null, true);
    const branch = new ConditionalBranchState('SLEEP_BRANCH');
    branch.add((_c, mm) => mm.creature.hasPower('asleep'), 'SLEEP_MOVE');
    branch.add(() => true, 'SLASH_MOVE');
    sleep.followUpId = 'SLEEP_BRANCH';
    slash.followUpId = 'DISEMBOWEL_MOVE';
    disembowel.followUpId = 'SLASH2_MOVE';
    slash2.followUpId = 'SOUL_SIPHON_MOVE';
    soulSiphon.followUpId = 'SLASH_MOVE';
    stunned.followUpId = 'SLASH_MOVE';
    return new MonsterMachine([branch, sleep, slash, slash2, disembowel, soulSiphon, stunned], sleep);
  },
});

// Soul Fysh: Beckon (Beckon to draw/discard) -> De-Gas -> Gaze (+Beckon) -> Fade (Intangible 2) -> Scream (Vulnerable 3).
registerMonster({
  id: 'soul_fysh',
  minHp: (a) => asc(a, 'tough', 221, 211),
  maxHp: (a) => asc(a, 'tough', 221, 211),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const deGasDmg = asc(a, 'deadly', 18, 16);
    const screamDmg = asc(a, 'deadly', 15, 13);
    const gazeDmg = asc(a, 'deadly', 8, 7);
    const addBeckon = (c: Combat, pile: 'draw' | 'discard' | 'hand') => {
      const card = c.generateCard('beckon', pile);
      if (pile === 'draw' && c.drawPile.length > 1) {
        const i = c.drawPile.indexOf(card);
        if (i >= 0) {
          c.drawPile.splice(i, 1);
          const pos = c.rngs.combatCardSelection.nextInt(c.drawPile.length + 1);
          c.drawPile.splice(pos, 0, card);
        }
      }
    };
    const beckon = new MoveState(
      'BECKON_MOVE',
      async (c, mm) => {
        addBeckon(c, 'draw');
        addBeckon(c, 'discard');
        c.addLog('log.enemyAddsCards', { n: 2, card: 'Beckon' });
      },
      [{ kind: 'status', count: 2 }],
    );
    const deGas = new MoveState('DE_GAS_MOVE', async (c, mm) => monsterAttack(c, mm, deGasDmg), [
      { kind: 'attack', damage: deGasDmg },
    ]);
    const gaze = new MoveState(
      'GAZE_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, gazeDmg);
        addBeckon(c, 'discard');
      },
      [{ kind: 'attack', damage: gazeDmg }, { kind: 'status', count: 1 }],
    );
    const fade = new MoveState(
      'FADE_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'intangible', 2, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    const scream = new MoveState(
      'SCREAM_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, screamDmg);
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'vulnerable', 3, mm.creature);
        }
      },
      [{ kind: 'attack', damage: screamDmg }, { kind: 'debuff' }],
    );
    beckon.followUpId = 'DE_GAS_MOVE';
    deGas.followUpId = 'GAZE_MOVE';
    gaze.followUpId = 'FADE_MOVE';
    fade.followUpId = 'SCREAM_MOVE';
    scream.followUpId = 'BECKON_MOVE';
    return new MonsterMachine([beckon, deGas, gaze, fade, scream], beckon);
  },
});

// Waterfall Giant: Pressurize (Steam Eruption 15/20) -> Stomp -> Ram -> Siphon -> Pressure Gun -> Pressure Up -> Stomp...
// On death its Steam Eruption triggers: it becomes stunned, then Explodes for the accumulated amount next turn.
registerMonster({
  id: 'waterfall_giant',
  minHp: (a) => asc(a, 'tough', 250, 240),
  maxHp: (a) => asc(a, 'tough', 250, 240),
  async afterAddedToRoom(_c, m) {
    const a = m.props.ascension as number;
    m.props.currentPressureGunDamage = asc(a, 'deadly', 23, 20);
    m.props.steamDamage = 0;
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const pressurizeAmt = asc(a, 'deadly', 20, 15);
    const stompDmg = asc(a, 'deadly', 16, 15);
    const ramDmg = asc(a, 'deadly', 11, 10);
    const pressureUpDmg = asc(a, 'deadly', 14, 13);
    const siphonHeal = asc(a, 'tough', 15, 10);
    const steamBoost = 3;
    const addSteam = async (c: Combat, mm: MonsterInst, n: number) => {
      await Cmd.applyPower(c, mm.creature, 'steam_eruption', n, mm.creature);
    };
    const pressurize = new MoveState(
      'PRESSURIZE_MOVE',
      async (c, mm) => {
        await addSteam(c, mm, pressurizeAmt);
      },
      [{ kind: 'buff' }],
    );
    const stomp = new MoveState(
      'STOMP_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, stompDmg);
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'weak', 1, mm.creature);
        }
        await addSteam(c, mm, steamBoost);
      },
      [{ kind: 'attack', damage: stompDmg }, { kind: 'debuff' }, { kind: 'buff' }],
    );
    const ram = new MoveState(
      'RAM_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, ramDmg);
        await addSteam(c, mm, steamBoost);
      },
      [{ kind: 'attack', damage: ramDmg }, { kind: 'buff' }],
    );
    const siphon = new MoveState(
      'SIPHON_MOVE',
      async (c, mm) => {
        await c.heal(mm.creature, siphonHeal);
        await addSteam(c, mm, steamBoost);
      },
      [{ kind: 'heal' }, { kind: 'buff' }],
    );
    const pressureGun = new MoveState(
      'PRESSURE_GUN_MOVE',
      async (c, mm) => {
        const dmg = (mm.props.currentPressureGunDamage as number) ?? 20;
        await monsterAttack(c, mm, dmg);
        mm.props.currentPressureGunDamage = dmg + 5;
        pressureGun.intents[0]!.damage = dmg + 5;
        await addSteam(c, mm, steamBoost);
      },
      [{ kind: 'attack', damage: (m.props.currentPressureGunDamage as number) ?? 20 }, { kind: 'buff' }],
    );
    const pressureUp = new MoveState(
      'PRESSURE_UP_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, pressureUpDmg);
        await addSteam(c, mm, steamBoost);
      },
      [{ kind: 'attack', damage: pressureUpDmg }, { kind: 'buff' }],
    );
    const aboutToBlow = new MoveState(
      'ABOUT_TO_BLOW_MOVE',
      async (c, mm) => {
        const dmg = (mm.props.steamDamage as number) ?? 0;
        const exp = mm.machine?.states['EXPLODE_MOVE'];
        if (exp && (exp as MoveState).intents[0]) (exp as MoveState).intents[0]!.damage = dmg;
      },
      [{ kind: 'stun' }],
      null,
      true,
    );
    const explode = new MoveState(
      'EXPLODE_MOVE',
      async (c, mm) => {
        const dmg = (mm.props.steamDamage as number) ?? 0;
        await monsterAttack(c, mm, dmg);
        const cr = mm.creature;
        cr.hp = 0;
        cr.block = 0;
        cr.powers = [];
      },
      [{ kind: 'deathBlow', damage: 0 }],
    );
    pressurize.followUpId = 'STOMP_MOVE';
    stomp.followUpId = 'RAM_MOVE';
    ram.followUpId = 'SIPHON_MOVE';
    siphon.followUpId = 'PRESSURE_GUN_MOVE';
    pressureGun.followUpId = 'PRESSURE_UP_MOVE';
    pressureUp.followUpId = 'STOMP_MOVE';
    aboutToBlow.followUpId = 'EXPLODE_MOVE';
    explode.followUpId = 'EXPLODE_MOVE';
    return new MonsterMachine(
      [pressurize, stomp, ram, siphon, pressureGun, pressureUp, explode, aboutToBlow],
      pressurize,
    );
  },
});

// ---------------------------------------------------------------------------
// Underdocks encounters (Act 2)
// ---------------------------------------------------------------------------

const uenc = (id: string, weak: boolean, build: EncounterDef['build'], kind: EncounterDef['kind'] = 'monster'): EncounterDef => ({
  id,
  nameKey: `encounter.${id}`,
  act: 'underdocks',
  weak,
  kind,
  build,
});

// Normal pool
registerEncounter(
  uenc('corpse_slugs_normal', false, (rng: Rng) => {
    const starter = rng.nextInt(3);
    return [
      { id: 'corpse_slug', props: { starterMoveIdx: starter % 3 } },
      { id: 'corpse_slug', props: { starterMoveIdx: (starter + 1) % 3 } },
      { id: 'corpse_slug', props: { starterMoveIdx: (starter + 2) % 3 } },
    ];
  }),
);
registerEncounter(uenc('cultists_normal', false, () => [{ id: 'calcified_cultist' }, { id: 'damp_cultist' }]));
registerEncounter(uenc('fossil_stalker', false, () => [{ id: 'fossil_stalker' }]));
registerEncounter(uenc('gremlin_merc', false, () => [{ id: 'gremlin_merc', slot: 'merc' }]));
registerEncounter(uenc('haunted_ship', false, () => [{ id: 'haunted_ship' }]));
registerEncounter(uenc('living_fog', false, () => [{ id: 'living_fog', slot: 'livingFog' }]));
registerEncounter(uenc('punch_construct', false, () => [{ id: 'punch_construct' }]));
registerEncounter(uenc('seapunk_normal', false, () => [{ id: 'calcified_cultist' }, { id: 'seapunk' }]));
registerEncounter(uenc('sewer_clam', false, () => [{ id: 'sewer_clam' }]));
registerEncounter(
  uenc('two_tailed_rats', false, (rng: Rng) => {
    const starter = rng.nextInt(3);
    const slots = ['third', 'fourth', 'fifth'];
    return [0, 1, 2].map((i) => ({
      id: 'two_tailed_rat',
      props: { starterMoveIndex: (starter + i) % 3 },
      slot: slots[i]!,
    }));
  }),
);

// Weak pool
registerEncounter(
  uenc('corpse_slugs_weak', true, (rng: Rng) => {
    const starter = rng.nextInt(3);
    return [
      { id: 'corpse_slug', props: { starterMoveIdx: starter % 3 } },
      { id: 'corpse_slug', props: { starterMoveIdx: (starter + 1) % 3 } },
    ];
  }),
);
registerEncounter(uenc('seapunk_weak', true, () => [{ id: 'seapunk' }]));
registerEncounter(uenc('sludge_spinner', true, () => [{ id: 'sludge_spinner' }]));
registerEncounter(
  uenc('toadpoles_weak', true, () => [
    { id: 'toadpole', props: { isFront: true } },
    { id: 'toadpole', props: { isFront: false } },
  ]),
);

// Elite pool
registerEncounter(
  uenc('phantasmal_gardeners', false, () => [
    { id: 'phantasmal_gardener', slot: 'first' },
    { id: 'phantasmal_gardener', slot: 'second' },
    { id: 'phantasmal_gardener', slot: 'third' },
    { id: 'phantasmal_gardener', slot: 'fourth' },
  ], 'elite'),
);
registerEncounter(uenc('skulking_colony', false, () => [{ id: 'skulking_colony' }], 'elite'));
registerEncounter(uenc('terror_eel', false, () => [{ id: 'terror_eel' }], 'elite'));

// Boss pool
registerEncounter(uenc('lagavulin_matriarch', false, () => [{ id: 'lagavulin_matriarch' }], 'boss'));
registerEncounter(uenc('soul_fysh', false, () => [{ id: 'soul_fysh' }], 'boss'));
registerEncounter(uenc('waterfall_giant', false, () => [{ id: 'waterfall_giant' }], 'boss'));
