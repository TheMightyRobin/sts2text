/**
 * Act 1 (Overgrowth) map-point events, ported from sts2-sim Models/Events/*.cs.
 *
 * Entry ids and page/option keys match the official localization tables, which drive the
 * narrative and option texts (src/i18n/describe.ts eventPageText / eventOptionText).
 * Values computed in CalculateVars are stored on the scene and mirrored into `vars` with
 * the game's DynamicVar names so the official placeholders ({Gold}, {HpLoss}, …) resolve.
 */

import type { Rng } from '../../core/rng';
import { registerEvent, type EventCtx } from '../events';
import { getCardDef } from '../registry';
import { t } from '../../i18n';

const isTransformable = (run: any, card: any): boolean =>
  run.canTransformCard(card) && getCardDef(card.defId).type !== 'Quest';

const isUpgradable = (card: any): boolean => !!getCardDef(card.defId).upgrade;

/** EnchantmentModel.CanEnchant: no Status/Curse/Quest cards, no existing enchantment. */
function canEnchant(card: any, enchantId: 'sown' | 'slither'): boolean {
  const def = getCardDef(card.defId);
  if (def.type === 'Status' || def.type === 'Curse' || def.type === 'Quest') return false;
  if (card.enchant) return false;
  if (enchantId === 'slither') {
    // Slither.CanEnchant: not Unplayable and not an X-cost card.
    if ((def.keywords ?? []).includes('Unplayable')) return false;
    if (def.cost === -1) return false;
  }
  return true;
}

function deckHasEventPet(run: any): boolean {
  return run.player.relics.some((r: any) => r.defId === 'byrdpip');
}

function relicAvailable(run: any): boolean {
  return run.hasUnclaimedRelic();
}

// ---------------------------------------------------------------------------
// AROMA_OF_CHAOS — transform or upgrade one card
// ---------------------------------------------------------------------------

registerEvent({
  id: 'AROMA_OF_CHAOS',
  pools: ['overgrowth'],
  calculateVars(ctx) {
    // The official MAINTAIN_CONTROL page prints three "[blue]Core Principles[/blue]" lines via
    // {AromaPrinciple}; the principle names are flavor-only (not extracted), so we render blanks.
    ctx.vars.AromaPrinciple = '';
  },
  options() {
    return [
      {
        key: 'LET_GO',
        async run(ctx) {
          const [card] = await ctx.run.pickDeckCards('transform', 1, (c: any) => isTransformable(ctx.run, c));
          if (card) ctx.run.transformCardInDeck(card, ctx.rng);
          ctx.finish('LET_GO');
        },
      },
      {
        key: 'MAINTAIN_CONTROL',
        async run(ctx) {
          const [card] = await ctx.run.pickDeckCards('upgrade', 1, (c: any) => isUpgradable(c));
          if (card) ctx.run.restUpgrade(card.uid);
          ctx.finish('MAINTAIN_CONTROL');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// BYRDONIS_NEST — eat the egg (+7 Max HP) or take it (Byrdonis Egg quest card)
// ---------------------------------------------------------------------------

registerEvent({
  id: 'BYRDONIS_NEST',
  pools: ['overgrowth'],
  isAllowed(run) {
    return !deckHasEventPet(run);
  },
  calculateVars(ctx) {
    ctx.vars.MaxHp = 7;
    ctx.vars.Card = t('card.byrdonis_egg');
  },
  options(ctx) {
    const opts: any[] = [
      {
        key: 'EAT',
        run(c: EventCtx) {
          c.run.gainMaxHp(7);
          c.finish('EAT');
        },
      },
    ];
    if (!deckHasEventPet(ctx.run)) {
      opts.push({
        key: 'TAKE',
        run(c: EventCtx) {
          c.run.addCard('byrdonis_egg');
          c.finish('TAKE');
        },
      });
    }
    return opts;
  },
});

// ---------------------------------------------------------------------------
// DENSE_VEGETATION — trudge on for gold (lose 8 HP) or rest and fight 4 Wrigglers
// ---------------------------------------------------------------------------

registerEvent({
  id: 'DENSE_VEGETATION',
  pools: ['overgrowth'],
  isAllowed(run) {
    return run.player.hp > 8;
  },
  calculateVars(ctx) {
    const gold = ctx.rng.nextIntRange(61, 100);
    const heal = Math.floor((ctx.run.player.maxHp * 3) / 10);
    ctx.data.gold = gold;
    ctx.data.heal = heal;
    ctx.vars.Gold = gold;
    ctx.vars.HpLoss = 8;
    ctx.vars.Heal = heal;
  },
  options(ctx) {
    if (ctx.scene.page === 'REST') {
      return [
        {
          key: 'FIGHT',
          run(c: EventCtx) {
            c.finish();
            c.run.startEventCombat(() =>
              [1, 2, 3, 4].map((i) => ({ id: 'wriggler', props: { startStunned: false }, slot: `wriggler${i}` })),
            );
          },
        },
      ];
    }
    return [
      {
        key: 'TRUDGE_ON',
        run(c: EventCtx) {
          c.run.gainGold(c.data.gold as number);
          c.run.damagePlayer(8);
          if (c.run.isOver()) return;
          c.finish('TRUDGE_ON');
        },
      },
      {
        key: 'REST',
        run(c: EventCtx) {
          c.run.healPlayer(c.data.heal as number);
          c.show('REST');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// JUNGLE_MAZE_ADVENTURE — solo quest (150±15 gold, lose 18 HP) or join forces (50±15)
// ---------------------------------------------------------------------------

registerEvent({
  id: 'JUNGLE_MAZE_ADVENTURE',
  pools: ['overgrowth'],
  isAllowed(run) {
    return run.player.hp > 18;
  },
  calculateVars(ctx) {
    const soloGold = Math.trunc(150 + ctx.rng.nextFloat(-15, 15));
    const joinGold = Math.trunc(50 + ctx.rng.nextFloat(-15, 15));
    ctx.data.soloGold = soloGold;
    ctx.data.joinGold = joinGold;
    ctx.vars.IsMultiplayer = false;
    ctx.vars.SoloGold = soloGold;
    ctx.vars.SoloHp = 18;
    ctx.vars.JoinForcesGold = joinGold;
  },
  options() {
    return [
      {
        key: 'SOLO_QUEST',
        run(c: EventCtx) {
          c.run.damagePlayer(18);
          c.run.gainGold(c.data.soloGold as number);
          if (c.run.isOver()) return;
          c.finish('SOLO_QUEST');
        },
      },
      {
        key: 'JOIN_FORCES',
        run(c: EventCtx) {
          c.run.gainGold(c.data.joinGold as number);
          c.finish('JOIN_FORCES');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// LUMINOUS_CHOIR — remove 2 cards and take Spore Mind, or pay gold for a relic
// ---------------------------------------------------------------------------

const LUMINOUS_BASE_COST = 149;

registerEvent({
  id: 'LUMINOUS_CHOIR',
  pools: ['overgrowth'],
  isAllowed(run) {
    return run.player.gold >= LUMINOUS_BASE_COST && relicAvailable(run);
  },
  calculateVars(ctx) {
    const cost = LUMINOUS_BASE_COST - ctx.rng.nextIntRange(0, 50);
    ctx.data.cost = cost;
    ctx.vars.Gold = cost;
  },
  options(ctx) {
    const cost = ctx.data.cost as number;
    const opts: any[] = [
      {
        key: 'REACH_INTO_THE_FLESH',
        async run(c: EventCtx) {
          const picked = await c.run.pickDeckCards('remove', 2, (card: any) => c.run.canRemoveCard(card));
          for (const card of picked) c.run.removeCardFromDeck(card);
          c.run.addCard('spore_mind');
          c.finish('REACH_INTO_THE_FLESH');
        },
      },
    ];
    if (ctx.run.player.gold >= cost && relicAvailable(ctx.run)) {
      opts.push({
        key: 'OFFER_TRIBUTE',
        async run(c: EventCtx) {
          c.run.loseGold(cost);
          const relic = c.run.pullNextRelic(c.rng);
          await c.run.obtainRelic(relic);
          c.finish('OFFER_TRIBUTE');
        },
      });
    } else {
      opts.push({ key: 'OFFER_TRIBUTE_LOCKED', locked: true });
    }
    return opts;
  },
});

// ---------------------------------------------------------------------------
// MORPHIC_GROVE — lose all gold and transform 2 cards, or gain 5 Max HP
// ---------------------------------------------------------------------------

registerEvent({
  id: 'MORPHIC_GROVE',
  pools: ['overgrowth'],
  isAllowed(run) {
    return run.player.gold >= 100 && run.player.deck.filter((c: any) => isTransformable(run, c)).length >= 2;
  },
  calculateVars(ctx) {
    ctx.vars.IsMultiplayer = false;
    ctx.vars.MaxHp = 5;
  },
  options() {
    return [
      {
        key: 'GROUP',
        async run(c: EventCtx) {
          c.run.loseGold(c.run.player.gold);
          const picked = await c.run.pickDeckCards('transform', 2, (card: any) => isTransformable(c.run, card));
          for (const card of picked) c.run.transformCardInDeck(card, c.rng);
          c.finish('GROUP');
        },
      },
      {
        key: 'LONER',
        run(c: EventCtx) {
          c.run.gainMaxHp(5);
          c.finish('LONER');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// SAPPHIRE_SEED — heal 9 and upgrade a card, or enchant a card with Sown
// ---------------------------------------------------------------------------

registerEvent({
  id: 'SAPPHIRE_SEED',
  pools: ['overgrowth'],
  calculateVars(ctx) {
    ctx.vars.Heal = 9;
    ctx.vars.Enchantment = t('enchant.sown');
  },
  options(ctx) {
    const opts: any[] = [
      {
        key: 'EAT',
        async run(c: EventCtx) {
          c.run.healPlayer(9);
          const [card] = await c.run.pickDeckCards('upgrade', 1, (x: any) => isUpgradable(x));
          if (card) c.run.restUpgrade(card.uid);
          c.finish('EAT');
        },
      },
    ];
    if (ctx.run.player.deck.some((card: any) => canEnchant(card, 'sown'))) {
      opts.push({
        key: 'PLANT',
        async run(c: EventCtx) {
          const [card] = await c.run.pickDeckCards('enchant', 1, (x: any) => canEnchant(x, 'sown'));
          if (card) card.enchant = 'sown';
          c.finish('PLANT');
        },
      });
    }
    return opts;
  },
});

// ---------------------------------------------------------------------------
// SUNKEN_STATUE — grab the Sword of Stone, or take gold and lose 7 HP
// ---------------------------------------------------------------------------

registerEvent({
  id: 'SUNKEN_STATUE',
  pools: ['overgrowth'],
  calculateVars(ctx) {
    const gold = 111 + ctx.rng.nextIntRange(-10, 11);
    ctx.data.gold = gold;
    ctx.vars.Gold = gold;
    ctx.vars.HpLoss = 7;
    ctx.vars.Relic = t('relic.sword_of_stone');
  },
  options() {
    return [
      {
        key: 'GRAB_SWORD',
        async run(c: EventCtx) {
          await c.run.obtainRelic('sword_of_stone');
          c.finish('GRAB_SWORD');
        },
      },
      {
        key: 'DIVE_INTO_WATER',
        run(c: EventCtx) {
          c.run.gainGold(c.data.gold as number);
          c.run.damagePlayer(7);
          if (c.run.isOver()) return;
          c.finish('DIVE_INTO_WATER');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// TABLET_OF_TRUTH — smash it (+20 HP) or decipher it five times (Max HP for upgrades)
// ---------------------------------------------------------------------------

registerEvent({
  id: 'TABLET_OF_TRUTH',
  pools: ['overgrowth'],
  calculateVars(ctx) {
    ctx.data.decipherCount = 0;
    ctx.data.cost = 3;
    ctx.vars.DecipherMaxHpLoss = 3;
    ctx.vars.SmashHPGain = 20;
  },
  options(ctx) {
    const count = ctx.data.decipherCount as number;
    const decipherOption = {
      key: 'DECIPHER',
      textKey: count === 0 ? 'DECIPHER_1' : 'DECIPHER',
      async run(c: EventCtx) {
        const run = c.run;
        const hpLoss = c.data.cost as number;
        const maxHp = run.player.maxHp;
        if (hpLoss >= maxHp) {
          // TabletOfTruth.LoseMaxHpAndUpgradeAsync: drop to 1 Max HP, then to 0 HP (death).
          run.loseMaxHp(maxHp - 1);
          run.damagePlayer(run.player.hp);
          return;
        }
        run.loseMaxHp(hpLoss);
        const upgradable: any[] = run.player.deck.filter((x: any) => isUpgradable(x));
        if (count === 4) {
          for (const card of upgradable) run.restUpgrade(card.uid);
        } else if (upgradable.length > 0) {
          const chosen = c.rng.nextItem(upgradable);
          if (chosen) run.restUpgrade(chosen.uid);
        }
        const next = count + 1;
        c.data.decipherCount = next;
        if (next === 5) {
          c.finish('DECIPHER_5');
          return;
        }
        // GetNextDecipherCost: 1 => 6, 2 => 12, 3 => 24, otherwise MaxHp - 1.
        const nextCost = next === 1 ? 6 : next === 2 ? 12 : next === 3 ? 24 : run.player.maxHp - 1;
        c.data.cost = nextCost;
        c.show(`DECIPHER_${next}`, { DecipherMaxHpLoss: nextCost });
      },
    };
    if (count === 0) {
      return [
        decipherOption,
        {
          key: 'SMASH',
          run(c: EventCtx) {
            c.run.healPlayer(20);
            c.finish('SMASH');
          },
        },
      ];
    }
    return [
      decipherOption,
      {
        key: 'GIVE_UP',
        textPage: 'DECIPHER',
        run(c: EventCtx) {
          c.finish('GIVE_UP');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// UNREST_SITE — heal to full and take Poor Sleep, or lose 8 Max HP for a relic
// ---------------------------------------------------------------------------

registerEvent({
  id: 'UNREST_SITE',
  pools: ['overgrowth'],
  isAllowed(run) {
    return run.player.hp <= run.player.maxHp * 0.7;
  },
  calculateVars(ctx) {
    ctx.vars.MaxHpLoss = 8;
  },
  options() {
    return [
      {
        key: 'REST',
        run(c: EventCtx) {
          c.run.healPlayer(c.run.player.maxHp - c.run.player.hp);
          c.run.addCard('poor_sleep');
          c.finish('REST');
        },
      },
      {
        key: 'KILL',
        async run(c: EventCtx) {
          c.run.loseMaxHp(8);
          const relic = c.run.pullNextRelic(c.rng);
          await c.run.obtainRelic(relic);
          c.finish('KILL');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// WELLSPRING — bottle a random potion, or bathe (remove 1 card, add Guilty)
// ---------------------------------------------------------------------------

registerEvent({
  id: 'WELLSPRING',
  pools: ['overgrowth'],
  calculateVars(ctx) {
    ctx.vars.BatheCurses = 1;
  },
  options() {
    return [
      {
        key: 'BOTTLE',
        run(c: EventCtx) {
          // Wellspring.Bottle: a single draw from PlayerRng.Rewards over the out-of-combat pool.
          const potion = c.run.rollPotionReward();
          if (potion) c.data.rewardPotion = potion;
          c.finish('BOTTLE');
        },
      },
      {
        key: 'BATHE',
        async run(c: EventCtx) {
          const [card] = await c.run.pickDeckCards('remove', 1, (x: any) => c.run.canRemoveCard(x));
          if (card) c.run.removeCardFromDeck(card);
          c.run.addCard('guilty');
          c.finish('BATHE');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// WHISPERING_HOLLOW — pay gold for 2 potions, or lose 9 HP and transform a card
// ---------------------------------------------------------------------------

registerEvent({
  id: 'WHISPERING_HOLLOW',
  pools: ['overgrowth'],
  isAllowed(run) {
    return run.player.gold >= 44;
  },
  calculateVars(ctx) {
    const cost = 35 + ctx.rng.nextIntRange(-9, 10);
    ctx.data.cost = cost;
    ctx.vars.Gold = cost;
    ctx.vars.HpLoss = 9;
  },
  options() {
    return [
      {
        key: 'GOLD',
        run(c: EventCtx) {
          c.run.loseGold(c.data.cost as number);
          // Two PotionRewards: the first is offered in the reward room, the second is pocketed.
          const first = c.run.rollPotionReward();
          const second = c.run.rollPotionReward();
          if (first) c.data.rewardPotion = first;
          if (second) c.run.addPotion(second);
          c.finish('GOLD');
        },
      },
      {
        key: 'HUG',
        async run(c: EventCtx) {
          const [card] = await c.run.pickDeckCards('transform', 1, (x: any) => isTransformable(c.run, x));
          if (card) c.run.transformCardInDeck(card, c.rng);
          c.run.damagePlayer(9);
          if (c.run.isOver()) return;
          c.finish('HUG');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// WOOD_CARVINGS — transform a Basic starter card into Peck or Toric Toughness, or
// enchant a card with Slither
// ---------------------------------------------------------------------------

registerEvent({
  id: 'WOOD_CARVINGS',
  pools: ['overgrowth'],
  isAllowed(run) {
    return run.player.deck.some(
      (c: any) => getCardDef(c.defId).rarity === 'Basic' && isTransformable(run, c),
    );
  },
  calculateVars(ctx) {
    ctx.vars.CarvingCount = 3;
    ctx.vars.BirdCard = t('card.peck');
    ctx.vars.ToricCard = t('card.toric_toughness');
    ctx.vars.SnakeEnchantment = t('enchant.slither');
  },
  options(ctx) {
    const pickBasic = (c: EventCtx, newId: string, page: string) => async () => {
      const [card] = await c.run.pickDeckCards(
        'transform',
        1,
        (x: any) => getCardDef(x.defId).rarity === 'Basic' && isTransformable(c.run, x),
      );
      if (card) c.run.replaceCardInDeck(card, newId);
      c.finish(page);
    };
    const opts: any[] = [
      {
        key: 'BIRD',
        run(c: EventCtx) {
          return pickBasic(c, 'peck', 'BIRD')();
        },
      },
    ];
    if (ctx.run.player.deck.some((card: any) => canEnchant(card, 'slither'))) {
      opts.push({
        key: 'SNAKE',
        async run(c: EventCtx) {
          const [card] = await c.run.pickDeckCards('enchant', 1, (x: any) => canEnchant(x, 'slither'));
          if (card) card.enchant = 'slither';
          c.finish('SNAKE');
        },
      });
    } else {
      opts.push({ key: 'SNAKE_LOCKED', locked: true });
    }
    opts.push({
      key: 'TORUS',
      run(c: EventCtx) {
        return pickBasic(c, 'toric_toughness', 'TORUS')();
      },
    });
    return opts;
  },
});

export type { Rng };
