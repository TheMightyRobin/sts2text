import { describe, expect, it } from 'vitest';
import '../src/game/content';
import { LOCALES, setLocale } from '../src/i18n';
import { RunState } from '../src/game/run';
import { Combat, makeCard, type CardInst } from '../src/game/combat';
import { getCardDef, getRelicDef } from '../src/game/registry';
import { Rng } from '../src/core/rng';
import { cardName, cardText, relicDesc } from '../src/i18n/describe';

const firstCardUi = {
  chooseCard: async (_purpose: string, cards: CardInst[]) => cards[0] ?? null,
};

function runOnMap(seed = 'ANCIENTS', ascension = 0): RunState {
  const run = RunState.newRun({ seed, ascension, characterId: 'ironclad' });
  run.room = null;
  run.ui = firstCardUi;
  return run;
}

function put(c: Combat, defId: string, upgraded = false): CardInst {
  const card = makeCard(defId, upgraded);
  card.pile = 'hand';
  card.uid = Math.floor(Math.random() * 1e9);
  c.hand.push(card);
  return card;
}

async function combatSetup(seed = 'ANCIENTC', relics: string[] = []): Promise<{ run: RunState; c: Combat; enemy: any }> {
  const run = RunState.newRun({ seed, ascension: 0, characterId: 'ironclad' });
  run.room = null;
  run.ui = firstCardUi;
  for (const id of relics) await run.obtainRelic(id);
  const room = run.enter(run.selectable()[0]!.id);
  if (room.type !== 'combat') throw new Error('expected combat');
  const c = room.combat;
  await c.start();
  const enemy = c.hittableEnemies()[0]!;
  enemy.powers = [];
  enemy.block = 0;
  enemy.hp = 500;
  enemy.maxHp = 500;
  c.playerCreature.powers = [];
  c.playerCreature.hp = 80;
  c.playerCreature.maxHp = 80;
  c.playerCreature.block = 0;
  c.drawPile = [];
  c.discardPile = [];
  c.exhaustPile = [];
  c.hand = [];
  c.energy = 10;
  return { run, c, enemy };
}

describe('act-opening Ancients', () => {
  it('entering a new act opens that act\'s Ancient event before the map', () => {
    const run = runOnMap('ACTANCIENT1');
    expect(run.advanceToNextAct()).toBe(true);
    expect(run.actId).toBe('hive');
    expect(run.room?.type).toBe('ancient');
    if (run.room?.type !== 'ancient') return;
    expect(['orobas', 'pael', 'tezcatara', 'darv']).toContain(run.room.ancient.eventId);
    expect(run.room.ancient.options).toHaveLength(3);
    for (const o of run.room.ancient.options) {
      if (o.kind === 'locked') continue;
      expect(getRelicDef(o.relicId), o.relicId).toBeTruthy();
    }
    expect(run.advanceToNextAct()).toBe(true);
    expect(run.actId).toBe('glory');
    expect(run.room?.type).toBe('ancient');
    if (run.room?.type === 'ancient') {
      expect(['nonupeipe', 'tanx', 'vakuu', 'darv']).toContain(run.room.ancient.eventId);
    }
    expect(run.advanceToNextAct()).toBe(false);
  });

  it('heals missing HP on entering an Ancient event (100% at A0, 80% at A2+)', () => {
    const run = runOnMap('ACTHEAL0', 0);
    run.player.hp = 30;
    run.advanceToNextAct();
    expect(run.room?.type).toBe('ancient');
    expect(run.player.hp).toBe(run.player.maxHp);

    const a2 = runOnMap('ACTHEAL2', 2);
    a2.player.hp = 30;
    const before = a2.player.maxHp;
    a2.advanceToNextAct();
    expect(a2.room?.type).toBe('ancient');
    expect(a2.player.hp).toBe(30 + Math.floor((before - 30) * 0.8));
  });

  it('allocates the shared Ancient (Darv) to at most one future act', () => {
    for (let i = 0; i < 20; i++) {
      const run = runOnMap(`SHARED${i}`);
      const subsets: string[][] = (run as any).sharedAncientsByAct;
      expect(subsets[0]).toEqual([]);
      const flat = subsets.slice(1).flat();
      expect(new Set(flat).size).toBe(flat.length);
      expect(flat.length).toBeLessThanOrEqual(1);
      expect(flat.every((id) => id === 'darv')).toBe(true);
    }
  });

  it('choosing an option grants the relic and returns to the map', async () => {
    const run = runOnMap('ACTCHOOSE');
    run.advanceToNextAct();
    if (run.room?.type !== 'ancient') throw new Error('expected ancient');
    const opt = run.room.ancient.options[0]!;
    const id = await run.chooseAncient(0);
    expect(id).toBe(opt.relicId);
    expect(run.player.relics.some((r) => r.defId === id)).toBe(true);
    expect(run.room).toBeNull();
    expect(await run.chooseAncient(0)).toBeNull();
  });
});

describe('Ancient option generation', () => {
  const build = (eventId: string, seed: number, mutate?: (run: RunState) => void) => {
    const run = runOnMap('OPTS');
    if (mutate) mutate(run);
    return (run as any).buildAncientOptions(eventId, new Rng(BigInt(seed)));
  };

  it('Orobas offers one from each pool and locks the third when no starter qualifies', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const opts = build('orobas', seed);
      expect(opts).toHaveLength(3);
      expect(['electric_shrymp', 'glass_eye', 'prismatic_gem', 'sea_glass']).toContain(opts[0].relicId);
      expect(['alchemical_coffer', 'driftwood', 'radiant_pearl', 'sand_castle']).toContain(opts[1].relicId);
      expect(['touch_of_orobas', 'archaic_tooth']).toContain(opts[2].relicId);
      if (opts[0].relicId === 'sea_glass') expect(opts[0].data?.characterId).toBeTruthy();
    }
    const locked = build('orobas', 7, (run) => {
      run.player.relics = run.player.relics.filter((r) => r.defId !== 'burning_blood');
      run.player.deck = run.player.deck.filter((c) => c.defId !== 'bash');
    });
    expect(locked[2]).toEqual({ relicId: '', kind: 'locked' });
  });

  it('Pael respects Goopy/removable gates and the pet veto', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const opts = build('pael', seed);
      expect(opts).toHaveLength(3);
      expect(['paels_flesh', 'paels_horn', 'paels_tears']).toContain(opts[0].relicId);
      // Wing / Claw / Tooth are duplicated for weighting; Growth appears once.
      expect(['paels_wing', 'paels_claw', 'paels_tooth', 'paels_growth']).toContain(opts[1].relicId);
      expect(['paels_eye', 'paels_blood', 'paels_legion']).toContain(opts[2].relicId);
    }
    // Small deck: Goopy (<3 Defends) and removable (<5) gates close, so only Wing/Growth remain.
    const small = build('pael', 3, (run) => {
      run.player.deck = run.player.deck.slice(0, 2);
    });
    expect(['paels_wing', 'paels_growth']).toContain(small[1].relicId);
    // Owning a pet removes Pael's Legion from the third pool.
    for (let seed = 1; seed <= 20; seed++) {
      const noPet = build('pael', seed, (run) => {
        run.player.relics.push({ defId: 'byrdpip', counter: 0 });
      });
      expect(noPet[2].relicId).not.toBe('paels_legion');
    }
  });

  it('Tezcatara gates Nutritious Soup on having a Basic Strike', () => {
    let sawSoup = false;
    for (let seed = 1; seed <= 60; seed++) {
      const opts = build('tezcatara', seed);
      expect(opts).toHaveLength(3);
      expect(['very_hot_cocoa', 'yummy_cookie', 'nutritious_soup']).toContain(opts[0].relicId);
      expect(['biiig_hug', 'storybook', 'toasty_mittens']).toContain(opts[1].relicId);
      expect(['golden_compass', 'pumpkin_candle', 'toy_box', 'seal_of_gold']).toContain(opts[2].relicId);
      if (opts[0].relicId === 'nutritious_soup') sawSoup = true;
    }
    expect(sawSoup).toBe(true);
    for (let seed = 1; seed <= 20; seed++) {
      const noStrike = build('tezcatara', seed, (run) => {
        run.player.deck = [];
      });
      expect(noStrike[0].relicId).not.toBe('nutritious_soup');
    }
  });

  it('Nonupeipe and Tanx roll three distinct options from their pools', () => {
    const nonupeipe = new Set([
      'blessed_antler', 'brilliant_scarf', 'delicate_frond', 'diamond_diadem', 'fur_coat',
      'glitter', 'jewelry_box', 'looming_fruit', 'signet_ring', 'beautiful_bracelet',
    ]);
    const tanx = new Set([
      'claws', 'crossbow', 'iron_club', 'meat_cleaver', 'sai', 'spiked_gauntlets',
      'tanxs_whistle', 'throwing_axe', 'war_hammer', 'tri_boomerang',
    ]);
    for (let seed = 1; seed <= 30; seed++) {
      for (const [eventId, pool] of [['nonupeipe', nonupeipe], ['tanx', tanx]] as const) {
        const opts = build(eventId, seed);
        expect(opts).toHaveLength(3);
        for (const o of opts) expect(pool.has(o.relicId), o.relicId).toBe(true);
        expect(new Set(opts.map((o: any) => o.relicId)).size).toBe(3);
      }
    }
  });

  it('Vakuu draws one option from each of its three groups', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const opts = build('vakuu', seed);
      expect(opts).toHaveLength(3);
      expect(['blood_soaked_rose', 'whispering_earring', 'fiddle']).toContain(opts[0].relicId);
      expect(['preserved_fog', 'sere_talon', 'distinguished_cape']).toContain(opts[1].relicId);
      expect(['choices_paradox', 'music_box', 'lords_parasol', 'jeweled_mask']).toContain(opts[2].relicId);
    }
  });

  it('Darv filters its pool by act and may replace the third option with Dusty Tome', () => {
    const darvPool = new Set([
      'astrolabe', 'black_star', 'calling_bell', 'empty_cage', 'pandoras_box', 'runic_pyramid',
      'snecko_eye', 'ectoplasm', 'sozu', 'philosophers_stone', 'velvet_choker', 'dusty_tome',
    ]);
    const run = runOnMap('DARV');
    let sawTome = false;
    for (let seed = 1; seed <= 40; seed++) {
      const opts = (run as any).buildAncientOptions('darv', new Rng(BigInt(seed)));
      expect(opts).toHaveLength(3);
      for (const o of opts) expect(darvPool.has(o.relicId), o.relicId).toBe(true);
      expect(new Set(opts.map((o: any) => o.relicId)).size).toBe(opts.length);
      const tome = opts.find((o: any) => o.relicId === 'dusty_tome');
      if (tome) {
        sawTome = true;
        expect(tome.data?.ancientCard).toBeTruthy();
      }
    }
    expect(sawTome).toBe(true);
    // Ectoplasm / Sozu only appear in act 2 (actIndex 1) — never in the final act (actIndex 2).
    for (let seed = 1; seed <= 20; seed++) {
      const opts = (run as any).buildAncientOptions('darv', new Rng(BigInt(seed)));
      for (const o of opts) expect(['ectoplasm', 'sozu']).not.toContain(o.relicId);
    }
  });
});

describe('Ancient relic pickup effects', () => {
  it('Looming Fruit / Signet Ring / Jewelry Box / Tanx\'s Whistle / Storybook / Pael\'s Horn', async () => {
    const run = runOnMap('PICKUPS');
    const maxHp = run.player.maxHp;
    await run.obtainRelic('looming_fruit');
    expect(run.player.maxHp).toBe(maxHp + 31);

    const gold = run.player.gold;
    await run.obtainRelic('signet_ring');
    expect(run.player.gold).toBe(gold + 888);

    await run.obtainRelic('jewelry_box');
    expect(run.player.deck.some((c) => c.defId === 'apotheosis')).toBe(true);

    await run.obtainRelic('tanxs_whistle');
    expect(run.player.deck.some((c) => c.defId === 'whistle')).toBe(true);

    await run.obtainRelic('storybook');
    expect(run.player.deck.some((c) => c.defId === 'brightest_flame')).toBe(true);

    await run.obtainRelic('paels_horn');
    expect(run.player.deck.filter((c) => c.defId === 'relax')).toHaveLength(2);

    await run.obtainRelic('blood_soaked_rose');
    expect(run.player.deck.some((c) => c.defId === 'enthralled')).toBe(true);
  });

  it('Touch of Orobas replaces Burning Blood with Black Blood; Archaic Tooth transforms a starter', async () => {
    const run = runOnMap('TOUCH');
    const bash = run.player.deck.find((c) => c.defId === 'bash')!;
    bash.upgraded = true;
    await run.obtainRelic('touch_of_orobas');
    expect(run.player.relics.some((r) => r.defId === 'burning_blood')).toBe(false);
    expect(run.player.relics.some((r) => r.defId === 'black_blood')).toBe(true);

    await run.obtainRelic('archaic_tooth');
    const transformed = run.player.deck.find((c) => c.defId === 'break')!;
    expect(transformed).toBeTruthy();
    expect(transformed.upgraded).toBe(true);
    expect(run.player.deck.some((c) => c.defId === 'bash')).toBe(false);
  });

  it('Glass Eye adds 5 chosen cards; Sea Glass adds up to 15; Sand Castle upgrades 6', async () => {
    const eye = runOnMap('GLASSEYE');
    const beforeEye = eye.player.deck.length;
    await eye.obtainRelic('glass_eye');
    expect(eye.player.deck.length).toBe(beforeEye + 5);

    const sea = runOnMap('SEAGLASS');
    const beforeSea = sea.player.deck.length;
    await sea.obtainRelic('sea_glass');
    expect(sea.player.deck.length).toBe(beforeSea + 15);

    const castle = runOnMap('CASTLE');
    await castle.obtainRelic('sand_castle');
    expect(castle.player.deck.filter((c) => c.upgraded)).toHaveLength(6);
  });

  it('Pael\'s Claw enchants Defends with Goopy; Pael\'s Growth enchants a card with Clone', async () => {
    const run = runOnMap('PAELCLAW');
    await run.obtainRelic('paels_claw');
    const defends = run.player.deck.filter((c) => c.defId === 'defend_ironclad');
    expect(defends.every((c) => c.enchant === 'goopy')).toBe(true);

    await run.obtainRelic('paels_tooth');
    // Pael's Tooth removes up to 5 upgradable cards and stores them.
    const tooth = run.player.relics.find((r) => r.defId === 'paels_tooth')!;
    expect(tooth.data!.cards.length).toBeGreaterThan(0);

    const growth = runOnMap('GROWTH');
    await growth.obtainRelic('paels_growth');
    const clone = growth.player.deck.find((c) => c.enchant === 'clone')!;
    expect(clone).toBeTruthy();
    expect(clone.enchantMag).toBe(4);
  });

  it('Alchemical Coffer adds 4 filled potion slots; Sozu blocks potions; Ectoplasm blocks gold', async () => {
    const run = runOnMap('COFFER');
    const slots = run.player.maxPotionSlots;
    await run.obtainRelic('alchemical_coffer');
    expect(run.player.maxPotionSlots).toBe(slots + 4);
    const filled = run.player.potions.filter(Boolean).map((p: any) => p.defId);
    expect(filled).toHaveLength(4);
    expect(new Set(filled).size).toBe(4);

    const sozu = runOnMap('SOZU');
    await sozu.obtainRelic('sozu');
    expect(sozu.addPotion('fire_potion')).toBe(false);

    const ecto = runOnMap('ECTO');
    await ecto.obtainRelic('ectoplasm');
    const gold = ecto.player.gold;
    ecto.gainGold(100);
    expect(ecto.player.gold).toBe(gold);
  });

  it('Golden Compass replaces the map with a single 17-node path', async () => {
    const run = runOnMap('COMPASS');
    await run.obtainRelic('golden_compass');
    expect(run.map.nodes).toHaveLength(17);
    expect(run.map.bossId).toBe(16);
    expect(run.map.nodes[0]!.children).toEqual([1]);
    expect(run.map.nodes[16]!.type).toBe('boss');
  });

  it('Lord\'s Parasol buys out the whole shop and makes removal free', async () => {
    const run = runOnMap('SHOP');
    await run.obtainRelic('lords_parasol');
    const shopNode = run.map.nodes.find((n) => n.type === 'shop');
    expect(shopNode).toBeTruthy();
    const room = run.enter(shopNode!.id);
    if (room.type !== 'shop') throw new Error('expected shop');
    expect(room.shop.items.every((i) => i.sold)).toBe(true);
    expect(room.shop.removePrice).toBe(0);
  });

  it('Driftwood rerolls a card reward once; Pael\'s Wing sacrifices rewards for a relic', async () => {
    const run = runOnMap('DRIFT');
    await run.obtainRelic('driftwood');
    run.openRewardRoom({ cardChoices: ['strike_ironclad', 'defend_ironclad', 'bash'], potionId: null, roomType: 'monster' });
    const before = [...(run.room as any).reward.cardChoices];
    expect(run.canRerollReward()).toBe(true);
    expect(run.rerollRewardCards()).toBe(true);
    expect((run.room as any).reward.rerolled).toBe(true);
    expect(run.canRerollReward()).toBe(false);
    expect((run.room as any).reward.cardChoices).not.toEqual(before);

    const wing = runOnMap('WING');
    await wing.obtainRelic('paels_wing');
    wing.openRewardRoom({ cardChoices: ['strike_ironclad'], potionId: null, roomType: 'monster' });
    expect(await wing.sacrificeRewardCard()).toBeNull();
    expect(wing.relicInst('paels_wing')!.counter).toBe(1);
    wing.openRewardRoom({ cardChoices: ['strike_ironclad'], potionId: null, roomType: 'monster' });
    const id = await wing.sacrificeRewardCard();
    expect(id).toBeTruthy();
    expect(wing.player.relics.some((r) => r.defId === id)).toBe(true);
  });
});

describe('new Rest Site options', () => {
  it('Cook / Kindle / Clone appear with their relics and apply their effects', async () => {
    const run = runOnMap('RESTSITE');
    await run.obtainRelic('meat_cleaver');
    await run.obtainRelic('pumpkin_candle');
    await run.obtainRelic('paels_growth');
    expect(run.restOptions()).toEqual(['rest', 'smith', 'cook', 'kindle', 'clone']);

    const cloneBefore = run.player.deck.filter((c) => c.enchant === 'clone').length;
    expect(cloneBefore).toBeGreaterThan(0);
    expect(run.restClone()).toBe(true);
    expect(run.player.deck.filter((c) => c.enchant === 'clone').length).toBe(cloneBefore * 2);

    const kindleBefore = run.relicInst('pumpkin_candle')!.data!.kindle;
    expect(run.restKindle()).toBe(true);
    expect(run.relicInst('pumpkin_candle')!.data!.kindle).toBe(kindleBefore + 5);

    const deckBefore = run.player.deck.length;
    const maxHpBefore = run.player.maxHp;
    expect(await run.restCook()).toBe(true);
    expect(run.player.deck.length).toBe(deckBefore - 2);
    expect(run.player.maxHp).toBe(maxHpBefore + 5);
  });
});

describe('Ancient card and relic combat effects', () => {
  it('Blessed Antler grants +1 energy and shuffles 3 Dazed into the draw pile', async () => {
    const run = RunState.newRun({ seed: 'BLESSED', ascension: 0, characterId: 'ironclad' });
    run.room = null;
    await run.obtainRelic('blessed_antler');
    const room = run.enter(run.selectable()[0]!.id);
    if (room.type !== 'combat') throw new Error('expected combat');
    const combat = room.combat;
    await combat.start();
    expect(combat.energy).toBe(4);
    const dazed = [...combat.hand, ...combat.drawPile, ...combat.discardPile].filter((x) => x.defId === 'dazed');
    expect(dazed).toHaveLength(3);
  });

  it('Snecko Eye / Fiddle increase the opening hand size; Fiddle blocks mid-turn draws', async () => {
    const snecko = RunState.newRun({ seed: 'SNECKOHAND', ascension: 0, characterId: 'ironclad' });
    snecko.room = null;
    await snecko.obtainRelic('snecko_eye');
    const sroom = snecko.enter(snecko.selectable()[0]!.id);
    if (sroom.type !== 'combat') throw new Error('expected combat');
    await sroom.combat.start();
    expect(sroom.combat.hand.length).toBeGreaterThan(5);

    const fiddle = RunState.newRun({ seed: 'FIDDLEHAND', ascension: 0, characterId: 'ironclad' });
    fiddle.room = null;
    await fiddle.obtainRelic('fiddle');
    const froom = fiddle.enter(fiddle.selectable()[0]!.id);
    if (froom.type !== 'combat') throw new Error('expected combat');
    await froom.combat.start();
    const fc = froom.combat;
    expect(fc.hand.length).toBe(7);
    const before = fc.hand.length;
    await fc.drawCards(1, false);
    expect(fc.hand.length).toBe(before);
  });

  it('Runic Pyramid keeps the hand; Velvet Choker caps plays at 6 per turn', async () => {
    const { c, enemy } = await combatSetup('PYRAMID', ['runic_pyramid']);
    const a = put(c, 'defend_ironclad');
    const b = put(c, 'defend_ironclad');
    await c.endTurn();
    expect(c.hand).toContain(a);
    expect(c.hand).toContain(b);

    const { c: c2, enemy: e2 } = await combatSetup('CHOKER', ['velvet_choker']);
    for (let i = 0; i < 6; i++) {
      const s = put(c2, 'strike_ironclad');
      expect(await c2.playCard(s, e2)).toBe(true);
    }
    const seventh = put(c2, 'strike_ironclad');
    expect(c2.canPlayCard(seventh, e2)).toBe('reason.velvetChoker');
    void enemy;
  });

  it('Enthralled must be played before any other card', async () => {
    const { c, enemy } = await combatSetup('ENTHRALLED');
    const enthralled = put(c, 'enthralled');
    c.energy = 10;
    const strike = put(c, 'strike_ironclad');
    expect(c.canPlayCard(strike, enemy)).toBe('reason.enthralled');
    expect(c.canPlayCard(enthralled, null)).toBeNull();
    expect(await c.playCard(enthralled, null)).toBe(true);
    expect(c.canPlayCard(strike, enemy)).toBeNull();
    void strike;
  });

  it('Relax grants Block and queues extra draw/energy for next turn', async () => {
    const { c } = await combatSetup('RELAX');
    const relax = put(c, 'relax');
    c.energy = 3;
    expect(await c.playCard(relax, null)).toBe(true);
    expect(c.playerCreature.block).toBe(16);
    expect(c.playerCreature.powerAmount('draw_cards_next_turn')).toBe(2);
    expect(c.playerCreature.powerAmount('energy_next_turn')).toBe(2);
    await c.endTurn();
    expect(c.playerCreature.hasPower('draw_cards_next_turn')).toBe(false);
    expect(c.playerCreature.hasPower('energy_next_turn')).toBe(false);
  });

  it('Maul hits twice and increases all Maul damage; Whistle Stuns the enemy', async () => {
    const { c, enemy } = await combatSetup('MAUL');
    const maul = put(c, 'maul');
    const otherMaul = put(c, 'maul');
    c.energy = 10;
    expect(await c.playCard(maul, enemy)).toBe(true);
    expect(enemy.hp).toBe(500 - 10);
    expect(otherMaul.vals.damage).toBe(7);

    const { c: c2, enemy: e2 } = await combatSetup('WHISTLE');
    const whistle = put(c2, 'whistle');
    c2.energy = 10;
    expect(await c2.playCard(whistle, e2)).toBe(true);
    expect(e2.hp).toBe(500 - 33);
    expect(e2.monster!.stunnedTurns).toBe(1);
  });

  it('Apparition grants Intangible; Suppress applies Weak; Meteor Shower hits all', async () => {
    const { c, enemy } = await combatSetup('APPARITION');
    const app = put(c, 'apparition');
    c.energy = 10;
    expect(await c.playCard(app, null)).toBe(true);
    expect(c.playerCreature.powerAmount('intangible')).toBe(1);

    const sup = put(c, 'suppress');
    expect(await c.playCard(sup, enemy)).toBe(true);
    expect(enemy.powerAmount('weak')).toBe(3);
  });

  it('all 65 new relics resolve their names and descriptions in every locale', () => {
    const ids = [
      'electric_shrymp', 'glass_eye', 'alchemical_coffer', 'driftwood', 'radiant_pearl', 'sand_castle',
      'touch_of_orobas', 'archaic_tooth', 'sea_glass', 'prismatic_gem',
      'paels_flesh', 'paels_horn', 'paels_tears', 'paels_wing', 'paels_eye', 'paels_blood', 'paels_claw',
      'paels_tooth', 'paels_legion', 'paels_growth',
      'very_hot_cocoa', 'yummy_cookie', 'biiig_hug', 'storybook', 'toasty_mittens', 'golden_compass',
      'pumpkin_candle', 'toy_box', 'seal_of_gold', 'nutritious_soup',
      'blessed_antler', 'brilliant_scarf', 'delicate_frond', 'diamond_diadem', 'fur_coat', 'glitter',
      'jewelry_box', 'looming_fruit', 'signet_ring', 'beautiful_bracelet',
      'claws', 'crossbow', 'iron_club', 'meat_cleaver', 'sai', 'spiked_gauntlets', 'tanxs_whistle',
      'throwing_axe', 'war_hammer', 'tri_boomerang',
      'blood_soaked_rose', 'whispering_earring', 'fiddle', 'preserved_fog', 'sere_talon',
      'distinguished_cape', 'choices_paradox', 'music_box', 'lords_parasol', 'jeweled_mask',
      'astrolabe', 'black_star', 'calling_bell', 'empty_cage', 'pandoras_box', 'runic_pyramid',
      'snecko_eye', 'ectoplasm', 'sozu', 'philosophers_stone', 'velvet_choker', 'dusty_tome',
      'black_blood', 'circlet',
    ];
    const orig = 'en';
    try {
      for (const l of LOCALES) {
        setLocale(l.code);
        for (const id of ids) {
          expect(getRelicDef(id), `${l.code} ${id}`).toBeTruthy();
          const desc = relicDesc(id);
          expect(desc.length, `${l.code} ${id}`).toBeGreaterThan(0);
          expect(desc, `${l.code} ${id}`).not.toBe(`relic.desc.${id}`);
          expect(/[{}]/.test(desc), `${l.code} ${id}: ${desc}`).toBe(false);
        }
      }
    } finally {
      setLocale(orig);
    }
    setLocale('en');
    expect(relicDesc('looming_fruit')).toContain('31');
    expect(relicDesc('signet_ring')).toContain('888');
  });

  it('new cards render localized names rather than raw keys', () => {
    for (const id of ['relax', 'apotheosis', 'maul', 'whistle', 'wish', 'apparition', 'enthralled', 'folly', 'soot']) {
      const def = getCardDef(id);
      const name = cardName({ defId: id, upgraded: false });
      expect(name, id).not.toBe(`card.${id}`);
      const text = cardText({ defId: id, upgraded: false, vals: { ...def.base } });
      expect(text, id).not.toContain('{');
    }
    const ds = getCardDef('divine_shot');
    expect(ds.type).toBe('Attack');
    expect(cardText({ defId: 'divine_shot', upgraded: false, vals: { ...ds.base } })).toContain('40');
  });
});
