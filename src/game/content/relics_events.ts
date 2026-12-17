/**
 * Relics granted by the Underdocks, Hive, Glory and Shared events, ported from
 * sts2-sim Models/Relics/*.cs (game baseline v0.115.0).
 *
 * Approximations (see .workbuddy/memory):
 *  - Wuppy has no pet creature: the relic only records its max HP.
 *  - Fable (Doll Room) has no reference implementation; treated as an inert event relic.
 *  - History Course re-creates the last played Attack by defId/upgrade state and auto-plays it.
 */

import { registerRelic, getCardDef } from '../registry';
import {
  Cmd,
  VP,
  cardHasTag,
  isPoweredAttack,
  makeCard,
  unstableShuffle,
  type CardInst,
} from '../combat';
import { Rng } from '../../core/rng';

const M = VP.Move;
const UNPOWERED = VP.Unpowered;

function stableShuffleBy<T>(list: T[], key: (t: T) => string | number, rng: Rng): T[] {
  list.sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });
  return unstableShuffle(list, rng);
}

// ---------------------------------------------------------------------------
// Underdocks events
// ---------------------------------------------------------------------------

// FresnelLens (Drowning Beacon): cards added to your deck that can be enchanted are enchanted
// with Nimble 2. Handled in RunState.addCard + reward options (needs both directions).
registerRelic({
  id: 'fresnel_lens',
});

// Wuppy: pet event relic; the pet itself is not modeled (records its Max HP).
registerRelic({
  id: 'wuppy',
  onObtain(run, r) {
    const maxHp = (r.data?.maxHp as number) ?? 60;
    r.data = { ...(r.data ?? {}), maxHp, currentHp: maxHp };
  },
});

// BathTowel: heal 8 at the start of your first turn (AfterPlayerTurnStartLate).
registerRelic({
  id: 'bath_towel',
  async afterHandDraw(c) {
    if (c.playerTurnNumber <= 1) await c.heal(c.playerCreature, 8);
  },
});

// BathRobes: once, fully heal before the first Boss combat starts.
registerRelic({
  id: 'bath_robes',
  async onCombatStart(c, r) {
    if (r.data?.used) return;
    if (c.roomType === 'boss' && c.playerCreature.alive) {
      await c.heal(c.playerCreature, c.playerCreature.maxHp - c.playerCreature.hp);
      r.data = { ...(r.data ?? {}), used: true };
    }
  },
});

// MightyWings: gain 2 Strength when a powered attack deals at least 30 total damage.
registerRelic({
  id: 'mighty_wings',
  async afterDamageGiven(c, _r, dealer, result, props) {
    if (!isPoweredAttack(props) || dealer !== c.playerCreature) return;
    const total = result.totalDamage ?? (result.blocked + result.unblocked);
    if (total >= 30) await Cmd.applyPower(c, c.playerCreature, 'strength', 2, null, null);
  },
});

// ---------------------------------------------------------------------------
// Shared events
// ---------------------------------------------------------------------------

// DarkstonePeriapt: whenever you add a Curse to your deck, gain 6 Max HP (RunState.addCard).
registerRelic({
  id: 'darkstone_periapt',
});

// DreamCatcher: resting also gives a 3-card reward (RunState.restHeal).
registerRelic({
  id: 'dream_catcher',
});

// HandDrill: breaking an enemy's Block applies 2 Vulnerable.
registerRelic({
  id: 'hand_drill',
  async afterBlockBroken(c, _r, target, breaker) {
    if (breaker !== c.playerCreature || target.isPlayer) return;
    if (target.alive) await Cmd.applyPower(c, target, 'vulnerable', 2, c.playerCreature, null);
  },
});

// MawBank: gain 12 Gold when entering a room (AfterRoomEntered); stops working once you spend gold.
registerRelic({
  id: 'maw_bank',
  async afterRoomEntered(run, r) {
    if (r.data?.used) return;
    run.gainGold(12);
  },
  afterItemPurchased(_run, r, goldSpent) {
    if (goldSpent > 0) r.data = { ...(r.data ?? {}), used: true };
  },
});

// TheBoot: unblocked powered attack hits of 1-4 become 5.
registerRelic({
  id: 'the_boot',
  modifyHpLost(c, _r, target, amount, props, dealer) {
    if (dealer !== c.playerCreature || target === c.playerCreature) return null;
    if (!isPoweredAttack(props)) return null;
    if (amount >= 1 && amount < 5) return 5;
    return null;
  },
});

// LostWisp: whenever you play a Power, deal 8 damage to ALL enemies (Unpowered).
registerRelic({
  id: 'lost_wisp',
  async afterCardPlayed(c, _r, play) {
    if (play?.card?.type !== 'Power') return;
    const enemies = c.hittableEnemies();
    if (enemies.length > 0) await c.damage(enemies, 8, UNPOWERED, c.playerCreature, null);
  },
});

// BigMushroom: +20 Max HP (onObtain); draw 2 fewer cards on turn 1.
registerRelic({
  id: 'big_mushroom',
  onObtain(run) {
    run.gainMaxHp(20);
  },
  modifyHandDraw(c, _r, count) {
    return c.playerTurnNumber === 1 ? count - 2 : count;
  },
});

// FragrantMushroom: lose 15 HP, then upgrade 2 random upgradable cards (StableShuffle NonCombatGeneration).
registerRelic({
  id: 'fragrant_mushroom',
  onObtain(run) {
    run.damagePlayer(15);
    if (run.isOver()) return;
    const cards = run.player.deck.filter((c: CardInst) => !c.upgraded && !!getCardDef(c.defId).upgrade);
    const shuffled = stableShuffleBy(cards, (c: CardInst) => c.defId, run.playerRng.nonCombatGeneration);
    for (const card of shuffled.slice(0, 2)) run.upgradeDeckCard(card);
  },
});

// RoyalPoison: at the start of your first turn, lose 4 HP (unblockable, unpowered).
registerRelic({
  id: 'royal_poison',
  async afterHandDraw(c) {
    if (c.playerTurnNumber === 1) {
      await c.damage([c.playerCreature], 4, VP.Unblockable | UNPOWERED, null, null);
    }
  },
});

// ChosenCheese: at the end of combat, gain 1 Max HP.
registerRelic({
  id: 'chosen_cheese',
  onCombatEnd(run, _r, won) {
    if (won) run.gainMaxHp(1);
  },
});

// TeaOfDiscourtesy: next combat, add 2 Dazed to your draw pile at random positions.
registerRelic({
  id: 'tea_of_discourtesy',
  onCombatStart(c, r) {
    const left = (r.data?.combatsLeft ?? 1) as number;
    if (left <= 0) return;
    for (let i = 0; i < 2; i++) {
      const dazed = c.generateCard('dazed', 'draw');
      c.drawPile.splice(c.drawPile.indexOf(dazed), 1);
      c.insertRandomIntoDraw(dazed);
    }
    r.data = { ...(r.data ?? {}), combatsLeft: left - 1 };
  },
});

// BoneTea: next combat, at the start of turn 1, upgrade all upgradable cards in your hand.
registerRelic({
  id: 'bone_tea',
  afterHandDraw(c, r) {
    const left = (r.data?.combatsLeft ?? 1) as number;
    if (left <= 0 || c.playerTurnNumber > 1) return;
    for (const card of c.hand) {
      if (!card.upgraded && getCardDef(card.defId).upgrade) c.upgradeCardInCombat(card);
    }
    r.data = { ...(r.data ?? {}), combatsLeft: left - 1 };
  },
});

// EmberTea: next 5 combats, gain 2 Strength at the start of combat.
registerRelic({
  id: 'ember_tea',
  async onCombatStart(c, r) {
    const left = (r.data?.combatsLeft ?? 5) as number;
    if (left <= 0) return;
    await Cmd.applyPower(c, c.playerCreature, 'strength', 2, null, null);
    r.data = { ...(r.data ?? {}), combatsLeft: left - 1 };
  },
});

// HistoryCourse: at the start of each turn after the first, auto-play a copy of the last Attack
// played last turn (or the one before if none was played last turn).
registerRelic({
  id: 'history_course',
  afterCardPlayed(c, r, play) {
    if (play?.player !== c.playerCreature || !play.card) return;
    if (getCardDef(play.card.defId).type !== 'Attack') return;
    const d = r.data as Record<string, any>;
    const turn = c.turn;
    if (d.lastAttackTurn !== turn) {
      d.prevAttack = d.lastAttack ?? null;
      d.prevAttackTurn = d.lastAttackTurn ?? 0;
    }
    d.lastAttack = {
      defId: play.card.defId,
      upgraded: !!play.card.upgraded,
      upgradeLevel: play.card.upgradeLevel ?? (play.card.upgraded ? 1 : 0),
      madType: play.card.madType,
      madRider: play.card.madRider,
    };
    d.lastAttackTurn = turn;
  },
  async afterAutoPrePlay(c, r) {
    if (c.playerTurnNumber <= 1) return;
    const d = r.data as Record<string, any>;
    const prevTurn = c.playerTurnNumber - 1;
    let attack: any = null;
    if (d.lastAttackTurn === prevTurn) attack = d.lastAttack;
    else if (d.prevAttackTurn === prevTurn) attack = d.prevAttack;
    if (!attack) return;
    // Create a fresh combat card and auto-play it from the exhaust pile.
    const copy = c.generateCard(attack.defId, 'draw', { upgraded: !!attack.upgraded });
    const idx = c.drawPile.indexOf(copy);
    if (idx >= 0) c.drawPile.splice(idx, 1);
    copy.upgradeLevel = attack.upgradeLevel ?? (attack.upgraded ? 1 : 0);
    copy.madType = attack.madType;
    copy.madRider = attack.madRider;
    copy.pile = 'exhaust';
    c.exhaustPile.push(copy);
    await c.autoPlayCard(copy);
  },
  onCombatEnd(_run, r) {
    r.data = {};
  },
});

// WongosMysteryTicket: after 5 combats, the next combat reward includes 3 extra random relics.
registerRelic({
  id: 'wongos_mystery_ticket',
  onCombatEnd(run, r, won) {
    if (!won) return;
    const d = r.data as Record<string, any>;
    if (d.gaveRelics) return;
    d.combatsFinished = (d.combatsFinished ?? 0) + 1;
  },
});

// WongoCustomerAppreciationBadge: no gameplay effect.
registerRelic({
  id: 'wongo_customer_appreciation_badge',
});

// ---------------------------------------------------------------------------
// Hive events (Colossal Flower / Reflections / etc.)
// ---------------------------------------------------------------------------

// PollinousCore: every 4th hand draw, draw 2 extra cards.
registerRelic({
  id: 'pollinous_core',
  beforeHandDraw(c, r) {
    r.data = r.data ?? {};
    r.data.handsSeen = ((r.data.handsSeen as number) ?? 0) + 1;
  },
  modifyHandDraw(c, r, count) {
    const seen = ((r.data?.handsSeen as number) ?? 0) + 0;
    if (seen >= 4) return count + 2;
    return count;
  },
  afterModifyingHandDraw(_c, r) {
    r.data = { ...(r.data ?? {}), handsSeen: 0 };
  },
});

// ---------------------------------------------------------------------------
// Shared events — Fake Merchant relics
// ---------------------------------------------------------------------------

registerRelic({
  id: 'fake_anchor',
  async onCombatStart(c) {
    await c.gainBlock(c.playerCreature, 4, UNPOWERED, null);
  },
});

registerRelic({
  id: 'fake_blood_vial',
  async afterHandDraw(c) {
    if (c.playerTurnNumber === 1) await c.heal(c.playerCreature, 1);
  },
});

registerRelic({
  id: 'fake_happy_flower',
  async beforeSideTurnStart(c, r) {
    const turns = ((r.counter ?? 0) + 1) % 5;
    r.counter = turns;
    if (turns === 0) await Cmd.gainEnergy(c, 1);
  },
});

registerRelic({
  id: 'fake_lees_waffle',
  onObtain(run) {
    run.healPlayer(Math.floor(run.player.maxHp * 0.1));
  },
});

registerRelic({
  id: 'fake_mango',
  onObtain(run) {
    run.gainMaxHp(3);
  },
});

registerRelic({
  id: 'fake_orichalcum',
  async beforeSideTurnEnd(c) {
    if (c.playerCreature.block === 0) await c.gainBlock(c.playerCreature, 3, UNPOWERED, null);
  },
});

registerRelic({
  id: 'fake_snecko_eye',
  async onCombatStart(c) {
    await Cmd.applyPower(c, c.playerCreature, 'confused', 1, c.playerCreature, null);
  },
});

registerRelic({
  id: 'fake_strike_dummy',
  modifyDamageAdditive(c, _r, _target, _amount, props, dealer, card) {
    if (dealer !== c.playerCreature) return 0;
    if (!card || !cardHasTag(card, 'Strike')) return 0;
    return isPoweredAttack(props) ? 1 : 0;
  },
});

registerRelic({
  id: 'fake_venerable_tea_set',
  afterRoomEntered(run, r) {
    if (run.room?.type === 'rest') r.data = { ...(r.data ?? {}), armed: true };
  },
  async afterEnergyReset(c, r) {
    if (r.data?.armed) {
      r.data = { ...(r.data ?? {}), armed: false };
      await Cmd.gainEnergy(c, 1);
    }
  },
});

registerRelic({
  id: 'fake_merchants_rug',
});

// ---------------------------------------------------------------------------
// Museum of Torture relics
// ---------------------------------------------------------------------------

// ObsidianVice: before your turn ends, deal 1 damage per card in hand to a random enemy (Unpowered).
registerRelic({
  id: 'obsidian_vice',
  async beforeSideTurnEnd(c, _r, side, participants) {
    if (side !== 'player' || !participants.includes(c.playerCreature)) return;
    const count = c.hand.length;
    if (count === 0) return;
    const target = c.rngs.combatTargets.nextItem(c.hittableEnemies());
    if (target) await c.damage([target], count, UNPOWERED, c.playerCreature, null);
  },
});

// Thumbscrew: your multi-hit Attack cards hit one extra time (wired in Cmd.attack).
registerRelic({
  id: 'thumbscrew',
  modifyAttackHitCount(_c, _r, card, hits) {
    if (hits <= 1) return hits;
    return getCardDef(card.defId).type === 'Attack' ? hits + 1 : hits;
  },
});

// TormentousCollar: in Elite rooms, apply 2 Weak to all enemies on turn 1.
registerRelic({
  id: 'tormentous_collar',
  async beforeSideTurnStart(c, _r, side, participants) {
    if (side !== 'player' || !participants.includes(c.playerCreature)) return;
    if (c.roomType !== 'elite' || c.playerTurnNumber > 1) return;
    for (const enemy of [...c.hittableEnemies()]) {
      await Cmd.applyPower(c, enemy, 'weak', 2, c.playerCreature, null);
    }
  },
});

// ---------------------------------------------------------------------------
// Doll Room relics
// ---------------------------------------------------------------------------

// DaughterOfTheWind: whenever you play an Attack, gain 1 Block.
registerRelic({
  id: 'daughter_of_the_wind',
  async afterCardPlayed(c, _r, play) {
    if (play?.card && getCardDef(play.card.defId).type === 'Attack') {
      await c.gainBlock(c.playerCreature, 1, UNPOWERED, null);
    }
  },
});

// MrStruggles: at the start of your turn, deal damage equal to the turn number to ALL enemies.
registerRelic({
  id: 'mr_struggles',
  async afterHandDraw(c) {
    const enemies = c.hittableEnemies();
    if (enemies.length > 0) await c.damage(enemies, c.turn, UNPOWERED, c.playerCreature, null);
  },
});

// BingBong: whenever you add a card to your deck, add a copy (handled in RunState.addCard).
registerRelic({
  id: 'bing_bong',
});

// Fable: Event relic (Doll Room); no reference gameplay implementation — inert.
registerRelic({
  id: 'fable',
});

// ForgottenSoul: whenever you Exhaust a card, deal 1 damage to a random enemy (Unpowered).
registerRelic({
  id: 'forgotten_soul',
  async afterCardExhausted(c, _r, _card) {
    const target = c.rngs.combatTargets.nextItem(c.hittableEnemies());
    if (target) await c.damage([target], 1, UNPOWERED, c.playerCreature, null);
  },
});

// ---------------------------------------------------------------------------
// Helper exports for events
// ---------------------------------------------------------------------------

export const FAKE_RELIC_POOL: string[] = [
  'fake_anchor', 'fake_blood_vial', 'fake_happy_flower', 'fake_lees_waffle', 'fake_mango',
  'fake_orichalcum', 'fake_snecko_eye', 'fake_strike_dummy', 'fake_venerable_tea_set',
];

export const DOLL_RELIC_POOL: string[] = ['daughter_of_the_wind', 'mr_struggles', 'bing_bong'];

export const TRASH_HEAP_RELIC_POOL: string[] = ['darkstone_periapt', 'dream_catcher', 'hand_drill', 'maw_bank', 'the_boot'];

export const MUSEUM_RELIC_POOL: string[] = ['obsidian_vice', 'thumbscrew', 'tormentous_collar'];

// ---------------------------------------------------------------------------
// Forward declarations for shared helpers (kept for future use)
// ---------------------------------------------------------------------------

void M;
void makeCard;
