import { describe, expect, it } from 'vitest';
import '../src/game/content';
import { Combat, VP, Cmd, makeCard, type CardInst, type MoveState } from '../src/game/combat';
import { RunState } from '../src/game/run';
import { allEncounters, allMonsters, getCardDef } from '../src/game/registry';
import { OFFICIAL_CARDS, OFFICIAL_ENCOUNTERS, OFFICIAL_MONSTERS, OFFICIAL_POWERS } from '../src/i18n/official';
import { t, setLocale, LOCALES } from '../src/i18n';

function newRun(seed = 'ACT4', asc = 0): RunState {
  const run = RunState.newRun({ seed, ascension: asc, characterId: 'ironclad' });
  run.room = null;
  run.player.hp = 100;
  run.player.maxHp = 100;
  return run;
}

async function startEncounter(
  encId: string,
  opts: { seed?: string; asc?: number } = {},
): Promise<{ run: RunState; c: Combat; encId: string }> {
  const run = newRun(opts.seed ?? 'ACT4', opts.asc ?? 0);
  const enc = allEncounters().find((e) => e.id === encId);
  if (!enc) throw new Error('missing encounter ' + encId);
  const c = new Combat(run, { encounterName: enc.id, roomType: enc.kind, ui: undefined as any });
  const built = enc.build(run.rngSet.upFront);
  for (const m of built) c.addEnemy(m.id, m.props ?? {}, m.slot ?? null);
  await c.start();
  return { run, c, encId };
}

function give(c: Combat, id: string): CardInst {
  const card = makeCard(id);
  card.pile = 'hand';
  c.hand.push(card);
  return card;
}

function perform(c: Combat, monster: { machine: any; [k: string]: any }, stateId: string): Promise<void> {
  const st = monster.machine.states[stateId] as MoveState;
  return st.perform(c, monster as any, [c.playerCreature]);
}

describe('Act 4 Glory complete roster', () => {
  it('registers all weak/normal/elite/boss encounters and monsters with official names', () => {
    const act4 = allEncounters().filter((e) => e.act === 'glory');
    const weak = act4.filter((e) => e.kind === 'monster' && e.weak).map((e) => e.id).sort();
    const normal = act4.filter((e) => e.kind === 'monster' && !e.weak).map((e) => e.id).sort();
    const elite = act4.filter((e) => e.kind === 'elite').map((e) => e.id).sort();
    const boss = act4.filter((e) => e.kind === 'boss').map((e) => e.id).sort();
    expect(weak).toEqual(['devoted_sculptor_weak', 'scrolls_of_biting_weak', 'turret_operator_weak']);
    expect(normal).toEqual([
      'axebots_normal', 'construct_menagerie_normal', 'fabricator_normal', 'frog_knight_normal',
      'globe_head_normal', 'owl_magistrate_normal', 'scrolls_of_biting_normal', 'slimed_berserker_normal',
      'the_lost_and_forgotten_normal',
    ]);
    expect(elite).toEqual(['knights_elite', 'mecha_knight_elite', 'soul_nexus_elite']);
    expect(boss).toEqual(['aeonglass_boss', 'queen_boss', 'test_subject_boss']);
    for (const id of [
      'aeonglass', 'axebot', 'devoted_sculptor', 'fabricator', 'flail_knight', 'frog_knight', 'globe_head',
      'guardbot', 'living_shield', 'magi_knight', 'mecha_knight', 'noisebot', 'owl_magistrate', 'queen',
      'scroll_of_biting', 'slimed_berserker', 'soul_nexus', 'spectral_knight', 'stabbot', 'test_subject',
      'the_forgotten', 'the_lost', 'torch_head_amalgam', 'turret_operator', 'zapbot',
    ]) {
      expect(allMonsters().some((d) => d.id === id), id).toBe(true);
      expect(OFFICIAL_MONSTERS[id], id).toBeTruthy();
    }
    for (const e of act4) expect(OFFICIAL_ENCOUNTERS[e.id], e.id).toBeTruthy();
    for (const p of [
      'stock', 'galvanic', 'soar', 'hex', 'dampen', 'paper_cuts', 'rampart', 'possess_strength',
      'possess_speed', 'withering_presence', 'adaptable', 'painful_stabs', 'nemesis', 'enrage',
      'chains_of_binding', 'high_voltage',
    ]) {
      expect(OFFICIAL_POWERS[p], p).toBeTruthy();
    }
    expect(OFFICIAL_CARDS.burn).toBeTruthy();
    expect(OFFICIAL_CARDS.wither).toBeTruthy();
    expect(getCardDef('burn').keywords).toContain('Unplayable');
    expect(getCardDef('wither').keywords).toContain('Unplayable');
  });

  it('localizes every new monster, encounter, power and card in all 16 languages', () => {
    const orig = 'en';
    try {
      for (const l of LOCALES) {
        setLocale(l.code);
        for (const id of ['aeonglass_boss', 'queen_boss', 'test_subject_boss', 'knights_elite', 'fabricator_normal']) {
          expect(t(`encounter.${id}`), `${l.code} encounter ${id}`).not.toMatch(/^encounter\./);
        }
        for (const id of ['axebot', 'fabricator', 'aeonglass', 'queen', 'test_subject', 'guardbot', 'spectral_knight', 'magi_knight', 'the_lost', 'the_forgotten']) {
          expect(t(`monster.${id}`), `${l.code} monster ${id}`).not.toMatch(/^monster\./);
        }
        for (const id of ['stock', 'galvanic', 'soar', 'hex', 'dampen', 'paper_cuts', 'rampart', 'adaptable', 'enrage', 'chains_of_binding']) {
          expect(t(`power.${id}`), `${l.code} power ${id}`).not.toMatch(/^power\./);
        }
        for (const id of ['burn', 'wither']) {
          expect(t(`card.${id}`), `${l.code} card ${id}`).not.toMatch(/^card\./);
        }
      }
    } finally {
      setLocale(orig);
    }
  });

  it('runs a full turn of every Act 4 encounter without errors', async () => {
    const ids = allEncounters().filter((e) => e.act === 'glory').map((e) => e.id);
    expect(ids.length).toBe(18);
    for (const id of ids) {
      const { c } = await startEncounter(id, { seed: `RUN-${id}` });
      expect(c.enemies.length, id).toBeGreaterThan(0);
      await c.endTurn();
    }
  });

  it('Axebot respawns with Stock twice, gaining +10 max HP each time and opening with Hammer Uppercut', async () => {
    const { c } = await startEncounter('axebots_normal');
    const first = c.enemies[0]!;
    expect(first.monster!.defId).toBe('axebot');
    expect(first.maxHp).toBe(70);
    expect(first.powerAmount('stock')).toBe(2);
    expect(first.monster!.machine!.current.id).toBe('BOOT_UP_MOVE');

    await c.damage([first], 1000, VP.Move, c.playerCreature, null);
    expect(first.alive).toBe(false);
    const second = c.enemies.filter((e) => e.alive && e.monster?.defId === 'axebot')[0]!;
    expect(second).toBeTruthy();
    expect(second).not.toBe(first);
    expect(second.maxHp).toBe(80);
    expect(second.hp).toBe(80);
    expect(second.slotName).toBe('front');
    expect(second.powerAmount('stock')).toBe(1);
    expect(second.monster!.machine!.current.id).toBe('HAMMER_UPPERCUT_MOVE');
    expect(c.checkWin()).toBe(false);

    await c.damage([second], 1000, VP.Move, c.playerCreature, null);
    const third = c.enemies.filter((e) => e.alive && e.monster?.defId === 'axebot')[0]!;
    expect(third.maxHp).toBe(90);
    expect(third.hasPower('stock')).toBe(false);

    await c.damage([third], 1000, VP.Move, c.playerCreature, null);
    expect(c.enemies.some((e) => e.alive)).toBe(false);
    expect(c.checkWin()).toBe(true);
    expect(c.won).toBe(true);
  });

  it('Fabricator summons bots into bot1..bot4 slots until 4 living teammates are out', async () => {
    const { c } = await startEncounter('fabricator_normal');
    const fab = c.enemies.find((e) => e.monster?.defId === 'fabricator')!;
    await perform(c, fab.monster!, 'FABRICATE_MOVE');
    expect(c.enemies.length).toBe(3);
    const bots = c.enemies.filter((e) => e !== fab);
    expect(bots.map((b) => b.slotName).sort()).toEqual(['bot1', 'bot2']);
    expect(bots.every((b) => b.powerAmount('minion') === 1)).toBe(true);
    const ids = bots.map((b) => b.monster!.defId).sort();
    expect(ids.some((x) => x === 'guardbot' || x === 'noisebot')).toBe(true);
    expect(ids.some((x) => x === 'stabbot' || x === 'zapbot')).toBe(true);

    c.playerCreature.hp = 100;
    await perform(c, fab.monster!, 'FABRICATING_STRIKE_MOVE');
    expect(c.playerCreature.hp).toBe(82);
    expect(c.enemies.length).toBe(4);
    expect(c.enemies[3]!.slotName).toBe('bot3');

    // 3 living teammates -> Fabricate spawns one more (bot4), then the second spawn is blocked at 4.
    await perform(c, fab.monster!, 'FABRICATE_MOVE');
    expect(c.enemies.length).toBe(5);
    expect(c.enemies[4]!.slotName).toBe('bot4');
    // 4 living teammates -> Fabricate can no longer spawn anything.
    await perform(c, fab.monster!, 'FABRICATE_MOVE');
    expect(c.enemies.length).toBe(5);

    // Guardbot shields the Fabricator for 15.
    const { c: c2 } = await startEncounter('fabricator_normal', { seed: 'GUARD' });
    const fab2 = c2.enemies.find((e) => e.monster?.defId === 'fabricator')!;
    const guard = await c2.summonMonster('guardbot', {}, 'bot1');
    await perform(c2, guard.monster!, 'GUARD_MOVE');
    expect(fab2.block).toBe(15);
  });

  it('Globe Head Galvanic punishes Power cards with 6 damage per play', async () => {
    const { c } = await startEncounter('globe_head_normal');
    const gh = c.enemies[0]!;
    expect(gh.powerAmount('galvanic')).toBe(6);
    expect(c.playerCreature.hp).toBe(100);
    await c.playCard(give(c, 'defend_ironclad'), null);
    expect(c.playerCreature.hp).toBe(100);
    c.playerCreature.block = 0;
    await c.playCard(give(c, 'inflame'), null);
    expect(c.playerCreature.hp).toBe(94);
  });

  it('Mecha Knight adds 4 Burn to hand with Flamethrower and gains Block + Strength with Windup', async () => {
    const { c } = await startEncounter('mecha_knight_elite');
    const mk = c.enemies[0]!;
    expect(mk.powerAmount('artifact')).toBe(3);
    await perform(c, mk.monster!, 'FLAMETHROWER_MOVE');
    expect(c.playerCreature.hp).toBe(92);
    expect(c.hand.filter((x) => x.defId === 'burn').length).toBe(4);
    await perform(c, mk.monster!, 'WINDUP_MOVE');
    expect(mk.block).toBe(15);
    expect(mk.powerAmount('strength')).toBe(5);
  });

  it('Owl Magistrate Soar halves attack damage and Verdict removes it with 4 Vulnerable', async () => {
    const { c } = await startEncounter('owl_magistrate_normal');
    const owl = c.enemies[0]!;
    await perform(c, owl.monster!, 'JUDICIAL_FLIGHT');
    expect(owl.hasPower('soar')).toBe(true);
    const before = owl.hp;
    await c.damage([owl], 10, VP.Move, c.playerCreature, null);
    expect(owl.hp).toBe(before - 5);
    await perform(c, owl.monster!, 'VERDICT');
    expect(owl.hasPower('soar')).toBe(false);
    expect(c.playerCreature.powerAmount('vulnerable')).toBe(4);
    expect(c.playerCreature.hp).toBe(100 - 33);
  });

  it('Spectral Knight Hex makes all hand cards Ethereal and clears when the knight dies', async () => {
    const { c } = await startEncounter('knights_elite');
    const spectral = c.enemies.find((e) => e.monster?.defId === 'spectral_knight')!;
    await Cmd.applyPower(c, c.playerCreature, 'hex', 2, spectral);
    const card = give(c, 'defend_ironclad');
    await c.endTurn();
    expect(card.pile).toBe('exhaust');
    expect(c.exhaustPile.includes(card)).toBe(true);
    await c.damage([spectral], 1000, VP.Move, c.playerCreature, null);
    expect(c.playerCreature.hasPower('hex')).toBe(false);
  });

  it('Magi Knight Dampen downgrades upgraded cards and restores them on death', async () => {
    const { c } = await startEncounter('knights_elite');
    const magi = c.enemies.find((e) => e.monster?.defId === 'magi_knight')!;
    const up = makeCard('defend_ironclad', true);
    up.pile = 'hand';
    c.hand.push(up);
    expect(up.vals.block).toBe(8);
    await perform(c, magi.monster!, 'DAMPEN_MOVE');
    expect(c.playerCreature.hasPower('dampen')).toBe(true);
    expect(up.upgraded).toBe(false);
    expect(up.vals.block).toBe(5);
    await c.damage([magi], 1000, VP.Move, c.playerCreature, null);
    expect(c.playerCreature.hasPower('dampen')).toBe(false);
    expect(up.upgraded).toBe(true);
    expect(up.vals.block).toBe(8);
  });

  it('Scroll of Biting Paper Cuts lowers the player Max HP on unblocked attack damage', async () => {
    const { c } = await startEncounter('scrolls_of_biting_normal');
    const scrolls = c.enemies.filter((e) => e.monster?.defId === 'scroll_of_biting');
    expect(scrolls.length).toBe(4);
    const idx = scrolls.map((s) => s.monster!.props.starterMoveIdx as number);
    expect(idx[3]).toBe(2);
    expect((idx[1]! - idx[0]! + 3) % 3).toBe(1);
    expect((idx[2]! - idx[1]! + 3) % 3).toBe(1);
    const first = scrolls[0]!;
    expect(first.powerAmount('paper_cuts')).toBe(2);
    await perform(c, first.monster!, 'CHOMP');
    expect(c.playerCreature.hp).toBe(86);
    expect(c.playerCreature.maxHp).toBe(98);
    expect(c.player.maxHp).toBe(98);
  });

  it('Slimed Berserker vomits 10 Slimed into the discard pile', async () => {
    const { c } = await startEncounter('slimed_berserker_normal');
    const sb = c.enemies[0]!;
    await perform(c, sb.monster!, 'VOMIT_ICHOR_MOVE');
    expect(c.discardPile.filter((x) => x.defId === 'slimed').length).toBe(10);
  });

  it('The Lost and The Forgotten possess Strength/Dexterity and return it on death', async () => {
    const { c } = await startEncounter('the_lost_and_forgotten_normal');
    const lost = c.enemies.find((e) => e.monster?.defId === 'the_lost')!;
    const forgotten = c.enemies.find((e) => e.monster?.defId === 'the_forgotten')!;
    expect(lost.hasPower('possess_strength')).toBe(true);
    expect(forgotten.hasPower('possess_speed')).toBe(true);

    await perform(c, lost.monster!, 'DEBILITATING_SMOG');
    expect(c.playerCreature.powerAmount('strength')).toBe(-2);
    expect(lost.powerAmount('strength')).toBe(2);
    await c.damage([lost], 1000, VP.Move, c.playerCreature, null);
    expect(c.playerCreature.powerAmount('strength')).toBe(0);

    await perform(c, forgotten.monster!, 'MIASMA');
    expect(c.playerCreature.powerAmount('dexterity')).toBe(-2);
    expect(forgotten.block).toBe(8);
    expect(forgotten.powerAmount('dexterity')).toBe(2);
    c.playerCreature.hp = 100;
    c.playerCreature.block = 0;
    await perform(c, forgotten.monster!, 'DREAD');
    expect(c.playerCreature.hp).toBe(85); // 13/15 base + own Dexterity 2
    await c.damage([forgotten], 1000, VP.Move, c.playerCreature, null);
    expect(c.playerCreature.powerAmount('dexterity')).toBe(0);
  });

  it('Living Shield Rampart grants Turret Operator 25 Block each turn and Smash once alone', async () => {
    const { c } = await startEncounter('turret_operator_weak');
    const shield = c.enemies.find((e) => e.monster?.defId === 'living_shield')!;
    const turret = c.enemies.find((e) => e.monster?.defId === 'turret_operator')!;
    expect(shield.powerAmount('rampart')).toBe(25);
    expect(turret.block).toBe(25);
    c.playerCreature.hp = 100;
    await perform(c, shield.monster!, 'SHIELD_SLAM_MOVE');
    expect(c.playerCreature.hp).toBe(94);
    await c.damage([turret], 1000, VP.Move, c.playerCreature, null);
    await perform(c, shield.monster!, 'SMASH_MOVE');
    expect(c.playerCreature.hp).toBe(78);
    expect(shield.powerAmount('strength')).toBe(3);
  });

  it('Aeonglass adds Withers with Withering Presence and scales them with Increasing Intensity', async () => {
    const { c } = await startEncounter('aeonglass_boss');
    const ao = c.enemies[0]!;
    expect(ao.powerAmount('withering_presence')).toBe(6);
    expect(ao.powerAmount('artifact')).toBe(3);
    await perform(c, ao.monster!, 'EBB_MOVE');
    expect(ao.block).toBe(33);
    expect(c.playerCreature.hp).toBe(78);

    c.hand.length = 0;
    c.drawPile.length = 0;
    c.discardPile.length = 0;
    c.energy = 20;
    for (let i = 0; i < 5; i++) give(c, 'defend_ironclad');
    for (const card of [...c.hand]) await c.playCard(card, null);
    expect(c.hand.filter((x) => x.defId === 'wither').length).toBe(0);
    give(c, 'defend_ironclad');
    await c.playCard(c.hand[c.hand.length - 1]!, null);
    const withersInHand = c.hand.filter((x) => x.defId === 'wither');
    expect(withersInHand.length).toBe(1);
    expect(withersInHand[0]!.vals.damage).toBe(3);

    await perform(c, ao.monster!, 'INCREASING_INTENSITY_MOVE');
    expect(withersInHand[0]!.vals.damage).toBe(6);
    const newWithers = c.discardPile.filter((x) => x.defId === 'wither');
    expect(newWithers.length).toBe(1);
    expect(newWithers[0]!.vals.damage).toBe(6);
    expect(ao.powerAmount('strength')).toBe(3);
    expect(ao.monster!.props.witherUpgradeCount).toBe(1);
    expect(ao.monster!.props.additionalStrength).toBe(1);
  });

  it('Queen Chains of Binding binds the first 3 drawn cards and allows only one Bound play per turn', async () => {
    const { c } = await startEncounter('queen_boss');
    const queen = c.enemies.find((e) => e.monster?.defId === 'queen')!;
    const amalgam = c.enemies.find((e) => e.monster?.defId === 'torch_head_amalgam')!;
    expect(amalgam.powerAmount('minion')).toBe(1);

    await perform(c, queen.monster!, 'PUPPET_STRINGS_MOVE');
    expect(c.playerCreature.powerAmount('chains_of_binding')).toBe(3);
    await c.drawCards(4, false);
    const p = c.playerCreature.getPower('chains_of_binding')!;
    const bound = p.data!.bound as Set<number>;
    expect(bound.size).toBe(3);
    const boundCards = c.hand.filter((x) => bound.has(x.uid));
    expect(boundCards.length).toBe(3);
    c.energy = 10;
    expect(await c.playCard(boundCards[0]!, c.enemies[0]!)).toBe(true);
    expect(c.canPlayCard(boundCards[1]!, c.enemies[0]!)).toBe('reason.bound');
    await c.endTurn();
    expect(c.playerCreature.hasPower('chains_of_binding')).toBe(true);
  });

  it('Queen buffs allies with Burn Bright For Me and enrages when the Amalgam dies', async () => {
    const { c } = await startEncounter('queen_boss');
    const queen = c.enemies.find((e) => e.monster?.defId === 'queen')!;
    const amalgam = c.enemies.find((e) => e.monster?.defId === 'torch_head_amalgam')!;
    await perform(c, queen.monster!, 'BURN_BRIGHT_FOR_ME_MOVE');
    expect(queen.block).toBe(20);
    expect(amalgam.powerAmount('strength')).toBe(1);
    c.stunMonster(queen.monster!, 'BURN_BRIGHT_FOR_ME_MOVE');
    await c.damage([amalgam], 1000, VP.Move, c.playerCreature, null);
    expect(amalgam.alive).toBe(false);
    expect(queen.monster!.props.hasAmalgamDied).toBe(true);
    expect(queen.monster!.nextMove?.id).toBe('ENRAGE_MOVE');
    c.playerCreature.hp = 100;
    c.playerCreature.block = 0;
    await perform(c, queen.monster!, 'OFF_WITH_YOUR_HEAD_MOVE');
    expect(c.playerCreature.hp).toBe(100 - 15); // 3 x5
  });

  it('Test Subject enrages on Skills, respawns twice through RESPAWN_MOVE, then stays dead', async () => {
    const { c } = await startEncounter('test_subject_boss');
    const subject = c.enemies[0]!;
    expect(subject.hp).toBe(100);
    expect(subject.powerAmount('enrage')).toBe(2);
    expect(subject.powerAmount('adaptable')).toBe(1);

    const skill = give(c, 'defend_ironclad');
    await c.playCard(skill, null);
    expect(subject.powerAmount('strength')).toBe(2);

    // First death -> form 2 via RESPAWN_MOVE on the enemy turn.
    await c.damage([subject], 1000, VP.Move, c.playerCreature, null);
    expect(subject.hp).toBe(0);
    expect(subject.alive).toBe(false);
    expect(subject.reviving).toBe(true);
    expect(subject.monster!.nextMove?.id).toBe('RESPAWN_MOVE');
    expect(c.checkWin()).toBe(false);
    await c.endTurn();
    expect(subject.alive).toBe(true);
    expect(subject.reviving).toBe(false);
    expect(subject.maxHp).toBe(200);
    expect(subject.hp).toBe(200);
    expect(subject.powerAmount('painful_stabs')).toBe(1);
    expect(subject.monster!.nextMove?.id).toBe('MULTI_CLAW_MOVE');

    // Multi Claw grows by one hit each use; Painful Stabs adds 1 Wound per unblocked hit.
    c.playerCreature.hp = 100;
    c.playerCreature.block = 0;
    c.discardPile = [];
    // Subject still has +2 Strength from Enrage: 3 hits of 12, then 4 hits of 12.
    await perform(c, subject.monster!, 'MULTI_CLAW_MOVE');
    expect(c.playerCreature.hp).toBe(64);
    expect(c.discardPile.filter((x) => x.defId === 'wound').length).toBe(3);
    expect(subject.monster!.props.extraMultiClaw).toBe(1);
    await perform(c, subject.monster!, 'MULTI_CLAW_MOVE');
    expect(c.playerCreature.hp).toBe(16);
    expect(c.discardPile.filter((x) => x.defId === 'wound').length).toBe(7);

    // Second death -> form 3: Nemesis + Phase 3 Lacerate, Adaptable and Painful Stabs removed.
    await c.damage([subject], 1000, VP.Move, c.playerCreature, null);
    expect(subject.reviving).toBe(true);
    expect(subject.monster!.nextMove?.id).toBe('RESPAWN_MOVE');
    await c.endTurn();
    expect(subject.maxHp).toBe(300);
    expect(subject.hp).toBe(300);
    expect(subject.hasPower('nemesis')).toBe(true);
    expect(subject.hasPower('adaptable')).toBe(false);
    expect(subject.hasPower('painful_stabs')).toBe(false);
    expect(subject.monster!.nextMove?.id).toBe('PHASE3_LACERATE_MOVE');
    expect(subject.hasPower('intangible')).toBe(true);

    // Third death is final.
    const it = subject.getPower('intangible');
    if (it) c.removePower(it);
    await c.damage([subject], 9999, VP.Move, c.playerCreature, null);
    expect(subject.alive).toBe(false);
    expect(subject.reviving).toBe(false);
    expect(c.checkWin()).toBe(true);
    expect(c.won).toBe(true);
  });
});
