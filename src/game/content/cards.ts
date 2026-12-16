/**
 * Card definitions for the playable alpha slice: Ironclad (铁甲战士) + Slimed status.
 * Every number and effect is taken from sts2-sim Models/Cards/*.cs (game baseline v0.115.0).
 */

import { registerCard, getCardDef } from '../registry';
import { VP, Cmd, cardDisplayName, cardHasTag, makeCard, type CardInst, type PlayCtx } from '../combat';
import type { Fx } from '../types';

const M = VP.Move;
const UNPOWERED = VP.Unpowered;

const dmgFx = (v: number, hits = 1, all = false, random = false): Fx => ({ k: 'dmg', v, hits: hits > 1 ? hits : undefined, all: all || undefined, random: random || undefined });
const blkFx = (v: number): Fx => ({ k: 'blk', v });
const applyFx = (power: string, v: number, to: 'enemy' | 'all' | 'self' = 'enemy'): Fx => ({ k: 'apply', power, v, to });

// ---------------------------------------------------------------------------
// Basic
// ---------------------------------------------------------------------------

registerCard({
  id: 'strike_ironclad',
  type: 'Attack',
  rarity: 'Basic',
  target: 'AnyEnemy',
  cost: 1,
  tags: ['Strike'],
  base: { damage: 6 },
  upgrade: (v) => { v.damage += 3; },
  fx: (v) => [dmgFx(v.damage)],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
  },
});

registerCard({
  id: 'defend_ironclad',
  type: 'Skill',
  rarity: 'Basic',
  target: 'Self',
  cost: 1,
  tags: ['Defend'],
  gainsBlock: true,
  base: { block: 5 },
  upgrade: (v) => { v.block += 3; },
  fx: (v) => [blkFx(v.block)],
  async play({ c, card }) {
    await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
  },
});

registerCard({
  id: 'bash',
  type: 'Attack',
  rarity: 'Basic',
  target: 'AnyEnemy',
  cost: 2,
  base: { damage: 8, vulnerable: 2 },
  upgrade: (v) => { v.damage += 2; v.vulnerable += 1; },
  fx: (v) => [dmgFx(v.damage), applyFx('vulnerable', v.vulnerable)],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    if (target) await Cmd.applyPower(c, target, 'vulnerable', card.vals.vulnerable!, c.playerCreature, card);
  },
});

// ---------------------------------------------------------------------------
// Common
// ---------------------------------------------------------------------------

registerCard({
  id: 'anger',
  type: 'Attack',
  rarity: 'Common',
  target: 'AnyEnemy',
  cost: 0,
  base: { damage: 6 },
  upgrade: (v) => { v.damage += 2; },
  fx: (v) => [dmgFx(v.damage), { k: 'text', key: 'cardfx.addAngerToDiscard' }],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    // CreateClone() into the discard pile: a fresh copy with the same upgrade state.
    if (c.isInProgress) c.generateCard(card.defId, 'discard', { upgraded: card.upgraded });
  },
});

registerCard({
  id: 'pommel_strike',
  type: 'Attack',
  rarity: 'Common',
  target: 'AnyEnemy',
  cost: 1,
  tags: ['Strike'],
  base: { damage: 9, cards: 1 },
  upgrade: (v) => { v.damage += 1; v.cards += 1; },
  fx: (v) => [dmgFx(v.damage), { k: 'draw', v: v.cards }],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    await Cmd.draw(c, card.vals.cards!);
  },
});

registerCard({
  id: 'shrug_it_off',
  type: 'Skill',
  rarity: 'Common',
  target: 'Self',
  cost: 1,
  gainsBlock: true,
  base: { block: 8, cards: 1 },
  upgrade: (v) => { v.block += 3; },
  fx: (v) => [blkFx(v.block), { k: 'draw', v: v.cards }],
  async play({ c, card }) {
    await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
    await Cmd.draw(c, card.vals.cards!);
  },
});

registerCard({
  id: 'twin_strike',
  type: 'Attack',
  rarity: 'Common',
  target: 'AnyEnemy',
  cost: 1,
  tags: ['Strike'],
  base: { damage: 5 },
  upgrade: (v) => { v.damage += 2; },
  fx: (v) => [{ k: 'dmg', v: v.damage, hits: 2 }],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, hits: 2, attacker: c.playerCreature, card, target });
  },
});

registerCard({
  id: 'iron_wave',
  type: 'Attack',
  rarity: 'Common',
  target: 'AnyEnemy',
  cost: 1,
  gainsBlock: true,
  base: { damage: 5, block: 5 },
  upgrade: (v) => { v.damage += 2; v.block += 2; },
  fx: (v) => [blkFx(v.block), dmgFx(v.damage)],
  async play({ c, card, target }) {
    await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
  },
});

registerCard({
  id: 'thunderclap',
  type: 'Attack',
  rarity: 'Common',
  target: 'AllEnemies',
  cost: 1,
  base: { damage: 4, vulnerable: 1 },
  upgrade: (v) => { v.damage += 3; },
  fx: (v) => [dmgFx(v.damage, 1, true), applyFx('vulnerable', v.vulnerable, 'all')],
  async play({ c, card }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, all: true });
    for (const enemy of c.hittableEnemies()) {
      await Cmd.applyPower(c, enemy, 'vulnerable', card.vals.vulnerable!, c.playerCreature, card);
    }
  },
});

registerCard({
  id: 'headbutt',
  type: 'Attack',
  rarity: 'Common',
  target: 'AnyEnemy',
  cost: 1,
  base: { damage: 9 },
  upgrade: (v) => { v.damage += 3; },
  fx: (v) => [dmgFx(v.damage), { k: 'text', key: 'cardfx.headbutt' }],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    if (c.discardPile.length === 0) return;
    const chosen = await c.ui.chooseCard('headbutt', [...c.discardPile]);
    if (chosen) c.addCardToDrawTop(chosen);
  },
});

registerCard({
  id: 'sword_boomerang',
  type: 'Attack',
  rarity: 'Common',
  target: 'RandomEnemy',
  cost: 1,
  base: { damage: 3, repeat: 3 },
  upgrade: (v) => { v.repeat += 1; },
  fx: (v) => [dmgFx(v.damage, v.repeat, false, true)],
  async play({ c, card }) {
    await Cmd.attack(c, { damage: card.vals.damage!, hits: card.vals.repeat!, random: true, attacker: c.playerCreature, card });
  },
});

registerCard({
  id: 'breakthrough',
  type: 'Attack',
  rarity: 'Common',
  target: 'AllEnemies',
  cost: 1,
  base: { damage: 9, hpLoss: 1 },
  upgrade: (v) => { v.damage += 4; },
  fx: (v) => [{ k: 'loseHp', v: v.hpLoss }, dmgFx(v.damage, 1, true)],
  async play({ c, card }) {
    await Cmd.loseHp(c, c.playerCreature, card.vals.hpLoss!, card);
    if (!c.playerCreature.alive) return;
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, all: true });
  },
});

registerCard({
  id: 'blood_wall',
  type: 'Skill',
  rarity: 'Common',
  target: 'Self',
  cost: 2,
  gainsBlock: true,
  base: { block: 16, hpLoss: 2 },
  upgrade: (v) => { v.block += 4; },
  fx: (v) => [{ k: 'loseHp', v: v.hpLoss }, blkFx(v.block)],
  async play({ c, card }) {
    await Cmd.loseHp(c, c.playerCreature, card.vals.hpLoss!, card);
    if (!c.playerCreature.alive) return;
    await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
  },
});

registerCard({
  id: 'taunt',
  type: 'Skill',
  rarity: 'Common',
  target: 'AnyEnemy',
  cost: 1,
  gainsBlock: true,
  base: { block: 6, vulnerable: 1 },
  upgrade: (v) => { v.block += 1; v.vulnerable += 1; },
  fx: (v) => [blkFx(v.block), applyFx('vulnerable', v.vulnerable)],
  async play({ c, card, target }) {
    await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
    if (target) await Cmd.applyPower(c, target, 'vulnerable', card.vals.vulnerable!, c.playerCreature, card);
  },
});

registerCard({
  id: 'tremble',
  type: 'Skill',
  rarity: 'Common',
  target: 'AnyEnemy',
  cost: 1,
  keywords: ['Exhaust'],
  base: { vulnerable: 3 },
  upgrade: (v) => { v.vulnerable += 1; },
  fx: (v) => [applyFx('vulnerable', v.vulnerable)],
  async play({ c, card, target }) {
    if (target) await Cmd.applyPower(c, target, 'vulnerable', card.vals.vulnerable!, c.playerCreature, card);
  },
});

registerCard({
  id: 'true_grit',
  type: 'Skill',
  rarity: 'Common',
  target: 'Self',
  cost: 1,
  gainsBlock: true,
  base: { block: 7 },
  upgrade: (v) => { v.block += 2; },
  fx: (v, up) => [blkFx(v.block), up ? { k: 'text', key: 'cardfx.trueGritPlus' } : { k: 'text', key: 'cardfx.trueGrit' }],
  async play({ c, card }) {
    await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
    if (!c.isInProgress) return;
    const others = c.hand.filter((x: CardInst) => x !== card);
    if (others.length === 0) return;
    if (card.upgraded) {
      const chosen = await c.ui.chooseCard('exhaust', others);
      if (chosen) await Cmd.exhaust(c, chosen);
    } else {
      const random = c.rngs.combatCardSelection.nextItem(others);
      if (random) await Cmd.exhaust(c, random);
    }
  },
});

registerCard({
  id: 'armaments',
  type: 'Skill',
  rarity: 'Common',
  target: 'Self',
  cost: 1,
  gainsBlock: true,
  base: { block: 5 },
  upgrade: () => {},
  fx: (v, up) => [blkFx(v.block), up ? { k: 'text', key: 'cardfx.armamentsPlus' } : { k: 'text', key: 'cardfx.armaments' }],
  async play({ c, card }) {
    await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
    if (!c.isInProgress) return;
    const upgradable = c.hand.filter((x) => x !== card && !x.upgraded && getCardDef(x.defId).upgrade);
    if (card.upgraded) {
      for (const x of upgradable) upgradeInCombat(x);
    } else {
      const chosen = await c.ui.chooseCard('upgrade', upgradable);
      if (chosen) upgradeInCombat(chosen);
    }
  },
});

export function upgradeInCombat(card: CardInst): void {
  if (card.upgraded) return;
  const def = getCardDef(card.defId);
  if (!def.upgrade) return;
  card.upgraded = true;
  def.upgrade(card.vals);
  if (def.upgradeCost !== undefined) card.cost = def.upgradeCost;
}

registerCard({
  id: 'body_slam',
  type: 'Attack',
  rarity: 'Common',
  target: 'AnyEnemy',
  cost: 1,
  upgradeCost: 0,
  upgrade: () => {},
  base: {},
  fx: () => [{ k: 'text', key: 'cardfx.bodySlam' }],
  async play({ c, card, target }) {
    const dmg = c.playerCreature.block;
    await Cmd.attack(c, { damage: dmg, attacker: c.playerCreature, card, target });
    void card;
  },
});

registerCard({
  id: 'molten_fist',
  type: 'Attack',
  rarity: 'Common',
  target: 'AnyEnemy',
  cost: 1,
  keywords: ['Exhaust'],
  base: { damage: 10 },
  upgrade: (v) => { v.damage += 4; },
  fx: (v) => [dmgFx(v.damage), { k: 'text', key: 'cardfx.moltenFist' }],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    if (!target || !target.alive) return;
    const vuln = target.powerAmount('vulnerable');
    if (vuln > 0) await Cmd.applyPower(c, target, 'vulnerable', vuln, c.playerCreature, card);
  },
});

registerCard({
  id: 'perfected_strike',
  type: 'Attack',
  rarity: 'Common',
  target: 'AnyEnemy',
  cost: 2,
  tags: ['Strike'],
  base: { extraDamagePerStrike: 2 },
  upgrade: (v) => { v.extraDamagePerStrike += 1; },
  fx: (v) => [{ k: 'text', key: 'cardfx.perfectedStrike', v: v.extraDamagePerStrike }],
  async play({ c, card, target }) {
    const strikes = c.countStrikeCards();
    await Cmd.attack(c, { damage: 6 + card.vals.extraDamagePerStrike! * strikes, attacker: c.playerCreature, card, target });
  },
});

// ---------------------------------------------------------------------------
// Uncommon
// ---------------------------------------------------------------------------

registerCard({
  id: 'battle_trance',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 0,
  base: { cards: 3 },
  upgrade: (v) => { v.cards += 1; },
  fx: (v) => [{ k: 'draw', v: v.cards }, { k: 'gain', power: 'no_draw', v: 1 }],
  async play({ c, card }) {
    await Cmd.draw(c, card.vals.cards!);
    await Cmd.applyPower(c, c.playerCreature, 'no_draw', 1, c.playerCreature, card);
  },
});

registerCard({
  id: 'bloodletting',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 0,
  base: { energy: 2, hpLoss: 3 },
  upgrade: (v) => { v.energy += 1; },
  fx: (v) => [{ k: 'loseHp', v: v.hpLoss }, { k: 'energy', v: v.energy }],
  async play({ c, card }) {
    await Cmd.loseHp(c, c.playerCreature, card.vals.hpLoss!, card);
    if (!c.playerCreature.alive) return;
    await Cmd.gainEnergy(c, card.vals.energy!);
  },
});

registerCard({
  id: 'burning_pact',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  base: { cards: 2 },
  upgrade: (v) => { v.cards += 1; },
  fx: (v) => [{ k: 'text', key: 'cardfx.burningPact' }, { k: 'draw', v: v.cards }],
  async play({ c, card }) {
    const others = c.hand.filter((x: CardInst) => x !== card);
    if (others.length > 0) {
      const chosen = await c.ui.chooseCard('exhaust', others);
      if (chosen) await Cmd.exhaust(c, chosen);
    }
    await Cmd.draw(c, card.vals.cards!);
  },
});

registerCard({
  id: 'bludgeon',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: 3,
  base: { damage: 32 },
  upgrade: (v) => { v.damage += 10; },
  fx: (v) => [dmgFx(v.damage)],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
  },
});

registerCard({
  id: 'uppercut',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: 2,
  base: { damage: 13, power: 1 },
  upgrade: (v) => { v.power += 1; },
  fx: (v) => [dmgFx(v.damage), applyFx('weak', v.power), applyFx('vulnerable', v.power)],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    if (target) {
      await Cmd.applyPower(c, target, 'weak', card.vals.power!, c.playerCreature, card);
      await Cmd.applyPower(c, target, 'vulnerable', card.vals.power!, c.playerCreature, card);
    }
  },
});

registerCard({
  id: 'whirlwind',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AllEnemies',
  cost: -1,
  base: { damage: 5 },
  upgrade: (v) => { v.damage += 3; },
  fx: (v) => [{ k: 'dmg', v: v.damage, hits: -1, all: true }],
  async play({ c, card, xValue }) {
    const hits = xValue;
    if (hits > 0) await Cmd.attack(c, { damage: card.vals.damage!, hits, attacker: c.playerCreature, card, all: true });
  },
});

registerCard({
  id: 'flame_barrier',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 2,
  gainsBlock: true,
  base: { block: 12, damageBack: 4 },
  upgrade: (v) => { v.block += 4; v.damageBack += 2; },
  fx: (v) => [blkFx(v.block), { k: 'gain', power: 'flame_barrier', v: v.damageBack }],
  async play({ c, card }) {
    await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
    await Cmd.applyPower(c, c.playerCreature, 'flame_barrier', card.vals.damageBack!, c.playerCreature, card);
  },
});

registerCard({
  id: 'feel_no_pain',
  type: 'Power',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  base: { blockPerExhaust: 3 },
  upgrade: (v) => { v.blockPerExhaust += 1; },
  fx: (v) => [{ k: 'gain', power: 'feel_no_pain', v: v.blockPerExhaust }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'feel_no_pain', card.vals.blockPerExhaust!, c.playerCreature, card);
  },
});

registerCard({
  id: 'rage',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 0,
  base: { power: 3 },
  upgrade: (v) => { v.power += 2; },
  fx: (v) => [{ k: 'gain', power: 'rage', v: v.power }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'rage', card.vals.power!, c.playerCreature, card);
  },
});

registerCard({
  id: 'rupture',
  type: 'Power',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  base: { strength: 1 },
  upgrade: (v) => { v.strength += 1; },
  fx: (v) => [{ k: 'text', key: 'cardfx.rupture', v: v.strength }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'rupture', card.vals.strength!, c.playerCreature, card);
  },
});

registerCard({
  id: 'hemokinesis',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: 1,
  base: { damage: 15, hpLoss: 2 },
  upgrade: (v) => { v.damage += 5; },
  fx: (v) => [{ k: 'loseHp', v: v.hpLoss }, dmgFx(v.damage)],
  async play({ c, card, target }) {
    await Cmd.loseHp(c, c.playerCreature, card.vals.hpLoss!, card);
    if (!c.playerCreature.alive) return;
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
  },
});

registerCard({
  id: 'unrelenting',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: 2,
  base: { damage: 14 },
  upgrade: (v) => { v.damage += 6; },
  fx: (v) => [dmgFx(v.damage), { k: 'gain', power: 'free_attack', v: 1 }],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    await Cmd.applyPower(c, c.playerCreature, 'free_attack', 1, c.playerCreature, card);
  },
});

// ---------------------------------------------------------------------------
// Rare
// ---------------------------------------------------------------------------

registerCard({
  id: 'offering',
  type: 'Skill',
  rarity: 'Rare',
  target: 'Self',
  cost: 0,
  keywords: ['Exhaust'],
  base: { cards: 3, hpLoss: 6, energy: 2 },
  upgrade: (v) => { v.cards += 2; },
  fx: (v) => [{ k: 'loseHp', v: v.hpLoss }, { k: 'energy', v: v.energy }, { k: 'draw', v: v.cards }],
  async play({ c, card }) {
    await Cmd.loseHp(c, c.playerCreature, card.vals.hpLoss!, card);
    if (!c.playerCreature.alive) return;
    await Cmd.gainEnergy(c, card.vals.energy!);
    await Cmd.draw(c, card.vals.cards!);
  },
});

registerCard({
  id: 'impervious',
  type: 'Skill',
  rarity: 'Rare',
  target: 'Self',
  cost: 2,
  keywords: ['Exhaust'],
  gainsBlock: true,
  base: { block: 30 },
  upgrade: (v) => { v.block += 10; },
  fx: (v) => [blkFx(v.block)],
  async play({ c, card }) {
    await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
  },
});

registerCard({
  id: 'demon_form',
  type: 'Power',
  rarity: 'Rare',
  target: 'Self',
  cost: 3,
  base: { strengthPerTurn: 3 },
  upgrade: (v) => { v.strengthPerTurn += 1; },
  fx: (v) => [{ k: 'gain', power: 'demon_form', v: v.strengthPerTurn }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'demon_form', card.vals.strengthPerTurn!, c.playerCreature, card);
  },
});

registerCard({
  id: 'fiend_fire',
  type: 'Attack',
  rarity: 'Rare',
  target: 'AnyEnemy',
  cost: 2,
  keywords: ['Exhaust'],
  base: { damage: 7 },
  upgrade: (v) => { v.damage += 3; },
  fx: (v) => [{ k: 'exhaustHand' }, dmgFx(v.damage, -1)],
  async play({ c, card, target }) {
    // Exhausts every other card in hand, then hits once per exhausted card.
    const others = c.hand.filter((x: CardInst) => x !== card);
    const count = others.length;
    for (const other of others) {
      await Cmd.exhaust(c, other);
    }
    if (count > 0) {
      await Cmd.attack(c, { damage: card.vals.damage!, hits: count, attacker: c.playerCreature, card, target });
    }
  },
});

registerCard({
  id: 'barricade',
  type: 'Power',
  rarity: 'Rare',
  target: 'Self',
  cost: 3,
  upgradeCost: 2,
  upgrade: () => {},
  base: {},
  fx: () => [{ k: 'gain', power: 'barricade', v: 1 }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'barricade', 1, c.playerCreature, card);
  },
});

registerCard({
  id: 'feed',
  type: 'Attack',
  rarity: 'Rare',
  target: 'AnyEnemy',
  cost: 1,
  keywords: ['Exhaust'],
  base: { damage: 10, maxHp: 3 },
  upgrade: (v) => { v.damage += 2; v.maxHp += 1; },
  canBeGeneratedInCombat: false,
  fx: (v) => [dmgFx(v.damage), { k: 'text', key: 'cardfx.feed', v: v.maxHp }],
  async play({ c, card, target }) {
    const results = await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    const killed = results.some((hit) => hit.some((r) => r.killed));
    if (killed) await Cmd.gainMaxHp(c, c.playerCreature, card.vals.maxHp!);
  },
});

registerCard({
  id: 'juggernaut',
  type: 'Power',
  rarity: 'Rare',
  target: 'Self',
  cost: 2,
  base: { damage: 6 },
  upgrade: (v) => { v.damage += 2; },
  fx: (v) => [{ k: 'gain', power: 'juggernaut', v: v.damage }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'juggernaut', card.vals.damage!, c.playerCreature, card);
  },
});

registerCard({
  id: 'dark_embrace',
  type: 'Power',
  rarity: 'Rare',
  target: 'Self',
  cost: 2,
  upgradeCost: 1,
  upgrade: () => {},
  base: {},
  fx: () => [{ k: 'gain', power: 'dark_embrace', v: 1 }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'dark_embrace', 1, c.playerCreature, card);
  },
});

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------

registerCard({
  id: 'slimed',
  type: 'Status',
  rarity: 'Status',
  target: 'Self',
  cost: 1,
  keywords: ['Exhaust'],
  base: {},
  fx: () => [{ k: 'draw', v: 1 }],
  async play({ c }) {
    await Cmd.draw(c, 1);
  },
});

export const IRONCLAD_CARD_POOL: string[] = [
  // Basic
  'strike_ironclad', 'defend_ironclad', 'bash',
  // Common
  'anger', 'pommel_strike', 'shrug_it_off', 'twin_strike', 'iron_wave', 'thunderclap', 'headbutt',
  'sword_boomerang', 'breakthrough', 'blood_wall', 'taunt', 'tremble', 'true_grit', 'armaments',
  'body_slam', 'molten_fist', 'perfected_strike',
  // Uncommon
  'battle_trance', 'bloodletting', 'burning_pact', 'bludgeon', 'uppercut', 'whirlwind', 'flame_barrier',
  'feel_no_pain', 'rage', 'rupture', 'hemokinesis', 'unrelenting',
  // Rare
  'offering', 'impervious', 'demon_form', 'fiend_fire', 'barricade', 'feed', 'juggernaut', 'dark_embrace',
];
