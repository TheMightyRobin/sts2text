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
  rarity: 'Common',
  target: 'self',
  fx: [{ k: 'draw', v: 3 }],
  async use({ c }) {
    await Cmd.draw(c, 3);
  },
});

registerPotion({
  id: 'energy_potion',
  rarity: 'Common',
  target: 'self',
  fx: [{ k: 'energy', v: 2 }],
  async use({ c }) {
    await Cmd.gainEnergy(c, 2);
  },
});

export const POTION_POOL: string[] = ['fire_potion', 'block_potion', 'strength_potion', 'swift_potion', 'energy_potion'];
