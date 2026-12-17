/**
 * Power definitions. Numbers and hook logic are ported from sts2-sim Models/Powers/*.cs
 * (which mirror MegaCrit.Sts2.Core.Models.Powers.*).
 */

import { registerPower, getCardDef } from '../registry';
import {
  VP,
  isPoweredAttack,
  Cmd,
  cardHasTag,
  cardHasKeyword,
  unstableShuffle,
  MoveState,
  makeCard,
  type Combat,
  type Creature,
  type PowerInst,
  type CardInst,
  type DamageResult,
} from '../combat';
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
  modifyDamageMultiplicative(_c, p, target, _amount, props, dealer) {
    if (target !== p.owner) return 1;
    if (!isPoweredAttack(props)) return 1;
    // Cruelty: attacker's CrueltyPower adds 1% per point to the Vulnerable multiplier.
    const cruelty = dealer?.getPower?.('cruelty')?.amount ?? 0;
    return 1.5 + cruelty / 100;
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

/**
 * STS2 PoisonPower.Trigger: trigger min(Amount, 1 + accelerant-on-opponents) times,
 * each dealing the current Amount as unblockable unpowered damage, reducing it by 1.
 * Exported so the Outbreak card can force a trigger mid-turn.
 */
export async function triggerPoison(c: any, p: PowerInst): Promise<void> {
  const owner = p.owner;
  const opponents = owner === c.playerCreature ? c.enemies : [c.playerCreature];
  const accel = opponents
    .filter((e: Creature) => e.alive)
    .reduce((s: number, e: Creature) => s + (e.getPower('accelerant')?.amount ?? 0), 0);
  const triggerCount = Math.min(p.amount, 1 + accel);
  for (let i = 0; i < triggerCount; i++) {
    if (!owner.alive) break;
    await c.damage([owner], p.amount, VP.Unblockable | VP.Unpowered, null, null);
    if (!owner.alive) break;
    p.amount -= 1;
    if (p.amount <= 0) {
      c.removePower(p);
      break;
    }
  }
}

registerPower({
  id: 'poison',
  type: 'Debuff',
  stack: 'counter',
  async afterSideTurnStart(c, p: PowerInst, _side: Side, participants: Creature[]) {
    if (!participants.includes(p.owner)) return;
    await triggerPoison(c, p);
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
    // Engine semantics: returning true prevents the block from being cleared.
    return creature === p.owner;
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
    if (p.owner.monster?.defId === 'louse_progenitor') p.owner.monster.props.curled = true;
    c.removePower(p);
  },
});

registerPower({
  id: 'strength_down_turn', // placeholder for temporary strength (unused in alpha)
  type: 'Debuff',
  stack: 'counter',
});

// ---------------------------------------------------------------------------
// Ironclad full-pool powers
// ---------------------------------------------------------------------------

function cardTypeOf(card: CardInst): string {
  return getCardDef(card.defId).type;
}

registerPower({
  id: 'aggression',
  type: 'Buff',
  stack: 'counter',
  afterPlayerTurnStart(c, p) {
    if (!p.owner.isPlayer) return;
    const attacks = c.discardPile.filter((card: CardInst) => cardTypeOf(card) === 'Attack');
    unstableShuffle(attacks, c.rngs.combatCardSelection);
    for (const card of attacks.slice(0, p.amount)) {
      if (c.hand.length >= 10) break;
      const idx = c.discardPile.indexOf(card);
      if (idx < 0) continue;
      c.discardPile.splice(idx, 1);
      card.pile = 'hand';
      c.hand.push(card);
      c.upgradeCardInCombat(card);
    }
  },
});

registerPower({
  id: 'colossus',
  type: 'Buff',
  stack: 'counter',
  modifyDamageMultiplicative(_c, p, target, _amount, props, dealer) {
    if (target !== p.owner || !isPoweredAttack(props)) return 1;
    return dealer?.getPower?.('vulnerable') ? 0.5 : 1;
  },
  afterSideTurnEnd(c, p, side) {
    if (side === 'enemy') c.tickDownDuration(p);
  },
});

registerPower({
  id: 'corruption',
  type: 'Buff',
  stack: 'single',
  modifyEnergyCost(_c, _p, card, _cost) {
    return cardTypeOf(card) === 'Skill' ? 0 : null;
  },
  modifyPlayResultPile(_c, _p, card, defaultPile) {
    return cardTypeOf(card) === 'Skill' ? 'exhaust' : defaultPile;
  },
});

registerPower({
  id: 'crimson_mantle',
  type: 'Buff',
  stack: 'counter',
  async afterPlayerTurnStart(c, p) {
    if (!p.owner.isPlayer) return;
    // CrimsonMantlePower: loses 1 HP (IncrementSelfDamage called once on play) then gains Amount Block.
    const selfDamage: number = p.data?.selfDamage ?? 1;
    if (selfDamage > 0) await c.damage([p.owner], selfDamage, VP.Unblockable | VP.Unpowered | VP.Move, p.owner, null);
    if (p.owner.alive) await c.gainBlock(p.owner, p.amount, VP.Unpowered, null);
  },
});

registerPower({
  id: 'cruelty',
  type: 'Buff',
  stack: 'counter',
});

registerPower({
  id: 'hellraiser',
  type: 'Buff',
  stack: 'single',
  async afterCardDrawn(c, p, card: CardInst) {
    if (!p.owner.isPlayer) return;
    if (card.pile !== 'hand' || !cardsContainsStrike(card)) return;
    if (!c.isInProgress || !c.hand.includes(card)) return;
    await c.autoPlayCard(card);
  },
});

function cardsContainsStrike(card: CardInst): boolean {
  return cardHasTag(card, 'Strike');
}

registerPower({
  id: 'inferno',
  type: 'Buff',
  stack: 'counter',
  async afterPlayerTurnStart(c, p) {
    if (!p.owner.isPlayer) return;
    // InfernoPower: self-damage is 1 HP per turn (IncrementSelfDamage called once on play).
    const selfDamage: number = p.data?.selfDamage ?? 1;
    if (selfDamage > 0) await c.damage([p.owner], selfDamage, VP.Unblockable | VP.Unpowered | VP.Move, p.owner, null);
  },
  async afterDamageReceived(c, p, target, result: DamageResult) {
    if (target !== p.owner || result.unblocked <= 0 || c.side !== 'player') return;
    const targets = c.hittableEnemies();
    if (targets.length > 0) await c.damage(targets, p.amount, VP.Unpowered, p.owner, null);
  },
});

registerPower({
  id: 'juggling',
  type: 'Buff',
  stack: 'counter',
  afterApplied(c, p) {
    p.data = { count: c.attacksPlayedThisTurn, card: null };
  },
  beforeCardPlayed(c, p, play) {
    if (!p.owner.isPlayer) return;
    if (cardTypeOf(play.card) !== 'Attack') return;
    p.data = p.data ?? {};
    p.data.count = (p.data.count ?? 0) + 1;
    if (p.data.count === 3) p.data.card = play.card;
  },
  afterCardPlayed(c, p, play) {
    if (!p.data?.card || p.data.card !== play.card) return;
    p.data.card = null;
    for (let i = 0; i < p.amount; i++) {
      c.generateCard(play.card.defId, 'hand', { upgraded: play.card.upgraded });
    }
  },
  afterPlayerTurnStart(_c, p) {
    p.data = p.data ?? {};
    p.data.count = 0;
    p.data.card = null;
  },
  afterSideTurnEnd(_c, p, side) {
    if (side === 'player') {
      p.data = p.data ?? {};
      p.data.count = 0;
      p.data.card = null;
    }
  },
});

registerPower({
  id: 'mangle',
  type: 'Debuff',
  stack: 'counter',
  async afterApplied(c, p) {
    await Cmd.applyPower(c, p.owner, 'strength', -p.amount, p.owner, null);
  },
  async afterSideTurnEnd(c, p, side, participants: Creature[]) {
    if (side === 'enemy' && participants.includes(p.owner)) {
      await Cmd.applyPower(c, p.owner, 'strength', p.amount, p.owner, null);
      c.removePower(p);
    }
  },
});

registerPower({
  id: 'one_two_punch',
  type: 'Buff',
  stack: 'counter',
  modifyCardPlayCount(_c, p, card) {
    if (!p.owner.isPlayer) return 0;
    return cardTypeOf(card) === 'Attack' ? 1 : 0;
  },
  afterCardPlayed(c, p, play) {
    if (!p.owner.isPlayer || cardTypeOf(play.card) !== 'Attack') return;
    p.amount -= 1;
    if (p.amount <= 0) c.removePower(p);
  },
  afterSideTurnEnd(c, p, side, participants: Creature[]) {
    if (side === 'player' && participants.includes(p.owner)) c.removePower(p);
  },
});

registerPower({
  id: 'plating',
  type: 'Buff',
  stack: 'counter',
  async afterSideTurnEnd(c, p, _side, participants: Creature[]) {
    if (participants.includes(p.owner) && p.owner.alive) {
      await c.gainBlock(p.owner, p.amount, VP.Unpowered, null);
      p.data = p.data ?? {};
      p.data.gained = true;
    }
  },
  afterPlayerTurnStart(c, p) {
    if (!p.owner.isPlayer || !p.data?.gained) return;
    p.data.gained = false;
    if (c.playerTurnNumber <= 1) return;
    p.amount -= 1;
    if (p.amount <= 0) c.removePower(p);
  },
  afterSideTurnStart(c, p, side, participants: Creature[]) {
    if (side !== 'enemy' || p.owner.isPlayer || !participants.includes(p.owner) || c.turn <= 1) return;
    if (!p.data?.gained) return;
    p.data.gained = false;
    p.amount -= 1;
    if (p.amount <= 0) c.removePower(p);
  },
});

registerPower({
  id: 'pyre',
  type: 'Buff',
  stack: 'counter',
  modifyMaxEnergy(_c, p) {
    return p.owner.isPlayer ? p.amount : 0;
  },
});

registerPower({
  id: 'setup_strike',
  type: 'Buff',
  stack: 'counter',
  async afterApplied(c, p) {
    await Cmd.applyPower(c, p.owner, 'strength', p.amount, p.owner, null);
  },
  async afterSideTurnEnd(c, p, side, participants: Creature[]) {
    if (side === 'player' && participants.includes(p.owner)) {
      await Cmd.applyPower(c, p.owner, 'strength', -p.amount, p.owner, null);
      c.removePower(p);
    }
  },
});

registerPower({
  id: 'stampede',
  type: 'Buff',
  stack: 'counter',
  async afterAutoPostPlay(c, p) {
    if (!p.owner.isPlayer) return;
    for (let i = 0; i < p.amount; i++) {
      if (!c.isInProgress) break;
      const attacks = c.hand.filter((card: CardInst) => cardTypeOf(card) === 'Attack' && !cardHasKeyword(card, 'Unplayable'));
      const selected = c.rngs.combatCardSelection.nextItem(attacks);
      if (selected) await c.autoPlayCard(selected);
    }
  },
});

registerPower({
  id: 'tank',
  type: 'Buff',
  stack: 'single',
  modifyDamageMultiplicative(_c, p, target, _amount, props) {
    if (target !== p.owner || !isPoweredAttack(props)) return 1;
    return 1.5;
  },
});

registerPower({
  id: 'unmovable',
  type: 'Buff',
  stack: 'counter',
  modifyBlockMultiplicative(c, p, target, _amount, props, card) {
    if (target !== p.owner || !p.owner.isPlayer || (props & VP.Move) !== VP.Move || !card) return 1;
    return c.cardBlockGainsThisTurn < p.amount ? 2 : 1;
  },
});

registerPower({
  id: 'vicious',
  type: 'Buff',
  stack: 'counter',
  async afterPowerApplied(c, p, target, powerId, amount, applier) {
    if (powerId !== 'vulnerable' || amount <= 0) return;
    if (target === p.owner || applier !== p.owner || !p.owner.isPlayer) return;
    await c.drawCards(p.amount, false);
  },
});

// ---- Act 1 monsters: powers ported from sts2-sim ----

registerPower({
  id: 'artifact',
  type: 'Buff',
  stack: 'counter',
});

registerPower({
  id: 'slippery',
  type: 'Buff',
  stack: 'counter',
  modifyHpLost(_c, p, target, amount) {
    return target === p.owner && amount >= 1 ? 1 : amount;
  },
  afterDamageReceived(c, p, target, result) {
    if (target === p.owner && result.unblocked >= 1) {
      p.amount -= 1;
      if (p.amount <= 0) c.removePower(p);
    }
  },
});

registerPower({
  id: 'minion',
  type: 'Buff',
  stack: 'single',
});

registerPower({
  id: 'illusion',
  type: 'Buff',
  stack: 'single',
  afterApplied(c, p) {
    if (!p.owner.hasPower('minion')) {
      p.owner.addPower('minion');
    }
    void c;
  },
  afterDeath(_c, p) {
    // Revives at full HP at the end of the enemy side's turn (engine handles the timing).
    p.owner.reviving = true;
  },
});

registerPower({
  id: 'constrict',
  type: 'Debuff',
  stack: 'counter',
  async afterSideTurnEnd(c, p, _side, participants: Creature[]) {
    if (!participants.includes(p.owner)) return;
    if (p.applier && !p.applier.alive) {
      c.removePower(p);
      return;
    }
    if (!p.owner.alive) return;
    await c.damage([p.owner], p.amount, VP.Unpowered, null, null);
  },
});

registerPower({
  id: 'tangled',
  type: 'Debuff',
  stack: 'counter',
  modifyEnergyCost(_c, p, card: CardInst, cost) {
    if (!p.owner.isPlayer) return null;
    if (getCardDef(card.defId).type !== 'Attack') return null;
    if (cost < 0) return null;
    return cost + p.amount;
  },
  afterSideTurnEnd(c, p, _side, participants: Creature[]) {
    if (participants.includes(p.owner)) c.removePower(p);
  },
});

registerPower({
  id: 'slow',
  type: 'Debuff',
  stack: 'counter',
  afterApplied(_c, p) {
    p.data = { played: 0 };
  },
  afterCardPlayed(_c, p) {
    p.data = p.data ?? {};
    p.data.played = (p.data.played ?? 0) + 1;
  },
  modifyDamageMultiplicative(_c, p, target, _amount, props) {
    if (target !== p.owner || !isPoweredAttack(props)) return 1;
    const n = p.data?.played ?? 0;
    return 1 + 0.1 * n;
  },
  afterSideTurnStart(_c, p, _side, participants: Creature[]) {
    if (participants.includes(p.owner)) p.data = { played: 0 };
  },
});

registerPower({
  id: 'territorial',
  type: 'Buff',
  stack: 'counter',
  async afterSideTurnEnd(c, p, _side, participants: Creature[]) {
    if (participants.includes(p.owner) && p.owner.alive) {
      await Cmd.applyPower(c, p.owner, 'strength', p.amount, p.owner, null);
    }
  },
});

registerPower({
  id: 'infested',
  type: 'Buff',
  stack: 'single',
  async afterDeath(c, p) {
    for (let i = 0; i < 4; i++) {
      await c.summonMonster('wriggler', { startStunned: true }, `wriggler${i + 1}`);
    }
  },
});

registerPower({
  id: 'plow',
  type: 'Debuff',
  stack: 'counter',
  afterDamageReceived(c, p, target, result) {
    if (target !== p.owner || result.unblocked <= 0) return;
    if (target.hp > p.amount) return;
    // Loses all Strength (including temporary Strength) and becomes Stunned.
    for (const pw of [...target.powers]) {
      if (pw !== p && (pw.defId === 'strength' || pw.defId === 'setup_strike' || pw.defId === 'strength_down_turn' || pw.defId === 'mangle')) {
        c.removePower(pw);
      }
    }
    c.removePower(p);
    const m = target.monster;
    if (m && m.defId === 'ceremonial_beast') {
      c.stunMonster(m, 'STUN_MOVE');
    }
  },
});

registerPower({
  id: 'ringing',
  type: 'Debuff',
  stack: 'single',
  canPlay(c, p) {
    if (!p.owner.isPlayer) return null;
    return c.cardsPlayedThisTurn >= 1 ? 'reason.ringing' : null;
  },
  afterSideTurnEnd(c, p, _side, participants: Creature[]) {
    if (participants.includes(p.owner)) c.removePower(p);
  },
});

// ---- Underdocks (Act 2) monsters: powers ported from sts2-sim ----

registerPower({
  id: 'thorns',
  type: 'Buff',
  stack: 'counter',
  async afterDamageReceived(c, p, target, result, props, dealer) {
    if (target !== p.owner || !dealer || !dealer.alive || !isPoweredAttack(props)) return;
    // Counterattack with unpowered damage (no recursion from Thorns).
    await c.damage([dealer], p.amount, VP.Unpowered, p.owner, null);
  },
});

registerPower({
  id: 'vigor',
  type: 'Buff',
  stack: 'counter',
  modifyDamageAdditive(_c, p, _target, _amount, props, dealer) {
    return dealer === p.owner && isPoweredAttack(props) ? p.amount : 0;
  },
  afterDamageDealt(c, p, dealer, props) {
    if (dealer === p.owner && isPoweredAttack(props) && p.amount > 0) c.removePower(p);
  },
});

registerPower({
  id: 'intangible',
  type: 'Buff',
  stack: 'counter',
  modifyDamageCap(_c, p, target) {
    return target === p.owner ? 1 : Number.MAX_SAFE_INTEGER;
  },
  modifyHpLost(_c, p, target, amount) {
    return target === p.owner && amount >= 1 ? 1 : amount;
  },
  afterSideTurnEnd(c, p, side) {
    if (side === 'enemy') c.tickDownDuration(p);
  },
});

registerPower({
  id: 'hardened_shell',
  type: 'Buff',
  stack: 'counter',
  afterApplied(_c, p) {
    p.data = { taken: 0 };
  },
  modifyHpLost(_c, p, target, amount) {
    if (target !== p.owner) return amount;
    const rem = Math.max(0, p.amount - (p.data?.taken ?? 0));
    return Math.min(amount, rem);
  },
  afterDamageReceived(_c, p, target, result) {
    if (target === p.owner && result.unblocked > 0) {
      p.data = p.data ?? {};
      p.data.taken = (p.data.taken ?? 0) + result.unblocked;
    }
  },
  afterPlayerTurnStart(_c, p) {
    p.data = p.data ?? {};
    p.data.taken = 0;
  },
});

registerPower({
  id: 'skittish',
  type: 'Buff',
  stack: 'counter',
  async afterDamageReceived(c, p, target, result, _props, _dealer, card) {
    if (target !== p.owner || !card || result.unblocked <= 0) return;
    if (p.data?.blocked) return;
    p.data = { ...(p.data ?? {}), blocked: true };
    await c.gainBlock(p.owner, p.amount, VP.Unpowered, null);
  },
  afterSideTurnEnd(_c, p, side) {
    if (side === 'player') p.data = { ...(p.data ?? {}), blocked: false };
  },
});

registerPower({
  id: 'smoggy',
  type: 'Debuff',
  stack: 'single',
  beforeCardPlayed(c, p, play) {
    if (getCardDef(play.card.defId).type === 'Skill') {
      p.data = { ...(p.data ?? {}), playingSkill: true };
    }
  },
  afterCardPlayed(c, p, play) {
    if (getCardDef(play.card.defId).type === 'Skill') {
      p.data = { ...(p.data ?? {}), smog: true };
    }
  },
  canPlay(c, p, card: CardInst) {
    if (p.data?.smog && getCardDef(card.defId).type === 'Skill') return 'reason.smoggy';
    return null;
  },
  afterSideTurnEnd(c, p, _side, participants: Creature[]) {
    if (participants.includes(p.owner)) p.data = {};
  },
});

registerPower({
  id: 'shriek',
  type: 'Debuff',
  stack: 'counter',
  allowNegative: true,
  afterDamageReceived(c, p, target, result) {
    if (target !== p.owner || result.unblocked <= 0 || target.hp > p.amount) return;
    const m = target.monster;
    if (m && m.defId === 'terror_eel') {
      c.stunMonster(m, 'STUN_MOVE');
    }
    c.removePower(p);
  },
});

registerPower({
  id: 'asleep',
  type: 'Buff',
  stack: 'counter',
  afterDamageReceived(c, p, target, result) {
    if (target !== p.owner || result.unblocked <= 0) return;
    if (p.owner.hasPower('plating')) c.removePower(p.owner.getPower('plating')!);
    const m = p.owner.monster;
    if (m) {
      m.props.isAwake = true;
      c.stunMonster(m, 'STUNNED');
    }
    c.removePower(p);
  },
  afterSideTurnEnd(c, p, _side, participants: Creature[]) {
    if (!participants.includes(p.owner)) return;
    p.amount -= 1;
    if (p.amount <= 0) {
      if (p.owner.monster) p.owner.monster.props.isAwake = true;
      c.removePower(p);
    }
  },
});

registerPower({
  id: 'ravenous',
  type: 'Buff',
  stack: 'counter',
  async afterAllyDied(c, p, _dead) {
    const owner = p.owner;
    if (!owner.alive || owner.monster?.defId !== 'corpse_slug') return;
    const m = owner.monster;
    if (m) {
      const follow = m.nextMove?.id ?? 'WHIP_SLAP_MOVE';
      if (m.machine) {
        m.machine.states['RAVENOUS_STUN'] = new MoveState(
          'RAVENOUS_STUN',
          () => {},
          [{ kind: 'stun' }],
          follow,
        );
      }
      m.props.isRavenous = true;
      c.stunMonster(m, 'RAVENOUS_STUN');
    }
    await c.applyPower(owner, 'strength', p.amount, owner, null);
  },
});

registerPower({
  id: 'suck',
  type: 'Buff',
  stack: 'counter',
  async afterDamageGiven(c, p, dealer, result, props, target) {
    if (dealer !== p.owner || !isPoweredAttack(props) || !target.isPlayer || result.unblocked <= 0) return;
    await c.applyPower(p.owner, 'strength', p.amount, p.owner, null);
  },
});

registerPower({
  id: 'steam_eruption',
  type: 'Buff',
  stack: 'counter',
  afterApplied(_c, p) {
    p.data = { ...(p.data ?? {}), stored: 0 };
  },
  preventDeath(c, p) {
    const owner = p.owner;
    if (!owner.monster || owner.monster.defId !== 'waterfall_giant') return false;
    const stored = p.amount;
    c.removePower(p);
    // 999999999 max/current HP, stunned, then explode next turn.
    owner.maxHp = 999999999;
    owner.hp = 999999999;
    const m = owner.monster;
    m.props.steamDamage = stored;
    m.props.aboutToBlow = true;
    c.stunMonster(m, 'ABOUT_TO_BLOW_MOVE');
    return true;
  },
});

registerPower({
  id: 'thievery',
  type: 'Buff',
  stack: 'counter',
  afterApplied(_c, p) {
    p.data = { ...(p.data ?? {}), stolen: 0 };
  },
});

registerPower({
  id: 'heist',
  type: 'Buff',
  stack: 'counter',
  afterApplied(_c, p) {
    if (p.data?.stolen === undefined) p.data = { ...(p.data ?? {}), stolen: p.amount };
  },
  afterDeath(c, p) {
    const stolen = (p.data?.stolen as number) ?? 0;
    if (stolen > 0) {
      c.run.player.gold += stolen;
      p.data = { ...(p.data ?? {}), stolen: 0 };
    }
  },
});

registerPower({
  id: 'surprise',
  type: 'Buff',
  stack: 'single',
  async afterDeath(c, p) {
    if (p.owner.monster?.defId !== 'gremlin_merc') return;
    let stolen = 0;
    for (const pw of p.owner.powers) {
      if (pw.defId === 'thievery') stolen += (pw.data?.stolen as number) ?? 0;
    }
    const fat = await c.summonMonster('fat_gremlin', { stolen }, 'fat');
    if (stolen > 0) {
      const heist = fat.addPower('heist');
      heist.amount = stolen;
      heist.data = { stolen };
    }
    await c.summonMonster('sneaky_gremlin', {}, 'sneaky');
  },
});


// ---------------------------------------------------------------------------
// Hive (Act 3) powers — ported from sts2-sim Models/Powers/*.cs
// ---------------------------------------------------------------------------

function addCardRandomDraw(c: Combat, defId: string): void {
  const card = c.generateCard(defId, 'draw');
  if (c.drawPile.length > 1) {
    const i = c.drawPile.indexOf(card);
    if (i >= 0) {
      c.drawPile.splice(i, 1);
      const pos = c.rngs.combatCardSelection.nextInt(c.drawPile.length + 1);
      c.drawPile.splice(pos, 0, card);
    }
  }
}

registerPower({
  id: 'imbalanced',
  type: 'Debuff',
  stack: 'single',
  afterDamageGiven(c, p, dealer, result) {
    if (dealer !== p.owner) return;
    const fullyBlocked = result.blocked > 0 && result.unblocked === 0;
    if (!fullyBlocked) return;
    const m = p.owner.monster;
    if (!m) return;
    if (m.defId === 'bowlbug_rock') {
      m.props.isOffBalance = true;
    } else {
      c.stunMonster(m, 'STUNNED');
    }
  },
});

registerPower({
  id: 'reattach',
  type: 'Buff',
  stack: 'counter',
  afterDeath(c, p) {
    const owner = p.owner;
    const others = (c.enemies as Creature[]).filter((e) => e !== owner && (e.monster?.defId ?? '').startsWith('decimillipede'));
    if (others.length === 0 || others.every((e) => !e.alive)) {
      // Last segment standing: the whole swarm is dead, so clear pending revivals.
      for (const o of others) if (!o.alive) o.reviving = false;
      return;
    }
    // Stays in combat at 0 HP; the combat loop brings it back with 25 HP at the end of the enemy turn.
    owner.reviving = true;
  },
});

registerPower({
  id: 'personal_hive',
  type: 'Buff',
  stack: 'counter',
  afterDamageReceived(c, p, target, _result, props, dealer) {
    if (target !== p.owner || !dealer || !dealer.isPlayer || !isPoweredAttack(props)) return;
    for (let i = 0; i < p.amount; i++) addCardRandomDraw(c, 'dazed');
  },
});

registerPower({
  id: 'hard_to_kill',
  type: 'Buff',
  stack: 'counter',
  modifyHpLost(_c, p, target, amount) {
    if (target !== p.owner || amount === 0) return amount;
    return Math.min(amount, p.amount);
  },
});

registerPower({
  id: 'tender',
  type: 'Debuff',
  stack: 'counter',
  afterApplied(_c, p) {
    p.data = { ...(p.data ?? {}), played: 0 };
  },
  async afterCardPlayed(c, p, _play) {
    if (p.owner !== c.playerCreature) return;
    p.data = { ...(p.data ?? {}), played: (p.data?.played ?? 0) + 1 };
    await Cmd.applyPower(c, p.owner, 'strength', -1, p.applier ?? null);
    await Cmd.applyPower(c, p.owner, 'dexterity', -1, p.applier ?? null);
  },
  async afterSideTurnEnd(c, p, side, participants) {
    if (!participants.includes(p.owner)) return;
    const played = p.data?.played ?? 0;
    if (played === 0) return;
    p.data = { ...(p.data ?? {}), played: 0 };
    await Cmd.applyPower(c, p.owner, 'strength', played, p.applier ?? null);
    await Cmd.applyPower(c, p.owner, 'dexterity', played, p.applier ?? null);
  },
});

registerPower({
  id: 'vital_spark',
  type: 'Buff',
  stack: 'counter',
  async afterCardPlayed(c, p, play) {
    if (getCardDef(play.card.defId).type !== 'Skill') return;
    await Cmd.applyPower(c, c.playerCreature, 'tainted', p.amount, p.owner);
  },
});

registerPower({
  id: 'tainted',
  type: 'Debuff',
  stack: 'counter',
  modifyDamageAdditive(_c, p, target, _amount, props) {
    return target === p.owner && isPoweredAttack(props) ? p.amount : 0;
  },
  afterSideTurnStart(c, p, _side, participants) {
    if (participants.includes(p.owner)) c.removePower(p);
  },
});

registerPower({
  id: 'slumber',
  type: 'Buff',
  stack: 'counter',
  async afterDamageReceived(c, p, target, result) {
    if (target !== p.owner || result.unblocked <= 0) return;
    await slumberTick(c, p, true);
  },
  async afterSideTurnEnd(c, p, side, participants) {
    const ownerSide = p.owner.isPlayer ? 'player' : 'enemy';
    if (side !== ownerSide || !participants.includes(p.owner)) return;
    await slumberTick(c, p, false);
  },
});

async function slumberTick(c: Combat, p: PowerInst, stun: boolean): Promise<void> {
  if (!p.owner.hasPower('slumber')) return;
  p.amount -= 1;
  if (p.amount > 0) return;
  c.removePower(p);
  const m = p.owner.monster;
  if (!m || m.defId !== 'slumbering_beetle') return;
  if (stun) {
    c.stunMonster(m, 'WAKE_STUNNED');
  } else {
    const plating = p.owner.getPower('plating');
    if (plating) c.removePower(plating);
    const states = m.machine?.states;
    if (states && m.machine) {
      m.machine.current = states['ROLL_OUT_MOVE']!;
      m.machine.stateLog.push('ROLL_OUT_MOVE');
      m.nextMove = states['ROLL_OUT_MOVE'] as MoveState;
    }
  }
}

registerPower({
  id: 'hatch',
  type: 'Buff',
  stack: 'counter',
  afterSideTurnEnd(c, p, _side, participants) {
    if (!participants.includes(p.owner)) return;
    p.amount -= 1;
    if (p.amount <= 0) c.removePower(p);
  },
});

registerPower({
  id: 'disintegration',
  type: 'Debuff',
  stack: 'counter',
  async afterSideTurnEnd(c, p, _side, participants) {
    if (!participants.includes(p.owner)) return;
    if (p.owner.hp <= 0) return;
    await c.damage([p.owner], p.amount, VP.Unpowered, p.owner, null);
  },
});

registerPower({
  id: 'mind_rot',
  type: 'Debuff',
  stack: 'counter',
  modifyHandDraw(_c, p, count) {
    return Math.max(0, count - p.amount);
  },
});

registerPower({
  id: 'sloth',
  type: 'Debuff',
  stack: 'counter',
  canPlay(c, p, _card) {
    if (p.owner !== c.playerCreature) return null;
    return (p.data?.played ?? 0) >= p.amount ? 'reason.sloth' : null;
  },
  beforeCardPlayed(c, p, _play) {
    if (c.playerCreature === p.owner) {
      p.data = { ...(p.data ?? {}), played: (p.data?.played ?? 0) + 1 };
    }
  },
  afterSideTurnStart(c, p, _side, participants) {
    if (participants.includes(p.owner)) p.data = { ...(p.data ?? {}), played: 0 };
  },
});

registerPower({
  id: 'waste_away',
  type: 'Debuff',
  stack: 'counter',
  modifyMaxEnergy(c, p) {
    return p.owner === c.playerCreature ? -p.amount : 0;
  },
});

registerPower({
  id: 'back_attack_left',
  type: 'Buff',
  stack: 'single',
});

registerPower({
  id: 'back_attack_right',
  type: 'Buff',
  stack: 'single',
});

registerPower({
  id: 'surrounded',
  type: 'Debuff',
  stack: 'single',
  afterApplied(_c, p) {
    p.data = { ...(p.data ?? {}), facing: 'right' };
  },
  modifyDamageMultiplicative(_c, p, target, _amount, _props, dealer) {
    if (target !== p.owner || !dealer) return 1;
    const facing = p.data?.facing ?? 'right';
    const backAttack =
      (facing === 'right' && dealer.hasPower('back_attack_left')) ||
      (facing === 'left' && dealer.hasPower('back_attack_right'));
    return backAttack ? 1.5 : 1;
  },
  beforeCardPlayed(c, p, play) {
    if (p.owner !== c.playerCreature || !play.target) return;
    const target = play.target as Creature;
    if (target.hasPower('back_attack_left')) p.data = { ...(p.data ?? {}), facing: 'left' };
    else if (target.hasPower('back_attack_right')) p.data = { ...(p.data ?? {}), facing: 'right' };
  },
});

registerPower({
  id: 'crab_rage',
  type: 'Buff',
  stack: 'single',
  async afterAllyDied(c, p, dead) {
    const owner = p.owner;
    if (!owner.alive || dead === owner || dead.side !== owner.side || !owner.hasPower('crab_rage')) return;
    await Cmd.applyPower(c, owner, 'strength', 6, owner);
    await c.gainBlock(owner, 99, VP.Unpowered, null);
    c.removePower(p);
  },
});

registerPower({
  id: 'escape_artist',
  type: 'Buff',
  stack: 'counter',
  afterSideTurnEnd(c, p, side, participants) {
    const ownerSide = p.owner.isPlayer ? 'player' : 'enemy';
    if (side !== ownerSide || !participants.includes(p.owner) || p.amount <= 1) return;
    p.amount -= 1;
    if (p.amount <= 0) c.removePower(p);
  },
});

registerPower({
  id: 'flutter',
  type: 'Buff',
  stack: 'counter',
  modifyDamageMultiplicative(_c, p, target, _amount, props) {
    return target === p.owner && isPoweredAttack(props) ? 0.5 : 1;
  },
  afterDamageReceived(c, p, target, result, props) {
    if (target !== p.owner || result.unblocked <= 0 || !isPoweredAttack(props)) return;
    p.amount -= 1;
    if (p.amount > 0) return;
    c.removePower(p);
    const m = p.owner.monster;
    if (!m) return;
    if (m.defId === 'thieving_hopper') m.props.isHovering = false;
    const cur = m.machine?.current as MoveState | undefined;
    const next = cur?.followUpId ?? null;
    if (m.machine) {
      m.machine.states['FLUTTER_STUN'] = new MoveState('FLUTTER_STUN', () => {}, [{ kind: 'stun' }], next, true);
      c.stunMonster(m, 'FLUTTER_STUN');
    }
  },
});

registerPower({
  id: 'swipe',
  type: 'Buff',
  stack: 'single',
  afterApplied(_c, p) {
    p.data = { ...(p.data ?? {}), stolen: null };
  },
  afterDeath(c, p) {
    const stolen = p.data?.stolen as { defId: string; upgraded: boolean } | null;
    if (!stolen) return;
    c.run.player.deck.push(makeCard(stolen.defId, stolen.upgraded));
    p.data = { ...(p.data ?? {}), stolen: null };
  },
});

registerPower({
  id: 'burrowed',
  type: 'Buff',
  stack: 'single',
  shouldClearBlock(_c, p, creature) {
    // Engine semantics: returning true prevents the block from being cleared.
    return creature === p.owner;
  },
  afterBlockBroken(c, p, creature) {
    if (creature !== p.owner || !p.owner.hasPower('burrowed')) return;
    const m = p.owner.monster;
    if (!m || m.defId !== 'tunneler') return;
    m.props.isStunned = true;
    if (m.machine) {
      m.machine.states['STUNNED'] = new MoveState(
        'STUNNED',
        () => {},
        [{ kind: 'stun' }],
        'BITE_MOVE',
        true,
      );
      c.stunMonster(m, 'STUNNED');
    }
    c.removePower(p);
  },
});

registerPower({
  id: 'sandpit',
  type: 'Buff',
  stack: 'counter',
  async afterSideTurnStart(c, p, side) {
    if (side !== 'enemy' || !p.owner.hasPower('sandpit')) return;
    p.amount -= 1;
    if (p.amount > 0) return;
    const target = p.data?.target as Creature | undefined;
    c.removePower(p);
    if (target && target.alive) {
      await c.damage([target], 999999, VP.Unpowered | VP.Unblockable, null, null);
    }
  },
});

// ---------------------------------------------------------------------------
// Glory (Act 4) powers — ported from sts2-sim Models/Powers/*.cs
// ---------------------------------------------------------------------------

/** Downgrade / restore an upgraded combat card (DampenPower: CardCmd.RemoveAllUpgrades / Upgrade). */
function setCardUpgradeState(card: CardInst, upgraded: boolean): void {
  const def = getCardDef(card.defId);
  const vals: Record<string, number> = { ...def.base };
  if (upgraded && def.upgrade) def.upgrade(vals);
  card.upgraded = upgraded;
  card.vals = vals;
  card.cost = upgraded && def.upgradeCost !== undefined ? def.upgradeCost : def.cost;
}

/** FakeUpgrade() on a Wither card: +3 end-of-turn damage per level. */
export function fakeUpgradeWither(card: CardInst): void {
  card.vals.damage = (card.vals.damage ?? 3) + 3;
}

/** Generate a Wither into a pile with `upgrades` FakeUpgrade levels; optional random insertion index. */
export function generateWither(c: any, upgrades: number, pile: 'hand' | 'discard', randomPos = false): CardInst {
  const card: CardInst = c.generateCard('wither', pile);
  for (let i = 0; i < upgrades; i++) fakeUpgradeWither(card);
  if (randomPos) {
    const arr: CardInst[] = pile === 'discard' ? c.discardPile : c.hand;
    const i = arr.indexOf(card);
    if (i >= 0) {
      arr.splice(i, 1);
      const pos = c.rngs.shuffle.nextInt(arr.length + 1);
      arr.splice(pos, 0, card);
    }
  }
  return card;
}

// Axebot: when killed, a new Axebot (with StockAmount - 1) takes its place.
registerPower({
  id: 'stock',
  type: 'Buff',
  stack: 'counter',
  async afterDeath(c, p) {
    if (p.amount <= 0) return;
    const owner = p.owner as Creature;
    const slot = owner.slotName;
    await c.summonMonster('axebot', { stockAmount: p.amount - 1 }, slot);
  },
});

// Globe Head: Power cards the player plays deal `amount` unpowered damage to the player (Galvanized affliction).
registerPower({
  id: 'galvanic',
  type: 'Buff',
  stack: 'counter',
  async afterCardPlayed(c, p, play) {
    if (!play?.card) return;
    const def = getCardDef(play.card.defId);
    if (def.type !== 'Power') return;
    const player = c.playerCreature as Creature;
    if (!player.alive) return;
    await c.damage([player], p.amount, VP.Unpowered | VP.Move, null, null);
  },
});

// Owl Magistrate: takes 50% less attack damage until it lands.
registerPower({
  id: 'soar',
  type: 'Buff',
  stack: 'single',
  modifyDamageMultiplicative(_c, p, target, _amount, props) {
    return target === p.owner && isPoweredAttack(props) ? 0.5 : 1;
  },
});

// Spectral Knight: ALL the player's cards are Ethereal while Spectral Knight is alive.
// Implemented in Combat.endTurn (cards in hand exhaust) and removed via afterAnyDeath.
registerPower({
  id: 'hex',
  type: 'Debuff',
  stack: 'single',
  afterAnyDeath(c, p, dead) {
    if (p.applier && dead === p.applier) c.removePower(p);
  },
});

// Magi Knight: ALL the player's upgraded cards are Downgraded while any Magi Knight lives.
registerPower({
  id: 'dampen',
  type: 'Debuff',
  stack: 'single',
  afterApplied(c, p, applier) {
    const cards: CardInst[] = [];
    for (const pile of [c.hand, c.drawPile, c.discardPile, c.exhaustPile, c.playPile] as CardInst[][]) {
      for (const card of pile) if (card.upgraded) cards.push(card);
    }
    p.data = { ...(p.data ?? {}), downgraded: cards, casters: applier ? [applier] : [] };
    for (const card of cards) setCardUpgradeState(card, false);
  },
  afterAnyDeath(c, p, dead) {
    const data = p.data ?? {};
    const casters = ((data.casters as Creature[]) ?? []).filter((x) => x !== dead && x.alive);
    p.data = { ...data, casters };
    if (casters.length > 0) return;
    const downgraded = (data.downgraded as CardInst[]) ?? [];
    for (const card of downgraded) setCardUpgradeState(card, true);
    p.data = { ...p.data, downgraded: [] };
    c.removePower(p);
  },
});

// Scroll of Biting: unblocked attack damage dealt to the player lowers the player's Max HP by `amount`.
registerPower({
  id: 'paper_cuts',
  type: 'Buff',
  stack: 'counter',
  async afterDamageGiven(c, p, dealer, result, props, target) {
    if (dealer !== p.owner || !target?.isPlayer || !isPoweredAttack(props) || result.unblocked <= 0) return;
    const player = target as Creature;
    if (!player.alive) return;
    const newMax = Math.max(1, player.maxHp - p.amount);
    if (newMax < player.hp) {
      await c.damage([player], player.hp - newMax, VP.Unblockable | VP.Unpowered, null, null);
    }
    player.maxHp = newMax;
    c.player.maxHp = newMax;
  },
});

// Living Shield: at the start of the player's turn, Turret Operator gains `amount` Block.
registerPower({
  id: 'rampart',
  type: 'Buff',
  stack: 'counter',
  async afterSideTurnStart(c, p, side) {
    if (side !== 'player') return;
    for (const e of c.enemies as Creature[]) {
      if (e.alive && e.monster?.defId === 'turret_operator') {
        await Cmd.gainBlock(c, e, p.amount, VP.Unpowered, null);
      }
    }
  },
});

// The Lost: steals Strength the player loses to it and returns it when The Lost dies.
registerPower({
  id: 'possess_strength',
  type: 'Buff',
  stack: 'single',
  afterPowerApplied(_c, p, target, powerId, amount, applier) {
    if (powerId !== 'strength' || amount >= 0 || applier !== p.owner || !target?.isPlayer) return;
    p.data = { ...(p.data ?? {}), stolen: ((p.data?.stolen as number) ?? 0) + amount };
  },
  async afterDeath(c, p) {
    const stolen = (p.data?.stolen as number) ?? 0;
    if (stolen < 0 && c.playerCreature.alive) {
      await Cmd.applyPower(c, c.playerCreature as Creature, 'strength', -stolen, null);
    }
    p.data = { ...(p.data ?? {}), stolen: 0 };
  },
});

// The Forgotten: steals Dexterity the player loses to it and returns it when The Forgotten dies.
registerPower({
  id: 'possess_speed',
  type: 'Buff',
  stack: 'single',
  afterPowerApplied(_c, p, target, powerId, amount, applier) {
    if (powerId !== 'dexterity' || amount >= 0 || applier !== p.owner || !target?.isPlayer) return;
    p.data = { ...(p.data ?? {}), stolen: ((p.data?.stolen as number) ?? 0) + amount };
  },
  async afterDeath(c, p) {
    const stolen = (p.data?.stolen as number) ?? 0;
    if (stolen < 0 && c.playerCreature.alive) {
      await Cmd.applyPower(c, c.playerCreature as Creature, 'dexterity', -stolen, null);
    }
    p.data = { ...(p.data ?? {}), stolen: 0 };
  },
});

// Aeonglass: every `amount` cards the player plays, add a Wither to the player's hand.
registerPower({
  id: 'withering_presence',
  type: 'Buff',
  stack: 'counter',
  afterCardPlayed(c, p, play) {
    if (!play || play.player !== c.playerCreature) return;
    const played = ((p.data?.played as number) ?? 0) + 1;
    if (played < p.amount) {
      p.data = { ...(p.data ?? {}), played };
      return;
    }
    p.data = { ...(p.data ?? {}), played: 0 };
    const m = p.owner.monster;
    const upgrades = (m?.props?.witherUpgradeCount as number) ?? 0;
    generateWither(c, upgrades, 'hand');
  },
});

// Test Subject: when it would die, it instead revives even stronger (performs RESPAWN_MOVE at 0 HP).
registerPower({
  id: 'adaptable',
  type: 'Buff',
  stack: 'single',
  preventDeath(c, p) {
    const owner = p.owner as Creature;
    const m = owner.monster;
    if (!m || m.defId !== 'test_subject') return false;
    const respawns = (m.props.respawns as number) ?? 0;
    if (respawns >= 2) return false;
    if (p.data?.reviving) return true;
    p.data = { ...(p.data ?? {}), reviving: true };
    owner.reviving = true;
    if (m.machine) c.stunMonster(m, 'RESPAWN_MOVE');
    return true;
  },
});

// Test Subject: whenever the player plays a Skill, gains `amount` Strength.
registerPower({
  id: 'enrage',
  type: 'Buff',
  stack: 'counter',
  async afterCardPlayed(c, p, play) {
    if (!play?.card) return;
    if (getCardDef(play.card.defId).type !== 'Skill') return;
    await Cmd.applyPower(c, p.owner, 'strength', p.amount, p.owner);
  },
});

// Test Subject (form 2): unblocked attack damage to the player adds `amount` Wounds to the discard pile.
registerPower({
  id: 'painful_stabs',
  type: 'Buff',
  stack: 'counter',
  afterDamageGiven(c, p, dealer, result, props, target) {
    if (dealer !== p.owner || !target?.isPlayer || !isPoweredAttack(props) || result.unblocked <= 0) return;
    for (let i = 0; i < p.amount; i++) c.generateCard('wound', 'discard');
    c.addLog('log.enemyAddsCards', { n: p.amount, card: 'Wound' });
  },
});

// Test Subject (form 3): at the end of every other turn, gains Intangible 1.
registerPower({
  id: 'nemesis',
  type: 'Buff',
  stack: 'single',
  async afterSideTurnEnd(c, p, _side, participants) {
    if (!participants.includes(p.owner)) return;
    const on = !p.data?.intangible;
    p.data = { ...(p.data ?? {}), intangible: on };
    if (on) {
      await Cmd.applyPower(c, p.owner, 'intangible', 1, p.owner);
    } else {
      const it = p.owner.getPower('intangible');
      if (it) c.removePower(it);
    }
  },
});

function resetChainsOfBinding(p: PowerInst): void {
  p.data = { ...(p.data ?? {}), count: 0, played: false, bound: new Set<number>() };
}

// Queen: the first `amount` cards drawn each turn are Bound (only one Bound card can be played per turn).
registerPower({
  id: 'chains_of_binding',
  type: 'Debuff',
  stack: 'counter',
  afterApplied(_c, p) {
    resetChainsOfBinding(p);
  },
  afterCardDrawn(c, p, card) {
    if (c.side !== 'player' || p.owner !== c.playerCreature) return;
    const data = p.data ?? (p.data = { count: 0, played: false, bound: new Set<number>() });
    const bound = (data.bound as Set<number>) ?? (data.bound = new Set<number>());
    if (bound.has(card.uid)) return;
    if (((data.count as number) ?? 0) >= p.amount) return;
    data.count = ((data.count as number) ?? 0) + 1;
    bound.add(card.uid);
  },
  beforeCardPlayed(c, p, play) {
    if (!play || play.player !== p.owner) return;
    const bound = p.data?.bound as Set<number> | undefined;
    if (bound?.has(play.card.uid)) p.data!.played = true;
  },
  canPlay(c, p, card) {
    const data = p.data;
    if (!data) return null;
    const bound = data.bound as Set<number> | undefined;
    if (bound?.has(card.uid) && data.played) return 'reason.bound';
    return null;
  },
  afterSideTurnEnd(c, p, side) {
    if (side === 'player') resetChainsOfBinding(p);
  },
});

// Zapbot: at the end of its turn, gains `amount` Strength.
registerPower({
  id: 'high_voltage',
  type: 'Buff',
  stack: 'counter',
  async afterSideTurnEnd(c, p, _side, participants) {
    if (participants.includes(p.owner)) {
      await Cmd.applyPower(c, p.owner, 'strength', p.amount, p.owner);
    }
  },
});

// ToricToughnessPower: when the owner's block is cleared, re-gain the stored Block
// (Unpowered) and lose one turn of the stored charge.
registerPower({
  id: 'toric_toughness',
  type: 'Buff',
  stack: 'counter',
  async afterBlockCleared(c, p, creature) {
    if (creature !== p.owner) return;
    const stored = (p.data?.stored as number | undefined) ?? 0;
    await Cmd.gainBlock(c, p.owner, stored, VP.Unpowered, null);
    p.amount -= 1;
    if (p.amount <= 0) c.removePower(p);
  },
});

// ---------------------------------------------------------------------------
// Ancient-event powers (Relax / Diamond Diadem / Snecko Eye)
// ---------------------------------------------------------------------------

// DrawCardsNextTurnPower: next turn, draw N extra cards, then remove this power.
registerPower({
  id: 'draw_cards_next_turn',
  type: 'Buff',
  stack: 'counter',
  modifyHandDraw(_c, p, count) {
    return count + p.amount;
  },
  async afterHandDraw(c, p) {
    c.removePower(p);
  },
});

// EnergyNextTurnPower: gain N energy right after next turn's energy reset, then remove this power.
registerPower({
  id: 'energy_next_turn',
  type: 'Buff',
  stack: 'counter',
  async afterEnergyReset(c, p) {
    await Cmd.gainEnergy(c, p.amount);
    c.removePower(p);
  },
});

// BlurPower: Block is not removed at the start of your next turn; ticks down at your turn start.
registerPower({
  id: 'blur',
  type: 'Buff',
  stack: 'counter',
  shouldClearBlock(_c, p, creature) {
    return creature !== p.owner;
  },
  afterSideTurnStart(c, p, _side, participants) {
    if (participants.includes(p.owner)) c.tickDownDuration(p);
  },
});

// ConfusedPower: whenever a card is drawn, its cost is randomized to 0..3 for the rest of combat.
registerPower({
  id: 'confused',
  type: 'Debuff',
  stack: 'single',
  afterCardDrawn(c, p, card) {
    if (!card || card.cost === -1) return;
    card.costOverrideCombat = c.rngs.combatEnergyCosts.nextInt(4);
  },
});

// ---------------------------------------------------------------------------
// Event-card powers (Feeding Frenzy / Hello World / Rebound)
// ---------------------------------------------------------------------------

// FeedingFrenzyPower: temporary Strength that is lost at the end of the player's turn.
registerPower({
  id: 'feeding_frenzy',
  type: 'Buff',
  stack: 'counter',
  async afterSideTurnEnd(c, p, _side, participants) {
    if (!participants.includes(p.owner)) return;
    c.removePower(p);
    await Cmd.applyPower(c, p.owner, 'strength', -p.amount, p.owner, null);
  },
});

// HelloWorldPower: at the start of each turn, add N random Common cards into your hand.
registerPower({
  id: 'hello_world',
  type: 'Buff',
  stack: 'counter',
  async beforeHandDraw(c, p) {
    for (let i = 0; i < p.amount; i++) {
      const card = c.generateRandomCombatCard((d: any) => d.rarity === 'Common');
      if (card) c.addGeneratedCardToHand(card);
    }
  },
});

// ReboundPower: the next card played that would go to the discard pile goes on top of the draw pile.
registerPower({
  id: 'rebound',
  type: 'Buff',
  stack: 'counter',
  modifyPlayResultPile(c, p, _card, defaultPile) {
    if (defaultPile !== 'discard') return null;
    p.amount -= 1;
    if (p.amount <= 0) c.removePower(p);
    return 'draw';
  },
  async afterSideTurnEnd(c, p, _side, participants) {
    if (participants.includes(p.owner)) c.removePower(p);
  },
});

// ---------------------------------------------------------------------------
// Event powers (Tinker Time / Museum of Torture / Battleworn Dummy)
// ---------------------------------------------------------------------------

// StranglePower (Mad Science Choking rider): whenever the owner plays a card this turn,
// the afflicted enemy loses N HP. Removed at the end of the enemy's turn.
registerPower({
  id: 'strangle',
  type: 'Debuff',
  stack: 'counter',
  async afterCardPlayed(c, p, play) {
    if (play?.player !== c.playerCreature) return;
    if (!p.owner.alive) return;
    await c.damage([p.owner], p.amount, VP.Unblockable | VP.Unpowered, null, null);
  },
  async afterSideTurnEnd(c, p, side, participants) {
    if (side === 'enemy' && participants.includes(p.owner)) c.removePower(p);
  },
});

// CuriousPower (Mad Science Curious rider): Powers cost 1 less.
registerPower({
  id: 'curious',
  type: 'Buff',
  stack: 'counter',
  modifyEnergyCost(c, p, card, cost) {
    if (p.owner !== c.playerCreature || cost <= 0) return null;
    if (getCardDef(card.defId).type !== 'Power') return null;
    return Math.max(0, cost - p.amount);
  },
});

// ImprovementPower (Mad Science Improvement rider): at the end of combat, upgrade N random cards.
registerPower({
  id: 'improvement',
  type: 'Buff',
  stack: 'counter',
  async onCombatEnd(run, p) {
    const candidates = run.player.deck.filter((c: CardInst) => !c.upgraded && !!getCardDef(c.defId).upgrade);
    const rng = run.rngSet.combatCardSelection;
    for (let i = 0; i < p.amount && candidates.length > 0; i++) {
      const card = rng.nextItem(candidates);
      if (!card) break;
      candidates.splice(candidates.indexOf(card), 1);
      run.restUpgrade(card.uid);
    }
  },
});

// BattlewornDummyTimeLimitPower: counts down at the end of the enemy's turn; once expired the
// dummy's AfterSideTurnEnd callback escapes (Combat.escapeEnemy).
registerPower({
  id: 'battleworn_dummy_time_limit',
  type: 'Buff',
  stack: 'counter',
  afterSideTurnEnd(c, p, side, participants) {
    if (side !== 'enemy' || !participants.includes(p.owner) || !p.owner.alive) return;
    if (p.amount > 1) {
      p.amount -= 1;
      return;
    }
    p.data = p.data ?? {};
    p.data.shouldEscape = true;
  },
});
