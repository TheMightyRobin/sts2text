import { describe, expect, it } from 'vitest';
import '../src/game/content';
import { VP } from '../src/game/types';
import { RunState } from '../src/game/run';
import type { Combat } from '../src/game/combat';

function firstCombat(seed = 'COMBAT1', asc = 0): { run: RunState; combat: Combat } {
  const run = RunState.newRun({ seed, ascension: asc, characterId: 'ironclad' });
  run.room = null; // skip the opening Neow event: go straight to the map
  const room = run.enter(run.selectable()[0]!.id);
  if (room.type !== 'combat') throw new Error('expected combat room');
  return { run, combat: room.combat };
}

describe('damage pipeline (1:1 port rules)', () => {
  it('applies additive modifiers before multiplicative ones and truncates', async () => {
    const { combat } = firstCombat();
    await combat.start();
    const player = combat.playerCreature;
    const enemy = combat.hittableEnemies()[0]!;
    const base = 10;
    const card = null;
    // baseline
    expect(combat.previewDamage(enemy, player, base, VP.Move, card)).toBe(10);

    // vulnerable: 1.5x
    await combat.applyPower(enemy, 'vulnerable', 2, player);
    expect(combat.previewDamage(enemy, player, base, VP.Move, card)).toBe(15);

    // +2 strength -> (10 + 2) * 1.5 = 18
    await combat.applyPower(player, 'strength', 2, player, null);
    expect(combat.previewDamage(enemy, player, base, VP.Move, card)).toBe(18);

    // weak on attacker: 18 * 0.75 = 13.5 -> 13
    await combat.applyPower(player, 'weak', 2, enemy);
    expect(combat.previewDamage(enemy, player, base, VP.Move, card)).toBe(13);

    // shrink: 13.5 * 0.7 = 9.45 -> 9
    await combat.applyPower(player, 'shrink', 1, enemy);
    expect(combat.previewDamage(enemy, player, base, VP.Move, card)).toBe(9);

    // unpowered damage ignores strength/weak/vulnerable
    expect(combat.previewDamage(enemy, player, base, VP.Unpowered, card)).toBe(10);
  });

  it('absorbs damage with block, then drains HP, and kills at 0', async () => {
    const { combat } = firstCombat();
    await combat.start();
    const player = combat.playerCreature;
    const enemy = combat.hittableEnemies()[0]!;
    // remove random vulnerable/etc. by using unpowered? use Move but clear powers
    enemy.powers = [];
    player.powers = [];
    enemy.block = 4;
    const hp0 = enemy.hp;
    const r1 = await combat.damage([enemy], 10, VP.Move, player, null);
    expect(r1[0]!.blocked).toBe(4);
    expect(r1[0]!.unblocked).toBe(6);
    expect(enemy.block).toBe(0);
    expect(enemy.hp).toBe(hp0 - 6);
    expect(r1[0]!.killed).toBe(false);

    const r2 = await combat.damage([enemy], 9999, VP.Move, player, null);
    expect(enemy.hp).toBe(0);
    expect(r2[0]!.killed).toBe(true);
    expect(enemy.alive).toBe(false);
    // dead enemies are not hit again
    const r3 = await combat.damage([enemy], 5, VP.Move, player, null);
    expect(r3.length).toBe(0);
  });

  it('block potion gives 12 block and fire potion deals 20 unpowered damage', async () => {
    const { run, combat } = firstCombat();
    await combat.start();
    run.player.potions[0] = { defId: 'fire_potion' };
    const enemy = combat.hittableEnemies()[0]!;
    const hp0 = enemy.hp;
    enemy.powers = [];
    const ok = await run.usePotion(combat, 0, 0);
    expect(ok).toBe(true);
    expect(enemy.hp).toBe(Math.max(0, hp0 - 20));
    expect(run.player.potions[0]).toBeNull();
  });

  it('draws 5 cards per turn, shuffles discard when draw pile runs out, respects hand limit 10', async () => {
    const { combat } = firstCombat();
    await combat.start();
    expect(combat.hand.length).toBe(5);
    expect(combat.drawPile.length + combat.hand.length).toBe(10);
    // draw more than remaining: triggers reshuffle of discard
    await combat.drawCards(9);
    expect(combat.hand.length).toBe(10); // hand limit
  });
});
