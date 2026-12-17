/**
 * Relic definitions.
 *
 * Starter relics + common pool ported from sts2-sim / decompiled Models/Relics, plus the
 * Neow (Ancient) relic options from MegaCrit.Sts2.Core.Models.Relics (v0.111.1).
 * Values mirror the official Relic implementations; placeholders for relic descriptions
 * live in src/i18n/describe.ts (RELIC_TEXT_VARS).
 */

import { registerRelic, getRelicDef, getCardDef } from '../registry';
import { Cmd, VP, cardHasTag, makeCard, type CardInst } from '../combat';
import { IRONCLAD_CARD_POOL } from './cards';
import { POTION_POOL } from './potions';

registerRelic({
  id: 'burning_blood',
  tradable: false,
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

registerRelic({
  id: 'ring_of_the_snake',
  // Ring of the Snake: draw 2 extra cards on your first turn.
  modifyHandDraw(c, _r, count) {
    return c.playerTurnNumber === 1 ? count + 2 : count;
  },
});

// ---------------------------------------------------------------------------
// Neow (Ancient) relics — one-shot pickup effects + passive hooks
// ---------------------------------------------------------------------------

registerRelic({
  id: 'arcane_scroll',
  // ArcaneScroll: add one random Rare card of your character to your deck.
  async onObtain(run) {
    const pool = IRONCLAD_CARD_POOL.filter((id) => {
      const d = getCardDef(id);
      return d.rarity === 'Rare' && !d.multiplayerOnly;
    });
    const id = run.playerRng.rewards.nextItem(pool);
    if (id) run.addCard(id);
  },
});

registerRelic({
  id: 'booming_conch',
  // BoomingConch: in Elite combats, draw 2 extra cards and gain 1 energy on turn 1.
  modifyHandDraw(c, _r, count) {
    if (c.playerTurnNumber <= 1 && c.roomType === 'elite') return count + 2;
    return count;
  },
  async afterSideTurnStart(c, _r, side) {
    if (side === 'player' && c.playerTurnNumber <= 1 && c.roomType === 'elite') {
      await Cmd.gainEnergy(c, 1);
    }
  },
});

registerRelic({
  id: 'fishing_rod',
  // FishingRod: every 3 Monster combats, upgrade a random upgradable card in your deck.
  onCombatEnd(run, r, won) {
    if (!won) return;
    const room = run.room;
    if (!room || room.type !== 'combat' || room.combat.roomType !== 'monster') return;
    r.counter++;
    if (r.counter % 3 !== 0) return;
    const candidates = run.player.deck.filter((c: CardInst) => !c.upgraded && !!getCardDef(c.defId).upgrade);
    const picked = run.rngSet.niche.nextItem(candidates);
    if (picked) run.restUpgrade(picked.uid);
  },
});

registerRelic({
  id: 'golden_pearl',
  async onObtain(run) {
    run.player.gold += 150;
  },
});

registerRelic({
  id: 'kaleidoscope',
  // Not supported yet: requires the other characters' card pools (locked in alpha).
});

registerRelic({
  id: 'lead_paperweight',
  // Not supported yet: requires the Colorless card pool.
});

registerRelic({
  id: 'lost_coffer',
  // LostCoffer: gain a 3-card reward and a potion reward.
  onObtain(run) {
    const cards = run.rollCardRewardPublic('regular', run.playerRng.rewards).map((c: { id: string }) => c.id);
    const potionId = run.playerRng.rewards.nextItem(POTION_POOL) ?? null;
    run.openRewardRoom({ cardChoices: cards, potionId, roomType: 'monster' });
  },
});

registerRelic({
  id: 'massive_scroll',
  // Multiplayer-only relic; single-player runs never allow it at Neow.
});

registerRelic({
  id: 'neows_torment',
  async onObtain(run) {
    run.addCard('neows_fury');
  },
});

registerRelic({
  id: 'new_leaf',
  async onObtain(run) {
    const [card] = await run.pickDeckCards('transform', 1, (c: CardInst) => run.canTransformCard(c));
    if (card) run.transformCardInDeck(card);
  },
});

registerRelic({
  id: 'phial_holster',
  async onObtain(run) {
    run.player.maxPotionSlots += 1;
    for (let i = 0; i < 2; i++) {
      const id = run.rngSet.combatPotionGeneration.nextItem(POTION_POOL);
      if (id) run.addPotion(id);
    }
  },
});

registerRelic({
  id: 'precise_scissors',
  async onObtain(run) {
    const [card] = await run.pickDeckCards('remove', 1, (c: CardInst) => run.canRemoveCard(c));
    if (card) run.removeCardFromDeck(card);
  },
});

registerRelic({
  id: 'scroll_boxes',
  // ScrollBoxes: choose 1 of 2 packs (2 Common + 1 Uncommon each, distinct across packs).
  async onObtain(run) {
    const commons = IRONCLAD_CARD_POOL.filter((id) => getCardDef(id).rarity === 'Common');
    const uncommons = IRONCLAD_CARD_POOL.filter((id) => getCardDef(id).rarity === 'Uncommon');
    const rewards = run.playerRng.rewards;
    const used = new Set<string>();
    const bundles: CardInst[][] = [];
    for (let b = 0; b < 2; b++) {
      const bundle: CardInst[] = [];
      for (let i = 0; i < 2; i++) {
        const id = rewards.nextItem(commons.filter((c) => !used.has(c)));
        if (!id) break;
        used.add(id);
        bundle.push(makeCard(id, false));
      }
      const uncommon = rewards.nextItem(uncommons.filter((c) => !used.has(c)));
      if (uncommon) {
        used.add(uncommon);
        bundle.push(makeCard(uncommon, false));
      }
      bundles.push(bundle);
    }
    let chosen: CardInst[] | null = bundles[0] ?? null;
    if (run.ui?.chooseBundle) {
      const picked = await run.ui.chooseBundle(bundles);
      if (picked) chosen = picked;
    }
    for (const card of chosen ?? []) run.player.deck.push(card);
  },
});

registerRelic({
  id: 'winged_boots',
  // Passive effect lives in RunState (selectable() / enter()): 3 free jumps to any room in the next row.
});

registerRelic({
  id: 'cursed_pearl',
  async onObtain(run) {
    run.addCard('greed');
    run.player.gold += 333;
  },
});

registerRelic({
  id: 'hefty_tablet',
  async onObtain(run) {
    const pool = IRONCLAD_CARD_POOL.filter((id) => {
      const d = getCardDef(id);
      return d.rarity === 'Rare' && !d.multiplayerOnly;
    });
    const used = new Set<string>();
    const choices: CardInst[] = [];
    for (let i = 0; i < 3 && used.size < pool.length; i++) {
      const id = run.playerRng.rewards.nextItem(pool.filter((c) => !used.has(c)));
      if (!id) break;
      used.add(id);
      choices.push(makeCard(id, false));
    }
    const chosen = run.ui ? await run.ui.chooseCard('rare', choices) : null;
    if (chosen) run.addCard(chosen.defId);
    run.addCard('injury');
  },
});

registerRelic({
  id: 'large_capsule',
  async onObtain(run) {
    for (let i = 0; i < 2; i++) await run.grantRandomRelic();
    run.addCard('strike_ironclad');
    run.addCard('defend_ironclad');
  },
});

registerRelic({
  id: 'leafy_poultice',
  async onObtain(run) {
    run.loseMaxHp(12);
    for (const tag of ['Strike', 'Defend'] as const) {
      const card = run.player.deck.find((c: CardInst) => getCardDef(c.defId).rarity === 'Basic' && cardHasTag(c, tag));
      if (card) run.transformCardInDeck(card);
    }
  },
});

registerRelic({
  id: 'neows_bones',
  async onObtain(run) {
    const pool = NEOW_RELIC_POOL.filter((id) => !run.player.relics.some((r: any) => r.defId === id));
    // PlayerRng.Rewards.Shuffle then take 2 relics (granted one after another).
    for (let i = pool.length - 1; i > 0; i--) {
      const j = run.playerRng.rewards.nextInt(i + 1);
      const tmp = pool[i]!;
      pool[i] = pool[j]!;
      pool[j] = tmp;
    }
    for (const id of pool.slice(0, 2)) await run.obtainRelic(id);
    const curse = run.rngSet.niche.nextItem(['injury']);
    if (curse) run.addCard(curse);
  },
});

registerRelic({
  id: 'precarious_shears',
  async onObtain(run) {
    const picks = await run.pickDeckCards('remove', 2, (c: CardInst) => run.canRemoveCard(c));
    for (const card of picks) run.removeCardFromDeck(card);
    run.player.hp = Math.max(0, run.player.hp - 16);
    if (run.player.hp <= 0) run.room = { type: 'over', won: false };
  },
});

registerRelic({
  id: 'silken_tress',
  // SilkenTress: lose all Gold; the first card reward has every option enchanted with Glam
  // (handled in RunState.rollRewards + takeRewardCard; combat engine plays Glam cards twice once).
  async onObtain(run) {
    run.player.gold = 0;
  },
});

registerRelic({
  id: 'silver_crucible',
  // Passive handled in RunState: first 3 card rewards are upgraded; first treasure is empty.
});

registerRelic({
  id: 'lava_rock',
  // Passive hook lives in RunState boss rewards (not part of the alpha slice yet).
});

registerRelic({
  id: 'neows_talisman',
  async onObtain(run) {
    const strike = [...run.player.deck].reverse().find((c: CardInst) => getCardDef(c.defId).rarity === 'Basic' && cardHasTag(c, 'Strike'));
    const defend = [...run.player.deck].reverse().find((c: CardInst) => getCardDef(c.defId).rarity === 'Basic' && cardHasTag(c, 'Defend'));
    if (strike) run.restUpgrade(strike.uid);
    if (defend) run.restUpgrade(defend.uid);
  },
});

registerRelic({
  id: 'nutritious_oyster',
  async onObtain(run) {
    run.gainMaxHp(11);
  },
});

registerRelic({
  id: 'pomander',
  async onObtain(run) {
    const [card] = await run.pickDeckCards('upgrade', 1, (c: CardInst) => !c.upgraded && !!getCardDef(c.defId).upgrade);
    if (card) run.restUpgrade(card.uid);
  },
});

registerRelic({
  id: 'small_capsule',
  async onObtain(run) {
    await run.grantRandomRelic();
  },
});

registerRelic({
  id: 'stone_humidifier',
  // StoneHumidifier: whenever you rest at a rest site, gain 5 Max HP.
  async onRest(run) {
    run.gainMaxHp(5);
  },
});

// ---------------------------------------------------------------------------
// Event relics (Sword of Stone / Sword of Jade / Byrdpip)
// ---------------------------------------------------------------------------

registerRelic({
  id: 'sword_of_stone',
  // SwordOfStone.AfterCombatVictory: after 5 elite victories, transform into Sword of Jade.
  onCombatEnd(run, r, won) {
    if (!won) return;
    const room = run.room;
    if (!room || room.type !== 'combat' || room.combat.roomType !== 'elite') return;
    r.counter++;
    if (r.counter < 5) return;
    const idx = run.player.relics.findIndex((x: any) => x.defId === 'sword_of_stone');
    if (idx >= 0) run.player.relics[idx] = { defId: 'sword_of_jade', counter: 0 };
  },
});

registerRelic({
  id: 'sword_of_jade',
  // SwordOfJade.AfterRoomEntered(CombatRoom): gain 3 Strength at the start of each combat.
  async onCombatStart(c) {
    await Cmd.applyPower(c, c.playerCreature, 'strength', 3, c.playerCreature);
  },
});

registerRelic({
  id: 'byrdpip',
  // Byrdpip: counts ByrdSwoop plays up to 6 (approximation: the pet creature summon and
  // the EVOLVE rest-site option are not modeled in this build).
  afterCardPlayed(c, r, play) {
    if (play?.card?.defId !== 'byrd_swoop') return;
    if (r.counter < 6) r.counter++;
  },
});

/** General relic pool used by combat rewards, shops, treasure and capsule relics. */
export const RELIC_POOL: string[] = ['vajra', 'oddly_smooth_stone', 'anchor', 'blood_vial'];

/**
 * Neow-option relics whose effects are implemented in this build. The remaining
 * Neow relics stay registered for their names/descriptions but are filtered out at
 * Neow until their dependencies (other card pools, enchantments, boss rewards, free
 * map travel) are ported.
 */
export const NEOW_CURSED_POOL: string[] = [
  'cursed_pearl',
  'hefty_tablet',
  'large_capsule',
  'leafy_poultice',
  'neows_bones',
  'precarious_shears',
  'silken_tress',
  'silver_crucible',
];

export const NEOW_POSITIVE_INITIAL: string[] = [
  'arcane_scroll',
  'booming_conch',
  'fishing_rod',
  'golden_pearl',
  'lost_coffer',
  'neows_torment',
  'new_leaf',
  'phial_holster',
  'precise_scissors',
  'scroll_boxes',
  'winged_boots',
  // Added once the other characters' pools / Colorless pool are ported:
  // 'kaleidoscope', 'lead_paperweight',
];

export const NEOW_POSITIVE_CONDITIONAL: string[] = ['small_capsule', 'nutritious_oyster', 'stone_humidifier', 'neows_talisman', 'pomander'];

/** Relics that NeowsBones may hand out (all Neow relics allowed at Neow, minus itself). */
export const NEOW_RELIC_POOL: string[] = [
  ...NEOW_CURSED_POOL,
  ...NEOW_POSITIVE_INITIAL,
  ...NEOW_POSITIVE_CONDITIONAL,
].filter((id) => id !== 'neows_bones');

export function isRelicRegistered(id: string): boolean {
  return !!getRelicDef(id);
}
