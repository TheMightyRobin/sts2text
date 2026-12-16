/**
 * Starter/common relic implementations (alpha slice).
 * Values ported from sts2-sim Models/Relics/*.cs.
 */

import { registerRelic } from '../registry';
import { Cmd, VP } from '../combat';

registerRelic({
  id: 'burning_blood',
  // BurningBlood.AfterCombatVictory: heal 6 if the owner is alive.
  async onCombatEnd(run, _r, won) {
    if (won && run.player.hp > 0) {
      const before = run.player.hp;
      run.player.hp = Math.min(run.player.maxHp, run.player.hp + 6);
      if (run.player.hp > before) run.addLog?.('run.healed', { amount: run.player.hp - before });
    }
  },
});

registerRelic({
  id: 'vajra',
  // Vajra.AfterRoomEntered(CombatRoom): apply 1 Strength.
  async onCombatStart(c, r) {
    await Cmd.applyPower(c, c.playerCreature, 'strength', 1, c.playerCreature);
    r.counter++;
  },
});

registerRelic({
  id: 'oddly_smooth_stone',
  async onCombatStart(c, r) {
    await Cmd.applyPower(c, c.playerCreature, 'dexterity', 1, c.playerCreature);
    r.counter++;
  },
});

registerRelic({
  id: 'anchor',
  // Anchor.BeforeCombatStart: gain 10 block (Unpowered).
  async onCombatStart(c) {
    await c.gainBlock(c.playerCreature, 10, VP.Unpowered, null);
  },
});

registerRelic({
  id: 'blood_vial',
  // BloodVial.AfterPlayerTurnStartLate: on turn 1 heal 2.
  async afterPlayerTurnStart(c) {
    if (c.playerTurnNumber === 1) await c.heal(c.playerCreature, 2);
  },
});

export const RELIC_POOL: string[] = ['vajra', 'oddly_smooth_stone', 'anchor', 'blood_vial'];
