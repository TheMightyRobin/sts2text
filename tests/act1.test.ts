import { describe, expect, it } from 'vitest';
import '../src/game/content';
import { Combat, VP, cardHasKeyword, makeCard, type CardInst, type MoveState } from '../src/game/combat';
import { RunState } from '../src/game/run';
import { allEncounters, allMonsters, getCardDef, getPowerDef } from '../src/game/registry';
import { OFFICIAL_ENCOUNTERS, OFFICIAL_MONSTERS, OFFICIAL_POWERS } from '../src/i18n/official';
import { t, setLocale, LOCALES } from '../src/i18n';

function newRun(seed = 'ACT1', asc = 0): RunState {
  const run = RunState.newRun({ seed, ascension: asc, characterId: 'ironclad' });
  run.room = null;
  run.player.hp = 100;
  run.player.maxHp = 100;
  return run;
}

async function startEncounter(encId: string, opts: { seed?: string; asc?: number } = {}): Promise<{ run: RunState; c: Combat; encId: string }> {
  const run = newRun(opts.seed ?? 'ACT1', opts.asc ?? 0);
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

describe('Act 1 Overgrowth complete roster', () => {
  it('registers all weak/normal/elite/boss encounters and monsters with official names', () => {
    const act1 = allEncounters().filter((e) => (e.act ?? 'overgrowth') === 'overgrowth');
    const weak = act1.filter((e) => e.kind === 'monster' && e.weak).map((e) => e.id).sort();
    const normal = act1.filter((e) => e.kind === 'monster' && !e.weak).map((e) => e.id).sort();
    const elite = act1.filter((e) => e.kind === 'elite').map((e) => e.id).sort();
    const boss = act1.filter((e) => e.kind === 'boss').map((e) => e.id).sort();
    expect(weak).toEqual(['fuzzy_wurm_crawler', 'lone_nibbit', 'shrinker_beetle', 'slimes_weak']);
    expect(normal).toEqual([
      'cubex_construct', 'flyconid', 'fogmog', 'inklets', 'mawler', 'nibbits', 'ruby_raiders',
      'shrinker_beetle_and_fuzzy_wurm_crawler', 'slimes_normal', 'slithering_strangler',
      'snapping_jaxfruit_and_flyconid', 'vine_shambler',
    ]);
    expect(elite).toEqual(['bygone_effigy', 'byrdonis', 'phrog_parasite']);
    expect(boss).toEqual(['ceremonial_beast', 'the_kin', 'vantom']);
    for (const m of ['cubex_construct', 'fogmog', 'inklet', 'slithering_strangler', 'vine_shambler', 'bygone_effigy', 'byrdonis', 'phrog_parasite', 'ceremonial_beast', 'kin_priest', 'vantom']) {
      expect(allMonsters().some((d) => d.id === m), m).toBe(true);
      expect(OFFICIAL_MONSTERS[m], m).toBeTruthy();
    }
    for (const e of act1) expect(OFFICIAL_ENCOUNTERS[e.id], e.id).toBeTruthy();
    for (const p of ['artifact', 'slippery', 'illusion', 'minion', 'constrict', 'tangled', 'slow', 'territorial', 'infested', 'plow', 'ringing']) {
      expect(OFFICIAL_POWERS[p], p).toBeTruthy();
    }
  });

  it('localizes every new monster, encounter and power in all 16 languages', () => {
    const orig = 'en';
    try {
      for (const l of LOCALES) {
        setLocale(l.code);
        for (const id of ['cubex_construct', 'fogmog', 'inklets', 'bygone_effigy', 'byrdonis', 'phrog_parasite', 'ceremonial_beast', 'the_kin', 'vantom']) {
          expect(t(`encounter.${id}`), `${l.code} encounter ${id}`).not.toMatch(/^encounter\./);
        }
        for (const id of ['cubex_construct', 'fogmog', 'eye_with_teeth', 'inklet', 'wriggler', 'kin_priest', 'kin_follower', 'vantom']) {
          expect(t(`monster.${id}`), `${l.code} monster ${id}`).not.toMatch(/^monster\./);
        }
        for (const id of ['artifact', 'slippery', 'slow', 'territorial', 'plow']) {
          expect(t(`power.${id}`), `${l.code} power ${id}`).not.toMatch(/^power\./);
        }
      }
    } finally {
      setLocale(orig);
    }
  });

  it('runs a full turn of every Act 1 encounter without errors', async () => {
    const ids = allEncounters().filter((e) => (e.act ?? 'overgrowth') === 'overgrowth').map((e) => e.id);
    for (const id of ids) {
      const { c } = await startEncounter(id, { seed: `RUN-${id}` });
      expect(c.enemies.length, id).toBeGreaterThan(0);
      // Player turn: do nothing; enemy turn executes the AI without throwing.
      await c.endTurn();
    }
  });

  it('Cubex Construct starts with 13 Block and 1 Artifact that negates the next debuff', async () => {
    const { c } = await startEncounter('cubex_construct');
    const cubex = c.enemies[0]!;
    expect(cubex.block).toBe(13);
    expect(cubex.powerAmount('artifact')).toBe(1);
    c.playerCreature.powers = [];
    await c.applyPower(cubex, 'vulnerable', 2, c.playerCreature);
    expect(cubex.hasPower('vulnerable')).toBe(false);
    expect(cubex.powerAmount('artifact')).toBe(0);
    await c.applyPower(cubex, 'vulnerable', 2, c.playerCreature);
    expect(cubex.powerAmount('vulnerable')).toBe(2);
  });

  it('Inklet and Vantom cap each hit to 1 HP loss via Slippery, consuming a stack', async () => {
    const { c } = await startEncounter('vantom');
    const vantom = c.enemies[0]!;
    expect(vantom.powerAmount('slippery')).toBe(8);
    const hp0 = vantom.hp;
    await c.damage([vantom], 30, VP.Move, c.playerCreature, null);
    expect(vantom.hp).toBe(hp0 - 1);
    expect(vantom.powerAmount('slippery')).toBe(7);
    await c.damage([vantom], 30, VP.Move, c.playerCreature, null);
    expect(vantom.hp).toBe(hp0 - 2);
  });

  it('Bygone Effigy Slow increases attack damage taken by 10% per card played this turn', async () => {
    const { c } = await startEncounter('bygone_effigy');
    const effigy = c.enemies[0]!;
    expect(effigy.powerAmount('slow')).toBe(1);
    expect(c.previewDamage(effigy, c.playerCreature, 10, VP.Move, null)).toBe(10);
    c.energy = 10;
    const s1 = give(c, 'strike_ironclad');
    const s2 = give(c, 'strike_ironclad');
    expect(await c.playCard(s1, effigy)).toBe(true);
    expect(await c.playCard(s2, effigy)).toBe(true);
    // 10 * 1.2 = 12
    expect(c.previewDamage(effigy, c.playerCreature, 10, VP.Move, null)).toBe(12);
  });

  it('Fogmog summons an Eye with Teeth that revives at full HP and vanishes with its leader', async () => {
    const { c } = await startEncounter('fogmog');
    const fogmog = c.enemies[0]!;
    expect(fogmog.monster!.defId).toBe('fogmog');
    // End turn 1: Illusory Spores summons the Eye (spawned this turn, so it skips its move).
    await c.endTurn();
    const eye = c.enemies.find((e) => e.monster?.defId === 'eye_with_teeth');
    expect(eye, 'Eye with Teeth summoned').toBeTruthy();
    expect(eye!.hasPower('illusion')).toBe(true);
    expect(eye!.hasPower('minion')).toBe(true);
    expect(c.won).toBe(false);
    // Kill the Eye: it enters reviving state instead of being removed, so combat continues.
    await c.damage([eye!], 100, VP.Move, c.playerCreature, null);
    expect(eye!.alive).toBe(false);
    expect(eye!.reviving).toBe(true);
    expect(c.isInProgress).toBe(true);
    // End the next enemy turn: the Eye revives at full HP.
    await c.endTurn();
    expect(eye!.alive).toBe(true);
    expect(eye!.hp).toBe(eye!.maxHp);
    // Kill both Fogmog and the Eye: combat ends and the minion does not linger.
    await c.damage([fogmog], 500, VP.Move, c.playerCreature, null);
    c.checkWin();
    expect(c.won).toBe(true);
    expect(eye!.alive).toBe(false);
  });

  it('Phrog Parasite releases four stunned Wrigglers on death; Wriggle adds Infection', async () => {
    const { c } = await startEncounter('phrog_parasite');
    const phrog = c.enemies[0]!;
    expect(phrog.powerAmount('infested')).toBe(1);
    await c.damage([phrog], 500, VP.Move, c.playerCreature, null);
    const wrigglers = c.enemies.filter((e) => e.monster?.defId === 'wriggler');
    expect(wrigglers.length).toBe(4);
    expect(wrigglers.map((w) => w.slotName)).toEqual(['wriggler1', 'wriggler2', 'wriggler3', 'wriggler4']);
    expect(wrigglers.every((w) => w.block === 0)).toBe(true);
    // Slot 2 starts with Wriggle (Infection + Strength); put it into its wriggle state and perform.
    const w2 = wrigglers.find((w) => w.slotName === 'wriggler2')!;
    expect(w2.monster!.machine!.current.id).toBe('SPAWNED_MOVE');
    const hp0 = w2.hp;
    const discard0 = c.discardPile.length;
    // Advance to Wriggle by skipping spawned + bite via state machine directly.
    w2.monster!.machine!.current = w2.monster!.machine!.states['WRIGGLE_MOVE']!;
    await (w2.monster!.machine!.states['WRIGGLE_MOVE'] as MoveState).perform(c, w2.monster!, [c.playerCreature]);
    expect(c.discardPile.length).toBe(discard0 + 1);
    expect(c.discardPile[c.discardPile.length - 1]!.defId).toBe('infection');
    expect(w2.powerAmount('strength')).toBe(2);
    expect(w2.hp).toBe(hp0);
  });

  it('Constrict damages the player at end of turn while the Strangler lives', async () => {
    const { c } = await startEncounter('slithering_strangler');
    const strangler = c.enemies.find((e) => e.monster?.defId === 'slithering_strangler')!;
    await c.applyPower(c.playerCreature, 'constrict', 3, strangler);
    c.playerCreature.block = 0;
    const hp0 = c.playerCreature.hp;
    await c.endTurn();
    // 3 from Constrict at end of player turn; then enemy moves may add more damage.
    expect(c.playerCreature.hp).toBeLessThanOrEqual(hp0 - 3);
    expect(c.isInProgress || c.lost).toBe(true);
  });

  it('Vine Shambler Tangled raises Attack costs this turn and clears at end of turn', async () => {
    const { c } = await startEncounter('vine_shambler');
    const shambler = c.enemies[0]!;
    // Trigger Grasping Vines directly.
    const vineState = shambler.monster!.machine!.states['GRASPING_VINES_MOVE'] as MoveState;
    await vineState.perform(c, shambler.monster!, [c.playerCreature]);
    expect(c.playerCreature.powerAmount('tangled')).toBe(1);
    const strike = give(c, 'strike_ironclad');
    expect(c.effectiveCost(strike)).toBe(2);
    // Untargeted skill is unaffected.
    const defend = give(c, 'defend_ironclad');
    expect(c.effectiveCost(defend)).toBe(1);
    c.hand = [];
    await c.endTurn();
    expect(c.playerCreature.hasPower('tangled')).toBe(false);
    expect(c.effectiveCost(strike)).toBe(1);
  });

  it('Ceremonial Beast Plow triggers Stun then Beast Cry Ringing (only 1 card per turn)', async () => {
    const { c } = await startEncounter('ceremonial_beast');
    const beast = c.enemies[0]!;
    beast.hp = 160;
    beast.maxHp = 252;
    c.playerCreature.powers = [];
    // Apply Plow and Strength, then damage the beast below the threshold.
    await c.applyPower(beast, 'plow', 150, beast);
    await c.applyPower(beast, 'strength', 5, beast);
    await c.applyPower(beast, 'setup_strike', 2, beast);
    await c.damage([beast], 20, VP.Move, c.playerCreature, null);
    expect(beast.hp).toBe(140);
    expect(beast.hasPower('plow')).toBe(false);
    expect(beast.hasPower('strength')).toBe(false);
    expect(beast.hasPower('setup_strike')).toBe(false);
    expect(beast.monster!.nextMove?.id).toBe('STUN_MOVE');
    // This enemy turn is the Stun (no-op); next turn's Beast Cry applies Ringing.
    c.playerCreature.hp = 100;
    await c.endTurn();
    c.playerCreature.hp = 100;
    c.playerCreature.block = 0;
    await c.endTurn();
    expect(c.playerCreature.powerAmount('ringing')).toBe(1);
    c.energy = 10;
    const a = give(c, 'strike_ironclad');
    const b = give(c, 'strike_ironclad');
    expect(await c.playCard(a, beast)).toBe(true);
    expect(c.canPlayCard(b, beast)).toBe('reason.ringing');
  });

  it('The Kin: killing the Kin Priest makes the Kin Followers abandon combat', async () => {
    const { c, run } = await startEncounter('the_kin');
    const priest = c.enemies.find((e) => e.monster?.defId === 'kin_priest')!;
    const followers = c.enemies.filter((e) => e.monster?.defId === 'kin_follower');
    expect(followers.length).toBe(2);
    expect(followers.every((f) => f.hasPower('minion'))).toBe(true);
    await c.damage([priest], 500, VP.Move, c.playerCreature, null);
    c.checkWin();
    expect(c.won).toBe(true);
    expect(followers.every((f) => !f.alive)).toBe(true);
    void run;
  });

  it('Status cards: Dazed Ethereal+Unplayable, Wound Unplayable, Infection hurts at turn end in hand', async () => {
    expect(cardHasKeyword(makeCard('dazed'), 'Ethereal')).toBe(true);
    expect(cardHasKeyword(makeCard('dazed'), 'Unplayable')).toBe(true);
    expect(cardHasKeyword(makeCard('wound'), 'Unplayable')).toBe(true);
    const { c } = await startEncounter('lone_nibbit');
    c.hand = [];
    c.energy = 10;
    const inf = give(c, 'infection');
    expect(c.canPlayCard(inf, null)).toBe('reason.unplayable');
    c.playerCreature.block = 0;
    const hp0 = c.playerCreature.hp;
    // End turn: Infection deals 3, then the Nibbit attacks too; at minimum Infection's 3 lands.
    const dmg = c.previewDamage(c.playerCreature, c.playerCreature, 3, VP.Unpowered | VP.Move, inf);
    expect(dmg).toBe(3);
    await c.endTurn();
    expect(c.playerCreature.hp).toBeLessThanOrEqual(hp0 - 3);
  });
});
