/**
 * Potion definitions (alpha slice): Common Ironclad-pool potions.
 * Values ported from sts2-sim Models/Potions/*.cs.
 */

import { registerPotion } from '../registry';
import { Cmd, VP } from '../combat';

registerPotion({
  id: 'fire_potion',
  rarity: 'Common',
  target: 'enemy',
  fx: [{ k: 'dmg', v: 20 }],
  async use({ c, target }) {
    if (target) await c.damage([target], 20, VP.Unpowered, c.playerCreature, null);
  },
});

registerPotion({
  id: 'block_potion',
  rarity: 'Common',
  target: 'self',
  fx: [{ k: 'blk', v: 12 }],
  async use({ c }) {
    await c.gainBlock(c.playerCreature, 12, VP.Unpowered, null);
  },
});

registerPotion({
  id: 'strength_potion',
  rarity: 'Common',
  target: 'self',
  fx: [{ k: 'gain', power: 'strength', v: 2 }],
  async use({ c }) {
    await Cmd.applyPower(c, c.playerCreature, 'strength', 2, c.playerCreature, null);
  },
});

registerPotion({
  id: 'swift_potion',
  rarity: 'Uncommon',
  target: 'self',
  fx: [{ k: 'draw', v: 3 }],
  async use({ c }) {
    await Cmd.draw(c, 3);
  },
});

registerPotion({
  id: 'energy_potion',
  rarity: 'Uncommon',
  target: 'self',
  fx: [{ k: 'energy', v: 2 }],
  async use({ c }) {
    await Cmd.gainEnergy(c, 2);
  },
});

// GlowwaterPotion: Exhaust your hand, then draw 10 cards (Drowning Beacon).
registerPotion({
  id: 'glowwater_potion',
  rarity: 'Event',
  target: 'self',
  fx: [{ k: 'exhaustHand' }, { k: 'draw', v: 10 }],
  async use({ c }) {
    for (const h of [...c.hand]) await c.exhaustCard(h, false);
    await Cmd.draw(c, 10);
  },
});

// FoulPotion: deal 12 damage to ALL enemies (in combat); out of combat it can be thrown at a
// merchant (shop: +100 Gold) or at the Fake Merchant (starts a fight) — RunState.usePotionOutOfCombat.
registerPotion({
  id: 'foul_potion',
  rarity: 'Event',
  target: 'self',
  fx: [{ k: 'dmg', v: 12, all: true }],
  async use({ c }) {
    const enemies = c.hittableEnemies();
    if (enemies.length > 0) await c.damage(enemies, 12, VP.Unpowered, c.playerCreature, null);
  },
});

export const POTION_POOL: string[] = ['fire_potion', 'block_potion', 'strength_potion', 'swift_potion', 'energy_potion'];
