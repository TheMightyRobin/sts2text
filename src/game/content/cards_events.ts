/**
 * Event / Quest / Curse cards granted by the Underdocks, Hive, Glory and Shared events,
 * ported from sts2-sim Models/Cards/*.cs (game baseline v0.115.0).
 *
 * Event cards are not part of any character's reward/transform pool.
 */

import { registerCard, getCardDef } from '../registry';
import {
  VP,
  Cmd,
  cardDisplayName,
  cardHasKeyword,
  upgradeCardInstance,
  type CardInst,
  type PlayCheckCtx,
} from '../combat';
import type { Fx } from '../types';

const M = VP.Move;
const UNPOWERED = VP.Unpowered;

const dmgFx = (v: number, hits = 1, all = false, random = false): Fx => ({
  k: 'dmg',
  v,
  hits: hits > 1 ? hits : undefined,
  all: all || undefined,
  random: random || undefined,
});
const blkFx = (v: number): Fx => ({ k: 'blk', v });
const applyFx = (power: string, v: number, to: 'enemy' | 'all' | 'self' = 'enemy'): Fx => ({ k: 'apply', power, v, to });

// ---------------------------------------------------------------------------
// Event attacks / skills / powers
// ---------------------------------------------------------------------------

// UltimateStrike: 1-cost Uncommon Attack (Strike). Deal 14 (20) damage. Amalgamator.
registerCard({
  id: 'ultimate_strike',
  type: 'Attack',
  rarity: 'Uncommon',
  target: 'AnyEnemy',
  cost: 1,
  tags: ['Strike'],
  base: { damage: 14 },
  upgrade: (v) => { v.damage += 6; },
  fx: (v) => [dmgFx(v.damage)],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
  },
});

// UltimateDefend: 1-cost Uncommon Skill (Defend). Gain 11 (15) Block. Amalgamator.
registerCard({
  id: 'ultimate_defend',
  type: 'Skill',
  rarity: 'Uncommon',
  target: 'Self',
  cost: 1,
  tags: ['Defend'],
  gainsBlock: true,
  base: { block: 11 },
  upgrade: (v) => { v.block += 4; },
  fx: (v) => [blkFx(v.block)],
  async play({ c, card }) {
    await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
  },
});

// Exterminate: 1-cost Event Attack. Deal 3 damage to ALL enemies 4 (5) times. Bugslayer.
registerCard({
  id: 'exterminate',
  type: 'Attack',
  rarity: 'Event',
  target: 'AllEnemies',
  cost: 1,
  base: { damage: 3, repeat: 4 },
  upgrade: (v) => { v.repeat += 1; },
  fx: (v) => [dmgFx(v.damage, v.repeat, true)],
  async play({ c, card }) {
    await Cmd.attack(c, { damage: card.vals.damage!, hits: card.vals.repeat!, all: true, attacker: c.playerCreature, card });
  },
});

// Squash: 1-cost Event Attack. Deal 10 damage, apply 2 (3) Vulnerable. Bugslayer.
registerCard({
  id: 'squash',
  type: 'Attack',
  rarity: 'Event',
  target: 'AnyEnemy',
  cost: 1,
  base: { damage: 10, vulnerable: 2 },
  upgrade: (v) => { v.vulnerable += 1; },
  fx: (v) => [dmgFx(v.damage), applyFx('vulnerable', v.vulnerable)],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    if (target) await Cmd.applyPower(c, target, 'vulnerable', card.vals.vulnerable!, c.playerCreature, card);
  },
});

// MightyWeapon: 1-cost Event Attack (Shrine of the Warlord). Deal 25 (30) damage to ALL enemies;
// add 2 Dazed to the draw pile at random positions.
registerCard({
  id: 'mighty_weapon',
  type: 'Attack',
  rarity: 'Event',
  target: 'AllEnemies',
  cost: 1,
  base: { damage: 25 },
  upgrade: (v) => { v.damage += 5; },
  fx: (v) => [dmgFx(v.damage, 1, true), { k: 'text', key: 'cardfx.mightyWeapon' }],
  async play({ c, card }) {
    await Cmd.attack(c, { damage: card.vals.damage!, all: true, attacker: c.playerCreature, card });
    for (let i = 0; i < 2; i++) {
      if (!c.isInProgress) break;
      const dazed = c.generateCard('dazed', 'draw');
      c.drawPile.splice(c.drawPile.indexOf(dazed), 1);
      c.insertRandomIntoDraw(dazed);
    }
  },
});

// MightyShield: 1-cost Event Skill (Shrine of the Warlord). Gain 20 (25) Block;
// add 3 Dazed to the draw pile at random positions.
registerCard({
  id: 'mighty_shield',
  type: 'Skill',
  rarity: 'Event',
  target: 'Self',
  cost: 1,
  gainsBlock: true,
  base: { block: 20 },
  upgrade: (v) => { v.block += 5; },
  fx: (v) => [blkFx(v.block), { k: 'text', key: 'cardfx.mightyShield' }],
  async play({ c, card }) {
    await Cmd.gainBlock(c, c.playerCreature, card.vals.block!, M, card);
    for (let i = 0; i < 3; i++) {
      if (!c.isInProgress) break;
      const dazed = c.generateCard('dazed', 'draw');
      c.drawPile.splice(c.drawPile.indexOf(dazed), 1);
      c.insertRandomIntoDraw(dazed);
    }
  },
});

// FeedingFrenzy: 0-cost Event Skill (Endless Conveyor salad). Gain 5 (7) Strength this turn.
registerCard({
  id: 'feeding_frenzy',
  type: 'Skill',
  rarity: 'Event',
  target: 'Self',
  cost: 0,
  base: { strength: 5 },
  upgrade: (v) => { v.strength += 2; },
  fx: (v) => [{ k: 'apply', power: 'strength', v: v.strength, to: 'self' }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'feeding_frenzy', card.vals.strength ?? 5, c.playerCreature, card);
  },
});

// DingyDagger: 0-cost Event Attack (Waterfall of Obvious Secrets). Deal 7 damage.
// Upgraded indefinitely: each level adds 3 + new upgrade level damage (L1 +4, L2 +5, ...).
registerCard({
  id: 'dingy_dagger',
  type: 'Attack',
  rarity: 'Event',
  target: 'AnyEnemy',
  cost: 0,
  maxUpgradeLevel: 999999999,
  base: { damage: 7 },
  upgrade: (v, level = 1) => { v.damage += 3 + level; },
  fx: (v) => [dmgFx(v.damage)],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
  },
});

// MadScience: 1-cost Event card configured by Tinker Time (type + rider). Upgraded: Innate.
// Runtime fields `madType` (Attack/Skill/Power) and `madRider` select the branch.
registerCard({
  id: 'mad_science',
  type: 'Attack',
  rarity: 'Event',
  target: 'AnyEnemy',
  targetFor: (card) => (card.madType === 'Skill' || card.madType === 'Power' ? 'Self' : 'AnyEnemy'),
  cost: 1,
  gainsBlock: true,
  upgradeAddKeywords: ['Innate'],
  base: { damage: 12, block: 8 },
  upgrade: () => {},
  fx: (v, upgraded) => [
    { k: 'text', key: 'cardfx.madScience', v: (v.block ?? 8) + (upgraded ? 1 : 0) },
  ],
  async play({ c, card, target }) {
    const type = card.madType ?? 'Attack';
    const rider = card.madRider ?? '';
    if (type === 'Attack') {
      if (!target) return;
      const hits = rider === 'Violence' ? 3 : 1;
      await Cmd.attack(c, { damage: card.vals.damage ?? 12, hits, attacker: c.playerCreature, card, target });
      if (!c.isInProgress) return;
      if (rider === 'Sapping') {
        await Cmd.applyPower(c, target, 'weak', 2, c.playerCreature, card);
        await Cmd.applyPower(c, target, 'vulnerable', 2, c.playerCreature, card);
      } else if (rider === 'Choking') {
        await Cmd.applyPower(c, target, 'strangle', 6, c.playerCreature, card);
      }
      return;
    }
    if (type === 'Skill') {
      await Cmd.gainBlock(c, c.playerCreature, card.vals.block ?? 8, M, card);
      if (rider === 'Energized') await Cmd.gainEnergy(c, 2);
      else if (rider === 'Wisdom') await Cmd.draw(c, 3);
      else if (rider === 'Chaos') {
        const generated = c.generateRandomCombatCard(() => true);
        if (generated) {
          generated.freeThisTurn = true;
          c.addGeneratedCardToHand(generated);
        }
      }
      return;
    }
    if (rider === 'Expertise') {
      await Cmd.applyPower(c, c.playerCreature, 'strength', 2, c.playerCreature, card);
      await Cmd.applyPower(c, c.playerCreature, 'dexterity', 2, c.playerCreature, card);
    } else if (rider === 'Curious') {
      await Cmd.applyPower(c, c.playerCreature, 'curious', 1, c.playerCreature, card);
    } else if (rider === 'Improvement') {
      await Cmd.applyPower(c, c.playerCreature, 'improvement', 1, c.playerCreature, card);
    }
  },
});

// Metamorphosis: 2-cost Event Skill, Exhaust. Add 3 (5) random Attacks to the draw pile; free this combat.
registerCard({
  id: 'metamorphosis',
  type: 'Skill',
  rarity: 'Event',
  target: 'Self',
  cost: 2,
  keywords: ['Exhaust'],
  base: { cards: 3 },
  upgrade: (v) => { v.cards = 5; },
  fx: (v) => [{ k: 'text', key: 'cardfx.metamorphosis', v: v.cards }],
  async play({ c, card }) {
    for (let i = 0; i < (card.vals.cards ?? 3); i++) {
      const attack = c.generateRandomCombatCard((d) => d.type === 'Attack');
      if (!attack) break;
      attack.freeThisCombat = true;
      const generated = c.generateCard(attack.defId, 'draw', { upgraded: attack.upgraded });
      c.drawPile.splice(c.drawPile.indexOf(generated), 1);
      c.insertRandomIntoDraw(generated);
    }
  },
});

// Enlightenment: 0-cost Event Skill. Reduce the cost of ALL cards in hand to 1 this turn (combat if upgraded).
registerCard({
  id: 'enlightenment',
  type: 'Skill',
  rarity: 'Event',
  target: 'Self',
  cost: 0,
  base: {},
  upgrade: () => {},
  fx: (_v, upgraded) => [{ k: 'text', key: upgraded ? 'cardfx.enlightenmentPlus' : 'cardfx.enlightenment' }],
  async play({ c, card }) {
    for (const h of [...c.hand]) {
      if (h === card) continue;
      if (card.upgraded) c.capCostOverride(h, 1);
      else if (h.cost >= 0) h.costOverrideThisTurn = 1;
    }
  },
});

// Caltrops: 1-cost Event Power. Whenever you are attacked, deal 3 (5) damage back (ThornsPower).
registerCard({
  id: 'caltrops',
  type: 'Power',
  rarity: 'Event',
  target: 'Self',
  cost: 1,
  base: { thorns: 3 },
  upgrade: (v) => { v.thorns += 2; },
  fx: (v) => [{ k: 'gain', power: 'thorns', v: v.thorns }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'thorns', card.vals.thorns ?? 3, c.playerCreature, card);
  },
});

// Clash: 0-cost Event Attack. Can only be played if every card in your hand is an Attack. Deal 14 (18) damage.
registerCard({
  id: 'clash',
  type: 'Attack',
  rarity: 'Event',
  target: 'AnyEnemy',
  cost: 0,
  base: { damage: 14 },
  upgrade: (v) => { v.damage += 4; },
  fx: (v) => [dmgFx(v.damage)],
  canPlay({ c, card }: PlayCheckCtx) {
    // Every card in hand (excluding this one) must be an Attack.
    for (const h of c.hand) {
      if (h === card) continue;
      if (getCardDef(h.defId).type !== 'Attack') return 'reason.clash';
    }
    return null;
  },
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
  },
});

// Distraction: 1-cost (upgrade 0) Event Skill, Exhaust. Add a random Skill into your hand; free this turn.
registerCard({
  id: 'distraction',
  type: 'Skill',
  rarity: 'Event',
  target: 'Self',
  cost: 1,
  upgradeCost: 0,
  keywords: ['Exhaust'],
  base: {},
  upgrade: () => {},
  fx: () => [{ k: 'text', key: 'cardfx.distraction' }],
  async play({ c }) {
    const generated = c.generateRandomCombatCard((d) => d.type === 'Skill');
    if (!generated) return;
    generated.freeThisTurn = true;
    c.addGeneratedCardToHand(generated);
  },
});

// DualWield: 1-cost Event Skill. Choose an Attack or Power in hand; add 1 (2) copies to your hand.
registerCard({
  id: 'dual_wield',
  type: 'Skill',
  rarity: 'Event',
  target: 'Self',
  cost: 1,
  base: { copies: 1 },
  upgrade: (v) => { v.copies = 2; },
  fx: (v) => [{ k: 'text', key: 'cardfx.dualWield', v: v.copies }],
  async play({ c, card }) {
    const pool = c.hand.filter((h) => h !== card && (getCardDef(h.defId).type === 'Attack' || getCardDef(h.defId).type === 'Power'));
    const chosen = await c.ui.chooseCard('dualWield', pool);
    if (!chosen) return;
    const copies = card.vals.copies ?? 1;
    for (let i = 0; i < copies; i++) c.generateCardCopy(chosen, 'hand');
  },
});

// Entrench: 2-cost (upgrade 1) Event Skill. Double your Block.
registerCard({
  id: 'entrench',
  type: 'Skill',
  rarity: 'Event',
  target: 'Self',
  cost: 2,
  upgradeCost: 1,
  gainsBlock: true,
  base: {},
  upgrade: () => {},
  fx: () => [{ k: 'text', key: 'cardfx.entrench' }],
  async play({ c, card }) {
    await Cmd.gainBlock(c, c.playerCreature, c.playerCreature.block, UNPOWERED | M, card);
  },
});

// HelloWorld: 1-cost Event Power. At the start of your turn, add a random Common card into your hand. Upgraded: Innate.
registerCard({
  id: 'hello_world',
  type: 'Power',
  rarity: 'Event',
  target: 'Self',
  cost: 1,
  upgradeAddKeywords: ['Innate'],
  base: {},
  upgrade: () => {},
  fx: () => [{ k: 'gain', power: 'hello_world', v: 1 }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'hello_world', 1, c.playerCreature, card);
  },
});

// Outmaneuver: 1-cost Event Skill. Next turn, gain 2 (3) Energy.
registerCard({
  id: 'outmaneuver',
  type: 'Skill',
  rarity: 'Event',
  target: 'Self',
  cost: 1,
  base: { energy: 2 },
  upgrade: (v) => { v.energy = 3; },
  fx: (v) => [{ k: 'energy', v: v.energy }],
  async play({ c, card }) {
    await Cmd.applyPower(c, c.playerCreature, 'energy_next_turn', card.vals.energy ?? 2, c.playerCreature, card);
  },
});

// Rebound: 1-cost Event Attack. Deal 9 (12) damage; put the next card you play this turn on top of your draw pile.
registerCard({
  id: 'rebound',
  type: 'Attack',
  rarity: 'Event',
  target: 'AnyEnemy',
  cost: 1,
  base: { damage: 9 },
  upgrade: (v) => { v.damage += 3; },
  fx: (v) => [dmgFx(v.damage), { k: 'gain', power: 'rebound', v: 1 }],
  async play({ c, card, target }) {
    await Cmd.attack(c, { damage: card.vals.damage!, attacker: c.playerCreature, card, target });
    if (c.isInProgress) await Cmd.applyPower(c, c.playerCreature, 'rebound', 1, c.playerCreature, card);
  },
});

// RipAndTear: 1-cost Event Attack. Deal 7 (9) damage to a random enemy twice.
registerCard({
  id: 'rip_and_tear',
  type: 'Attack',
  rarity: 'Event',
  target: 'RandomEnemy',
  cost: 1,
  base: { damage: 7 },
  upgrade: (v) => { v.damage += 2; },
  fx: (v) => [dmgFx(v.damage, 2, false, true)],
  async play({ c, card }) {
    await Cmd.attack(c, { damage: card.vals.damage!, hits: 2, random: true, attacker: c.playerCreature, card });
  },
});

// Stack: 1-cost Event Skill. Gain Block equal to the number of cards in your discard pile (+3 if upgraded).
registerCard({
  id: 'stack',
  type: 'Skill',
  rarity: 'Event',
  target: 'Self',
  cost: 1,
  gainsBlock: true,
  base: { bonus: 0 },
  upgrade: (v) => { v.bonus = 3; },
  fx: (v) => [{ k: 'text', key: 'cardfx.stack', v: v.bonus ?? 0 }],
  async play({ c, card }) {
    const block = c.discardPile.length + (card.vals.bonus ?? 0);
    await Cmd.gainBlock(c, c.playerCreature, block, M, card);
  },
});

// ---------------------------------------------------------------------------
// Event curses / status
// ---------------------------------------------------------------------------

// Normality: Unplayable curse. Cannot play more than 3 cards this turn while in hand.
registerCard({
  id: 'normality',
  type: 'Curse',
  rarity: 'Curse',
  target: 'Self',
  cost: -1,
  keywords: ['Unplayable'],
  base: {},
  fx: () => [],
});

// Decay: Unplayable curse. At the end of your turn in hand, take 2 damage.
registerCard({
  id: 'decay',
  type: 'Curse',
  rarity: 'Curse',
  target: 'Self',
  cost: -1,
  keywords: ['Unplayable'],
  base: { damage: 2 },
  fx: (v) => [dmgFx(v.damage ?? 2)],
  async onTurnEndInHand(c: any, card: CardInst) {
    if (!c.playerCreature.alive) return;
    await c.damage([c.playerCreature], card.vals.damage ?? 2, UNPOWERED | M, c.playerCreature, card);
  },
});

// Regret: Unplayable curse. At the end of your turn in hand, lose HP equal to the number of cards in hand.
registerCard({
  id: 'regret',
  type: 'Curse',
  rarity: 'Curse',
  target: 'Self',
  cost: -1,
  keywords: ['Unplayable'],
  base: { damage: 0 },
  fx: () => [{ k: 'text', key: 'cardfx.regret' }],
  async onTurnEndInHand(c: any, card: CardInst) {
    if (!c.playerCreature.alive) return;
    const count = c.hand.length;
    await c.damage([c.playerCreature], count, VP.Unblockable | UNPOWERED | M, c.playerCreature, card);
  },
});

// Shame: Unplayable curse. At the end of your turn in hand, gain 1 Frail (skips the first duration tick).
registerCard({
  id: 'shame',
  type: 'Curse',
  rarity: 'Curse',
  target: 'Self',
  cost: -1,
  keywords: ['Unplayable'],
  base: { frail: 1 },
  fx: (v) => [applyFx('frail', v.frail ?? 1, 'self')],
  async onTurnEndInHand(c: any, card: CardInst) {
    if (!c.playerCreature.alive) return;
    const already = c.playerCreature.hasPower('frail');
    await c.applyPower(c.playerCreature, 'frail', 1, null, card);
    if (!already) {
      const pw = c.playerCreature.getPower('frail');
      if (pw) {
        pw.data = pw.data ?? {};
        pw.data.skipTick = true;
      }
    }
  },
});

// Doubt: Unplayable curse. At the end of your turn in hand, gain 1 Weak (skips the first duration tick).
registerCard({
  id: 'doubt',
  type: 'Curse',
  rarity: 'Curse',
  target: 'Self',
  cost: -1,
  keywords: ['Unplayable'],
  base: { weak: 1 },
  fx: (v) => [applyFx('weak', v.weak ?? 1, 'self')],
  async onTurnEndInHand(c: any, card: CardInst) {
    if (!c.playerCreature.alive) return;
    const already = c.playerCreature.hasPower('weak');
    await c.applyPower(c.playerCreature, 'weak', 1, null, card);
    if (!already) {
      const pw = c.playerCreature.getPower('weak');
      if (pw) {
        pw.data = pw.data ?? {};
        pw.data.skipTick = true;
      }
    }
  },
});

// Debt: Unplayable curse. At the end of your turn in hand, lose 10 Gold (minimum 0).
registerCard({
  id: 'debt',
  type: 'Curse',
  rarity: 'Curse',
  target: 'Self',
  cost: -1,
  keywords: ['Unplayable'],
  base: { gold: 10 },
  fx: (v) => [{ k: 'text', key: 'cardfx.debt', v: v.gold ?? 10 }],
  onTurnEndInHand(c: any) {
    const run = c.run as any;
    if (!run || typeof run.player?.gold !== 'number') return;
    const loss = Math.min(10, run.player.gold);
    run.player.gold -= loss;
    c.addLog('run.lostGold', { amount: loss }, 'bad');
  },
});

// BadLuck: Eternal, Unplayable curse. At the end of your turn in hand, take 13 damage.
registerCard({
  id: 'bad_luck',
  type: 'Curse',
  rarity: 'Curse',
  target: 'Self',
  cost: -1,
  keywords: ['Eternal', 'Unplayable'],
  base: { damage: 13 },
  fx: (v) => [dmgFx(v.damage ?? 13)],
  async onTurnEndInHand(c: any, card: CardInst) {
    if (!c.playerCreature.alive) return;
    await c.damage([c.playerCreature], card.vals.damage ?? 13, VP.Unblockable | UNPOWERED | M, c.playerCreature, card);
  },
});

// Clumsy: Unplayable, Ethereal curse.
registerCard({
  id: 'clumsy',
  type: 'Curse',
  rarity: 'Curse',
  target: 'Self',
  cost: -1,
  keywords: ['Unplayable', 'Ethereal'],
  base: {},
  fx: () => [],
});

// ---------------------------------------------------------------------------
// Quest cards
// ---------------------------------------------------------------------------

// LanternKey: Quest card (The Lantern Key). Unplayable. Triggers War Historian Repy next act.
registerCard({
  id: 'lantern_key',
  type: 'Quest',
  rarity: 'Quest',
  target: 'Self',
  cost: -1,
  keywords: ['Unplayable'],
  base: {},
  fx: () => [],
});

// SpoilsMap: Quest card (The Legends Were True). Unplayable.
registerCard({
  id: 'spoils_map',
  type: 'Quest',
  rarity: 'Quest',
  target: 'Self',
  cost: -1,
  keywords: ['Unplayable'],
  base: {},
  fx: () => [],
});

// Exported for tests / events.
export const EVENT_CARD_POOL: string[] = [
  'ultimate_strike', 'ultimate_defend', 'exterminate', 'squash', 'mighty_weapon', 'mighty_shield',
  'feeding_frenzy', 'dingy_dagger', 'mad_science', 'metamorphosis', 'enlightenment', 'caltrops', 'clash',
  'distraction', 'dual_wield', 'entrench', 'hello_world', 'outmaneuver', 'rebound', 'rip_and_tear', 'stack',
  'normality', 'decay', 'regret', 'shame', 'doubt', 'debt', 'bad_luck', 'clumsy', 'lantern_key', 'spoils_map',
];

void cardDisplayName;
void cardHasKeyword;
void upgradeCardInstance;
