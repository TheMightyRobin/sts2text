import { describe, expect, it } from 'vitest';
import '../src/game/content';
import { Combat, VP, makeCard, type CardInst, type MoveState } from '../src/game/combat';
import { RunState } from '../src/game/run';
import { allEncounters, allMonsters } from '../src/game/registry';
import { OFFICIAL_ENCOUNTERS, OFFICIAL_MONSTERS, OFFICIAL_POWERS } from '../src/i18n/official';
import { t, setLocale, LOCALES } from '../src/i18n';

function newRun(seed = 'ACT2', asc = 0): RunState {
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
  const run = newRun(opts.seed ?? 'ACT2', opts.asc ?? 0);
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

function perform(c: Combat, m: { machine: any; [k: string]: any }, stateId: string): Promise<void> {
  const st = m.machine.states[stateId] as MoveState;
  return st.perform(c, m as any, [c.playerCreature]);
}

describe('Act 2 Underdocks complete roster', () => {
  it('registers all weak/normal/elite/boss encounters and monsters with official names', () => {
    const act2 = allEncounters().filter((e) => e.act === 'underdocks');
    const weak = act2.filter((e) => e.kind === 'monster' && e.weak).map((e) => e.id).sort();
    const normal = act2.filter((e) => e.kind === 'monster' && !e.weak).map((e) => e.id).sort();
    const elite = act2.filter((e) => e.kind === 'elite').map((e) => e.id).sort();
    const boss = act2.filter((e) => e.kind === 'boss').map((e) => e.id).sort();
    expect(weak).toEqual(['corpse_slugs_weak', 'seapunk_weak', 'sludge_spinner', 'toadpoles_weak']);
    expect(normal).toEqual([
      'corpse_slugs_normal', 'cultists_normal', 'fossil_stalker', 'gremlin_merc', 'haunted_ship',
      'living_fog', 'punch_construct', 'seapunk_normal', 'sewer_clam', 'two_tailed_rats',
    ]);
    expect(elite).toEqual(['phantasmal_gardeners', 'skulking_colony', 'terror_eel']);
    expect(boss).toEqual(['lagavulin_matriarch', 'soul_fysh', 'waterfall_giant']);
    for (const m of [
      'corpse_slug', 'calcified_cultist', 'damp_cultist', 'fossil_stalker', 'gremlin_merc', 'fat_gremlin',
      'sneaky_gremlin', 'haunted_ship', 'living_fog', 'gas_bomb', 'punch_construct', 'seapunk', 'sewer_clam',
      'two_tailed_rat', 'sludge_spinner', 'toadpole', 'phantasmal_gardener', 'skulking_colony', 'terror_eel',
      'lagavulin_matriarch', 'soul_fysh', 'waterfall_giant',
    ]) {
      expect(allMonsters().some((d) => d.id === m), m).toBe(true);
      expect(OFFICIAL_MONSTERS[m], m).toBeTruthy();
    }
    for (const e of act2) expect(OFFICIAL_ENCOUNTERS[e.id], e.id).toBeTruthy();
    for (const p of [
      'hardened_shell', 'skittish', 'smoggy', 'shriek', 'asleep', 'ravenous', 'suck', 'vigor',
      'steam_eruption', 'heist', 'thievery', 'surprise', 'intangible', 'thorns',
    ]) {
      expect(OFFICIAL_POWERS[p], p).toBeTruthy();
    }
  });

  it('localizes every new monster, encounter and power in all 16 languages', () => {
    const orig = 'en';
    try {
      for (const l of LOCALES) {
        setLocale(l.code);
        for (const id of ['corpse_slugs_normal', 'cultists_normal', 'two_tailed_rats', 'phantasmal_gardeners', 'lagavulin_matriarch', 'soul_fysh', 'waterfall_giant']) {
          expect(t(`encounter.${id}`), `${l.code} encounter ${id}`).not.toMatch(/^encounter\./);
        }
        for (const id of ['corpse_slug', 'calcified_cultist', 'fossil_stalker', 'gremlin_merc', 'living_fog', 'haunted_ship', 'lagavulin_matriarch', 'soul_fysh', 'waterfall_giant']) {
          expect(t(`monster.${id}`), `${l.code} monster ${id}`).not.toMatch(/^monster\./);
        }
        for (const id of ['hardened_shell', 'skittish', 'smoggy', 'asleep', 'ravenous', 'suck', 'steam_eruption', 'heist']) {
          expect(t(`power.${id}`), `${l.code} power ${id}`).not.toMatch(/^power\./);
        }
      }
    } finally {
      setLocale(orig);
    }
  });

  it('runs a full turn of every Act 2 encounter without errors', async () => {
    const ids = allEncounters().filter((e) => e.act === 'underdocks').map((e) => e.id);
    expect(ids.length).toBe(20);
    for (const id of ids) {
      const { c } = await startEncounter(id, { seed: `RUN-${id}` });
      expect(c.enemies.length, id).toBeGreaterThan(0);
      await c.endTurn();
    }
  });

  it('Skulking Colony Hardened Shell caps HP loss at 20 per turn and resets next turn', async () => {
    const { c } = await startEncounter('skulking_colony');
    const colony = c.enemies[0]!;
    expect(colony.powerAmount('hardened_shell')).toBe(20);
    const hp0 = colony.hp;
    await c.damage([colony], 30, VP.Move, c.playerCreature, null);
    expect(colony.hp).toBe(hp0 - 20);
    await c.damage([colony], 10, VP.Move, c.playerCreature, null);
    expect(colony.hp).toBe(hp0 - 20);
    // New player turn resets the per-turn budget.
    c.playerCreature.hp = 100;
    await c.endTurn();
    await c.damage([colony], 10, VP.Move, c.playerCreature, null);
    expect(colony.hp).toBe(hp0 - 30);
  });

  it('Skittish Gardener gains Block the first time a card hits it each turn', async () => {
    const { c } = await startEncounter('phantasmal_gardeners');
    const gardener = c.enemies.find((e) => e.slotName === 'first')!;
    expect(gardener.powerAmount('skittish')).toBe(6);
    c.energy = 10;
    const hp0 = gardener.hp;
    const s1 = give(c, 'strike_ironclad');
    expect(await c.playCard(s1, gardener)).toBe(true);
    expect(gardener.hp).toBe(hp0 - 6);
    expect(gardener.block).toBe(6);
    // Second hit is absorbed by the block -> no unblocked damage, no additional block.
    const s2 = give(c, 'strike_ironclad');
    expect(await c.playCard(s2, gardener)).toBe(true);
    expect(gardener.block).toBe(0);
    expect(gardener.hp).toBe(hp0 - 6);
    // Third hit lands but the power has already triggered this turn.
    const s3 = give(c, 'strike_ironclad');
    expect(await c.playCard(s3, gardener)).toBe(true);
    expect(gardener.hp).toBe(hp0 - 12);
    expect(gardener.block).toBe(0);
  });

  it('Fossil Stalker Suck gains Strength when its attack deals unblocked damage', async () => {
    const { c } = await startEncounter('fossil_stalker');
    const stalker = c.enemies[0]!;
    expect(stalker.powerAmount('suck')).toBe(3);
    expect(stalker.monster!.nextMove?.id).toBe('LATCH_MOVE');
    c.playerCreature.block = 0;
    await c.endTurn();
    expect(stalker.powerAmount('strength')).toBe(3);
  });

  it('Living Fog Smoggy limits the player to one Skill per turn, cleared at turn end', async () => {
    const { c } = await startEncounter('living_fog');
    c.playerCreature.block = 0;
    await c.endTurn(); // Advanced Gas applies Smoggy 1 to the player
    expect(c.playerCreature.powerAmount('smoggy')).toBe(1);
    c.energy = 10;
    c.hand = [];
    const d1 = give(c, 'defend_ironclad');
    const d2 = give(c, 'defend_ironclad');
    const st = give(c, 'strike_ironclad');
    expect(await c.playCard(d1, null)).toBe(true);
    expect(c.canPlayCard(d2, null)).toBe('reason.smoggy');
    expect(c.canPlayCard(st, c.enemies[0]!)).toBeNull();
    c.playerCreature.hp = 100;
    await c.endTurn();
    const d3 = give(c, 'defend_ironclad');
    expect(c.canPlayCard(d3, null)).toBeNull();
  });

  it('Living Fog Bloat summons a Minion Gas Bomb into the first free slot; it dies with its leader', async () => {
    const { c } = await startEncounter('living_fog');
    c.playerCreature.hp = 100;
    c.playerCreature.block = 0;
    await c.endTurn(); // Advanced Gas
    await c.endTurn(); // Bloat -> summons Gas Bomb (spawned this turn, so it skips its move)
    const fog = c.enemies.find((e) => e.monster?.defId === 'living_fog')!;
    const bomb = c.enemies.find((e) => e.monster?.defId === 'gas_bomb');
    expect(bomb, 'Gas Bomb summoned').toBeTruthy();
    expect(bomb!.slotName).toBe('bomb1');
    expect(bomb!.hasPower('minion')).toBe(true);
    expect(c.won).toBe(false);
    await c.damage([fog], 500, VP.Move, c.playerCreature, null);
    c.checkWin();
    expect(c.won).toBe(true);
    expect(bomb!.alive).toBe(false);
  });

  it('Punch Construct starts with Artifact 1 and READY grants 10 Block before Fast Punch', async () => {
    const { c } = await startEncounter('punch_construct');
    const pc = c.enemies[0]!;
    expect(pc.powerAmount('artifact')).toBe(1);
    expect(pc.monster!.nextMove?.id).toBe('READY_MOVE');
    c.playerCreature.block = 0;
    await c.endTurn();
    expect(pc.block).toBe(10);
    expect(pc.monster!.nextMove?.id).toBe('FAST_PUNCH_MOVE');
    // Artifact negates the player's next debuff.
    await c.applyPower(pc, 'vulnerable', 2, c.playerCreature);
    expect(pc.hasPower('vulnerable')).toBe(false);
  });

  it('Two-Tailed Rat Call for Backup summons another rat and caps the pack at three calls', async () => {
    const { c } = await startEncounter('two_tailed_rats');
    const rats = () => c.enemies.filter((e) => e.alive && e.monster?.defId === 'two_tailed_rat');
    expect(rats().length).toBe(3);
    const rat = rats()[0]!;
    rat.monster!.props.turnsUntilSummonable = 0;
    await perform(c, rat.monster!, 'CALL_FOR_BACKUP_MOVE');
    expect(rats().length).toBe(4);
    const spawned = rats().find((r) => r.slotName === 'second');
    expect(spawned, 'rat summoned into the last free slot').toBeTruthy();
    expect(spawned!.monster!.machine!.current.id).toBe('RAND');
    for (const r of rats()) expect(r.monster!.props.callCount).toBe(1);
    // A second call summons into the remaining free slot ("first").
    const rat2 = rats().find((r) => r.slotName === 'third')!;
    rat2.monster!.props.turnsUntilSummonable = 0;
    await perform(c, rat2.monster!, 'CALL_FOR_BACKUP_MOVE');
    expect(rats().length).toBe(5);
    expect(rats().find((r) => r.slotName === 'first')).toBeTruthy();
  });

  it('Gremlin Merc steals gold, bursts into Fat + Sneaky Gremlins on death, and the Fat Gremlin repays', async () => {
    const { c, run } = await startEncounter('gremlin_merc');
    const merc = c.enemies[0]!;
    expect(merc.powerAmount('thievery')).toBe(20);
    expect(merc.hasPower('surprise')).toBe(true);
    run.player.gold = 100;
    c.playerCreature.block = 0;
    await perform(c, merc.monster!, 'GIMME_MOVE');
    expect(run.player.gold).toBe(80);
    await c.damage([merc], 500, VP.Move, c.playerCreature, null);
    const fat = c.enemies.find((e) => e.alive && e.monster?.defId === 'fat_gremlin');
    const sneaky = c.enemies.find((e) => e.alive && e.monster?.defId === 'sneaky_gremlin');
    expect(fat, 'Fat Gremlin summoned').toBeTruthy();
    expect(sneaky, 'Sneaky Gremlin summoned').toBeTruthy();
    expect(fat!.powerAmount('heist')).toBe(20);
    expect(c.won).toBe(false);
    await c.damage([fat!], 500, VP.Move, c.playerCreature, null);
    expect(run.player.gold).toBe(100);
  });

  it('Terror Eel crossing its Shriek threshold stuns, then Terrorizes, and Vigor adds damage once', async () => {
    const { c } = await startEncounter('terror_eel');
    const eel = c.enemies[0]!;
    expect(eel.powerAmount('shriek')).toBe(70);
    expect(eel.monster!.nextMove?.id).toBe('CRASH_MOVE');
    await perform(c, eel.monster!, 'THRASH_MOVE');
    expect(eel.powerAmount('vigor')).toBe(6);
    expect(c.previewDamage(c.playerCreature, eel, 10, VP.Move, null)).toBe(16);
    // Bring the eel under the threshold with a non-lethal hit: it gets stunned and loses Shriek.
    eel.hp = 80;
    await c.damage([eel], 15, VP.Move, c.playerCreature, null);
    expect(eel.hp).toBe(65);
    expect(eel.hasPower('shriek')).toBe(false);
    expect(eel.monster!.nextMove?.id).toBe('STUN_MOVE');
    c.playerCreature.hp = 100;
    await c.endTurn(); // Stun (no-op) -> next move is Terror
    expect(eel.monster!.nextMove?.id).toBe('TERROR_MOVE');
    await c.endTurn(); // Terror: 99 Vulnerable
    // Applied during the enemy turn, then ticks down once at that enemy turn's end (99 -> 98).
    expect(c.playerCreature.powerAmount('vulnerable')).toBe(98);
  });

  it('Lagavulin Matriarch sleeps for 3 turns with Plating, and damage wakes it stunned without Plating', async () => {
    const { c } = await startEncounter('lagavulin_matriarch');
    const lag = c.enemies[0]!;
    expect(lag.powerAmount('asleep')).toBe(3);
    expect(lag.powerAmount('plating')).toBe(12);
    expect(lag.monster!.nextMove?.id).toBe('SLEEP_MOVE');
    // Natural wake after 3 enemy turns.
    c.playerCreature.hp = 100;
    await c.endTurn();
    expect(lag.powerAmount('asleep')).toBe(2);
    await c.endTurn();
    expect(lag.powerAmount('asleep')).toBe(1);
    await c.endTurn();
    expect(lag.hasPower('asleep')).toBe(false);
    expect(lag.monster!.props.isAwake).toBe(true);
    expect(lag.monster!.nextMove?.id).toBe('SLASH_MOVE');

    // Damage wakes it immediately: loses Plating and is stunned.
    const { c: c2 } = await startEncounter('lagavulin_matriarch');
    const lag2 = c2.enemies[0]!;
    await c2.damage([lag2], 5, VP.Move, c2.playerCreature, null);
    expect(lag2.hasPower('asleep')).toBe(false);
    expect(lag2.hasPower('plating')).toBe(false);
    expect(lag2.monster!.props.isAwake).toBe(true);
    expect(lag2.monster!.nextMove?.id).toBe('STUNNED');
  });

  it('Waterfall Giant Steam Eruption prevents death, stuns a turn, then Explodes for the stored damage', async () => {
    const { c } = await startEncounter('waterfall_giant');
    const giant = c.enemies[0]!;
    expect(giant.monster!.nextMove?.id).toBe('PRESSURIZE_MOVE');
    await c.applyPower(giant, 'steam_eruption', 30, giant);
    await c.damage([giant], 500, VP.Move, c.playerCreature, null);
    expect(giant.alive).toBe(true);
    expect(giant.hp).toBe(999999999);
    expect(giant.monster!.props.steamDamage).toBe(30);
    expect(giant.hasPower('steam_eruption')).toBe(false);
    expect(giant.monster!.nextMove?.id).toBe('ABOUT_TO_BLOW_MOVE');
    c.playerCreature.hp = 100;
    await c.endTurn(); // About to Blow (stun)
    expect(giant.monster!.nextMove?.id).toBe('EXPLODE_MOVE');
    c.playerCreature.hp = 100;
    c.playerCreature.block = 0;
    await c.endTurn(); // Explode for 30, then the giant is gone
    expect(c.playerCreature.hp).toBe(70);
    expect(giant.alive).toBe(false);
    expect(c.won).toBe(true);
  });

  it('Soul Fysh Beckon adds 2 Beckon cards and Fade grants Intangible 2', async () => {
    const { c } = await startEncounter('soul_fysh');
    const fysh = c.enemies[0]!;
    expect(fysh.monster!.nextMove?.id).toBe('BECKON_MOVE');
    c.playerCreature.hp = 100;
    await c.endTurn();
    const allBeckons = () => [...c.hand, ...c.drawPile, ...c.discardPile].filter((x) => x.defId === 'beckon').length;
    expect(allBeckons()).toBe(2);
    expect(c.discardPile.some((x) => x.defId === 'beckon')).toBe(true);
    await perform(c, fysh.monster!, 'FADE_MOVE');
    expect(fysh.powerAmount('intangible')).toBe(2);
    const hp0 = fysh.hp;
    await c.damage([fysh], 50, VP.Move, c.playerCreature, null);
    expect(fysh.hp).toBe(hp0 - 1);
  });

  it('Corpse Slug Ravenous triggers when an ally dies: stunned and gains Strength', async () => {
    const { c } = await startEncounter('corpse_slugs_normal');
    const slugs = c.enemies.filter((e) => e.monster?.defId === 'corpse_slug');
    expect(slugs.length).toBe(3);
    expect(slugs[0]!.powerAmount('ravenous')).toBe(4);
    await c.damage([slugs[0]!], 500, VP.Move, c.playerCreature, null);
    for (const s of slugs.slice(1)) {
      expect(s.powerAmount('strength')).toBe(4);
      expect(s.monster!.props.isRavenous).toBe(true);
      expect(s.monster!.nextMove?.id).toBe('RAVENOUS_STUN');
    }
  });

  it('Beckon is a 1-cost Status that costs 6 HP at end of turn in hand', async () => {
    const { c } = await startEncounter('lone_nibbit');
    c.hand = [];
    c.energy = 10;
    const b1 = give(c, 'beckon');
    expect(c.canPlayCard(b1, null)).toBeNull();
    expect(c.effectiveCost(b1)).toBe(1);
    expect(await c.playCard(b1, null)).toBe(true);
    const b2 = give(c, 'beckon');
    expect(c.previewDamage(c.playerCreature, c.playerCreature, 6, VP.Unblockable | VP.Unpowered | VP.Move, b2)).toBe(6);
    c.playerCreature.block = 0;
    const hp0 = c.playerCreature.hp;
    await c.endTurn();
    expect(c.playerCreature.hp).toBeLessThanOrEqual(hp0 - 6);
  });
});
