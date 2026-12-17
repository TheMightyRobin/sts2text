/**
 * Act 4 (Glory) map-point events, ported from sts2-sim Models/Events/*.cs.
 *
 * Approximations:
 *  - Shrine of the Warlord: Mighty Wings' attack-damage threshold is checked on DamageResult.totalDamage.
 *  - Thermae Nonupeipe: the drink relic is drawn from the Nonupeipe Ancient options minus Looming Fruit.
 *  - Wuppy in Trouble: no pet system — Wuppy only records its Max HP.
 */

import { registerEvent, type EventCtx } from '../events';
import { getCardDef } from '../registry';
import { canEnchantCard } from '../enchant';
import { t } from '../../i18n';
import { Rng } from '../../core/rng';
import { allocUid } from '../combat';

const isUpgradable = (card: any): boolean => !!getCardDef(card.defId).upgrade;

// Nonupeipe.AllPossibleOptions minus LoomingFruit (content/relics_ancient.ts list order).
const THERMAE_DRINK_RELICS = [
  'blessed_antler', 'brilliant_scarf', 'delicate_frond', 'diamond_diadem', 'fur_coat',
  'glitter', 'jewelry_box', 'signet_ring', 'beautiful_bracelet',
];

// ---------------------------------------------------------------------------
// BATTLEWORN_DUMMY — fight a 75/150/300 HP dummy within 3 turns for potion / 2 upgrades / relic
// ---------------------------------------------------------------------------

registerEvent({
  id: 'BATTLEWORN_DUMMY',
  pools: ['glory'],
  calculateVars(ctx) {
    ctx.vars.TurnLimit = 3;
    ctx.vars.Setting1Hp = 75;
    ctx.vars.Setting2Hp = 150;
    ctx.vars.Setting3Hp = 300;
  },
  options(ctx) {
    const fight = (tier: 'Potion' | 'Upgrades' | 'Relic', monsterId: string) => (c: EventCtx) => {
      c.data.tier = tier;
      c.run.startEventCombat(() => [{ id: monsterId, props: { fixedHp: monsterId === 'battle_friend_v1' ? 75 : monsterId === 'battle_friend_v2' ? 150 : 300 } }], {
        generateRewards: false,
        onFinish: (outcome: { victory: boolean; timedOut: boolean }) => {
          if (!outcome.victory || outcome.timedOut) return;
          const run = c.run;
          if (tier === 'Potion') {
            const potion = run.rollPotionReward();
            if (potion) c.data.rewardPotion = potion;
          } else if (tier === 'Upgrades') {
            const cards = run.player.deck.filter((x: any) => !x.upgraded && isUpgradable(x));
            const shuffled = stableShuffle(cards, (x: any) => x.defId, c.rng);
            for (const card of shuffled.slice(0, 2)) run.upgradeDeckCard(card);
          } else if (tier === 'Relic') {
            const relic = run.pullNextRelic(c.rng);
            if (relic) c.data.pendingRelic = relic;
          }
        },
      });
    };
    return [
      { key: 'SETTING_1', run: fight('Potion', 'battle_friend_v1') },
      { key: 'SETTING_2', run: fight('Upgrades', 'battle_friend_v2') },
      { key: 'SETTING_3', run: fight('Relic', 'battle_friend_v3') },
    ];
  },
});

function stableShuffle<T>(list: T[], key: (t: T) => string, rng: Rng): T[] {
  list.sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });
  // Fisher-Yates with the child rng (UnstableShuffle: NextUnsignedLong then child rng).
  const child = new Rng(rng.nextUnsignedLong());
  for (let i = list.length - 1; i > 0; i--) {
    const j = child.nextIntRange(0, i + 1);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

// ---------------------------------------------------------------------------
// GRAVE_OF_THE_FORGOTTEN — accept the relic, or confront: Decay + Souls' Power on an Exhaust card
// ---------------------------------------------------------------------------

registerEvent({
  id: 'GRAVE_OF_THE_FORGOTTEN',
  pools: ['glory'],
  isAllowed(run) {
    return run.player.deck.some((c: any) => canEnchantCard(c, 'souls_power'));
  },
  calculateVars(ctx) {
    ctx.vars.Relic = t('relic.forgotten_soul');
    ctx.vars.Curse = t('card.decay');
    ctx.vars.Enchantment = t('enchant.souls_power');
  },
  options(ctx) {
    const canConfront = ctx.run.player.deck.some((c: any) => canEnchantCard(c, 'souls_power'));
    return [
      canConfront
        ? {
            key: 'CONFRONT',
            run: async (c: EventCtx) => {
              c.run.addCard('decay');
              const [card] = await c.run.pickDeckCards('enchant', 1, (x: any) => canEnchantCard(x, 'souls_power'));
              if (card) c.run.enchantDeckCard(card, 'souls_power', 1);
              c.finish('CONFRONT');
            },
          }
        : { key: 'CONFRONT_LOCKED', locked: true },
      {
        key: 'ACCEPT',
        run: async (c: EventCtx) => {
          await c.run.obtainRelic('forgotten_soul');
          c.finish('ACCEPT');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// HUNGRY_FOR_MUSHROOMS — Big Mushroom (+20 Max HP, -2 first hand) or Fragrant Mushroom (lose 15 HP, upgrade 2)
// ---------------------------------------------------------------------------

registerEvent({
  id: 'HUNGRY_FOR_MUSHROOMS',
  pools: ['glory'],
  options() {
    return [
      {
        key: 'BIG_MUSHROOM',
        async run(c: EventCtx) {
          await c.run.obtainRelic('big_mushroom');
          c.finish('BIG_MUSHROOM');
        },
      },
      {
        key: 'FRAGRANT_MUSHROOM',
        async run(c: EventCtx) {
          await c.run.obtainRelic('fragrant_mushroom');
          c.finish('FRAGRANT_MUSHROOM');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// REFLECTIONS — touch a mirror (downgrade 2, upgrade 4) or shatter (duplicate deck + Bad Luck)
// ---------------------------------------------------------------------------

registerEvent({
  id: 'REFLECTIONS',
  pools: ['glory'],
  calculateVars(ctx) {
    ctx.vars.pronounObject = 'it';
    ctx.vars.pronounSubject = 'it';
  },
  options() {
    return [
      {
        key: 'TOUCH_A_MIRROR',
        run(c: EventCtx) {
          const upgraded = c.run.player.deck.filter((x: any) => x.upgraded);
          for (let i = 0; i < 2 && upgraded.length > 0; i++) {
            const card: any = c.rng.nextItem(upgraded);
            upgraded.splice(upgraded.indexOf(card), 1);
            c.run.downgradeDeckCard(card);
          }
          const upgradable = c.run.player.deck.filter((x: any) => !x.upgraded && isUpgradable(x));
          for (let i = 0; i < 4 && upgradable.length > 0; i++) {
            const card: any = c.rng.nextItem(upgradable);
            upgradable.splice(upgradable.indexOf(card), 1);
            c.run.restUpgrade(card.uid);
          }
          c.finish('TOUCH_A_MIRROR');
        },
      },
      {
        key: 'SHATTER',
        run(c: EventCtx) {
          const originals = [...c.run.player.deck];
          for (const original of originals) {
            const copy = cloneDeckCard(original);
            const idx = c.run.player.deck.indexOf(original);
            c.run.player.deck.splice(idx + 1, 0, copy);
          }
          c.run.addCard('bad_luck');
          c.finish('SHATTER');
        },
      },
    ];
  },
});

function cloneDeckCard(src: any): any {
  return {
    ...src,
    uid: allocUid(),
    runtime: src.runtime ? { ...src.runtime } : src.runtime,
    vals: { ...src.vals },
  };
}

// ---------------------------------------------------------------------------
// ROUND_TEA_PARTY — enjoy tea (Royal Poison + full heal) or pick a fight (lose 11 HP + relic)
// ---------------------------------------------------------------------------

registerEvent({
  id: 'ROUND_TEA_PARTY',
  pools: ['glory'],
  isAllowed(run) {
    return run.player.hp >= 12;
  },
  calculateVars(ctx) {
    ctx.vars.Relic = t('relic.royal_poison');
    ctx.vars.Damage = 11;
  },
  options(ctx) {
    if (ctx.scene.page === 'PICK_FIGHT') {
      return [
        {
          key: 'CONTINUE_FIGHT',
          run: async (c: EventCtx) => {
            c.run.damagePlayer(11);
            if (c.run.isOver()) return;
            const relic = c.run.pullNextRelic(c.rng);
            if (relic) await c.run.obtainRelic(relic);
            c.finish('CONTINUE_FIGHT');
          },
        },
      ];
    }
    return [
      {
        key: 'ENJOY_TEA',
        run: async (c: EventCtx) => {
          await c.run.obtainRelic('royal_poison');
          c.run.healPlayer(c.run.player.maxHp - c.run.player.hp);
          c.finish('ENJOY_TEA');
        },
      },
      {
        key: 'PICK_FIGHT',
        run(c: EventCtx) {
          c.show('PICK_FIGHT');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// SHRINE_OF_THE_WARLORD — Mighty Weapon, Mighty Shield, or Mighty Wings + Clumsy
// (no official texts in v0.111.1: local fallback)
// ---------------------------------------------------------------------------

registerEvent({
  id: 'SHRINE_OF_THE_WARLORD',
  pools: ['glory'],
  isAllowed(run) {
    return run.currentAncient !== 'tanx';
  },
  options() {
    return [
      {
        key: 'TAKE_WEAPON',
        run(c: EventCtx) {
          c.run.addCard('mighty_weapon');
          c.finish('TAKE_WEAPON');
        },
      },
      {
        key: 'TAKE_SHIELD',
        run(c: EventCtx) {
          c.run.addCard('mighty_shield');
          c.finish('TAKE_SHIELD');
        },
      },
      {
        key: 'TAKE_WINGS',
        run: async (c: EventCtx) => {
          c.run.addCard('clumsy');
          await c.run.obtainRelic('mighty_wings');
          c.finish('TAKE_WINGS');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// THERMAE_NONUPEIPE — Thermal Baths (88 gold, Bath Towel), Private Oasis (all gold, Bath Robes),
// or Drink the Waters (lose 31 HP, 3x Guilty, random Nonupeipe relic)
// ---------------------------------------------------------------------------

const THERMAL_BATHS_COST = 88;
const DRINK_HP_LOSS = 31;
const DRINK_GUILTY_COUNT = 3;

registerEvent({
  id: 'THERMAE_NONUPEIPE',
  pools: ['glory'],
  isAllowed(run) {
    return run.player.gold > 175 && run.player.hp <= run.player.maxHp * 0.75 && run.currentAncient !== 'nonupeipe';
  },
  calculateVars(ctx) {
    const drink = ctx.rng.nextItem(THERMAE_DRINK_RELICS) ?? 'blessed_antler';
    ctx.data.drinkRelic = drink;
    ctx.vars.Gold = THERMAL_BATHS_COST;
    ctx.vars.Owner = { Gold: ctx.run.player.gold };
    ctx.vars.HpLoss = DRINK_HP_LOSS;
    ctx.vars.CurseCount = DRINK_GUILTY_COUNT;
    ctx.vars.Relic = t(`relic.${drink}`);
  },
  options(ctx) {
    // Private Oasis costs all gold: refresh the displayed amount when options recompute.
    (ctx.vars.Owner as any).Gold = ctx.run.player.gold;
    return [
      {
        key: 'THERMAL_BATHS',
        run: async (c: EventCtx) => {
          c.run.loseGold(THERMAL_BATHS_COST);
          await c.run.obtainRelic('bath_towel');
          c.finish('THERMAL_BATHS');
        },
      },
      {
        key: 'PRIVATE_OASIS',
        run: async (c: EventCtx) => {
          c.run.loseGold(c.run.player.gold);
          await c.run.obtainRelic('bath_robes');
          c.finish('PRIVATE_OASIS');
        },
      },
      {
        key: 'DRINK_WATERS',
        run: async (c: EventCtx) => {
          c.run.damagePlayer(DRINK_HP_LOSS);
          if (c.run.isOver()) return;
          for (let i = 0; i < DRINK_GUILTY_COUNT; i++) c.run.addCard('guilty');
          await c.run.obtainRelic(c.data.drinkRelic as string);
          c.finish('DRINK_WATERS');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// WUPPY_IN_TROUBLE — help immediately (Injury + Wuppy 60 HP), be cautious (lose 5% HP + Wuppy 30 HP),
// or ignore (random potion reward). No official texts in v0.111.1: local fallback.
// ---------------------------------------------------------------------------

function hasEventPet(run: any): boolean {
  return run.player.relics.some((r: any) => r.defId === 'byrdpip' || r.defId === 'wuppy');
}

registerEvent({
  id: 'WUPPY_IN_TROUBLE',
  pools: ['glory'],
  isAllowed(run) {
    const hpLoss = run.player.hp * 0.05;
    return run.player.hp > hpLoss && !hasEventPet(run);
  },
  calculateVars(ctx) {
    const hpLoss = ctx.run.player.hp * 0.05;
    ctx.data.hpLoss = hpLoss;
    ctx.vars.HpLoss = Math.trunc(hpLoss);
    ctx.vars.WuppyMaxHp = 60;
    ctx.vars.CurseCount = 1;
    ctx.vars.Relic = t('relic.wuppy');
  },
  options() {
    return [
      {
        key: 'HELP_IMMEDIATELY',
        run: async (c: EventCtx) => {
          c.run.addCard('injury');
          await c.run.obtainRelic('wuppy', { maxHp: 60 });
          c.finish('HELP_IMMEDIATELY');
        },
      },
      {
        key: 'BE_CAUTIOUS',
        run: async (c: EventCtx) => {
          c.run.damagePlayer(Math.trunc(c.data.hpLoss as number));
          if (c.run.isOver()) return;
          await c.run.obtainRelic('wuppy', { maxHp: 30 });
          c.finish('BE_CAUTIOUS');
        },
      },
      {
        key: 'IGNORE',
        run(c: EventCtx) {
          const potion = c.run.rollPotionReward();
          if (potion) c.data.rewardPotion = potion;
          c.finish('IGNORE');
        },
      },
    ];
  },
});
