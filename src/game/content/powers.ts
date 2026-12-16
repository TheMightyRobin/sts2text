/**
 * Power definitions. Numbers and hook logic are ported from sts2-sim Models/Powers/*.cs
 * (which mirror MegaCrit.Sts2.Core.Models.Powers.*).
 */

import { registerPower } from '../registry';
import { VP, isPoweredAttack, Cmd, type Combat, type Creature, type PowerInst, type CardInst, type DamageResult } from '../combat';
import type { Side } from '../types';

// ---- core stat powers ----

registerPower({
  id: 'strength',
  type: 'Buff',
  stack: 'counter',
  allowNegative: true,
  modifyDamageAdditive(_c, p, _target, _amount, props, dealer) {
    if (p.owner !== dealer) return 0;
    if (!isPoweredAttack(props)) return 0;
    return p.amount;
  },
});

registerPower({
  id: 'dexterity',
  type: 'Buff',
  stack: 'counter',
  allowNegative: true,
  modifyBlockAdditive(_c, p, target, _amount, props, card) {
    // C#: ownedSource = cardSource != null ? cardSource.Owner.Creature == Owner : target == Owner
    // For the single player, only the player's own powered cards / moves get dexterity.
    const ownedSource = card ? p.owner.isPlayer : target === p.owner;
    return ownedSource && (props & VP.Unpowered) === 0 ? p.amount : 0;
  },
});

function durationTickOnEnemySideEnd(c: Combat, p: PowerInst, side: Side): void {
  if (side === 'enemy') c.tickDownDuration(p);
}

registerPower({
  id: 'vulnerable',
  type: 'Debuff',
  stack: 'counter',
  modifyDamageMultiplicative(_c, p, target, _amount, props) {
    if (target !== p.owner) return 1;
    if (!isPoweredAttack(props)) return 1;
    return 1.5;
  },
  afterSideTurnEnd(c, p, side) {
    durationTickOnEnemySideEnd(c, p, side);
  },
});

registerPower({
  id: 'weak',
  type: 'Debuff',
  stack: 'counter',
  modifyDamageMultiplicative(_c, p, _target, _amount, props, dealer) {
    if (dealer !== p.owner || !isPoweredAttack(props)) return 1;
    return 0.75;
  },
  afterSideTurnEnd(c, p, side) {
    durationTickOnEnemySideEnd(c, p, side);
  },
});

registerPower({
  id: 'frail',
  type: 'Debuff',
  stack: 'counter',
  modifyBlockMultiplicative(_c, p, target, _amount, props) {
    return target === p.owner && (props & (VP.Move | VP.Unpowered)) === VP.Move ? 0.75 : 1;
  },
  afterSideTurnEnd(c, p, side) {
    durationTickOnEnemySideEnd(c, p, side);
  },
});

registerPower({
  id: 'shrink',
  type: 'Debuff',
  stack: 'single',
  allowNegative: true,
  modifyDamageMultiplicative(_c, p, _target, _amount, props, dealer) {
    return dealer === p.owner && isPoweredAttack(props) ? 0.7 : 1;
  },
});

registerPower({
  id: 'poison',
  type: 'Debuff',
  stack: 'counter',
  async afterSideTurnStart(c, p: PowerInst, _side: Side, participants: Creature[]) {
    if (!participants.includes(p.owner)) return;
    const owner = p.owner;
    // PoisonPower.Trigger: deal `Amount` unblockable unpowered damage, then reduce by 1, repeated while alive.
    while (owner.alive && p.amount > 0) {
      await c.damage([owner], p.amount, VP.Unblockable | VP.Unpowered, null, null);
      if (!owner.alive) break;
      p.amount -= 1;
      if (p.amount <= 0) {
        c.removePower(p);
        break;
      }
    }
  },
});

registerPower({
  id: 'ritual',
  type: 'Buff',
  stack: 'counter',
  afterApplied(_c, p) {
    // First enemy-turn end after being applied is skipped.
    p.data = { skipFirst: p.owner.side === 'enemy' };
  },
  async afterSideTurnEnd(c, p, _side, participants: Creature[]) {
    if (!participants.includes(p.owner) || !p.owner.alive) return;
    if (p.data?.skipFirst) {
      p.data.skipFirst = false;
      return;
    }
    await Cmd.applyPower(c, p.owner, 'strength', p.amount, p.owner, null);
  },
});

// ---- Ironclad powers ----

registerPower({
  id: 'no_draw',
  type: 'Debuff',
  stack: 'single',
  shouldDraw(_c, _p, fromHandDraw) {
    return fromHandDraw;
  },
  afterSideTurnEnd(c, p, _side, participants: Creature[]) {
    if (participants.includes(p.owner)) c.removePower(p);
  },
});

registerPower({
  id: 'flame_barrier',
  type: 'Buff',
  stack: 'counter',
  async afterDamageReceived(c, p, target, result: DamageResult, props, dealer) {
    if (target === p.owner && dealer && isPoweredAttack(props)) {
      await c.damage([dealer], p.amount, VP.Unpowered, p.owner, null);
    }
    void result;
  },
  afterSideTurnEnd(c, p, side) {
    if (p.owner.side !== side) c.removePower(p);
  },
});

registerPower({
  id: 'feel_no_pain',
  type: 'Buff',
  stack: 'counter',
  async afterCardExhausted(c, p, card: CardInst) {
    // Single-player: any exhausted card belongs to the player, whose creature is the owner.
    if (!p.owner.isPlayer) return;
    await c.gainBlock(p.owner, p.amount, VP.Unpowered, null);
  },
});

registerPower({
  id: 'rage',
  type: 'Buff',
  stack: 'counter',
  async afterCardPlayed(c, p, play) {
    if (p.owner.isPlayer && play.card && isAttackCard(play.card)) {
      await c.gainBlock(p.owner, p.amount, VP.Unpowered, null);
    }
  },
  afterSideTurnEnd(c, p, _side, participants: Creature[]) {
    if (participants.includes(p.owner)) c.removePower(p);
  },
});

function isAttackCard(card: CardInst): boolean {
  // Lazy import avoided: check via registry through a dynamic read of the def's type marker.
  return cardRuntimeType(card) === 'Attack';
}

import { getCardDef } from '../registry';
function cardRuntimeType(card: CardInst): string {
  return getCardDef(card.defId).type;
}

registerPower({
  id: 'rupture',
  type: 'Buff',
  stack: 'counter',
  beforeCardPlayed(c, p, play) {
    // Only the player's own cards while it's the player's side.
    if (p.owner.isPlayer && c.side === 'player') {
      if (!p.data) p.data = {};
      if (!p.data.pending) p.data.pending = new Map<CardInst, number>();
      p.data.pending.set(play.card, 0);
    }
  },
  async afterDamageReceived(c, p, target, result: DamageResult, _props, _dealer, cardSource: CardInst | null) {
    if (target !== p.owner || result.unblocked <= 0) return;
    if (c.side !== p.owner.side) return;
    const pending: Map<CardInst, number> | undefined = p.data?.pending;
    if (!cardSource || !pending || !pending.has(cardSource)) {
      await Cmd.applyPower(c, p.owner, 'strength', p.amount, p.owner, null);
    } else {
      pending.set(cardSource, (pending.get(cardSource) ?? 0) + p.amount);
    }
  },
  async afterCardPlayed(c, p, play) {
    const pending: Map<CardInst, number> | undefined = p.data?.pending;
    if (pending && pending.has(play.card)) {
      const strength = pending.get(play.card)!;
      pending.delete(play.card);
      if (strength > 0) await Cmd.applyPower(c, p.owner, 'strength', strength, p.owner, null);
    }
  },
});

registerPower({
  id: 'free_attack',
  type: 'Buff',
  stack: 'counter',
  modifyEnergyCost(_c, p, card: CardInst, cost) {
    if (!p.owner.isPlayer) return null;
    if (cardRuntimeType(card) !== 'Attack') return null;
    if (card.pile !== 'hand' && card.pile !== 'play') return null;
    return 0;
  },
  beforeCardPlayed(c, p, play) {
    if (!p.owner.isPlayer) return;
    if (cardRuntimeType(play.card) !== 'Attack') return;
    if (play.card.pile !== 'hand' && play.card.pile !== 'play') return;
    p.amount -= 1;
    if (p.amount <= 0) c.removePower(p);
  },
});

registerPower({
  id: 'demon_form',
  type: 'Buff',
  stack: 'counter',
  async afterSideTurnStart(c, p, _side, participants: Creature[]) {
    if (participants.includes(p.owner)) {
      await Cmd.applyPower(c, p.owner, 'strength', p.amount, p.owner, null);
    }
  },
});

registerPower({
  id: 'barricade',
  type: 'Buff',
  stack: 'single',
  shouldClearBlock(_c, p, creature) {
    return creature !== p.owner;
  },
});

registerPower({
  id: 'juggernaut',
  type: 'Buff',
  stack: 'counter',
  async afterBlockGained(c, p, creature: Creature, amount: number) {
    if (amount <= 0 || creature !== p.owner) return;
    const enemies = c.hittableEnemies();
    if (enemies.length === 0) return;
    const target = c.rngs.combatTargets.nextItem(enemies)!;
    await c.damage([target], p.amount, VP.Unpowered, p.owner, null);
  },
});

registerPower({
  id: 'dark_embrace',
  type: 'Buff',
  stack: 'counter',
  async afterCardExhausted(c, p, _card, causedByEthereal) {
    if (!p.owner.isPlayer) return;
    if (causedByEthereal) {
      if (!p.data) p.data = {};
      p.data.etherealExhausts = (p.data.etherealExhausts ?? 0) + 1;
    } else {
      await c.drawCards(p.amount, false);
    }
  },
  async afterSideTurnEnd(c, p, _side, participants: Creature[]) {
    if (!participants.includes(p.owner)) return;
    const deferred: number = p.data?.etherealExhausts ?? 0;
    if (p.data) p.data.etherealExhausts = 0;
    if (deferred > 0) await c.drawCards(p.amount * deferred, false);
  },
});

registerPower({
  id: 'curl_up',
  type: 'Buff',
  stack: 'counter',
  afterDamageReceived(_c, p, target, _result, props, _dealer, card) {
    if (target === p.owner && card && isPoweredAttack(props)) {
      if (p.data?.triggeringCard == null || p.data.triggeringCard === card) {
        if (!p.data) p.data = {};
        p.data.triggeringCard = card;
      }
    }
  },
  async afterCardPlayed(c, p, play) {
    if (play.card !== p.data?.triggeringCard) return;
    if (!p.owner.powers.includes(p)) return;
    await c.gainBlock(p.owner, p.amount, VP.Unpowered, null);
    c.removePower(p);
  },
});

registerPower({
  id: 'strength_down_turn', // placeholder for temporary strength (unused in alpha)
  type: 'Debuff',
  stack: 'counter',
});
