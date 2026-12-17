/**
 * Monster definitions for Act 1 (Overgrowth) alpha slice.
 * Ported 1:1 from sts2-sim Models/Monsters/*.cs (HP ranges, ascension values, move state machines).
 */

import { registerMonster, registerEncounter, getCardDef, type EncounterDef } from '../registry';
import { Cmd, VP, MoveState, RandomBranchState, ConditionalBranchState, MonsterMachine, MonsterState, type Combat, type MonsterInst, type Creature, type CardInst } from '../combat';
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
// ---------------------------------------------------------------------------
// Event monsters (Underdocks / Hive / Glory / Shared events)
// Ported from Models/Monsters/{FakeMerchantMonster,MysteriousKnight,BattleFriendV1/V2/V3}.cs
// ---------------------------------------------------------------------------

// FakeMerchantMonster: Swipe 13 (15) -> RAND { Swipe, Spew Coins 2x8, Throw Relic 9 (10)+Frail 1, Enrage +2 Str (cd 3) }.
// Throw Relic is followed by RAND_ATTACK_MOVE (no Enrage branch).
registerMonster({
  id: 'fake_merchant_monster',
  minHp: (a) => asc(a, 'tough', 175, 165),
  maxHp: (a) => asc(a, 'tough', 175, 165),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const swipeDmg = asc(a, 'deadly', 15, 13);
    const throwDmg = asc(a, 'deadly', 10, 9);
    const swipe = new MoveState('SWIPE_MOVE', async (c, mm) => monsterAttack(c, mm, swipeDmg), [
      { kind: 'attack', damage: swipeDmg },
    ]);
    const spew = new MoveState('SPEW_COINS_MOVE', async (c, mm) => monsterAttack(c, mm, 2, 8), [
      { kind: 'attack', damage: 2, hits: 8 },
    ]);
    const throwRelic = new MoveState(
      'THROW_RELIC_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, throwDmg);
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'frail', 1, mm.creature, null);
        }
      },
      [{ kind: 'attack', damage: throwDmg }, { kind: 'debuff' }],
    );
    const enrage = new MoveState(
      'ENRAGE_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'strength', 2, mm.creature, null);
      },
      [{ kind: 'buff' }],
    );
    const random = new RandomBranchState('RAND_MOVE');
    random.add('SWIPE_MOVE', 'CannotRepeat', 1);
    random.add('SPEW_COINS_MOVE', 'CannotRepeat', 1);
    random.add('THROW_RELIC_MOVE', 'CannotRepeat', 1);
    random.add('ENRAGE_MOVE', 'CannotRepeat', 1, { cooldown: 3 });
    const randomAttack = new RandomBranchState('RAND_ATTACK_MOVE');
    randomAttack.add('SWIPE_MOVE', 'CannotRepeat', 1);
    randomAttack.add('SPEW_COINS_MOVE', 'CannotRepeat', 1);
    randomAttack.add('THROW_RELIC_MOVE', 'CannotRepeat', 1);
    swipe.followUpId = 'RAND_MOVE';
    spew.followUpId = 'RAND_MOVE';
    enrage.followUpId = 'RAND_MOVE';
    throwRelic.followUpId = 'RAND_ATTACK_MOVE';
    return new MonsterMachine([swipe, spew, throwRelic, enrage, random, randomAttack], swipe);
  },
});

// MysteriousKnight: Flail Knight (Ram 15/17 -> RAND { War Chant +3 Str, Flail 9/10 x2 (max 2), Ram (max 2) })
// with +6 Strength and 6 Plating applied on entering combat.
registerMonster({
  id: 'mysterious_knight',
  minHp: (a) => asc(a, 'tough', 108, 101),
  maxHp: (a) => asc(a, 'tough', 108, 101),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'strength', 6, m.creature);
    await Cmd.applyPower(c, m.creature, 'plating', 6, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const flailDmg = asc(a, 'deadly', 10, 9);
    const ramDmg = asc(a, 'deadly', 17, 15);
    const chant = new MoveState(
      'WAR_CHANT',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'strength', 3, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    const flail = new MoveState('FLAIL_MOVE', async (c, mm) => monsterAttack(c, mm, flailDmg, 2), [
      { kind: 'attack', damage: flailDmg, hits: 2 },
    ]);
    const ram = new MoveState('RAM_MOVE', async (c, mm) => monsterAttack(c, mm, ramDmg), [
      { kind: 'attack', damage: ramDmg },
    ]);
    const random = new RandomBranchState('RAND');
    chant.followUpId = 'RAND';
    flail.followUpId = 'RAND';
    ram.followUpId = 'RAND';
    random.add('WAR_CHANT', 'CannotRepeat', 1);
    random.add('FLAIL_MOVE', 'CanRepeatXTimes', 1, { maxTimes: 2 });
    random.add('RAM_MOVE', 'CanRepeatXTimes', 1, { maxTimes: 2 });
    return new MonsterMachine([chant, flail, ram, random], ram);
  },
});

// Battle Friend V1/V2/V3 (Battleworn Dummy): fixed HP 75/150/300, only IDLE (Stun intent);
// after 3 enemy turns the time-limit power expires and the dummy escapes (CreatureCmd.Escape).
function battleFriend(id: string, hp: number): void {
  registerMonster({
    id,
    minHp: () => hp,
    maxHp: () => hp,
    async afterAddedToRoom(c, m) {
      await Cmd.applyPower(c, m.creature, 'battleworn_dummy_time_limit', 3, null, null);
    },
    async afterEnemyTurnEnd(c, m) {
      const pw = m.creature.getPower('battleworn_dummy_time_limit');
      if (pw?.data?.shouldEscape === true) c.escapeEnemy(m.creature);
    },
    generateMachine() {
      const idle = new MoveState('IDLE', async () => {}, [{ kind: 'stun' }]);
      idle.followUpId = 'IDLE';
      return new MonsterMachine([idle], idle);
    },
  });
}

battleFriend('battle_friend_v1', 75);
battleFriend('battle_friend_v2', 150);
battleFriend('battle_friend_v3', 300);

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


// ---------------------------------------------------------------------------
// Hive (Act 3) monsters — ported from sts2-sim Models/Monsters
// ---------------------------------------------------------------------------

// Bowlbug Egg: Bite (8/7) + gain 8/7 Block.
registerMonster({
  id: 'bowlbug_egg',
  minHp: (a) => asc(a, 'tough', 23, 21),
  maxHp: (a) => asc(a, 'tough', 24, 22),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const dmg = asc(a, 'deadly', 8, 7);
    const blk = asc(a, 'deadly', 8, 7);
    const bite = new MoveState(
      'BITE_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, dmg);
        await Cmd.gainBlock(c, mm.creature, blk, VP.Move, null);
      },
      [{ kind: 'attack', damage: dmg }, { kind: 'defend' }],
    );
    bite.followUpId = 'BITE_MOVE';
    return new MonsterMachine([bite], bite);
  },
});

// Bowlbug Nectar: Thrash 3 -> Buff (Strength 16/15) -> Thrash 3 forever.
registerMonster({
  id: 'bowlbug_nectar',
  minHp: (a) => asc(a, 'tough', 36, 35),
  maxHp: (a) => asc(a, 'tough', 39, 38),
  generateMachine(m: MonsterInst) {
    const str = asc(m.props.ascension as number, 'deadly', 16, 15);
    const first = new MoveState('THRASH_MOVE', async (c, mm) => monsterAttack(c, mm, 3), [{ kind: 'attack', damage: 3 }]);
    const buff = new MoveState(
      'BUFF_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'strength', str, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    const second = new MoveState('THRASH2_MOVE', async (c, mm) => monsterAttack(c, mm, 3), [{ kind: 'attack', damage: 3 }]);
    first.followUpId = 'BUFF_MOVE';
    buff.followUpId = 'THRASH2_MOVE';
    second.followUpId = 'THRASH2_MOVE';
    return new MonsterMachine([first, buff, second], first);
  },
});

// Bowlbug Rock: Imbalanced 1; Headbutt 16/15; if the hit is fully blocked it becomes off balance,
// stuns itself for a turn, then headbutts again.
registerMonster({
  id: 'bowlbug_rock',
  minHp: (a) => asc(a, 'tough', 46, 45),
  maxHp: (a) => asc(a, 'tough', 49, 48),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'imbalanced', 1, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const dmg = asc(m.props.ascension as number, 'deadly', 16, 15);
    const headbutt = new MoveState(
      'HEADBUTT_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, dmg);
        if (mm.props.isOffBalance) c.stunMonster(mm, 'DIZZY_MOVE');
      },
      [{ kind: 'attack', damage: dmg }],
    );
    const dizzy = new MoveState(
      'DIZZY_MOVE',
      (_c, mm) => {
        mm.props.isOffBalance = false;
      },
      [{ kind: 'stun' }],
      'HEADBUTT_MOVE',
      true,
    );
    const branch = new ConditionalBranchState('POST_HEADBUTT');
    branch.add((_c, mm) => !!mm.props.isOffBalance, 'DIZZY_MOVE');
    branch.add(() => true, 'HEADBUTT_MOVE');
    headbutt.followUpId = 'POST_HEADBUTT';
    return new MonsterMachine([headbutt, dizzy, branch], headbutt);
  },
});

// Bowlbug Silk: opens Toxic Spit (Weak 1) <-> Thrash (5/4 x2).
registerMonster({
  id: 'bowlbug_silk',
  minHp: (a) => asc(a, 'tough', 41, 40),
  maxHp: (a) => asc(a, 'tough', 44, 43),
  generateMachine(m: MonsterInst) {
    const dmg = asc(m.props.ascension as number, 'deadly', 5, 4);
    const thrash = new MoveState('THRASH_MOVE', async (c, mm) => monsterAttack(c, mm, dmg, 2), [
      { kind: 'attack', damage: dmg, hits: 2 },
    ]);
    const spit = new MoveState(
      'TOXIC_SPIT_MOVE',
      async (c, mm) => {
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'weak', 1, mm.creature);
        }
      },
      [{ kind: 'debuff' }],
    );
    thrash.followUpId = 'TOXIC_SPIT_MOVE';
    spit.followUpId = 'THRASH_MOVE';
    return new MonsterMachine([thrash, spit], spit);
  },
});

// Chomper: Artifact 2; Clamp (9/8 x2) <-> Screech (3 Dazed to discard).
registerMonster({
  id: 'chomper',
  minHp: (a) => asc(a, 'tough', 63, 60),
  maxHp: (a) => asc(a, 'tough', 67, 64),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'artifact', 2, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const dmg = asc(m.props.ascension as number, 'deadly', 9, 8);
    const clamp = new MoveState('CLAMP_MOVE', async (c, mm) => monsterAttack(c, mm, dmg, 2), [
      { kind: 'attack', damage: dmg, hits: 2 },
    ]);
    const screech = new MoveState(
      'SCREECH_MOVE',
      async (c) => {
        for (let i = 0; i < 3; i++) c.generateCard('dazed', 'discard');
        c.addLog('log.enemyAddsCards', { n: 3, card: 'Dazed' });
      },
      [{ kind: 'status', count: 3 }],
    );
    clamp.followUpId = 'SCREECH_MOVE';
    screech.followUpId = 'CLAMP_MOVE';
    return new MonsterMachine([clamp, screech], m.props.screamFirst ? screech : clamp);
  },
});

// Decimillipede Segment: Reattach 25; Writhe (6/5 x2) -> Constrict (9/8 + Weak 1) -> Bulk (7/6 + Strength 2).
registerMonster({
  id: 'decimillipede_segment',
  minHp: (a) => asc(a, 'tough', 46, 40),
  maxHp: (a) => asc(a, 'tough', 52, 46),
  async afterAddedToRoom(c, m) {
    const minHp = asc(m.props.ascension as number, 'tough', 46, 40);
    const maxHp = asc(m.props.ascension as number, 'tough', 52, 46);
    let hp = m.creature.maxHp;
    if (hp % 2 === 1) hp += 1;
    const teammates = (c.enemies as Creature[]).filter((e) => e !== m.creature);
    while (teammates.some((t) => t.maxHp === hp)) {
      hp += 2;
      if (hp > maxHp) hp = minHp;
    }
    m.creature.maxHp = hp;
    m.creature.hp = hp;
    await Cmd.applyPower(c, m.creature, 'reattach', 25, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const writheDmg = asc(a, 'deadly', 6, 5);
    const bulkDmg = asc(a, 'deadly', 7, 6);
    const constrictDmg = asc(a, 'deadly', 9, 8);
    const writhe = new MoveState('WRITHE_MOVE', async (c, mm) => monsterAttack(c, mm, writheDmg, 2), [
      { kind: 'attack', damage: writheDmg, hits: 2 },
    ]);
    const bulk = new MoveState(
      'BULK_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, bulkDmg);
        await Cmd.applyPower(c, mm.creature, 'strength', 2, mm.creature);
      },
      [{ kind: 'attack', damage: bulkDmg }, { kind: 'buff' }],
    );
    const constrict = new MoveState(
      'CONSTRICT_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, constrictDmg);
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'weak', 1, mm.creature);
        }
      },
      [{ kind: 'attack', damage: constrictDmg }, { kind: 'debuff' }],
    );
    const dead = new MoveState('DEAD_MOVE', () => {}, []);
    const reattach = new MoveState(
      'REATTACH_MOVE',
      async (c, mm) => {
        await c.heal(mm.creature, 25);
      },
      [{ kind: 'heal' }],
      'RAND',
      true,
    );
    const random = new RandomBranchState('RAND');
    random.add('WRITHE_MOVE', 'CannotRepeat', 1);
    random.add('BULK_MOVE', 'CannotRepeat', 1);
    random.add('CONSTRICT_MOVE', 'CannotRepeat', 1);
    writhe.followUpId = 'CONSTRICT_MOVE';
    constrict.followUpId = 'BULK_MOVE';
    bulk.followUpId = 'WRITHE_MOVE';
    dead.followUpId = 'REATTACH_MOVE';
    const idx = ((m.props.starterMoveIdx as number) ?? 0) % 3;
    const initial = idx === 0 ? writhe : idx === 1 ? bulk : constrict;
    return new MonsterMachine([writhe, bulk, constrict, dead, reattach, random], initial);
  },
});

// Entomancer: Personal Hive 1; Pheromone Spit (Personal Hive +1 & Str 1, or Str 2 at 3) ->
// Bees (3 x 8/7) -> Spear (20/18).
registerMonster({
  id: 'entomancer',
  minHp: (a) => asc(a, 'tough', 165, 145),
  maxHp: (a) => asc(a, 'tough', 165, 145),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'personal_hive', 1, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const spearDmg = asc(a, 'deadly', 20, 18);
    const beesHits = asc(a, 'deadly', 8, 7);
    const pheromone = new MoveState(
      'PHEROMONE_SPIT_MOVE',
      async (c, mm) => {
        const hive = mm.creature.getPower('personal_hive');
        if (!hive || hive.amount >= 3) {
          await Cmd.applyPower(c, mm.creature, 'strength', 2, mm.creature);
          return;
        }
        await Cmd.applyPower(c, mm.creature, 'personal_hive', 1, mm.creature);
        await Cmd.applyPower(c, mm.creature, 'strength', 1, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    const bees = new MoveState('BEES_MOVE', async (c, mm) => monsterAttack(c, mm, 3, beesHits), [
      { kind: 'attack', damage: 3, hits: beesHits },
    ]);
    const spear = new MoveState('SPEAR_MOVE', async (c, mm) => monsterAttack(c, mm, spearDmg), [
      { kind: 'attack', damage: spearDmg },
    ]);
    pheromone.followUpId = 'BEES_MOVE';
    bees.followUpId = 'SPEAR_MOVE';
    spear.followUpId = 'PHEROMONE_SPIT_MOVE';
    return new MonsterMachine([pheromone, bees, spear], bees);
  },
});

// Exoskeleton: Hard to Kill 9; Skitter (1 x 4/3), Mandibles (9/8), Enrage (Str 2); opener depends on slot.
registerMonster({
  id: 'exoskeleton',
  minHp: (a) => asc(a, 'tough', 26, 24),
  maxHp: (a) => asc(a, 'tough', 30, 28),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'hard_to_kill', 9, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const hits = asc(a, 'deadly', 4, 3);
    const mandDmg = asc(a, 'deadly', 9, 8);
    const skitter = new MoveState('SKITTER_MOVE', async (c, mm) => monsterAttack(c, mm, 1, hits), [
      { kind: 'attack', damage: 1, hits },
    ]);
    const mandibles = new MoveState('MANDIBLES_MOVE', async (c, mm) => monsterAttack(c, mm, mandDmg), [
      { kind: 'attack', damage: mandDmg },
    ]);
    const enrage = new MoveState(
      'ENRAGE_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'strength', 2, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    const random = new RandomBranchState('RAND');
    random.add('SKITTER_MOVE', 'CannotRepeat', 1);
    random.add('MANDIBLES_MOVE', 'CannotRepeat', 1);
    const initial = new ConditionalBranchState('INIT_MOVE');
    initial.add((_c, mm) => mm.creature.slotName === 'first', 'SKITTER_MOVE');
    initial.add((_c, mm) => mm.creature.slotName === 'second', 'MANDIBLES_MOVE');
    initial.add((_c, mm) => mm.creature.slotName === 'third', 'ENRAGE_MOVE');
    initial.add(() => true, 'RAND');
    skitter.followUpId = 'RAND';
    mandibles.followUpId = 'ENRAGE_MOVE';
    enrage.followUpId = 'RAND';
    return new MonsterMachine([initial, random, skitter, mandibles, enrage], initial);
  },
});

// Hunter Killer: Tenderizing Goop (Tender 1 to player) then random Bite (19/17) / Puncture (8/7 x3).
registerMonster({
  id: 'hunter_killer',
  minHp: (a) => asc(a, 'tough', 126, 121),
  maxHp: (a) => asc(a, 'tough', 126, 121),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const biteDmg = asc(a, 'deadly', 19, 17);
    const punctureDmg = asc(a, 'deadly', 8, 7);
    const goop = new MoveState(
      'TENDERIZING_GOOP_MOVE',
      async (c, mm) => {
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'tender', 1, mm.creature);
        }
      },
      [{ kind: 'debuff' }],
    );
    const bite = new MoveState('BITE_MOVE', async (c, mm) => monsterAttack(c, mm, biteDmg), [
      { kind: 'attack', damage: biteDmg },
    ]);
    const puncture = new MoveState('PUNCTURE_MOVE', async (c, mm) => monsterAttack(c, mm, punctureDmg, 3), [
      { kind: 'attack', damage: punctureDmg, hits: 3 },
    ]);
    const random = new RandomBranchState('RAND');
    random.add('BITE_MOVE', 'CannotRepeat', 1);
    random.add('PUNCTURE_MOVE', 'CanRepeatForever', 2);
    goop.followUpId = 'RAND';
    bite.followUpId = 'RAND';
    puncture.followUpId = 'RAND';
    return new MonsterMachine([goop, bite, puncture, random], goop);
  },
});

// Infested Prism: Vital Spark 3/2; Jab -> Jab -> Whirlwind (6/5 x3) -> Pulsate (10/8 + Vulnerable 1 + Vital Spark).
registerMonster({
  id: 'infested_prism',
  minHp: (a) => asc(a, 'tough', 171, 161),
  maxHp: (a) => asc(a, 'tough', 171, 161),
  async afterAddedToRoom(c, m) {
    const amt = asc(m.props.ascension as number, 'deadly', 3, 2);
    await Cmd.applyPower(c, m.creature, 'vital_spark', amt, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const jabDmg = asc(a, 'deadly', 17, 15);
    const whirlDmg = asc(a, 'deadly', 6, 5);
    const pulsateDmg = asc(a, 'deadly', 10, 8);
    const sparkAmt = asc(a, 'deadly', 3, 2);
    const jab = new MoveState('JAB_MOVE', async (c, mm) => monsterAttack(c, mm, jabDmg), [
      { kind: 'attack', damage: jabDmg },
    ]);
    const jab2 = new MoveState('JAB_MOVE_2', async (c, mm) => monsterAttack(c, mm, jabDmg), [
      { kind: 'attack', damage: jabDmg },
    ]);
    const whirlwind = new MoveState('WHIRLWIND_MOVE', async (c, mm) => monsterAttack(c, mm, whirlDmg, 3), [
      { kind: 'attack', damage: whirlDmg, hits: 3 },
    ]);
    const pulsate = new MoveState(
      'PULSATE_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, pulsateDmg);
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'vulnerable', 1, mm.creature);
        }
        await Cmd.applyPower(c, mm.creature, 'vital_spark', sparkAmt, mm.creature);
      },
      [{ kind: 'attack', damage: pulsateDmg }, { kind: 'debuff' }, { kind: 'buff' }],
    );
    jab.followUpId = 'JAB_MOVE_2';
    jab2.followUpId = 'WHIRLWIND_MOVE';
    whirlwind.followUpId = 'PULSATE_MOVE';
    pulsate.followUpId = 'JAB_MOVE';
    return new MonsterMachine([jab, jab2, whirlwind, pulsate], jab);
  },
});

// Ovicopter: Lay Eggs (up to 3 Tough Eggs) -> Smash (17/16) -> Tenderizer (8/7 + Vulnerable 2) ->
// (Summon Branch: Lay Eggs while <=3 allies alive, else Nutritional Paste Str 4/3) -> Smash.
registerMonster({
  id: 'ovicopter',
  minHp: (a) => asc(a, 'tough', 126, 124),
  maxHp: (a) => asc(a, 'tough', 132, 130),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const smashDmg = asc(a, 'deadly', 17, 16);
    const tenderDmg = asc(a, 'deadly', 8, 7);
    const pasteStr = asc(a, 'deadly', 4, 3);
    const lay = new MoveState(
      'LAY_EGGS_MOVE',
      async (c, mm) => {
        const slots = ['egg5', 'egg4', 'egg3', 'egg2', 'egg1'];
        for (let i = 0; i < 3; i++) {
          const slot = slots.find((cand) => !c.enemies.some((e) => e.alive && e.slotName === cand));
          if (!slot) return;
          const egg = await c.summonMonster('tough_egg', {}, slot);
          await Cmd.applyPower(c, egg, 'minion', 1, mm.creature);
        }
      },
      [{ kind: 'summon' }],
    );
    const smash = new MoveState('SMASH_MOVE', async (c, mm) => monsterAttack(c, mm, smashDmg), [
      { kind: 'attack', damage: smashDmg },
    ]);
    const tenderizer = new MoveState(
      'TENDERIZER_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, tenderDmg);
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'vulnerable', 2, mm.creature);
        }
      },
      [{ kind: 'attack', damage: tenderDmg }, { kind: 'debuff' }],
    );
    const paste = new MoveState(
      'NUTRITIONAL_PASTE_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'strength', pasteStr, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    const branch = new ConditionalBranchState('SUMMON_BRANCH_STATE');
    branch.add((c) => c.enemies.filter((e) => e.alive).length <= 3, 'LAY_EGGS_MOVE');
    branch.add(() => true, 'NUTRITIONAL_PASTE_MOVE');
    lay.followUpId = 'SMASH_MOVE';
    paste.followUpId = 'SMASH_MOVE';
    smash.followUpId = 'TENDERIZER_MOVE';
    tenderizer.followUpId = 'SUMMON_BRANCH_STATE';
    return new MonsterMachine([lay, smash, tenderizer, paste, branch], lay);
  },
});

// Tough Egg: Hatch (turns into 19-23 HP hatchling) -> Nibble (5/4) forever.
registerMonster({
  id: 'tough_egg',
  minHp: (a) => asc(a, 'tough', 15, 14),
  maxHp: (a) => asc(a, 'tough', 19, 18),
  async afterAddedToRoom(c, m) {
    if (!m.props.isHatched) {
      await Cmd.applyPower(c, m.creature, 'hatch', 2, m.creature);
    } else {
      hatchEgg(c, m);
    }
  },
  generateMachine(m: MonsterInst) {
    const dmg = asc(m.props.ascension as number, 'deadly', 5, 4);
    const hatch = new MoveState(
      'HATCH_MOVE',
      (c, mm) => {
        mm.props.isHatched = true;
        const hatchPower = mm.creature.getPower('hatch');
        if (hatchPower) c.removePower(hatchPower);
        mm.creature.powers = mm.creature.powers.filter((p) => p.defId === 'minion');
        hatchEgg(c, mm);
      },
      [{ kind: 'summon' }],
    );
    const nibble = new MoveState('NIBBLE_MOVE', async (c, mm) => monsterAttack(c, mm, dmg), [
      { kind: 'attack', damage: dmg },
    ]);
    hatch.followUpId = 'NIBBLE_MOVE';
    nibble.followUpId = 'NIBBLE_MOVE';
    return new MonsterMachine([hatch, nibble], m.props.isHatched ? nibble : hatch);
  },
});

function hatchEgg(c: Combat, m: MonsterInst): void {
  const a = m.props.ascension as number;
  const minHp = asc(a, 'tough', 20, 19);
  const maxHp = asc(a, 'tough', 23, 22);
  const hp = c.rngs.niche.nextIntRange(minHp, maxHp + 1);
  m.creature.maxHp = hp;
  m.creature.hp = hp;
}

// Kaiser Crab (Crusher + Rocket)
registerMonster({
  id: 'crusher',
  minHp: (a) => asc(a, 'tough', 219, 209),
  maxHp: (a) => asc(a, 'tough', 219, 209),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'back_attack_left', 1, m.creature);
    await Cmd.applyPower(c, m.creature, 'crab_rage', 1, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const thrashDmg = asc(a, 'deadly', 14, 12);
    const stingDmg = asc(a, 'deadly', 7, 6);
    const adaptStr = asc(a, 'deadly', 3, 2);
    const guardedDmg = asc(a, 'deadly', 14, 12);
    const thrash = new MoveState('THRASH_MOVE', async (c, mm) => monsterAttack(c, mm, thrashDmg), [
      { kind: 'attack', damage: thrashDmg },
    ]);
    const enlarge = new MoveState('ENLARGING_STRIKE_MOVE', async (c, mm) => monsterAttack(c, mm, 4), [
      { kind: 'attack', damage: 4 },
    ]);
    const sting = new MoveState(
      'BUG_STING_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, stingDmg, 2);
        for (const target of [c.playerCreature]) {
          if (!target.alive) continue;
          await Cmd.applyPower(c, target, 'weak', 2, mm.creature);
          await Cmd.applyPower(c, target, 'frail', 2, mm.creature);
        }
      },
      [{ kind: 'attack', damage: stingDmg, hits: 2 }, { kind: 'debuff' }],
    );
    const adapt = new MoveState(
      'ADAPT_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'strength', adaptStr, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    const guarded = new MoveState(
      'GUARDED_STRIKE_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, guardedDmg);
        await Cmd.gainBlock(c, mm.creature, 18, VP.Move, null);
      },
      [{ kind: 'attack', damage: guardedDmg }, { kind: 'defend' }],
    );
    thrash.followUpId = 'ENLARGING_STRIKE_MOVE';
    enlarge.followUpId = 'BUG_STING_MOVE';
    sting.followUpId = 'ADAPT_MOVE';
    adapt.followUpId = 'GUARDED_STRIKE_MOVE';
    guarded.followUpId = 'THRASH_MOVE';
    return new MonsterMachine([thrash, enlarge, sting, adapt, guarded], thrash);
  },
});

registerMonster({
  id: 'rocket',
  minHp: (a) => asc(a, 'tough', 209, 199),
  maxHp: (a) => asc(a, 'tough', 209, 199),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, c.playerCreature, 'surrounded', 1, m.creature);
    await Cmd.applyPower(c, m.creature, 'back_attack_right', 1, m.creature);
    await Cmd.applyPower(c, m.creature, 'crab_rage', 1, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const calcDmg = asc(a, 'deadly', 4, 3);
    const smashDmg = asc(a, 'deadly', 20, 18);
    const chargeStr = asc(a, 'deadly', 3, 2);
    const clawDmg = asc(a, 'deadly', 35, 31);
    const calculating = new MoveState('CALCULATING_MOVE', async (c, mm) => monsterAttack(c, mm, calcDmg), [
      { kind: 'attack', damage: calcDmg },
    ]);
    const precise = new MoveState('PRECISE_SMASH_MOVE', async (c, mm) => monsterAttack(c, mm, smashDmg), [
      { kind: 'attack', damage: smashDmg },
    ]);
    const precise2 = new MoveState('PRECISE_SMASH_MOVE_2', async (c, mm) => monsterAttack(c, mm, smashDmg), [
      { kind: 'attack', damage: smashDmg },
    ]);
    const charge = new MoveState(
      'CHARGE_UP_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'strength', chargeStr, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    const claw = new MoveState('ROCKET_CLAW_MOVE', async (c, mm) => monsterAttack(c, mm, clawDmg), [
      { kind: 'attack', damage: clawDmg },
    ]);
    const recharge = new MoveState('RECHARGE_MOVE', () => {}, [{ kind: 'sleep' }]);
    calculating.followUpId = 'PRECISE_SMASH_MOVE';
    precise.followUpId = 'CHARGE_UP_MOVE';
    charge.followUpId = 'ROCKET_CLAW_MOVE';
    claw.followUpId = 'RECHARGE_MOVE';
    recharge.followUpId = 'CALCULATING_MOVE';
    return new MonsterMachine([calculating, precise, precise2, charge, claw, recharge], calculating);
  },
});

// Knowledge Demon: Curse of Knowledge (Disintegration 6/8 + counter and Mind Rot / Sloth / Waste Away) ->
// Slap (18/17) -> Knowledge Overwhelming (9/8 x3) -> Ponder (13/11 + Heal 30 + Str 3/2) -> ...
registerMonster({
  id: 'knowledge_demon',
  minHp: (a) => asc(a, 'tough', 399, 379),
  maxHp: (a) => asc(a, 'tough', 399, 379),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const slapDmg = asc(a, 'deadly', 18, 17);
    const overwhelmDmg = asc(a, 'deadly', 9, 8);
    const ponderDmg = asc(a, 'deadly', 13, 11);
    const ponderStr = asc(a, 'deadly', 3, 2);
    m.props.curseCounter = 0;
    const curse = new MoveState(
      'CURSE_OF_KNOWLEDGE_MOVE',
      async (c, mm) => {
        const cnt = (mm.props.curseCounter as number) ?? 0;
        const player = c.playerCreature;
        if (player.alive) {
          await Cmd.applyPower(c, player, 'disintegration', 6 + cnt, mm.creature);
          if (cnt === 0) await Cmd.applyPower(c, player, 'mind_rot', 1, mm.creature);
          else if (cnt === 1) await Cmd.applyPower(c, player, 'sloth', 3, mm.creature);
          else await Cmd.applyPower(c, player, 'waste_away', 1, mm.creature);
        }
        mm.props.curseCounter = cnt + 1;
      },
      [{ kind: 'debuff' }],
    );
    const slap = new MoveState('SLAP_MOVE', async (c, mm) => monsterAttack(c, mm, slapDmg), [
      { kind: 'attack', damage: slapDmg },
    ]);
    const overwhelming = new MoveState(
      'KNOWLEDGE_OVERWHELMING_MOVE',
      async (c, mm) => monsterAttack(c, mm, overwhelmDmg, 3),
      [{ kind: 'attack', damage: overwhelmDmg, hits: 3 }],
    );
    const ponder = new MoveState(
      'PONDER_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, ponderDmg);
        await c.heal(mm.creature, 30);
        await Cmd.applyPower(c, mm.creature, 'strength', ponderStr, mm.creature);
      },
      [{ kind: 'attack', damage: ponderDmg }, { kind: 'heal' }, { kind: 'buff' }],
    );
    const branch = new ConditionalBranchState('POST_PONDER');
    branch.add((_c, mm) => ((mm.props.curseCounter as number) ?? 0) < 3, 'CURSE_OF_KNOWLEDGE_MOVE');
    branch.add(() => true, 'SLAP_MOVE');
    curse.followUpId = 'SLAP_MOVE';
    slap.followUpId = 'KNOWLEDGE_OVERWHELMING_MOVE';
    overwhelming.followUpId = 'PONDER_MOVE';
    ponder.followUpId = 'POST_PONDER';
    return new MonsterMachine([curse, slap, overwhelming, ponder, branch], curse);
  },
});

// Louse Progenitor: Curl Up 18/14; Web Cannon (10/9 + Frail 2) -> Curl and Grow (Block 18/14 + Str 7/5) ->
// Pounce (16/14).
registerMonster({
  id: 'louse_progenitor',
  minHp: (a) => asc(a, 'tough', 138, 134),
  maxHp: (a) => asc(a, 'tough', 141, 136),
  async afterAddedToRoom(c, m) {
    const blk = asc(m.props.ascension as number, 'tough', 18, 14);
    await Cmd.applyPower(c, m.creature, 'curl_up', blk, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const webDmg = asc(a, 'deadly', 10, 9);
    const pounceDmg = asc(a, 'deadly', 16, 14);
    const curlBlk = asc(a, 'tough', 18, 14);
    const curlStr = asc(a, 'deadly', 7, 5);
    const web = new MoveState(
      'WEB_CANNON_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, webDmg);
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'frail', 2, mm.creature);
        }
      },
      [{ kind: 'attack', damage: webDmg }, { kind: 'debuff' }],
    );
    const curl = new MoveState(
      'CURL_AND_GROW_MOVE',
      async (c, mm) => {
        await Cmd.gainBlock(c, mm.creature, curlBlk, VP.Move, null);
        await Cmd.applyPower(c, mm.creature, 'strength', curlStr, mm.creature);
        mm.props.curled = true;
      },
      [{ kind: 'defend' }, { kind: 'buff' }],
    );
    const pounce = new MoveState('POUNCE_MOVE', async (c, mm) => monsterAttack(c, mm, pounceDmg), [
      { kind: 'attack', damage: pounceDmg },
    ]);
    web.followUpId = 'CURL_AND_GROW_MOVE';
    curl.followUpId = 'POUNCE_MOVE';
    pounce.followUpId = 'WEB_CANNON_MOVE';
    return new MonsterMachine([web, curl, pounce], web);
  },
});

// Myte: Toxic (2 Toxic to hand) / Suck (second slot) -> Bite (15/13) -> Suck (6/4 + Str 3/2).
registerMonster({
  id: 'myte',
  minHp: (a) => asc(a, 'tough', 64, 61),
  maxHp: (a) => asc(a, 'tough', 69, 67),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const biteDmg = asc(a, 'deadly', 15, 13);
    const suckDmg = asc(a, 'deadly', 6, 4);
    const suckStr = asc(a, 'deadly', 3, 2);
    const toxic = new MoveState(
      'TOXIC_MOVE',
      async (c) => {
        for (let i = 0; i < 2; i++) c.generateCard('toxic', 'hand');
        c.addLog('log.enemyAddsCards', { n: 2, card: 'Toxic' });
      },
      [{ kind: 'status', count: 2 }],
    );
    const bite = new MoveState('BITE_MOVE', async (c, mm) => monsterAttack(c, mm, biteDmg), [
      { kind: 'attack', damage: biteDmg },
    ]);
    const suck = new MoveState(
      'SUCK_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, suckDmg);
        await Cmd.applyPower(c, mm.creature, 'strength', suckStr, mm.creature);
      },
      [{ kind: 'attack', damage: suckDmg }, { kind: 'buff' }],
    );
    toxic.followUpId = 'BITE_MOVE';
    bite.followUpId = 'SUCK_MOVE';
    suck.followUpId = 'TOXIC_MOVE';
    const initial = new ConditionalBranchState('INIT_MOVE');
    initial.add((_c, mm) => mm.creature.slotName === 'second', 'SUCK_MOVE');
    initial.add(() => true, 'TOXIC_MOVE');
    return new MonsterMachine([initial, toxic, bite, suck], initial);
  },
});

// Slumbering Beetle: Plating 18/15 + Slumber 3. Sleeps until woken (stunned) or Slumber runs out (Roll Out).
registerMonster({
  id: 'slumbering_beetle',
  minHp: (a) => asc(a, 'tough', 89, 86),
  maxHp: (a) => asc(a, 'tough', 89, 86),
  async afterAddedToRoom(c, m) {
    const plating = asc(m.props.ascension as number, 'tough', 18, 15);
    await Cmd.applyPower(c, m.creature, 'plating', plating, m.creature);
    await Cmd.applyPower(c, m.creature, 'slumber', 3, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const dmg = asc(m.props.ascension as number, 'deadly', 18, 16);
    const snore = new MoveState('SNORE_MOVE', () => {}, [{ kind: 'sleep' }]);
    const roll = new MoveState(
      'ROLL_OUT_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, dmg);
        await Cmd.applyPower(c, mm.creature, 'strength', 2, mm.creature);
      },
      [{ kind: 'attack', damage: dmg }, { kind: 'buff' }],
    );
    const wakeStunned = new MoveState(
      'WAKE_STUNNED',
      (c, mm) => {
        const plating = mm.creature.getPower('plating');
        if (plating) c.removePower(plating);
      },
      [{ kind: 'stun' }],
      'ROLL_OUT_MOVE',
      true,
    );
    const branch = new ConditionalBranchState('SLEEP_CHECK');
    branch.add((_c, mm) => mm.creature.hasPower('slumber'), 'SNORE_MOVE');
    branch.add(() => true, 'ROLL_OUT_MOVE');
    snore.followUpId = 'SLEEP_CHECK';
    roll.followUpId = 'ROLL_OUT_MOVE';
    return new MonsterMachine([branch, snore, roll, wakeStunned], branch);
  },
});

// Spiny Toad: Protruding Spikes (Thorns 5) -> Spike Explosion (25/23, -5 Thorns) -> Tongue Lash (19/17).
registerMonster({
  id: 'spiny_toad',
  minHp: (a) => asc(a, 'tough', 121, 116),
  maxHp: (a) => asc(a, 'tough', 124, 119),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const expDmg = asc(a, 'deadly', 25, 23);
    const lashDmg = asc(a, 'deadly', 19, 17);
    const spikes = new MoveState(
      'PROTRUDING_SPIKES_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'thorns', 5, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    const explosion = new MoveState(
      'SPIKE_EXPLOSION_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, expDmg);
        const thorns = mm.creature.getPower('thorns');
        if (thorns) {
          thorns.amount -= 5;
          if (thorns.amount <= 0) c.removePower(thorns);
        }
      },
      [{ kind: 'attack', damage: expDmg }],
    );
    const lash = new MoveState('TONGUE_LASH_MOVE', async (c, mm) => monsterAttack(c, mm, lashDmg), [
      { kind: 'attack', damage: lashDmg },
    ]);
    spikes.followUpId = 'SPIKE_EXPLOSION_MOVE';
    explosion.followUpId = 'TONGUE_LASH_MOVE';
    lash.followUpId = 'PROTRUDING_SPIKES_MOVE';
    return new MonsterMachine([spikes, explosion, lash], spikes);
  },
});

function randomDrawInsert(c: Combat, card: CardInst): void {
  if (c.drawPile.length <= 1) return;
  const i = c.drawPile.indexOf(card);
  if (i < 0) return;
  c.drawPile.splice(i, 1);
  const pos = c.rngs.combatCardSelection.nextInt(c.drawPile.length + 1);
  c.drawPile.splice(pos, 0, card);
}

// The Insatiable: Liquify Ground (Sandpit 4 + 6 Frantic Escape) -> Thrash (9/8 x2) -> Lunging Bite (31/28) ->
// Salivate (Str 3/2) -> Thrash (9/8 x2) -> Thrash...
registerMonster({
  id: 'the_insatiable',
  minHp: (a) => asc(a, 'tough', 341, 321),
  maxHp: (a) => asc(a, 'tough', 341, 321),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const thrashDmg = asc(a, 'deadly', 9, 8);
    const biteDmg = asc(a, 'deadly', 31, 28);
    const salivateStr = asc(a, 'deadly', 3, 2);
    const liquify = new MoveState(
      'LIQUIFY_GROUND_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'sandpit', 4, mm.creature);
        const sp = mm.creature.getPower('sandpit');
        if (sp) sp.data = { ...(sp.data ?? {}), target: c.playerCreature };
        for (let i = 0; i < 6; i++) {
          const card = c.generateCard('frantic_escape', i < 3 ? 'draw' : 'discard');
          if (i < 3) randomDrawInsert(c, card);
        }
      },
      [{ kind: 'buff' }, { kind: 'status', count: 6 }],
    );
    const thrash1 = new MoveState('THRASH_MOVE', async (c, mm) => monsterAttack(c, mm, thrashDmg, 2), [
      { kind: 'attack', damage: thrashDmg, hits: 2 },
    ]);
    const bite = new MoveState('LUNGING_BITE_MOVE', async (c, mm) => monsterAttack(c, mm, biteDmg), [
      { kind: 'attack', damage: biteDmg },
    ]);
    const salivate = new MoveState(
      'SALIVATE_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'strength', salivateStr, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    const thrash2 = new MoveState('THRASH_MOVE_2', async (c, mm) => monsterAttack(c, mm, thrashDmg, 2), [
      { kind: 'attack', damage: thrashDmg, hits: 2 },
    ]);
    liquify.followUpId = 'THRASH_MOVE';
    thrash1.followUpId = 'LUNGING_BITE_MOVE';
    bite.followUpId = 'SALIVATE_MOVE';
    salivate.followUpId = 'THRASH_MOVE_2';
    thrash2.followUpId = 'THRASH_MOVE';
    return new MonsterMachine([liquify, thrash1, bite, salivate, thrash2], liquify);
  },
});

// Parafright: Illusion 1; Slam 17/16 forever.
registerMonster({
  id: 'parafright',
  minHp: () => 21,
  maxHp: () => 21,
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'illusion', 1, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const dmg = asc(m.props.ascension as number, 'deadly', 17, 16);
    const slam = new MoveState('SLAM_MOVE', async (c, mm) => monsterAttack(c, mm, dmg), [
      { kind: 'attack', damage: dmg },
    ]);
    slam.followUpId = 'SLAM_MOVE';
    return new MonsterMachine([slam], slam);
  },
});

// The Obscura: Illusion (summon Parafright) then random Piercing Gaze (11/10) / Wail (all allies +3 Str) /
// Hardening Strike (7/6 + Block 7/6).
registerMonster({
  id: 'the_obscura',
  minHp: (a) => asc(a, 'tough', 129, 123),
  maxHp: (a) => asc(a, 'tough', 129, 123),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const gazeDmg = asc(a, 'deadly', 11, 10);
    const hardAmt = asc(a, 'deadly', 7, 6);
    const illusion = new MoveState(
      'ILLUSION_MOVE',
      async (c) => {
        await c.summonMonster('parafright', {}, 'illusion');
      },
      [{ kind: 'summon' }],
    );
    const gaze = new MoveState('PIERCING_GAZE_MOVE', async (c, mm) => monsterAttack(c, mm, gazeDmg), [
      { kind: 'attack', damage: gazeDmg },
    ]);
    const wail = new MoveState(
      'SAIL_MOVE',
      async (c, mm) => {
        for (const teammate of c.enemies) {
          if (teammate.alive) await Cmd.applyPower(c, teammate, 'strength', 3, mm.creature);
        }
      },
      [{ kind: 'buff' }],
    );
    const hardening = new MoveState(
      'HARDENING_STRIKE_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, hardAmt);
        await Cmd.gainBlock(c, mm.creature, hardAmt, VP.Move, null);
      },
      [{ kind: 'attack', damage: hardAmt }, { kind: 'defend' }],
    );
    const random = new RandomBranchState('RANDOM_MOVE');
    random.add('PIERCING_GAZE_MOVE', 'CannotRepeat', 1);
    random.add('SAIL_MOVE', 'CannotRepeat', 1);
    random.add('HARDENING_STRIKE_MOVE', 'CannotRepeat', 1);
    illusion.followUpId = 'RANDOM_MOVE';
    gaze.followUpId = 'RANDOM_MOVE';
    wail.followUpId = 'RANDOM_MOVE';
    hardening.followUpId = 'RANDOM_MOVE';
    return new MonsterMachine([illusion, random, gaze, wail, hardening], illusion);
  },
});

function hopperPriority(card: CardInst): number {
  const def = getCardDef(card.defId);
  if (def.rarity === 'Ancient' || card.enchant === 'imbued') return 3;
  switch (def.rarity) {
    case 'Uncommon':
      return 0;
    case 'Common':
    case 'Rare':
      return 1;
    case 'Basic':
      return 2;
    default:
      return 4;
  }
}

// Thieving Hopper: Escape Artist 5; Theft (steal a card -> Swipe, then 19/17) -> Flutter (Flutter 5) ->
// Hat Trick (23/21) -> Nab (16/14) -> Escape.
registerMonster({
  id: 'thieving_hopper',
  minHp: (a) => asc(a, 'tough', 84, 79),
  maxHp: (a) => asc(a, 'tough', 84, 79),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'escape_artist', 5, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const theftDmg = asc(a, 'deadly', 19, 17);
    const hatDmg = asc(a, 'deadly', 23, 21);
    const nabDmg = asc(a, 'deadly', 16, 14);
    const theft = new MoveState(
      'THIEVERY_MOVE',
      async (c, mm) => {
        const eligible = [...c.drawPile, ...c.discardPile];
        if (eligible.length > 0) {
          const minPriority = Math.min(...eligible.map(hopperPriority));
          const chosen = c.rngs.combatCardSelection.nextItem(eligible.filter((x) => hopperPriority(x) === minPriority));
          if (chosen) {
            const pile = chosen.pile === 'draw' ? c.drawPile : c.discardPile;
            const idx = pile.indexOf(chosen);
            if (idx >= 0) pile.splice(idx, 1);
            await Cmd.applyPower(c, mm.creature, 'swipe', 1, mm.creature);
            const swipe = mm.creature.getPower('swipe');
            if (swipe) swipe.data = { ...(swipe.data ?? {}), stolen: { defId: chosen.defId, upgraded: chosen.upgraded } };
          }
        }
        await monsterAttack(c, mm, theftDmg);
      },
      [{ kind: 'attack', damage: theftDmg }, { kind: 'debuff' }],
    );
    const flutter = new MoveState(
      'FLUTTER_MOVE',
      async (c, mm) => {
        mm.props.isHovering = true;
        await Cmd.applyPower(c, mm.creature, 'flutter', 5, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    const hat = new MoveState('HAT_TRICK_MOVE', async (c, mm) => monsterAttack(c, mm, hatDmg), [
      { kind: 'attack', damage: hatDmg },
    ]);
    const nab = new MoveState('NAB_MOVE', async (c, mm) => monsterAttack(c, mm, nabDmg), [
      { kind: 'attack', damage: nabDmg },
    ]);
    const escape = new MoveState(
      'ESCAPE_MOVE',
      (c, mm) => {
        mm.props.isHovering = false;
        const cr = mm.creature;
        cr.hp = 0;
        cr.block = 0;
        cr.powers = [];
        c.addLog('log.enemyDied', { target: c.creatureName(cr) }, 'info');
      },
      [{ kind: 'escape' }],
    );
    theft.followUpId = 'FLUTTER_MOVE';
    flutter.followUpId = 'HAT_TRICK_MOVE';
    hat.followUpId = 'NAB_MOVE';
    nab.followUpId = 'ESCAPE_MOVE';
    escape.followUpId = 'ESCAPE_MOVE';
    return new MonsterMachine([theft, flutter, hat, nab, escape], theft);
  },
});

// Tunneler: Bite (15/13) -> Burrow (Burrowed 1 + Block 37/32) -> From Below (28/24) forever.
registerMonster({
  id: 'tunneler',
  minHp: (a) => asc(a, 'tough', 92, 87),
  maxHp: (a) => asc(a, 'tough', 92, 87),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const biteDmg = asc(a, 'deadly', 15, 13);
    const burrowBlk = asc(a, 'tough', 37, 32);
    const belowDmg = asc(a, 'deadly', 28, 24);
    const bite = new MoveState(
      'BITE_MOVE',
      async (c, mm) => {
        mm.props.isStunned = false;
        await monsterAttack(c, mm, biteDmg);
      },
      [{ kind: 'attack', damage: biteDmg }],
    );
    const burrow = new MoveState(
      'BURROW_MOVE',
      async (c, mm) => {
        mm.props.isStunned = false;
        await Cmd.applyPower(c, mm.creature, 'burrowed', 1, mm.creature);
        await Cmd.gainBlock(c, mm.creature, burrowBlk, VP.Move, null);
      },
      [{ kind: 'buff' }, { kind: 'defend' }],
    );
    const below = new MoveState(
      'FROM_BELOW_MOVE',
      async (c, mm) => {
        mm.props.isStunned = false;
        await monsterAttack(c, mm, belowDmg);
      },
      [{ kind: 'attack', damage: belowDmg }],
    );
    bite.followUpId = 'BURROW_MOVE';
    burrow.followUpId = 'FROM_BELOW_MOVE';
    below.followUpId = 'FROM_BELOW_MOVE';
    return new MonsterMachine([bite, burrow, below], bite);
  },
});

// ---------------------------------------------------------------------------
// Hive encounters (Act 3)
// ---------------------------------------------------------------------------

const henc = (id: string, weak: boolean, build: EncounterDef['build'], kind: EncounterDef['kind'] = 'monster'): EncounterDef => ({
  id,
  nameKey: `encounter.${id}`,
  act: 'hive',
  weak,
  kind,
  build,
});

registerEncounter(
  henc('bowlbugs_normal', false, (rng: Rng) => {
    const workers = ['bowlbug_egg', 'bowlbug_silk', 'bowlbug_nectar'];
    const first = rng.nextItem(workers)!;
    workers.splice(workers.indexOf(first), 1);
    const second = rng.nextItem(workers)!;
    return [
      { id: 'bowlbug_rock', slot: 'first' },
      { id: first, slot: 'middle' },
      { id: second, slot: 'last' },
    ];
  }),
);
registerEncounter(
  henc('bowlbugs_weak', true, (rng: Rng) => [
    { id: 'bowlbug_rock', slot: 'odd' },
    { id: rng.nextBool() ? 'bowlbug_egg' : 'bowlbug_nectar', slot: 'even' },
  ]),
);
registerEncounter(
  henc(
    'decimillipede_elite',
    false,
    (rng: Rng) => {
      const start = rng.nextInt(3);
      return [
        { id: 'decimillipede_segment', props: { starterMoveIdx: start % 3 }, slot: 'segment1' },
        { id: 'decimillipede_segment', props: { starterMoveIdx: (start + 1) % 3 }, slot: 'segment2' },
        { id: 'decimillipede_segment', props: { starterMoveIdx: (start + 2) % 3 }, slot: 'segment3' },
      ];
    },
    'elite',
  ),
);
registerEncounter(henc('entomancer_elite', false, () => [{ id: 'entomancer' }], 'elite'));
registerEncounter(
  henc('exoskeletons_normal', false, () =>
    ['first', 'second', 'third', 'fourth'].map((slot) => ({ id: 'exoskeleton', slot })),
  ),
);
registerEncounter(
  henc('exoskeletons_weak', true, () =>
    ['first', 'second', 'third'].map((slot) => ({ id: 'exoskeleton', slot })),
  ),
);
registerEncounter(henc('hunter_killer_normal', false, () => [{ id: 'hunter_killer' }]));
registerEncounter(henc('infested_prisms_elite', false, () => [{ id: 'infested_prism' }], 'elite'));
registerEncounter(henc('ovicopter_normal', false, () => [{ id: 'ovicopter', slot: 'ovicopter' }]));
registerEncounter(
  henc('chompers_normal', false, () => [{ id: 'chomper' }, { id: 'chomper', props: { screamFirst: true } }]),
);
registerEncounter(
  henc('kaiser_crab_boss', false, () => [
    { id: 'crusher', slot: 'crusher' },
    { id: 'rocket', slot: 'rocket' },
  ], 'boss'),
);
registerEncounter(henc('knowledge_demon_boss', false, () => [{ id: 'knowledge_demon' }], 'boss'));
registerEncounter(henc('louse_progenitor_normal', false, () => [{ id: 'louse_progenitor' }]));
registerEncounter(
  henc('mytes_normal', false, () => [
    { id: 'myte', slot: 'first' },
    { id: 'myte', slot: 'second' },
  ]),
);
registerEncounter(
  henc('slumbering_beetle_normal', false, () => [
    { id: 'bowlbug_rock', slot: 'first' },
    { id: 'bowlbug_silk', slot: 'second' },
    { id: 'slumbering_beetle', slot: 'third' },
  ]),
);
registerEncounter(henc('spiny_toad_normal', false, () => [{ id: 'spiny_toad' }]));
registerEncounter(henc('the_insatiable_boss', false, () => [{ id: 'the_insatiable' }], 'boss'));
registerEncounter(henc('the_obscura_normal', false, () => [{ id: 'the_obscura', slot: 'obscura' }]));
registerEncounter(henc('thieving_hopper_weak', true, () => [{ id: 'thieving_hopper' }]));
registerEncounter(henc('tunneler_weak', true, () => [{ id: 'tunneler' }]));

// ---------------------------------------------------------------------------
// Glory (Act 4) monsters & encounters — ported from sts2-sim Models/Monsters/*.cs
// ---------------------------------------------------------------------------

function witherFakeUpgrade(card: CardInst): void {
  card.vals.damage = (card.vals.damage ?? 3) + 3;
}

function addWither(c: Combat, upgrades: number, pile: 'hand' | 'discard', randomPos = false): CardInst {
  const card = c.generateCard('wither', pile);
  for (let i = 0; i < upgrades; i++) witherFakeUpgrade(card);
  if (randomPos) {
    const arr = pile === 'discard' ? c.discardPile : c.hand;
    const i = arr.indexOf(card);
    if (i >= 0) {
      arr.splice(i, 1);
      const pos = c.rngs.shuffle.nextInt(arr.length + 1);
      arr.splice(pos, 0, card);
    }
  }
  return card;
}

// Axebot: Stock 2; Boot Up (Block 10/15 + Str) -> Hammer Uppercut (14/18 + Weak 2 + Frail 2) <-> One-Two (10/11 x2).
registerMonster({
  id: 'axebot',
  minHp: (a) => asc(a, 'tough', 80, 70),
  maxHp: (a) => asc(a, 'tough', 80, 70),
  async afterAddedToRoom(c, m) {
    const stockAmount = (m.props.stockAmount as number) ?? 2;
    const bonus = (2 - stockAmount) * 10;
    if (bonus > 0) {
      m.creature.maxHp += bonus;
      m.creature.hp = m.creature.maxHp;
    }
    if (stockAmount > 0) await Cmd.applyPower(c, m.creature, 'stock', stockAmount, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const oneTwoDmg = asc(a, 'deadly', 11, 10);
    const uppercutDmg = asc(a, 'deadly', 18, 14);
    const bootBlock = asc(a, 'deadly', 15, 10);
    const bootStr = asc(a, 'deadly', 4, 3);
    const stockAmount = (m.props.stockAmount as number) ?? 2;
    const boot = new MoveState(
      'BOOT_UP_MOVE',
      async (c, mm) => {
        await Cmd.gainBlock(c, mm.creature, bootBlock, VP.Move, null);
        const gain = bootStr * (2 - stockAmount);
        if (gain > 0) await Cmd.applyPower(c, mm.creature, 'strength', gain, mm.creature);
      },
      [{ kind: 'defend' }, { kind: 'buff' }],
    );
    const oneTwo = new MoveState('ONE_TWO_MOVE', async (c, mm) => monsterAttack(c, mm, oneTwoDmg, 2), [
      { kind: 'attack', damage: oneTwoDmg, hits: 2 },
    ]);
    const uppercut = new MoveState(
      'HAMMER_UPPERCUT_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, uppercutDmg);
        for (const target of [c.playerCreature]) {
          if (!target.alive) continue;
          await Cmd.applyPower(c, target, 'weak', 2, mm.creature);
          await Cmd.applyPower(c, target, 'frail', 2, mm.creature);
        }
      },
      [{ kind: 'attack', damage: uppercutDmg }, { kind: 'debuff' }],
    );
    boot.followUpId = 'HAMMER_UPPERCUT_MOVE';
    uppercut.followUpId = 'ONE_TWO_MOVE';
    oneTwo.followUpId = 'HAMMER_UPPERCUT_MOVE';
    // Respawned Axebots (stockAmount present) open with Hammer Uppercut and skip Boot Up.
    const initial = m.props.stockAmount !== undefined ? uppercut : boot;
    return new MonsterMachine([boot, oneTwo, uppercut], initial);
  },
});

// Guardbot: Guards the Fabricator (15 Block).
registerMonster({
  id: 'guardbot',
  minHp: (a) => asc(a, 'tough', 17, 16),
  maxHp: (a) => asc(a, 'tough', 21, 20),
  generateMachine() {
    const guard = new MoveState(
      'GUARD_MOVE',
      async (c) => {
        for (const ally of c.enemies as Creature[]) {
          if (ally.alive && ally.monster?.defId === 'fabricator') {
            await Cmd.gainBlock(c, ally, 15, VP.Unpowered, null);
          }
        }
      },
      [{ kind: 'defend' }],
    );
    guard.followUpId = 'GUARD_MOVE';
    return new MonsterMachine([guard], guard);
  },
});

// Noisebot: adds a Dazed to discard and a Dazed at a random spot in the draw pile.
registerMonster({
  id: 'noisebot',
  minHp: (a) => asc(a, 'tough', 19, 18),
  maxHp: (a) => asc(a, 'tough', 24, 23),
  generateMachine() {
    const noise = new MoveState(
      'NOISE_MOVE',
      async (c) => {
        c.generateCard('dazed', 'discard');
        const draw = c.generateCard('dazed', 'draw');
        const i = c.drawPile.indexOf(draw);
        if (i >= 0) {
          c.drawPile.splice(i, 1);
          const pos = c.rngs.shuffle.nextInt(c.drawPile.length + 1);
          c.drawPile.splice(pos, 0, draw);
        }
        c.addLog('log.enemyAddsCards', { n: 2, card: 'Dazed' });
      },
      [{ kind: 'status', count: 2 }],
    );
    noise.followUpId = 'NOISE_MOVE';
    return new MonsterMachine([noise], noise);
  },
});

// Stabbot: Stab (11/12 + Frail 1).
registerMonster({
  id: 'stabbot',
  minHp: (a) => asc(a, 'tough', 19, 18),
  maxHp: (a) => asc(a, 'tough', 24, 23),
  generateMachine(m: MonsterInst) {
    const dmg = asc(m.props.ascension as number, 'deadly', 12, 11);
    const stab = new MoveState(
      'STAB_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, dmg);
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'frail', 1, mm.creature);
        }
      },
      [{ kind: 'attack', damage: dmg }, { kind: 'debuff' }],
    );
    stab.followUpId = 'STAB_MOVE';
    return new MonsterMachine([stab], stab);
  },
});

// Zapbot: High Voltage 2; Zap (14/15).
registerMonster({
  id: 'zapbot',
  minHp: (a) => asc(a, 'tough', 19, 18),
  maxHp: (a) => asc(a, 'tough', 24, 23),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'high_voltage', 2, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const dmg = asc(m.props.ascension as number, 'deadly', 15, 14);
    const zap = new MoveState('ZAP', async (c, mm) => monsterAttack(c, mm, dmg), [{ kind: 'attack', damage: dmg }]);
    zap.followUpId = 'ZAP';
    return new MonsterMachine([zap], zap);
  },
});

// Fabricator: Fabricate / Fabricating Strike spawn minions (Guardbot/Noisebot or Zapbot/Stabbot);
// Disintegrate when 4 living teammates are already out.
registerMonster({
  id: 'fabricator',
  minHp: (a) => asc(a, 'tough', 155, 150),
  maxHp: (a) => asc(a, 'tough', 155, 150),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const strikeDmg = asc(a, 'deadly', 21, 18);
    const disintegrateDmg = asc(a, 'deadly', 13, 11);
    const spawn = async (c: Combat, mm: MonsterInst, choices: [string, string]) => {
      const me = mm.creature;
      if (!me.alive || !c.isInProgress) return;
      const alive = (c.enemies as Creature[]).filter((e) => e.alive);
      if (alive.filter((e) => e !== me).length >= 4) return;
      let slot: string | null = null;
      for (let i = 1; i <= 4; i++) {
        const s = `bot${i}`;
        if (!alive.some((e) => e.slotName === s)) {
          slot = s;
          break;
        }
      }
      if (!slot) return;
      const last = mm.props.lastSpawned as string | undefined;
      const available = choices.filter((x) => x !== last);
      const pool = available.length > 0 ? available : [choices[0]!];
      const choice = c.rngs.monsterAi.nextItem(pool)!;
      mm.props.lastSpawned = choice;
      const bot = await c.summonMonster(choice, {}, slot);
      await Cmd.applyPower(c, bot, 'minion', 1, me);
    };
    const fabricate = new MoveState(
      'FABRICATE_MOVE',
      async (c, mm) => {
        await spawn(c, mm, ['guardbot', 'noisebot']);
        await spawn(c, mm, ['zapbot', 'stabbot']);
      },
      [{ kind: 'summon' }],
    );
    const strike = new MoveState(
      'FABRICATING_STRIKE_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, strikeDmg);
        await spawn(c, mm, ['zapbot', 'stabbot']);
      },
      [{ kind: 'attack', damage: strikeDmg }, { kind: 'summon' }],
    );
    const disintegrate = new MoveState(
      'DISINTEGRATE_MOVE',
      async (c, mm) => monsterAttack(c, mm, disintegrateDmg),
      [{ kind: 'attack', damage: disintegrateDmg }],
    );
    const random = new RandomBranchState('RAND');
    random.add('FABRICATE_MOVE', 'CanRepeatForever', 1);
    random.add('FABRICATING_STRIKE_MOVE', 'CanRepeatForever', 1);
    const branch = new ConditionalBranchState('fabricateBranch');
    branch.add((c) => (c.enemies as Creature[]).filter((e) => e.alive).length < 4, 'RAND');
    branch.add(() => true, 'DISINTEGRATE_MOVE');
    fabricate.followUpId = 'fabricateBranch';
    strike.followUpId = 'fabricateBranch';
    disintegrate.followUpId = 'fabricateBranch';
    return new MonsterMachine([fabricate, strike, disintegrate, random, branch], branch);
  },
});

// Devoted Sculptor: Forbidden Incantation (Ritual 9) -> Savage (12/15) forever.
registerMonster({
  id: 'devoted_sculptor',
  minHp: (a) => asc(a, 'tough', 172, 162),
  maxHp: (a) => asc(a, 'tough', 172, 162),
  generateMachine(m: MonsterInst) {
    const savageDmg = asc(m.props.ascension as number, 'deadly', 15, 12);
    const incantation = new MoveState(
      'FORBIDDEN_INCANTATION_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'ritual', 9, null);
      },
      [{ kind: 'buff' }],
    );
    const savage = new MoveState('SAVAGE_MOVE', async (c, mm) => monsterAttack(c, mm, savageDmg), [
      { kind: 'attack', damage: savageDmg },
    ]);
    incantation.followUpId = 'SAVAGE_MOVE';
    savage.followUpId = 'SAVAGE_MOVE';
    return new MonsterMachine([incantation, savage], incantation);
  },
});

// Frog Knight: Plating 15/19; Tongue Lash (13/14 + Frail 2) -> Strike Down Evil (21/23) ->
// For the Queen (+5 Str) -> (Tongue Lash, or Beetle Charge 35/40 once below half HP).
registerMonster({
  id: 'frog_knight',
  minHp: (a) => asc(a, 'tough', 199, 191),
  maxHp: (a) => asc(a, 'tough', 199, 191),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(
      c,
      m.creature,
      'plating',
      asc(m.props.ascension as number, 'tough', 19, 15),
      m.creature,
    );
    m.props.charged = false;
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const strikeDmg = asc(a, 'deadly', 23, 21);
    const lashDmg = asc(a, 'deadly', 14, 13);
    const chargeDmg = asc(a, 'deadly', 40, 35);
    const queen = new MoveState(
      'FOR_THE_QUEEN',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'strength', 5, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    const strike = new MoveState('STRIKE_DOWN_EVIL', async (c, mm) => monsterAttack(c, mm, strikeDmg), [
      { kind: 'attack', damage: strikeDmg },
    ]);
    const lash = new MoveState(
      'TONGUE_LASH',
      async (c, mm) => {
        await monsterAttack(c, mm, lashDmg);
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'frail', 2, mm.creature);
        }
      },
      [{ kind: 'attack', damage: lashDmg }, { kind: 'debuff' }],
    );
    const charge = new MoveState(
      'BEETLE_CHARGE',
      async (c, mm) => {
        mm.props.charged = true;
        await monsterAttack(c, mm, chargeDmg);
      },
      [{ kind: 'attack', damage: chargeDmg }],
    );
    const half = new ConditionalBranchState('HALF_HEALTH');
    half.add(
      (_c, mm) => mm.props.charged === true || mm.creature.hp >= Math.floor(mm.creature.maxHp / 2),
      'TONGUE_LASH',
    );
    half.add(() => true, 'BEETLE_CHARGE');
    queen.followUpId = 'HALF_HEALTH';
    strike.followUpId = 'FOR_THE_QUEEN';
    lash.followUpId = 'STRIKE_DOWN_EVIL';
    charge.followUpId = 'TONGUE_LASH';
    return new MonsterMachine([queen, strike, lash, charge, half], lash);
  },
});

// Globe Head: Galvanic 6/8; Shocking Slap (13/14 + Frail 2) -> Thunder Strike (6/7 x3) ->
// Galvanic Burst (16/17 + Str 2) -> Shocking Slap.
registerMonster({
  id: 'globe_head',
  minHp: (a) => asc(a, 'tough', 158, 148),
  maxHp: (a) => asc(a, 'tough', 158, 148),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'galvanic', asc(m.props.ascension as number, 'deadly', 8, 6), m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const thunderDmg = asc(a, 'deadly', 7, 6);
    const slapDmg = asc(a, 'deadly', 14, 13);
    const burstDmg = asc(a, 'deadly', 17, 16);
    const thunder = new MoveState('THUNDER_STRIKE', async (c, mm) => monsterAttack(c, mm, thunderDmg, 3), [
      { kind: 'attack', damage: thunderDmg, hits: 3 },
    ]);
    const slap = new MoveState(
      'SHOCKING_SLAP',
      async (c, mm) => {
        await monsterAttack(c, mm, slapDmg);
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'frail', 2, mm.creature);
        }
      },
      [{ kind: 'attack', damage: slapDmg }, { kind: 'debuff' }],
    );
    const burst = new MoveState(
      'GALVANIC_BURST',
      async (c, mm) => {
        await monsterAttack(c, mm, burstDmg);
        await Cmd.applyPower(c, mm.creature, 'strength', 2, mm.creature);
      },
      [{ kind: 'attack', damage: burstDmg }, { kind: 'buff' }],
    );
    slap.followUpId = 'THUNDER_STRIKE';
    thunder.followUpId = 'GALVANIC_BURST';
    burst.followUpId = 'SHOCKING_SLAP';
    return new MonsterMachine([thunder, slap, burst], slap);
  },
});

// Mecha Knight (elite): Artifact 3; Charge (25/30) -> Flamethrower (8/12 + 4 Burn to hand) ->
// Windup (Block 15 + Str 5) -> Heavy Cleave (35/40) -> Flamethrower.
registerMonster({
  id: 'mecha_knight',
  minHp: (a) => asc(a, 'tough', 320, 300),
  maxHp: (a) => asc(a, 'tough', 320, 300),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'artifact', 3, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const chargeDmg = asc(a, 'deadly', 30, 25);
    const flameDmg = asc(a, 'deadly', 12, 8);
    const cleaveDmg = asc(a, 'deadly', 40, 35);
    const charge = new MoveState('CHARGE_MOVE', async (c, mm) => monsterAttack(c, mm, chargeDmg), [
      { kind: 'attack', damage: chargeDmg },
    ]);
    const flame = new MoveState(
      'FLAMETHROWER_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, flameDmg);
        for (let i = 0; i < 4; i++) c.generateCard('burn', 'hand');
        c.addLog('log.enemyAddsCards', { n: 4, card: 'Burn' });
      },
      [{ kind: 'attack', damage: flameDmg }, { kind: 'status', count: 4 }],
    );
    const windup = new MoveState(
      'WINDUP_MOVE',
      async (c, mm) => {
        await Cmd.gainBlock(c, mm.creature, 15, VP.Move, null);
        await Cmd.applyPower(c, mm.creature, 'strength', 5, mm.creature);
      },
      [{ kind: 'defend' }, { kind: 'buff' }],
    );
    const cleave = new MoveState('HEAVY_CLEAVE_MOVE', async (c, mm) => monsterAttack(c, mm, cleaveDmg), [
      { kind: 'attack', damage: cleaveDmg },
    ]);
    charge.followUpId = 'FLAMETHROWER_MOVE';
    flame.followUpId = 'WINDUP_MOVE';
    windup.followUpId = 'HEAVY_CLEAVE_MOVE';
    cleave.followUpId = 'FLAMETHROWER_MOVE';
    return new MonsterMachine([charge, flame, windup, cleave], charge);
  },
});

// Owl Magistrate: Scrutiny (16/17) -> Peck Assault (4 x6) -> Judicial Flight (Soar 1) ->
// Verdict (33/36 + Vulnerable 4, removes Soar) -> Scrutiny.
registerMonster({
  id: 'owl_magistrate',
  minHp: (a) => asc(a, 'tough', 247, 231),
  maxHp: (a) => asc(a, 'tough', 247, 231),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const scrutinyDmg = asc(a, 'deadly', 17, 16);
    const peckDmg = 4;
    const verdictDmg = asc(a, 'deadly', 36, 33);
    const scrutiny = new MoveState('MAGISTRATE_SCRUTINY', async (c, mm) => monsterAttack(c, mm, scrutinyDmg), [
      { kind: 'attack', damage: scrutinyDmg },
    ]);
    const peck = new MoveState('PECK_ASSAULT', async (c, mm) => monsterAttack(c, mm, peckDmg, 6), [
      { kind: 'attack', damage: peckDmg, hits: 6 },
    ]);
    const flight = new MoveState(
      'JUDICIAL_FLIGHT',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'soar', 1, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    const verdict = new MoveState(
      'VERDICT',
      async (c, mm) => {
        await monsterAttack(c, mm, verdictDmg);
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'vulnerable', 4, mm.creature);
        }
        const soar = mm.creature.getPower('soar');
        if (soar) c.removePower(soar);
      },
      [{ kind: 'attack', damage: verdictDmg }, { kind: 'debuff' }],
    );
    scrutiny.followUpId = 'PECK_ASSAULT';
    peck.followUpId = 'JUDICIAL_FLIGHT';
    flight.followUpId = 'VERDICT';
    verdict.followUpId = 'MAGISTRATE_SCRUTINY';
    return new MonsterMachine([scrutiny, peck, flight, verdict], scrutiny);
  },
});

// Flail Knight: Ram (15/17) initial; RAND (War Chant +3 Str CannotRepeat, Flail 9/10 x2 x2, Ram x2).
registerMonster({
  id: 'flail_knight',
  minHp: (a) => asc(a, 'tough', 108, 101),
  maxHp: (a) => asc(a, 'tough', 108, 101),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const flailDmg = asc(a, 'deadly', 10, 9);
    const ramDmg = asc(a, 'deadly', 17, 15);
    const chant = new MoveState(
      'WAR_CHANT',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'strength', 3, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    const flail = new MoveState('FLAIL_MOVE', async (c, mm) => monsterAttack(c, mm, flailDmg, 2), [
      { kind: 'attack', damage: flailDmg, hits: 2 },
    ]);
    const ram = new MoveState('RAM_MOVE', async (c, mm) => monsterAttack(c, mm, ramDmg), [
      { kind: 'attack', damage: ramDmg },
    ]);
    const random = new RandomBranchState('RAND');
    chant.followUpId = 'RAND';
    flail.followUpId = 'RAND';
    ram.followUpId = 'RAND';
    random.add('WAR_CHANT', 'CannotRepeat', 1);
    random.add('FLAIL_MOVE', 'CanRepeatXTimes', 1, { maxTimes: 2 });
    random.add('RAM_MOVE', 'CanRepeatXTimes', 1, { maxTimes: 2 });
    return new MonsterMachine([chant, flail, ram, random], ram);
  },
});

// Spectral Knight: Hex 2 (ALL the player's cards Ethereal while alive) -> Soul Slash (15/17) -> RAND.
registerMonster({
  id: 'spectral_knight',
  minHp: (a) => asc(a, 'tough', 97, 93),
  maxHp: (a) => asc(a, 'tough', 97, 93),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const slashDmg = asc(a, 'deadly', 17, 15);
    const flameDmg = asc(a, 'deadly', 4, 3);
    const hex = new MoveState(
      'HEX',
      async (c, mm) => {
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'hex', 2, mm.creature);
        }
      },
      [{ kind: 'debuff' }],
    );
    const slash = new MoveState('SOUL_SLASH', async (c, mm) => monsterAttack(c, mm, slashDmg), [
      { kind: 'attack', damage: slashDmg },
    ]);
    const flame = new MoveState('SOUL_FLAME', async (c, mm) => monsterAttack(c, mm, flameDmg, 3), [
      { kind: 'attack', damage: flameDmg, hits: 3 },
    ]);
    const random = new RandomBranchState('RAND');
    hex.followUpId = 'SOUL_SLASH';
    slash.followUpId = 'RAND';
    flame.followUpId = 'RAND';
    random.add('SOUL_SLASH', 'CanRepeatXTimes', 1, { maxTimes: 2 });
    random.add('SOUL_FLAME', 'CannotRepeat', 1);
    return new MonsterMachine([hex, slash, flame, random], hex);
  },
});

// Magi Knight: Power Shield (6/7 + Block 5/9) -> Dampen (downgrades ALL upgraded cards) ->
// Ram (10/11) -> Prep (Block 5/9) -> Magic Bomb (35/40) -> Ram.
registerMonster({
  id: 'magi_knight',
  minHp: (a) => asc(a, 'tough', 89, 82),
  maxHp: (a) => asc(a, 'tough', 89, 82),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const shieldDmg = asc(a, 'deadly', 7, 6);
    const shieldBlock = asc(a, 'tough', 9, 5);
    const ramDmg = asc(a, 'deadly', 11, 10);
    const bombDmg = asc(a, 'deadly', 40, 35);
    const shield = new MoveState(
      'POWER_SHIELD_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, shieldDmg);
        await Cmd.gainBlock(c, mm.creature, shieldBlock, VP.Move, null);
      },
      [{ kind: 'attack', damage: shieldDmg }, { kind: 'defend' }],
    );
    const dampen = new MoveState(
      'DAMPEN_MOVE',
      async (c, mm) => {
        for (const target of [c.playerCreature]) {
          if (!target.alive) continue;
          if (!target.getPower('dampen')) await Cmd.applyPower(c, target, 'dampen', 1, mm.creature);
          const dp = target.getPower('dampen');
          if (!dp) continue;
          const data = dp.data ?? {};
          const casters = ((data.casters as Creature[]) ?? []).slice();
          if (!casters.includes(mm.creature)) {
            casters.push(mm.creature);
            dp.data = { ...data, casters };
          }
        }
      },
      [{ kind: 'debuff' }],
    );
    const ram = new MoveState('RAM_MOVE', async (c, mm) => monsterAttack(c, mm, ramDmg), [
      { kind: 'attack', damage: ramDmg },
    ]);
    const prep = new MoveState(
      'PREP_MOVE',
      async (c, mm) => {
        await Cmd.gainBlock(c, mm.creature, shieldBlock, VP.Move, null);
      },
      [{ kind: 'defend' }],
    );
    const bomb = new MoveState('MAGIC_BOMB', async (c, mm) => monsterAttack(c, mm, bombDmg), [
      { kind: 'attack', damage: bombDmg },
    ]);
    shield.followUpId = 'DAMPEN_MOVE';
    dampen.followUpId = 'RAM_MOVE';
    ram.followUpId = 'PREP_MOVE';
    prep.followUpId = 'MAGIC_BOMB';
    bomb.followUpId = 'RAM_MOVE';
    return new MonsterMachine([shield, dampen, ram, prep, bomb], shield);
  },
});

// Scroll of Biting: Paper Cuts 2; Chomp (14/16) -> More Teeth (+2 Str) -> Chew (5/6 x2) -> RAND.
registerMonster({
  id: 'scroll_of_biting',
  minHp: (a) => asc(a, 'tough', 33, 30),
  maxHp: (a) => asc(a, 'tough', 39, 37),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'paper_cuts', 2, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const chompDmg = asc(a, 'deadly', 16, 14);
    const chewDmg = asc(a, 'deadly', 6, 5);
    const chomp = new MoveState('CHOMP', async (c, mm) => monsterAttack(c, mm, chompDmg), [
      { kind: 'attack', damage: chompDmg },
    ]);
    const chew = new MoveState('CHEW', async (c, mm) => monsterAttack(c, mm, chewDmg, 2), [
      { kind: 'attack', damage: chewDmg, hits: 2 },
    ]);
    const teeth = new MoveState(
      'MORE_TEETH',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'strength', 2, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    const random = new RandomBranchState('rand');
    chomp.followUpId = 'MORE_TEETH';
    teeth.followUpId = 'CHEW';
    chew.followUpId = 'rand';
    random.add('CHOMP', 'CannotRepeat', 1);
    random.add('CHEW', 'CanRepeatXTimes', 1, { maxTimes: 2 });
    const idx = ((m.props.starterMoveIdx as number) ?? 0) % 3;
    const initial = idx === 0 ? chomp : idx === 1 ? chew : teeth;
    return new MonsterMachine([chomp, chew, teeth, random], initial);
  },
});

// Slimed Berserker: Vomit Ichor (10 Slimed to discard) -> Furious Pummeling (4/5 x4) ->
// Leeching Hug (Weak 3 + Str 3) -> Smother (30/33).
registerMonster({
  id: 'slimed_berserker',
  minHp: (a) => asc(a, 'tough', 281, 261),
  maxHp: (a) => asc(a, 'tough', 281, 261),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const pummelDmg = asc(a, 'deadly', 5, 4);
    const smotherDmg = asc(a, 'deadly', 33, 30);
    const vomit = new MoveState(
      'VOMIT_ICHOR_MOVE',
      async (c) => {
        for (let i = 0; i < 10; i++) c.generateCard('slimed', 'discard');
        c.addLog('log.enemyAddsCards', { n: 10, card: 'Slimed' });
      },
      [{ kind: 'status', count: 10 }],
    );
    const pummel = new MoveState('FURIOUS_PUMMELING_MOVE', async (c, mm) => monsterAttack(c, mm, pummelDmg, 4), [
      { kind: 'attack', damage: pummelDmg, hits: 4 },
    ]);
    const hug = new MoveState(
      'LEECHING_HUG_MOVE',
      async (c, mm) => {
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'weak', 3, null);
        }
        await Cmd.applyPower(c, mm.creature, 'strength', 3, mm.creature);
      },
      [{ kind: 'debuff' }, { kind: 'buff' }],
    );
    const smother = new MoveState('SMOTHER_MOVE', async (c, mm) => monsterAttack(c, mm, smotherDmg), [
      { kind: 'attack', damage: smotherDmg },
    ]);
    vomit.followUpId = 'FURIOUS_PUMMELING_MOVE';
    pummel.followUpId = 'LEECHING_HUG_MOVE';
    hug.followUpId = 'SMOTHER_MOVE';
    smother.followUpId = 'VOMIT_ICHOR_MOVE';
    return new MonsterMachine([vomit, pummel, hug, smother], vomit);
  },
});

// Soul Nexus (elite): Soul Burn (29/31) -> RAND (Burn, Maelstrom 6/7 x4, Drain Life 18/19 + Vulnerable 2 + Weak 2; all CannotRepeat).
registerMonster({
  id: 'soul_nexus',
  minHp: (a) => asc(a, 'tough', 254, 234),
  maxHp: (a) => asc(a, 'tough', 254, 234),
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const burnDmg = asc(a, 'deadly', 31, 29);
    const maelDmg = asc(a, 'deadly', 7, 6);
    const drainDmg = asc(a, 'deadly', 19, 18);
    const burn = new MoveState('SOUL_BURN_MOVE', async (c, mm) => monsterAttack(c, mm, burnDmg), [
      { kind: 'attack', damage: burnDmg },
    ]);
    const maelstrom = new MoveState('MAELSTROM_MOVE', async (c, mm) => monsterAttack(c, mm, maelDmg, 4), [
      { kind: 'attack', damage: maelDmg, hits: 4 },
    ]);
    const drain = new MoveState(
      'DRAIN_LIFE_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, drainDmg);
        for (const target of [c.playerCreature]) {
          if (!target.alive) continue;
          await Cmd.applyPower(c, target, 'vulnerable', 2, mm.creature);
          await Cmd.applyPower(c, target, 'weak', 2, mm.creature);
        }
      },
      [{ kind: 'attack', damage: drainDmg }, { kind: 'strongDebuff' }],
    );
    const random = new RandomBranchState('RAND');
    burn.followUpId = 'RAND';
    maelstrom.followUpId = 'RAND';
    drain.followUpId = 'RAND';
    random.add('SOUL_BURN_MOVE', 'CannotRepeat', 1);
    random.add('MAELSTROM_MOVE', 'CannotRepeat', 1);
    random.add('DRAIN_LIFE_MOVE', 'CannotRepeat', 1);
    return new MonsterMachine([burn, maelstrom, drain, random], burn);
  },
});

// The Lost: Possess Strength 1; Debilitating Smog (player -2 Str, self +2 Str) -> Eye Lasers (4/5 x2).
registerMonster({
  id: 'the_lost',
  minHp: (a) => asc(a, 'tough', 99, 93),
  maxHp: (a) => asc(a, 'tough', 99, 93),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'possess_strength', 1, null);
  },
  generateMachine(m: MonsterInst) {
    const laserDmg = asc(m.props.ascension as number, 'deadly', 5, 4);
    const smog = new MoveState(
      'DEBILITATING_SMOG',
      async (c, mm) => {
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'strength', -2, mm.creature);
        }
        await Cmd.applyPower(c, mm.creature, 'strength', 2, mm.creature);
      },
      [{ kind: 'debuff' }, { kind: 'buff' }],
    );
    const lasers = new MoveState('EYE_LASERS', async (c, mm) => monsterAttack(c, mm, laserDmg, 2), [
      { kind: 'attack', damage: laserDmg, hits: 2 },
    ]);
    smog.followUpId = 'EYE_LASERS';
    lasers.followUpId = 'DEBILITATING_SMOG';
    return new MonsterMachine([smog, lasers], smog);
  },
});

// The Forgotten: Possess Speed 1; Miasma (player -2 Dex, Block 8, self +2 Dex) -> Dread (13/15 + own Dexterity).
registerMonster({
  id: 'the_forgotten',
  minHp: (a) => asc(a, 'tough', 111, 106),
  maxHp: (a) => asc(a, 'tough', 111, 106),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'possess_speed', 1, null);
  },
  generateMachine(m: MonsterInst) {
    const baseDread = asc(m.props.ascension as number, 'deadly', 15, 13);
    const miasma = new MoveState(
      'MIASMA',
      async (c, mm) => {
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'dexterity', -2, mm.creature);
        }
        await Cmd.gainBlock(c, mm.creature, 8, VP.Move, null);
        await Cmd.applyPower(c, mm.creature, 'dexterity', 2, mm.creature);
      },
      [{ kind: 'debuff' }, { kind: 'defend' }, { kind: 'buff' }],
    );
    const dread = new MoveState(
      'DREAD',
      async (c, mm) => {
        const dmg = baseDread + Math.trunc(mm.creature.powerAmount('dexterity'));
        await monsterAttack(c, mm, dmg);
      },
      [{ kind: 'attack', damage: baseDread }],
    );
    miasma.followUpId = 'DREAD';
    dread.followUpId = 'MIASMA';
    return new MonsterMachine([miasma, dread], miasma);
  },
});

// Living Shield: Rampart 25; Shield Slam (6) while another enemy lives, else Smash (16/18 + Str 3).
registerMonster({
  id: 'living_shield',
  minHp: (a) => asc(a, 'tough', 65, 55),
  maxHp: (a) => asc(a, 'tough', 65, 55),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'rampart', 25, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const smashDmg = asc(m.props.ascension as number, 'deadly', 18, 16);
    const slam = new MoveState('SHIELD_SLAM_MOVE', async (c, mm) => monsterAttack(c, mm, 6), [
      { kind: 'attack', damage: 6 },
    ]);
    const branch = new ConditionalBranchState('SHIELD_SLAM_BRANCH');
    const smash = new MoveState(
      'SMASH_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, smashDmg);
        await Cmd.applyPower(c, mm.creature, 'strength', 3, mm.creature);
      },
      [{ kind: 'attack', damage: smashDmg }, { kind: 'buff' }],
    );
    slam.followUpId = 'SHIELD_SLAM_BRANCH';
    branch.add((c, mm) => (c.enemies as Creature[]).some((e) => e.alive && e !== mm.creature), 'SHIELD_SLAM_MOVE');
    branch.add(() => true, 'SMASH_MOVE');
    smash.followUpId = 'SMASH_MOVE';
    return new MonsterMachine([slam, branch, smash], slam);
  },
});

// Turret Operator: Unload (3/4 x5) -> Unload (3/4 x5) -> Reload (+1 Str).
registerMonster({
  id: 'turret_operator',
  minHp: (a) => asc(a, 'tough', 51, 41),
  maxHp: (a) => asc(a, 'tough', 51, 41),
  generateMachine(m: MonsterInst) {
    const dmg = asc(m.props.ascension as number, 'deadly', 4, 3);
    const unload = async (c: Combat, mm: MonsterInst) => monsterAttack(c, mm, dmg, 5);
    const first = new MoveState('UNLOAD_MOVE', unload, [{ kind: 'attack', damage: dmg, hits: 5 }]);
    const second = new MoveState('UNLOAD_MOVE_2', unload, [{ kind: 'attack', damage: dmg, hits: 5 }]);
    const reload = new MoveState(
      'RELOAD_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'strength', 1, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    first.followUpId = 'UNLOAD_MOVE_2';
    second.followUpId = 'RELOAD_MOVE';
    reload.followUpId = 'UNLOAD_MOVE';
    return new MonsterMachine([first, second, reload], first);
  },
});

// Aeonglass (boss): Withering Presence 6 + Artifact 3; Ebb (22/26 + Block 33) -> Eye Lasers (11/12 x2) ->
// Increasing Intensity (FakeUpgrade all Withers, add 1/2 Withers, Str 3/4 + count, count++).
registerMonster({
  id: 'aeonglass',
  minHp: (a) => asc(a, 'tough', 535, 512),
  maxHp: (a) => asc(a, 'tough', 535, 512),
  async afterAddedToRoom(c, m) {
    m.props.witherUpgradeCount = 0;
    m.props.additionalStrength = 0;
    await Cmd.applyPower(c, m.creature, 'withering_presence', 6, m.creature);
    await Cmd.applyPower(c, m.creature, 'artifact', 3, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const ebbDmg = asc(a, 'deadly', 26, 22);
    const eyeDmg = asc(a, 'deadly', 12, 11);
    const witherCount = asc(a, 'deadly', 2, 1);
    const baseStr = asc(a, 'deadly', 4, 3);
    const ebb = new MoveState(
      'EBB_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, ebbDmg);
        await Cmd.gainBlock(c, mm.creature, 33, VP.Move, null);
      },
      [{ kind: 'attack', damage: ebbDmg }, { kind: 'defend' }],
    );
    const eye = new MoveState('EYE_LASERS_MOVE', async (c, mm) => monsterAttack(c, mm, eyeDmg, 2), [
      { kind: 'attack', damage: eyeDmg, hits: 2 },
    ]);
    const increasing = new MoveState(
      'INCREASING_INTENSITY_MOVE',
      async (c, mm) => {
        for (const pile of [c.hand, c.drawPile, c.discardPile, c.exhaustPile, c.playPile]) {
          for (const card of pile) {
            if (card.defId === 'wither') witherFakeUpgrade(card);
          }
        }
        const upgrades = ((mm.props.witherUpgradeCount as number) ?? 0) + 1;
        mm.props.witherUpgradeCount = upgrades;
        for (let i = 0; i < witherCount; i++) addWither(c, upgrades, 'discard', true);
        const str = baseStr + ((mm.props.additionalStrength as number) ?? 0);
        await Cmd.applyPower(c, mm.creature, 'strength', str, mm.creature);
        mm.props.additionalStrength = ((mm.props.additionalStrength as number) ?? 0) + 1;
      },
      [{ kind: 'status', count: witherCount }, { kind: 'buff' }],
    );
    ebb.followUpId = 'EYE_LASERS_MOVE';
    eye.followUpId = 'INCREASING_INTENSITY_MOVE';
    increasing.followUpId = 'EBB_MOVE';
    return new MonsterMachine([ebb, eye, increasing], ebb);
  },
});

// Torch Head Amalgam (Queen's minion): Strong Tackle (26/32) -> Tackle (18/22) -> Beam (8 x3) ->
// Tackle (14/16) -> Tackle (14/16) -> Beam.
registerMonster({
  id: 'torch_head_amalgam',
  minHp: (a) => asc(a, 'tough', 211, 199),
  maxHp: (a) => asc(a, 'tough', 211, 199),
  async afterAddedToRoom(c, m) {
    await Cmd.applyPower(c, m.creature, 'minion', 1, m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const strongDmg = asc(a, 'deadly', 32, 26);
    const tackleDmg = asc(a, 'deadly', 22, 18);
    const weakDmg = asc(a, 'deadly', 16, 14);
    const strongTackle = new MoveState('STRONG_TACKLE_MOVE', async (c, mm) => monsterAttack(c, mm, strongDmg), [
      { kind: 'attack', damage: strongDmg },
    ]);
    const tackle = new MoveState('TACKLE_2_MOVE', async (c, mm) => monsterAttack(c, mm, tackleDmg), [
      { kind: 'attack', damage: tackleDmg },
    ]);
    const beam = new MoveState('BEAM_MOVE', async (c, mm) => monsterAttack(c, mm, 8, 3), [
      { kind: 'attack', damage: 8, hits: 3 },
    ]);
    const weak1 = new MoveState('TACKLE_3_MOVE', async (c, mm) => monsterAttack(c, mm, weakDmg), [
      { kind: 'attack', damage: weakDmg },
    ]);
    const weak2 = new MoveState('TACKLE_4_MOVE', async (c, mm) => monsterAttack(c, mm, weakDmg), [
      { kind: 'attack', damage: weakDmg },
    ]);
    strongTackle.followUpId = 'TACKLE_2_MOVE';
    tackle.followUpId = 'BEAM_MOVE';
    beam.followUpId = 'TACKLE_3_MOVE';
    weak1.followUpId = 'TACKLE_4_MOVE';
    weak2.followUpId = 'BEAM_MOVE';
    return new MonsterMachine([strongTackle, tackle, beam, weak1, weak2], strongTackle);
  },
});

// Queen (boss): Puppet Strings (Chains of Binding 3) -> You Are Mine (Frail/Weak/Vulnerable 99) ->
// while the Amalgam lives, Burn Bright For Me (allies +1 Str, Block 20); once it dies,
// Off With Your Head (3/4 x5) -> Execution (15/18) -> Enrage (+2 Str) -> Off With Your Head.
registerMonster({
  id: 'queen',
  minHp: (a) => asc(a, 'tough', 419, 400),
  maxHp: (a) => asc(a, 'tough', 419, 400),
  async afterAllyDied(c, m, dead) {
    if (dead.monster?.defId !== 'torch_head_amalgam') return;
    if (!m.creature.alive) return;
    m.props.hasAmalgamDied = true;
    const next = m.nextMove?.id ?? null;
    const cur = m.machine?.current?.id ?? null;
    if (next === 'BURN_BRIGHT_FOR_ME_MOVE' || cur === 'BURN_BRIGHT_FOR_ME_MOVE') {
      // SetMoveImmediate(EnragedState)
      const enraged = m.machine?.states?.['ENRAGE_MOVE'];
      if (m.machine && enraged) {
        c.stunMonster(m, 'ENRAGE_MOVE');
        if (!(enraged instanceof MoveState)) m.nextMove = null;
      }
    }
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const headDmg = asc(a, 'deadly', 4, 3);
    const execDmg = asc(a, 'deadly', 18, 15);
    const puppet = new MoveState(
      'PUPPET_STRINGS_MOVE',
      async (c, mm) => {
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'chains_of_binding', 3, mm.creature);
        }
      },
      [{ kind: 'debuff' }],
    );
    const youreMine = new MoveState(
      'YOU_ARE_MINE_MOVE',
      async (c, mm) => {
        for (const target of [c.playerCreature]) {
          if (!target.alive) continue;
          await Cmd.applyPower(c, target, 'frail', 99, mm.creature);
          await Cmd.applyPower(c, target, 'weak', 99, mm.creature);
          await Cmd.applyPower(c, target, 'vulnerable', 99, mm.creature);
        }
      },
      [{ kind: 'strongDebuff' }],
    );
    const branch = new ConditionalBranchState('YOURE_MINE_NOW_BRANCH');
    const burnBright = new MoveState(
      'BURN_BRIGHT_FOR_ME_MOVE',
      async (c, mm) => {
        for (const ally of c.enemies as Creature[]) {
          if (ally !== mm.creature && ally.alive) {
            await Cmd.applyPower(c, ally, 'strength', 1, mm.creature);
          }
        }
        await Cmd.gainBlock(c, mm.creature, 20, VP.Move, null);
      },
      [{ kind: 'buff' }, { kind: 'defend' }],
    );
    const burnBranch = new ConditionalBranchState('BURN_BRIGHT_FOR_ME_BRANCH');
    const offWithHead = new MoveState('OFF_WITH_YOUR_HEAD_MOVE', async (c, mm) => monsterAttack(c, mm, headDmg, 5), [
      { kind: 'attack', damage: headDmg, hits: 5 },
    ]);
    const execution = new MoveState('EXECUTION_MOVE', async (c, mm) => monsterAttack(c, mm, execDmg), [
      { kind: 'attack', damage: execDmg },
    ]);
    const enrage = new MoveState(
      'ENRAGE_MOVE',
      async (c, mm) => {
        await Cmd.applyPower(c, mm.creature, 'strength', 2, mm.creature);
      },
      [{ kind: 'buff' }],
    );
    puppet.followUpId = 'YOU_ARE_MINE_MOVE';
    youreMine.followUpId = 'YOURE_MINE_NOW_BRANCH';
    branch.add((_c, mm) => !(mm.props.hasAmalgamDied as boolean), 'BURN_BRIGHT_FOR_ME_MOVE');
    branch.add(() => true, 'OFF_WITH_YOUR_HEAD_MOVE');
    burnBright.followUpId = 'BURN_BRIGHT_FOR_ME_BRANCH';
    burnBranch.add((_c, mm) => !(mm.props.hasAmalgamDied as boolean), 'BURN_BRIGHT_FOR_ME_MOVE');
    burnBranch.add(() => true, 'OFF_WITH_YOUR_HEAD_MOVE');
    offWithHead.followUpId = 'EXECUTION_MOVE';
    execution.followUpId = 'ENRAGE_MOVE';
    enrage.followUpId = 'OFF_WITH_YOUR_HEAD_MOVE';
    return new MonsterMachine(
      [puppet, youreMine, branch, burnBright, burnBranch, offWithHead, execution, enrage],
      puppet,
    );
  },
});

// Test Subject (boss): Adaptable 1 + Enrage 2/3; Bite (20/22) <-> Skull Bash (14/16 + Vulnerable 1);
// at 0 HP it performs Respawn (form 2: 200/212 HP + Painful Stabs 1; form 3: 300/313 HP + Nemesis 1,
// loses Adaptable and Painful Stabs). Form 2: Multi Claw (10/11, hits grow each use); form 3:
// Phase 3 Lacerate (10/11 x3) -> Big Pounce (45) -> Burning Growl (3/5 Burn + Str 2/3) -> Lacerate.
registerMonster({
  id: 'test_subject',
  minHp: (a) => asc(a, 'tough', 111, 100),
  maxHp: (a) => asc(a, 'tough', 111, 100),
  async afterAddedToRoom(c, m) {
    m.props.respawns = (m.props.respawns as number) ?? 0;
    m.props.extraMultiClaw = (m.props.extraMultiClaw as number) ?? 0;
    await Cmd.applyPower(c, m.creature, 'adaptable', 1, m.creature);
    await Cmd.applyPower(c, m.creature, 'enrage', asc(m.props.ascension as number, 'deadly', 3, 2), m.creature);
  },
  generateMachine(m: MonsterInst) {
    const a = m.props.ascension as number;
    const biteDmg = asc(a, 'deadly', 22, 20);
    const skullDmg = asc(a, 'deadly', 16, 14);
    const clawDmg = asc(a, 'deadly', 11, 10);
    const lacerateDmg = asc(a, 'deadly', 11, 10);
    const burnCount = asc(a, 'deadly', 5, 3);
    const growlStr = asc(a, 'deadly', 3, 2);
    const secondHp = asc(a, 'tough', 212, 200);
    const thirdHp = asc(a, 'tough', 313, 300);
    const respawn = new MoveState(
      'RESPAWN_MOVE',
      async (c, mm) => {
        const n = ((mm.props.respawns as number) ?? 0) + 1;
        mm.props.respawns = n;
        mm.creature.reviving = false;
        const ap = mm.creature.getPower('adaptable');
        if (ap) ap.data = { ...(ap.data ?? {}), reviving: false };
        const hp = n === 1 ? secondHp : thirdHp;
        mm.creature.maxHp = hp;
        mm.creature.hp = hp;
        c.addLog('log.heal', { target: c.creatureName(mm.creature), amount: hp }, 'good');
        if (n === 1) {
          await Cmd.applyPower(c, mm.creature, 'painful_stabs', 1, mm.creature);
        } else {
          await Cmd.applyPower(c, mm.creature, 'nemesis', 1, mm.creature);
          const adapt = mm.creature.getPower('adaptable');
          if (adapt) c.removePower(adapt);
          const stabs = mm.creature.getPower('painful_stabs');
          if (stabs) c.removePower(stabs);
        }
      },
      [{ kind: 'heal' }, { kind: 'buff' }],
      'REVIVE_BRANCH',
      true,
    );
    const bite = new MoveState('BITE_MOVE', async (c, mm) => monsterAttack(c, mm, biteDmg), [
      { kind: 'attack', damage: biteDmg },
    ]);
    const skullBash = new MoveState(
      'SKULL_BASH_MOVE',
      async (c, mm) => {
        await monsterAttack(c, mm, skullDmg);
        for (const target of [c.playerCreature]) {
          if (target.alive) await Cmd.applyPower(c, target, 'vulnerable', 1, mm.creature);
        }
      },
      [{ kind: 'attack', damage: skullDmg }, { kind: 'debuff' }],
    );
    const multiClaw = new MoveState(
      'MULTI_CLAW_MOVE',
      async (c, mm) => {
        const extra = (mm.props.extraMultiClaw as number) ?? 0;
        await monsterAttack(c, mm, clawDmg, 3 + extra);
        mm.props.extraMultiClaw = extra + 1;
      },
      [{ kind: 'attack', damage: clawDmg, hits: 3 }],
    );
    const lacerate = new MoveState('PHASE3_LACERATE_MOVE', async (c, mm) => monsterAttack(c, mm, lacerateDmg, 3), [
      { kind: 'attack', damage: lacerateDmg, hits: 3 },
    ]);
    const bigPounce = new MoveState('BIG_POUNCE', async (c, mm) => monsterAttack(c, mm, 45), [
      { kind: 'attack', damage: 45 },
    ]);
    const burningGrowl = new MoveState(
      'BURNING_GROWL_MOVE',
      async (c, mm) => {
        for (let i = 0; i < burnCount; i++) c.generateCard('burn', 'discard');
        c.addLog('log.enemyAddsCards', { n: burnCount, card: 'Burn' });
        await Cmd.applyPower(c, mm.creature, 'strength', growlStr, mm.creature);
      },
      [{ kind: 'status', count: burnCount }, { kind: 'buff' }],
    );
    const reviveBranch = new ConditionalBranchState('REVIVE_BRANCH');
    reviveBranch.add((_c, mm) => ((mm.props.respawns as number) ?? 0) < 2, 'MULTI_CLAW_MOVE');
    reviveBranch.add(() => true, 'PHASE3_LACERATE_MOVE');
    respawn.followUpId = 'REVIVE_BRANCH';
    bite.followUpId = 'SKULL_BASH_MOVE';
    skullBash.followUpId = 'BITE_MOVE';
    multiClaw.followUpId = 'MULTI_CLAW_MOVE';
    lacerate.followUpId = 'BIG_POUNCE';
    bigPounce.followUpId = 'BURNING_GROWL_MOVE';
    burningGrowl.followUpId = 'PHASE3_LACERATE_MOVE';
    return new MonsterMachine(
      [respawn, bite, skullBash, multiClaw, lacerate, bigPounce, burningGrowl, reviveBranch],
      bite,
    );
  },
});

// ---------------------------------------------------------------------------
// Glory encounters (Act 4)
// ---------------------------------------------------------------------------

const genc = (
  id: string,
  weak: boolean,
  build: EncounterDef['build'],
  kind: EncounterDef['kind'] = 'monster',
): EncounterDef => ({
  id,
  nameKey: `encounter.${id}`,
  act: 'glory',
  weak,
  kind,
  build,
});

function createScrolls(rng: Rng, count: number): { id: string; props?: Record<string, any>; slot?: string | null }[] {
  const start = rng.nextInt(3);
  const out: { id: string; props?: Record<string, any>; slot?: string | null }[] = [];
  for (let index = 0; index < count; index++) {
    const starterMoveIdx = index === 3 ? 2 : (start + index) % 3;
    out.push({ id: 'scroll_of_biting', props: { starterMoveIdx } });
  }
  return out;
}

registerEncounter(genc('aeonglass_boss', false, () => [{ id: 'aeonglass' }], 'boss'));
registerEncounter(genc('axebots_normal', false, () => [{ id: 'axebot', slot: 'front' }]));
registerEncounter(genc('construct_menagerie_normal', false, () => [
  { id: 'punch_construct' },
  { id: 'cubex_construct' },
  { id: 'cubex_construct' },
]));
registerEncounter(genc('devoted_sculptor_weak', true, () => [{ id: 'devoted_sculptor' }]));
registerEncounter(genc('fabricator_normal', false, () => [{ id: 'fabricator', slot: 'fabricator' }]));
registerEncounter(genc('frog_knight_normal', false, () => [{ id: 'frog_knight' }]));
registerEncounter(genc('globe_head_normal', false, () => [{ id: 'globe_head' }]));
registerEncounter(
  genc(
    'knights_elite',
    false,
    () => [
      { id: 'flail_knight', slot: 'first' },
      { id: 'spectral_knight', slot: 'second' },
      { id: 'magi_knight', slot: 'third' },
    ],
    'elite',
  ),
);
registerEncounter(genc('mecha_knight_elite', false, () => [{ id: 'mecha_knight' }], 'elite'));
registerEncounter(genc('owl_magistrate_normal', false, () => [{ id: 'owl_magistrate' }]));
registerEncounter(
  genc('queen_boss', false, () => [
    { id: 'torch_head_amalgam', slot: 'amalgam' },
    { id: 'queen', slot: 'queen' },
  ], 'boss'),
);
registerEncounter(genc('scrolls_of_biting_normal', false, (rng: Rng) => createScrolls(rng, 4)));
registerEncounter(genc('scrolls_of_biting_weak', true, (rng: Rng) => createScrolls(rng, 3)));
registerEncounter(genc('slimed_berserker_normal', false, () => [{ id: 'slimed_berserker' }]));
registerEncounter(genc('soul_nexus_elite', false, () => [{ id: 'soul_nexus' }], 'elite'));
registerEncounter(genc('test_subject_boss', false, () => [{ id: 'test_subject' }], 'boss'));
registerEncounter(genc('the_lost_and_forgotten_normal', false, () => [
  { id: 'the_lost' },
  { id: 'the_forgotten' },
]));
registerEncounter(genc('turret_operator_weak', true, () => [
  { id: 'living_shield' },
  { id: 'turret_operator' },
]));
