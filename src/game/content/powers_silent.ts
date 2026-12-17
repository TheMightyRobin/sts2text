/**
 * Silent (猎人) power definitions. Numbers and hook logic are ported from
 * sts2-sim Models/Powers/*.cs, which mirror MegaCrit.Sts2.Core.Models.Powers.*
 * (game baseline v0.115.0 / decompiled).
 */

import { registerPower } from '../registry';
import { VP, isPoweredAttack, Cmd, cardHasTag } from '../combat';

// ---------------------------------------------------------------------------
// Offensive / engine powers
// ---------------------------------------------------------------------------

// Accuracy: Shivs deal +Amount damage.
registerPower({
  id: 'accuracy',
  type: 'Buff',
  stack: 'counter',
  modifyDamageAdditive(_c, p, _target, _amount, props, dealer, card) {
    if (dealer !== p.owner) return 0;
    if (!isPoweredAttack(props) || !card || !cardHasTag(card, 'Shiv')) return 0;
    return p.amount;
  },
});

// Accelerant: marker read by poison's trigger to repeat (handled in triggerPoison).
registerPower({
  id: 'accelerant',
  type: 'Buff',
  stack: 'counter',
});

// Afterimage: whenever you play a card, gain Amount block.
registerPower({
  id: 'afterimage',
  type: 'Buff',
  stack: 'counter',
  beforeCardPlayed(c, p, play) {
    const card = play?.card;
    if (card && play.player === p.owner) (card.runtime ??= {}).afterimage = p.amount;
  },
  async afterCardPlayed(c, p, play) {
    const amt = play?.card?.runtime?.afterimage;
    if (!amt) return;
    play.card.runtime!.afterimage = 0;
    await Cmd.gainBlock(c, p.owner, amt, VP.Unpowered, null);
  },
});

// Anticipate: temporary Dexterity until the end of the player's turn.
registerPower({
  id: 'anticipate',
  type: 'Buff',
  stack: 'counter',
  modifyBlockAdditive(_c, p, target, _amount, props, card) {
    const ownedSource = card ? p.owner.isPlayer : target === p.owner;
    return ownedSource && (props & VP.Unpowered) === 0 ? p.amount : 0;
  },
  afterSideTurnEnd(c, p, side, participants) {
    if (side === 'player' && participants.includes(p.owner)) c.removePower(p);
  },
});

// Burst: the next played card is doubled when it is a Skill; any card consumes one stack.
registerPower({
  id: 'burst',
  type: 'Buff',
  stack: 'counter',
  modifyCardPlayCount(_c, p, card) {
    return card.type === 'Skill' ? 1 : 0;
  },
  afterModifyingCardPlayCount(c, p) {
    c.tickDownDuration(p);
  },
  afterSideTurnEnd(c, p, _side, participants) {
    if (participants.includes(p.owner)) c.removePower(p);
  },
});

// Corrosive Wave: whenever you draw a card this turn, apply Amount poison to all enemies.
registerPower({
  id: 'corrosive_wave',
  type: 'Buff',
  stack: 'counter',
  async afterCardDrawn(c, p) {
    for (const e of [...c.hittableEnemies()]) await c.applyPower(e, 'poison', p.amount, p.owner, null);
  },
  afterSideTurnEnd(c, p, side, participants) {
    if (side === 'player' && participants.includes(p.owner)) c.removePower(p);
  },
});

// Double Damage: powered Attacks deal double damage (used by Shadow Step).
registerPower({
  id: 'double_damage',
  type: 'Buff',
  stack: 'counter',
  modifyDamageMultiplicative(_c, p, _target, _amount, props, dealer, card) {
    return dealer === p.owner && isPoweredAttack(props) && card ? 2 : 1;
  },
  afterSideTurnEnd(c, p, _side, participants) {
    if (participants.includes(p.owner)) c.tickDownDuration(p);
  },
});

// Envenom: unblocked powered Attacks apply Amount poison to the target.
registerPower({
  id: 'envenom',
  type: 'Buff',
  stack: 'counter',
  async afterDamageGiven(c, p, dealer, result, props, target) {
    if (dealer === p.owner && isPoweredAttack(props) && result.unblocked > 0) {
      await c.applyPower(target, 'poison', p.amount, p.owner, null);
    }
  },
});

// Fan of Knives: marker power that makes the owner's Shivs hit all enemies.
registerPower({
  id: 'fan_of_knives',
  type: 'Buff',
  stack: 'single',
});

// Free Skill: the next owned Skill in hand/play costs 0; consumed before a Skill is played.
registerPower({
  id: 'free_skill',
  type: 'Buff',
  stack: 'counter',
  modifyEnergyCost(_c, p, card, cost) {
    if (card.type === 'Skill' && (card.pile === 'hand' || card.pile === 'play')) return 0;
    return null;
  },
  beforeCardPlayed(c, p, play) {
    const card = play?.card;
    if (card && card.type === 'Skill' && (card.pile === 'hand' || card.pile === 'play')) {
      c.tickDownDuration(p);
    }
  },
});

// Infinite Blades: at the start of your turn, add Amount Shivs to your hand.
registerPower({
  id: 'infinite_blades',
  type: 'Buff',
  stack: 'counter',
  beforeHandDraw(c, p) {
    for (let i = 0; i < p.amount; i++) c.generateCard('shiv', 'hand');
  },
});

// Master Planner: Skills you play become Sly.
registerPower({
  id: 'master_planner',
  type: 'Buff',
  stack: 'single',
  afterCardPlayed(_c, p, play) {
    const card = play?.card;
    if (card && card.type === 'Skill' && play.player === p.owner) {
      card.extraKeywords = [...(card.extraKeywords ?? []), 'Sly'];
    }
  },
});

// Nightmare: at the start of your next turn, add Amount copies of the selected card to hand.
registerPower({
  id: 'nightmare',
  type: 'Buff',
  stack: 'counter',
  beforeHandDraw(c, p) {
    const sel = p.data?.selected as { defId: string; upgraded: boolean } | undefined;
    if (!sel) return;
    for (let i = 0; i < p.amount; i++) c.generateCard(sel.defId, 'hand', { upgraded: sel.upgraded });
    c.removePower(p);
  },
});

// Noxious Fumes: at the start of your turn, apply Amount poison to all enemies.
registerPower({
  id: 'noxious_fumes',
  type: 'Buff',
  stack: 'counter',
  async afterSideTurnStart(c, p, _side, participants) {
    if (!participants.includes(p.owner)) return;
    for (const e of [...c.hittableEnemies()]) await c.applyPower(e, 'poison', p.amount, p.owner, null);
  },
});

// Phantom Blades: the first Shiv played each turn deals +Amount damage (retain approximated away).
registerPower({
  id: 'phantom_blades',
  type: 'Buff',
  stack: 'counter',
  modifyDamageAdditive(c, p, _target, _amount, props, dealer, card) {
    if (dealer !== p.owner || !isPoweredAttack(props) || !card || !cardHasTag(card, 'Shiv')) return 0;
    if (p.data?.shivBonusUsed) return 0;
    p.data = { shivBonusUsed: true };
    return p.amount;
  },
  afterSideTurnStart(c, p, _side, participants) {
    if (participants.includes(p.owner)) p.data = {};
  },
});

// Piercing Wail: temporary Strength down until the end of the enemy's turn.
registerPower({
  id: 'piercing_wail',
  type: 'Debuff',
  stack: 'counter',
  modifyDamageAdditive(_c, p, _target, _amount, props, dealer) {
    if (p.owner !== dealer) return 0;
    if (!isPoweredAttack(props)) return 0;
    return -p.amount;
  },
  afterSideTurnEnd(c, p, side, participants) {
    if (side === 'enemy' && participants.includes(p.owner)) c.removePower(p);
  },
});

// Serpent Form: whenever you play a card, deal Amount damage to a random enemy.
registerPower({
  id: 'serpent_form',
  type: 'Buff',
  stack: 'counter',
  beforeCardPlayed(c, p, play) {
    const card = play?.card;
    if (card && play.player === p.owner) (card.runtime ??= {}).serpent = p.amount;
  },
  async afterCardPlayed(c, p, play) {
    const amt = play?.card?.runtime?.serpent;
    if (!amt) return;
    play.card.runtime!.serpent = 0;
    const tgt = c.rngs.combatTargets.nextItem(c.hittableEnemies());
    if (tgt) await c.damage([tgt], amt, VP.Unpowered, p.owner, null);
  },
});

// Shadow Step: at the start of your next turn, apply Double Damage, then remove.
registerPower({
  id: 'shadow_step',
  type: 'Buff',
  stack: 'counter',
  async afterSideTurnStart(c, p, _side, participants) {
    if (!participants.includes(p.owner)) return;
    await c.applyPower(p.owner, 'double_damage', p.amount, p.owner, null);
    c.removePower(p);
  },
});

// Shadowmeld: double block this turn.
registerPower({
  id: 'shadowmeld',
  type: 'Buff',
  stack: 'counter',
  modifyBlockMultiplicative(_c, p, target) {
    return target === p.owner ? 2 ** p.amount : 1;
  },
  afterSideTurnEnd(c, p, side, participants) {
    if (side === 'player' && participants.includes(p.owner)) c.removePower(p);
  },
});

// Speedster: whenever you draw a card (not the start-of-turn hand draw), deal Amount to all.
registerPower({
  id: 'speedster',
  type: 'Buff',
  stack: 'counter',
  async afterCardDrawn(c, p, _card, fromHandDraw) {
    if (fromHandDraw || c.side !== 'player') return;
    await c.damage(c.hittableEnemies(), p.amount, VP.Unpowered, p.owner, null);
  },
});

// The Hunt: visual marker that a Fatal was achieved (reward handled by the card).
registerPower({
  id: 'the_hunt',
  type: 'Buff',
  stack: 'counter',
});

// Tools of the Trade: draw one extra card at turn start, then discard one.
registerPower({
  id: 'tools_of_the_trade',
  type: 'Buff',
  stack: 'counter',
  modifyHandDraw(_c, p, count) {
    return count + p.amount;
  },
  async afterPlayerTurnStart(c, p) {
    const chosen = await Cmd.selectFromHand(c, 'tools_of_the_trade', [...c.hand]);
    if (chosen) await c.discardCard(chosen);
  },
});

// Tracking: powered Attacks against a Weak enemy deal +Amount% damage.
registerPower({
  id: 'tracking',
  type: 'Buff',
  stack: 'counter',
  modifyDamageMultiplicative(_c, p, target, _amount, props, dealer, card) {
    if (dealer !== p.owner || !isPoweredAttack(props) || !card) return 1;
    if (!target || !target.getPower('weak')) return 1;
    return 1 + p.amount / 100;
  },
});

// Well Laid Plans: keep your hand from being flushed at turn end.
registerPower({
  id: 'well_laid_plans',
  type: 'Buff',
  stack: 'single',
  shouldFlush() {
    return false;
  },
});

// Retain Hand: keep the whole hand this turn; ticks down at player turn end.
registerPower({
  id: 'retain_hand',
  type: 'Buff',
  stack: 'counter',
  shouldFlush() {
    return false;
  },
  afterSideTurnEnd(c, p, side, participants) {
    if (side === 'player' && participants.includes(p.owner)) c.tickDownDuration(p);
  },
});

// Wraith Form: at the start of your turn, lose Amount Dexterity.
registerPower({
  id: 'wraith_form',
  type: 'Debuff',
  stack: 'counter',
  async afterSideTurnStart(c, p, _side, participants) {
    if (!participants.includes(p.owner)) return;
    await c.applyPower(p.owner, 'dexterity', -p.amount, p.owner, null);
  },
});

// Block Next Turn: at the start of your next turn, gain stored block.
registerPower({
  id: 'block_next_turn',
  type: 'Buff',
  stack: 'counter',
  async afterPlayerTurnStart(c, p) {
    await Cmd.gainBlock(c, p.owner, p.amount, VP.Unpowered, null);
    c.removePower(p);
  },
});

// ---------------------------------------------------------------------------
// Multiplayer-only markers (never used in single player; registered so card
// definitions resolve). Real behaviour is out of scope for the alpha slice.
// ---------------------------------------------------------------------------
for (const id of ['concoct', 'fade', 'flanking', 'sneaky']) {
  registerPower({ id, type: 'Buff', stack: 'counter' });
}
