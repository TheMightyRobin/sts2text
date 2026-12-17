/**
 * Silent (猎人) card definitions. Numbers and effects are ported from
 * sts2-sim Models/Cards/*.cs, which mirror MegaCrit.Sts2.Core.Models.Cards.*
 * (game baseline v0.115.0 / decompiled).
 *
 * Multiplayer-only cards (Blade Symphony, Concoct, Fade, Flanking, Sneaky) are
 * registered so their definitions resolve, but are excluded from the single-player
 * pool and cannot be generated in combat.
 */

import { registerCard, getCardDef } from '../registry';
import { VP, Cmd, cardHasTag, cardHasKeyword, type CardInst } from '../combat';
import type { Fx } from '../types';
import { triggerPoison } from './powers';

const M = VP.Move;

const dmgFx = (v: number, hits = 1, all = false, random = false): Fx => ({ k: 'dmg', v, hits: hits > 1 ? hits : undefined, all: all || undefined, random: random || undefined });
const blkFx = (v: number): Fx => ({ k: 'blk', v });
const applyFx = (power: string, v: number, to: 'enemy' | 'all' | 'self' = 'enemy'): Fx => ({ k: 'apply', power, v, to });
const gainFx = (power: string, v: number): Fx => ({ k: 'gain', power, v });
const shivFx = (n: number): Fx => ({ k: 'custom', text: (v) => `Shiv x${v.shivs ?? n}` });

/** Generate `n` Shivs into the player's hand. */
function makeShivs(c: any, n: number, upgraded = false): void {
  for (let i = 0; i < n; i++) c.generateCard('shiv', 'hand', { upgraded });
}

// ---------------------------------------------------------------------------
// Basic
// ---------------------------------------------------------------------------

registerCard({
  id: 'strike_silent',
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
  id: 'defend_silent',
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
  id: 'neutralize',
  type: 'Attack',
  rarity: 'Basic',
  target: 'AnyEnemy',
  cost: 0,
  base: { damage: 3, weak: 1 },
  upgrade: (v) => { v.damage += 1; v.weak += 1; },
  fx: (v) => [dmgFx(v.damage), applyFx('weak', v.weak)],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    if (target) await Cmd.applyPower(c, target, 'weak', card.vals.weak!, c.playerCreature, card);
  },
});

registerCard({
  id: 'survivor',
  type: 'Skill',
  rarity: 'Basic',
  target: 'Self',
  cost: 1,
  gainsBlock: true,
  base: { block: 8 },
  upgrade: (v) => { v.block += 3; },
  fx: (v) => [blkFx(v.block), { k: 'text', key: 'cardfx.survivor' }],
  async play({ c, card }) {
    await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
    const chosen = await Cmd.selectFromHand(c, 'discard', [...c.hand]);
    if (chosen) await c.discardCard(chosen);
  },
});

// ---------------------------------------------------------------------------
// Common
// ---------------------------------------------------------------------------

registerCard({
  id: 'anticipate',
  type: 'Skill',
  rarity: 'Common',
  target: 'Self',
  cost: 0,
  base: { amount: 2 },
  upgrade: (v) => { v.amount += 2; },
  fx: (v) => [gainFx('anticipate', v.amount)],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'anticipate', card.vals.amount!, c.playerCreature, card);
  },
});

registerCard({
  id: 'backflip',
  type: 'Skill',
  rarity: 'Common',
  target: 'Self',
  cost: 1,
  gainsBlock: true,
  base: { block: 5, cards: 2 },
  upgrade: (v) => { v.block += 3; },
  fx: (v) => [blkFx(v.block), { k: 'draw', v: v.cards }],
  async play({ c, card }) {
    await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
    await Cmd.draw(c, card.vals.cards!);
  },
});

registerCard({
  id: 'blade_dance',
  type: 'Skill',
  rarity: 'Common',
  target: 'Self',
  cost: 1,
  keywords: ['Exhaust'],
  base: { shivs: 3 },
  upgrade: (v) => { v.shivs += 1; },
  fx: (v) => [shivFx(v.shivs)],
  play({ c, card }) {
    makeShivs(c, card.vals.shivs!);
  },
});

registerCard({
  id: 'cloak_and_dagger',
  type: 'Skill',
  rarity: 'Common',
  target: 'Self',
  cost: 1,
  gainsBlock: true,
  base: { block: 6, shivs: 1 },
  upgrade: (v) => { v.shivs += 1; },
  fx: (v) => [blkFx(v.block), shivFx(v.shivs)],
  async play({ c, card }) {
    await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
    makeShivs(c, card.vals.shivs!);
  },
});

registerCard({
  id: 'dagger_spray',
  type: 'Attack',
  rarity: 'Common',
  target: 'AllEnemies',
  cost: 1,
  base: { damage: 4 },
  upgrade: (v) => { v.damage += 2; },
  fx: (v) => [dmgFx(v.damage, 2, true)],
  async play({ c, card }) {
    await Cmd.attack(c, { damage: card.vals.damage!, hits: 2, attacker: c.playerCreature, card, all: true });
  },
});

registerCard({
  id: 'dagger_throw',
  type: 'Attack',
  rarity: 'Common',
  target: 'AnyEnemy',
  cost: 1,
  base: { damage: 9, cards: 1 },
  upgrade: (v) => { v.damage += 3; },
  fx: (v) => [dmgFx(v.damage), { k: 'draw', v: v.cards }, { k: 'text', key: 'cardfx.daggerThrow' }],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    await Cmd.draw(c, card.vals.cards!);
    const chosen = await Cmd.selectFromHand(c, 'discard', [...c.hand]);
    if (chosen) await c.discardCard(chosen);
  },
});

registerCard({
  id: 'deadly_poison',
  type: 'Skill',
  rarity: 'Common',
  target: 'AnyEnemy',
  cost: 1,
  base: { poison: 5 },
  upgrade: (v) => { v.poison += 2; },
  fx: (v) => [applyFx('poison', v.poison)],
  async play({ c, card, target }) {
    if (target) await Cmd.applyPower(c, target, 'poison', card.vals.poison!, c.playerCreature, card);
  },
});

registerCard({
  id: 'deflect',
  type: 'Skill',
  rarity: 'Common',
  target: 'Self',
  cost: 0,
  gainsBlock: true,
  base: { block: 4 },
  upgrade: (v) => { v.block += 3; },
  fx: (v) => [blkFx(v.block)],
  async play({ c, card }) {
    await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
  },
});

registerCard({
  id: 'dodge_and_roll',
  type: 'Skill',
  rarity: 'Common',
  target: 'Self',
  cost: 1,
  gainsBlock: true,
  base: { block: 4 },
  upgrade: (v) => { v.block += 2; },
  fx: (v) => [blkFx(v.block), { k: 'text', key: 'cardfx.dodgeAndRoll' }],
  async play({ c, card }) {
    const gained = await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
    await Cmd.applyPower(c, c.playerCreature, 'block_next_turn', gained, c.playerCreature, card);
  },
});

registerCard({
  id: 'flick_flack',
  type: 'Attack',
  rarity: 'Common',
  target: 'AllEnemies',
  cost: 1,
  keywords: ['Sly'],
  base: { damage: 7 },
  upgrade: (v) => { v.damage += 2; },
  fx: (v) => [dmgFx(v.damage, 1, true)],
  async play({ c, card }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, all: true });
  },
});

registerCard({
  id: 'leading_strike',
  type: 'Attack',
  rarity: 'Common',
  target: 'AnyEnemy',
  cost: 1,
  tags: ['Strike'],
  base: { damage: 3, shivs: 2 },
  upgrade: (v) => { v.damage += 3; },
  fx: (v) => [dmgFx(v.damage), shivFx(v.shivs)],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    makeShivs(c, card.vals.shivs!);
  },
});

registerCard({
  id: 'piercing_wail',
  type: 'Skill',
  rarity: 'Common',
  target: 'AllEnemies',
  cost: 1,
  keywords: ['Exhaust'],
  base: { amount: 6 },
  upgrade: (v) => { v.amount += 2; },
  fx: (v) => [applyFx('piercing_wail', v.amount, 'all')],
  async play({ c, card }) {
    for (const e of [...c.hittableEnemies()]) {
      await Cmd.applyPower(c, e, 'piercing_wail', card.vals.amount!, c.playerCreature, card);
    }
  },
});

registerCard({
  id: 'poisoned_stab',
  type: 'Attack',
  rarity: 'Common',
  target: 'AnyEnemy',
  cost: 1,
  base: { damage: 6, poison: 3 },
  upgrade: (v) => { v.damage += 2; v.poison += 1; },
  fx: (v) => [dmgFx(v.damage), applyFx('poison', v.poison)],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    if (target) await Cmd.applyPower(c, target, 'poison', card.vals.poison!, c.playerCreature, card);
  },
});

registerCard({
  id: 'predator',
  type: 'Attack',
  rarity: 'Common',
  target: 'AnyEnemy',
  cost: 2,
  base: { damage: 15 },
  upgrade: (v) => { v.damage += 5; },
  fx: (v) => [dmgFx(v.damage), { k: 'text', key: 'cardfx.predator' }],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    await Cmd.applyPower(c, c.playerCreature, 'draw_cards_next_turn', 2, c.playerCreature, card);
  },
});

registerCard({
  id: 'prepared',
  type: 'Skill',
  rarity: 'Common',
  target: 'Self',
  cost: 0,
  base: { cards: 1 },
  upgrade: (v) => { v.cards += 1; },
  fx: (v) => [{ k: 'draw', v: v.cards }, { k: 'text', key: 'cardfx.prepared' }],
  async play({ c, card }) {
    await Cmd.draw(c, card.vals.cards!);
    for (let i = 0; i < card.vals.cards!; i++) {
      const chosen = await Cmd.selectFromHand(c, 'discard', [...c.hand]);
      if (chosen) await c.discardCard(chosen);
    }
  },
});

registerCard({
  id: 'ricochet',
  type: 'Attack',
  rarity: 'Common',
  target: 'RandomEnemy',
  cost: 2,
  keywords: ['Sly'],
  base: { damage: 3, repeats: 4 },
  upgrade: (v) => { v.repeats += 1; },
  fx: (v) => [dmgFx(v.damage, v.repeats, false, true)],
  async play({ c, card }) {
    await Cmd.attack(c, { damage: card.vals.damage!, hits: card.vals.repeats!, attacker: c.playerCreature, card, random: true });
  },
});

registerCard({
  id: 'slice',
  type: 'Attack',
  rarity: 'Common',
  target: 'AnyEnemy',
  cost: 0,
  base: { damage: 6 },
  upgrade: (v) => { v.damage += 3; },
  fx: (v) => [dmgFx(v.damage)],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
  },
});

registerCard({
  id: 'snakebite',
  type: 'Skill',
  rarity: 'Common',
  target: 'AnyEnemy',
  cost: 2,
  keywords: ['Retain'],
  base: { poison: 7 },
  upgrade: (v) => { v.poison += 3; },
  fx: (v) => [applyFx('poison', v.poison)],
  async play({ c, card, target }) {
    if (target) await Cmd.applyPower(c, target, 'poison', card.vals.poison!, c.playerCreature, card);
  },
});

registerCard({
  id: 'sucker_punch',
  type: 'Attack',
  rarity: 'Common',
  target: 'AnyEnemy',
  cost: 1,
  base: { damage: 8, weak: 1 },
  upgrade: (v) => { v.damage += 2; v.weak += 1; },
  fx: (v) => [dmgFx(v.damage), applyFx('weak', v.weak)],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    if (target) await Cmd.applyPower(c, target, 'weak', card.vals.weak!, c.playerCreature, card);
  },
});

registerCard({
  id: 'untouchable',
  type: 'Skill',
  rarity: 'Common',
  target: 'Self',
  cost: 2,
  keywords: ['Sly'],
  gainsBlock: true,
  base: { block: 6 },
  upgrade: (v) => { v.block += 3; },
  fx: (v) => [blkFx(v.block)],
  async play({ c, card }) {
    await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
  },
});

// ---------------------------------------------------------------------------
// Uncommon
// ---------------------------------------------------------------------------

registerCard({
  id: 'accelerant',
  type: 'Power',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  base: { amount: 1 },
  upgrade: (v) => { v.amount += 1; },
  fx: (v) => [gainFx('accelerant', v.amount)],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'accelerant', card.vals.amount!, c.playerCreature, card);
  },
});

registerCard({
  id: 'accuracy',
  type: 'Power',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  base: { amount: 4 },
  upgrade: (v) => { v.amount += 2; },
  fx: (v) => [gainFx('accuracy', v.amount)],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'accuracy', card.vals.amount!, c.playerCreature, card);
  },
});

registerCard({
  id: 'acrobatics',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  base: { cards: 3 },
  upgrade: (v) => { v.cards += 1; },
  fx: (v) => [{ k: 'draw', v: v.cards }, { k: 'text', key: 'cardfx.acrobatics' }],
  async play({ c, card }) {
    await Cmd.draw(c, card.vals.cards!);
    const chosen = await Cmd.selectFromHand(c, 'discard', [...c.hand]);
    if (chosen) await c.discardCard(chosen);
  },
});

registerCard({
  id: 'backstab',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: 0,
  keywords: ['Exhaust', 'Innate'],
  base: { damage: 11 },
  upgrade: (v) => { v.damage += 4; },
  fx: (v) => [dmgFx(v.damage)],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
  },
});

registerCard({
  id: 'blur',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  gainsBlock: true,
  base: { block: 5 },
  upgrade: (v) => { v.block += 3; },
  fx: (v) => [blkFx(v.block), { k: 'text', key: 'cardfx.blur' }],
  async play({ c, card }) {
    await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
    await Cmd.applyPower(c, c.playerCreature, 'blur', 1, c.playerCreature, card);
  },
});

registerCard({
  id: 'bouncing_flask',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'RandomEnemy',
  cost: 2,
  base: { repeats: 3 },
  upgrade: (v) => { v.repeats += 1; },
  fx: (v) => [applyFx('poison', 3, 'enemy')],
  async play({ c, card }) {
    for (let i = 0; i < card.vals.repeats!; i++) {
      const e = c.rngs.combatTargets.nextItem(c.hittableEnemies());
      if (e) await Cmd.applyPower(c, e, 'poison', 3, c.playerCreature, card);
    }
  },
});

registerCard({
  id: 'bubble_bubble',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: 1,
  base: { poison: 9 },
  upgrade: (v) => { v.poison += 3; },
  fx: (v) => [applyFx('poison', v.poison)],
  async play({ c, card, target }) {
    if (target && target.getPower('poison')) {
      await Cmd.applyPower(c, target, 'poison', card.vals.poison!, c.playerCreature, card);
    }
  },
});

registerCard({
  id: 'calculated_gamble',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 0,
  keywords: ['Exhaust'],
  upgradeAddKeywords: ['Retain'],
  base: {},
  fx: () => [{ k: 'text', key: 'cardfx.calculatedGamble' }],
  async play({ c }) {
    const cards = [...c.hand];
    for (const h of cards) await c.discardCard(h);
    await Cmd.draw(c, cards.length);
  },
});

registerCard({
  id: 'dash',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: 2,
  gainsBlock: true,
  base: { damage: 10, block: 10 },
  upgrade: (v) => { v.damage += 3; v.block += 3; },
  fx: (v) => [blkFx(v.block), dmgFx(v.damage)],
  async play({ c, card, target }) {
    await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
  },
});

registerCard({
  id: 'echoing_slash',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AllEnemies',
  cost: 1,
  base: { damage: 10 },
  upgrade: (v) => { v.damage += 3; },
  fx: (v) => [dmgFx(v.damage, 1, true), { k: 'text', key: 'cardfx.echoingSlash' }],
  async play({ c, card }) {
    let attacks = 1;
    while (attacks-- > 0) {
      const results = await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, all: true });
      attacks += results.reduce((n, hit) => n + hit.filter((r) => r.killed).length, 0);
    }
  },
});

registerCard({
  id: 'escape_plan',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 0,
  gainsBlock: true,
  base: { block: 3 },
  upgrade: (v) => { v.block += 2; },
  fx: (v) => [{ k: 'draw', v: 1 }, { k: 'text', key: 'cardfx.escapePlan', v: v.block }],
  async play({ c, card }) {
    const drawn = await Cmd.draw(c, 1);
    if (drawn[0] && getCardDef(drawn[0].defId).type === 'Skill') {
      await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
    }
  },
});

registerCard({
  id: 'expertise',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  base: { cards: 2 },
  upgrade: (v) => { v.cards += 1; },
  fx: (v) => [{ k: 'draw', v: v.cards }, { k: 'text', key: 'cardfx.expertise' }],
  async play({ c, card }) {
    await Cmd.draw(c, card.vals.cards!);
    await Cmd.applyPower(c, c.playerCreature, 'retain_hand', 1, c.playerCreature, card);
  },
});

registerCard({
  id: 'expose',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: 0,
  keywords: ['Exhaust'],
  base: { vulnerable: 2 },
  upgrade: (v) => { v.vulnerable += 1; },
  fx: (v) => [{ k: 'text', key: 'cardfx.expose' }, applyFx('vulnerable', v.vulnerable)],
  async play({ c, card, target }) {
    if (!target) return;
    target.block = 0;
    const art = target.getPower('artifact');
    if (art) c.removePower(art);
    await Cmd.applyPower(c, target, 'vulnerable', card.vals.vulnerable!, c.playerCreature, card);
  },
});

registerCard({
  id: 'finisher',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: 1,
  base: { damage: 6 },
  upgrade: (v) => { v.damage += 2; },
  fx: (v) => [dmgFx(v.damage), { k: 'text', key: 'cardfx.finisher' }],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, hits: c.attacksPlayedThisTurn, attacker: c.playerCreature, card, target });
  },
});

registerCard({
  id: 'flechettes',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: 1,
  base: { damage: 5 },
  upgrade: (v) => { v.damage += 2; },
  fx: (v) => [dmgFx(v.damage), { k: 'text', key: 'cardfx.flechettes' }],
  async play({ c, card, target }) {
    const hits = c.hand.filter((h) => getCardDef(h.defId).type === 'Skill').length;
    await Cmd.attack(c, { damage: card.vals.damage!, hits, attacker: c.playerCreature, card, target });
  },
});

registerCard({
  id: 'sidestep',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 0,
  base: { amount: 1 },
  upgrade: (v) => { v.amount += 1; },
  fx: (v) => [gainFx('energy_next_turn', v.amount)],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'energy_next_turn', card.vals.amount!, c.playerCreature, card);
  },
});

registerCard({
  id: 'footwork',
  type: 'Power',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  base: { amount: 2 },
  upgrade: (v) => { v.amount += 1; },
  fx: (v) => [gainFx('dexterity', v.amount)],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'dexterity', card.vals.amount!, c.playerCreature, card);
  },
});

registerCard({
  id: 'hand_trick',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  gainsBlock: true,
  base: { block: 7 },
  upgrade: (v) => { v.block += 3; },
  fx: (v) => [blkFx(v.block), { k: 'text', key: 'cardfx.handTrick' }],
  async play({ c, card }) {
    await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
    const candidates = c.hand.filter((h) => getCardDef(h.defId).type === 'Skill' && !cardHasKeyword(h, 'Sly'));
    const chosen = await Cmd.selectFromHand(c, 'handTrick', candidates);
    if (chosen) chosen.extraKeywords = [...(chosen.extraKeywords ?? []), 'Sly'];
  },
});

registerCard({
  id: 'haze',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'AllEnemies',
  cost: 2,
  base: { poison: 4, weak: 1 },
  upgrade: (v) => { v.poison += 2; v.weak += 1; },
  fx: (v) => [applyFx('poison', v.poison, 'all'), applyFx('weak', v.weak, 'all')],
  async play({ c, card }) {
    for (const e of [...c.hittableEnemies()]) await Cmd.applyPower(c, e, 'poison', card.vals.poison!, c.playerCreature, card);
    for (const e of [...c.hittableEnemies()]) await Cmd.applyPower(c, e, 'weak', card.vals.weak!, c.playerCreature, card);
  },
});

registerCard({
  id: 'hidden_daggers',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 0,
  base: { shivs: 2 },
  fx: (v) => [{ k: 'text', key: 'cardfx.hiddenDaggers' }, shivFx(v.shivs)],
  async play({ c, card }) {
    for (let i = 0; i < 2; i++) {
      const chosen = await Cmd.selectFromHand(c, 'discard', [...c.hand]);
      if (chosen) await c.discardCard(chosen);
    }
    for (let i = 0; i < card.vals.shivs!; i++) {
      const shiv = c.generateCard('shiv', 'hand');
      if (card.upgraded) c.upgradeCardInCombat(shiv);
    }
  },
});

registerCard({
  id: 'infinite_blades',
  type: 'Power',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  upgradeAddKeywords: ['Innate'],
  base: {},
  fx: () => [gainFx('infinite_blades', 1)],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'infinite_blades', 1, c.playerCreature, card);
  },
});

registerCard({
  id: 'leg_sweep',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: 2,
  gainsBlock: true,
  base: { block: 11, weak: 2 },
  upgrade: (v) => { v.block += 3; v.weak += 1; },
  fx: (v) => [blkFx(v.block), applyFx('weak', v.weak)],
  async play({ c, card, target }) {
    await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
    if (target) await Cmd.applyPower(c, target, 'weak', card.vals.weak!, c.playerCreature, card);
  },
});

registerCard({
  id: 'memento_mori',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: 1,
  base: { damage: 9, extraDamage: 4 },
  upgrade: (v) => { v.damage += 2; v.extraDamage += 1; },
  fx: (v) => [dmgFx(v.damage), { k: 'text', key: 'cardfx.mementoMori' }],
  async play({ c, card, target }) {
    const damage = card.vals.damage! + card.vals.extraDamage! * c.cardsDiscardedThisTurn;
    await Cmd.attack(c, { damage, attacker: c.playerCreature, card, target });
  },
});

registerCard({
  id: 'mirage',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  keywords: ['Exhaust'],
  upgradeRemoveKeywords: ['Exhaust'],
  gainsBlock: true,
  base: {},
  fx: () => [{ k: 'text', key: 'cardfx.mirage' }],
  async play({ c, card }) {
    const total = c.enemies.filter((e) => e.alive).reduce((s, e) => s + (e.getPower('poison')?.amount ?? 0), 0);
    await Cmd.gainBlock(c, c.playerCreature, total, M, card);
  },
});

registerCard({
  id: 'noxious_fumes',
  type: 'Power',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  base: { amount: 2 },
  upgrade: (v) => { v.amount += 1; },
  fx: (v) => [gainFx('noxious_fumes', v.amount)],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'noxious_fumes', card.vals.amount!, c.playerCreature, card);
  },
});

registerCard({
  id: 'phantom_blades',
  type: 'Power',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  base: { amount: 8 },
  upgrade: (v) => { v.amount += 3; },
  fx: (v) => [gainFx('phantom_blades', v.amount)],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'phantom_blades', card.vals.amount!, c.playerCreature, card);
  },
});

registerCard({
  id: 'pinpoint',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: 3,
  base: { damage: 15 },
  upgrade: (v) => { v.damage += 4; },
  fx: (v) => [dmgFx(v.damage), { k: 'text', key: 'cardfx.pinpoint' }],
  costFor: ({ c, cost }) => Math.max(0, cost - c.skillsPlayedThisTurn),
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
  },
});

registerCard({
  id: 'pounce',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: 2,
  base: { damage: 14 },
  upgrade: (v) => { v.damage += 6; },
  fx: (v) => [dmgFx(v.damage), { k: 'text', key: 'cardfx.pounce' }],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    await Cmd.applyPower(c, c.playerCreature, 'free_skill', 1, c.playerCreature, card);
  },
});

registerCard({
  id: 'precise_cut',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: 0,
  base: { damage: 13, extraDamage: 2 },
  upgrade: (v) => { v.damage += 3; },
  fx: (v) => [dmgFx(v.damage), { k: 'text', key: 'cardfx.preciseCut' }],
  async play({ c, card, target }) {
    const damage = card.vals.damage! - card.vals.extraDamage! * c.hand.length;
    await Cmd.attack(c, { damage, attacker: c.playerCreature, card, target });
  },
});

registerCard({
  id: 'reflex',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 3,
  keywords: ['Sly'],
  base: { cards: 2 },
  upgrade: (v) => { v.cards += 1; },
  fx: (v) => [{ k: 'draw', v: v.cards }],
  async play({ c, card }) {
    await Cmd.draw(c, card.vals.cards!);
  },
  async onDiscard(c, card) {
    await Cmd.draw(c, card.vals.cards!);
  },
});

registerCard({
  id: 'skewer',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: -1,
  base: { damage: 8 },
  upgrade: (v) => { v.damage += 3; },
  fx: (v) => [{ k: 'dmg', v: v.damage, hits: -1 }],
  async play({ c, card, target, xValue }) {
    if (xValue > 0) await Cmd.attack(c, { damage: card.vals.damage!, hits: xValue, attacker: c.playerCreature, card, target });
  },
});

registerCard({
  id: 'storm_of_steel',
  type: 'Skill',
  rarity: 'Rare',
  target: 'Self',
  cost: 1,
  base: {},
  fx: () => [{ k: 'text', key: 'cardfx.stormOfSteel' }],
  async play({ c, card }) {
    const cards = [...c.hand];
    for (const h of cards) await c.discardCard(h);
    for (let i = 0; i < cards.length; i++) {
      const shiv = c.generateCard('shiv', 'hand');
      if (card.upgraded) c.upgradeCardInCombat(shiv);
    }
  },
});

registerCard({
  id: 'strangle',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: 1,
  base: { damage: 8, amount: 2 },
  upgrade: (v) => { v.damage += 2; v.amount += 1; },
  fx: (v) => [dmgFx(v.damage), applyFx('strangle', v.amount)],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    if (target) await Cmd.applyPower(c, target, 'strangle', card.vals.amount!, c.playerCreature, card);
  },
});

registerCard({
  id: 'tactician',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 3,
  keywords: ['Sly'],
  base: { energy: 1 },
  upgrade: (v) => { v.energy += 1; },
  fx: (v) => [{ k: 'energy', v: v.energy }],
  async play({ c, card }) {
    await Cmd.gainEnergy(c, card.vals.energy!);
  },
  async onDiscard(c, card) {
    await Cmd.gainEnergy(c, card.vals.energy!);
  },
});

registerCard({
  id: 'up_my_sleeve',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 2,
  base: { shivs: 3 },
  upgrade: (v) => { v.shivs += 1; },
  fx: (v) => [shivFx(v.shivs), { k: 'text', key: 'cardfx.upMySleeve' }],
  async play({ c, card }) {
    makeShivs(c, card.vals.shivs!);
    card.costModCombat = (card.costModCombat ?? 0) - 1;
  },
});

// ---------------------------------------------------------------------------
// Rare
// ---------------------------------------------------------------------------

registerCard({
  id: 'abrasive',
  type: 'Power',
  rarity: 'Rare',
  target: 'Self',
  cost: 3,
  keywords: ['Sly'],
  base: { thorns: 4 },
  upgrade: (v) => { v.thorns += 2; },
  fx: (v) => [gainFx('dexterity', 1), gainFx('thorns', v.thorns)],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'dexterity', 1, c.playerCreature, card);
    await Cmd.applyPower(c, c.playerCreature, 'thorns', card.vals.thorns!, c.playerCreature, card);
  },
});

registerCard({
  id: 'adrenaline',
  type: 'Skill',
  rarity: 'Rare',
  target: 'Self',
  cost: 0,
  keywords: ['Exhaust'],
  base: { energy: 1, cards: 2 },
  upgrade: (v) => { v.energy += 1; },
  fx: (v) => [{ k: 'energy', v: v.energy }, { k: 'draw', v: v.cards }],
  async play({ c, card }) {
    await Cmd.gainEnergy(c, card.vals.energy!);
    await Cmd.draw(c, card.vals.cards!);
  },
});

registerCard({
  id: 'afterimage',
  type: 'Power',
  rarity: 'Rare',
  target: 'Self',
  cost: 1,
  upgradeAddKeywords: ['Innate'],
  base: {},
  fx: () => [gainFx('afterimage', 1)],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'afterimage', 1, c.playerCreature, card);
  },
});

registerCard({
  id: 'assassinate',
  type: 'Attack',
  rarity: 'Rare',
  target: 'AnyEnemy',
  cost: 0,
  keywords: ['Innate', 'Exhaust'],
  base: { damage: 10, vulnerable: 1 },
  upgrade: (v) => { v.damage += 3; v.vulnerable += 1; },
  fx: (v) => [dmgFx(v.damage), applyFx('vulnerable', v.vulnerable)],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    if (target) await Cmd.applyPower(c, target, 'vulnerable', card.vals.vulnerable!, c.playerCreature, card);
  },
});

registerCard({
  id: 'blade_of_ink',
  type: 'Skill',
  rarity: 'Rare',
  target: 'Self',
  cost: 1,
  base: { shivs: 2 },
  upgrade: (v) => { v.shivs += 1; },
  fx: (v) => [shivFx(v.shivs)],
  play({ c, card }) {
    // Inky enchantment (draw on play) is out of scope for the alpha slice; only the Shivs are created.
    makeShivs(c, card.vals.shivs!);
  },
});

registerCard({
  id: 'bullet_time',
  type: 'Skill',
  rarity: 'Rare',
  target: 'Self',
  cost: 3,
  upgradeCost: 2,
  base: {},
  fx: () => [{ k: 'text', key: 'cardfx.bulletTime' }],
  async play({ c, card }) {
    for (const h of c.hand) if (h.cost !== -1) h.freeThisTurn = true;
    await Cmd.applyPower(c, c.playerCreature, 'no_draw', 1, c.playerCreature, card);
  },
});

registerCard({
  id: 'burst',
  type: 'Skill',
  rarity: 'Rare',
  target: 'Self',
  cost: 1,
  base: { amount: 1 },
  upgrade: (v) => { v.amount += 1; },
  fx: (v) => [gainFx('burst', v.amount)],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'burst', card.vals.amount!, c.playerCreature, card);
  },
});

registerCard({
  id: 'corrosive_wave',
  type: 'Skill',
  rarity: 'Rare',
  target: 'Self',
  cost: 1,
  base: { amount: 2 },
  upgrade: (v) => { v.amount += 1; },
  fx: (v) => [gainFx('corrosive_wave', v.amount)],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'corrosive_wave', card.vals.amount!, c.playerCreature, card);
  },
});

registerCard({
  id: 'envenom',
  type: 'Power',
  rarity: 'Rare',
  target: 'Self',
  cost: 2,
  base: { amount: 1 },
  upgrade: (v) => { v.amount += 1; },
  fx: (v) => [gainFx('envenom', v.amount)],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'envenom', card.vals.amount!, c.playerCreature, card);
  },
});

registerCard({
  id: 'fan_of_knives',
  type: 'Power',
  rarity: 'Rare',
  target: 'Self',
  cost: 2,
  base: { shivs: 4 },
  upgrade: (v) => { v.shivs += 1; },
  fx: (v) => [gainFx('fan_of_knives', 1), shivFx(v.shivs)],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'fan_of_knives', 1, c.playerCreature, card);
    makeShivs(c, card.vals.shivs!);
  },
});

registerCard({
  id: 'grand_finale',
  type: 'Attack',
  rarity: 'Rare',
  target: 'AllEnemies',
  cost: 0,
  base: { damage: 60 },
  upgrade: (v) => { v.damage += 15; },
  fx: (v) => [dmgFx(v.damage, 1, true)],
  canPlay({ c }) {
    return c.drawPile.length === 0 ? null : 'reason.grandFinale';
  },
  async play({ c, card }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, all: true });
  },
});

registerCard({
  id: 'knife_trap',
  type: 'Skill',
  rarity: 'Rare',
  target: 'AnyEnemy',
  cost: 2,
  base: {},
  fx: () => [{ k: 'text', key: 'cardfx.knifeTrap' }],
  async play({ c, card, target }) {
    const shivs = [...c.exhaustPile].filter((s) => cardHasTag(s, 'Shiv'));
    for (const shiv of shivs) {
      if (card.upgraded) c.upgradeCardInCombat(shiv);
      if (!target || !target.alive) break;
      await Cmd.attack(c, { damage: shiv.vals.damage!, attacker: c.playerCreature, card: shiv, target });
    }
  },
});

registerCard({
  id: 'malaise',
  type: 'Skill',
  rarity: 'Rare',
  target: 'AnyEnemy',
  cost: -1,
  keywords: ['Exhaust'],
  base: {},
  fx: () => [{ k: 'text', key: 'cardfx.malaise' }],
  async play({ c, card, target, xValue }) {
    const amount = xValue + (card.upgraded ? 1 : 0);
    if (target) {
      await Cmd.applyPower(c, target, 'strength', -amount, c.playerCreature, card);
      await Cmd.applyPower(c, target, 'weak', amount, c.playerCreature, card);
    }
  },
});

registerCard({
  id: 'master_planner',
  type: 'Power',
  rarity: 'Rare',
  target: 'Self',
  cost: 2,
  upgradeCost: 1,
  base: {},
  fx: () => [gainFx('master_planner', 1)],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'master_planner', 1, c.playerCreature, card);
  },
});

registerCard({
  id: 'murder',
  type: 'Attack',
  rarity: 'Rare',
  target: 'AnyEnemy',
  cost: 3,
  upgradeCost: 2,
  base: { damage: 1, extraDamage: 1 },
  fx: () => [{ k: 'text', key: 'cardfx.murder' }],
  async play({ c, card, target }) {
    const damage = card.vals.damage! + card.vals.extraDamage! * c.cardsDrawnThisCombat;
    await Cmd.attack(c, { damage, attacker: c.playerCreature, card, target });
  },
});

registerCard({
  id: 'nightmare',
  type: 'Skill',
  rarity: 'Rare',
  target: 'Self',
  cost: 3,
  upgradeCost: 2,
  keywords: ['Exhaust'],
  canBeGeneratedInCombat: false,
  base: {},
  fx: () => [{ k: 'text', key: 'cardfx.nightmare' }],
  async play({ c, card }) {
    const chosen = await Cmd.selectFromHand(c, 'nightmare', [...c.hand]);
    if (!chosen) return;
    await Cmd.applyPower(c, c.playerCreature, 'nightmare', 3, c.playerCreature, card);
    const p = c.playerCreature.getPower('nightmare');
    if (p) p.data = { selected: { defId: chosen.defId, upgraded: chosen.upgraded } };
  },
});

registerCard({
  id: 'outbreak',
  type: 'Skill',
  rarity: 'Rare',
  target: 'AllEnemies',
  cost: 3,
  base: { poison: 9 },
  upgrade: (v) => { v.poison += 3; },
  fx: (v) => [applyFx('poison', v.poison, 'all'), { k: 'text', key: 'cardfx.outbreak' }],
  async play({ c, card }) {
    const enemies = [...c.hittableEnemies()];
    for (const e of enemies) await Cmd.applyPower(c, e, 'poison', card.vals.poison!, c.playerCreature, card);
    for (const e of enemies) {
      const p = e.getPower('poison');
      if (p) await triggerPoison(c, p);
    }
  },
});

registerCard({
  id: 'serpent_form',
  type: 'Power',
  rarity: 'Rare',
  target: 'Self',
  cost: 3,
  base: { amount: 4 },
  upgrade: (v) => { v.amount += 2; },
  fx: (v) => [gainFx('serpent_form', v.amount)],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'serpent_form', card.vals.amount!, c.playerCreature, card);
  },
});

registerCard({
  id: 'shadow_step',
  type: 'Skill',
  rarity: 'Rare',
  target: 'Self',
  cost: 1,
  upgradeCost: 0,
  base: {},
  fx: () => [{ k: 'text', key: 'cardfx.shadowStep' }],
  async play({ c, card }) {
    for (const h of [...c.hand]) await c.discardCard(h);
    await Cmd.applyPower(c, c.playerCreature, 'shadow_step', 1, c.playerCreature, card);
  },
});

registerCard({
  id: 'shadowmeld',
  type: 'Skill',
  rarity: 'Rare',
  target: 'Self',
  cost: 1,
  upgradeCost: 0,
  base: {},
  fx: () => [gainFx('shadowmeld', 1)],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'shadowmeld', 1, c.playerCreature, card);
  },
});

registerCard({
  id: 'speedster',
  type: 'Power',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 2,
  upgradeAddKeywords: ['Innate'],
  base: {},
  fx: () => [gainFx('speedster', 3)],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'speedster', 3, c.playerCreature, card);
  },
});

registerCard({
  id: 'the_hunt',
  type: 'Attack',
  rarity: 'Rare',
  target: 'AnyEnemy',
  cost: 1,
  keywords: ['Exhaust'],
  canBeGeneratedInCombat: false,
  base: { damage: 10 },
  upgrade: (v) => { v.damage += 5; },
  fx: (v) => [dmgFx(v.damage), { k: 'text', key: 'cardfx.theHunt' }],
  async play({ c, card, target }) {
    const results = await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    const killed = results.some((hit) => hit.some((r) => r.killed));
    if (killed) await Cmd.applyPower(c, c.playerCreature, 'the_hunt', 1, c.playerCreature, card);
  },
});

registerCard({
  id: 'tools_of_the_trade',
  type: 'Power',
  rarity: 'Rare',
  target: 'Self',
  cost: 1,
  upgradeCost: 0,
  base: {},
  fx: () => [gainFx('tools_of_the_trade', 1)],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'tools_of_the_trade', 1, c.playerCreature, card);
  },
});

registerCard({
  id: 'tracking',
  type: 'Power',
  rarity: 'Rare',
  target: 'Self',
  cost: 2,
  upgradeCost: 1,
  base: {},
  fx: () => [gainFx('tracking', 50)],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'tracking', 50, c.playerCreature, card);
  },
});

registerCard({
  id: 'well_laid_plans',
  type: 'Power',
  rarity: 'Rare',
  target: 'Self',
  cost: 2,
  upgradeCost: 1,
  base: {},
  fx: () => [gainFx('well_laid_plans', 1)],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'well_laid_plans', 1, c.playerCreature, card);
  },
});

// ---------------------------------------------------------------------------
// Ancient
// ---------------------------------------------------------------------------

registerCard({
  id: 'wraith_form',
  type: 'Power',
  rarity: 'Ancient',
  target: 'Self',
  cost: 3,
  base: { amount: 2 },
  upgrade: (v) => { v.amount += 1; },
  fx: (v) => [gainFx('intangible', v.amount), { k: 'text', key: 'cardfx.wraithForm' }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'intangible', card.vals.amount!, c.playerCreature, card);
    await Cmd.applyPower(c, c.playerCreature, 'wraith_form', 1, c.playerCreature, card);
  },
});

// ---------------------------------------------------------------------------
// Multiplayer-only (never in single-player pools)
// ---------------------------------------------------------------------------

registerCard({
  id: 'blade_symphony',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'AnyAlly',
  cost: 2,
  multiplayerOnly: true,
  upgradeCost: 1,
  base: {},
  fx: () => [{ k: 'text', key: 'cardfx.bladeSymphony' }],
});

registerCard({
  id: 'concoct',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'AnyAlly',
  cost: 0,
  multiplayerOnly: true,
  base: { amount: 3 },
  upgrade: (v) => { v.amount += 1; },
  fx: (v) => [applyFx('concoct', v.amount)],
  async play({ c, card, target }) {
    if (target) await Cmd.applyPower(c, target, 'concoct', card.vals.amount!, c.playerCreature, card);
  },
});

registerCard({
  id: 'fade',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'AnyAlly',
  cost: 0,
  multiplayerOnly: true,
  keywords: ['Retain'],
  base: { amount: 6 },
  upgrade: (v) => { v.amount += 3; },
  fx: (v) => [applyFx('fade', v.amount)],
  async play({ c, card, target }) {
    if (target) await Cmd.applyPower(c, target, 'fade', card.vals.amount!, c.playerCreature, card);
  },
});

registerCard({
  id: 'flanking',
  type: 'Skill',
  rarity: 'Rare',
  target: 'AnyEnemy',
  cost: 2,
  multiplayerOnly: true,
  upgradeCost: 1,
  base: {},
  fx: () => [applyFx('flanking', 2)],
  async play({ c, card, target }) {
    if (target) await Cmd.applyPower(c, target, 'flanking', 2, c.playerCreature, card);
  },
});

registerCard({
  id: 'sneaky',
  type: 'Power',
  rarity: 'Rare',
  target: 'Self',
  cost: 2,
  multiplayerOnly: true,
  keywords: ['Sly'],
  base: { amount: 1 },
  upgrade: (v) => { v.amount += 1; },
  fx: (v) => [gainFx('sneaky', v.amount)],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'sneaky', card.vals.amount!, c.playerCreature, card);
  },
});

// ---------------------------------------------------------------------------
// Token: Shiv
// ---------------------------------------------------------------------------

registerCard({
  id: 'shiv',
  type: 'Attack',
  rarity: 'Special',
  target: 'AnyEnemy',
  cost: 0,
  keywords: ['Exhaust'],
  tags: ['Shiv'],
  base: { damage: 4 },
  upgrade: (v) => { v.damage += 2; },
  fx: (v) => [dmgFx(v.damage)],
  async play({ c, card, target }) {
    if (c.playerCreature.getPower('fan_of_knives')) {
      await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, all: true });
    } else {
      await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    }
  },
});

// ---------------------------------------------------------------------------
// Pools
// ---------------------------------------------------------------------------

/** Full Silent pool in sts2-sim SilentCardPool order; multiplayer-only cards are kept out. */
export const SILENT_CARD_POOL: string[] = [
  // Basic
  'strike_silent', 'defend_silent', 'neutralize', 'survivor',
  // Common
  'anticipate', 'backflip', 'blade_dance', 'cloak_and_dagger', 'dagger_spray', 'dagger_throw',
  'deadly_poison', 'deflect', 'dodge_and_roll', 'flick_flack', 'leading_strike', 'piercing_wail',
  'poisoned_stab', 'predator', 'prepared', 'ricochet', 'slice', 'snakebite', 'sucker_punch',
  'untouchable',
  // Uncommon
  'accelerant', 'accuracy', 'acrobatics', 'backstab', 'blur', 'bouncing_flask', 'bubble_bubble',
  'calculated_gamble', 'dash', 'echoing_slash', 'escape_plan', 'expertise', 'expose', 'finisher',
  'flechettes', 'sidestep', 'footwork', 'hand_trick', 'haze', 'hidden_daggers', 'infinite_blades',
  'leg_sweep', 'memento_mori', 'mirage', 'noxious_fumes', 'phantom_blades', 'pinpoint', 'pounce',
  'precise_cut', 'reflex', 'skewer', 'strangle', 'tactician', 'up_my_sleeve',
  // Rare
  'abrasive', 'adrenaline', 'afterimage', 'assassinate', 'blade_of_ink', 'bullet_time', 'burst',
  'corrosive_wave', 'envenom', 'fan_of_knives', 'grand_finale', 'knife_trap', 'malaise',
  'master_planner', 'murder', 'nightmare', 'outbreak', 'serpent_form', 'shadow_step', 'shadowmeld',
  'speedster', 'storm_of_steel', 'the_hunt', 'tools_of_the_trade', 'tracking', 'well_laid_plans',
  // Ancient
  'wraith_form',
];

/** Multiplayer-only Silent card ids (never in single-player rewards / generation / transforms). */
export const SILENT_MULTIPLAYER_CARD_IDS: string[] = ['blade_symphony', 'concoct', 'fade', 'flanking', 'sneaky'];
