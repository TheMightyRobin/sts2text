/**
 * Shared map-point events (any act), ported from sts2-sim Models/Events/*.cs.
 *
 * Approximations (documented in .workbuddy/memory):
 *  - Brain Leech RIP "Colorless card reward": no Colorless pool yet — a 3-card character-pool
 *    reward is offered instead.
 *  - Brain Leech SHARE_KNOWLEDGE: 5 random non-combat cards (character pool, RegularEncounter odds),
 *    choose 1 to add to the deck.
 *  - Ranwid the Elder / Relic Trader: RelicFactory.PullNextRelicFromFront draws from the local pool.
 *  - Crystal Sphere: the 11x11 minigame is ported (see CrystalSphereGame); rewards are granted
 *    when the last divination is spent.
 *  - Fake Merchant: custom interaction (buy / leave / throw Foul Potion) via the scene's options
 *    and `data.stock`.
 */

import { registerEvent, type EventCtx, type EventOptionDef } from '../events';
import { allCards, allPotions, getCardDef, getRelicDef, getPotionDef } from '../registry';
import { canEnchantCard } from '../enchant';
import { t } from '../../i18n';
import { unstableShuffle, cardHasTag } from '../combat';
import type { Rng } from '../../core/rng';

const isUpgradable = (card: any): boolean => !!getCardDef(card.defId).upgrade;
const isTransformable = (run: any, card: any): boolean =>
  run.canTransformCard(card) && getCardDef(card.defId).type !== 'Quest';

function cardName(defId: string): string {
  return t(`card.${defId}`);
}

function relicName(defId: string): string {
  return t(`relic.${defId}`);
}

function takenRelics(run: any): Set<string> {
  return new Set(run.player.relics.map((r: any) => r.defId));
}

/** Relics that can be traded (RelicModel.IsTradable): exclude used-up / pickup-only / starter / pet ones. */
function isTradable(run: any, r: any): boolean {
  const def = getRelicDef(r.defId);
  if (!def) return false;
  if (def.onObtain) return false;
  if (def.tradable === false) return false;
  if (def.tradable === true) return true;
  if (r.defId === 'burning_blood' || r.defId === 'byrdpip' || r.defId === 'wuppy') return false;
  if (r.data?.used) return false;
  return true;
}

function allRewardCardIds(): string[] {
  return allCards()
    .filter((d) => (d.rarity === 'Common' || d.rarity === 'Uncommon' || d.rarity === 'Rare') && !d.multiplayerOnly)
    .map((d) => d.id);
}

/** A 3-card reward of the given rarity drawn from the character pool (Uniform, non-combat). */
function rollCardsOfRarity(run: any, rarity: 'Common' | 'Uncommon' | 'Rare', count: number, rng: Rng): any[] {
  return run.rollCardsOfRarity(rarity, count, rng);
}

// ---------------------------------------------------------------------------
// BRAIN_LEECH — share knowledge (choose 1 of 5 random cards) or rip it off (lose 5 HP + card reward)
// ---------------------------------------------------------------------------

registerEvent({
  id: 'BRAIN_LEECH',
  pools: ['shared'],
  isAllowed(run) {
    return run.actIndex < 2;
  },
  calculateVars(ctx) {
    ctx.vars.CardChoiceCount = 1;
    ctx.vars.FromCardChoiceCount = 5;
    ctx.vars.RipHpLoss = 5;
    ctx.vars.RewardCount = 1;
  },
  options() {
    return [
      {
        key: 'SHARE_KNOWLEDGE',
        // Official selectionScreenPrompt: "Choose a card to add to your deck" (pick.brainLeech).
        run: async (c: EventCtx) => {
          // CardFactory.CreateForReward(5, ForNonCombatWithDefaultOdds): 5 cards (RegularEncounter
          // odds), player picks 1 to add to the deck.
          const five: any[] = [];
          const used = new Set<string>();
          for (let i = 0; i < 5; i++) {
            const remaining = allRewardCardIds().filter((id) => !used.has(id));
            const id = c.run.playerRng.rewards.nextItem(remaining);
            if (!id) break;
            used.add(id);
            five.push(id);
          }
          if (five.length > 0) {
            const chosen = await c.run.chooseRewardOptionFromList(
              'brainLeech',
              five.map((id) => ({ ...makeSimpleCard(id) })),
            );
            // The picker returns a CardInst: add its defId.
            if (chosen) c.run.addCard((chosen as any).defId);
          }
          c.finish('SHARE_KNOWLEDGE');
        },
      },
      {
        key: 'RIP',
        run: async (c: EventCtx) => {
          c.run.damagePlayer(5);
          if (c.run.isOver()) return;
          // Colorless card reward not ported: offer a 3-card character-pool reward instead.
          const choices = c.run.rollCardRewardPublic('regular', c.run.playerRng.rewards).map((d: any) => d.id);
          const chosen = await c.run.chooseRewardOptionFromList(
            'brainLeechRip',
            choices.map((id: string) => ({ ...makeSimpleCard(id) })),
          );
          if (chosen) c.run.addCard((chosen as any).defId);
          c.finish('RIP');
        },
      },
    ];
  },
});

function makeSimpleCard(defId: string): any {
  const def = getCardDef(defId);
  return { uid: 0, defId, upgraded: false, vals: { ...def.base }, cost: def.cost, pile: 'none' };
}

// ---------------------------------------------------------------------------
// CRYSTAL_SPHERE — pay gold (50 + 1..49) for 3 divinations, or take Debt for 6 divinations
// ---------------------------------------------------------------------------

const SPHERE_SIZE = 11;
type SphereKind = 'Relic' | 'Potion' | 'CardReward' | 'Curse' | 'Gold';

interface SphereItem {
  id: number;
  kind: SphereKind;
  width: number;
  height: number;
  cardRarity?: 'Common' | 'Uncommon' | 'Rare';
  potionRarity?: 'Common' | 'Uncommon' | 'Rare';
  bigGold?: boolean;
  pos: { x: number; y: number } | null;
  revealed: boolean;
  subscriptions: number;
}

export class CrystalSphereGame {
  readonly size = SPHERE_SIZE;
  hidden: boolean[][] = [];
  occupants: (SphereItem | null)[][] = [];
  items: SphereItem[] = [];
  revealed: SphereItem[] = [];
  divinationCount: number;
  placedAll = false;
  private nextId = 1;

  constructor(private rng: Rng, private run: any, count: number) {
    for (let x = 0; x < this.size; x++) {
      this.hidden.push(new Array(this.size).fill(true));
      this.occupants.push(new Array(this.size).fill(null));
    }
    // Pre-reveal the four corners expanded twice (horizontal + vertical neighbours).
    let corners: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
    for (let i = 0; i < 2; i++) {
      corners = [...corners, ...corners.flatMap(([x, y]) => this.horizontal(x, y)), ...corners.flatMap(([x, y]) => this.vertical(x, y))];
    }
    for (const [x, y] of corners) this.hidden[x]![y] = false;
    for (let attempt = 0; attempt < 10; attempt++) {
      this.placedAll = this.populateItems();
      if (this.placedAll) break;
    }
    this.divinationCount = count;
  }

  private horizontal(x: number, y: number): [number, number][] {
    const out: [number, number][] = [];
    if (x > 0) out.push([x - 1, y]);
    if (x < 10) out.push([x + 1, y]);
    return out;
  }
  private vertical(x: number, y: number): [number, number][] {
    const out: [number, number][] = [];
    if (y > 0) out.push([x, y - 1]);
    if (y < 10) out.push([x, y + 1]);
    return out;
  }
  private diagonal(x: number, y: number): [number, number][] {
    const out: [number, number][] = [];
    for (let dx = -1; dx <= 1; dx += 2) for (let dy = -1; dy <= 1; dy += 2) if (x + dx >= 0 && x + dx < 11 && y + dy >= 0 && y + dy < 11) out.push([x + dx, y + dy]);
    return out;
  }

  private makeItem(kind: SphereKind, opts: Partial<SphereItem> = {}): SphereItem {
    const bigGold = opts.bigGold ?? false;
    const potionRarity = opts.potionRarity ?? 'Common';
    const [width, height] = kind === 'Relic' ? [4, 4] : kind === 'Potion' && potionRarity !== 'Rare' ? [1, 3] : kind === 'Gold' ? [bigGold ? 2 : 1, 1] : [2, 2];
    return { id: this.nextId++, kind, width, height, bigGold, cardRarity: opts.cardRarity, potionRarity, pos: null, revealed: false, subscriptions: 0 };
  }

  private populateItems(): boolean {
    const batch: SphereItem[] = [
      this.makeItem('Relic'),
      this.makeItem('Potion'),
      this.makeItem('Potion'),
      this.makeItem('Potion', { potionRarity: 'Rare' }),
      this.makeItem('CardReward', { cardRarity: 'Common' }),
      this.makeItem('CardReward', { cardRarity: 'Uncommon' }),
      this.makeItem('CardReward', { cardRarity: 'Rare' }),
      this.makeItem('Curse'),
    ];
    for (let i = 0; i < 5; i++) batch.push(this.makeItem('Gold'));
    for (let i = 0; i < 2; i++) batch.push(this.makeItem('Gold', { bigGold: true }));
    let placed = true;
    for (const item of batch) {
      placed = placed && this.place(item);
      this.items.push(item);
    }
    for (const item of this.items) item.subscriptions++;
    return placed;
  }

  private place(item: SphereItem): boolean {
    const candidates: { x: number; y: number }[] = [];
    for (let x = 0; x < this.size; x++) for (let y = 0; y < this.size; y++) if (this.canPlace(item, x, y)) candidates.push({ x, y });
    if (candidates.length === 0) return false;
    const pos = this.rng.nextItem(candidates)!;
    item.pos = pos;
    for (let dx = 0; dx < item.width; dx++) for (let dy = 0; dy < item.height; dy++) this.occupants[pos.x + dx]![pos.y + dy] = item;
    return true;
  }

  private canPlace(item: SphereItem, x: number, y: number): boolean {
    if (x + item.width > this.size || y + item.height > this.size) return false;
    for (let dx = 0; dx < item.width; dx++) {
      for (let dy = 0; dy < item.height; dy++) {
        if (!this.hidden[x + dx]![y + dy] || this.occupants[x + dx]![y + dy] !== null) return false;
      }
    }
    return true;
  }

  /** Reveal one cell; returns the item revealed (or newly revealed), if any. */
  private clear(x: number, y: number): SphereItem | null {
    if (!this.hidden[x]![y]) return null;
    this.hidden[x]![y] = false;
    const item = this.occupants[x]![y];
    if (!item || item.revealed || !item.pos) return null;
    for (let dx = 0; dx < item.width; dx++) for (let dy = 0; dy < item.height; dy++) if (this.hidden[item.pos.x + dx]![item.pos.y + dy]) return null;
    item.revealed = true;
    for (let i = 0; i < item.subscriptions; i++) this.revealed.push(item);
    if (item.kind === 'Curse') this.run.addCard('doubt');
    return item;
  }

  reveal(x: number, y: number, big: boolean): { revealedItem: boolean; curse: boolean } {
    this.divinationCount--;
    const cells = big ? [...this.horizontal(x, y), ...this.vertical(x, y), ...this.diagonal(x, y), [x, y] as [number, number]] : ([[x, y]] as [number, number][]);
    let any = false;
    let curse = false;
    for (const [cx, cy] of cells) {
      const item = this.clear(cx, cy);
      if (item) {
        any = true;
        if (item.kind === 'Curse') curse = true;
      }
    }
    return { revealedItem: any, curse };
  }
}

interface SphereReward {
  kind: 'gold' | 'potion' | 'relic' | 'card';
  gold?: number;
  potionId?: string;
  relicId?: string;
  cardChoices?: string[];
}

interface SphereState {
  game: CrystalSphereGame;
  cost: number;
}

registerEvent({
  id: 'CRYSTAL_SPHERE',
  pools: ['shared'],
  isAllowed(run) {
    return run.actIndex > 0 && run.player.gold >= 100;
  },
  calculateVars(ctx) {
    const cost = 50 + ctx.rng.nextIntRange(1, 50);
    ctx.data.game = null;
    ctx.data.cost = cost;
    ctx.vars.UncoverFutureCost = cost;
    ctx.vars.UncoverFutureProphesizeCount = 3;
    ctx.vars.CurseTitle = t('card.debt');
    ctx.vars.PaymentPlanCount = 6;
  },
  options(ctx) {
    const state = ctx.data.state as SphereState | null;
    if (state) {
      // Minigame in progress: the sphere is driven by the reveal command (custom interaction).
      return [];
    }
    return [
      {
        key: 'UNCOVER_FUTURE',
        run(c: EventCtx) {
          const cost = c.data.cost as number;
          c.run.loseGold(cost);
          startSphere(c, 3, cost);
        },
      },
      {
        key: 'PAYMENT_PLAN',
        run(c: EventCtx) {
          c.run.addCard('debt');
          startSphere(c, 6, 0);
        },
      },
    ];
  },
});

function startSphere(c: EventCtx, count: number, cost: number): void {
  const game = new CrystalSphereGame(c.rng, c.run, count);
  c.data.state = { game, cost };
  c.scene.page = 'UNCOVER_FUTURE';
  c.refresh();
}

/** Resolve the sphere rewards once divinationCount reaches 0 (CrystalSphere.RevealAsync). */
export function sphereInProgress(scene: any): boolean {
  return !!scene?.data?.state?.game;
}

export function sphereCount(scene: any): number {
  return (scene?.data?.state?.game?.divinationCount as number | undefined) ?? 0;
}

export function revealCrystalSphere(run: any, scene: any, x: number, y: number, big: boolean): boolean {
  const state = scene.data?.state as SphereState | null;
  if (!state) return false;
  if (x < 0 || x >= SPHERE_SIZE || y < 0 || y >= SPHERE_SIZE) return false;
  if (state.game.divinationCount <= 0) return false;
  const rng = scene.rng;
  state.game.reveal(x, y, big);
  if (state.game.divinationCount === 0) {
    const rewards = buildSphereRewards(state.game, rng, run);
    scene.data.sphereRewards = rewards;
    scene.data.state = null;
    scene.options = [];
    scene.finished = true;
  }
  return true;
}

function buildSphereRewards(game: CrystalSphereGame, rng: Rng, run: any): SphereReward[] {
  const prepared = game.revealed.filter((it) => it.kind !== 'Curse');
  // Reference order: first ToReward for every item (potion construction draws immediately),
  // then Populate in reveal order (gold / relic / card).
  const potions = new Map<SphereItem, SphereReward>();
  for (const item of prepared) {
    if (item.kind === 'Potion') potions.set(item, { kind: 'potion', potionId: createSpherePotion(item, rng) ?? undefined });
  }
  const rewards: SphereReward[] = [];
  for (const item of prepared) {
    const pre = potions.get(item);
    if (pre) {
      rewards.push(pre);
      continue;
    }
    if (item.kind === 'Gold') {
      // GoldReward.Populate draws NextInt(amount, amount + 1) from the sphere RNG.
      rng.nextIntRange(item.bigGold ? 30 : 10, (item.bigGold ? 30 : 10) + 1);
      rewards.push({ kind: 'gold', gold: item.bigGold ? 30 : 10 });
    } else if (item.kind === 'Relic') {
      const rarityRoll = rng.nextFloat();
      void rarityRoll;
      const relicId = run.pullNextRelic(rng);
      if (relicId) rewards.push({ kind: 'relic', relicId });
    } else if (item.kind === 'CardReward') {
      const pool = allRewardCardIds().filter((id) => getCardDef(id).rarity === item.cardRarity);
      const choices: string[] = [];
      const used = new Set<string>();
      for (let i = 0; i < 3; i++) {
        const remaining = pool.filter((id) => !used.has(id));
        const id = rng.nextItem(remaining);
        if (!id) break;
        used.add(id);
        choices.push(id);
      }
      rewards.push({ kind: 'card', cardChoices: choices });
    }
  }
  const order = (r: SphereReward): number => (r.kind === 'gold' ? 1 : r.kind === 'potion' ? 2 : r.kind === 'relic' ? 3 : 5);
  rewards.sort((a, b) => order(a) - order(b));
  return rewards;
}

function createSpherePotion(item: SphereItem, rng: Rng): string | null {
  const pool = allPotions()
    .filter((p) => p.id !== 'glowwater_potion' && p.id !== 'foul_potion' && p.rarity === item.potionRarity)
    .map((p) => p.id);
  return rng.nextItem(pool) ?? null;
}

// ---------------------------------------------------------------------------
// DOLL_ROOM — pick a random doll relic, take some time (5 HP, choose 1 of 2), or examine (15 HP, choose 1 of 3)
// ---------------------------------------------------------------------------

const DOLLS = ['daughter_of_the_wind', 'mr_struggles', 'bing_bong'];

registerEvent({
  id: 'DOLL_ROOM',
  pools: ['shared'],
  isAllowed(run) {
    return run.actIndex === 1;
  },
  calculateVars(ctx) {
    ctx.vars.ExamineHpLoss = 15;
    ctx.vars.TakeTimeHpLoss = 5;
  },
  options(ctx) {
    const page = ctx.scene.page;
    if (page === 'TAKE_SOME_TIME' || page === 'EXAMINE') {
      const offered = (ctx.data.offered as string[]) ?? [];
      const pageVar: Record<string, string> = {
        daughter_of_the_wind: 'DAUGHTER_OF_WIND',
        mr_struggles: 'MR_STRUGGLES',
        bing_bong: 'FABLE',
      };
      return offered.map((relicId) => ({
        key: relicId,
        textPage: pageVar[relicId] ?? page,
        run: async (c: EventCtx) => {
          await c.run.obtainRelic(relicId);
          c.finish('TAKE', { RelicName: relicName(relicId) });
        },
      }));
    }
    return [
      {
        key: 'RANDOM',
        run: async (c: EventCtx) => {
          const relic = c.rng.nextItem(DOLLS)!;
          await c.run.obtainRelic(relic);
          c.finish('RANDOM', { RelicName: relicName(relic) });
        },
      },
      {
        key: 'TAKE_SOME_TIME',
        run: (c: EventCtx) => examine(c, 5, 2),
      },
      {
        key: 'EXAMINE',
        run: (c: EventCtx) => examine(c, 15, 3),
      },
    ];
  },
});

function examine(c: EventCtx, damage: number, choices: number): void {
  c.run.damagePlayer(damage);
  if (c.run.isOver()) return;
  const dolls = [...DOLLS];
  // StableShuffle: sort by id then unstable shuffle.
  dolls.sort();
  unstableShuffle(dolls, c.rng);
  c.data.offered = dolls.slice(0, choices);
  c.show(choices === 2 ? 'TAKE_SOME_TIME' : 'EXAMINE');
}

// ---------------------------------------------------------------------------
// FAKE_MERCHANT — custom merchant with 6 fake relics priced by Shops RNG; Foul Potion starts a fight
// ---------------------------------------------------------------------------

const FAKE_RELICS = [
  'fake_anchor', 'fake_blood_vial', 'fake_happy_flower', 'fake_lees_waffle', 'fake_mango',
  'fake_orichalcum', 'fake_snecko_eye', 'fake_strike_dummy', 'fake_venerable_tea_set',
];
const FAKE_RELIC_COST = 50;

interface FakeMerchantEntry {
  relicId: string;
  price: number;
  purchased: boolean;
}

registerEvent({
  id: 'FAKE_MERCHANT',
  pools: ['shared'],
  isAllowed(run) {
    const hasFoul = run.player.potions.some((p: any) => p?.defId === 'foul_potion');
    return run.actIndex >= 1 && (run.player.gold >= 100 || hasFoul);
  },
  calculateVars(ctx) {
    const relics = [...FAKE_RELICS];
    unstableShuffle(relics, ctx.rng);
    const stock: FakeMerchantEntry[] = relics.slice(0, 6).map((relicId) => ({
      relicId,
      price: Math.round(FAKE_RELIC_COST * ctx.run.playerRng.shops.nextFloat(0.85, 1.15)),
      purchased: false,
    }));
    ctx.data.stock = stock;
    ctx.data.startedFight = false;
    ctx.scene.data.optionMeta = stock.map((e) => ({
      vars: { Relic: relicName(e.relicId), Price: e.price },
    }));
  },
  options(ctx) {
    const stock = (ctx.data.stock as FakeMerchantEntry[]) ?? [];
    if (ctx.data.startedFight) return [];
    const opts: EventOptionDef[] = stock.map((entry, i) => ({
      key: `BUY_RELIC_${i}`,
      textPage: `BUY_RELIC`,
      locked: entry.purchased || ctx.run.player.gold < entry.price,
      run: async (c: EventCtx) => {
        const list = c.data.stock as FakeMerchantEntry[];
        const e = list[i]!;
        if (e.purchased || c.run.player.gold < e.price) return;
        const price = e.price;
        c.run.loseGold(price);
        await c.run.obtainRelic(e.relicId);
        e.purchased = true;
        c.run.notifyItemPurchased(price);
        c.refresh();
      },
    }));
    opts.push({
      key: 'LEAVE',
      run: (c: EventCtx) => {
        c.finish('LEAVE');
      },
    });
    return opts;
  },
});


// ---------------------------------------------------------------------------
// POTION_COURIER — grab 3 Foul Potions, or ransack 1 random Uncommon potion
// ---------------------------------------------------------------------------

registerEvent({
  id: 'POTION_COURIER',
  pools: ['shared'],
  isAllowed(run) {
    return run.actIndex > 0;
  },
  calculateVars(ctx) {
    ctx.vars.FoulPotions = 3;
  },
  options() {
    return [
      {
        key: 'GRAB_POTIONS',
        run(c: EventCtx) {
          c.data.rewardPotions = ['foul_potion', 'foul_potion', 'foul_potion'];
          c.finish('GRAB_POTIONS');
        },
      },
      {
        key: 'RANSACK',
        run(c: EventCtx) {
          const pool = allPotions()
            .filter((p) => p.rarity === 'Uncommon')
            .map((p) => p.id);
          const potion = c.run.playerRng.rewards.nextItem(pool);
          if (potion) c.data.rewardPotion = potion;
          c.finish('RANSACK');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// RANWID_THE_ELDER — give a Potion (1 relic), 100 Gold (1 relic) or a Relic (2 relics)
// ---------------------------------------------------------------------------

registerEvent({
  id: 'RANWID_THE_ELDER',
  pools: ['shared'],
  isAllowed(run) {
    const hasPotion = run.player.potions.slice(0, run.player.maxPotionSlots).some((p: any) => !!p);
    const hasRelic = run.player.relics.some((r: any) => isTradable(run, r));
    return run.actIndex > 0 && run.player.gold >= 100 && hasRelic && hasPotion;
  },
  calculateVars(ctx) {
    const run = ctx.run;
    // Draw the offered potion, then the offered relic (two independent NextItem draws).
    const filled = run.player.potions
      .slice(0, run.player.maxPotionSlots)
      .map((p: any, i: number) => (p ? i : -1))
      .filter((i: number) => i >= 0);
    const slotIdx = ctx.rng.nextItem(filled);
    ctx.data.potionSlot = slotIdx ?? -1;
    const offeredRelic: any = ctx.rng.nextItem(run.player.relics.filter((r: any) => isTradable(run, r)));
    ctx.data.relicOffered = offeredRelic?.defId ?? null;
    ctx.vars.Gold = 100;
    if (typeof slotIdx === 'number' && run.player.potions[slotIdx]) ctx.vars.Potion = t(`potion.${run.player.potions[slotIdx]!.defId}`);
    if (ctx.data.relicOffered) ctx.vars.Relic = relicName(ctx.data.relicOffered as string);
  },
  options(ctx) {
    const potionSlot = ctx.data.potionSlot as number;
    const relicOffered = ctx.data.relicOffered as string | null;
    const opts: EventOptionDef[] = [];
    if (potionSlot >= 0) {
      opts.push({
        key: 'POTION',
        run: async (c: EventCtx) => {
          c.run.discardPotion(potionSlot);
          await obtainRelics(c, 1);
          c.finish('POTION');
        },
      });
    } else {
      opts.push({ key: 'POTION_LOCKED', locked: true });
    }
    opts.push({
      key: 'GOLD',
      run: async (c: EventCtx) => {
        c.run.loseGold(100);
        await obtainRelics(c, 1);
        c.finish('GOLD');
      },
    });
    if (relicOffered) {
      opts.push({
        key: 'RELIC',
        run: async (c: EventCtx) => {
          const idx = c.run.player.relics.findIndex((r: any) => r.defId === relicOffered);
          if (idx >= 0) c.run.player.relics.splice(idx, 1);
          await obtainRelics(c, 2);
          c.finish('RELIC');
        },
      });
    } else {
      opts.push({ key: 'RELIC_LOCKED', locked: true });
    }
    return opts;
  },
});

async function obtainRelics(c: EventCtx, count: number): Promise<void> {
  for (let i = 0; i < count; i++) {
    const relic = c.run.pullNextRelic(c.rng);
    if (relic) await c.run.obtainRelic(relic);
  }
}

// ---------------------------------------------------------------------------
// RELIC_TRADER — trade one of 3 tradable relics for a random new relic
// ---------------------------------------------------------------------------

registerEvent({
  id: 'RELIC_TRADER',
  pools: ['shared'],
  isAllowed(run) {
    return run.actIndex > 0 && run.player.relics.filter((r: any) => isTradable(run, r)).length >= 5;
  },
  calculateVars(ctx) {
    const owned = ctx.run.player.relics.filter((r: any) => isTradable(ctx.run, r)).map((r: any) => r.defId);
    // StableShuffle (ordinal id sort, then unstable shuffle).
    owned.sort();
    unstableShuffle(owned, ctx.rng);
    const owned3 = owned.slice(0, 3);
    const new3: string[] = [];
    if (owned3.length > 0) {
      for (let i = 0; i < 3; i++) {
        const id = ctx.run.pullNextRelic(ctx.rng);
        new3.push(id ?? '');
      }
    }
    ctx.data.owned = owned3;
    ctx.data.new = new3;
    const names = ['Top', 'Middle', 'Bottom'];
    for (let i = 0; i < 3; i++) {
      ctx.vars[`${names[i]}RelicOwned`] = relicName(owned3[i] ?? '');
      ctx.vars[`${names[i]}RelicNew`] = relicName(new3[i] ?? '');
    }
  },
  options(ctx) {
    const owned = (ctx.data.owned as string[]) ?? [];
    const fresh = (ctx.data.new as string[]) ?? [];
    const keys = ['TOP', 'MIDDLE', 'BOTTOM'];
    return owned.map((relicId, i) => ({
      key: keys[i]!,
      run: async (c: EventCtx) => {
        const idx = c.run.player.relics.findIndex((r: any) => r.defId === relicId);
        if (idx >= 0) c.run.player.relics.splice(idx, 1);
        const next = fresh[i];
        if (next) await c.run.obtainRelic(next);
        c.finish('DONE');
      },
    }));
  },
});

// ---------------------------------------------------------------------------
// ROOM_FULL_OF_CHEESE — gorge (choose 2 of 8 random Common cards) or search (lose 14 HP, Chosen Cheese)
// ---------------------------------------------------------------------------

registerEvent({
  id: 'ROOM_FULL_OF_CHEESE',
  pools: ['shared'],
  isAllowed(run) {
    return run.actIndex < 2;
  },
  calculateVars(ctx) {
    ctx.vars.Damage = 14;
  },
  options() {
    return [
      {
        key: 'GORGE',
        run: async (c: EventCtx) => {
          const pool = allCards()
            .filter((d) => d.rarity === 'Common' && !d.multiplayerOnly)
            .map((d) => d.id);
          const eight: string[] = [];
          const used = new Set<string>();
          for (let i = 0; i < 8; i++) {
            const remaining = pool.filter((id) => !used.has(id));
            const id = c.rng.nextItem(remaining);
            if (!id) break;
            used.add(id);
            eight.push(id);
          }
          // Choose 2 of the 8 (two sequential picks from the same offer).
          const picked: string[] = [];
          for (let i = 0; i < 2; i++) {
            const remaining = eight.filter((id) => !picked.includes(id));
            const chosen = await c.run.chooseRewardOptionFromList('cheese', remaining.map((id) => makeSimpleCard(id)));
            if (!chosen) break;
            picked.push((chosen as any).defId);
          }
          for (const id of picked) c.run.addCard(id);
          c.finish('GORGE');
        },
      },
      {
        key: 'SEARCH',
        run: async (c: EventCtx) => {
          c.run.damagePlayer(14);
          if (c.run.isOver()) return;
          await c.run.obtainRelic('chosen_cheese');
          c.finish('SEARCH');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// SELF_HELP_BOOK — enchant an Attack (Sharp 2), Skill (Nimble 2) or Power (Swift 2)
// ---------------------------------------------------------------------------

registerEvent({
  id: 'SELF_HELP_BOOK',
  pools: ['shared'],
  calculateVars(ctx) {
    ctx.vars.Enchantment1 = t('enchant.sharp');
    ctx.vars.Enchantment1Amount = 2;
    ctx.vars.Enchantment2 = t('enchant.nimble');
    ctx.vars.Enchantment2Amount = 2;
    ctx.vars.Enchantment3 = t('enchant.swift');
    ctx.vars.Enchantment3Amount = 2;
  },
  options(ctx) {
    const deck = ctx.run.player.deck;
    const defs: { key: string; type: 'Attack' | 'Skill' | 'Power'; kind: 'sharp' | 'nimble' | 'swift' }[] = [
      { key: 'READ_THE_BACK', type: 'Attack', kind: 'sharp' },
      { key: 'READ_PASSAGE', type: 'Skill', kind: 'nimble' },
      { key: 'READ_ENTIRE_BOOK', type: 'Power', kind: 'swift' },
    ];
    const available = defs.map((d) => ({
      ...d,
      ok: deck.some((x: any) => getCardDef(x.defId).type === d.type && canEnchantCard(x, d.kind)),
    }));
    if (available.every((a) => !a.ok)) {
      return [
        {
          key: 'NO_OPTIONS',
          run(c: EventCtx) {
            c.finish('NO_OPTIONS');
          },
        },
      ];
    }
    return available.map((a) =>
      a.ok
        ? {
            key: a.key,
            run: async (c: EventCtx) => {
              const [card] = await c.run.pickDeckCards('enchant', 1, (x: any) => getCardDef(x.defId).type === a.type && canEnchantCard(x, a.kind));
              if (card) c.run.enchantDeckCard(card, a.kind, 2);
              c.finish(a.key);
            },
          }
        : { key: `${a.key}_LOCKED`, locked: true },
    );
  },
});

// ---------------------------------------------------------------------------
// SLIPPERY_BRIDGE — hold on (lose 3+holds HP, the removable card is re-rolled) or overcome (remove it)
// ---------------------------------------------------------------------------

registerEvent({
  id: 'SLIPPERY_BRIDGE',
  pools: ['shared'],
  isAllowed(run) {
    return run.floor > 6 && run.player.deck.some((c: any) => run.canRemoveCard(c));
  },
  calculateVars(ctx) {
    ctx.data.holdOns = 0;
    ctx.data.skipped = [];
    ctx.data.randomCardUid = null;
    pickBridgeCard(ctx);
    syncBridgeVars(ctx);
  },
  options(ctx) {
    const holds = ctx.data.holdOns as number;
    const holdKey = holds >= 7 ? 'HOLD_ON_LOOP' : `HOLD_ON_${holds}`;
    // The hold-on option's text lives on page HOLD_ON_{n} (DescriptionKey).
    const textPage = holds === 0 ? 'INITIAL' : holds >= 8 ? 'HOLD_ON_LOOP' : `HOLD_ON_${holds - 1}`;
    return [
      {
        key: 'HOLD_ON',
        textKey: holdKey,
        textPage,
        run: (c: EventCtx) => {
          const loss = 3 + (c.data.holdOns as number);
          c.run.damagePlayer(loss);
          if (c.run.isOver()) return;
          c.data.holdOns = (c.data.holdOns as number) + 1;
          pickBridgeCard(c);
          syncBridgeVars(c);
          // Page switches to the narrative page of the new hold count.
          // The current page stays INITIAL; only the narrative shown changes when the reference
          // sets the page (the first Hold On switches to HOLD_ON_0).
          const n = c.data.holdOns as number;
          const page = c.scene.page === 'INITIAL' ? 'HOLD_ON_0' : n >= 8 ? 'HOLD_ON_LOOP' : `HOLD_ON_${n - 1}`;
          c.show(page);
        },
      },
      {
        key: 'OVERCOME',
        run: (c: EventCtx) => {
          const target = c.run.player.deck.find((x: any) => x.uid === c.data.randomCardUid);
          if (target) c.run.removeCardFromDeck(target);
          c.finish('OVERCOME');
        },
      },
    ];
  },
});

function pickBridgeCard(ctx: EventCtx): void {
  const run = ctx.run;
  const d = ctx.data;
  const skipped: number[] = d.skipped as number[];
  const prevUid = d.randomCardUid as number | null;
  const prevCard = prevUid !== null ? run.player.deck.find((x: any) => x.uid === prevUid) : null;
  if (prevUid !== null && !skipped.includes(prevUid)) skipped.push(prevUid);
  const prevType = prevCard ? getCardDef(prevCard.defId).type : null;
  const removable = run.player.deck.filter((x: any) => run.canRemoveCard(x));
  const notBasic = removable.filter((x: any) => getCardDef(x.defId).rarity !== 'Basic');
  let candidates: any[] = notBasic.filter((x: any) => !skipped.includes(x.uid));
  if (candidates.length === 0 && prevType !== null) {
    candidates = removable.filter((x: any) => getCardDef(x.defId).rarity === 'Basic' && getCardDef(x.defId).type !== prevType && !skipped.includes(x.uid));
  }
  if (candidates.length === 0) candidates = removable.filter((x: any) => !skipped.includes(x.uid));
  if (candidates.length === 0) candidates = removable;
  const chosen: any = ctx.rng.nextItem(candidates);
  d.randomCardUid = chosen ? chosen.uid : null;
}

function syncBridgeVars(ctx: EventCtx): void {
  const card = ctx.run.player.deck.find((x: any) => x.uid === ctx.data.randomCardUid);
  ctx.vars.RandomCard = card ? cardName(card.defId) : '';
  ctx.vars.HpLoss = 3 + (ctx.data.holdOns as number);
}

// ---------------------------------------------------------------------------
// STONE_OF_ALL_TIME — drink a potion for +10 Max HP, or lose 6 HP to enchant an Attack with Vigorous 8
// ---------------------------------------------------------------------------

registerEvent({
  id: 'STONE_OF_ALL_TIME',
  pools: ['shared'],
  isAllowed(run) {
    const hasPotion = run.player.potions.slice(0, run.player.maxPotionSlots).some((p: any) => !!p);
    return run.actIndex === 1 && hasPotion;
  },
  calculateVars(ctx) {
    const run = ctx.run;
    const filled = run.player.potions.map((p: any, i: number) => (p ? i : -1)).filter((i: number) => i >= 0);
    const slot = ctx.rng.nextItem(filled);
    ctx.data.potionSlot = slot ?? -1;
    ctx.vars.DrinkRandomPotion = typeof slot === 'number' ? t(`potion.${run.player.potions[slot]!.defId}`) : '';
    ctx.vars.DrinkMaxHpGain = 10;
    ctx.vars.PushHpLoss = 6;
    ctx.vars.PushVigorousAmount = 8;
  },
  options(ctx) {
    const slot = ctx.data.potionSlot as number;
    const canPush = ctx.run.player.deck.some((x: any) => canEnchantCard(x, 'vigorous'));
    return [
      slot >= 0 && ctx.run.player.potions[slot]
        ? {
            key: 'LIFT',
            run: (c: EventCtx) => {
              c.run.discardPotion(slot);
              c.run.gainMaxHp(10);
              c.rng.nextIntRange(0, 100);
              c.finish('LIFT');
            },
          }
        : { key: 'LIFT_LOCKED', locked: true },
      canPush
        ? {
            key: 'PUSH',
            run: async (c: EventCtx) => {
              c.run.damagePlayer(6);
              if (c.run.isOver()) return;
              const [card] = await c.run.pickDeckCards('enchant', 1, (x: any) => canEnchantCard(x, 'vigorous'));
              if (card) c.run.enchantDeckCard(card, 'vigorous', 8);
              c.rng.nextIntRange(0, 100);
              c.finish('PUSH');
            },
          }
        : { key: 'PUSH_LOCKED', locked: true },
    ];
  },
});

// ---------------------------------------------------------------------------
// SYMBIOTE — enchant an Attack with Corrupted, or transform a card
// ---------------------------------------------------------------------------

registerEvent({
  id: 'SYMBIOTE',
  pools: ['shared'],
  isAllowed(run) {
    return run.actIndex > 0;
  },
  calculateVars(ctx) {
    ctx.vars.Enchantment = t('enchant.corrupted');
  },
  options(ctx) {
    const canEnchant = ctx.run.player.deck.some((x: any) => canEnchantCard(x, 'corrupted'));
    return [
      canEnchant
        ? {
            key: 'APPROACH',
            run: async (c: EventCtx) => {
              const [card] = await c.run.pickDeckCards('enchant', 1, (x: any) => canEnchantCard(x, 'corrupted'));
              if (card) c.run.enchantDeckCard(card, 'corrupted', 1);
              c.finish('APPROACH');
            },
          }
        : { key: 'APPROACH_LOCKED', locked: true },
      {
        key: 'KILL_WITH_FIRE',
        run: async (c: EventCtx) => {
          const [card] = await c.run.pickDeckCards('transform', 1, (x: any) => isTransformable(c.run, x));
          if (card) c.run.transformCardInDeck(card, c.rng);
          c.finish('KILL_WITH_FIRE');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// TEA_MASTER — Bone Tea (50), Ember Tea (150) or Tea of Discourtesy (0)
// ---------------------------------------------------------------------------

registerEvent({
  id: 'TEA_MASTER',
  pools: ['shared'],
  isAllowed(run) {
    return run.actIndex < 2 && run.player.gold >= 150;
  },
  calculateVars(ctx) {
    ctx.vars.BoneTeaCost = 50;
    ctx.vars.EmberTeaCost = 150;
    ctx.vars.BoneTeaDescription = t('relic.desc.bone_tea');
    ctx.vars.EmberTeaDescription = t('relic.desc.ember_tea');
    ctx.vars.TeaOfDiscourtesyDescription = t('relic.desc.tea_of_discourtesy');
  },
  options(ctx) {
    const gold = ctx.run.player.gold as number;
    const buy = (price: number, relicId: string) => async (c: EventCtx) => {
      if (price > 0) c.run.loseGold(price);
      await c.run.obtainRelic(relicId);
      c.finish('DONE');
    };
    return [
      gold >= 50 ? { key: 'BONE_TEA', run: buy(50, 'bone_tea') } : { key: 'BONE_TEA_LOCKED', locked: true },
      gold >= 150 ? { key: 'EMBER_TEA', run: buy(150, 'ember_tea') } : { key: 'EMBER_TEA_LOCKED', locked: true },
      { key: 'TEA_OF_DISCOURTESY', run: buy(0, 'tea_of_discourtesy') },
    ];
  },
});

// ---------------------------------------------------------------------------
// THE_FUTURE_OF_POTIONS — trade a potion for an upgraded card of the mapped type/rarity
// ---------------------------------------------------------------------------

registerEvent({
  id: 'THE_FUTURE_OF_POTIONS',
  pools: ['shared'],
  isAllowed(run) {
    return run.player.potions.slice(0, run.player.maxPotionSlots).filter((p: any) => !!p).length >= 2;
  },
  calculateVars(ctx) {
    const run = ctx.run;
    const filled = run.player.potions
      .map((p: any, i: number) => (p ? i : -1))
      .filter((i: number) => i >= 0);
    const mappings: { slot: number; potionId: string; rarity: 'Common' | 'Uncommon' | 'Rare'; type: 'Attack' | 'Skill' | 'Power' }[] = [];
    for (const slot of filled) {
      const potionId = run.player.potions[slot]!.defId;
      const pdef = getPotionDef(potionId);
      const types: ('Attack' | 'Skill' | 'Power')[] =
        pdef.rarity === 'Common' || pdef.rarity === 'Uncommon' || pdef.rarity === 'Rare'
          ? pdef.rarity === 'Common'
            ? ['Attack', 'Skill']
            : ['Attack', 'Skill', 'Power']
          : ['Attack', 'Skill', 'Power'];
      const type = ctx.rng.nextItem(types)!;
      const rarity: 'Common' | 'Uncommon' | 'Rare' = pdef.rarity === 'Common' ? 'Common' : pdef.rarity === 'Uncommon' ? 'Uncommon' : 'Rare';
      mappings.push({ slot, potionId, rarity, type });
    }
    ctx.data.mappings = mappings;
    ctx.scene.data.optionMeta = mappings.slice(0, 3).map((m) => ({
      vars: { Potion: t(`potion.${m.potionId}`), Rarity: m.rarity, Type: m.type },
    }));
  },
  options(ctx) {
    const mappings = (ctx.data.mappings as any[]) ?? [];
    // Only the first three mappings have displayed options.
    return mappings.slice(0, 3).map((m, idx) => ({
      key: 'POTION',
      locked: false,
      run: async (c: EventCtx) => {
        const mm = (c.data.mappings as any[])[idx];
        if (!mm) return;
        c.run.discardPotion(mm.slot);
        const pool = allRewardCardIds().filter((id) => {
          const d = getCardDef(id);
          return d.rarity === mm.rarity && d.type === mm.type;
        });
        const choices: string[] = [];
        const used = new Set<string>();
        for (let i = 0; i < 3; i++) {
          const remaining = pool.filter((id) => !used.has(id));
          const id = c.rng.nextItem(remaining);
          if (!id) break;
          used.add(id);
          choices.push(id);
        }
        c.data.rewardCardChoices = choices;
        c.data.rewardCardUpgraded = true;
        c.finish('DONE');
      },
    }));
  },
});

// ---------------------------------------------------------------------------
// THE_LEGENDS_WERE_TRUE — nab the Spoils Map, or lose 8 HP to find an exit (+ potion)
// ---------------------------------------------------------------------------

registerEvent({
  id: 'THE_LEGENDS_WERE_TRUE',
  pools: ['shared'],
  isAllowed(run) {
    return run.actIndex === 0 && run.player.deck.length > 0 && run.player.hp >= 10;
  },
  calculateVars(ctx) {
    ctx.vars.Damage = 8;
  },
  options() {
    return [
      {
        key: 'NAB_THE_MAP',
        run(c: EventCtx) {
          c.run.addCard('spoils_map');
          c.finish('NAB_THE_MAP');
        },
      },
      {
        key: 'SLOWLY_FIND_AN_EXIT',
        run(c: EventCtx) {
          c.run.damagePlayer(8);
          if (c.run.isOver()) return;
          const potion = c.run.rollPotionReward();
          if (potion) c.data.rewardPotion = potion;
          c.finish('SLOWLY_FIND_AN_EXIT');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// THIS_OR_THAT — plain: lose 6 HP, gain 41..68 gold; ornate: random relic + Clumsy
// ---------------------------------------------------------------------------

registerEvent({
  id: 'THIS_OR_THAT',
  pools: ['shared'],
  calculateVars(ctx) {
    const gold = ctx.rng.nextIntRange(41, 69);
    ctx.data.gold = gold;
    ctx.vars.Gold = gold;
    ctx.vars.HpLoss = 6;
    ctx.vars.Curse = t('card.clumsy');
  },
  options() {
    return [
      {
        key: 'PLAIN',
        run(c: EventCtx) {
          c.run.damagePlayer(6);
          c.run.gainGold(c.data.gold as number);
          if (c.run.isOver()) return;
          c.finish('PLAIN');
        },
      },
      {
        key: 'ORNATE',
        run: async (c: EventCtx) => {
          const relic = c.run.pullNextRelic(c.rng);
          if (relic) await c.run.obtainRelic(relic);
          c.run.addCard('clumsy');
          c.finish('ORNATE');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// TRIAL — accept (random defendant: Merchant / Noble / Nondescript) or reject (double down = death)
// ---------------------------------------------------------------------------

const TRIAL_STORIES: Record<string, string> = {
  MERCHANT: 'trial.story.merchant',
  NOBLE: 'trial.story.noble',
  NONDESCRIPT: 'trial.story.nondescript',
};

registerEvent({
  id: 'TRIAL',
  pools: ['shared'],
  calculateVars(ctx) {
    ctx.vars.EntrantNumber = 1;
    ctx.vars.TrialStory = '';
    ctx.vars.TrialResult = '';
  },
  options(ctx) {
    const accept = async (c: EventCtx) => {
      const roll = c.rng.nextInt(3);
      const prefix = roll === 0 ? 'MERCHANT' : roll === 1 ? 'NOBLE' : 'NONDESCRIPT';
      c.data.defendant = prefix;
      c.data.page = 'VERDICT';
      c.show(prefix, { TrialStory: t(TRIAL_STORIES[prefix]!) });
      (c.scene.data as any).pageSuffix = { TrialStory: t(TRIAL_STORIES[prefix]!) };
      c.refresh();
    };
    const reject = (c: EventCtx) => {
      c.data.page = 'REJECT';
      c.show('REJECT');
      (c.scene.data as any).pageSuffix = null;
    };
    const defendant = ctx.data.defendant as string | null;
    const phase = ctx.data.page as string | undefined;
    // The verdict screen is formatted through TRIAL.trialFormat ({TrialStory}).
    (ctx.scene.data as any).pageSuffix =
      phase === 'VERDICT' ? { TrialStory: t(TRIAL_STORIES[defendant ?? 'NONDESCRIPT']!) } : phase === 'REJECT' ? null : null;
    if (phase === 'VERDICT' && defendant) {
      return [
        {
          key: 'GUILTY',
          run: (c: EventCtx) => runVerdict(c, defendant, true),
        },
        {
          key: 'INNOCENT',
          run: (c: EventCtx) => runVerdict(c, defendant, false),
        },
      ];
    }
    if (phase === 'REJECT') {
      return [
        { key: 'ACCEPT', run: accept },
        {
          key: 'DOUBLE_DOWN',
          run: (c: EventCtx) => {
            // CreatureCmd.KillUnpreventably: the run ends.
            c.run.player.hp = 0;
            c.run.room = { type: 'over', won: false };
          },
        },
      ];
    }
    return [
      { key: 'ACCEPT', run: accept },
      { key: 'REJECT', run: reject },
    ];
  },
});

async function runVerdict(c: EventCtx, defendant: string, guilty: boolean): Promise<void> {
  const run = c.run;
  if (defendant === 'MERCHANT') {
    if (guilty) {
      run.addCard('regret');
      for (let i = 0; i < 2; i++) {
        const relic = run.pullNextRelic(c.rng);
        if (relic) await run.obtainRelic(relic);
      }
      c.finish('MERCHANT_GUILTY', { TrialResult: t('trial.result.merchantGuilty') });
    } else {
      run.addCard('shame');
      const picks = await run.pickDeckCards('upgrade', 2, (x: any) => isUpgradable(x) && !x.upgraded);
      for (const card of picks) run.restUpgrade(card.uid);
      c.finish('MERCHANT_INNOCENT', { TrialResult: t('trial.result.merchantInnocent') });
    }
  } else if (defendant === 'NOBLE') {
    if (guilty) {
      run.healPlayer(10);
      c.finish('NOBLE_GUILTY', { TrialResult: t('trial.result.nobleGuilty') });
    } else {
      run.addCard('regret');
      run.gainGold(300);
      c.finish('NOBLE_INNOCENT', { TrialResult: t('trial.result.nobleInnocent') });
    }
  } else {
    if (guilty) {
      run.addCard('doubt');
      // Two card rewards (3 options each) offered as a reward set after the event.
      const sets: string[][] = [];
      for (let i = 0; i < 2; i++) {
        sets.push(run.rollCardRewardPublic('regular', run.playerRng.rewards).map((d: any) => d.id));
      }
      c.data.rewardCardRewardSets = sets;
      c.finish('NONDESCRIPT_GUILTY', { TrialResult: t('trial.result.nondescriptGuilty') });
    } else {
      run.addCard('doubt');
      const picks = await run.pickDeckCards('transform', 2, (x: any) => isTransformable(run, x));
      for (const card of picks) run.transformCardInDeck(card, c.rng);
      c.finish('NONDESCRIPT_INNOCENT', { TrialResult: t('trial.result.nondescriptInnocent') });
    }
  }
}

// ---------------------------------------------------------------------------
// MUSEUM_OF_TORTURE — the curator offers a torture relic (lose 10 Max HP to walk away, or take it + a random Curse)
// No official v0.111.1 texts: local fallback pages (eventPage.MUSEUM_OF_TORTURE.*).
// ---------------------------------------------------------------------------

const MUSEUM_RELICS = ['obsidian_vice', 'thumbscrew', 'tormentous_collar'];

registerEvent({
  id: 'MUSEUM_OF_TORTURE',
  pools: ['shared'],
  isAllowed(run) {
    return run.actIndex === 1;
  },
  calculateVars(ctx) {
    ctx.vars.Relic = '';
    ctx.vars.MaxHpLoss = 10;
    ctx.vars.CurseCount = 1;
  },
  options(ctx) {
    const phase = ctx.data.phase as string | undefined;
    const offer = ctx.data.offer as string;
    if (!phase) {
      return [
        {
          key: 'CONTINUE',
          run(c: EventCtx) {
            const picked = c.rng.nextItem(MUSEUM_RELICS) ?? 'obsidian_vice';
            c.data.offer = picked;
            c.data.phase = 'offer';
            c.show('OFFER', { Relic: relicName(picked) });
          },
        },
      ];
    }
    return [
      {
        key: 'TAKE',
        run: async (c: EventCtx) => {
          await c.run.obtainRelic(offer);
          const cursePool = allCards().filter((d) => d.type === 'Curse' && d.rarity === 'Curse' && !d.multiplayerOnly).map((d) => d.id);
          const curse = c.run.playerRng.nonCombatGeneration.nextItem(cursePool);
          if (curse) c.run.addCard(curse);
          c.finish('TAKE', { Relic: relicName(offer) });
        },
      },
      {
        key: 'BREAK_OUT',
        run(c: EventCtx) {
          c.run.loseMaxHp(10);
          c.finish('BREAK_OUT');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// WATERFALL_OF_OBVIOUS_SECRETS — be nice (Dingy Dagger), beat it up (relic + 2 Guilty), or negotiate (70 gold -> Rare card)
// No official v0.111.1 texts: local fallback pages (eventPage.WATERFALL_OF_OBVIOUS_SECRETS.*).
// ---------------------------------------------------------------------------

registerEvent({
  id: 'WATERFALL_OF_OBVIOUS_SECRETS',
  pools: ['shared'],
  options(ctx) {
    const phase = ctx.data.phase as string | undefined;
    if (!phase) {
      return [
        {
          key: 'ENTER',
          run(c: EventCtx) {
            c.data.phase = 'approach';
            c.show('APPROACH');
          },
        },
      ];
    }
    const gold = ctx.run.player.gold as number;
    return [
      {
        key: 'BE_NICE',
        run(c: EventCtx) {
          c.run.addCard('dingy_dagger');
          c.finish('BE_NICE');
        },
      },
      {
        key: 'BEAT_UP',
        run: async (c: EventCtx) => {
          const relic = c.run.pullNextRelic(c.rng);
          if (relic) await c.run.obtainRelic(relic);
          c.run.addCard('guilty');
          c.run.addCard('guilty');
          c.finish('BEAT_UP');
        },
      },
      gold >= 70
        ? {
            key: 'NEGOTIATE',
            run(c: EventCtx) {
              c.run.loseGold(70);
              const pool = allRewardCardIds().filter((id) => getCardDef(id).rarity === 'Rare' && getCardDef(id).type !== 'Power' && getCardDef(id).type !== 'Status' && getCardDef(id).type !== 'Curse');
              const card = c.rng.nextItem(pool);
              if (card) c.run.addCard(card);
              c.finish('NEGOTIATE');
            },
          }
        : { key: 'NEGOTIATE_LOCKED', locked: true },
    ];
  },
});

// ---------------------------------------------------------------------------
// WAR_HISTORIAN_REPY — unlock the cage (History Course) or the chest (2 potions + 2 relics) with a Lantern Key
// ---------------------------------------------------------------------------

registerEvent({
  id: 'WAR_HISTORIAN_REPY',
  pools: [],
  isAllowed() {
    return false;
  },
  options(ctx) {
    const second = ctx.data.second as boolean;
    const cage = (ctx.data.cage as boolean) ?? true;
    const opts: EventOptionDef[] = [];
    if (second) {
      // Second unlock: only the other side remains.
      const key = cage ? 'UNLOCK_CAGE' : 'UNLOCK_CHEST';
      opts.push({ key, textPage: cage ? 'EXTRA_UNLOCK_CAGE' : 'EXTRA_UNLOCK_CHEST', run: (c) => unlockRepy(c, cage, true) });
      return opts;
    }
    opts.push({ key: 'UNLOCK_CAGE', run: (c) => unlockRepy(c, true, false) });
    opts.push({ key: 'UNLOCK_CHEST', run: (c) => unlockRepy(c, false, false) });
    return opts;
  },
});

async function unlockRepy(c: EventCtx, cage: boolean, second: boolean): Promise<void> {
  const run = c.run;
  const keys = run.player.deck.filter((x: any) => x.defId === 'lantern_key');
  const consume = second ? keys : keys.slice(0, 1);
  for (const key of consume) run.removeCardFromDeck(key);
  if (cage) {
    run.freedRepy = true;
    await run.obtainRelic('history_course');
  } else {
    const potions: string[] = [];
    for (let i = 0; i < 2; i++) {
      const p = run.rollPotionReward();
      if (p) potions.push(p);
    }
    const relics: string[] = [];
    for (let i = 0; i < 2; i++) {
      const r = run.pullNextRelic(c.rng);
      if (r) relics.push(r);
    }
    c.data.rewardPotions = potions;
    c.data.rewardRelics = relics;
  }
  const remaining = run.player.deck.some((x: any) => x.defId === 'lantern_key');
  if (!second && remaining) {
    c.data.second = true;
    c.data.cage = cage;
    c.refresh();
    return;
  }
  c.finish(cage ? 'UNLOCK_CAGE' : 'UNLOCK_CHEST');
}

// ---------------------------------------------------------------------------
// WELCOME_TO_WONGOS — bargain bin (100), featured item (200), mystery box (300: 3 relics after 5 combats), leave
// ---------------------------------------------------------------------------

const WONGO_BADGE_THRESHOLD = 2000;

registerEvent({
  id: 'WELCOME_TO_WONGOS',
  pools: ['shared'],
  isAllowed(run) {
    return run.actIndex === 1 && run.player.gold >= 100;
  },
  calculateVars(ctx) {
    const featured = ctx.run.pullNextRelic(ctx.rng);
    ctx.data.featured = featured;
    ctx.vars.BargainBinCost = 100;
    ctx.vars.FeaturedItemCost = 200;
    ctx.vars.RandomRelic = featured ? relicName(featured) : '';
    ctx.vars.MysteryBoxCost = 300;
    ctx.vars.MysteryBoxRelicCount = 3;
    ctx.vars.MysteryBoxCombatCount = 5;
    ctx.vars.WongoPointAmount = 0;
    ctx.vars.RemainingWongoPointAmount = 0;
    ctx.vars.TotalWongoBadgeAmount = 0;
  },
  options(ctx) {
    const gold = ctx.run.player.gold as number;
    const award = (points: number) => (c: EventCtx) => {
      const run = c.run;
      const total = run.wongoPointsEarned + points;
      run.wongoPointsEarned = total;
      const page = total % WONGO_BADGE_THRESHOLD >= 2000 ? 'AFTER_BUY_RECEIVE_BADGE' : 'AFTER_BUY';
      if (page === 'AFTER_BUY_RECEIVE_BADGE') {
        run.wongoBadges++;
        run.addRelic('wongo_customer_appreciation_badge');
      }
      const shown = total % WONGO_BADGE_THRESHOLD;
      c.finish(page, {
        WongoPointAmount: shown,
        RemainingWongoPointAmount: Math.max(0, WONGO_BADGE_THRESHOLD - shown),
        TotalWongoBadgeAmount: run.wongoBadges,
      });
    };
    return [
      gold >= 100
        ? {
            key: 'BARGAIN_BIN',
            run: async (c: EventCtx) => {
              c.run.loseGold(100);
              const relic = c.run.pullNextRelic(c.rng);
              if (relic) await c.run.obtainRelic(relic);
              award(32)(c);
            },
          }
        : { key: 'BARGAIN_BIN_LOCKED', locked: true },
      gold >= 200 && ctx.data.featured
        ? {
            key: 'FEATURED_ITEM',
            run: async (c: EventCtx) => {
              c.run.loseGold(200);
              await c.run.obtainRelic(ctx.data.featured as string);
              award(16)(c);
            },
          }
        : { key: 'FEATURED_ITEM_LOCKED', locked: true },
      gold >= 300
        ? {
            key: 'MYSTERY_BOX',
            run: async (c: EventCtx) => {
              c.run.loseGold(300);
              await c.run.obtainRelic('wongos_mystery_ticket');
              award(8)(c);
            },
          }
        : { key: 'MYSTERY_BOX_LOCKED', locked: true },
      {
        key: 'LEAVE',
        run: (c: EventCtx) => {
          const upgraded = c.run.player.deck.filter((x: any) => x.upgraded);
          const card: any = c.rng.nextItem(upgraded);
          if (card) c.run.downgradeDeckCard(card);
          c.finish('LEAVE');
        },
      },
    ];
  },
});

// ---------------------------------------------------------------------------
// TINKER_TIME — choose card type + rider: adds a configured Mad Science to the deck
// ---------------------------------------------------------------------------

const TINKER_TYPES = ['ATTACK', 'SKILL', 'POWER'];
const TINKER_RIDERS: Record<string, string[]> = {
  ATTACK: ['SAPPING', 'VIOLENCE', 'CHOKING'],
  SKILL: ['ENERGIZED', 'WISDOM', 'CHAOS'],
  POWER: ['EXPERTISE', 'CURIOUS', 'IMPROVEMENT'],
};
const TINKER_RIDER_VARS: Record<string, Record<string, number>> = {
  SAPPING: { SappingWeak: 2, SappingVulnerable: 2 },
  VIOLENCE: { AdditionalHits: 2 },
  CHOKING: { ChokingDamage: 6 },
  ENERGIZED: { EnergizedEnergy: 2 },
  WISDOM: { WisdomCards: 3 },
  CHAOS: { GeneratedCardCount: 1, ThisTurnCost: 0 },
  EXPERTISE: { ExpertiseStrength: 2, ExpertiseDexterity: 2 },
  CURIOUS: { CuriousReduction: 1 },
  IMPROVEMENT: { UpgradeCount: 1 },
};

registerEvent({
  id: 'TINKER_TIME',
  pools: ['shared'],
  calculateVars(ctx) {
    ctx.vars.ChokingDamage = 6;
    ctx.vars.CuriousReduction = 1;
    ctx.vars.ExpertiseStrength = 2;
    ctx.vars.ExpertiseDexterity = 2;
    ctx.vars.SappingWeak = 2;
    ctx.vars.SappingVulnerable = 2;
    ctx.vars.WisdomCards = 3;
    ctx.vars.AdditionalHits = 2;
    ctx.vars.EnergizedEnergy = 2;
    ctx.vars.GeneratedCardCount = 1;
    ctx.vars.ThisTurnCost = 0;
    ctx.vars.UpgradeCount = 1;
  },
  options(ctx) {
    const phase = ctx.data.phase as string | undefined;
    if (!phase) {
      return [
        {
          key: 'CHOOSE_CARD_TYPE',
          run: (c: EventCtx) => {
            c.data.phase = 'type';
            c.data.choices = takeTwo(TINKER_TYPES, c.rng);
            c.show('CHOOSE_CARD_TYPE');
          },
        },
      ];
    }
    void ctx;
    if (phase === 'type') {
      const choices = (ctx.data.choices as string[]) ?? [];
      return choices.map((typeKey) => ({
        key: typeKey,
        run: (c: EventCtx) => {
          const type = typeKey.charAt(0) + typeKey.slice(1).toLowerCase();
          c.data.phase = 'rider';
          c.data.madType = type;
          c.data.choices = takeTwo(TINKER_RIDERS[typeKey]!, c.rng);
          c.scene.data.optionMeta = (c.data.choices as string[]).map((r) => ({
            vars: { ...TINKER_RIDER_VARS[r] ?? {} },
          }));
          c.show('CHOOSE_RIDER');
        },
      }));
    }
    const choices = (ctx.data.choices as string[]) ?? [];
    return choices.map((riderKey) => ({
      key: riderKey,
      run: (c: EventCtx) => {
        const run = c.run;
        run.addCard('mad_science');
        const card = run.player.deck[run.player.deck.length - 1]!;
        card.madType = c.data.madType as 'Attack' | 'Skill' | 'Power';
        card.madRider = riderKey.charAt(0) + riderKey.slice(1).toLowerCase();
        c.finish('DONE');
      },
    }));
  },
});

/** TakeRandom(2, rng): unstable shuffle then take 2. */
function takeTwo<T>(source: T[], rng: Rng): T[] {
  const copy = [...source];
  unstableShuffle(copy, rng);
  return copy.slice(0, 2);
}

void cardHasTag;
