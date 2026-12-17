import { describe, expect, it } from 'vitest';
import '../src/game/content';
import { RunState } from '../src/game/run';
import { createEventScene, getEventDef, eventPoolFor } from '../src/game/events';
import { allCards, getCardDef, getRelicDef, allRelics, allPowers } from '../src/game/registry';
import { makeCard } from '../src/game/combat';
import { setLocale, t } from '../src/i18n';
import { eventOptionText, eventPageText, eventTitle, cardText, cardName, relicDesc } from '../src/i18n/describe';
import { GameApp } from '../src/tui/app';
import { renderFrame } from '../src/tui/render';

const tick = () => new Promise<void>((r) => setTimeout(r, 0));
const wait = async (n = 8) => {
  for (let i = 0; i < n; i++) await tick();
};

function freshRun(seed = 'EVENTSEED', asc = 0): RunState {
  const run = RunState.newRun({ seed, ascension: asc, characterId: 'ironclad' });
  run.room = null;
  run.ui = { chooseCard: async (_p: string, cards: any[]) => cards[0] ?? null };
  return run;
}

function openEvent(run: RunState, id: string): any {
  run.room = { type: 'event', event: createEventScene(run, id) } as any;
  return (run.room as any).event;
}

async function choose(run: RunState, key: string): Promise<void> {
  const scene = (run.room as any).event;
  const idx = scene.options.findIndex((o: any) => o.key === key);
  if (idx < 0) throw new Error(`option ${key} not offered: ${scene.options.map((o: any) => o.key).join(',')}`);
  const ok = await run.chooseEventOption(idx);
  expect(ok).toBe(true);
}

const findUnknown = (run: RunState) => run.map.nodes.find((n) => n.type === 'unknown')!;

describe('Act 1 map-point events', () => {
  it('registers all 12 Overgrowth events with official texts in every locale', () => {
    const ids = [
      'AROMA_OF_CHAOS',
      'BYRDONIS_NEST',
      'DENSE_VEGETATION',
      'JUNGLE_MAZE_ADVENTURE',
      'LUMINOUS_CHOIR',
      'MORPHIC_GROVE',
      'SAPPHIRE_SEED',
      'TABLET_OF_TRUTH',
      'UNREST_SITE',
      'WELLSPRING',
      'WHISPERING_HOLLOW',
      'WOOD_CARVINGS',
    ];
    const pool = eventPoolFor('overgrowth');
    for (const id of ids) {
      expect(pool).toContain(id);
      const def = getEventDef(id);
      expect(def).toBeTruthy();
    }
    setLocale('en');
    expect(eventTitle('AROMA_OF_CHAOS')).toBe('Aroma of Chaos');
    setLocale('zh-CN');
    expect(eventTitle('AROMA_OF_CHAOS')).toBe('混沌芳香');
    expect(eventPageText('WELLSPRING', 'INITIAL', {})).toContain('泉');
    setLocale('en');
  });

  it('registers event cards, relics and the Toric Toughness power with official texts', () => {
    const cardIds = ['spore_mind', 'poor_sleep', 'guilty', 'peck', 'toric_toughness', 'byrdonis_egg', 'byrd_swoop'];
    for (const id of cardIds) expect(allCards().some((c) => c.id === id)).toBe(true);
    for (const id of ['sword_of_stone', 'sword_of_jade', 'byrdpip']) expect(allRelics().some((r) => r.id === id)).toBe(true);
    expect(allPowers().some((p) => p.id === 'toric_toughness')).toBe(true);

    setLocale('en');
    expect(cardName(makeCard('peck'))).toBe('Peck');
    expect(cardText(makeCard('peck'))).toBe('Deal 2 damage 3 times.');
    expect(cardText(makeCard('peck', true))).toBe('Deal 2 damage 4 times.');
    expect(cardText(makeCard('toric_toughness'))).toContain('5');
    expect(cardText(makeCard('toric_toughness', true))).toContain('7');
    expect(cardText(makeCard('byrd_swoop'))).toBe('Deal 14 damage.');
    expect(cardText(makeCard('guilty'))).toContain('5');
    expect(relicDesc('sword_of_jade')).toContain('3');
    expect(relicDesc('sword_of_stone')).toContain('5');
    setLocale('zh-CN');
    expect(cardName(makeCard('peck'))).toBe('啄击');
    setLocale('en');
  });

  it('Aroma of Chaos: Let Go transforms a card, Maintain Control upgrades one', async () => {
    const run = freshRun('AROMA');
    const before = run.player.deck.map((c) => c.defId).join(',');
    openEvent(run, 'AROMA_OF_CHAOS');
    await choose(run, 'LET_GO');
    const scene = (run.room as any).event;
    expect(scene.finished).toBe(true);
    expect(run.player.deck.length).toBe(before.split(',').length);
    // The first transformable deck card (strike_ironclad) is replaced by another Ironclad card.
    expect(run.player.deck[0]!.defId).not.toBe('strike_ironclad');

    const run2 = freshRun('AROMA2');
    openEvent(run2, 'AROMA_OF_CHAOS');
    run2.ui = {
      chooseCard: async (_p: string, cards: any[]) => cards.find((c) => c.defId === 'bash') ?? null,
    };
    await choose(run2, 'MAINTAIN_CONTROL');
    expect(run2.player.deck.find((c) => c.defId === 'bash')!.upgraded).toBe(true);
  });

  it('Byrdonis Nest: Eat gains 7 Max HP; Take adds the egg and can hatch at a rest site', async () => {
    const run = freshRun('BYRD');
    run.player.hp = 40;
    openEvent(run, 'BYRDONIS_NEST');
    await choose(run, 'EAT');
    expect(run.player.maxHp).toBe(87);
    expect(run.player.hp).toBe(47);

    const run2 = freshRun('BYRD2');
    openEvent(run2, 'BYRDONIS_NEST');
    await choose(run2, 'TAKE');
    expect(run2.player.deck.some((c) => c.defId === 'byrdonis_egg')).toBe(true);
    expect(run2.canHatchEgg()).toBe(true);
    expect(await run2.restHatch()).toBe(true);
    expect(run2.canHatchEgg()).toBe(false);
    expect(run2.player.deck.some((c) => c.defId === 'byrd_swoop')).toBe(true);
    expect(run2.player.relics.some((r) => r.defId === 'byrdpip')).toBe(true);
  });

  it('Dense Vegetation: Trudge On trades 8 HP for gold, Rest heals then starts 4 Wrigglers', async () => {
    const run = freshRun('DENSE');
    const scene = openEvent(run, 'DENSE_VEGETATION');
    const gold = scene.data.gold as number;
    expect(gold).toBeGreaterThanOrEqual(61);
    expect(gold).toBeLessThan(100);
    expect(scene.vars.Heal).toBe(Math.floor((run.player.maxHp * 3) / 10));
    const hp0 = run.player.hp;
    await choose(run, 'TRUDGE_ON');
    expect(run.player.gold).toBe(99 + gold);
    expect(run.player.hp).toBe(hp0 - 8);
    expect(scene.finished).toBe(true);

    const run2 = freshRun('DENSE2');
    run2.player.hp = 30;
    openEvent(run2, 'DENSE_VEGETATION');
    await choose(run2, 'REST');
    expect(run2.player.hp).toBe(Math.min(run2.player.maxHp, 30 + Math.floor((run2.player.maxHp * 3) / 10)));
    expect((run2.room as any).event.page).toBe('REST');
    expect((run2.room as any).event.options.map((o: any) => o.key)).toEqual(['FIGHT']);
    await choose(run2, 'FIGHT');
    const room = run2.room as any;
    expect(room.type).toBe('combat');
    expect(room.combat.enemies.length).toBe(4);
    expect(room.combat.enemies.map((e: any) => e.slotName)).toEqual(['wriggler1', 'wriggler2', 'wriggler3', 'wriggler4']);
    await room.combat.start();
    expect(room.combat.isInProgress).toBe(true);
  });

  it('Jungle Maze Adventure: Solo Quest loses 18 HP for ~150 gold, Join Forces gives ~50', async () => {
    const run = freshRun('JUNGLE');
    const scene = openEvent(run, 'JUNGLE_MAZE_ADVENTURE');
    const solo = scene.data.soloGold as number;
    expect(solo).toBeGreaterThanOrEqual(135);
    expect(solo).toBeLessThanOrEqual(165);
    const hp0 = run.player.hp;
    await choose(run, 'SOLO_QUEST');
    expect(run.player.hp).toBe(hp0 - 18);
    expect(run.player.gold).toBe(99 + solo);

    const run2 = freshRun('JUNGLE2');
    const scene2 = openEvent(run2, 'JUNGLE_MAZE_ADVENTURE');
    const join = scene2.data.joinGold as number;
    expect(join).toBeGreaterThanOrEqual(35);
    expect(join).toBeLessThanOrEqual(65);
    await choose(run2, 'JOIN_FORCES');
    expect(run2.player.gold).toBe(99 + join);
  });

  it('Luminous Choir: tribute is gated on gold, Reach removes 2 cards and adds Spore Mind', async () => {
    const run = freshRun('CHOIR');
    run.player.gold = 200;
    const scene = openEvent(run, 'LUMINOUS_CHOIR');
    const cost = scene.data.cost as number;
    expect(cost).toBeGreaterThanOrEqual(100);
    expect(cost).toBeLessThanOrEqual(149);
    expect(scene.options.map((o: any) => o.key)).toEqual(['REACH_INTO_THE_FLESH', 'OFFER_TRIBUTE']);
    const deck0 = run.player.deck.length;
    await choose(run, 'REACH_INTO_THE_FLESH');
    expect(run.player.deck.length).toBe(deck0 - 2 + 1);
    expect(run.player.deck.some((c) => c.defId === 'spore_mind')).toBe(true);

    const run2 = freshRun('CHOIR2');
    run2.player.gold = 300;
    const scene2 = openEvent(run2, 'LUMINOUS_CHOIR');
    const cost2 = scene2.data.cost as number;
    await choose(run2, 'OFFER_TRIBUTE');
    expect(run2.player.gold).toBe(300 - cost2);
    expect(run2.player.relics.length).toBe(2);

    // Mid-event gold drop: the tribute row turns into the locked variant.
    const locked = freshRun('CHOIR4');
    const scene4 = openEvent(locked, 'LUMINOUS_CHOIR');
    locked.player.gold = 0;
    const ctxOpts = getEventDef('LUMINOUS_CHOIR').options({
      run: locked,
      scene: scene4,
      rng: scene4.rng,
      data: scene4.data,
      vars: scene4.vars,
      show() {},
      refresh() {},
      finish() {},
    } as any);
    expect(ctxOpts.map((o) => o.key)).toEqual(['REACH_INTO_THE_FLESH', 'OFFER_TRIBUTE_LOCKED']);
    expect(ctxOpts[1]!.locked).toBe(true);
  });

  it('Morphic Grove: Group loses all gold and transforms 2 cards; Loner gains 5 Max HP', async () => {
    const run = freshRun('GROVE');
    run.player.gold = 150;
    openEvent(run, 'MORPHIC_GROVE');
    await choose(run, 'GROUP');
    expect(run.player.gold).toBe(0);
    expect(run.player.deck[0]!.defId).not.toBe('strike_ironclad');
    expect(run.player.deck[1]!.defId).not.toBe('strike_ironclad');

    const run2 = freshRun('GROVE2');
    const hp = run2.player.maxHp;
    openEvent(run2, 'MORPHIC_GROVE');
    await choose(run2, 'LONER');
    expect(run2.player.maxHp).toBe(hp + 5);
  });

  it('Sapphire Seed: Consume heals 9 and upgrades; Plant enchants with Sown (first play +1 energy)', async () => {
    const run = freshRun('SAPPHIRE');
    run.player.hp = 40;
    openEvent(run, 'SAPPHIRE_SEED');
    run.ui = { chooseCard: async (_p: string, cards: any[]) => cards.find((c) => c.defId === 'bash') ?? null };
    await choose(run, 'EAT');
    expect(run.player.hp).toBe(49);
    expect(run.player.deck.find((c) => c.defId === 'bash')!.upgraded).toBe(true);

    const run2 = freshRun('SAPPHIRE2');
    openEvent(run2, 'SAPPHIRE_SEED');
    run2.ui = { chooseCard: async (_p: string, cards: any[]) => cards.find((c) => c.defId === 'defend_ironclad') ?? null };
    await choose(run2, 'PLANT');
    const enchanted = run2.player.deck.find((c) => c.defId === 'defend_ironclad')!;
    expect(enchanted.enchant).toBe('sown');

    // Play the Sown card in combat: the first play gains 1 energy, the second does not.
    run2.leaveRoom();
    const room = run2.enter(run2.selectable()[0]!.id) as any;
    expect(room.type).toBe('combat');
    await room.combat.start();
    const c = room.combat as any;
    c.energy = 3;
    const card = c.hand.find((x: any) => x.enchant === 'sown');
    if (card) {
      const before = c.energy;
      await c.playCard(card, null);
      // cost 1 paid, +1 from Sown
      expect(c.energy).toBe(before - card.cost + 1);
    }
  });

  it('Sunken Statue: Grab Sword obtains Sword of Stone; Dive gains ~111 gold and loses 7 HP', async () => {
    const run = freshRun('STATUE');
    const scene = openEvent(run, 'SUNKEN_STATUE');
    const gold = scene.data.gold as number;
    expect(gold).toBeGreaterThanOrEqual(101);
    expect(gold).toBeLessThanOrEqual(121);
    const hp0 = run.player.hp;
    await choose(run, 'DIVE_INTO_WATER');
    expect(run.player.gold).toBe(99 + gold);
    expect(run.player.hp).toBe(hp0 - 7);

    const run2 = freshRun('STATUE2');
    openEvent(run2, 'SUNKEN_STATUE');
    await choose(run2, 'GRAB_SWORD');
    expect(run2.player.relics.some((r) => r.defId === 'sword_of_stone')).toBe(true);
  });

  it('Tablet of Truth: five deciphers cost 3/6/12/24/(MaxHP-1) and the last upgrades every card', async () => {
    const run = freshRun('TABLET');
    const scene = openEvent(run, 'TABLET_OF_TRUTH');
    expect(scene.vars.DecipherMaxHpLoss).toBe(3);
    const costs: number[] = [];
    const maxHp0 = run.player.maxHp;
    for (let step = 0; step < 5; step++) {
      costs.push((run.room as any).event.data.cost as number);
      await choose(run, 'DECIPHER');
    }
    expect(costs).toEqual([3, 6, 12, 24, maxHp0 - 3 - 6 - 12 - 24 - 1]);
    expect(run.player.maxHp).toBe(1);
    expect(run.player.deck.every((c) => !getCardDef(c.defId).upgrade || c.upgraded)).toBe(true);
    expect((run.room as any).event.page).toBe('DECIPHER_5');
    expect((run.room as any).event.finished).toBe(true);

    // Smash heals 20 and ends the event.
    const run2 = freshRun('TABLET2');
    run2.player.hp = 30;
    openEvent(run2, 'TABLET_OF_TRUTH');
    await choose(run2, 'SMASH');
    expect(run2.player.hp).toBe(50);
  });

  it('Unrest Site: Rest heals to full and adds Poor Sleep; Kill loses 8 Max HP for a relic', async () => {
    const run = freshRun('UNREST');
    run.player.hp = 20;
    openEvent(run, 'UNREST_SITE');
    await choose(run, 'REST');
    expect(run.player.hp).toBe(run.player.maxHp);
    expect(run.player.deck.some((c) => c.defId === 'poor_sleep')).toBe(true);

    const run2 = freshRun('UNREST2');
    openEvent(run2, 'UNREST_SITE');
    const maxHp = run2.player.maxHp;
    await choose(run2, 'KILL');
    expect(run2.player.maxHp).toBe(maxHp - 8);
    expect(run2.player.relics.length).toBe(2);
    // IsAllowed gate: only offered while HP <= 70% of Max HP.
    expect(getEventDef('UNREST_SITE').isAllowed!(run2)).toBe(false);
    run2.player.hp = Math.floor(run2.player.maxHp * 0.7);
    expect(getEventDef('UNREST_SITE').isAllowed!(run2)).toBe(true);
  });

  it('Wellspring: Bottle grants a potion reward on leaving; Bathe removes a card and adds Guilty', async () => {
    const run = freshRun('WELL');
    openEvent(run, 'WELLSPRING');
    await choose(run, 'BOTTLE');
    expect((run.room as any).event.data.rewardPotion).toBeTruthy();
    run.leaveRoom();
    const room = run.room as any;
    expect(room.type).toBe('reward');
    expect(room.reward.potionId).toBeTruthy();

    const run2 = freshRun('WELL2');
    const deck0 = run2.player.deck.length;
    openEvent(run2, 'WELLSPRING');
    await choose(run2, 'BATHE');
    expect(run2.player.deck.length).toBe(deck0);
    const guilty = run2.player.deck.find((c) => c.defId === 'guilty')!;
    expect(guilty).toBeTruthy();
    // Guilty is removed from the deck after 5 combats.
    for (let i = 0; i < 4; i++) getCardDef('guilty').afterCombatEndInDeck!(run2, guilty);
    expect(run2.player.deck.some((c) => c.defId === 'guilty')).toBe(true);
    getCardDef('guilty').afterCombatEndInDeck!(run2, guilty);
    expect(run2.player.deck.some((c) => c.defId === 'guilty')).toBe(false);
  });

  it('Whispering Hollow: Gold buys two potions; Hug transforms and costs 9 HP', async () => {
    const run = freshRun('HOLLOW');
    run.player.gold = 100;
    const scene = openEvent(run, 'WHISPERING_HOLLOW');
    const cost = scene.data.cost as number;
    expect(cost).toBeGreaterThanOrEqual(26);
    expect(cost).toBeLessThanOrEqual(44);
    await choose(run, 'GOLD');
    expect(run.player.gold).toBe(100 - cost);
    expect((run.room as any).event.data.rewardPotion).toBeTruthy();
    expect(run.player.potions.filter(Boolean).length).toBe(1);

    const run2 = freshRun('HOLLOW2');
    const hp0 = run2.player.hp;
    openEvent(run2, 'WHISPERING_HOLLOW');
    await choose(run2, 'HUG');
    expect(run2.player.hp).toBe(hp0 - 9);
    expect(run2.player.deck[0]!.defId).not.toBe('strike_ironclad');
  });

  it('Wood Carvings: transforms a Basic card into Peck or Toric Toughness, or enchants with Slither', async () => {
    const run = freshRun('WOOD');
    openEvent(run, 'WOOD_CARVINGS');
    run.ui = { chooseCard: async (_p: string, cards: any[]) => cards.find((c) => c.defId === 'strike_ironclad') ?? null };
    const strikes0 = run.player.deck.filter((c) => c.defId === 'strike_ironclad').length;
    await choose(run, 'BIRD');
    expect(run.player.deck.find((c) => c.defId === 'peck')).toBeTruthy();
    expect(run.player.deck.filter((c) => c.defId === 'strike_ironclad').length).toBe(strikes0 - 1);

    const run2 = freshRun('WOOD2');
    openEvent(run2, 'WOOD_CARVINGS');
    run2.ui = { chooseCard: async (_p: string, cards: any[]) => cards.find((c) => c.defId === 'defend_ironclad') ?? null };
    await choose(run2, 'TORUS');
    expect(run2.player.deck.find((c) => c.defId === 'toric_toughness')).toBeTruthy();

    const run3 = freshRun('WOOD3');
    openEvent(run3, 'WOOD_CARVINGS');
    run3.ui = { chooseCard: async (_p: string, cards: any[]) => cards.find((c) => c.defId === 'bash') ?? null };
    await choose(run3, 'SNAKE');
    expect(run3.player.deck.find((c) => c.defId === 'bash')!.enchant).toBe('slither');

    // Slither: on draw the card gets a temporary 0..3 cost override for the combat.
    run3.leaveRoom();
    const room = run3.enter(run3.selectable()[0]!.id) as any;
    await room.combat.start();
    const c = room.combat as any;
    const bash = [...c.hand, ...c.drawPile, ...c.discardPile].find((x: any) => x.defId === 'bash');
    expect(bash.enchant).toBe('slither');
    c.drawPile = [bash];
    c.hand = [];
    await c.drawCards(1, false);
    expect(bash.costOverrideCombat).toBeGreaterThanOrEqual(0);
    expect(bash.costOverrideCombat).toBeLessThanOrEqual(3);
  });

  it('Toric Toughness: regains the stored Block when block is cleared, for 2 turns', async () => {
    const run = freshRun('TORIC');
    run.player.deck = [makeCard('toric_toughness'), makeCard('toric_toughness'), makeCard('strike_ironclad')];
    const room = run.enter(run.selectable()[0]!.id) as any;
    await room.combat.start();
    const c = room.combat as any;
    // Put Toric Toughness into hand and play it with 3 energy.
    const tt = c.hand.find((x: any) => x.defId === 'toric_toughness') ?? c.drawPile.find((x: any) => x.defId === 'toric_toughness');
    if (!c.hand.includes(tt)) {
      c.drawPile = c.drawPile.filter((x: any) => x !== tt);
      c.hand.push(tt);
      tt.pile = 'hand';
    }
    c.energy = 3;
    await c.playCard(tt, null);
    expect(c.playerCreature.block).toBe(5);
    const pw = c.playerCreature.powers.find((p: any) => p.defId === 'toric_toughness');
    expect(pw.amount).toBe(2);
    expect(pw.data.stored).toBe(5);
    // Clear the player's block through the next turn start (block was 5).
    c.hand = [];
    c.playerTurnNumber = 2;
    await (c as any).startPlayerTurn();
    // The power re-granted the stored block when the old block was cleared.
    expect(c.playerCreature.block).toBe(5);
    expect(pw.amount).toBe(1);
  });
});

describe('Unknown rooms (? nodes)', () => {
  it('rolls with UnknownMapPointOdds and consumes one UnknownMapPoint draw per room', () => {
    const counts: Record<string, number> = { event: 0, monster: 0, treasure: 0, shop: 0 };
    const run = freshRun('UNKNOWN');
    const rng = run.rngSet.unknownMapPoint;
    const before = rng.counter;
    let n = 0;
    for (let i = 0; i < 500; i++) {
      const node = run.map.nodes[i % run.map.nodes.length]!;
      if (node.type !== 'unknown') continue;
      const t0 = (run as any).rollUnknownRoom(node) as string;
      counts[t0] = (counts[t0] ?? 0) + 1;
      n++;
    }
    expect(rng.counter - before).toBe(n);
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    expect(total).toBe(n);
    // Events dominate; monsters/treasure/shops all appear thanks to the pity increases.
    expect(counts.event!).toBeGreaterThan(n * 0.3);
    expect(counts.monster!).toBeGreaterThan(0);
    expect(counts.treasure!).toBeGreaterThan(0);
    expect(counts.shop!).toBeGreaterThan(0);
  });

  it('entering a ? node opens an event, fight, treasure or shop (never a raw gold room)', () => {
    const kinds = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const run = freshRun('UNK' + i);
      const node = findUnknown(run);
      if (!node) continue;
      // Stand on a parent row so entering the node is legal even with Winged Boots rules.
      run.current = node.parents.length ? run.node(node.parents[0]!) : null;
      const room = run.enter(node.id);
      kinds.add(room.type);
      if (room.type === 'event') {
        const scene = (room as any).event;
        expect(scene.options.length).toBeGreaterThan(0);
        expect(eventPageText(scene.id, scene.page, scene.vars)).not.toBe('');
        // The act's event pool (act + shared) is used.
        expect(eventPoolFor(run.actId)).toContain(scene.id);
      }
    }
    for (const k of kinds) expect(['event', 'combat', 'treasure', 'shop']).toContain(k);
    expect(kinds.has('event')).toBe(true);
  });

  it('event pool pulls never repeat an event id within the act', () => {
    const run = freshRun('PULLS');
    // Meet every event's IsAllowed gate (gold >= 149, HP <= 70%, act 2+ for the act-gated ones).
    run.actIndex = 1;
    run.floor = 7;
    run.player.gold = 300;
    run.player.hp = 40;
    run.player.potions = [{ defId: 'fire_potion' }, { defId: 'block_potion' }, null];
    run.player.relics.push(
      { defId: 'vajra', counter: 0 },
      { defId: 'anchor', counter: 0 },
      { defId: 'oddly_smooth_stone', counter: 0 },
      { defId: 'blood_vial', counter: 0 },
    );
    // Pulls within one act never repeat an event id; across acts every event is reachable.
    for (const [actIdx, act] of (['underdocks', 'hive', 'glory'] as const).entries()) {
      run.actIndex = actIdx;
      (run as any).eventSequence = [...eventPoolFor(act)];
      (run as any).eventsVisited = 0;
      (run as any).visitedEventIds.clear();
      // Union: all allowed ids are pulled before the fallback repeats one.
      const seq = (run as any).eventSequence as string[];
      expect(new Set(seq).size).toBe(seq.length);
      const seen = new Set<string>();
      for (let i = 0; i < seq.length; i++) {
        if (run.room?.type === 'over') break;
        const room = (run as any).createEventRoom();
        if (seen.has(room.event.id)) break;
        seen.add(room.event.id);
        run.room = null;
      }
      const allowed = seq.filter((id) => {
        const def = getEventDef(id);
        return !def.isAllowed || def.isAllowed(run);
      });
      expect(seen.size).toBe(allowed.length);
    }
  });

  it('TUI renders the event page and lets the player choose an option', async () => {
    setLocale('en');
    const app = new GameApp(() => {});
    const run = freshRun('TUI-EVENT');
    app.state.phase = 'run';
    app.state.run = run;
    openEvent(run, 'AROMA_OF_CHAOS');
    // Option text renders from the official tables.
    const frame = renderFrame(app.state, 120, 40);
    const text = frame.toAnsi('#000000');
    expect(text).toContain('Aroma of Chaos');
    expect(text).toContain('Let Go');
    expect(text).toContain('Maintain Control');

    app.state.input = '1';
    void app.submit();
    await wait();
    expect((run.room as any).event.finished).toBe(true);
    expect(app.state.message).toBeDefined();
    void t;
  });
});
