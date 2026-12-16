import { describe, expect, it } from 'vitest';
import '../src/game/content';
import { Cmd, makeCard, type CardInst, type Combat } from '../src/game/combat';
import { RunState } from '../src/game/run';
import { getCardDef } from '../src/game/registry';

async function firstCombat(seed = 'REL1'): Promise<{ run: RunState; c: Combat; enemy: any }> {
  const run = RunState.newRun({ seed, ascension: 0, characterId: 'ironclad' });
  run.room = null;
  const room = run.enter(run.selectable()[0]!.id);
  if (room.type !== 'combat') throw new Error('expected combat');
  await room.combat.start();
  const c = room.combat;
  const enemy = c.hittableEnemies()[0]!;
  enemy.powers = [];
  enemy.block = 0;
  enemy.hp = 500;
  enemy.maxHp = 500;
  c.playerCreature.powers = [];
  c.hand = [];
  c.drawPile = [];
  c.discardPile = [];
  c.exhaustPile = [];
  c.energy = 10;
  return { run, c, enemy };
}

describe('Neow relic effects (Scroll Boxes / Silken Tress / Silver Crucible / Winged Boots)', () => {
  it('Scroll Boxes offers two distinct 2-common + 1-uncommon bundles and adds the chosen one', async () => {
    const run = RunState.newRun({ seed: 'BOOTS1', ascension: 0, characterId: 'ironclad' });
    run.room = null;
    const before = run.player.deck.length;
    const offered: CardInst[][] = [];
    run.ui = {
      async chooseCard(_p, cards) {
        return cards[0] ?? null;
      },
      async chooseBundle(bundles) {
        offered.push(...bundles);
        return bundles[1] ?? null;
      },
    };
    expect(await run.obtainRelic('scroll_boxes')).toBe(true);
    expect(offered.length).toBe(2);
    const allIds = new Set<string>();
    for (const b of offered) {
      expect(b.length).toBe(3);
      const commonCount = b.filter((card) => getCardDef(card.defId).rarity === 'Common').length;
      const uncommonCount = b.filter((card) => getCardDef(card.defId).rarity === 'Uncommon').length;
      expect(commonCount).toBe(2);
      expect(uncommonCount).toBe(1);
      for (const card of b) {
        expect(allIds.has(card.defId)).toBe(false);
        allIds.add(card.defId);
      }
    }
    expect(run.player.deck.length).toBe(before + 3);
    const added = run.player.deck.slice(-3).map((card) => card.defId);
    expect(added).toEqual(offered[1]!.map((card) => card.defId));
  });

  it('Silken Tress drains gold and enchants the first card reward with Glam (played twice once)', async () => {
    const run = RunState.newRun({ seed: 'TRESS1', ascension: 0, characterId: 'ironclad' });
    run.room = null;
    run.player.gold = 321;
    await run.obtainRelic('silken_tress');
    expect(run.player.gold).toBe(0);

    const r1 = (run as any).rollRewards('monster');
    expect(r1.cardChoicesEnchanted).toBe(true);
    const r2 = (run as any).rollRewards('monster');
    expect(r2.cardChoicesEnchanted).toBeUndefined();

    run.openRewardRoom({ cardChoices: r1.cardChoices, potionId: null, roomType: 'monster', cardChoicesEnchanted: true });
    expect(run.takeRewardCard(0)).toBe(true);
    const added = run.player.deck[run.player.deck.length - 1]!;
    expect(added.enchant).toBe('glam');

    // A Glam card is played twice on its first play, then disabled for the rest of the combat.
    const { c, enemy } = await firstCombat();
    const card = makeCard('strike_ironclad');
    card.enchant = 'glam';
    card.pile = 'hand';
    c.hand.push(card);
    expect(await c.playCard(card, enemy)).toBe(true);
    expect(enemy.hp).toBe(500 - 12);
    c.discardPile.splice(c.discardPile.indexOf(card), 1);
    card.pile = 'hand';
    c.hand.push(card);
    expect(await c.playCard(card, enemy)).toBe(true);
    expect(enemy.hp).toBe(500 - 12 - 6);
  });

  it('Silver Crucible upgrades the first 3 card rewards and makes the first treasure empty', async () => {
    const run = RunState.newRun({ seed: 'CRUCIBLE1', ascension: 0, characterId: 'ironclad' });
    run.room = null;
    await run.obtainRelic('silver_crucible');
    const ups: boolean[] = [];
    for (let i = 0; i < 4; i++) ups.push(!!(run as any).rollRewards('monster').cardChoicesUpgraded);
    expect(ups).toEqual([true, true, true, false]);

    // First treasure room is empty; the next one grants a relic.
    const treasureNodes = run.map.nodes.filter((n) => n.type === 'treasure');
    expect(treasureNodes.length).toBeGreaterThan(0);
    run.current = treasureNodes[0]!.parents.length ? run.node(treasureNodes[0]!.parents[0]!) : null;
    const t1 = run.enter(treasureNodes[0]!.id);
    expect(t1.type).toBe('treasure');
    if (t1.type === 'treasure') {
      expect(t1.treasure.relicId).toBeNull();
      expect(t1.treasure.gold).toBe(0);
    }
    // A second treasure room (simulated by re-entering) now gives its relic.
    run.room = null;
    const t2 = run.enter(treasureNodes[0]!.id);
    if (t2.type === 'treasure') expect(t2.treasure.relicId).not.toBeNull();
  });

  it('Winged Boots lets the player jump to any room in the next row 3 times', () => {
    const run = RunState.newRun({ seed: 'BOOTS2', ascension: 0, characterId: 'ironclad' });
    run.room = null;
    run.addRelic('winged_boots');
    // Enter the first room on row 0.
    const first = run.selectable()[0]!;
    run.enter(first.id);
    run.room = null;
    const row1 = run.map.rows[1]!;
    expect(run.wingedBootsAvailable()).toBe(true);
    // Selecting includes every node of row 1, not just children.
    expect(run.selectable().map((n) => n.id).sort()).toEqual([...row1].sort());

    // Move normally from row 0 to row 1 first (row 0 is a single start node).
    run.enter(run.selectable()[0]!.id);
    run.room = null;
    let used = 0;
    for (let jump = 0; jump < 3; jump++) {
      const cur = run.current!;
      const options = run.selectable();
      const nonChild = options.find((n) => !cur.children.includes(n.id));
      expect(nonChild).toBeTruthy();
      run.enter(nonChild!.id);
      run.room = null;
      used++;
      const boots = run.player.relics.find((r) => r.defId === 'winged_boots')!;
      expect(boots.counter).toBe(used);
      // Advance back to a row-0-like state is unnecessary; keep jumping from current row.
      if (jump < 2) {
        // stays on consecutive rows; loop continues
      }
    }
    // After 3 uses the relic is spent: only normal children are selectable.
    expect(run.wingedBootsAvailable()).toBe(false);
    const cur = run.current!;
    expect(run.selectable().map((n) => n.id).sort()).toEqual([...cur.children].sort());
  });
});

describe('Combat helpers sanity', () => {
  it('Colossus power halves vulnerable damage only for powered attacks (VP flags)', async () => {
    const { c, enemy } = await firstCombat('REL2');
    await Cmd.applyPower(c, c.playerCreature, 'colossus', 1, c.playerCreature, null);
    await Cmd.applyPower(c, enemy, 'vulnerable', 2, c.playerCreature, null);
    // A Vulnerable enemy attacking the player deals normal 10 damage -> Colossus halves it to 5.
    expect(c.previewDamage(c.playerCreature, enemy, 10, 8 /* VP.Move */, null)).toBe(5);
    // Unpowered damage (e.g. poison) is unaffected.
    expect(c.previewDamage(c.playerCreature, enemy, 10, 4 /* VP.Unpowered */, null)).toBe(10);
    void getCardDef;
  });
});
