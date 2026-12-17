/**
 * Act 2 (Underdocks) map-point events, ported from sts2-sim Models/Events/*.cs.
 *
 * Entry ids and page/option keys match the official localization tables (src/i18n/describe.ts).
 * SUNKEN_STATUE is the Underdocks copy of the statue event (same class in both pools).
 */

import { registerEvent, type EventCtx } from '../events';
import { getCardDef, allCards } from '../registry';
import { canEnchantCard } from '../enchant';
import { t } from '../../i18n';

const isUpgradable = (card: any): boolean => !!getCardDef(card.defId).upgrade;
const isTransformable = (run: any, card: any): boolean =>
  run.canTransformCard(card) && getCardDef(card.defId).type !== 'Quest';

// ---------------------------------------------------------------------------
// ABYSSAL_BATHS — immerse for Max HP at rising HP cost, linger up to 9 times
// ---------------------------------------------------------------------------

registerEvent({
  id: 'ABYSSAL_BATHS',
  pools: ['underdocks'],
  calculateVars(ctx) {
    ctx.data.damage = 3;
    ctx.data.lingerCount = 0;
    ctx.vars.MaxHp = 2;
    ctx.vars.Damage = 3;
    ctx.vars.Heal = 10;
  },
  options(ctx) {
    const page = ctx.scene.page;
    if (page === 'INITIAL') {
      return [
        {
          key: 'IMMERSE',
          async run(c: EventCtx) {
            await c.run.gainMaxHp(2);
            c.run.damagePlayer(c.data.damage as number);
            if (c.run.isOver()) return;
            c.data.damage = (c.data.damage as number) + 1;
            c.scene.vars.Damage = c.data.damage;
            c.show('IMMERSE');
          },
        },
        {
          key: 'ABSTAIN',
          run(c: EventCtx) {
            c.run.healPlayer(10);
            c.finish('ABSTAIN');
          },
        },
      ];
    }
    // IMMERSE / LINGERn pages: options live on the ALL page.
    return [
      {
        key: 'LINGER',
        textPage: 'ALL',
        async run(c: EventCtx) {
          c.data.lingerCount = Math.min((c.data.lingerCount as number) + 1, 9);
          await c.run.gainMaxHp(2);
          c.run.damagePlayer(c.data.damage as number);
          if (c.run.isOver()) return;
          c.data.damage = (c.data.damage as number) + 1;
          c.scene.vars.Damage = c.data.damage;
          const n = c.data.lingerCount as number;
          c.show(`LINGER${n}`);
        },
      },
      {
        key: 'EXIT_BATHS',
        textPage: 'ALL',
        run(c: EventCtx) {
          c.finish('EXIT_BATHS');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// DROWNING_BEACON — bottle Glowwater Potion, or lose 13 Max HP for Fresnel Lens
// ---------------------------------------------------------------------------

registerEvent({
  id: 'DROWNING_BEACON',
  pools: ['underdocks'],
  calculateVars(ctx) {
    ctx.vars.Potion = t('potion.glowwater_potion');
    ctx.vars.Relic = t('relic.fresnel_lens');
    ctx.vars.HpLoss = 13;
  },
  options() {
    return [
      {
        key: 'BOTTLE',
        run(c: EventCtx) {
          c.data.rewardPotion = 'glowwater_potion';
          c.finish('BOTTLE');
        },
      },
      {
        key: 'CLIMB',
        async run(c: EventCtx) {
          c.run.loseMaxHp(13);
          if (c.run.isOver()) return;
          await c.run.obtainRelic('fresnel_lens');
          c.finish('CLIMB');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// ENDLESS_CONVEYOR — pay 40 gold per dish off the conveyor belt; every 5th is Seapunk Salad
// ---------------------------------------------------------------------------

const DISH_COST = 40;
const GOLDEN_FYSH_GOLD = 75;
const CLAM_ROLL_HEAL = 10;
const CAVIAR_MAX_HP = 4;

function rollConveyorDish(run: any, rng: any, d: Record<string, any>): string {
  d.numOfGrabs = ((d.numOfGrabs as number) ?? 0) + 1;
  if ((d.numOfGrabs as number) % 5 === 0) {
    d.lastDishId = 'SEAPUNK_SALAD';
    d.currentDishId = 'SEAPUNK_SALAD';
    return 'SEAPUNK_SALAD';
  }
  const dishes: { id: string; weight: number }[] = [
    { id: 'CAVIAR', weight: 6 },
    { id: 'SPICY_SNAPPY', weight: 3 },
    { id: 'JELLY_LIVER', weight: 3 },
    { id: 'FRIED_EEL', weight: 3 },
  ];
  const hasFreeSlot = run.player.potions.slice(0, run.player.maxPotionSlots).some((p: any) => !p);
  if (hasFreeSlot) dishes.push({ id: 'SUSPICIOUS_CONDIMENT', weight: 3 });
  if (run.player.hp !== run.player.maxHp) dishes.push({ id: 'CLAM_ROLL', weight: 6 });
  if ((d.numOfGrabs as number) > 1) dishes.push({ id: 'GOLDEN_FYSH', weight: 1 });
  const remaining = dishes.filter((x) => x.id !== d.lastDishId);
  const total = remaining.reduce((a, b) => a + b.weight, 0);
  let roll = rng.nextFloat() * total;
  for (const dish of remaining) {
    roll -= dish.weight;
    if (roll < 0) {
      d.lastDishId = dish.id;
      d.currentDishId = dish.id;
      return dish.id;
    }
  }
  const last = remaining[remaining.length - 1]!.id;
  d.lastDishId = last;
  d.currentDishId = last;
  return last;
}

registerEvent({
  id: 'ENDLESS_CONVEYOR',
  pools: ['underdocks'],
  isAllowed(run) {
    return run.player.gold >= 120;
  },
  calculateVars(ctx) {
    ctx.data.visibleLastDishId = '';
    ctx.data.lastDishId = '';
    ctx.data.currentDishId = '';
    ctx.data.numOfGrabs = 0;
    rollConveyorDish(ctx.run, ctx.rng, ctx.data);
    ctx.vars.Gold = DISH_COST;
    ctx.vars.CaviarMaxHp = CAVIAR_MAX_HP;
    ctx.vars.ClamRollHeal = CLAM_ROLL_HEAL;
    ctx.vars.GoldenFyshGold = GOLDEN_FYSH_GOLD;
  },
  options(ctx) {
    const d = ctx.data;
    const grabOption = (extra: Record<string, any> = {}): any =>
      ctx.run.player.gold >= DISH_COST
        ? { key: d.currentDishId as string, textPage: 'ALL', run: grab, ...extra }
        : { key: 'LOCKED', textPage: 'ALL', locked: true };
    const grab = async (c: EventCtx) => {
      const displayed = c.data.currentDishId as string;
      if (displayed !== 'GOLDEN_FYSH') c.run.loseGold(DISH_COST);
      await resolveDish(c, displayed);
      rollConveyorDish(c.run, c.rng, c.data);
      c.data.visibleLastDishId = displayed;
      c.show('GRAB_SOMETHING_OFF_THE_BELT', {
        LastDishTitle: t(`eventDish.${displayed.toLowerCase()}`),
      });
    };
    if (ctx.scene.page === 'INITIAL') {
      return [
        grabOption(),
        {
          key: 'OBSERVE_CHEF',
          run(c: EventCtx) {
            const upgradable = c.run.player.deck.filter((x: any) => isUpgradable(x) && !x.upgraded);
            if (upgradable.length > 0) {
              const chosen: any = c.rng.nextItem(upgradable);
              if (chosen) c.run.restUpgrade(chosen.uid);
            }
            c.finish('OBSERVE_CHEF');
          },
        },
      ];
    }
    // GRAB_SOMETHING_OFF_THE_BELT page
    return [
      grabOption(),
      {
        key: 'LEAVE',
        run(c: EventCtx) {
          c.finish('LEAVE');
        },
      },
    ];
  },
});

async function resolveDish(c: EventCtx, dish: string): Promise<void> {
  const run = c.run;
  switch (dish) {
    case 'CAVIAR':
      run.gainMaxHp(CAVIAR_MAX_HP);
      break;
    case 'SPICY_SNAPPY': {
      const upgradable = run.player.deck.filter((x: any) => isUpgradable(x) && !x.upgraded);
      const chosen: any = c.rng.nextItem(upgradable);
      if (chosen) run.restUpgrade(chosen.uid);
      break;
    }
    case 'JELLY_LIVER': {
      const [card] = await run.pickDeckCards('transform', 1, (x: any) => isTransformable(run, x));
      if (card) run.transformCardInDeck(card, c.rng);
      break;
    }
    case 'FRIED_EEL': {
      // Colorless card pool not ported: approximate with the character pool (Common/Uncommon/Rare).
      const pool = allRewardCards();
      const id = c.rng.nextItem(pool);
      if (id) run.addCard(id);
      break;
    }
    case 'SEAPUNK_SALAD':
      run.addCard('feeding_frenzy');
      break;
    case 'SUSPICIOUS_CONDIMENT': {
      const potion = run.rollPotionReward();
      if (potion) c.data.rewardPotion = potion;
      break;
    }
    case 'CLAM_ROLL':
      run.healPlayer(CLAM_ROLL_HEAL);
      break;
    case 'GOLDEN_FYSH':
      run.gainGold(GOLDEN_FYSH_GOLD);
      break;
    default:
      break;
  }
}

function allRewardCards(): any[] {
  return allCards()
    .filter((d: any) => (d.rarity === 'Common' || d.rarity === 'Uncommon' || d.rarity === 'Rare') && !d.multiplayerOnly)
    .map((d: any) => d.id);
}

// ---------------------------------------------------------------------------
// PUNCH_OFF — nab an Injury + relic, or fight two weakened Punch Constructs for greater rewards
// ---------------------------------------------------------------------------

registerEvent({
  id: 'PUNCH_OFF',
  pools: ['underdocks'],
  isAllowed(run) {
    return run.floor >= 6;
  },
  calculateVars(ctx) {
    ctx.vars.GreatRewards = true;
  },
  options(ctx) {
    if (ctx.scene.page === 'I_CAN_TAKE_THEM') {
      return [
        {
          key: 'FIGHT',
          run(c: EventCtx) {
            c.run.startEventCombat(
              () => [
                { id: 'punch_construct', props: { startsWithFastPunch: true, startingHpReduction: c.rng.nextIntRange(2, 10) } },
                { id: 'punch_construct', props: { startingHpReduction: c.rng.nextIntRange(2, 10) } },
              ],
              { generateRewards: true, relicIds: [c.run.pullNextRelic(c.rng)].filter(Boolean) as string[], potionIds: [c.run.rollPotionReward()].filter(Boolean) as string[] },
            );
          },
        },
      ];
    }
    return [
      {
        key: 'NAB',
        async run(c: EventCtx) {
          c.run.addCard('injury');
          const relic = c.run.pullNextRelic(c.rng);
          if (relic) await c.run.obtainRelic(relic);
          c.finish('NAB');
        },
      },
      {
        key: 'I_CAN_TAKE_THEM',
        run(c: EventCtx) {
          c.show('I_CAN_TAKE_THEM');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// SPIRALING_WHIRLPOOL — heal 33% Max HP, or enchant a Basic Strike/Defend with Spiral
// ---------------------------------------------------------------------------

registerEvent({
  id: 'SPIRALING_WHIRLPOOL',
  pools: ['underdocks'],
  isAllowed(run) {
    return run.player.deck.some((c: any) => canEnchantCard(c, 'spiral'));
  },
  calculateVars(ctx) {
    const heal = ctx.run.player.maxHp * 0.33;
    ctx.data.heal = heal;
    ctx.vars.Heal = Math.trunc(heal);
  },
  options() {
    return [
      {
        key: 'OBSERVE',
        async run(c: EventCtx) {
          const [card] = await c.run.pickDeckCards('enchant', 1, (x: any) => canEnchantCard(x, 'spiral'));
          if (card) c.run.enchantDeckCard(card, 'spiral', 1);
          c.finish('OBSERVE');
        },
      },
      {
        key: 'DRINK',
        run(c: EventCtx) {
          c.run.healPlayer(c.data.heal as number);
          c.finish('DRINK');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// SUNKEN_TREASURY — small chest (60±8) or large chest (333±30) + Greed
// ---------------------------------------------------------------------------

registerEvent({
  id: 'SUNKEN_TREASURY',
  pools: ['underdocks'],
  calculateVars(ctx) {
    const small = 60 + ctx.rng.nextIntRange(0, 16) - 8;
    const large = 333 + ctx.rng.nextIntRange(0, 61) - 30;
    ctx.data.small = small;
    ctx.data.large = large;
    ctx.vars.SmallChestGold = small;
    ctx.vars.LargeChestGold = large;
    ctx.vars.Monologue = t('event.monologue.sunkenTreasury');
  },
  options() {
    return [
      {
        key: 'FIRST_CHEST',
        run(c: EventCtx) {
          c.run.gainGold(c.data.small as number);
          c.finish('FIRST_CHEST');
        },
      },
      {
        key: 'SECOND_CHEST',
        run(c: EventCtx) {
          c.run.gainGold(c.data.large as number);
          c.run.addCard('greed');
          c.finish('SECOND_CHEST');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// DOORS_OF_LIGHT_AND_DARK — free upgrade or free removal
// ---------------------------------------------------------------------------

registerEvent({
  id: 'DOORS_OF_LIGHT_AND_DARK',
  pools: ['underdocks'],
  calculateVars(ctx) {
    ctx.vars.Cards = 1;
  },
  options() {
    return [
      {
        key: 'LIGHT',
        async run(c: EventCtx) {
          const [card] = await c.run.pickDeckCards('upgrade', 1, (x: any) => isUpgradable(x) && !x.upgraded);
          if (card) c.run.restUpgrade(card.uid);
          c.finish('LIGHT');
        },
      },
      {
        key: 'DARK',
        async run(c: EventCtx) {
          const [card] = await c.run.pickDeckCards('remove', 1, (x: any) => c.run.canRemoveCard(x));
          if (card) c.run.removeCardFromDeck(card);
          c.finish('DARK');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// TRASH_HEAP — dive in (lose 8 HP, random forgotten relic) or grab junk (100 gold + useless card)
// ---------------------------------------------------------------------------

const TRASH_HEAP_RELICS = ['darkstone_periapt', 'dream_catcher', 'hand_drill', 'maw_bank', 'the_boot'];
const TRASH_HEAP_CARDS = ['caltrops', 'clash', 'distraction', 'dual_wield', 'entrench', 'hello_world', 'outmaneuver', 'rebound', 'rip_and_tear', 'stack'];

registerEvent({
  id: 'TRASH_HEAP',
  pools: ['underdocks'],
  isAllowed(run) {
    return run.player.hp > 5;
  },
  calculateVars(ctx) {
    ctx.vars.HpLoss = 8;
    ctx.vars.Gold = 100;
  },
  options() {
    return [
      {
        key: 'DIVE_IN',
        async run(c: EventCtx) {
          c.run.damagePlayer(8);
          if (c.run.isOver()) return;
          const relic = c.rng.nextItem(TRASH_HEAP_RELICS);
          if (relic) await c.run.obtainRelic(relic);
          c.finish('DIVE_IN');
        },
      },
      {
        key: 'GRAB',
        run(c: EventCtx) {
          c.run.gainGold(100);
          const card = c.rng.nextItem(TRASH_HEAP_CARDS);
          if (card) c.run.addCard(card);
          c.finish('GRAB');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// WATERLOGGED_SCRIPTORIUM — Max HP, pay 55 for Steady x1 or 120 for Steady x2
// ---------------------------------------------------------------------------

registerEvent({
  id: 'WATERLOGGED_SCRIPTORIUM',
  pools: ['underdocks'],
  isAllowed(run) {
    return run.player.gold >= 55;
  },
  calculateVars(ctx) {
    ctx.vars.Gold = 55;
    ctx.vars.PricklySpongeGold = 120;
    ctx.vars.Cards = 2;
    ctx.vars.Enchantment = t('enchant.steady');
  },
  options(ctx) {
    const gold = ctx.run.player.gold as number;
    const opts: any[] = [
      {
        key: 'BLOODY_INK',
        run(c: EventCtx) {
          c.run.gainMaxHp(6);
          c.finish('BLOODY_INK');
        },
      },
    ];
    const enchantSteady = (count: number, price: number, page: string) => async (c: EventCtx) => {
      c.run.loseGold(price);
      const picked = await c.run.pickDeckCards('enchant', count, (x: any) => canEnchantCard(x, 'steady'));
      for (const card of picked) c.run.enchantDeckCard(card, 'steady', 1);
      c.finish(page);
    };
    if (gold >= 55) opts.push({ key: 'TENTACLE_QUILL', run: enchantSteady(1, 55, 'TENTACLE_QUILL') });
    else opts.push({ key: 'TENTACLE_QUILL_LOCKED', locked: true });
    if (gold >= 120) opts.push({ key: 'PRICKLY_SPONGE', run: enchantSteady(2, 120, 'PRICKLY_SPONGE') });
    else opts.push({ key: 'PRICKLY_SPONGE_LOCKED', locked: true });
    return opts;
  },
});

// ---------------------------------------------------------------------------
// SUNKEN_STATUE — Underdocks copy (same behaviour as the Overgrowth statue)
// ---------------------------------------------------------------------------

registerEvent({
  id: 'SUNKEN_STATUE',
  pools: ['underdocks'],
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
