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

// ---------------------------------------------------------------------------
// Curses & Neow cards
// ---------------------------------------------------------------------------

// AscendersBane: cost -1, Curse, Eternal + Unplayable + Ethereal, not upgradable.
registerCard({
  id: 'ascenders_bane',
  type: 'Curse',
  rarity: 'Curse',
  target: 'Self',
  cost: -1,
  keywords: ['Eternal', 'Unplayable', 'Ethereal'],
  base: {},
  fx: () => [],
});

// Greed: Curse granted by the Cursed Pearl relic (Eternal + Unplayable).
registerCard({
  id: 'greed',
  type: 'Curse',
  rarity: 'Curse',
  target: 'Self',
  cost: -1,
  keywords: ['Eternal', 'Unplayable'],
  base: {},
  fx: () => [],
});

// Injury: Curse granted by the Hefty Tablet relic (Unplayable).
registerCard({
  id: 'injury',
  type: 'Curse',
  rarity: 'Curse',
  target: 'Self',
  cost: -1,
  keywords: ['Unplayable'],
  base: {},
  fx: () => [],
});

// NeowsFury: 1-cost Attack (Ancient) — deal 10 damage, put up to 2 cards from discard into hand.
// Upgraded: 14 damage and up to 3 cards.
registerCard({
  id: 'neows_fury',
  type: 'Attack',
  rarity: 'Ancient',
  target: 'AnyEnemy',
  cost: 1,
  keywords: ['Exhaust'],
  base: { damage: 10, cards: 2 },
  upgrade: (v) => { v.damage += 4; v.cards += 1; },
  fx: (v) => [dmgFx(v.damage), { k: 'text', key: 'fx.discardToHand', v: v.cards }],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    const limit = Math.min(card.vals.cards ?? 0, 10 - c.hand.length);
    if (limit <= 0 || c.discardPile.length === 0) return;
    const pool = [...c.discardPile];
    for (let i = 0; i < limit && pool.length > 0; i++) {
      const chosen = await c.ui.chooseCard('discardToHand', pool);
      if (!chosen) break;
      const pi = pool.indexOf(chosen);
      if (pi >= 0) pool.splice(pi, 1);
      const di = c.discardPile.indexOf(chosen);
      if (di < 0) continue;
      c.discardPile.splice(di, 1);
      chosen.pile = 'hand';
      c.hand.push(chosen);
    }
  },
});

// ---------------------------------------------------------------------------
// Status cards generated by Act 1 enemies
// ---------------------------------------------------------------------------

registerCard({
  id: 'dazed',
  type: 'Status',
  rarity: 'Status',
  target: 'Self',
  cost: -1,
  keywords: ['Ethereal', 'Unplayable'],
  base: {},
  fx: () => [],
});

registerCard({
  id: 'wound',
  type: 'Status',
  rarity: 'Status',
  target: 'Self',
  cost: -1,
  keywords: ['Unplayable'],
  base: {},
  fx: () => [],
});

// Burn (Glory): Unplayable. At the end of your turn, if this is in your hand, take 2 damage.
registerCard({
  id: 'burn',
  type: 'Status',
  rarity: 'Status',
  target: 'Self',
  cost: -1,
  keywords: ['Unplayable'],
  base: { damage: 2 },
  fx: (v) => [dmgFx(v.damage)],
  async onTurnEndInHand(c: any, card: CardInst) {
    if (!c.playerCreature.alive) return;
    await c.damage([c.playerCreature], card.vals.damage ?? 2, VP.Unpowered | VP.Move, c.playerCreature, card);
  },
});

// Wither (Aeonglass): Unplayable. At the end of your turn, if this is in your hand, take 3 damage.
// FakeUpgrade (Aeonglass' Increasing Intensity) raises vals.damage by 3 each time.
registerCard({
  id: 'wither',
  type: 'Status',
  rarity: 'Status',
  target: 'Self',
  cost: -1,
  keywords: ['Unplayable'],
  base: { damage: 3 },
  fx: (v) => [dmgFx(v.damage)],
  async onTurnEndInHand(c: any, card: CardInst) {
    if (!c.playerCreature.alive) return;
    await c.damage([c.playerCreature], card.vals.damage ?? 3, VP.Unpowered | VP.Move, c.playerCreature, card);
  },
});

// Infection: Unplayable. At the end of your turn, if this is in your hand, take 3 damage.
registerCard({
  id: 'infection',
  type: 'Status',
  rarity: 'Status',
  target: 'Self',
  cost: -1,
  keywords: ['Unplayable'],
  base: { damage: 3 },
  fx: (v) => [dmgFx(v.damage)],
  async onTurnEndInHand(c: any, card: CardInst) {
    if (!c.playerCreature.alive) return;
    await c.damage([c.playerCreature], card.vals.damage ?? 3, VP.Unpowered | VP.Move, c.playerCreature, card);
  },
});

// Beckon: Status (1-cost, playable for nothing). At end of turn in hand, lose 6 HP (unblockable).
registerCard({
  id: 'beckon',
  type: 'Status',
  rarity: 'Status',
  target: 'Self',
  cost: 1,
  base: { hpLoss: 6, damage: 6 },
  fx: (v) => [{ k: 'text', key: 'cardfx.beckon', v: v.hpLoss ?? 6 }],
  async play() {
    /* playing the card removes it from hand for 1 Energy */
  },
  async onTurnEndInHand(c: any, card: CardInst) {
    if (!c.playerCreature.alive) return;
    await c.damage([c.playerCreature], card.vals.hpLoss ?? 6, VP.Unblockable | VP.Unpowered | VP.Move, c.playerCreature, card);
  },
});

// Toxic: Status (1-cost, Exhaust). At the end of your turn in hand, take 5 damage.
registerCard({
  id: 'toxic',
  type: 'Status',
  rarity: 'Status',
  target: 'Self',
  cost: 1,
  keywords: ['Exhaust'],
  base: { damage: 5 },
  fx: (v) => [dmgFx(v.damage)],
  async onTurnEndInHand(c: any, card: CardInst) {
    if (!c.playerCreature.alive) return;
    await c.damage([c.playerCreature], card.vals.damage ?? 5, VP.Unpowered | VP.Move, c.playerCreature, card);
  },
});

// Frantic Escape: Status (1-cost). Playing it delays the Sandpit by 1 and raises its cost by 1 for the combat.
registerCard({
  id: 'frantic_escape',
  type: 'Status',
  rarity: 'Status',
  target: 'Self',
  cost: 1,
  base: {},
  fx: () => [],
  async play({ c, card }) {
    for (const e of c.enemies) {
      const sp = e.getPower('sandpit');
      if (sp && sp.data?.target === c.playerCreature) sp.amount += 1;
    }
    card.costModCombat = (card.costModCombat ?? 0) + 1;
  },
});

// ---------------------------------------------------------------------------
// Ironclad full pool — remaining cards (sts2-sim v0.115.0 / official v0.111.1 text)
// ---------------------------------------------------------------------------

// --- Aggression: 1-cost Rare Power. At the start of your turn put a random Attack from
// your Discard Pile into your Hand and Upgrade it. Upgraded: Innate.
registerCard({
  id: 'aggression',
  type: 'Power',
  rarity: 'Rare',
  target: 'Self',
  cost: 1,
  upgradeAddKeywords: ['Innate'],
  base: {},
  upgrade: () => {},
  fx: () => [{ k: 'gain', power: 'aggression', v: 1 }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'aggression', 1, c.playerCreature, card);
  },
});

// --- Ashen Strike: 1-cost Uncommon Attack (Strike). 6 damage + 3(4) per card in Exhaust Pile.
registerCard({
  id: 'ashen_strike',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: 1,
  tags: ['Strike'],
  base: { damage: 6, extraDamage: 3 },
  upgrade: (v) => { v.extraDamage += 1; },
  fx: (v) => [dmgFx(v.damage), { k: 'text', key: 'cardfx.ashenStrike', v: v.extraDamage }],
  async play({ c, card, target }) {
    const dmg = card.vals.damage! + card.vals.extraDamage! * c.exhaustPile.length;
    await Cmd.attack(c, { damage: dmg, attacker: c.playerCreature, card, target });
  },
});

// --- Blaze: 2-cost Uncommon Skill (multiplayer only). Give another player 5(7) Strength.
registerCard({
  id: 'blaze',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'AnyAlly',
  cost: 2,
  multiplayerOnly: true,
  base: { strength: 5 },
  upgrade: (v) => { v.strength += 2; },
  fx: (v) => [{ k: 'gain', power: 'strength', v: v.strength }],
  async play({ c, card, target }) {
    if (target) await Cmd.applyPower(c, target, 'strength', card.vals.strength!, c.playerCreature, card);
  },
});

// --- Brand: 0-cost Rare Skill. Lose 1 HP, Exhaust 1 card from your Hand, gain 1(2) Strength.
registerCard({
  id: 'brand',
  type: 'Skill',
  rarity: 'Rare',
  target: 'Self',
  cost: 0,
  base: { hpLoss: 1, strength: 1 },
  upgrade: (v) => { v.strength += 1; },
  fx: (v) => [{ k: 'loseHp', v: v.hpLoss }, { k: 'gain', power: 'strength', v: v.strength }],
  async play({ c, card }) {
    await Cmd.loseHp(c, c.playerCreature, card.vals.hpLoss!, card);
    if (!c.playerCreature.alive) return;
    if (c.hand.length > 0) {
      const chosen = await c.ui.chooseCard('exhaust', c.hand);
      if (chosen) await Cmd.exhaust(c, chosen);
    }
    await Cmd.applyPower(c, c.playerCreature, 'strength', card.vals.strength!, c.playerCreature, card);
  },
});

// --- Break: 1-cost Ancient Attack. 20(30) damage, apply 5(7) Vulnerable.
registerCard({
  id: 'break',
  type: 'Attack',
  rarity: 'Ancient',
  target: 'AnyEnemy',
  cost: 1,
  base: { damage: 20, vulnerable: 5 },
  upgrade: (v) => { v.damage += 10; v.vulnerable += 2; },
  fx: (v) => [dmgFx(v.damage), applyFx('vulnerable', v.vulnerable)],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    if (target) await Cmd.applyPower(c, target, 'vulnerable', card.vals.vulnerable!, c.playerCreature, card);
  },
});

// --- Bully: 0-cost Uncommon Attack. 4 damage + 2(3) per Vulnerable on the enemy.
registerCard({
  id: 'bully',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: 0,
  base: { damage: 4, extraDamage: 2 },
  upgrade: (v) => { v.extraDamage += 1; },
  fx: (v) => [dmgFx(v.damage), { k: 'text', key: 'cardfx.bully', v: v.extraDamage }],
  async play({ c, card, target }) {
    const vuln = target ? target.powerAmount('vulnerable') : 0;
    const dmg = card.vals.damage! + card.vals.extraDamage! * vuln;
    await Cmd.attack(c, { damage: dmg, attacker: c.playerCreature, card, target });
  },
});

// --- Cascade: X-cost Rare Skill. Play the top X (+1 if upgraded) cards of your Draw Pile.
registerCard({
  id: 'cascade',
  type: 'Skill',
  rarity: 'Rare',
  target: 'Self',
  cost: -1,
  base: {},
  upgrade: () => {},
  fx: () => [],
  async play({ c, card, xValue }) {
    const count = xValue + (card.upgraded ? 1 : 0);
    if (count > 0) await c.autoPlayTopOfDraw(count);
  },
});

// --- Cinder: 2-cost Common Attack. 18(24) damage, Exhaust a random card in your Hand.
registerCard({
  id: 'cinder',
  type: 'Attack',
  rarity: 'Common',
  target: 'AnyEnemy',
  cost: 2,
  base: { damage: 18 },
  upgrade: (v) => { v.damage += 6; },
  fx: (v) => [dmgFx(v.damage), { k: 'exhaustRandom', v: 1 }],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    if (c.hand.length === 0) return;
    const selected = c.rngs.combatCardSelection.nextItem([...c.hand]);
    if (selected) await Cmd.exhaust(c, selected);
  },
});

// --- Colossus: 1-cost Uncommon Skill. Gain 4(7) Block. Take 50% less damage from
// Vulnerable enemies this turn.
registerCard({
  id: 'colossus',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  gainsBlock: true,
  base: { block: 4 },
  upgrade: (v) => { v.block += 3; },
  fx: (v) => [blkFx(v.block), { k: 'gain', power: 'colossus', v: 1 }],
  async play({ c, card }) {
    await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
    await Cmd.applyPower(c, c.playerCreature, 'colossus', 1, c.playerCreature, card);
  },
});

// --- Conflagration: 1-cost Rare Attack. Deal 2 damage to ALL enemies 4(5) times.
registerCard({
  id: 'conflagration',
  type: 'Attack',
  rarity: 'Rare',
  target: 'AllEnemies',
  cost: 1,
  base: { damage: 2, repeat: 4 },
  upgrade: (v) => { v.repeat += 1; },
  fx: (v) => [dmgFx(v.damage, v.repeat, true)],
  async play({ c, card }) {
    await Cmd.attack(c, { damage: card.vals.damage!, hits: card.vals.repeat!, attacker: c.playerCreature, card, all: true });
  },
});

// --- Corruption: 3-cost Ancient Power (upgrade: 2). Skills cost 0 and Exhaust when played.
registerCard({
  id: 'corruption',
  type: 'Power',
  rarity: 'Ancient',
  target: 'Self',
  cost: 3,
  upgradeCost: 2,
  upgrade: () => {},
  base: {},
  fx: () => [{ k: 'gain', power: 'corruption', v: 1 }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'corruption', 1, c.playerCreature, card);
  },
});

// --- Crimson Mantle: 1-cost Rare Power. At the start of your turn lose 1 HP and gain 7(10) Block.
registerCard({
  id: 'crimson_mantle',
  type: 'Power',
  rarity: 'Rare',
  target: 'Self',
  cost: 1,
  base: { block: 7 },
  upgrade: (v) => { v.block += 3; },
  fx: (v) => [{ k: 'gain', power: 'crimson_mantle', v: v.block }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'crimson_mantle', card.vals.block!, c.playerCreature, card);
  },
});

// --- Cruelty: 1-cost Uncommon Power. Vulnerable enemies take 25(50)% more damage.
registerCard({
  id: 'cruelty',
  type: 'Power',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  base: { bonus: 25 },
  upgrade: (v) => { v.bonus += 25; },
  fx: (v) => [{ k: 'gain', power: 'cruelty', v: v.bonus }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'cruelty', card.vals.bonus!, c.playerCreature, card);
  },
});

// --- Demonic Shield: 0-cost Uncommon Skill (multiplayer only). Lose 1 HP, give another
// player Block equal to your Block. Exhaust (upgrade removes Exhaust).
registerCard({
  id: 'demonic_shield',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'AnyAlly',
  cost: 0,
  keywords: ['Exhaust'],
  upgradeRemoveKeywords: ['Exhaust'],
  multiplayerOnly: true,
  gainsBlock: true,
  base: { hpLoss: 1 },
  upgrade: () => {},
  fx: (v) => [{ k: 'loseHp', v: v.hpLoss }],
  async play({ c, card, target }) {
    await Cmd.loseHp(c, c.playerCreature, card.vals.hpLoss!, card);
    if (!c.playerCreature.alive) return;
    if (target && target !== c.playerCreature) {
      await Cmd.gainBlock(c, target, c.playerCreature.block, M, card);
    }
  },
});

// --- Dismantle: 1-cost Uncommon Attack. 8(10) damage; hits twice if the enemy is Vulnerable.
registerCard({
  id: 'dismantle',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: 1,
  base: { damage: 8 },
  upgrade: (v) => { v.damage += 2; },
  fx: (v, up) => [dmgFx(v.damage), { k: 'text', key: 'cardfx.dismantle' }],
  async play({ c, card, target }) {
    const hits = target && target.powerAmount('vulnerable') > 0 ? 2 : 1;
    await Cmd.attack(c, { damage: card.vals.damage!, hits, attacker: c.playerCreature, card, target });
  },
});

// --- Dominate: 1-cost Rare Skill, Exhaust. Apply 1(2) Vulnerable; gain Strength equal to
// the enemy's Vulnerable.
registerCard({
  id: 'dominate',
  type: 'Skill',
  rarity: 'Rare',
  target: 'AnyEnemy',
  cost: 1,
  keywords: ['Exhaust'],
  base: { vulnerable: 1 },
  upgrade: (v) => { v.vulnerable += 1; },
  fx: (v) => [applyFx('vulnerable', v.vulnerable), { k: 'gain', power: 'strength', v: v.vulnerable }],
  async play({ c, card, target }) {
    if (!target) return;
    await Cmd.applyPower(c, target, 'vulnerable', card.vals.vulnerable!, c.playerCreature, card);
    const total = target.powerAmount('vulnerable');
    if (total > 0) await Cmd.applyPower(c, c.playerCreature, 'strength', total, c.playerCreature, card);
  },
});

// --- Drum of Battle: 1-cost Uncommon Skill. Draw 2 cards. When Exhausted, gain 2(3) Energy.
registerCard({
  id: 'drum_of_battle',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  base: { cards: 2, energy: 2 },
  upgrade: (v) => { v.energy += 1; },
  fx: (v) => [{ k: 'draw', v: v.cards }, { k: 'energy', v: v.energy }],
  async play({ c, card }) {
    await Cmd.draw(c, card.vals.cards!);
  },
  async onExhaust(c, card) {
    await Cmd.gainEnergy(c, card.vals.energy!);
  },
});

// --- Evil Eye: 1-cost Uncommon Skill. Gain 8(11) Block; gain it again if you Exhausted a card this turn.
registerCard({
  id: 'evil_eye',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  gainsBlock: true,
  base: { block: 8 },
  upgrade: (v) => { v.block += 3; },
  fx: (v, up) => [blkFx(v.block)],
  async play({ c, card }) {
    const gains = c.cardsExhaustedThisTurn > 0 ? 2 : 1;
    for (let i = 0; i < gains; i++) {
      await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
    }
  },
});

// --- Expect a Fight (v0.111.1): 3-cost Uncommon Skill. Gain 15(16) Block + 5(8) per Strength.
registerCard({
  id: 'expect_a_fight',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 3,
  gainsBlock: true,
  base: { block: 15, perStrength: 5 },
  upgrade: (v) => { v.block += 1; v.perStrength += 3; },
  fx: (v) => [blkFx(v.block), { k: 'text', key: 'cardfx.expectAFight', v: v.perStrength }],
  async play({ c, card }) {
    const strength = c.playerCreature.powerAmount('strength');
    const amount = Math.max(0, card.vals.block! + card.vals.perStrength! * strength);
    await Cmd.gainBlock(c, c.playerCreature, amount, M, card);
  },
});

// --- Fight Me!: 2-cost Uncommon Attack. 5(6) damage twice. Gain 3(4) Strength; enemy gains 1 Strength.
registerCard({
  id: 'fight_me',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: 2,
  base: { damage: 5, strength: 3 },
  upgrade: (v) => { v.damage += 1; v.strength += 1; },
  fx: (v) => [dmgFx(v.damage, 2), { k: 'gain', power: 'strength', v: v.strength }],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, hits: 2, attacker: c.playerCreature, card, target });
    await Cmd.applyPower(c, c.playerCreature, 'strength', card.vals.strength!, c.playerCreature, card);
    if (target) await Cmd.applyPower(c, target, 'strength', 1, c.playerCreature, card);
  },
});

// --- Forgotten Ritual: 1-cost Uncommon Skill, Exhaust. If you Exhausted a card this turn,
// gain 3(4) Energy.
registerCard({
  id: 'forgotten_ritual',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  keywords: ['Exhaust'],
  base: { energy: 3 },
  upgrade: (v) => { v.energy += 1; },
  fx: (v) => [{ k: 'energy', v: v.energy }],
  async play({ c, card }) {
    if (c.cardsExhaustedThisTurn > 0) await Cmd.gainEnergy(c, card.vals.energy!);
  },
});

// --- Havoc: 1-cost Common Skill (upgrade: 0). Play the top card of your Draw Pile and Exhaust it.
registerCard({
  id: 'havoc',
  type: 'Skill',
  rarity: 'Common',
  target: 'Self',
  cost: 1,
  upgradeCost: 0,
  base: {},
  upgrade: () => {},
  fx: () => [],
  async play({ c }) {
    await c.autoPlayTopOfDraw(1, true);
  },
});

// --- Hellraiser: 2-cost Rare Power (upgrade: 1). Whenever you draw a Strike card, play it
// against a random enemy.
registerCard({
  id: 'hellraiser',
  type: 'Power',
  rarity: 'Rare',
  target: 'Self',
  cost: 2,
  upgradeCost: 1,
  base: {},
  upgrade: () => {},
  fx: () => [{ k: 'gain', power: 'hellraiser', v: 1 }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'hellraiser', 1, c.playerCreature, card);
  },
});

// --- Howl from Beyond: 3-cost Uncommon Attack (ALL enemies). 18(24) damage. At the end of your
// turn, if this is in your Exhaust Pile, play it.
registerCard({
  id: 'howl_from_beyond',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AllEnemies',
  cost: 3,
  base: { damage: 18 },
  upgrade: (v) => { v.damage += 6; },
  fx: (v) => [dmgFx(v.damage, 1, true)],
  async play({ c, card }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, all: true });
  },
  async onAutoPostPlay(c, card) {
    if (card.pile === 'exhaust') await c.autoPlayCard(card);
  },
});

// --- Infernal Blade: 1-cost Uncommon Skill (upgrade: 0), Exhaust. Add a random Attack into your
// Hand. It's free to play this turn.
registerCard({
  id: 'infernal_blade',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  upgradeCost: 0,
  keywords: ['Exhaust'],
  base: {},
  upgrade: () => {},
  fx: () => [],
  async play({ c }) {
    const generated = c.generateRandomCombatCard((d) => d.type === 'Attack');
    if (!generated) return;
    generated.freeThisTurn = true;
    c.addGeneratedCardToHand(generated);
  },
});

// --- Inferno: 1-cost Uncommon Power. At the start of your turn lose 1 HP. Whenever you lose HP
// on your turn, deal 6(9) damage to ALL enemies.
registerCard({
  id: 'inferno',
  type: 'Power',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  base: { damage: 6 },
  upgrade: (v) => { v.damage += 3; },
  fx: (v) => [{ k: 'gain', power: 'inferno', v: v.damage }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'inferno', card.vals.damage!, c.playerCreature, card);
  },
});

// --- Inflame: 1-cost Uncommon Power. Gain 2(3) Strength.
registerCard({
  id: 'inflame',
  type: 'Power',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  base: { strength: 2 },
  upgrade: (v) => { v.strength += 1; },
  fx: (v) => [{ k: 'gain', power: 'strength', v: v.strength }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'strength', card.vals.strength!, c.playerCreature, card);
  },
});

// --- Juggling: 1-cost Uncommon Power (upgrade: Innate). Add a copy of the third Attack you play
// each turn into your Hand.
registerCard({
  id: 'juggling',
  type: 'Power',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  upgradeAddKeywords: ['Innate'],
  base: {},
  upgrade: () => {},
  fx: () => [{ k: 'gain', power: 'juggling', v: 1 }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'juggling', 1, c.playerCreature, card);
  },
});

// --- Mangle: 3-cost Rare Attack. 20(26) damage. Enemy loses 10(15) Strength this turn.
registerCard({
  id: 'mangle',
  type: 'Attack',
  rarity: 'Rare',
  target: 'AnyEnemy',
  cost: 3,
  base: { damage: 20, strengthLoss: 10 },
  upgrade: (v) => { v.damage += 6; v.strengthLoss += 5; },
  fx: (v) => [dmgFx(v.damage), { k: 'apply', power: 'mangle', v: v.strengthLoss }],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    if (target) await Cmd.applyPower(c, target, 'mangle', card.vals.strengthLoss!, c.playerCreature, card);
  },
});

// --- Midnight: 12-cost Rare Attack (multiplayer only). 60(72) damage. Costs 1 less for each
// card Exhausted this combat.
registerCard({
  id: 'midnight',
  type: 'Attack',
  rarity: 'Rare',
  target: 'AnyEnemy',
  cost: 12,
  multiplayerOnly: true,
  base: { damage: 60 },
  upgrade: (v) => { v.damage += 12; },
  fx: (v) => [dmgFx(v.damage)],
  costFor: ({ c, card, cost }) => Math.max(0, cost - c.cardsExhaustedThisCombat),
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
  },
});

// --- Not Yet: 2-cost Rare Skill, Exhaust. Heal 10(13) HP. Cannot be generated in combat.
registerCard({
  id: 'not_yet',
  type: 'Skill',
  rarity: 'Rare',
  target: 'Self',
  cost: 2,
  keywords: ['Exhaust'],
  canBeGeneratedInCombat: false,
  base: { heal: 10 },
  upgrade: (v) => { v.heal += 3; },
  fx: (v) => [{ k: 'heal', v: v.heal }],
  async play({ c, card }) {
    await Cmd.heal(c, c.playerCreature, card.vals.heal!);
  },
});

// --- One-Two Punch: 1-cost Rare Skill. This turn, your next 1(2) Attack(s) are played an extra time.
registerCard({
  id: 'one_two_punch',
  type: 'Skill',
  rarity: 'Rare',
  target: 'Self',
  cost: 1,
  base: { attacks: 1 },
  upgrade: (v) => { v.attacks += 1; },
  fx: (v) => [{ k: 'gain', power: 'one_two_punch', v: v.attacks }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'one_two_punch', card.vals.attacks!, c.playerCreature, card);
  },
});

// --- Outrage: 0-cost Uncommon Attack (multiplayer only). 9(13) damage; add a copy of this card
// into everyone's Discard Pile.
registerCard({
  id: 'outrage',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: 0,
  multiplayerOnly: true,
  base: { damage: 9 },
  upgrade: (v) => { v.damage += 4; },
  fx: (v) => [dmgFx(v.damage)],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
  },
});

// --- Pact's End: 0-cost Rare Attack (ALL enemies). If you have 3 or more cards in your Exhaust
// Pile, deal 18(24) damage to ALL enemies.
registerCard({
  id: 'pacts_end',
  type: 'Attack',
  rarity: 'Rare',
  target: 'AllEnemies',
  cost: 0,
  base: { damage: 18, cards: 3 },
  upgrade: (v) => { v.damage += 6; },
  fx: (v) => [dmgFx(v.damage, 1, true)],
  async play({ c, card }) {
    if (c.exhaustPile.length < card.vals.cards!) return;
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, all: true });
  },
});

// --- Pillage: 1-cost Uncommon Attack. 6(9) damage. Draw cards until you draw a non-Attack card.
registerCard({
  id: 'pillage',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: 1,
  base: { damage: 6 },
  upgrade: (v) => { v.damage += 3; },
  fx: (v) => [dmgFx(v.damage)],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    for (let guard = 0; guard < 50; guard++) {
      const drawn = await Cmd.draw(c, 1);
      const first = drawn[0];
      if (!first) break;
      if (getCardDef(first.defId).type !== 'Attack') break;
      if (c.hand.length >= 10) break;
    }
  },
});

// --- Primal Force: 0-cost Rare Skill. Transform all Attacks in your Hand into Giant Rocks
// (Upgraded Primal Force creates Giant Rock+).
registerCard({
  id: 'primal_force',
  type: 'Skill',
  rarity: 'Rare',
  target: 'Self',
  cost: 0,
  base: {},
  upgrade: () => {},
  fx: () => [],
  async play({ c, card }) {
    for (const held of [...c.hand]) {
      if (getCardDef(held.defId).type !== 'Attack') continue;
      const rock = makeCard('giant_rock', card.upgraded);
      held.defId = rock.defId;
      held.upgraded = rock.upgraded;
      held.vals = rock.vals;
      held.cost = rock.cost;
      held.runtime = {};
    }
  },
});

// --- Giant Rock: 1-cost Token Attack. 20(24) damage (Primal Force).
registerCard({
  id: 'giant_rock',
  type: 'Attack',
  rarity: 'Special',
  target: 'AnyEnemy',
  cost: 1,
  base: { damage: 20 },
  upgrade: (v) => { v.damage += 4; },
  fx: (v) => [dmgFx(v.damage)],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
  },
});

// --- Pyre: 2-cost Rare Power. Gain 1(2) Energy at the start of each turn.
registerCard({
  id: 'pyre',
  type: 'Power',
  rarity: 'Rare',
  target: 'Self',
  cost: 2,
  base: { energy: 1 },
  upgrade: (v) => { v.energy += 1; },
  fx: (v) => [{ k: 'gain', power: 'pyre', v: v.energy }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'pyre', card.vals.energy!, c.playerCreature, card);
  },
});

// --- Rampage: 1-cost Uncommon Attack. 10 damage. Increase this card's damage by 5(10) this combat.
registerCard({
  id: 'rampage',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: 1,
  base: { damage: 10, increase: 5 },
  upgrade: (v) => { v.increase += 5; },
  fx: (v) => [dmgFx(v.damage), { k: 'text', key: 'cardfx.rampage', v: v.increase }],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    card.vals.damage = (card.vals.damage ?? 0) + (card.vals.increase ?? 0);
  },
});

// --- Second Wind: 1-cost Uncommon Skill. Exhaust all non-Attack cards in your Hand. Gain 5(7)
// Block for each card Exhausted.
registerCard({
  id: 'second_wind',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  gainsBlock: true,
  base: { block: 5 },
  upgrade: (v) => { v.block += 2; },
  fx: (v) => [blkFx(v.block)],
  async play({ c, card }) {
    const targets = c.hand.filter((x) => getCardDef(x.defId).type !== 'Attack');
    for (const x of targets) {
      if (!c.hand.includes(x)) continue;
      await Cmd.exhaust(c, x);
      await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
    }
  },
});

// --- Setup Strike: 1-cost Common Attack (Strike). 7(9) damage. Gain 3(4) Strength this turn.
registerCard({
  id: 'setup_strike',
  type: 'Attack',
  rarity: 'Common',
  target: 'AnyEnemy',
  cost: 1,
  tags: ['Strike'],
  base: { damage: 7, strength: 3 },
  upgrade: (v) => { v.damage += 2; v.strength += 1; },
  fx: (v) => [dmgFx(v.damage), { k: 'gain', power: 'setup_strike', v: v.strength }],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    await Cmd.applyPower(c, c.playerCreature, 'setup_strike', card.vals.strength!, c.playerCreature, card);
  },
});

// --- Spite: 0-cost Uncommon Attack. 5 damage. If you lost HP this turn, hits 2(3) times.
registerCard({
  id: 'spite',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: 0,
  base: { damage: 5, repeat: 2 },
  upgrade: (v) => { v.repeat += 1; },
  fx: (v) => [dmgFx(v.damage, v.repeat)],
  async play({ c, card, target }) {
    const hits = c.playerLostHpThisTurn() ? card.vals.repeat! : 1;
    await Cmd.attack(c, { damage: card.vals.damage!, hits, attacker: c.playerCreature, card, target });
  },
});

// --- Stampede: 2-cost Uncommon Power (upgrade: 1). At the end of your turn, a random Attack in
// your Hand is played against a random enemy.
registerCard({
  id: 'stampede',
  type: 'Power',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 2,
  upgradeCost: 1,
  base: { power: 1 },
  upgrade: () => {},
  fx: (v) => [{ k: 'gain', power: 'stampede', v: v.power }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'stampede', card.vals.power!, c.playerCreature, card);
  },
});

// --- Stoke: 1-cost Rare Skill. Exhaust your Hand. Add 1 random card into your Hand for each
// card Exhausted (Upgraded Stoke adds Upgraded cards).
registerCard({
  id: 'stoke',
  type: 'Skill',
  rarity: 'Rare',
  target: 'Self',
  cost: 1,
  base: {},
  upgrade: () => {},
  fx: () => [],
  async play({ c, card }) {
    const hand = [...c.hand];
    for (const x of hand) {
      if (!c.hand.includes(x)) continue;
      await Cmd.exhaust(c, x);
    }
    for (let i = 0; i < hand.length; i++) {
      const generated = c.generateRandomCombatCard(() => true, card.upgraded);
      if (generated) c.addGeneratedCardToHand(generated);
    }
  },
});

// --- Stomp: 3-cost Uncommon Attack (ALL enemies). 12(15) damage. Costs 1 less for each Attack
// played this turn.
registerCard({
  id: 'stomp',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AllEnemies',
  cost: 3,
  base: { damage: 12 },
  upgrade: (v) => { v.damage += 3; },
  fx: (v) => [dmgFx(v.damage, 1, true)],
  costFor: ({ c, cost }) => Math.max(0, cost - c.attacksPlayedThisTurn),
  async play({ c, card }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, all: true });
  },
});

// --- Stone Armor: 1-cost Uncommon Power. Gain 4(6) Plating.
registerCard({
  id: 'stone_armor',
  type: 'Power',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  base: { plating: 4 },
  upgrade: (v) => { v.plating += 2; },
  fx: (v) => [{ k: 'gain', power: 'plating', v: v.plating }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'plating', card.vals.plating!, c.playerCreature, card);
  },
});

// --- Tank: 1-cost Rare Power (multiplayer only; upgrade: 0). Take 50% more damage from enemies;
// allies take 50% less damage from enemies.
registerCard({
  id: 'tank',
  type: 'Power',
  rarity: 'Rare',
  target: 'Self',
  cost: 1,
  upgradeCost: 0,
  multiplayerOnly: true,
  base: {},
  upgrade: () => {},
  fx: () => [{ k: 'gain', power: 'tank', v: 1 }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'tank', 1, c.playerCreature, card);
  },
});

// --- Tear Asunder: 2-cost Rare Attack. 5(7) damage. Hits an additional time for each time you
// lost HP this combat.
registerCard({
  id: 'tear_asunder',
  type: 'Attack',
  rarity: 'Rare',
  target: 'AnyEnemy',
  cost: 2,
  base: { damage: 5 },
  upgrade: (v) => { v.damage += 2; },
  fx: (v) => [dmgFx(v.damage, 2)],
  async play({ c, card, target }) {
    const hits = 1 + c.playerHpLossCountThisCombat();
    await Cmd.attack(c, { damage: card.vals.damage!, hits, attacker: c.playerCreature, card, target });
  },
});

// --- Thrash: 1-cost Rare Attack. 4(6) damage twice. Exhaust a random Attack in your Hand and add
// its damage to this card.
registerCard({
  id: 'thrash',
  type: 'Attack',
  rarity: 'Rare',
  target: 'AnyEnemy',
  cost: 1,
  base: { damage: 4 },
  upgrade: (v) => { v.damage += 2; },
  fx: (v) => [dmgFx(v.damage, 2)],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, hits: 2, attacker: c.playerCreature, card, target });
    const attacks = c.hand.filter((x) => getCardDef(x.defId).type === 'Attack');
    if (attacks.length === 0) return;
    const selected = c.rngs.combatCardSelection.nextItem(attacks);
    if (!selected) return;
    const add = selected.vals.damage ?? 0;
    card.vals.damage = (card.vals.damage ?? 0) + add;
    await Cmd.exhaust(c, selected);
  },
});

// --- Unmovable: 2-cost Rare Power (upgrade: 1). The first time you gain Block from a card each
// turn, double the amount gained.
registerCard({
  id: 'unmovable',
  type: 'Power',
  rarity: 'Rare',
  target: 'Self',
  cost: 2,
  upgradeCost: 1,
  base: {},
  upgrade: () => {},
  fx: () => [{ k: 'gain', power: 'unmovable', v: 1 }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'unmovable', 1, c.playerCreature, card);
  },
});

// --- Vicious: 1-cost Uncommon Power. Whenever you apply Vulnerable, draw 1(2) card(s).
registerCard({
  id: 'vicious',
  type: 'Power',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  base: { cards: 1 },
  upgrade: (v) => { v.cards += 1; },
  fx: (v) => [{ k: 'gain', power: 'vicious', v: v.cards }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'vicious', card.vals.cards!, c.playerCreature, card);
  },
});

export const CURSE_CARD_POOL: string[] = ['ascenders_bane', 'greed', 'injury'];

/** Full Ironclad pool in sts2-sim IroncladCardPool order; multiplayer-only cards
 *  (Blaze, Demonic Shield, Midnight, Outrage, Tank) are kept out of single-player pools. */
export const IRONCLAD_CARD_POOL: string[] = [
  // Basic
  'strike_ironclad', 'defend_ironclad', 'bash',
  // Common
  'anger', 'armaments', 'blood_wall', 'body_slam', 'breakthrough', 'cinder', 'havoc', 'headbutt',
  'iron_wave', 'molten_fist', 'perfected_strike', 'pillage', 'pommel_strike', 'setup_strike',
  'shrug_it_off', 'sword_boomerang', 'taunt', 'thunderclap', 'tremble', 'true_grit', 'twin_strike',
  // Uncommon
  'ashen_strike', 'battle_trance', 'bloodletting', 'bludgeon', 'bully', 'burning_pact', 'colossus',
  'cruelty', 'dismantle', 'drum_of_battle', 'evil_eye', 'expect_a_fight', 'feel_no_pain', 'fight_me',
  'flame_barrier', 'forgotten_ritual', 'hemokinesis', 'howl_from_beyond', 'infernal_blade', 'inferno',
  'inflame', 'juggling', 'rage', 'rampage', 'rupture', 'second_wind', 'spite', 'stampede', 'stomp',
  'stone_armor', 'unrelenting', 'uppercut', 'vicious', 'whirlwind',
  // Rare
  'aggression', 'barricade', 'brand', 'cascade', 'conflagration', 'crimson_mantle', 'dark_embrace',
  'demon_form', 'dominate', 'feed', 'fiend_fire', 'hellraiser', 'impervious', 'juggernaut', 'mangle',
  'not_yet', 'offering', 'one_two_punch', 'pacts_end', 'primal_force', 'pyre', 'stoke', 'tear_asunder',
  'thrash', 'unmovable',
  // Ancient
  'break', 'corruption',
];

/** Multiplayer-only card ids (never in single-player rewards / generation / transforms). */
export const MULTIPLAYER_CARD_IDS: string[] = ['blaze', 'demonic_shield', 'midnight', 'outrage', 'tank'];

// ---------------------------------------------------------------------------
// Event / Quest cards (Models/Events: LuminousChoir, UnrestSite, Wellspring,
// WoodCarvings, ByrdonisNest). Event cards never enter random reward pools.
// ---------------------------------------------------------------------------

// SporeMind: 1-cost Exhaust curse added by Luminous Choir.
registerCard({
  id: 'spore_mind',
  type: 'Curse',
  rarity: 'Curse',
  target: 'Self',
  cost: 1,
  keywords: ['Exhaust'],
  base: {},
  fx: () => [],
});

// PoorSleep: Unplayable + Retain curse added by Unrest Site.
registerCard({
  id: 'poor_sleep',
  type: 'Curse',
  rarity: 'Curse',
  target: 'Self',
  cost: -1,
  keywords: ['Unplayable', 'Retain'],
  base: {},
  fx: () => [],
});

// Guilty: Unplayable curse added by Wellspring; removed from the deck after 5 combats.
registerCard({
  id: 'guilty',
  type: 'Curse',
  rarity: 'Curse',
  target: 'Self',
  cost: -1,
  keywords: ['Unplayable'],
  base: {},
  fx: () => [],
  afterCombatEndInDeck(run, card) {
    const done = (card.runtime!.combats ?? 0) + 1;
    card.runtime!.combats = done;
    if (done >= 5) run.removeCardFromDeck(card);
  },
});

// Peck: 1-cost Attack, deal 2 damage 3 times (upgraded: 4 times). Event rarity.
registerCard({
  id: 'peck',
  type: 'Attack',
  rarity: 'Event',
  target: 'AnyEnemy',
  cost: 1,
  base: { damage: 2, repeat: 3 },
  upgrade: (v) => { v.repeat += 1; },
  fx: (v) => [dmgFx(v.damage, v.repeat)],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, hits: card.vals.repeat!, attacker: c.playerCreature, card, target });
  },
});

// ToricToughness: 2-cost Skill, gain 5 (7) Block; gain the stored Block at the start of the
// next 2 turns (ToricToughnessPower).
registerCard({
  id: 'toric_toughness',
  type: 'Skill',
  rarity: 'Event',
  target: 'Self',
  cost: 2,
  gainsBlock: true,
  base: { block: 5, turns: 2 },
  upgrade: (v) => { v.block = 7; },
  fx: (v) => [blkFx(v.block), { k: 'text', key: 'cardfx.toricToughness', v: v.turns }],
  async play({ c, card }) {
    const actual = await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
    await Cmd.applyPower(c, c.playerCreature, 'toric_toughness', card.vals.turns!, c.playerCreature, card);
    const pw = c.playerCreature.powers.find((p: any) => p.defId === 'toric_toughness');
    if (pw) {
      pw.data = pw.data ?? {};
      pw.data.stored = (pw.data.stored ?? 0) + actual;
    }
  },
});

// ByrdonisEgg: unplayable Quest card; can be hatched at a Rest Site.
registerCard({
  id: 'byrdonis_egg',
  type: 'Quest',
  rarity: 'Quest',
  target: 'Self',
  cost: -1,
  keywords: ['Unplayable'],
  base: {},
  fx: () => [],
});

// ByrdSwoop: 0-cost Attack, deal 14 damage (upgraded: 18). Granted by hatching the egg.
registerCard({
  id: 'byrd_swoop',
  type: 'Attack',
  rarity: 'Event',
  target: 'AnyEnemy',
  cost: 0,
  base: { damage: 14 },
  upgrade: (v) => { v.damage += 4; },
  fx: (v) => [dmgFx(v.damage)],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
  },
});

// ---------------------------------------------------------------------------
// Ancient cards (Orobas / Pael / Tezcatara / Nonupeipe / Tanx / Vakuu / Darv)
// Ported from Models/Cards/{Relax,Luminesce,BrightestFlame,Apotheosis,Maul,Whistle,Wish,
// Apparition,Suppress,Protector,MeteorShower,Quadcast,DivineShot,Enthralled,Folly,
// CurseOfTheBell,Soot}.cs
// ---------------------------------------------------------------------------

// Relax: 3-cost Ancient Skill, Exhaust. Gain 16 (18) Block; next turn draw 2 (3) cards and gain 2 (3) Energy.
registerCard({
  id: 'relax',
  type: 'Skill',
  rarity: 'Ancient',
  target: 'Self',
  cost: 3,
  keywords: ['Exhaust'],
  gainsBlock: true,
  base: { block: 16, cards: 2, energy: 2 },
  upgrade: (v) => { v.block = 18; v.cards = 3; v.energy = 3; },
  fx: (v) => [blkFx(v.block), { k: 'text', key: 'cardfx.relax', v: v.cards }],
  async play({ c, card }) {
    await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
    await Cmd.applyPower(c, c.playerCreature, 'draw_cards_next_turn', card.vals.cards!, c.playerCreature, card);
    await Cmd.applyPower(c, c.playerCreature, 'energy_next_turn', card.vals.energy!, c.playerCreature, card);
  },
});

// Luminesce: 0-cost Token Skill from Radiant Pearl. Retain, Exhaust. Gain 2 (3) Energy.
registerCard({
  id: 'luminesce',
  type: 'Skill',
  rarity: 'Special',
  target: 'Self',
  cost: 0,
  keywords: ['Retain', 'Exhaust'],
  base: { energy: 2 },
  upgrade: (v) => { v.energy = 3; },
  fx: (v) => [{ k: 'energy', v: v.energy }],
  async play({ c, card }) {
    await Cmd.gainEnergy(c, card.vals.energy!);
  },
});

// BrightestFlame: 0-cost Ancient Skill (Storybook). Gain 2 (3) Energy, draw 2 (3), lose 2 Max HP.
registerCard({
  id: 'brightest_flame',
  type: 'Skill',
  rarity: 'Ancient',
  target: 'Self',
  cost: 0,
  base: { energy: 2, cards: 2, maxHp: 2 },
  upgrade: (v) => { v.energy = 3; v.cards = 3; },
  fx: (v) => [{ k: 'energy', v: v.energy }, { k: 'draw', v: v.cards }, { k: 'maxHp', v: -v.maxHp }],
  async play({ c, card }) {
    await Cmd.gainEnergy(c, card.vals.energy!);
    await Cmd.draw(c, card.vals.cards!);
    if (c.isInProgress) await c.loseMaxHp(c.playerCreature, card.vals.maxHp!, card);
  },
});

// Apotheosis: 2-cost (upgrade 1) Ancient Skill (Jewelry Box). Innate, Exhaust. Upgrade ALL your cards.
registerCard({
  id: 'apotheosis',
  type: 'Skill',
  rarity: 'Ancient',
  target: 'Self',
  cost: 2,
  upgradeCost: 1,
  keywords: ['Exhaust', 'Innate'],
  base: {},
  upgrade: () => {},
  fx: () => [{ k: 'text', key: 'cardfx.apotheosis' }],
  async play({ c, card }) {
    const piles = [c.hand, c.drawPile, c.discardPile, c.exhaustPile];
    for (const pile of piles) {
      for (const other of pile) {
        if (other === card) continue;
        if (other.upgraded) continue;
        if (!getCardDef(other.defId).upgrade) continue;
        c.upgradeCardInCombat(other);
      }
    }
  },
});

// Maul: 1-cost Ancient Attack. Deal 5 (6) damage twice; increase the damage of ALL Maul cards by 2 (3) this combat.
registerCard({
  id: 'maul',
  type: 'Attack',
  rarity: 'Ancient',
  target: 'AnyEnemy',
  cost: 1,
  base: { damage: 5, increase: 2 },
  upgrade: (v) => { v.damage += 1; v.increase += 1; },
  fx: (v) => [dmgFx(v.damage, 2), { k: 'text', key: 'cardfx.maul', v: v.increase }],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, hits: 2, attacker: c.playerCreature, card, target });
    const inc = card.vals.increase ?? 2;
    for (const pile of [c.hand, c.drawPile, c.discardPile, c.exhaustPile, c.playPile]) {
      for (const other of pile) {
        if (other.defId !== 'maul') continue;
        other.vals.damage = (other.vals.damage ?? 5) + inc;
        other.runtime = other.runtime ?? {};
        other.runtime.extraDamageFromMaulPlays = (other.runtime.extraDamageFromMaulPlays ?? 0) + inc;
      }
    }
  },
});

// Whistle: 2-cost Ancient Attack, Exhaust. Deal 33 (44) damage and Stun the enemy.
registerCard({
  id: 'whistle',
  type: 'Attack',
  rarity: 'Ancient',
  target: 'AnyEnemy',
  cost: 2,
  keywords: ['Exhaust'],
  base: { damage: 33 },
  upgrade: (v) => { v.damage += 11; },
  fx: (v) => [dmgFx(v.damage), { k: 'text', key: 'cardfx.whistle' }],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    if (target && c.isInProgress) c.stunCreature(target);
  },
});

// Wish: 0-cost Ancient Skill, Exhaust. Put a card from your Draw Pile into your Hand. Upgraded: Retain.
registerCard({
  id: 'wish',
  type: 'Skill',
  rarity: 'Ancient',
  target: 'Self',
  cost: 0,
  keywords: ['Exhaust'],
  upgradeAddKeywords: ['Retain'],
  base: {},
  upgrade: () => {},
  fx: () => [{ k: 'text', key: 'cardfx.wish' }],
  async play({ c }) {
    if (c.drawPile.length === 0) return;
    const chosen = await c.ui.chooseCard('drawPileToHand', [...c.drawPile]);
    if (!chosen) return;
    const idx = c.drawPile.indexOf(chosen);
    if (idx < 0) return;
    c.drawPile.splice(idx, 1);
    if (c.hand.length >= 10) {
      chosen.pile = 'discard';
      c.discardPile.push(chosen);
      return;
    }
    chosen.pile = 'hand';
    c.hand.push(chosen);
  },
});

// Apparition: 1-cost Ancient Skill. Ethereal, Exhaust (upgrade removes Ethereal). Gain 1 Intangible.
registerCard({
  id: 'apparition',
  type: 'Skill',
  rarity: 'Ancient',
  target: 'Self',
  cost: 1,
  keywords: ['Ethereal', 'Exhaust'],
  upgradeRemoveKeywords: ['Ethereal'],
  base: { intangible: 1 },
  upgrade: () => {},
  fx: (v) => [{ k: 'apply', power: 'intangible', v: v.intangible, to: 'self' }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'intangible', card.vals.intangible ?? 1, c.playerCreature, card);
  },
});

// Suppress: 0-cost Ancient Attack (Neutralize transcendent). Innate. Deal 11 (17) damage, apply 3 (5) Weak.
registerCard({
  id: 'suppress',
  type: 'Attack',
  rarity: 'Ancient',
  target: 'AnyEnemy',
  cost: 0,
  keywords: ['Innate'],
  base: { damage: 11, weak: 3 },
  upgrade: (v) => { v.damage = 17; v.weak = 5; },
  fx: (v) => [dmgFx(v.damage), applyFx('weak', v.weak)],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    if (target) await Cmd.applyPower(c, target, 'weak', card.vals.weak!, c.playerCreature, card);
  },
});

// Protector: 1-cost (upgrade 0) Ancient Attack. Osty deals 10 (15) + Osty's Max HP damage.
// Approximation: the Necrobinder's Osty pet is not implemented; the card is inert without it.
registerCard({
  id: 'protector',
  type: 'Attack',
  rarity: 'Ancient',
  target: 'AnyEnemy',
  cost: 1,
  upgradeCost: 0,
  base: { damage: 10, increase: 1 },
  upgrade: (v) => { v.damage += 5; },
  fx: (v) => [dmgFx(v.damage), { k: 'text', key: 'cardfx.protector' }],
  async play() {
    // No Osty in this build: no effect.
  },
});

// MeteorShower: 0-cost Ancient Attack (FallingStar transcendent). Deal 14 (21) damage to ALL enemies,
// apply 2 Weak and 2 Vulnerable to ALL enemies.
registerCard({
  id: 'meteor_shower',
  type: 'Attack',
  rarity: 'Ancient',
  target: 'AllEnemies',
  cost: 0,
  base: { damage: 14, weak: 2, vulnerable: 2 },
  upgrade: (v) => { v.damage += 7; },
  fx: (v) => [dmgFx(v.damage, 1, true), applyFx('weak', v.weak, 'all'), applyFx('vulnerable', v.vulnerable, 'all')],
  async play({ c, card }) {
    await Cmd.attack(c, { damage: card.vals.damage!, all: true, attacker: c.playerCreature, card });
    for (const enemy of c.hittableEnemies()) {
      await Cmd.applyPower(c, enemy, 'weak', card.vals.weak!, c.playerCreature, card);
    }
    for (const enemy of c.hittableEnemies()) {
      await Cmd.applyPower(c, enemy, 'vulnerable', card.vals.vulnerable!, c.playerCreature, card);
    }
  },
});

// Quadcast: 1-cost (upgrade 0) Ancient Skill (Dualcast transcendent). Evoke the rightmost Orb 4 times.
// Approximation: Defect's orb system is not implemented; the card is inert without orbs.
registerCard({
  id: 'quadcast',
  type: 'Skill',
  rarity: 'Ancient',
  target: 'Self',
  cost: 1,
  upgradeCost: 0,
  base: { repeat: 4 },
  upgrade: () => {},
  fx: (v) => [{ k: 'text', key: 'cardfx.quadcast', v: v.repeat }],
  async play() {
    // No orbs in this build: no effect.
  },
});

// DivineShot: 0-cost Ancient Attack (FoolishShot transcendent). Retain. Deal 40 (50) damage.
// Approximation: arrows are not implemented, so it simply deals its damage.
registerCard({
  id: 'divine_shot',
  type: 'Attack',
  rarity: 'Ancient',
  target: 'AnyEnemy',
  cost: 0,
  keywords: ['Retain'],
  base: { damage: 40 },
  upgrade: (v) => { v.damage += 10; },
  fx: (v) => [dmgFx(v.damage)],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
  },
});

// Enthralled: 2-cost Curse, Eternal. While in hand, every other card must be played first.
registerCard({
  id: 'enthralled',
  type: 'Curse',
  rarity: 'Curse',
  target: 'Self',
  cost: 2,
  keywords: ['Eternal'],
  base: {},
  fx: () => [{ k: 'text', key: 'cardfx.enthralled' }],
});

// Folly: Unplayable, Eternal, Innate, Ethereal curse (Preserved Fog).
registerCard({
  id: 'folly',
  type: 'Curse',
  rarity: 'Curse',
  target: 'Self',
  cost: -1,
  keywords: ['Unplayable', 'Eternal', 'Innate', 'Ethereal'],
  base: {},
  fx: () => [],
});

// CurseOfTheBell: Unplayable, Eternal curse (Calling Bell).
registerCard({
  id: 'curse_of_the_bell',
  type: 'Curse',
  rarity: 'Curse',
  target: 'Self',
  cost: -1,
  keywords: ['Unplayable', 'Eternal'],
  base: {},
  fx: () => [],
});

// Soot: Unplayable Status generated by Biiig Hug on shuffle.
registerCard({
  id: 'soot',
  type: 'Status',
  rarity: 'Status',
  target: 'Self',
  cost: -1,
  keywords: ['Unplayable'],
  base: {},
  fx: () => [],
});
