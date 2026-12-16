import { describe, expect, it } from 'vitest';
import '../src/game/content';
import { Combat, VP, cardHasKeyword, makeCard, type CardInst, type MoveState } from '../src/game/combat';
import { RunState } from '../src/game/run';
import { allEncounters, allMonsters, getCardDef } from '../src/game/registry';
import { OFFICIAL_CARDS, OFFICIAL_ENCOUNTERS, OFFICIAL_MONSTERS, OFFICIAL_POWERS } from '../src/i18n/official';
import { t, setLocale, LOCALES } from '../src/i18n';

function newRun(seed = 'ACT3', asc = 0): RunState {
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
  const run = newRun(opts.seed ?? 'ACT3', opts.asc ?? 0);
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

describe('Act 3 Hive complete roster', () => {
  it('registers all weak/normal/elite/boss encounters and monsters with official names', () => {
    const act3 = allEncounters().filter((e) => e.act === 'hive');
    const weak = act3.filter((e) => e.kind === 'monster' && e.weak).map((e) => e.id).sort();
    const normal = act3.filter((e) => e.kind === 'monster' && !e.weak).map((e) => e.id).sort();
    const elite = act3.filter((e) => e.kind === 'elite').map((e) => e.id).sort();
    const boss = act3.filter((e) => e.kind === 'boss').map((e) => e.id).sort();
    expect(weak).toEqual(['bowlbugs_weak', 'exoskeletons_weak', 'thieving_hopper_weak', 'tunneler_weak']);
    expect(normal).toEqual([
      'bowlbugs_normal', 'chompers_normal', 'exoskeletons_normal', 'hunter_killer_normal',
      'louse_progenitor_normal', 'mytes_normal', 'ovicopter_normal', 'slumbering_beetle_normal',
      'spiny_toad_normal', 'the_obscura_normal',
    ]);
    expect(elite).toEqual(['decimillipede_elite', 'entomancer_elite', 'infested_prisms_elite']);
    expect(boss).toEqual(['kaiser_crab_boss', 'knowledge_demon_boss', 'the_insatiable_boss']);
    for (const id of [
      'bowlbug_egg', 'bowlbug_nectar', 'bowlbug_rock', 'bowlbug_silk', 'chomper', 'crusher', 'decimillipede_segment',
      'entomancer', 'exoskeleton', 'hunter_killer', 'infested_prism', 'knowledge_demon', 'louse_progenitor', 'myte',
      'ovicopter', 'parafright', 'rocket', 'slumbering_beetle', 'spiny_toad', 'the_insatiable', 'the_obscura',
      'thieving_hopper', 'tough_egg', 'tunneler',
    ]) {
      expect(allMonsters().some((d) => d.id === id), id).toBe(true);
      expect(OFFICIAL_MONSTERS[id], id).toBeTruthy();
    }
    for (const e of act3) expect(OFFICIAL_ENCOUNTERS[e.id], e.id).toBeTruthy();
    for (const p of [
      'imbalanced', 'reattach', 'personal_hive', 'hard_to_kill', 'tender', 'vital_spark', 'tainted', 'curl_up',
      'slumber', 'hatch', 'disintegration', 'mind_rot', 'sloth', 'waste_away', 'back_attack_left',
      'back_attack_right', 'surrounded', 'crab_rage', 'escape_artist', 'flutter', 'swipe', 'burrowed', 'sandpit',
    ]) {
      expect(OFFICIAL_POWERS[p], p).toBeTruthy();
    }
    expect(OFFICIAL_CARDS.toxic).toBeTruthy();
    expect(OFFICIAL_CARDS.frantic_escape).toBeTruthy();
    expect(getCardDef('toxic').keywords).toContain('Exhaust');
    expect(getCardDef('frantic_escape').cost).toBe(1);
  });

  it('localizes every new monster, encounter and power in all 16 languages', () => {
    const orig = 'en';
    try {
      for (const l of LOCALES) {
        setLocale(l.code);
        for (const id of ['bowlbugs_normal', 'chompers_normal', 'decimillipede_elite', 'kaiser_crab_boss', 'knowledge_demon_boss', 'the_insatiable_boss']) {
          expect(t(`encounter.${id}`), `${l.code} encounter ${id}`).not.toMatch(/^encounter\./);
        }
        for (const id of ['bowlbug_rock', 'chomper', 'decimillipede_segment', 'entomancer', 'hunter_killer', 'infested_prism', 'knowledge_demon', 'the_insatiable', 'thieving_hopper']) {
          expect(t(`monster.${id}`), `${l.code} monster ${id}`).not.toMatch(/^monster\./);
        }
        for (const id of ['imbalanced', 'personal_hive', 'vital_spark', 'slumber', 'sandpit', 'surrounded', 'crab_rage']) {
          expect(t(`power.${id}`), `${l.code} power ${id}`).not.toMatch(/^power\./);
        }
      }
    } finally {
      setLocale(orig);
    }
  });

  it('runs a full turn of every Act 3 encounter without errors', async () => {
    const ids = allEncounters().filter((e) => e.act === 'hive').map((e) => e.id);
    expect(ids.length).toBe(20);
    for (const id of ids) {
      const { c } = await startEncounter(id, { seed: `RUN-${id}` });
      expect(c.enemies.length, id).toBeGreaterThan(0);
      await c.endTurn();
    }
  });

  it('Bowlbug Rock becomes off balance when its Headbutt is fully blocked and stuns itself', async () => {
    const { c } = await startEncounter('bowlbugs_normal');
    const rock = c.enemies.find((e) => e.monster?.defId === 'bowlbug_rock')!;
    expect(rock.hasPower('imbalanced')).toBe(true);
    // Unblocked Headbutt: stays balanced.
    c.playerCreature.hp = 100;
    c.playerCreature.block = 0;
    await perform(c, rock.monster!, 'HEADBUTT_MOVE');
    expect(rock.monster!.props.isOffBalance).toBeFalsy();
    // Fully blocked Headbutt: off balance -> immediate Dizzy stun.
    c.playerCreature.block = 100;
    await perform(c, rock.monster!, 'HEADBUTT_MOVE');
    expect(rock.monster!.props.isOffBalance).toBe(true);
    expect(rock.monster!.nextMove?.id).toBe('DIZZY_MOVE');
    await perform(c, rock.monster!, 'DIZZY_MOVE');
    expect(rock.monster!.props.isOffBalance).toBe(false);
  });

  it('Decimillipede segments have unique even max HP and reattach with 25 HP while others live', async () => {
    const { c } = await startEncounter('decimillipede_elite');
    const segs = c.enemies.filter((e) => e.monster?.defId === 'decimillipede_segment');
    expect(segs.length).toBe(3);
    const hps = segs.map((s) => s.maxHp);
    expect(new Set(hps).size).toBe(3);
    expect(hps.every((h) => h % 2 === 0)).toBe(true);
    expect(segs.every((s) => s.powerAmount('reattach') === 25)).toBe(true);
    await c.damage([segs[0]!], 500, VP.Move, c.playerCreature, null);
    expect(segs[0]!.alive).toBe(false);
    expect(segs[0]!.reviving).toBe(true);
    c.checkWin();
    expect(c.won).toBe(false);
    c.playerCreature.hp = 500;
    c.playerCreature.maxHp = 500;
    await c.endTurn();
    expect(segs[0]!.alive).toBe(true);
    expect(segs[0]!.hp).toBe(25);
    // Kill every remaining segment: the elite finally dies.
    for (const s of segs) {
      if (s.alive) await c.damage([s], 500, VP.Move, c.playerCreature, null);
    }
    c.checkWin();
    expect(c.won).toBe(true);
  });

  it('Entomancer Personal Hive adds Dazed to the draw pile and Pheromone Spit grows its hive', async () => {
    const { c } = await startEncounter('entomancer_elite');
    const ent = c.enemies[0]!;
    expect(ent.powerAmount('personal_hive')).toBe(1);
    const before = c.drawPile.filter((x) => x.defId === 'dazed').length;
    c.energy = 10;
    const s = give(c, 'strike_ironclad');
    expect(await c.playCard(s, ent)).toBe(true);
    expect(c.drawPile.filter((x) => x.defId === 'dazed').length).toBe(before + 1);
    await perform(c, ent.monster!, 'PHEROMONE_SPIT_MOVE');
    expect(ent.powerAmount('personal_hive')).toBe(2);
    expect(ent.powerAmount('strength')).toBe(1);
    await perform(c, ent.monster!, 'PHEROMONE_SPIT_MOVE');
    expect(ent.powerAmount('personal_hive')).toBe(3);
    expect(ent.powerAmount('strength')).toBe(2);
    await perform(c, ent.monster!, 'PHEROMONE_SPIT_MOVE');
    expect(ent.powerAmount('personal_hive')).toBe(3);
    expect(ent.powerAmount('strength')).toBe(4);
  });

  it('Exoskeleton has Hard to Kill 9 and slot-based openers', async () => {
    const { c } = await startEncounter('exoskeletons_normal');
    const exos = c.enemies.filter((e) => e.monster?.defId === 'exoskeleton');
    expect(exos.length).toBe(4);
    const bySlot = (slot: string) => exos.find((e) => e.slotName === slot)!;
    expect(bySlot('first').monster!.nextMove?.id).toBe('SKITTER_MOVE');
    expect(bySlot('second').monster!.nextMove?.id).toBe('MANDIBLES_MOVE');
    expect(bySlot('third').monster!.nextMove?.id).toBe('ENRAGE_MOVE');
    const first = bySlot('first');
    expect(first.powerAmount('hard_to_kill')).toBe(9);
    const hp0 = first.hp;
    await c.damage([first], 20, VP.Move, c.playerCreature, null);
    expect(first.hp).toBe(hp0 - 9);
    await c.damage([first], 20, VP.Move, c.playerCreature, null);
    expect(first.hp).toBe(hp0 - 18);
  });

  it('Hunter Killer Tender reduces Strength/Dexterity per card played and restores it at turn end', async () => {
    const { c } = await startEncounter('hunter_killer_normal');
    const hk = c.enemies[0]!;
    await perform(c, hk.monster!, 'TENDERIZING_GOOP_MOVE');
    expect(c.playerCreature.powerAmount('tender')).toBe(1);
    c.energy = 10;
    const s1 = give(c, 'strike_ironclad');
    const s2 = give(c, 'defend_ironclad');
    await c.playCard(s1, hk);
    expect(c.playerCreature.powerAmount('strength')).toBe(-1);
    expect(c.playerCreature.powerAmount('dexterity')).toBe(-1);
    await c.playCard(s2, null);
    expect(c.playerCreature.powerAmount('strength')).toBe(-2);
    c.playerCreature.hp = 100;
    await c.endTurn();
    expect(c.playerCreature.powerAmount('strength')).toBe(0);
    expect(c.playerCreature.powerAmount('dexterity')).toBe(0);
  });

  it('Infested Prism Vital Spark applies Tainted when a Skill is played (+damage until next turn)', async () => {
    const { c } = await startEncounter('infested_prisms_elite');
    const prism = c.enemies[0]!;
    expect(prism.powerAmount('vital_spark')).toBe(2);
    c.energy = 10;
    const d = give(c, 'defend_ironclad');
    await c.playCard(d, null);
    expect(c.playerCreature.powerAmount('tainted')).toBe(2);
    expect(c.previewDamage(c.playerCreature, prism, 10, VP.Move, null)).toBe(12);
    c.playerCreature.hp = 100;
    await c.endTurn();
    expect(c.playerCreature.hasPower('tainted')).toBe(false);
  });

  it('Ovicopter lays 3 Tough Eggs that hatch into 19-23 HP hatchlings and die with their leader', async () => {
    const { c } = await startEncounter('ovicopter_normal');
    const ov = c.enemies[0]!;
    expect(ov.monster!.nextMove?.id).toBe('LAY_EGGS_MOVE');
    c.playerCreature.hp = 100;
    await c.endTurn(); // Lay Eggs
    const eggs = c.enemies.filter((e) => e.monster?.defId === 'tough_egg');
    expect(eggs.map((e) => e.slotName)).toEqual(['egg5', 'egg4', 'egg3']);
    expect(eggs.every((e) => e.hasPower('minion') && e.hasPower('hatch'))).toBe(true);
    const egg = eggs[0]!;
    await perform(c, egg.monster!, 'HATCH_MOVE');
    expect(egg.monster!.props.isHatched).toBe(true);
    expect(egg.hasPower('hatch')).toBe(false);
    expect(egg.hp).toBeGreaterThanOrEqual(19);
    expect(egg.hp).toBeLessThanOrEqual(23);
    expect(egg.maxHp).toBe(egg.hp);
    await c.damage([ov], 5000, VP.Move, c.playerCreature, null);
    c.checkWin();
    expect(c.won).toBe(true);
    expect(eggs.every((e) => !e.alive)).toBe(true);
  });

  it('Chompers: Artifact 2, second one opens with Screech (3 Dazed), first opens with Clamp', async () => {
    const { c } = await startEncounter('chompers_normal');
    const chompers = c.enemies.filter((e) => e.monster?.defId === 'chomper');
    expect(chompers.length).toBe(2);
    expect(chompers.every((x) => x.powerAmount('artifact') === 2)).toBe(true);
    expect(chompers[0]!.monster!.nextMove?.id).toBe('CLAMP_MOVE');
    expect(chompers[1]!.monster!.nextMove?.id).toBe('SCREECH_MOVE');
    const before = c.discardPile.length;
    await perform(c, chompers[1]!.monster!, 'SCREECH_MOVE');
    expect(c.discardPile.length).toBe(before + 3);
    expect(c.discardPile.slice(-3).every((x) => x.defId === 'dazed')).toBe(true);
  });

  it('Kaiser Crab: Surrounded makes rear attacks deal 50% more; Crab Rage triggers on ally death', async () => {
    const { c } = await startEncounter('kaiser_crab_boss');
    const crusher = c.enemies.find((e) => e.monster?.defId === 'crusher')!;
    const rocket = c.enemies.find((e) => e.monster?.defId === 'rocket')!;
    expect(c.playerCreature.powerAmount('surrounded')).toBe(1);
    // Default facing right: the left crab (Crusher) strikes from behind.
    expect(c.previewDamage(c.playerCreature, crusher, 10, VP.Move, null)).toBe(15);
    expect(c.previewDamage(c.playerCreature, rocket, 10, VP.Move, null)).toBe(10);
    // Target the Crusher with a card -> player faces left -> Rocket now back-attacks.
    c.energy = 10;
    const s = give(c, 'strike_ironclad');
    await c.playCard(s, crusher);
    expect(c.previewDamage(c.playerCreature, rocket, 10, VP.Move, null)).toBe(15);
    expect(c.previewDamage(c.playerCreature, crusher, 10, VP.Move, null)).toBe(10);
    // Killing Rocket enrages Crusher: +6 Strength and 99 Block, then Crab Rage is removed.
    await c.damage([rocket], 5000, VP.Move, c.playerCreature, null);
    expect(crusher.powerAmount('strength')).toBe(6);
    expect(crusher.block).toBe(99);
    expect(crusher.hasPower('crab_rage')).toBe(false);
  });

  it('Knowledge Demon: Curse of Knowledge applies Disintegration and Mind Rot; Sloth/Waste Away limit actions', async () => {
    const { c } = await startEncounter('knowledge_demon_boss');
    const demon = c.enemies[0]!;
    expect(demon.monster!.nextMove?.id).toBe('CURSE_OF_KNOWLEDGE_MOVE');
    c.playerCreature.hp = 100;
    c.playerCreature.block = 0;
    await c.endTurn();
    expect(c.playerCreature.powerAmount('disintegration')).toBe(6);
    expect(c.playerCreature.powerAmount('mind_rot')).toBe(1);
    expect(c.hand.length).toBe(4); // 5 - 1 from Mind Rot
    expect(demon.monster!.nextMove?.id).toBe('SLAP_MOVE');
    // Disintegration deals 6 at the end of the player's turn.
    c.playerCreature.hp = 100;
    c.playerCreature.block = 0;
    await c.endTurn();
    expect(c.playerCreature.hp).toBeLessThanOrEqual(94);
    // Sloth 3: at most 3 cards per turn.
    await c.applyPower(c.playerCreature, 'sloth', 3, demon);
    c.energy = 10;
    c.hand = [];
    const cards = [give(c, 'strike_ironclad'), give(c, 'strike_ironclad'), give(c, 'strike_ironclad'), give(c, 'strike_ironclad')];
    expect(await c.playCard(cards[0]!, demon)).toBe(true);
    expect(await c.playCard(cards[1]!, demon)).toBe(true);
    expect(await c.playCard(cards[2]!, demon)).toBe(true);
    expect(c.canPlayCard(cards[3]!, demon)).toBe('reason.sloth');
    // Waste Away 1: lose 1 Energy each turn.
    c.playerCreature.hp = 100;
    await c.endTurn();
    await c.applyPower(c.playerCreature, 'waste_away', 1, demon);
    c.playerCreature.hp = 100;
    await c.endTurn();
    expect(c.energy).toBe(2);
  });

  it('Louse Progenitor Curl Up grants Block after the triggering attack card resolves', async () => {
    const { c } = await startEncounter('louse_progenitor_normal');
    const louse = c.enemies[0]!;
    expect(louse.powerAmount('curl_up')).toBe(14);
    c.energy = 10;
    const s = give(c, 'strike_ironclad');
    await c.playCard(s, louse);
    expect(louse.block).toBe(14);
    expect(louse.hasPower('curl_up')).toBe(false);
    expect(louse.monster!.props.curled).toBe(true);
  });

  it('Myte opens with Toxic (2 per slot second Suck), Toxic cards hurt at end of turn', async () => {
    const { c } = await startEncounter('mytes_normal');
    const mytes = c.enemies.filter((e) => e.monster?.defId === 'myte');
    const first = mytes.find((m) => m.slotName === 'first')!;
    const second = mytes.find((m) => m.slotName === 'second')!;
    expect(first.monster!.nextMove?.id).toBe('TOXIC_MOVE');
    expect(second.monster!.nextMove?.id).toBe('SUCK_MOVE');
    const hand0 = c.hand.length;
    await perform(c, first.monster!, 'TOXIC_MOVE');
    const toxics = c.hand.filter((x) => x.defId === 'toxic');
    expect(c.hand.length).toBe(hand0 + 2);
    expect(toxics.length).toBe(2);
    expect(cardHasKeyword(toxics[0]!, 'Exhaust')).toBe(true);
    expect(c.canPlayCard(toxics[0]!, null)).toBeNull();
    c.playerCreature.hp = 100;
    c.playerCreature.block = 0;
    await c.endTurn();
    // 2 Toxic cards in hand: 5 each at end of turn, plus enemy attacks.
    expect(c.playerCreature.hp).toBeLessThanOrEqual(90);
  });

  it('Slumbering Beetle keeps Block while Slumbering, wakes stunned when hit enough, and rolls out when the timer ends', async () => {
    const { c } = await startEncounter('slumbering_beetle_normal');
    const beetle = c.enemies.find((e) => e.monster?.defId === 'slumbering_beetle')!;
    expect(beetle.powerAmount('plating')).toBe(15);
    expect(beetle.powerAmount('slumber')).toBe(3);
    expect(beetle.monster!.nextMove?.id).toBe('SNORE_MOVE');
    // Natural wake after 3 enemy turns.
    for (let i = 0; i < 3; i++) {
      c.playerCreature.hp = 100;
      c.playerCreature.block = 0;
      await c.endTurn();
    }
    expect(beetle.hasPower('slumber')).toBe(false);
    expect(beetle.hasPower('plating')).toBe(false);
    expect(beetle.monster!.nextMove?.id).toBe('ROLL_OUT_MOVE');

    // Damage path: three unblocked hits spend the Slumber and stun it on waking.
    const { c: c2 } = await startEncounter('slumbering_beetle_normal');
    const b2 = c2.enemies.find((e) => e.monster?.defId === 'slumbering_beetle')!;
    b2.block = 0;
    await c2.damage([b2], 1, VP.Move, c2.playerCreature, null);
    expect(b2.powerAmount('slumber')).toBe(2);
    await c2.damage([b2], 1, VP.Move, c2.playerCreature, null);
    expect(b2.powerAmount('slumber')).toBe(1);
    b2.block = 0;
    await c2.damage([b2], 1, VP.Move, c2.playerCreature, null);
    expect(b2.hasPower('slumber')).toBe(false);
    expect(b2.monster!.nextMove?.id).toBe('WAKE_STUNNED');
    c2.playerCreature.hp = 100;
    await c2.endTurn();
    expect(b2.hasPower('plating')).toBe(false);
    expect(b2.monster!.nextMove?.id).toBe('ROLL_OUT_MOVE');
  });

  it('Spiny Toad gains Thorns 5 then Spike Explosion consumes them', async () => {
    const { c } = await startEncounter('spiny_toad_normal');
    const toad = c.enemies[0]!;
    await perform(c, toad.monster!, 'PROTRUDING_SPIKES_MOVE');
    expect(toad.powerAmount('thorns')).toBe(5);
    await perform(c, toad.monster!, 'SPIKE_EXPLOSION_MOVE');
    expect(toad.hasPower('thorns')).toBe(false);
  });

  it('The Insatiable Liquify creates Sandpit + 6 Frantic Escape; Sandpit buries the player when it expires', async () => {
    const { c, run } = await startEncounter('the_insatiable_boss');
    const ins = c.enemies[0]!;
    expect(ins.monster!.nextMove?.id).toBe('LIQUIFY_GROUND_MOVE');
    c.playerCreature.hp = 500;
    c.playerCreature.maxHp = 500;
    await perform(c, ins.monster!, 'LIQUIFY_GROUND_MOVE');
    expect(ins.powerAmount('sandpit')).toBe(4);
    const sp = ins.getPower('sandpit')!;
    expect(sp.data?.target).toBe(c.playerCreature);
    const allCards = [...c.hand, ...c.drawPile, ...c.discardPile];
    expect(allCards.filter((x) => x.defId === 'frantic_escape').length).toBe(6);
    expect(c.discardPile.filter((x) => x.defId === 'frantic_escape').length).toBe(3);
    // Frantic Escape raises the Sandpit countdown and its own cost for the combat.
    c.energy = 10;
    const fe = give(c, 'frantic_escape');
    expect(c.effectiveCost(fe)).toBe(1);
    expect(await c.playCard(fe, null)).toBe(true);
    expect(ins.powerAmount('sandpit')).toBe(5);
    const fe2 = give(c, 'frantic_escape');
    expect(c.effectiveCost(fe)).toBe(2);
    expect(c.effectiveCost(fe2)).toBe(1);
    void run;

    // Sandpit with 1 turn left kills the player at the start of the next enemy turn.
    const { c: c2 } = await startEncounter('the_insatiable_boss');
    const ins2 = c2.enemies[0]!;
    await c2.applyPower(ins2, 'sandpit', 1, ins2);
    ins2.getPower('sandpit')!.data = { target: c2.playerCreature };
    c2.playerCreature.hp = 100;
    c2.playerCreature.block = 0;
    await c2.endTurn();
    expect(c2.lost).toBe(true);
  });

  it('The Obscura summons an Illusion Parafright and Wail buffs all living allies', async () => {
    const { c } = await startEncounter('the_obscura_normal');
    const obs = c.enemies[0]!;
    expect(obs.monster!.nextMove?.id).toBe('ILLUSION_MOVE');
    c.playerCreature.hp = 100;
    await c.endTurn();
    const para = c.enemies.find((e) => e.monster?.defId === 'parafright');
    expect(para, 'Parafright summoned').toBeTruthy();
    expect(para!.hasPower('illusion')).toBe(true);
    expect(para!.hasPower('minion')).toBe(true);
    await perform(c, obs.monster!, 'SAIL_MOVE');
    expect(obs.powerAmount('strength')).toBe(3);
    expect(para!.powerAmount('strength')).toBe(3);
  });

  it('Thieving Hopper steals a card (Swipe), Flutter halves damage and stuns when broken, Escape removes it', async () => {
    const { c, run } = await startEncounter('thieving_hopper_weak');
    const hopper = c.enemies[0]!;
    expect(hopper.powerAmount('escape_artist')).toBe(5);
    expect(hopper.monster!.nextMove?.id).toBe('THIEVERY_MOVE');
    const pileCount = () => c.drawPile.length + c.discardPile.length + c.hand.length + c.playPile.length + c.exhaustPile.length;
    const count0 = pileCount();
    c.playerCreature.hp = 100;
    c.playerCreature.block = 0;
    await perform(c, hopper.monster!, 'THIEVERY_MOVE');
    expect(pileCount()).toBe(count0 - 1);
    expect(hopper.hasPower('swipe')).toBe(true);
    const stolen = hopper.getPower('swipe')!.data?.stolen;
    expect(stolen).toBeTruthy();
    // Flutter: halves attack damage.
    await perform(c, hopper.monster!, 'FLUTTER_MOVE');
    expect(hopper.powerAmount('flutter')).toBe(5);
    expect(c.previewDamage(hopper, c.playerCreature, 10, VP.Move, null)).toBe(5);
    hopper.hp = 500;
    hopper.maxHp = 500;
    for (let i = 0; i < 5; i++) {
      hopper.block = 0;
      await c.damage([hopper], 10, VP.Move, c.playerCreature, null);
    }
    expect(hopper.hasPower('flutter')).toBe(false);
    expect(hopper.monster!.nextMove?.id).toBe('FLUTTER_STUN');
    // Killing the hopper returns the stolen card to the player's deck.
    const deck0 = run.player.deck.length;
    await c.damage([hopper], 9999, VP.Move, c.playerCreature, null);
    c.checkWin();
    expect(c.won).toBe(true);
    expect(run.player.deck.length).toBe(deck0 + 1);
    expect(run.player.deck[run.player.deck.length - 1]!.defId).toBe(stolen.defId);

    // Escape removes the hopper from combat without death rewards.
    const { c: c2 } = await startEncounter('thieving_hopper_weak');
    const h2 = c2.enemies[0]!;
    await perform(c2, h2.monster!, 'ESCAPE_MOVE');
    expect(h2.alive).toBe(false);
    expect(h2.powers.length).toBe(0);
  });

  it('Tunneler Burrowed keeps its Block and breaking it stuns the Tunneler', async () => {
    const { c } = await startEncounter('tunneler_weak');
    const tun = c.enemies[0]!;
    expect(tun.monster!.nextMove?.id).toBe('BITE_MOVE');
    c.playerCreature.hp = 300;
    c.playerCreature.maxHp = 300;
    await c.endTurn(); // Bite
    await c.endTurn(); // Burrow -> Burrowed + Block 32
    expect(tun.hasPower('burrowed')).toBe(true);
    expect(tun.block).toBe(32);
    // Block is not cleared while Burrowed.
    await c.endTurn();
    expect(tun.block).toBe(32);
    // Breaking the Block stuns it and removes Burrowed.
    await c.damage([tun], 40, VP.Move, c.playerCreature, null);
    expect(tun.block).toBe(0);
    expect(tun.hasPower('burrowed')).toBe(false);
    expect(tun.monster!.nextMove?.id).toBe('STUNNED');
    await c.endTurn();
    expect(tun.monster!.nextMove?.id).toBe('BITE_MOVE');
  });

  it('Toxic is a 1-cost Exhaust Status that deals 5 at end of turn in hand', async () => {
    const { c } = await startEncounter('lone_nibbit');
    c.hand = [];
    const tox = give(c, 'toxic');
    expect(c.effectiveCost(tox)).toBe(1);
    expect(cardHasKeyword(tox, 'Exhaust')).toBe(true);
    c.playerCreature.hp = 100;
    c.playerCreature.block = 0;
    const hp0 = c.playerCreature.hp;
    await c.endTurn();
    expect(c.playerCreature.hp).toBeLessThanOrEqual(hp0 - 5);
  });
});
