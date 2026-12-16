import { describe, expect, it } from 'vitest';
import '../src/game/content';
import { LOCALES, setLocale, t } from '../src/i18n';
import { getCardDef, getRelicDef } from '../src/game/registry';
import { RunState } from '../src/game/run';
import { Combat } from '../src/game/combat';
import { cardText, relicDesc } from '../src/i18n/describe';
import { GameApp } from '../src/tui/app';
import { renderFrame } from '../src/tui/render';

const tick = () => new Promise<void>((r) => setTimeout(r, 0));
const wait = async (n = 8) => {
  for (let i = 0; i < n; i++) await tick();
};
async function cmd(app: GameApp, text: string): Promise<void> {
  app.state.input = text;
  void app.submit();
  await wait();
}

/** Run with a controllable fake UI picker, starting on the map (Neow skipped). */
function runOnMap(opts: { seed?: string; ascension?: number; ui?: any } = {}): RunState {
  const run = RunState.newRun({ seed: opts.seed ?? 'NEOWTEST', ascension: opts.ascension ?? 0 });
  run.room = null;
  if (opts.ui) run.ui = opts.ui;
  return run;
}

const firstCardUi = {
  chooseCard: async (_purpose: string, cards: any[]) => cards[0] ?? null,
};

describe('Ascender\'s Bane (A5+)', () => {
  it('is absent below Ascension 5 and present from Ascension 5 onward', () => {
    for (const [asc, expected] of [[0, false], [4, false], [5, true], [10, true]] as const) {
      const run = RunState.newRun({ seed: 'ASC', ascension: asc });
      const curses = run.player.deck.filter((c) => c.defId === 'ascenders_bane');
      expect(curses.length, `asc ${asc}`).toBe(expected ? 1 : 0);
    }
  });

  it('is an Eternal / Unplayable / Ethereal curse with no cost', () => {
    const def = getCardDef('ascenders_bane');
    expect(def.type).toBe('Curse');
    expect(def.rarity).toBe('Curse');
    expect(def.cost).toBe(-1);
    expect(def.keywords).toEqual(expect.arrayContaining(['Eternal', 'Unplayable', 'Ethereal']));
    expect(def.upgrade).toBeUndefined();
  });

  it('cannot be removed or transformed (Eternal)', () => {
    const run = runOnMap({ ascension: 5 });
    const bane = run.player.deck.find((c) => c.defId === 'ascenders_bane')!;
    expect(run.canRemoveCard(bane)).toBe(false);
    expect(run.canTransformCard(bane)).toBe(false);
    expect(run.removeCardFromDeck(bane)).toBe(false);
    expect(run.transformCardInDeck(bane)).toBe(false);
    expect(run.player.deck.some((c) => c.defId === 'ascenders_bane')).toBe(true);
  });

  it('starts in the deck when selecting Ascension 10 through the UI and renders a name', async () => {
    setLocale('en');
    const app = new GameApp(() => {});
    await cmd(app, '');
    await cmd(app, 'seed ASC10');
    await cmd(app, 'asc 10');
    await cmd(app, 'start');
    const run = app.state.run!;
    expect(run.player.deck.some((c) => c.defId === 'ascenders_bane')).toBe(true);
    await cmd(app, 'd');
    const frame = renderFrame(app.state, 120, 40).toAnsi('#0a0a0a');
    expect(frame).toContain("Ascender's Bane");
    expect(app.state.overlay).toEqual({ kind: 'deck' });
  });
});

describe('Neow opening event', () => {
  it('opens before the map with 3 distinct options and exactly one cursed', () => {
    const run = RunState.newRun({ seed: 'NEOW1', ascension: 0 });
    expect(run.room?.type).toBe('ancient');
    if (run.room?.type !== 'ancient') return;
    const opts = run.room.ancient.options;
    expect(opts).toHaveLength(3);
    expect(opts.filter((o) => o.kind === 'cursed')).toHaveLength(1);
    expect(opts.filter((o) => o.kind === 'positive')).toHaveLength(2);
    expect(new Set(opts.map((o) => o.relicId)).size).toBe(3);
    for (const o of opts) expect(getRelicDef(o.relicId)).toBeTruthy();
    // the cursed option uses the cursed Neow pool
    expect(['cursed_pearl', 'hefty_tablet', 'large_capsule', 'leafy_poultice', 'neows_bones', 'precarious_shears', 'silver_crucible'])
      .toContain(opts.find((o) => o.kind === 'cursed')!.relicId);
    // map is locked until Neow is answered
    expect(run.selectable()).toEqual([]);
  });

  it('is deterministic for a fixed seed', () => {
    const a = RunState.newRun({ seed: 'SAME', ascension: 3 });
    const b = RunState.newRun({ seed: 'SAME', ascension: 7 });
    expect(a.room && a.room.type === 'ancient' ? a.room.ancient.options : null).toEqual(
      b.room && b.room.type === 'ancient' ? b.room.ancient.options : null,
    );
  });

  it('renders the Ancient panel with options and names in all locales', async () => {
    for (const l of LOCALES) {
      setLocale(l.code);
      const run = RunState.newRun({ seed: 'NEOW1', ascension: 0 });
      if (run.room?.type !== 'ancient') throw new Error('expected ancient');
      const app = new GameApp(() => {});
      app.state.phase = 'run';
      app.state.run = run;
      const frame = renderFrame(app.state, 120, 40).toAnsi('#0a0a0a');
      expect(frame.length, l.code).toBeGreaterThan(100);
      for (const o of run.room.ancient.options) {
        expect(frame, `${l.code} ${o.relicId}`).toContain(t(`relic.${o.relicId}`));
      }
    }
    setLocale('en');
  });

  it('grants the relic on choice, then unlocks the map (UI command)', async () => {
    setLocale('en');
    const app = new GameApp(() => {});
    await cmd(app, '');
    await cmd(app, 'seed NEOWUI');
    await cmd(app, 'start');
    const run = app.state.run!;
    expect(run.room?.type).toBe('ancient');
    const opts = (run.room as any).ancient.options;
    await cmd(app, '1');
    expect(run.player.relics.some((r) => r.defId === opts[0].relicId)).toBe(true);
    // clear any picker / reward room opened by the relic
    for (let i = 0; i < 12; i++) {
      if (app.state.pending) {
        await cmd(app, '1');
        continue;
      }
      const cur = run.room;
      if (cur && cur.type === 'reward') {
        if (!cur.reward.cardTaken) await cmd(app, 'skip');
        await cmd(app, 'next');
        continue;
      }
      break;
    }
    expect(run.room).toBeNull();
    expect(run.selectable().length).toBeGreaterThan(0);
  });

  it('rejects out-of-range and repeated Neow choices', async () => {
    const run = RunState.newRun({ seed: 'NEOWBAD', ascension: 0 });
    expect(await run.chooseNeow(9)).toBeNull();
    expect(await run.chooseNeow(-1)).toBeNull();
    expect(run.room?.type).toBe('ancient');
    const id = await run.chooseNeow(0);
    expect(id).toBeTruthy();
    expect(await run.chooseNeow(0)).toBeNull();
  });
});

describe('Neow blessings', () => {
  it('golden pearl grants 150 gold', async () => {
    const run = runOnMap();
    const gold = run.player.gold;
    await run.obtainRelic('golden_pearl');
    expect(run.player.gold).toBe(gold + 150);
  });

  it('cursed pearl grants 333 gold and a Greed curse', async () => {
    const run = runOnMap();
    const gold = run.player.gold;
    await run.obtainRelic('cursed_pearl');
    expect(run.player.gold).toBe(gold + 333);
    const greed = run.player.deck.find((c) => c.defId === 'greed');
    expect(greed).toBeTruthy();
    const def = getCardDef('greed');
    expect(def.type).toBe('Curse');
    expect(def.keywords).toEqual(expect.arrayContaining(['Eternal', 'Unplayable']));
    expect(run.canRemoveCard(greed!)).toBe(false);
  });

  it('nerd torment adds Neow\'s Fury (1-cost attack, Exhaust, 10 damage, recover 2 from discard)', async () => {
    const run = runOnMap();
    await run.obtainRelic('neows_torment');
    const fury = run.player.deck.find((c) => c.defId === 'neows_fury');
    expect(fury).toBeTruthy();
    const def = getCardDef('neows_fury');
    expect(def.type).toBe('Attack');
    expect(def.cost).toBe(1);
    expect(def.keywords).toContain('Exhaust');
    expect(def.base).toEqual({ damage: 10, cards: 2 });
    const up = { ...def.base };
    def.upgrade!(up);
    expect(up).toEqual({ damage: 14, cards: 3 });
  });

  it('neow\'s fury moves up to 2 cards from discard to hand', async () => {
    const run = runOnMap({ ui: firstCardUi });
    run.addCard('neows_fury');
    run.room = run.enter(run.selectable()[0]!.id);
    if (run.room?.type !== 'combat') throw new Error('expected combat');
    const combat = run.room.combat as Combat;
    await combat.start();
    const fury = [...combat.hand, ...combat.drawPile].find((c) => c.defId === 'neows_fury')!;
    expect(fury).toBeTruthy();
    // deterministic setup: Fury in hand, 3 cards in discard, full energy
    if (!combat.hand.includes(fury)) {
      combat.drawPile.splice(combat.drawPile.indexOf(fury), 1);
      const other = combat.hand.pop();
      if (other) {
        other.pile = 'draw';
        combat.drawPile.push(other);
      }
      fury.pile = 'hand';
      combat.hand.push(fury);
    }
    while (combat.discardPile.length > 3) combat.discardPile.pop();
    while (combat.discardPile.length < 3 && combat.drawPile.length > 0) {
      const c = combat.drawPile.shift()!;
      c.pile = 'discard';
      combat.discardPile.push(c);
    }
    combat.energy = 3;
    const handBefore = combat.hand.length;
    const discardBefore = combat.discardPile.length;
    const ok = await combat.playCard(fury, combat.hittableEnemies()[0]!);
    expect(ok).toBe(true);
    expect(combat.discardPile.length).toBe(discardBefore - 2);
    expect(combat.hand.length).toBe(handBefore - 1 + 2);
    expect(combat.exhaustPile).toContain(fury);
  });

  it('hefty tablet adds an Injury curse and a chosen Rare card', async () => {
    const run = runOnMap({ ui: firstCardUi });
    await run.obtainRelic('hefty_tablet');
    expect(run.player.deck.some((c) => c.defId === 'injury')).toBe(true);
    expect(getCardDef('injury').type).toBe('Curse');
    expect(run.player.deck.some((c) => getCardDef(c.defId).rarity === 'Rare' && c.defId !== 'injury')).toBe(true);
  });

  it('large capsule grants 2 relics plus a Strike and Defend', async () => {
    const run = runOnMap();
    const deckBefore = run.player.deck.length;
    const exactBefore = new Set(run.player.relics.map((r) => r.defId));
    const relicsBefore = run.player.relics.length;
    await run.obtainRelic('large_capsule');
    // Large Capsule itself + 2 random relics
    expect(run.player.relics.length).toBe(relicsBefore + 3);
    expect(run.player.relics.filter((r) => !exactBefore.has(r.defId))).toHaveLength(3);
    expect(run.player.deck.length).toBe(deckBefore + 2);
    expect(run.player.deck.map((c) => c.defId)).toEqual(expect.arrayContaining(['strike_ironclad', 'defend_ironclad']));
  });

  it('small capsule grants 1 relic', async () => {
    const run = runOnMap();
    const relicsBefore = run.player.relics.length;
    await run.obtainRelic('small_capsule');
    // Small Capsule itself + 1 random relic
    expect(run.player.relics.length).toBe(relicsBefore + 2);
    expect(new Set(run.player.relics.map((r) => r.defId)).size).toBe(relicsBefore + 2);
  });

  it('leafy poultice loses 12 max HP and transforms a Strike and a Defend', async () => {
    const run = runOnMap();
    const hp = run.player.maxHp;
    await run.obtainRelic('leafy_poultice');
    expect(run.player.maxHp).toBe(hp - 12);
    // 2 of the 7 basic Strike/Defend cards were transformed (Bash is Basic too)
    expect(run.player.deck.filter((c) => getCardDef(c.defId).rarity === 'Basic')).toHaveLength(8);
  });

  it('nutritious oyster grants +11 max HP (and heals the same amount)', async () => {
    const run = runOnMap();
    const before = { hp: run.player.hp, maxHp: run.player.maxHp };
    await run.obtainRelic('nutritious_oyster');
    expect(run.player.maxHp).toBe(before.maxHp + 11);
    expect(run.player.hp).toBe(before.hp + 11);
  });

  it('phial holster adds one potion slot and 2 random potions', async () => {
    const run = runOnMap();
    const slots = run.player.maxPotionSlots;
    await run.obtainRelic('phial_holster');
    expect(run.player.maxPotionSlots).toBe(slots + 1);
    expect(run.player.potions.filter(Boolean)).toHaveLength(2);
  });

  it('new leaf transforms a card, precise scissors removes one, pomander upgrades one', async () => {
    const run = runOnMap({ ui: firstCardUi });
    const deckLen = run.player.deck.length;
    const orig = run.player.deck[0]!.defId;
    await run.obtainRelic('new_leaf');
    expect(run.player.deck.length).toBe(deckLen);
    expect(run.player.deck[0]!.defId).not.toBe(orig);

    const hpBefore = run.player.hp;
    const beforeRemove = run.player.deck.length;
    await run.obtainRelic('precise_scissors');
    expect(run.player.deck.length).toBe(beforeRemove - 1);
    expect(run.player.hp).toBe(hpBefore);

    await run.obtainRelic('pomander');
    expect(run.player.deck.some((c) => c.upgraded)).toBe(true);
  });

  it('precarious shears removes 2 cards and costs 16 HP', async () => {
    const run = runOnMap({ ui: firstCardUi });
    const deckLen = run.player.deck.length;
    const hp = run.player.hp;
    await run.obtainRelic('precarious_shears');
    expect(run.player.deck.length).toBe(deckLen - 2);
    expect(run.player.hp).toBe(hp - 16);
  });

  it('neow\'s talisman upgrades a Strike and a Defend', async () => {
    const run = runOnMap();
    await run.obtainRelic('neows_talisman');
    const up = run.player.deck.filter((c) => c.upgraded);
    expect(up.map((c) => c.defId).sort()).toEqual(['defend_ironclad', 'strike_ironclad']);
  });

  it('lost coffer opens a reward room with 3 card choices and a potion', async () => {
    const run = runOnMap();
    await run.obtainRelic('lost_coffer');
    expect(run.room?.type).toBe('reward');
    if (run.room?.type !== 'reward') return;
    expect(run.room.reward.cardChoices).toHaveLength(3);
    expect(run.room.reward.potionId).toBeTruthy();
  });

  it('arcane scroll adds one Rare Ironclad card to the deck', async () => {
    const run = runOnMap();
    const before = run.player.deck.length;
    await run.obtainRelic('arcane_scroll');
    expect(run.player.deck.length).toBe(before + 1);
    expect(getCardDef(run.player.deck.at(-1)!.defId).rarity).toBe('Rare');
  });

  it('stone humidifier grants +5 max HP when resting', async () => {
    const run = runOnMap();
    await run.obtainRelic('stone_humidifier');
    const before = run.player.maxHp;
    run.restHeal();
    expect(run.player.maxHp).toBe(before + 5);
  });

  it('every Neow relic has a localized name and description in all 16 locales', () => {
    const ids = [
      'arcane_scroll', 'booming_conch', 'fishing_rod', 'golden_pearl', 'kaleidoscope', 'lead_paperweight',
      'lost_coffer', 'massive_scroll', 'neows_torment', 'new_leaf', 'phial_holster', 'precise_scissors',
      'scroll_boxes', 'winged_boots', 'cursed_pearl', 'hefty_tablet', 'large_capsule', 'leafy_poultice',
      'neows_bones', 'precarious_shears', 'silken_tress', 'silver_crucible', 'lava_rock', 'neows_talisman',
      'nutritious_oyster', 'pomander', 'small_capsule', 'stone_humidifier',
    ];
    for (const l of LOCALES) {
      setLocale(l.code);
      for (const id of ids) {
        expect(relicDesc(id).length, `${l.code} ${id}`).toBeGreaterThan(0);
      }
    }
    setLocale('en');
    expect(relicDesc('golden_pearl')).toContain('150');
    expect(relicDesc('cursed_pearl')).toContain('333');
  });
});

describe('remaining ascension effects', () => {
  it('A2 Weary Traveler starts the run at 80% HP', () => {
    expect(RunState.newRun({ seed: 'A2', ascension: 1 }).player.hp).toBe(80);
    const run = RunState.newRun({ seed: 'A2', ascension: 2 });
    expect(run.player.maxHp).toBe(80);
    expect(run.player.hp).toBe(64);
  });

  it('A1 Swarming Elites increases the number of elite nodes on the map', () => {
    let normal = 0;
    let swarming = 0;
    for (let i = 0; i < 12; i++) {
      const a = RunState.newRun({ seed: `MAP${i}`, ascension: 0 });
      const b = RunState.newRun({ seed: `MAP${i}`, ascension: 1 });
      normal += a.map.nodes.filter((n) => n.type === 'elite').length;
      swarming += b.map.nodes.filter((n) => n.type === 'elite').length;
    }
    expect(swarming).toBeGreaterThan(normal);
  }, 20000);

  it('A6 Inflation raises the shop card-removal price to 100', () => {
    for (const [asc, price] of [[5, 75], [6, 100]] as const) {
      const run = RunState.newRun({ seed: 'SHOP', ascension: asc });
      run.room = null;
      const shop = run.map.nodes.find((n) => n.type === 'shop');
      expect(shop, `asc ${asc}`).toBeTruthy();
      const room = run.enter(shop!.id);
      if (room.type !== 'shop') throw new Error('expected shop');
      expect(room.shop.removePrice, `asc ${asc}`).toBe(price);
    }
  });
});

describe('Ascender\'s Bane text', () => {  it('shows the curse name and keyword text via official localization', () => {
    for (const l of LOCALES) {
      setLocale(l.code);
      const text = cardText({ defId: 'ascenders_bane', upgraded: false, vals: {} }, { withKeywords: true });
      expect(text.length, l.code).toBeGreaterThan(0);
      expect(text).not.toContain('{');
    }
    setLocale('zh-CN');
    expect(cardText({ defId: 'ascenders_bane', upgraded: false, vals: {} }, { withKeywords: true })).toContain('永恒');
    setLocale('en');
  });
});
