/**
 * Ancient-event relics (Hive: Orobas / Pael / Tezcatara; Glory: Nonupeipe / Tanx / Vakuu;
 * shared: Darv) ported from sts2-sim Models/Relics/*.cs (game baseline v0.115.0).
 *
 * Approximations documented in .workbuddy/memory:
 *  - Osty / Orbs / Arrows systems are not ported (Protector / Quadcast / DivineShot stand-ins).
 *  - Other characters' card pools are not ported yet (Prismatic Gem / Sea Glass fall back to Ironclad).
 *  - Pael's Legion pet creature is not summoned (block-doubling cooldown is modeled).
 */

import { registerRelic, allCards, getCardDef, getRelicDef } from '../registry';
import {
  Cmd,
  VP,
  cardHasTag,
  cardHasKeyword,
  makeCard,
  unstableShuffle,
  type CardInst,
  type RelicInst,
} from '../combat';
import { Rng } from '../../core/rng';
import { getDeterministicHashCode } from '../../core/hash';
import { CURSE_CARD_POOL } from './cards';
import { POTION_POOL } from './potions';
import { applyEnchant, canEnchantCard, TRANSCENDENCE_STARTERS } from '../enchant';
import type { EnchantKind } from '../enchant';

function sortCardsOrdinal(cards: CardInst[]): CardInst[] {
  return cards.sort((a, b) => (a.defId < b.defId ? -1 : a.defId > b.defId ? 1 : 0));
}

/** StableShuffle for cards (Id.Entry ordinal sort, then UnstableShuffle). */
function stableShuffleCards(cards: CardInst[], rng: Rng): CardInst[] {
  sortCardsOrdinal(cards);
  return unstableShuffle(cards, rng);
}

// ===========================================================================
// Orobas relics
// ===========================================================================

registerRelic({
  id: 'electric_shrymp',
  // ElectricShrymp.AfterObtained: enchant a Skill with Imbued.
  async onObtain(run) {
    const [card] = await run.pickDeckCards('enchantImbued', 1, (c: CardInst) => canEnchantCard(c, 'imbued'));
    if (card) run.enchantDeckCard(card, 'imbued', 1);
  },
});

registerRelic({
  id: 'glass_eye',
  // GlassEye.AfterObtained: five 3-card rewards (2 Common, 2 Uncommon, 1 Rare).
  async onObtain(run) {
    const rarities: ('Common' | 'Uncommon' | 'Rare')[] = ['Common', 'Common', 'Uncommon', 'Uncommon', 'Rare'];
    for (const rarity of rarities) {
      const choices = run.rollCardsOfRarity(rarity, 3, run.playerRng.rewards);
      const chosen = await run.chooseRewardOptionFromList('glassEye', choices);
      if (chosen) run.addCard(chosen.defId);
    }
  },
});

registerRelic({
  id: 'alchemical_coffer',
  // AlchemicalCoffer.AfterObtained: +4 potion slots filled with 4 distinct random potions.
  onObtain(run) {
    const originalSlotCount = run.player.maxPotionSlots;
    run.player.maxPotionSlots += 4;
    while (run.player.potions.length < run.player.maxPotionSlots) run.player.potions.push(null);
    const used = new Set<string>();
    for (let i = 0; i < 4; i++) {
      const remaining = POTION_POOL.filter((id) => !used.has(id));
      const id = run.playerRng.nonCombatGeneration.nextItem(remaining);
      if (!id) break;
      used.add(id);
      run.player.potions[originalSlotCount + i] = { defId: id };
    }
  },
});

registerRelic({
  id: 'driftwood',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // Driftwood: card rewards may be rerolled once (handled in RunState.rerollRewardCards).
});

registerRelic({
  id: 'radiant_pearl',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // RadiantPearl.BeforeHandDraw: turn 1, generate a Luminesce into the hand.
  afterPlayerTurnStart(c) {
    if (c.playerTurnNumber === 1) c.generateCard('luminesce', 'hand');
  },
});

registerRelic({
  id: 'sand_castle',
  // SandCastle.AfterObtained: upgrade 6 random upgradable cards.
  onObtain(run) {
    const cards = run.player.deck.filter((c: CardInst) => !c.upgraded && !!getCardDef(c.defId).upgrade);
    stableShuffleCards(cards, run.playerRng.nonCombatGeneration);
    for (const card of cards.slice(0, 6)) run.upgradeDeckCard(card);
  },
});

registerRelic({
  id: 'touch_of_orobas',
  // TouchOfOrobas.AfterObtained: replace the starter relic with its Ancient version.
  async onObtain(run) {
    const starter = run.player.relics.find((r: RelicInst) => r.defId === 'burning_blood');
    if (!starter) return;
    const idx = run.player.relics.indexOf(starter);
    const upgradedId = 'black_blood';
    const newInst: RelicInst = { defId: upgradedId, counter: 0, data: {} };
    run.player.relics.splice(idx, 1, newInst);
    const def = getRelicDef(upgradedId);
    if (def?.onObtain) await def.onObtain(run, newInst);
  },
});

registerRelic({
  id: 'archaic_tooth',
  // ArchaicTooth.AfterObtained: transform the first transcendence starter card, keeping upgrade/enchant.
  onObtain(run) {
    const card = run.player.deck.find((c: CardInst) => TRANSCENDENCE_STARTERS[c.defId]);
    if (!card) return;
    run.replaceCardPreserving(card, TRANSCENDENCE_STARTERS[card.defId]!);
  },
});

registerRelic({
  id: 'sea_glass',
  // SeaGlass.AfterObtained: 15 cards (5 each of Common/Uncommon/Rare); choose any number to add.
  async onObtain(run) {
    const rng = run.playerRng.rewards;
    const cards: CardInst[] = [];
    for (const rarity of ['Common', 'Uncommon', 'Rare'] as const) {
      cards.push(...run.rollCardsOfRarity(rarity, 5, rng));
    }
    const picked = await run.chooseCardsFromList('seaGlass', cards, cards.length);
    for (const card of picked) run.addCard(card.defId);
  },
});

registerRelic({
  id: 'prismatic_gem',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // PrismaticGem: +1 max energy; card reward pool modification requires other character pools (locked).
  modifyMaxEnergy() {
    return 1;
  },
});

// ===========================================================================
// Pael relics
// ===========================================================================

registerRelic({
  id: 'paels_flesh',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // PaelsFlesh: +1 max energy from turn 3 onward.
  modifyMaxEnergy(c) {
    return c.playerTurnNumber >= 3 ? 1 : 0;
  },
});

registerRelic({
  id: 'paels_horn',
  // PaelsHorn.AfterObtained: add 2 Relax.
  onObtain(run) {
    run.addCard('relax');
    run.addCard('relax');
  },
});

registerRelic({
  id: 'paels_tears',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // PaelsTears: end turn with unspent energy -> gain 2 extra energy next turn.
  beforeSideTurnEnd(c, r, side, participants) {
    if (side === 'player' && participants.includes(c.playerCreature)) {
      r.data = r.data ?? {};
      r.data.gainNextTurn = c.energy > 0;
    }
  },
  async afterEnergyReset(c, r) {
    if (r.data?.gainNextTurn) await Cmd.gainEnergy(c, 2);
  },
});

registerRelic({
  id: 'paels_wing',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // PaelsWing: sacrifice card rewards; every 2nd sacrifice grants a relic (RunState.sacrificeRewardCard).
});

registerRelic({
  id: 'paels_eye',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // PaelsEye: first time each combat you end a turn without playing cards, exhaust your hand and
  // take an extra turn before the enemy acts.
  shouldTakeExtraTurnEarly(c, r) {
    if (r.data?.usedThisCombat) return false;
    if (c.turn === 1 && c.player.relics.some((x: RelicInst) => x.defId === 'whispering_earring')) return false;
    if (c.manualCardsPlayedThisTurn > 0) return false;
    return true;
  },
  afterTakingExtraTurn(_c, r) {
    r.data = r.data ?? {};
    r.data.usedThisCombat = true;
  },
  onCombatEnd(_run, r) {
    r.data = r.data ?? {};
    r.data.usedThisCombat = false;
  },
});

registerRelic({
  id: 'paels_blood',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // PaelsBlood: draw 1 additional card at the start of your turn.
  modifyHandDraw(_c, _r, count) {
    return count + 1;
  },
});

registerRelic({
  id: 'paels_claw',
  // PaelsClaw.AfterObtained: enchant every Defend-eligible card with Goopy 1.
  onObtain(run) {
    for (const card of run.player.deck) {
      if (canEnchantCard(card, 'goopy')) applyEnchant(card, 'goopy', 1);
    }
  },
});

registerRelic({
  id: 'paels_tooth',
  // PaelsTooth: remove up to 5 upgradable cards on pickup; after each survived combat return one,
  // upgraded.
  async onObtain(run, r) {
    const picks = await run.pickDeckCards(
      'remove',
      5,
      (c: CardInst) => run.canRemoveCard(c) && !c.upgraded && !!getCardDef(c.defId).upgrade,
    );
    picks.sort((a: CardInst, b: CardInst) => (a.defId < b.defId ? -1 : a.defId > b.defId ? 1 : 0));
    r.data = r.data ?? {};
    r.data.cards = [];
    for (const card of picks) {
      if (run.removeCardFromDeck(card)) r.data.cards.push(card);
    }
  },
  onCombatEnd(run, r, won) {
    void won;
    if (run.player.hp <= 0) return;
    const stored: CardInst[] | undefined = r.data?.cards;
    if (!stored || stored.length === 0) return;
    const index = run.playerRng.rewards.nextInt(stored.length);
    const card = stored.splice(index, 1)[0]!;
    if (!card.upgraded && getCardDef(card.defId).upgrade) run.upgradeDeckCard(card);
    run.player.deck.push(card);
  },
});

registerRelic({
  id: 'paels_legion',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // PaelsLegion: doubles Block gained from a card, then sleeps for 2 turns.
  // (The pet creature itself is not summoned in this build.)
  modifyBlockMultiplicative(c, r, _target, _amount, props, card) {
    if (!card) return 1;
    if ((props & VP.Move) === 0) return 1;
    if ((r.data?.cooldown ?? 0) > 0) return 1;
    const affectedUid = r.data?.affectedUid;
    if (affectedUid != null && affectedUid !== card.uid) return 1;
    void c;
    return 2;
  },
  afterBlockGained(_c, r, _creature, amount, _props, card) {
    if (amount > 0 && card) {
      r.data = r.data ?? {};
      if (r.data.affectedUid == null || r.data.affectedUid === card.uid) r.data.affectedUid = card.uid;
    }
  },
  afterCardPlayed(_c, r, play) {
    if (r.data?.affectedUid != null && play?.card?.uid === r.data.affectedUid) {
      r.data.affectedUid = null;
      r.data.cooldown = 2;
    }
  },
  afterSideTurnStart(c, r, _side, participants) {
    if (participants.includes(c.playerCreature)) {
      r.data = r.data ?? {};
      r.data.cooldown = (r.data.cooldown ?? 0) - 1;
    }
  },
  onCombatEnd(_run, r) {
    r.data = { cooldown: 0, affectedUid: null };
  },
});

registerRelic({
  id: 'paels_growth',
  // PaelsGrowth.AfterObtained: enchant a card with Clone 4.
  async onObtain(run) {
    const [card] = await run.pickDeckCards('enchantClone', 1, (c: CardInst) => canEnchantCard(c, 'clone'));
    if (card) run.enchantDeckCard(card, 'clone', 4);
  },
});

// ===========================================================================
// Tezcatara relics
// ===========================================================================

registerRelic({
  id: 'very_hot_cocoa',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // VeryHotCocoa: gain 4 energy at the start of turn 1.
  async afterSideTurnStart(c, _r, _side, participants) {
    if (participants.includes(c.playerCreature) && c.playerTurnNumber === 1) await Cmd.gainEnergy(c, 4);
  },
});

registerRelic({
  id: 'yummy_cookie',
  // YummyCookie.AfterObtained: upgrade 4 cards in the deck.
  async onObtain(run) {
    const picks = await run.pickDeckCards('upgrade', 4, (c: CardInst) => !c.upgraded && !!getCardDef(c.defId).upgrade);
    for (const card of picks) run.upgradeDeckCard(card);
  },
});

registerRelic({
  id: 'biiig_hug',
  // BiiigHug: remove 4 cards on pickup; after each shuffle add a Soot into the draw pile.
  async onObtain(run) {
    const picks = await run.pickDeckCards('remove', 4, (c: CardInst) => run.canRemoveCard(c));
    for (const card of picks) run.removeCardFromDeck(card);
  },
  afterShuffle(c) {
    const soot = makeCard('soot', false);
    c.insertRandomIntoDraw(soot);
  },
});

registerRelic({
  id: 'storybook',
  // Storybook.AfterObtained: add Brightest Flame.
  onObtain(run) {
    run.addCard('brightest_flame');
  },
});

registerRelic({
  id: 'toasty_mittens',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // ToastyMittens.AfterPlayerTurnStart: exhaust 1 card from hand (not cancelable) and gain 1 Strength.
  async afterPlayerTurnStart(c) {
    const hand = [...c.hand];
    let card: CardInst | null = null;
    if (hand.length > 0) card = (await c.ui.chooseCard('toastyMittens', hand)) ?? hand[0]!;
    if (card && card.pile === 'hand') await c.exhaustCard(card, false);
    await Cmd.applyPower(c, c.playerCreature, 'strength', 1, c.playerCreature, null);
  },
});

registerRelic({
  id: 'golden_compass',
  // GoldenCompass.AfterObtained: replace the current act map with a fixed single path.
  onObtain(run, r) {
    r.data = r.data ?? {};
    r.data.goldenPathAct = run.actIndex;
    run.applyGoldenCompassMap();
  },
});

registerRelic({
  id: 'pumpkin_candle',
  // PumpkinCandle: KindleCount starts at 5; +1 max energy while lit; -1 after each combat.
  onObtain(_run, r) {
    r.data = r.data ?? {};
    r.data.kindle = (r.data.kindle ?? 0) + 5;
  },
  modifyMaxEnergy(_c, r) {
    return (r.data?.kindle ?? 0) > 0 ? 1 : 0;
  },
  onCombatEnd(_run, r) {
    r.data = r.data ?? {};
    if ((r.data.kindle ?? 0) > 0) r.data.kindle--;
  },
});

registerRelic({
  id: 'toy_box',
  // ToyBox: obtain 5 Wax Relics; every 3 combats the left-most unmelted Wax Relic melts away.
  async onObtain(run, r) {
    r.data = { combatsSeen: 0 };
    for (let i = 0; i < 5; i++) {
      const id = run.pullNextRelic(run.playerRng.rewards);
      if (!id) continue;
      await run.obtainRelic(id);
      const inst = run.relicInst(id);
      if (inst) inst.data = { ...(inst.data ?? {}), wax: true };
    }
  },
  onCombatEnd(run, r) {
    r.data = r.data ?? { combatsSeen: 0 };
    if ((r.data.combatsSeen ?? 0) >= 15) return;
    r.data.combatsSeen = (r.data.combatsSeen ?? 0) + 1;
    if (r.data.combatsSeen % 3 !== 0) return;
    const idx = run.player.relics.findIndex(
      (x: RelicInst) => x.defId !== 'toy_box' && x.data?.wax && !x.data?.melted,
    );
    if (idx >= 0) {
      const melted = run.player.relics[idx]!.defId;
      run.player.relics.splice(idx, 1);
      run.addLog('run.relicMelted', { relic: melted });
    }
  },
});

registerRelic({
  id: 'seal_of_gold',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // SealOfGold: at the start of your turn, if you have >= 3 gold, gain 1 energy and lose 3 gold.
  async afterSideTurnStart(c, _r, _side, participants) {
    if (participants.includes(c.playerCreature) && c.player.gold >= 3) {
      await Cmd.gainEnergy(c, 1);
      c.player.gold -= 3;
    }
  },
});

registerRelic({
  id: 'nutritious_soup',
  // NutritiousSoup.AfterObtained: enchant all Basic Strikes with Tezcatara's Ember 1.
  onObtain(run) {
    for (const card of [...run.player.deck]) {
      if (getCardDef(card.defId).rarity === 'Basic' && cardHasTag(card, 'Strike') && canEnchantCard(card, 'tezcat_ember')) {
        applyEnchant(card, 'tezcat_ember', 1);
      }
    }
  },
});

// ===========================================================================
// Nonupeipe relics
// ===========================================================================

registerRelic({
  id: 'blessed_antler',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // BlessedAntler: +1 max energy; turn 1 shuffle 3 Dazed into the draw pile.
  modifyMaxEnergy() {
    return 1;
  },
  onCombatStart(c) {
    for (let i = 0; i < 3; i++) c.insertRandomIntoDraw(makeCard('dazed', false));
  },
});

registerRelic({
  id: 'brilliant_scarf',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // BrilliantScarf: the 6th card played from hand each turn is free.
  modifyEnergyCost(_c, r, card, _cost) {
    if (!card) return null;
    if ((r.data?.cardsPlayed ?? 0) !== 5) return null;
    if (card.pile !== 'hand' && card.pile !== 'play') return null;
    return 0;
  },
  afterCardPlayed(_c, r, play) {
    if (play && !play.isAutoPlay) {
      r.data = r.data ?? {};
      r.data.cardsPlayed = (r.data.cardsPlayed ?? 0) + 1;
    }
  },
  afterSideTurnStart(c, r, _side, participants) {
    if (participants.includes(c.playerCreature)) {
      r.data = r.data ?? {};
      r.data.cardsPlayed = 0;
    }
  },
  onCombatEnd(_run, r) {
    r.data = r.data ?? {};
    r.data.cardsPlayed = 0;
  },
});

registerRelic({
  id: 'delicate_frond',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // DelicateFrond: at the start of each combat, fill all empty potion slots with random potions.
  onCombatStart(c, r) {
    const run: any = c.run;
    if (!run || !run.playerRng) return;
    let guard = 0;
    while (guard < 10) {
      const hasEmpty = c.player.potions.slice(0, c.player.maxPotionSlots).some((p: unknown) => !p);
      if (!hasEmpty) break;
      const id = run.playerRng.nonCombatGeneration.nextItem(POTION_POOL);
      if (!id) break;
      if (typeof run.addPotion !== 'function' || !run.addPotion(id)) break;
      guard++;
    }
    void r;
  },
});

registerRelic({
  id: 'diamond_diadem',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // DiamondDiadem: turn 1, gain 20 Block (Unpowered) and 1 Blur.
  async afterSideTurnStart(c, _r, _side, participants) {
    if (!participants.includes(c.playerCreature) || c.playerTurnNumber > 1) return;
    await c.gainBlock(c.playerCreature, 20, VP.Unpowered, null);
    await Cmd.applyPower(c, c.playerCreature, 'blur', 1, c.playerCreature, null);
  },
});

registerRelic({
  id: 'fur_coat',
  // FurCoat: mark 8 random Monster/Elite rooms of the current act; enemies there have 1 HP.
  onObtain(run, r) {
    const rng = new Rng(
      (run.rngSet.seed + BigInt(0) + BigInt(getDeterministicHashCode('FUR_COAT'))) & 0xffffffffffffffffn,
    );
    const candidates = run.map.nodes.filter((n: any) => n.type === 'monster' || n.type === 'elite');
    unstableShuffle(candidates, rng);
    r.data = r.data ?? {};
    r.data.actIndex = run.actIndex;
    r.data.coords = candidates.slice(0, 8).map((n: any) => `${n.col},${n.row}`);
  },
  onCombatStart(c, r) {
    const run: any = c.run;
    const cur = run?.current;
    if (!cur) return;
    if (r.data?.actIndex !== run.actIndex) return;
    if (!(r.data?.coords ?? []).includes(`${cur.col},${cur.row}`)) return;
    for (const e of c.enemies) {
      if (e.alive) e.hp = 1;
    }
  },
  afterCreatureAddedToCombat(c, r, creature) {
    if (creature.side !== 'enemy') return;
    const run: any = c.run;
    const cur = run?.current;
    if (!cur) return;
    if (r.data?.actIndex !== run.actIndex) return;
    if (!(r.data?.coords ?? []).includes(`${cur.col},${cur.row}`)) return;
    creature.hp = 1;
  },
});

registerRelic({
  id: 'glitter',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // Glitter: card rewards are enchanted with Glam (handled in RunState.rollRewards).
});

registerRelic({
  id: 'jewelry_box',
  // JewelryBox.AfterObtained: add Apotheosis.
  onObtain(run) {
    run.addCard('apotheosis');
  },
});

registerRelic({
  id: 'looming_fruit',
  // LoomingFruit.AfterObtained: gain 31 Max HP.
  onObtain(run) {
    run.gainMaxHp(31);
  },
});

registerRelic({
  id: 'signet_ring',
  // SignetRing.AfterObtained: gain 888 Gold.
  onObtain(run) {
    run.gainGold(888);
  },
});

registerRelic({
  id: 'beautiful_bracelet',
  // BeautifulBracelet.AfterObtained: enchant 4 random Swift-eligible cards with Swift 2.
  onObtain(run) {
    const cards = run.player.deck.filter((c: CardInst) => canEnchantCard(c, 'swift'));
    unstableShuffle(cards, run.playerRng.nonCombatGeneration);
    for (const card of cards.slice(0, 4)) applyEnchant(card, 'swift', 2);
  },
});

// ===========================================================================
// Tanx relics
// ===========================================================================

registerRelic({
  id: 'claws',
  // Claws.AfterObtained: transform up to 6 non-Quest transformable cards into Maul.
  async onObtain(run) {
    const picks = await run.pickDeckCards(
      'transform',
      6,
      (c: CardInst) => getCardDef(c.defId).type !== 'Quest' && run.canTransformCard(c),
    );
    for (const card of picks) run.replaceCardPreserving(card, 'maul');
  },
});

registerRelic({
  id: 'crossbow',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // Crossbow: start of turn, add a random Attack into your hand; free to play this turn.
  afterSideTurnStart(c, _r, _side, participants) {
    if (!participants.includes(c.playerCreature)) return;
    const card = c.generateRandomCombatCard((d: { type: string }) => d.type === 'Attack');
    if (!card) return;
    card.freeThisTurn = true;
    c.addGeneratedCardToHand(card);
  },
});

registerRelic({
  id: 'iron_club',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // IronClub: every 4 cards played, draw 1 card (counter never resets).
  async afterCardPlayed(c, r, play) {
    if (!play?.card) return;
    r.data = r.data ?? {};
    r.data.cardsPlayed = (r.data.cardsPlayed ?? 0) + 1;
    if (r.data.cardsPlayed % 4 === 0) await Cmd.draw(c, 1);
  },
});

registerRelic({
  id: 'meat_cleaver',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // MeatCleaver: unlocks the Cook rest-site option (RunState.restCook).
});

registerRelic({
  id: 'sai',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // Sai: start of turn, gain 7 Block (Unpowered).
  async afterSideTurnStart(c, _r, _side, participants) {
    if (participants.includes(c.playerCreature)) await c.gainBlock(c.playerCreature, 7, VP.Unpowered, null);
  },
});

registerRelic({
  id: 'spiked_gauntlets',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // SpikedGauntlets: +1 max energy; Powers cost 1 more.
  modifyMaxEnergy() {
    return 1;
  },
  modifyEnergyCost(_c, _r, card, cost) {
    if (!card) return null;
    return getCardDef(card.defId).type === 'Power' ? cost + 1 : null;
  },
});

registerRelic({
  id: 'tanxs_whistle',
  // TanxsWhistle.AfterObtained: add Whistle.
  onObtain(run) {
    run.addCard('whistle');
  },
});

registerRelic({
  id: 'throwing_axe',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // ThrowingAxe: the first card played each combat is played an extra time.
  modifyCardPlayCount(_c, r) {
    return r.data?.used ? 0 : 1;
  },
  afterModifyingCardPlayCount(_c, r) {
    r.data = r.data ?? {};
    r.data.used = true;
  },
  onCombatEnd(_run, r) {
    r.data = { used: false };
  },
});

registerRelic({
  id: 'war_hammer',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // WarHammer: after an Elite victory, upgrade 4 random cards.
  onCombatEnd(run, _r, won) {
    if (!won) return;
    const room = run.room;
    if (!room || room.type !== 'combat' || room.combat.roomType !== 'elite') return;
    const cards = run.player.deck.filter((c: CardInst) => !c.upgraded && !!getCardDef(c.defId).upgrade);
    stableShuffleCards(cards, run.playerRng.nonCombatGeneration);
    for (const card of cards.slice(0, 4)) run.upgradeDeckCard(card);
  },
});

registerRelic({
  id: 'tri_boomerang',
  // TriBoomerang.AfterObtained: choose 3 Attacks and enchant them with Instinct 1.
  async onObtain(run) {
    const picks = await run.pickDeckCards('enchantInstinct', 3, (c: CardInst) => canEnchantCard(c, 'instinct'));
    for (const card of picks) run.enchantDeckCard(card, 'instinct', 1);
  },
});

// ===========================================================================
// Vakuu relics
// ===========================================================================

registerRelic({
  id: 'blood_soaked_rose',
  // BloodSoakedRose: +1 max energy; add Enthralled.
  modifyMaxEnergy() {
    return 1;
  },
  onObtain(run) {
    run.addCard('enthralled');
  },
});

registerRelic({
  id: 'whispering_earring',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // WhisperingEarring: +1 max energy; Vakuu plays your first turn for you (up to 13 cards).
  modifyMaxEnergy() {
    return 1;
  },
  async afterPlayerTurnStart(c) {
    if (c.playerTurnNumber !== 1) return;
    for (let i = 0; i < 13; i++) {
      if (!c.isInProgress || c.playerCreature.hp <= 0) return;
      let played = false;
      for (const card of [...c.hand]) {
        const def = getCardDef(card.defId);
        let target = null;
        if (def.target === 'AnyEnemy') {
          const enemies = c.hittableEnemies();
          if (enemies.length === 0) continue;
          target = enemies[0]!;
        }
        const reason = c.canPlayCard(card, target);
        if (reason) continue;
        const ok = await c.playCard(card, target);
        if (ok) {
          played = true;
          break;
        }
      }
      if (!played) return;
    }
  },
});

registerRelic({
  id: 'fiddle',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // Fiddle: draw 2 additional cards at the start of your turn; cannot draw during your turn.
  modifyHandDraw(_c, _r, count) {
    return count + 2;
  },
  shouldDraw(c, _r, fromHandDraw) {
    return fromHandDraw || c.phase !== 'player';
  },
});

registerRelic({
  id: 'preserved_fog',
  // PreservedFog: remove 3 cards, add Folly.
  async onObtain(run) {
    const picks = await run.pickDeckCards('remove', 3, (c: CardInst) => run.canRemoveCard(c));
    for (const card of picks) run.removeCardFromDeck(card);
    run.addCard('folly');
  },
});

registerRelic({
  id: 'sere_talon',
  // SereTalon: lose 9 Max HP, add 3 Wish.
  onObtain(run) {
    run.loseMaxHp(9);
    run.addCard('wish');
    run.addCard('wish');
    run.addCard('wish');
  },
});

registerRelic({
  id: 'distinguished_cape',
  // DistinguishedCape: add 2 random modifier-generatable curses and 3 Apparition.
  onObtain(run) {
    const curses = CURSE_CARD_POOL.filter((id) => id !== 'ascenders_bane').sort((a, b) =>
      a < b ? -1 : a > b ? 1 : 0,
    );
    for (let i = 0; i < 2 && curses.length > 0; i++) {
      const id = run.playerRng.nonCombatGeneration.nextItem(curses);
      if (!id) break;
      curses.splice(curses.indexOf(id), 1);
      run.addCard(id);
    }
    run.addCard('apparition');
    run.addCard('apparition');
    run.addCard('apparition');
  },
});

registerRelic({
  id: 'choices_paradox',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // ChoicesParadox: turn 1, generate 5 distinct character cards (with Retain); choose 1 for hand.
  async afterPlayerTurnStart(c) {
    if (c.playerTurnNumber !== 1) return;
    const pool = allCards().filter(
      (d) =>
        (d.rarity === 'Common' || d.rarity === 'Uncommon' || d.rarity === 'Rare') &&
        !d.multiplayerOnly &&
        d.canBeGeneratedInCombat !== false,
    );
    const choices: CardInst[] = [];
    const used = new Set<string>();
    for (let i = 0; i < 5; i++) {
      const remaining = pool.filter((d: any) => !used.has(d.id));
      const def = c.rngs.combatCardGeneration.nextItem(remaining);
      if (!def) break;
      used.add(def.id);
      const card = makeCard(def.id, false);
      card.extraKeywords = ['Retain'];
      choices.push(card);
    }
    if (choices.length === 0) return;
    const chosen = await c.ui.chooseCard('choicesParadox', choices);
    if (!chosen) return;
    const card = makeCard(chosen.defId, chosen.upgraded);
    card.extraKeywords = ['Retain'];
    c.addGeneratedCardToHand(card);
  },
});

registerRelic({
  id: 'music_box',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // MusicBox: create an Ethereal copy of the first Attack you play each turn.
  beforeCardPlayed(_c, r, play) {
    r.data = r.data ?? {};
    if (r.data.beingPlayed != null || r.data.usedThisTurn) return;
    if (play?.card && getCardDef(play.card.defId).type === 'Attack') r.data.beingPlayed = play.card.uid;
  },
  afterCardPlayed(c, r, play) {
    if (r.data?.beingPlayed == null) return;
    if (play?.card?.uid !== r.data.beingPlayed) return;
    c.generateCardCopy(play.card, 'hand', ['Ethereal']);
    r.data.usedThisTurn = true;
    r.data.beingPlayed = null;
  },
  afterSideTurnStart(c, r, _side, participants) {
    if (participants.includes(c.playerCreature)) {
      r.data = r.data ?? {};
      r.data.usedThisTurn = false;
      r.data.beingPlayed = null;
    }
  },
  onCombatEnd(_run, r) {
    r.data = { usedThisTurn: false, beingPlayed: null };
  },
});

registerRelic({
  id: 'lords_parasol',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // LordsParasol: buying out the merchant happens in RunState.createShop.
});

registerRelic({
  id: 'jeweled_mask',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // JeweledMask: turn 1, put a random Power from the draw pile into hand; free this combat.
  afterPlayerTurnStart(c) {
    if (c.playerTurnNumber !== 1) return;
    const powers = c.drawPile.filter((card: CardInst) => getCardDef(card.defId).type === 'Power');
    if (powers.length === 0) return;
    const nonInnate = powers.filter((card: CardInst) => !cardHasKeyword(card, 'Innate'));
    const pool = nonInnate.length > 0 ? nonInnate : powers;
    const selected = c.rngs.combatCardSelection.nextItem(pool);
    if (!selected) return;
    if (selected.cost !== -1) selected.costOverrideCombat = 0;
    const idx = c.drawPile.indexOf(selected);
    if (idx < 0) return;
    c.drawPile.splice(idx, 1);
    if (c.hand.length < 10) {
      selected.pile = 'hand';
      c.hand.push(selected);
    } else {
      selected.pile = 'discard';
      c.discardPile.push(selected);
    }
  },
});

// ===========================================================================
// Darv relics
// ===========================================================================

registerRelic({
  id: 'astrolabe',
  // Astrolabe: transform 3 cards, then upgrade the replacements.
  async onObtain(run) {
    const picks = await run.pickDeckCards('transform', 3, (c: CardInst) => run.canTransformCard(c));
    for (const card of picks) run.transformCardInDeck(card, undefined, { upgrade: true });
  },
});

registerRelic({
  id: 'black_star',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // BlackStar: Elites drop an additional relic (handled in RunState.rollRewards).
});

registerRelic({
  id: 'calling_bell',
  // CallingBell: obtain Curse of the Bell and three relic rewards (approximation: grant 3 relics).
  async onObtain(run) {
    run.addCard('curse_of_the_bell');
    for (let i = 0; i < 3; i++) await run.grantRandomRelic();
  },
});

registerRelic({
  id: 'empty_cage',
  // EmptyCage: remove 2 cards.
  async onObtain(run) {
    const picks = await run.pickDeckCards('remove', 2, (c: CardInst) => run.canRemoveCard(c));
    for (const card of picks) run.removeCardFromDeck(card);
  },
});

registerRelic({
  id: 'pandoras_box',
  // PandorasBox: transform all Basic Strikes and Defends.
  onObtain(run) {
    const originals = run.player.deck.filter(
      (c: CardInst) =>
        getCardDef(c.defId).rarity === 'Basic' &&
        (cardHasTag(c, 'Strike') || cardHasTag(c, 'Defend')) &&
        run.canRemoveCard(c),
    );
    for (const card of originals) run.transformCardInDeck(card);
  },
});

registerRelic({
  id: 'runic_pyramid',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // RunicPyramid: do not discard your hand at end of turn.
  shouldFlush() {
    return false;
  },
});

registerRelic({
  id: 'snecko_eye',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // SneckoEye: draw 2 additional cards each turn; start each combat Confused.
  modifyHandDraw(_c, _r, count) {
    return count + 2;
  },
  async onCombatStart(c) {
    await Cmd.applyPower(c, c.playerCreature, 'confused', 1, c.playerCreature, null);
  },
});

registerRelic({
  id: 'ectoplasm',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // Ectoplasm: cannot gain gold; +1 max energy.
  modifyMaxEnergy() {
    return 1;
  },
});

registerRelic({
  id: 'sozu',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // Sozu: cannot obtain potions; +1 max energy.
  modifyMaxEnergy() {
    return 1;
  },
});

registerRelic({
  id: 'philosophers_stone',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // PhilosophersStone: +1 max energy; all enemies start combat with 1 Strength.
  modifyMaxEnergy() {
    return 1;
  },
  async afterCreatureAddedToCombat(c, _r, creature) {
    if (creature.side === 'enemy' && creature.alive) {
      await Cmd.applyPower(c, creature, 'strength', 1, null, null);
    }
  },
});

registerRelic({
  id: 'velvet_choker',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // VelvetChoker: +1 max energy; at most 6 cards played per turn (enforced in Combat.canPlayCard).
  modifyMaxEnergy() {
    return 1;
  },
});

registerRelic({
  id: 'dusty_tome',
  // DustyTome: obtain the pre-picked Ancient card, upgraded.
  onObtain(run, r) {
    const cardId: string | undefined = r.data?.ancientCard;
    if (!cardId) return;
    const card = makeCard(cardId, true);
    run.player.deck.push(card);
  },
});

registerRelic({
  id: 'black_blood',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // BlackBlood: heal 12 after winning a combat.
  onCombatEnd(run, _r, won) {
    if (won && run.player.hp > 0) {
      const before = run.player.hp;
      run.player.hp = Math.min(run.player.maxHp, run.player.hp + 12);
      if (run.player.hp > before) run.addLog?.('run.healed', { amount: run.player.hp - before });
    }
  },
});

registerRelic({
  id: 'circlet',
  // Ancient relic: kept when trading (RelicModel.IsTradable).
  tradable: true,
  // Circlet: no gameplay effect (fallback starter replacement).
});
