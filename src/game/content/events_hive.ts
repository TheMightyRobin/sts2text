/**
 * Act 3 (Hive) map-point events, ported from sts2-sim Models/Events/*.cs.
 *
 * Approximations:
 *  - Infested Automaton STUDY ("Obtain a random Power"): the reference creates a card with
 *    RegularEncounter oddity odds filtered to Powers; here a uniform draw over the character
 *    pool's Powers (no other characters' pools yet).
 *  - Lost Wisp CLAIM_LOCKED only appears when Max HP is too low (never in a normal run).
 */

import { registerEvent, type EventCtx } from '../events';
import { getCardDef, allCards } from '../registry';
import { canEnchantCard } from '../enchant';
import { t } from '../../i18n';

const isUpgradable = (card: any): boolean => !!getCardDef(card.defId).upgrade;
const isTransformable = (run: any, card: any): boolean =>
  run.canTransformCard(card) && getCardDef(card.defId).type !== 'Quest';

// ---------------------------------------------------------------------------
// AMALGAMATOR — combine 2 Basic Strikes into Ultimate Strike / 2 Basic Defends into Ultimate Defend
// ---------------------------------------------------------------------------

const isValidCombine = (run: any, card: any, tag: 'Strike' | 'Defend'): boolean => {
  const def = getCardDef(card.defId);
  return (def.tags ?? []).includes(tag) && def.rarity === 'Basic' && run.canRemoveCard(card);
};

registerEvent({
  id: 'AMALGAMATOR',
  pools: ['hive'],
  isAllowed(run) {
    return (
      run.player.deck.filter((c: any) => isValidCombine(run, c, 'Strike')).length >= 2 &&
      run.player.deck.filter((c: any) => isValidCombine(run, c, 'Defend')).length >= 2
    );
  },
  calculateVars(ctx) {
    ctx.vars.Card1 = t('card.ultimate_strike');
    ctx.vars.Card2 = t('card.ultimate_defend');
  },
  options() {
    const combine = (tag: 'Strike' | 'Defend', result: string, page: string) => async (c: EventCtx) => {
      const picked = await c.run.pickDeckCards('remove', 2, (x: any) => isValidCombine(c.run, x, tag));
      for (const card of picked) c.run.removeCardFromDeck(card);
      c.run.addCard(result);
      c.finish(page);
    };
    return [
      { key: 'COMBINE_STRIKES', run: combine('Strike', 'ultimate_strike', 'COMBINE_STRIKES') },
      { key: 'COMBINE_DEFENDS', run: combine('Defend', 'ultimate_defend', 'COMBINE_DEFENDS') },
    ];
  },
});

// ---------------------------------------------------------------------------
// BUGSLAYER — learn Exterminate or Squash
// ---------------------------------------------------------------------------

registerEvent({
  id: 'BUGSLAYER',
  pools: ['hive'],
  calculateVars(ctx) {
    ctx.vars.Card1 = t('card.exterminate');
    ctx.vars.Card2 = t('card.squash');
  },
  options() {
    return [
      {
        key: 'EXTERMINATION',
        run(c: EventCtx) {
          c.run.addCard('exterminate');
          c.finish('EXTERMINATION');
        },
      },
      {
        key: 'SQUASH',
        run(c: EventCtx) {
          c.run.addCard('squash');
          c.finish('SQUASH');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// COLORFUL_PHILOSOPHERS — pick a 3-card reward of another character's colour
// ---------------------------------------------------------------------------

// ColorOrder: NECROBINDER 0, IRONCLAD 1, REGENT 2, FOOL 3, SILENT 4, DEFECT 5.
const PHILOSOPHER_CHARACTERS: { key: string; colorOrder: number }[] = [
  { key: 'NECROBINDER', colorOrder: 0 },
  { key: 'IRONCLAD', colorOrder: 1 },
  { key: 'REGENT', colorOrder: 2 },
  { key: 'FOOL', colorOrder: 3 },
  { key: 'SILENT', colorOrder: 4 },
  { key: 'DEFECT', colorOrder: 5 },
];

function philosopherCandidates(run: any, rng: any): string[] {
  const own = run.player.characterId.toUpperCase();
  let candidates = PHILOSOPHER_CHARACTERS.filter((c) => c.key !== own).sort((a, b) => a.colorOrder - b.colorOrder).map((c) => c.key);
  while (candidates.length > 3) {
    const idx = rng.nextIntRange(0, candidates.length);
    candidates.splice(idx, 1);
  }
  return candidates;
}

registerEvent({
  id: 'COLORFUL_PHILOSOPHERS',
  pools: ['hive'],
  calculateVars(ctx) {
    ctx.data.candidates = philosopherCandidates(ctx.run, ctx.rng);
    ctx.vars.Cards = 3;
  },
  options(ctx) {
    const candidates = (ctx.data.candidates as string[]) ?? [];
    return candidates.map((key) => ({
      key,
      async run(c: EventCtx) {
        // Offer 3 separate 3-choice card rewards: Common, Uncommon, Rare. Other characters' card
        // pools are not ported yet, so all three use the Ironclad pool (approximation).
        for (const rarity of ['Common', 'Uncommon', 'Rare'] as const) {
          const choices = c.run.rollCardsOfRarity(rarity, 3, c.run.playerRng.rewards);
          const chosen = await c.run.chooseRewardOptionFromList('philosopher', choices);
          if (chosen) c.run.addCard(chosen.defId);
        }
        c.finish('DONE');
      },
    }));
  },
});

// ---------------------------------------------------------------------------
// COLOSSAL_FLOWER — dig deeper for more gold at rising HP cost, or take the Pollinous Core
// ---------------------------------------------------------------------------

const FLOWER_GOLD = [35, 75, 135];
const FLOWER_DAMAGE = [5, 6, 7];

registerEvent({
  id: 'COLOSSAL_FLOWER',
  pools: ['hive'],
  isAllowed(run) {
    return run.player.hp >= 19;
  },
  calculateVars(ctx) {
    ctx.data.dig = 0;
    ctx.vars.Prize1 = FLOWER_GOLD[0];
    ctx.vars.Prize2 = FLOWER_GOLD[1];
    ctx.vars.Prize3 = FLOWER_GOLD[2];
    ctx.vars.Damage = FLOWER_DAMAGE[0];
  },
  options(ctx) {
    const dig = ctx.data.dig as number;
    const page = ctx.scene.page;
    if (page === 'INITIAL') {
      return [
        {
          key: 'EXTRACT_CURRENT_PRIZE',
          textKey: 'EXTRACT_CURRENT_PRIZE_1',
          run(c: EventCtx) {
            c.run.gainGold(FLOWER_GOLD[0]!);
            c.finish('EXTRACT_CURRENT_PRIZE');
          },
        },
        {
          key: 'REACH_DEEPER',
          textKey: 'REACH_DEEPER_1',
          run(c: EventCtx) {
            return reachDeeper(c);
          },
        },
      ];
    }
    if (page === 'REACH_DEEPER_1') {
      return [
        {
          key: 'EXTRACT_CURRENT_PRIZE',
          textKey: 'EXTRACT_CURRENT_PRIZE_2',
          run(c: EventCtx) {
            c.run.gainGold(FLOWER_GOLD[1]!);
            c.finish('EXTRACT_CURRENT_PRIZE');
          },
        },
        {
          key: 'REACH_DEEPER',
          textKey: 'REACH_DEEPER_2',
          run(c: EventCtx) {
            return reachDeeper(c);
          },
        },
      ];
    }
    // REACH_DEEPER_2
    return [
      {
        key: 'EXTRACT_INSTEAD',
        run(c: EventCtx) {
          c.run.gainGold(FLOWER_GOLD[2]!);
          c.finish('EXTRACT_INSTEAD');
        },
      },
      {
        key: 'POLLINOUS_CORE',
        async run(c: EventCtx) {
          c.run.damagePlayer(FLOWER_DAMAGE[2]!);
          if (c.run.isOver()) return;
          await c.run.obtainRelic('pollinous_core');
          c.finish('POLLINOUS_CORE');
        },
      },
    ];
  },
});

function reachDeeper(c: EventCtx): void {
  const dig = c.data.dig as number;
  c.run.damagePlayer(FLOWER_DAMAGE[dig]!);
  if (c.run.isOver()) return;
  c.data.dig = dig + 1;
  c.scene.vars.Damage = FLOWER_DAMAGE[dig + 1];
  c.show(`REACH_DEEPER_${dig + 1}`);
}

// ---------------------------------------------------------------------------
// FIELD_OF_MAN_SIZED_HOLES — enchant a card with Perfect Fit, or remove 2 cards for Normality
// ---------------------------------------------------------------------------

registerEvent({
  id: 'FIELD_OF_MAN_SIZED_HOLES',
  pools: ['hive'],
  isAllowed(run) {
    return run.player.deck.some((c: any) => canEnchantCard(c, 'perfect_fit'));
  },
  calculateVars(ctx) {
    ctx.vars.Enchantment = t('enchant.perfect_fit');
    ctx.vars.Cards = 2;
    ctx.vars.ResistCurse = t('card.normality');
  },
  options() {
    return [
      {
        key: 'RESIST',
        async run(c: EventCtx) {
          const picked = await c.run.pickDeckCards('remove', 2, (x: any) => c.run.canRemoveCard(x));
          for (const card of picked) c.run.removeCardFromDeck(card);
          c.run.addCard('normality');
          c.finish('RESIST');
        },
      },
      {
        key: 'ENTER_YOUR_HOLE',
        async run(c: EventCtx) {
          const [card] = await c.run.pickDeckCards('enchant', 1, (x: any) => canEnchantCard(x, 'perfect_fit'));
          if (card) c.run.enchantDeckCard(card, 'perfect_fit', 1);
          c.finish('ENTER_YOUR_HOLE');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// INFESTED_AUTOMATON — Study (random Power) or Touch the Core (random 0-cost non-X card)
// ---------------------------------------------------------------------------

registerEvent({
  id: 'INFESTED_AUTOMATON',
  pools: ['hive'],
  options() {
    return [
      {
        key: 'STUDY',
        run(c: EventCtx) {
          const pool = allCards()
            .filter((d) => d.type === 'Power' && ['Common', 'Uncommon', 'Rare'].includes(d.rarity) && !d.multiplayerOnly)
            .map((d) => d.id);
          const id = c.rng.nextItem(pool);
          if (id) c.run.addCard(id);
          c.finish('STUDY');
        },
      },
      {
        key: 'TOUCH_CORE',
        run(c: EventCtx) {
          const pool = allCards()
            .filter((d) => d.cost === 0 && ['Common', 'Uncommon', 'Rare'].includes(d.rarity) && !d.multiplayerOnly && d.type !== 'Power' && d.type !== 'Curse' && d.type !== 'Status')
            .map((d) => d.id);
          // "Costs X" cards are -1 in this engine, so cost === 0 already excludes X-cost cards.
          const id = c.rng.nextItem(pool);
          if (id) c.run.addCard(id);
          c.finish('TOUCH_CORE');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// LOST_WISP — add Decay for The Lost Wisp relic, or search for 60±15 gold
// ---------------------------------------------------------------------------

registerEvent({
  id: 'LOST_WISP',
  pools: ['hive'],
  calculateVars(ctx) {
    const gold = 60 + ctx.rng.nextIntRange(-15, 16);
    ctx.data.gold = gold;
    ctx.vars.Gold = gold;
    ctx.vars.Damage = 8;
    ctx.vars.Curse = t('card.decay');
    ctx.vars.Relic = t('relic.lost_wisp');
  },
  options(ctx) {
    const opts: any[] = [];
    const canClaim = ctx.run.player.maxHp > 1;
    opts.push(
      canClaim
        ? {
            key: 'CLAIM',
            async run(c: EventCtx) {
              c.run.addCard('decay');
              await c.run.obtainRelic('lost_wisp');
              c.finish('CLAIM');
            },
          }
        : { key: 'CLAIM_LOCKED', locked: true },
    );
    opts.push({
      key: 'SEARCH',
      run(c: EventCtx) {
        c.run.gainGold(c.data.gold as number);
        c.finish('SEARCH');
      },
    });
    return opts;
  },
});

// ---------------------------------------------------------------------------
// SPIRIT_GRAFTER — heal 25 + Metamorphosis, or lose 10 HP + upgrade a card
// ---------------------------------------------------------------------------

registerEvent({
  id: 'SPIRIT_GRAFTER',
  pools: ['hive'],
  calculateVars(ctx) {
    ctx.vars.LetItInHealAmount = 25;
    ctx.vars.RejectionHpLoss = 10;
  },
  options() {
    return [
      {
        key: 'LET_IT_IN',
        run(c: EventCtx) {
          c.run.healPlayer(25);
          c.run.addCard('metamorphosis');
          c.finish('LET_IT_IN');
        },
      },
      {
        key: 'REJECTION',
        async run(c: EventCtx) {
          const [card] = await c.run.pickDeckCards('upgrade', 1, (x: any) => isUpgradable(x) && !x.upgraded);
          if (card) c.run.restUpgrade(card.uid);
          c.run.damagePlayer(10);
          if (c.run.isOver()) return;
          c.finish('REJECTION');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// ZEN_WEAVER — pay for Enlightenment, 1 removal, or 2 removals
// ---------------------------------------------------------------------------

registerEvent({
  id: 'ZEN_WEAVER',
  pools: ['hive'],
  isAllowed(run) {
    return run.player.gold >= 125;
  },
  calculateVars(ctx) {
    ctx.vars.BreathingTechniquesCost = 25;
    ctx.vars.EmotionalAwarenessCost = 125;
    ctx.vars.ArachnidAcupunctureCost = 250;
    ctx.vars.Card = t('card.enlightenment');
    ctx.vars.CardCount = 1;
    ctx.vars.Enchantment = '';
  },
  options(ctx) {
    const gold = ctx.run.player.gold as number;
    return [
      {
        key: 'BREATHING_TECHNIQUES',
        run(c: EventCtx) {
          c.run.loseGold(25);
          c.run.addCard('enlightenment');
          c.finish('BREATHING_TECHNIQUES');
        },
      },
      gold >= 125
        ? {
            key: 'EMOTIONAL_AWARENESS',
            run: async (c: EventCtx) => {
              const [card] = await c.run.pickDeckCards('remove', 1, (x: any) => c.run.canRemoveCard(x));
              if (card) c.run.removeCardFromDeck(card);
              c.run.loseGold(125);
              c.finish('EMOTIONAL_AWARENESS');
            },
          }
        : { key: 'LOCKED', locked: true },
      gold >= 250
        ? {
            key: 'ARACHNID_ACUPUNCTURE',
            run: async (c: EventCtx) => {
              const picked = await c.run.pickDeckCards('remove', 2, (x: any) => c.run.canRemoveCard(x));
              for (const card of picked) c.run.removeCardFromDeck(card);
              c.run.loseGold(250);
              c.finish('ARACHNID_ACUPUNCTURE');
            },
          }
        : { key: 'LOCKED', locked: true },
    ];
  },
});

// ---------------------------------------------------------------------------
// THE_LANTERN_KEY — return the key for 100 gold, or fight the Mysterious Knight
// ---------------------------------------------------------------------------

registerEvent({
  id: 'THE_LANTERN_KEY',
  pools: ['hive'],
  calculateVars(ctx) {
    ctx.vars.Gold = 100;
  },
  options(ctx) {
    if (ctx.scene.page === 'KEEP_THE_KEY') {
      return [
        {
          key: 'FIGHT',
          run(c: EventCtx) {
            // Card reward is granted after the forced combat.
            c.run.startEventCombat(() => [{ id: 'mysterious_knight' }], {
              generateRewards: true,
              cardIds: ['lantern_key'],
            });
          },
        },
      ];
    }
    return [
      {
        key: 'KEEP_THE_KEY',
        run(c: EventCtx) {
          c.show('KEEP_THE_KEY');
        },
      },
      {
        key: 'RETURN_THE_KEY',
        run(c: EventCtx) {
          c.run.gainGold(100);
          c.finish('RETURN_THE_KEY');
        },
      },
    ];
  },
});
