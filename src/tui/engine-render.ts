/**
 * Terminal renderer for the WASM-engine client: maps a live `Step` (engine JSON)
 * to an ANSI frame for xterm.js. Follows the layout language of the old TUI:
 * top status bar, room bar, a rounded main box, then message + input lines.
 */

import type { Step } from '../engine/client';
import { C, charWidth, Screen, displayWidth, truncate, wrapText, type Style } from './screen';
import type { EngineState, EngineView } from './engine-view';
import {
  cardCost,
  cardGlyph,
  cardTitle,
  cardTypeName,
  characterLabel,
  intentText,
  mapTypeName,
  looksLikeLocKey,
  powerListText,
  prettyLocKey,
  rarityName,
  ui,
  type IntentLike,
  type Locale,
  type PowerLike,
} from './engine-text';

interface Seg {
  text: string;
  st?: Style;
}

function hpColor(hp: number, max: number): string {
  const r = max > 0 ? hp / max : 0;
  return r > 0.5 ? C.hpHigh : r > 0.25 ? C.hpMid : C.hpLow;
}

function cardTypeColor(type: unknown): string {
  switch (String(type)) {
    case 'Attack':
      return C.orange;
    case 'Skill':
      return C.cyan;
    case 'Power':
      return C.purple;
    case 'Curse':
      return C.magenta;
    case 'Status':
      return C.gray;
    default:
      return C.fg;
  }
}

/** Tiny layout cursor inside the main box: wraps styled segments vertically. */
class Area {
  row = 0;

  constructor(
    readonly s: Screen,
    readonly x: number,
    readonly y: number,
    readonly w: number,
    readonly h: number,
  ) {}

  get right(): number {
    return this.x + this.w;
  }

  get remaining(): number {
    return this.h - this.row;
  }

  skip(n = 1): void {
    this.row += n;
  }

  /** Write styled segments, wrapping at the right edge (hard breaks for width). */
  segs(segs: Seg[], indent = 0): void {
    let cx = this.x + indent;
    let cy = this.y + this.row;
    if (cy >= this.y + this.h) return;
    let wrote = false;
    const newline = (): void => {
      this.row += 1;
      cy = this.y + this.row;
      cx = this.x + indent;
    };
    for (const seg of segs) {
      const st = seg.st ?? {};
      for (const ch of seg.text) {
        if (ch === '\n') {
          newline();
          if (cy >= this.y + this.h) return;
          continue;
        }
        const cp = ch.codePointAt(0)!;
        if (cp < 32) continue;
        const cw = charWidth(cp);
        if (cw === 0) {
          // combining mark: ignore in measuring, let put attach if possible
          continue;
        }
        if (cx + cw > this.right) {
          newline();
          if (cy >= this.y + this.h) return;
        }
        cx = this.s.put(cx, cy, ch, st, this.right);
        wrote = true;
      }
    }
    if (wrote || segs.length === 0) this.row += 1;
  }

  line(text: string, st: Style = {}, indent = 0): void {
    this.segs([{ text, st }], indent);
  }

  /** Wrapped paragraph (word-aware via wrapText). */
  wrap(text: string, st: Style = {}, indent = 0): void {
    const width = Math.max(4, this.w - indent);
    for (const ln of wrapText(text, width)) {
      this.line(ln, st, indent);
    }
  }

  blank(text = '', indent = 0): void {
    this.segs([{ text: text || ' ', st: { fg: C.fg } }], indent);
  }
}

function roomKind(step: Step, locale: Locale): string {
  switch (step.decision) {
    case 'combat_play':
      return ui(locale, 'room.combat');
    case 'map_select':
      return ui(locale, 'room.map');
    case 'card_reward':
      return ui(locale, 'room.reward');
    case 'event_choice':
      return ui(locale, 'room.event');
    case 'rest_site':
      return ui(locale, 'room.rest');
    case 'shop':
      return ui(locale, 'room.shop');
    case 'card_select':
      return ui(locale, 'room.pick');
    case 'bundle_select':
      return ui(locale, 'room.bundle');
    case 'rewards':
    case 'treasure':
      return ui(locale, 'room.rewards');
    case 'game_over':
      return ui(locale, 'room.over');
    default:
      return step.decision;
  }
}

function boxTitle(step: Step, locale: Locale): string {
  const s: EngineState = step.state ?? {};
  switch (step.decision) {
    case 'combat_play':
      return ui(locale, 'combat.round', { round: s.round ?? '?' });
    case 'map_select':
      return ui(locale, 'map.choose');
    case 'card_reward':
      return ui(locale, 'reward.subtitle');
    case 'event_choice': {
      const name = String(s.event_name ?? '').trim();
      if (!name) return ui(locale, 'room.relicReward');
      if (name === 'Treasure' || name === '宝箱') return ui(locale, 'room.rewards');
      return looksLikeLocKey(name) ? prettyLocKey(name) : name;
    }
    case 'rest_site':
    case 'shop':
      return '';
    case 'card_select': {
      const ctx = String(s.context ?? '');
      const key = `ctx.${ctx}`;
      const label = ui(locale, key);
      return label === key ? '' : label;
    }
    case 'bundle_select':
      return ui(locale, 'bundle.prompt');
    case 'rewards':
      return ui(locale, 'room.rewards');
    case 'game_over':
      return s.victory ? ui(locale, 'over.titleWin') : ui(locale, 'over.titleLose');
    default:
      return step.decision;
  }
}

function floorLabel(step: Step, locale: Locale): string {
  const s: EngineState = step.state ?? {};
  const floor = s.floor ?? 0;
  const actRaw = s.act_display_name ?? s.act_name ?? '';
  const act = looksLikeLocKey(String(actRaw)) ? prettyLocKey(String(actRaw)) : String(actRaw);
  const text = ui(locale, 'floor.label', { floor, act });
  return s.ascension ? `${text} · A${s.ascension}` : text;
}

// ---------------------------------------------------------------------------
// Chrome
// ---------------------------------------------------------------------------

function drawTopBar(s: Screen, view: EngineView): void {
  const y = 0;
  const bg = '#141210';
  for (let x = 0; x < s.cols; x++) s.setCell(x, y, ' ', { bg });
  let x = s.put(1, y, '⚔ ', { fg: C.gold, bg });
  x = s.put(x, y, ui(view.locale, 'app.title'), { fg: C.white, bold: true, bg }, s.cols - 2);
  const step = view.step;
  if (!step || view.phase !== 'run') return;
  const st: EngineState = step.state ?? {};
  const p = st.player ?? {};
  x = s.put(x, y, '  │  ', { fg: C.muted, bg });
  const hp = Number(p.hp ?? 0);
  const maxHp = Number(p.max_hp ?? 1);
  x = s.put(x, y, `♥ ${hp}/${maxHp}`, { fg: hpColor(hp, maxHp), bg, bold: true });
  if (typeof p.block === 'number' && p.block > 0) {
    x = s.put(x, y, `  ⛨ ${p.block}`, { fg: C.cyan, bg, bold: true });
  }
  x = s.put(x, y, `  ◈ ${p.gold ?? 0}`, { fg: C.gold, bg });
  if (typeof st.energy === 'number' && typeof st.max_energy === 'number') {
    x = s.put(x, y, `  ⚡ ${st.energy}/${st.max_energy}`, { fg: C.yellow, bg, bold: true });
  }
  if (p.display_name) {
    x = s.put(x, y, '  │  ', { fg: C.muted, bg });
    s.put(x, y, truncate(String(p.display_name), Math.max(0, s.cols - x - 1)), { fg: C.fg, bg }, s.cols - 1);
  }
}

function drawRoomBar(s: Screen, view: EngineView, title: string): void {
  if (!view.step) return;
  const y = 1;
  let x = s.put(1, y, '◆ ', { fg: C.gold, bold: true });
  s.put(x, y, truncate(title, Math.max(10, s.cols - 4)), { fg: C.white, bold: true });
  const right = floorLabel(view.step, view.locale);
  s.putRight(s.cols - 1, y, right, { fg: C.dim }, 20);
}

// ---------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------

function cardHeadSegs(
  card: any,
  locale: Locale,
  opts: { number?: number | string; numberColor?: string; extra?: string; extraStyle?: Style; desc?: boolean; descStyle?: Style } = {},
): Seg[] {
  const segs: Seg[] = [];
  if (opts.number !== undefined) {
    segs.push({ text: `${opts.number}. `, st: { fg: opts.numberColor ?? C.gold, bold: true } });
  }
  segs.push({ text: `${cardGlyph(card.type)} ${cardTitle(card)}`, st: { fg: cardTypeColor(card.type), bold: true } });
  segs.push({ text: ` (${cardCost(card)}) `, st: { fg: C.yellow } });
  segs.push({ text: cardTypeName(card, locale), st: { fg: C.dim } });
  const rar = rarityName(card, locale);
  if (rar) segs.push({ text: ` · ${rar}`, st: { fg: C.dim } });
  if (opts.extra) segs.push({ text: `  ${opts.extra}`, st: opts.extraStyle ?? { fg: C.dim } });
  return segs;
}

function cardOneLine(area: Area, card: any, locale: Locale, opts: { number?: number | string; numberColor?: string; dim?: boolean; extra?: string } = {}): void {
  const segs = cardHeadSegs(card, locale, { number: opts.number, numberColor: opts.numberColor, extra: opts.extra });
  const descStyle: Style = { fg: opts.dim ? C.muted : C.fg };
  segs.push({ text: ' — ', st: { fg: C.muted } });
  // truncate the description to what is left on this line so a hand stays one line per card
  const used = segs.reduce((n, sg) => n + displayWidth(sg.text), 0);
  const room = Math.max(4, area.w - 1 - used);
  const desc = String(card.description ?? '').replace(/\n/g, ' ');
  segs.push({ text: truncate(desc, room), st: descStyle });
  area.segs(segs);
}

function cardDetail(area: Area, card: any, locale: Locale, opts: { number?: number | string; dim?: boolean; extra?: string; indent?: number } = {}): void {
  const indent = opts.indent ?? 3;
  area.segs(cardHeadSegs(card, locale, { number: opts.number, extra: opts.extra }), 0);
  if (card.upgrade_preview?.description) {
    area.wrap(`→ ${String(card.upgrade_preview.description).replace(/\n/g, ' / ')}`, { fg: C.green }, indent);
  }
  if (card.description) {
    area.wrap(String(card.description), { fg: opts.dim ? C.muted : C.fg }, indent);
  }
}

function enemyLine(area: Area, e: any, pos: number, locale: Locale): void {
  const alive = (e.hp ?? 1) > 0;
  const segs: Seg[] = [];
  segs.push({ text: `[${pos + 1}] `, st: { fg: C.gold, bold: true } });
  segs.push({ text: String(e.display_name ?? e.name ?? '?'), st: { fg: alive ? C.white : C.dim, bold: true } });
  segs.push({ text: ` ${e.hp}/${e.max_hp}`, st: { fg: alive ? hpColor(Number(e.hp), Number(e.max_hp)) : C.dim, bold: true } });
  if (e.block) segs.push({ text: ` ⛨${e.block}`, st: { fg: C.cyan } });
  if (alive) {
    const intents = ((e.intents ?? []) as IntentLike[]).map((i) => intentText(i, locale)).join(' / ');
    if (intents) segs.push({ text: `  意图 ${intents}`, st: { fg: C.red } });
  }
  const powers = powerListText(e.powers as PowerLike[] | undefined, locale);
  if (powers) segs.push({ text: `  ${powers}`, st: { fg: C.purple } });
  area.segs(segs);
}

// ---------------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------------

function paintCombat(area: Area, step: Step, locale: Locale): void {
  const s: EngineState = step.state ?? {};
  const enemies: any[] = s.enemies ?? [];
  for (let i = 0; i < enemies.length; i++) enemyLine(area, enemies[i], i, locale);

  // divider between board and player
  area.line('─'.repeat(area.w), { fg: C.border });

  // player line
  const p = s.player ?? {};
  const hp = Number(p.hp ?? 0);
  const maxHp = Number(p.max_hp ?? 1);
  const playerSegs: Seg[] = [
    { text: `${String(p.display_name ?? characterLabel(locale, String(p.name ?? '')))} `, st: { fg: C.fg, bold: true } },
    { text: `♥ ${hp}/${maxHp}`, st: { fg: hpColor(hp, maxHp), bold: true } },
  ];
  if (p.block) playerSegs.push({ text: `  ⛨ ${p.block}`, st: { fg: C.cyan, bold: true } });
  if (typeof s.energy === 'number') playerSegs.push({ text: `  ⚡ ${s.energy}/${s.max_energy ?? s.energy}`, st: { fg: C.yellow, bold: true } });
  const ppowers = powerListText(s.player_powers as PowerLike[] | undefined, locale);
  if (ppowers) playerSegs.push({ text: `  ${ppowers}`, st: { fg: C.purple } });
  area.segs(playerSegs);

  const piles = ui(locale, 'combat.piles', {
    draw: s.draw_pile_count ?? 0,
    discard: s.discard_pile_count ?? 0,
    exhaust: s.exhaust_pile_count ?? 0,
  });
  const potions = (p.potions ?? []).filter(Boolean);
  const potionText = potions.length
    ? `  ·  🧪 ${potions.map((pt: any, i: number) => `${i + 1}.${pt.name}`).join(' ')}`
    : '';
  area.segs([{ text: piles, st: { fg: C.dim } }, { text: potionText, st: { fg: C.cyan } }]);

  const hand: any[] = s.hand ?? [];
  if (hand.length === 0) {
    area.line(ui(locale, 'combat.hand') + '：（空）', { fg: C.dim });
    return;
  }
  for (let i = 0; i < hand.length; i++) {
    const c = hand[i];
    const playable = c.can_play !== false;
    let extra = '';
    if (!playable) {
      const noEnergy = typeof c.cost === 'number' && typeof s.energy === 'number' && c.cost > s.energy;
      extra = `[${ui(locale, noEnergy ? 'combat.cannotAfford' : 'combat.unplayable')}]`;
    }
    cardOneLine(area, c, locale, { number: i + 1, numberColor: playable ? C.gold : C.muted, dim: !playable, extra });
  }
}

function genericOptions(area: Area, step: Step, locale: Locale, opts: { withDescription?: boolean } = {}): void {
  const s: EngineState = step.state ?? {};
  const options: any[] = s.options ?? [];
  const eventOptions: any[] = Array.isArray(s.event_options) ? s.event_options : [];
  if (options.length === 0) {
    if (eventOptions.length > 0) {
      for (let i = 0; i < eventOptions.length; i++) {
        const eo = eventOptions[i];
        const title = looksLikeLocKey(String(eo.title ?? '')) ? prettyLocKey(String(eo.title)) : String(eo.title ?? `#${eo.index}`);
        const locked = !!eo.is_locked;
        area.segs([
          { text: `${i + 1}. `, st: { fg: locked ? C.muted : C.gold, bold: true } },
          { text: title, st: { fg: locked ? C.dim : C.white, bold: true } },
          ...(locked ? [{ text: `  [${ui(locale, 'label.locked')}]`, st: { fg: C.dim } }] : []),
        ]);
        if (opts.withDescription && eo.description) area.wrap(String(eo.description), { fg: C.dim }, 4);
      }
    } else {
      area.line('（无可用选项）', { fg: C.dim });
    }
    return;
  }
  for (let i = 0; i < options.length; i++) {
    const o = options[i];
    let title = String(o.label ?? '').trim();
    if (!title) title = `#${i + 1}`;
    const enabled = o.enabled !== false;
    let desc = '';
    if (o.action === 'choose_option' && typeof o.args?.option_index === 'number') {
      const eo = eventOptions.find((e) => e.index === o.args.option_index);
      if (eo) {
        if (eo.title && !looksLikeLocKey(String(eo.title))) title = String(eo.title);
        if (eo.description) desc = String(eo.description);
        if (eo.is_locked) {
          // locked flag from the rich payload
        }
      }
    }
    if (looksLikeLocKey(title)) title = prettyLocKey(title);
    area.segs([
      { text: `${i + 1}. `, st: { fg: enabled ? C.gold : C.muted, bold: true } },
      { text: title, st: { fg: enabled ? C.white : C.dim, bold: true } },
      ...(enabled ? [] : [{ text: `  [${ui(locale, 'label.locked')}]`, st: { fg: C.dim } }]),
    ]);
    if (opts.withDescription && desc) area.wrap(desc, { fg: C.dim }, 4);
  }
}

function paintMap(area: Area, step: Step, locale: Locale): void {
  const s: EngineState = step.state ?? {};
  const options: any[] = (s.options ?? []).filter((o: any) => o.action === 'select_map_node');
  if (options.length > 0) {
    for (let i = 0; i < options.length; i++) {
      const o = options[i];
      const label = String(o.label ?? '').trim() || `${o.args?.col},${o.args?.row}`;
      area.segs([
        { text: `${i + 1}. `, st: { fg: C.gold, bold: true } },
        { text: label, st: { fg: C.white, bold: true } },
      ]);
    }
    return;
  }
  const choices: any[] = s.choices ?? [];
  for (let i = 0; i < choices.length; i++) {
    const c = choices[i];
    const label = `${mapTypeName(c.type, locale)} (${c.col},${c.row})`;
    area.segs([
      { text: `${i + 1}. `, st: { fg: C.gold, bold: true } },
      { text: label, st: { fg: C.white, bold: true } },
    ]);
  }
  if (choices.length === 0) area.line('（无路可走）', { fg: C.dim });
}

function paintCardReward(area: Area, step: Step, locale: Locale): void {
  const s: EngineState = step.state ?? {};
  const cards: any[] = s.cards ?? [];
  area.segs([{ text: ui(locale, 'reward.goldLine', { gold: s.player?.gold ?? 0 }), st: { fg: C.gold } }]);
  area.skip(1);
  for (let i = 0; i < cards.length; i++) {
    cardDetail(area, cards[i], locale, { number: i + 1 });
    area.skip(1);
  }
  if (cards.length === 0) area.line('（没有卡牌奖励）', { fg: C.dim });
}

function paintCardSelect(area: Area, step: Step, locale: Locale): void {
  const s: EngineState = step.state ?? {};
  const min = Number(s.min_select ?? 1);
  const max = Number(s.max_select ?? 1);
  const canSkip = s.can_skip === true || min === 0 || (s.options ?? []).some((o: any) => o.action === 'skip_select' && o.enabled !== false);
  const headSegs: Seg[] = [];
  if (max > 1 || min !== max) headSegs.push({ text: ui(locale, 'cardSelect.pickMany', { min, max }), st: { fg: C.yellow } });
  if (canSkip) headSegs.push({ text: `${headSegs.length ? '  ·  ' : ''}${ui(locale, 'cardSelect.skip').replace(/^ · /, '')}`, st: { fg: C.dim } });
  if (headSegs.length) {
    area.segs(headSegs);
    area.skip(1);
  }

  const enemies: any[] = s.enemies ?? [];
  if (Array.isArray(s.enemies) && enemies.length > 0) {
    const alive = enemies.filter((e) => (e.hp ?? 1) > 0);
    if (alive.length > 0) {
      area.skip(1);
      for (const e of enemies) {
        enemyLine(area, e, enemies.indexOf(e), locale);
      }
    }
  }
  area.skip(1);

  const cards: any[] = s.cards ?? [];
  for (let i = 0; i < cards.length; i++) {
    cardDetail(area, cards[i], locale, { number: i + 1 });
    area.skip(1);
  }
  if (cards.length === 0) area.line(ui(locale, 'msg.noMoreCards'), { fg: C.dim });
}

function paintEvent(area: Area, step: Step, locale: Locale): void {
  const s: EngineState = step.state ?? {};
  const desc = String(s.description ?? '').trim();
  if (desc) {
    area.wrap(desc, { fg: C.fg });
    area.skip(1);
  }
  genericOptions(area, step, locale, { withDescription: true });
}

function paintRest(area: Area, step: Step, locale: Locale): void {
  const s: EngineState = step.state ?? {};
  const p = s.player ?? {};
  area.line(ui(locale, 'rest.subtitle'), { fg: C.dim });
  area.line(ui(locale, 'rest.hp', { hp: p.hp ?? 0, max: p.max_hp ?? 0 }), { fg: C.gold });
  area.skip(1);
  genericOptions(area, step, locale, { withDescription: false });
}

function paintShop(area: Area, step: Step, locale: Locale): void {
  const s: EngineState = step.state ?? {};
  const options: any[] = s.options ?? [];
  const buyOpts = options.filter((o) => ['buy_card', 'buy_relic', 'buy_potion'].includes(String(o.action)));
  area.line(ui(locale, 'shop.gold', { gold: s.player?.gold ?? 0 }), { fg: C.gold, bold: true });
  area.skip(1);
  if (buyOpts.length === 0) {
    area.line('（没有买得起的商品）', { fg: C.dim });
    area.skip(1);
  }
  for (let i = 0; i < buyOpts.length; i++) {
    const o = buyOpts[i];
    const args = o.args ?? {};
    let detail: { kind: string; item: any } | null = null;
    if (o.action === 'buy_card') {
      const item = (s.cards ?? []).find((c: any) => c.index === args.card_index);
      if (item) detail = { kind: 'card', item };
    } else if (o.action === 'buy_relic') {
      const item = (s.relics ?? []).find((r: any) => r.index === args.relic_index);
      if (item) detail = { kind: 'relic', item };
    } else if (o.action === 'buy_potion') {
      const item = (s.potions ?? []).find((pt: any) => pt.index === args.potion_index);
      if (item) detail = { kind: 'potion', item };
    }
    area.segs([
      { text: `${i + 1}. `, st: { fg: C.gold, bold: true } },
      { text: String(o.label ?? ''), st: { fg: C.white, bold: true } },
    ]);
    if (detail?.kind === 'card') {
      const c = detail.item;
      const extraTags = [`${cardTypeName(c, locale)}`, `${ui(locale, 'label.cost', { n: c.card_cost ?? c.cost ?? '?' })}`];
      if (c.on_sale) extraTags.push(ui(locale, 'label.sale'));
      area.segs([{ text: `    ${cardGlyph(c.type)} ${extraTags.join(' · ')} — ${String(c.description ?? '').replace(/\n/g, ' ')}`, st: { fg: C.fg } }]);
    } else if (detail?.kind === 'relic') {
      area.segs([{ text: `    ✦ ${String(detail.item.description ?? '').replace(/\n/g, ' ')}`, st: { fg: C.purple } }]);
    } else if (detail?.kind === 'potion') {
      area.segs([{ text: `    🧪 ${String(detail.item.description ?? '').replace(/\n/g, ' ')}`, st: { fg: C.cyan } }]);
    }
  }
  area.skip(1);
  const removal = options.find((o) => o.action === 'remove_card');
  if (removal) {
    area.segs([
      { text: 'remove', st: { fg: C.yellow, bold: true } },
      { text: `  ${String(removal.label ?? '')}`, st: { fg: C.fg } },
    ]);
  }
  const leave = options.find((o) => o.action === 'leave_room' || o.action === 'proceed');
  if (leave) {
    area.segs([
      { text: 'leave', st: { fg: C.yellow, bold: true } },
      { text: `   ${String(leave.label ?? '')}`, st: { fg: C.dim } },
    ]);
  }
}

function paintBundle(area: Area, step: Step, locale: Locale): void {
  const s: EngineState = step.state ?? {};
  const bundles: any[] = s.bundles ?? [];
  if (bundles.length === 0) {
    area.line('（没有卡包）', { fg: C.dim });
    return;
  }
  for (let i = 0; i < bundles.length; i++) {
    const b = bundles[i];
    area.segs([
      { text: `${i + 1}. `, st: { fg: C.gold, bold: true } },
      { text: `${ui(locale, 'room.bundle')} ${i + 1}`, st: { fg: C.white, bold: true } },
    ]);
    const cards: any[] = b.cards ?? [];
    for (const c of cards) {
      area.segs([
        { text: `    ${cardGlyph(c.type)} ${cardTitle(c)} (${cardCost(c)}) `, st: { fg: C.fg } },
        { text: String(c.description ?? '').replace(/\n/g, ' '), st: { fg: C.dim } },
      ]);
    }
    area.skip(1);
  }
}

function paintGameOver(area: Area, step: Step, locale: Locale): void {
  const s: EngineState = step.state ?? {};
  const win = s.victory === true;
  const p = s.player ?? {};
  area.skip(1);
  area.segs([
    { text: win ? '👑 ' : '☠ ', st: { fg: win ? C.gold : C.red, bold: true } },
    { text: win ? ui(locale, 'room.victory') : ui(locale, 'room.gameOver'), st: { fg: win ? C.gold : C.red, bold: true } },
  ]);
  area.skip(1);
  area.segs([
    {
      text: `◈ ${p.gold ?? 0}   ♥ ${p.hp ?? 0}/${p.max_hp ?? 0}   🃏 ${(p.deck ?? []).length}`,
      st: { fg: C.fg },
    },
  ]);
}

function paintMain(area: Area, view: EngineView, step: Step): void {
  const locale = view.locale;
  switch (step.decision) {
    case 'combat_play':
      paintCombat(area, step, locale);
      break;
    case 'map_select':
      paintMap(area, step, locale);
      break;
    case 'card_reward':
      paintCardReward(area, step, locale);
      break;
    case 'card_select':
      paintCardSelect(area, step, locale);
      break;
    case 'event_choice':
      paintEvent(area, step, locale);
      break;
    case 'rest_site':
      paintRest(area, step, locale);
      break;
    case 'shop':
      paintShop(area, step, locale);
      break;
    case 'bundle_select':
      paintBundle(area, step, locale);
      break;
    case 'rewards':
    case 'treasure':
      genericOptions(area, step, locale, { withDescription: true });
      break;
    case 'game_over':
      paintGameOver(area, step, locale);
      break;
    default:
      genericOptions(area, step, locale, { withDescription: true });
      break;
  }
}

// ---------------------------------------------------------------------------
// Overlays
// ---------------------------------------------------------------------------

function paintOverlay(s: Screen, view: EngineView, y: number, h: number, titleOut: { title: string }): void {
  const locale = view.locale;
  const step = view.step!;
  const st: EngineState = step.state ?? {};
  const area = new Area(s, 2, y, s.cols - 4, h);
  const overlay = view.overlay!;

  if (overlay.kind === 'help') {
    titleOut.title = ui(locale, 'over.helpTitle');
    const lines = ui(locale, 'help.lines').split('\n');
    for (const ln of lines) {
      const isHeader = ln.length > 0 && !ln.startsWith(' ');
      area.line(ln, isHeader ? { fg: C.gold, bold: true } : { fg: C.fg });
    }
    return;
  }

  if (overlay.kind === 'deck') {
    const deck: any[] = st.player?.deck ?? [];
    titleOut.title = ui(locale, 'over.deckTitle', { n: deck.length });
    const lines: { segs: Seg[] }[] = [];
    for (let i = 0; i < deck.length; i++) {
      const c = deck[i];
      const segs = cardHeadSegs(c, locale, { number: i + 1 });
      segs.push({ text: ' — ', st: { fg: C.muted } });
      segs.push({ text: String(c.description ?? '').replace(/\n/g, ' '), st: { fg: C.fg } });
      lines.push({ segs });
    }
    const pageH = Math.max(1, h - 1);
    const pages = Math.max(1, Math.ceil(lines.length / pageH));
    const page = Math.min(Math.max(0, overlay.page), pages - 1);
    const slice = lines.slice(page * pageH, (page + 1) * pageH);
    for (const ln of slice) {
      // single-line truncate per entry
      let used = 0;
      const fit: Seg[] = [];
      for (const sg of ln.segs) {
        if (used >= area.w) break;
        const room = area.w - used;
        const text = truncate(sg.text, room);
        fit.push({ ...sg, text });
        used += displayWidth(text);
      }
      area.segs(fit);
    }
    area.row = h - 1;
    area.line(ui(locale, 'over.page', { page: page + 1, pages }), { fg: C.dim });
    return;
  }

  // relics
  const relics: any[] = st.player?.relics ?? [];
  titleOut.title = ui(locale, 'over.relicsTitle', { n: relics.length });
  const entries: string[] = relics.map((r) => `✦ ${r.name ?? r.id} — ${String(r.description ?? '').replace(/\n/g, ' ')}`);
  const wrapped: string[] = [];
  for (const entry of entries) wrapped.push(...wrapText(entry, area.w - 2));
  const pageH = Math.max(1, h - 1);
  const pages = Math.max(1, Math.ceil(wrapped.length / pageH));
  const page = Math.min(Math.max(0, overlay.page), pages - 1);
  for (const ln of wrapped.slice(page * pageH, (page + 1) * pageH)) {
    area.line(ln, { fg: C.fg });
  }
  area.row = h - 1;
  area.line(ui(locale, 'over.page', { page: page + 1, pages }), { fg: C.dim });
}

// ---------------------------------------------------------------------------
// Setup / loading
// ---------------------------------------------------------------------------

function paintSetup(area: Area, view: EngineView): void {
  const locale = view.locale;
  area.skip(1);
  area.line(ui(locale, 'setup.character'), { fg: C.dim });
  for (let i = 0; i < 5; i++) {
    // characters imported lazily to keep list order stable
    const names = [
      ['Ironclad', 'char.ironclad'],
      ['Silent', 'char.silent'],
      ['Defect', 'char.defect'],
      ['Regent', 'char.regent'],
      ['Necrobinder', 'char.necro'],
    ] as const;
    const [id, key] = names[i];
    const selected = view.setup.character.toLowerCase() === id.toLowerCase();
    area.segs([
      { text: ` ${i + 1}. `, st: { fg: selected ? C.gold : C.muted, bold: selected } },
      { text: `${selected ? '▸ ' : '  '}${ui(locale, key)}`, st: { fg: selected ? C.gold : C.fg, bold: selected } },
      { text: `  (${id})`, st: { fg: C.dim } },
    ]);
  }
  area.skip(1);
  area.segs([
    { text: `${ui(locale, 'setup.seed')}：`, st: { fg: C.dim } },
    { text: view.setup.seed, st: { fg: C.white, bold: true } },
  ]);
  area.segs([
    { text: `${ui(locale, 'setup.ascension')}：`, st: { fg: C.dim } },
    { text: String(view.setup.ascension), st: { fg: C.white, bold: true } },
  ]);
  area.skip(1);
  area.line(ui(locale, 'setup.start'), { fg: C.green });
  area.line(ui(locale, 'setup.hint'), { fg: C.dim });
}

function paintRun(area: Area, view: EngineView, step: Step): void {
  if (view.overlay) return; // overlay painted separately over the box
  paintMain(area, view, step);
}

// ---------------------------------------------------------------------------
// Message / hint line
// ---------------------------------------------------------------------------

function targetList(step: Step): string {
  const s: EngineState = step.state ?? {};
  const enemies: any[] = (s.enemies ?? []).filter((e: any) => (e.hp ?? 1) > 0);
  return enemies.map((e, i) => `${i + 1}=${e.display_name ?? e.name}`).join('  ');
}

function hintFor(view: EngineView): string {
  const locale = view.locale;
  const step = view.step;
  if (view.phase !== 'run' || !step) return '';
  if (view.pending) {
    const targets = targetList(step);
    if (!targets) return ui(locale, 'msg.noTarget');
    return ui(locale, view.pending.kind === 'target' ? 'combat.targetPrompt' : 'combat.potionTargetPrompt', { targets });
  }
  const s: EngineState = step.state ?? {};
  switch (step.decision) {
    case 'combat_play':
      return ui(locale, 'combat.hint');
    case 'map_select':
      return ui(locale, 'map.hint');
    case 'card_reward':
      return ui(locale, 'reward.hint', { skip: s.can_skip === false ? '' : ui(locale, 'reward.skipAllowed') });
    case 'event_choice':
      return ui(locale, 'event.hint');
    case 'rest_site':
      return ui(locale, 'rest.hint');
    case 'shop':
      return ui(locale, 'shop.hint');
    case 'card_select': {
      const min = Number(s.min_select ?? 1);
      const canSkip = s.can_skip === true || min === 0 || (s.options ?? []).some((o: any) => o.action === 'skip_select' && o.enabled !== false);
      return ui(locale, 'cardSelect.hint', { skip: canSkip ? ui(locale, 'cardSelect.skip') : '' });
    }
    case 'bundle_select':
      return ui(locale, 'bundle.hint');
    case 'game_over':
      return ui(locale, 'gameOver.hint');
    default:
      return ui(locale, 'generic.hint');
  }
}

// ---------------------------------------------------------------------------
// Frame assembly
// ---------------------------------------------------------------------------

export function renderEngineFrame(view: EngineView, cols: number, rows: number): Screen {
  const s = new Screen(Math.max(40, cols), Math.max(16, rows));
  s.clear({ fg: C.fg, bg: C.black });
  const msgY = s.rows - 2;
  const inputY = s.rows - 1;

  if (view.phase === 'run' && view.step) {
    const step = view.step;
    let title = boxTitle(step, view.locale);
    drawTopBar(s, view);

    if (view.overlay) {
      const y = 2;
      const h = s.rows - 4;
      const overlayTitle = { title: '' };
      // draw the box after computing the overlay title
      const inner = new Area(s, 2, y + 1, s.cols - 4, h - 2);
      // paintOverlay writes directly; first compute its title by peeking
      s.box(0, y, s.cols, h, '', { fg: C.border }, { fg: C.gold, bold: true });
      paintOverlay(s, view, y + 1, h - 2, overlayTitle);
      // Repaint the box border with title (title cells overwrite the top border)
      s.box(0, y, s.cols, h, truncate(overlayTitle.title, Math.max(4, s.cols - 8)), { fg: C.border }, { fg: C.gold, bold: true });
      void inner;
      drawRoomBar(s, view, roomKind(step, view.locale));
    } else {
      s.box(0, 2, s.cols, s.rows - 4, truncate(title, Math.max(4, s.cols - 8)), { fg: C.border }, { fg: C.gold, bold: true });
      drawRoomBar(s, view, roomKind(step, view.locale));
      const area = new Area(s, 2, 3, s.cols - 4, s.rows - 6);
      paintRun(area, view, step);
    }
  } else {
    drawTopBar(s, view);
    const y = 2;
    const h = s.rows - 4;
    if (view.phase === 'setup') {
      s.box(0, y, s.cols, h, ui(view.locale, 'setup.title'), { fg: C.border }, { fg: C.gold, bold: true });
      paintSetup(new Area(s, 2, y + 1, s.cols - 4, h - 2), view);
    } else if (view.phase === 'error') {
      s.box(0, y, s.cols, h, 'Error', { fg: C.border }, { fg: C.red, bold: true });
      new Area(s, 2, y + 1, s.cols - 4, h - 2).wrap(view.fatalError, { fg: C.red });
    } else {
      s.box(0, y, s.cols, h, '', { fg: C.border });
      new Area(s, 2, y + 1, s.cols - 4, h - 2).line(ui(view.locale, 'boot.loading'), { fg: C.yellow });
    }
  }

  // message line
  const msgColor = view.tone === 'error' ? C.red : view.tone === 'success' ? C.green : C.cyan;
  if (view.message) {
    s.put(1, msgY, truncate(view.message, s.cols - 2), { fg: msgColor, bold: view.tone === 'error' });
  } else if (view.notice && view.phase === 'run') {
    s.put(1, msgY, truncate(view.notice, s.cols - 2), { fg: C.green });
  } else {
    s.put(1, msgY, truncate(hintFor(view), s.cols - 2), { fg: C.dim });
  }

  // input line
  s.put(0, inputY, '❯ ', { fg: C.gold, bold: true });
  const ix = s.put(2, inputY, view.input, { fg: C.white, bold: true }, s.cols - 1);
  view.cursorX = Math.min(s.cols - 1, ix) + 1;
  view.cursorY = inputY + 1;
  return s;
}

/** Render the full frame to an ANSI string ready for xterm.write(). */
export function renderEngine(view: EngineView, cols: number, rows: number): string {
  return renderEngineFrame(view, cols, rows).toAnsi(C.black);
}
