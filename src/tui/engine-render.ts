/**
 * Terminal renderer for the WASM-engine client: maps a live `Step` (engine JSON)
 * to an ANSI frame for xterm.js. Follows the layout language of the old TUI:
 * top status bar, room bar, a rounded main box, then message + input lines.
 */

import type { Step } from '../engine/client';
import { C, charWidth, Screen, displayWidth, truncate, wrapText, type Style } from './screen';
import type { ClickAction, EngineState, EngineView, SaveSummary } from './engine-view';
import {
  cardCost,
  cardGlyph,
  cardTitle,
  cardTypeName,
  characterLabel,
  enchantmentName,
  enchantmentNote,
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
  /** When set, the cells covered by this segment become a click target. */
  hit?: ClickAction;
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
    // Hit region being collected for the current segment (split across wrapped lines).
    let hit: { action: ClickAction; x0: number; y: number; x1: number } | null = null;
    const flushHit = (): void => {
      if (!hit) return;
      this.s.addHit({ x: hit.x0, y: hit.y, w: Math.max(1, hit.x1 - hit.x0), h: 1, action: hit.action });
      hit = null;
    };
    const newline = (): void => {
      flushHit();
      this.row += 1;
      cy = this.y + this.row;
      cx = this.x + indent;
    };
    for (const seg of segs) {
      const st = seg.st ?? {};
      if (seg.hit) hit = { action: seg.hit, x0: cx, y: cy, x1: cx };
      for (const ch of seg.text) {
        if (ch === '\n') {
          newline();
          if (cy >= this.y + this.h) return;
          if (seg.hit) hit = { action: seg.hit, x0: cx, y: cy, x1: cx };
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
          if (seg.hit) hit = { action: seg.hit, x0: cx, y: cy, x1: cx };
        }
        cx = this.s.put(cx, cy, ch, st, this.right);
        if (hit) hit.x1 = cx;
        wrote = true;
      }
      flushHit();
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

  /** Register a click region covering the rows drawn since `startRow` (relative to this area). */
  hitRows(startRow: number, endRow: number, action: ClickAction, x = this.x, w = this.w): void {
    const y0 = this.y + startRow;
    const y1 = this.y + Math.max(startRow + 1, endRow);
    this.s.addHit({ x, y: y0, w, h: y1 - y0, action });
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

/** Narrow portrait phones: compress chrome and prefer readable stacked cards. */
function isCompactChrome(s: Screen): boolean {
  return s.cols < 72;
}

function drawTopBar(s: Screen, view: EngineView): void {
  const y = 0;
  const bg = '#141210';
  for (let x = 0; x < s.cols; x++) s.setCell(x, y, ' ', { bg });
  const compact = isCompactChrome(s);
  let x = s.put(1, y, '⚔ ', { fg: C.gold, bg });
  if (!compact) {
    x = s.put(x, y, ui(view.locale, 'app.title'), { fg: C.white, bold: true, bg }, s.cols - 2);
  }
  const step = view.step;
  if (!step || view.phase !== 'run') return;
  const st: EngineState = step.state ?? {};
  const p = st.player ?? {};
  const sep = compact ? ' ' : '  ';
  const segs: Seg[] = [];
  const hp = Number(p.hp ?? 0);
  const maxHp = Number(p.max_hp ?? 1);
  segs.push({ text: `♥ ${hp}/${maxHp}`, st: { fg: hpColor(hp, maxHp), bg, bold: true } });
  if (typeof p.block === 'number' && p.block > 0) {
    segs.push({ text: `${sep}⛨ ${p.block}`, st: { fg: C.cyan, bg, bold: true } });
  }
  segs.push({ text: `${sep}◈ ${p.gold ?? 0}`, st: { fg: C.gold, bg } });
  if (typeof st.energy === 'number' && typeof st.max_energy === 'number') {
    segs.push({ text: `${sep}⚡ ${st.energy}/${st.max_energy}`, st: { fg: C.yellow, bg, bold: true } });
  }
  if (typeof st.stars === 'number' && (st.stars > 0 || String(p.name ?? '') === 'Regent')) {
    segs.push({ text: `${sep}★ ${st.stars}`, st: { fg: C.gold, bg, bold: true } });
  }
  if (compact) {
    // No app title / player name on narrow screens: fit the vital stats.
    const guide = x;
    const fits = segs.every((sg, i) => {
      void i;
      return guide + segs.reduce((n, q) => n + displayWidth(q.text), 0) <= s.cols - 1;
    });
    for (const sg of segs) {
      const room = s.cols - 1 - x;
      if (room <= 0) break;
      x = s.put(x, y, fits ? sg.text : truncate(sg.text, room), sg.st, s.cols - 1);
    }
    return;
  }
  x = s.put(x, y, '  │  ', { fg: C.muted, bg });
  for (const sg of segs) x = s.put(x, y, sg.text, sg.st, s.cols - 1);
  if (p.display_name) {
    x = s.put(x, y, '  │  ', { fg: C.muted, bg });
    s.put(x, y, truncate(String(p.display_name), Math.max(0, s.cols - x - 1)), { fg: C.fg, bg }, s.cols - 1);
  }
}

function canSkipStep(step: Step): boolean {
  const s: EngineState = step.state ?? {};
  if (step.decision === 'card_reward') return s.can_skip !== false;
  if (step.decision === 'card_select') {
    const min = Number(s.min_select ?? 1);
    return s.can_skip === true || min === 0 || (s.options ?? []).some((o: any) => o.action === 'skip_select' && o.enabled !== false);
  }
  return false;
}

function roomButtons(view: EngineView): { label: string; action: ClickAction; bold?: boolean }[] {
  const locale = view.locale;
  const step = view.step;
  if (!step) return [];
  const out: { label: string; action: ClickAction; bold?: boolean }[] = [];
  if (step.decision === 'combat_play') {
    if (view.pending) out.push({ label: ui(locale, 'btn.cancel'), action: { kind: 'cancel' } });
    else out.push({ label: ui(locale, 'btn.endTurn'), action: { kind: 'command', cmd: 'end' }, bold: true });
  }
  if ((step.decision === 'card_reward' || step.decision === 'card_select') && canSkipStep(step)) {
    out.push({ label: ui(locale, 'btn.skip'), action: { kind: 'command', cmd: 'skip' } });
  }
  if (step.decision === 'game_over') {
    out.push({ label: ui(locale, 'btn.newRun'), action: { kind: 'command', cmd: 'new' } });
  }
  const chip = (kind: 'map' | 'deck' | 'relics' | 'log' | 'help', key: string) => ({
    label: ui(locale, key),
    action: { kind: 'toggleOverlay', overlay: kind } as ClickAction,
    bold: view.overlay?.kind === kind,
  });
  out.push(
    chip('map', 'bar.map'),
    chip('deck', 'bar.deck'),
    chip('relics', 'bar.relics'),
    chip('log', 'bar.log'),
    chip('help', 'bar.help'),
  );
  out.push({ label: ui(locale, 'bar.home'), action: { kind: 'command', cmd: 'home' } });
  return out;
}

function drawRoomBar(s: Screen, view: EngineView, title: string, rightEdge: number = s.cols - 1): void {
  if (!view.step) return;
  const y = 1;
  const compact = isCompactChrome(s);
  const right = floorLabel(view.step, view.locale);
  const rightW = displayWidth(right);
  const floorX = compact ? Math.max(6, rightEdge - rightW) : Math.max(20, rightEdge - rightW);
  const buttons = compact ? [] : roomButtons(view);
  const place = (gap: number): { x: number; w: number; label: string; action: ClickAction; bold?: boolean }[] => {
    const out: { x: number; w: number; label: string; action: ClickAction; bold?: boolean }[] = [];
    let cursor = floorX - 2;
    for (let i = buttons.length - 1; i >= 0; i--) {
      const b = buttons[i]!;
      const w = displayWidth(b.label) + 2;
      const x = cursor - w + 1;
      if (x < 8) break;
      out.unshift({ x, w, ...b });
      cursor = x - gap;
    }
    return out;
  };
  let placed = place(2);
  if (placed.length < buttons.length) {
    const tight = place(1);
    if (tight.length > placed.length) placed = tight;
  }
  const limit = placed.length ? placed[0]!.x - 2 : floorX - 2;
  let x = s.put(1, y, '◆ ', { fg: C.gold, bold: true });
  const titleRoom = Math.max(0, limit - x);
  if (titleRoom > 0) s.put(x, y, truncate(title, titleRoom), { fg: C.white, bold: true }, x + titleRoom);
  s.put(floorX, y, truncate(right, Math.max(0, rightEdge - floorX)), { fg: C.dim }, rightEdge);
  for (const p of placed) {
    s.put(p.x, y, '[', { fg: C.muted }, p.x + p.w - 1);
    s.put(p.x + 1, y, p.label, { fg: C.gold, bold: !!p.bold }, p.x + p.w - 1);
    s.put(p.x + p.w - 1, y, ']', { fg: C.muted }, p.x + p.w);
    s.addHit({ x: p.x, y, w: p.w, h: 1, action: p.action });
  }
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
  const ench = enchantmentName(card, locale);
  if (ench) segs.push({ text: ` ✦${ench}`, st: { fg: C.purple, bold: true } });
  if (opts.extra) segs.push({ text: `  ${opts.extra}`, st: opts.extraStyle ?? { fg: C.dim } });
  return segs;
}

/** Replace printed damage numbers inside a card's description with the live value. */
function replaceDamageNumber(text: string, value: number): string {
  let out = text.replace(/(造成\s*)(\d+)(\s*点\s*伤害)/g, (_m, a: string, _n: string, c: string) => `${a}${value}${c}`);
  out = out.replace(/(\b(?:Deal|Deals)\s+)(\d+)(\s+damage\b)/gi, (_m, a: string, _n: string, c: string) => `${a}${value}${c}`);
  return out;
}

/** Replace printed block numbers inside a card's description with the live value. */
function replaceBlockNumber(text: string, value: number): string {
  let out = text.replace(/(获得\s*)(\d+)(\s*点\s*格挡)/g, (_m, a: string, _n: string, c: string) => `${a}${value}${c}`);
  out = out.replace(/(\b(?:Gain|Gains)\s+)(\d+)(\s+Block\b)/gi, (_m, a: string, _n: string, c: string) => `${a}${value}${c}`);
  return out;
}

/**
 * Card copy whose description reflects the engine's live numeric previews:
 * `damage_preview` (per living enemy, folded through Strength / Weak /
 * Vulnerable / …) and `block_preview` (Dexterity / Frail / calculated block).
 */
function liveCard(card: any, state: EngineState | undefined, locale: Locale): any {
  if (!card || typeof card !== 'object') return card;
  const orig = String(card.description ?? '');
  if (!orig) return card;
  let desc = orig;
  let changed = false;

  const dp = card.damage_preview;
  if (dp && typeof dp === 'object') {
    const enemies: any[] = Array.isArray(state?.enemies) ? state!.enemies : [];
    const entries: { value: number; label: number }[] = [];
    for (const [k, raw] of Object.entries(dp as Record<string, unknown>)) {
      const value = Number(raw);
      if (!Number.isFinite(value)) continue;
      const key = Number(k);
      const pos = enemies.findIndex((e) => Number(e?.index) === key);
      entries.push({ value, label: (pos >= 0 ? pos : key) + 1 });
    }
    if (entries.length > 0) {
      const distinct = [...new Set(entries.map((e) => e.value))];
      if (distinct.length === 1) {
        const next = replaceDamageNumber(desc, distinct[0]!);
        if (next !== desc) {
          desc = next;
          changed = true;
        }
      } else {
        const list = entries.map((e) => `[${e.label}] ${e.value}`).join(' · ');
        desc = `${desc.replace(/\n/g, ' ')} ${ui(locale, 'combat.damageByTarget', { list })}`;
        changed = true;
      }
    }
  }
  if (typeof card.block_preview === 'number' && Number.isFinite(card.block_preview)) {
    const next = replaceBlockNumber(desc, card.block_preview);
    if (next !== desc) {
      desc = next;
      changed = true;
    }
  }
  return changed ? { ...card, description: desc } : card;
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
  const enchNote = enchantmentNote(card, locale);
  if (enchNote) area.wrap(enchNote, { fg: C.purple }, indent);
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
    if (intents) segs.push({ text: `  ${ui(locale, 'combat.intent')} ${intents}`, st: { fg: C.red } });
  }
  const powers = powerListText(e.powers as PowerLike[] | undefined, locale);
  if (powers) segs.push({ text: `  ${powers}`, st: { fg: C.purple } });
  area.segs(segs);
}

// ---------------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------------

/**
 * Battle header shared by `combat_play` and in-combat `card_select`: enemies,
 * player status (HP / block / energy / stars / powers), relics, Defect orbs,
 * Necrobinder's Osty and the draw/discard/exhaust piles + potions.
 */
function paintBattleSide(area: Area, s: EngineState, locale: Locale, opts: { showPiles: boolean; targetMode?: boolean }): void {
  const enemies: any[] = s.enemies ?? [];
  let aliveSeen = 0;
  for (let i = 0; i < enemies.length; i++) {
    const y0 = area.row;
    enemyLine(area, enemies[i], i, locale);
    if ((enemies[i].hp ?? 1) > 0) {
      aliveSeen += 1;
      if (opts.targetMode) area.hitRows(y0, area.row, { kind: 'command', cmd: String(aliveSeen) });
    }
  }

  // divider between board and player
  area.line('─'.repeat(area.w), { fg: C.border });

  const p = s.player ?? {};
  const hp = Number(p.hp ?? 0);
  const maxHp = Number(p.max_hp ?? 1);
  const playerSegs: Seg[] = [
    { text: `${String(p.display_name ?? characterLabel(locale, String(p.name ?? '')))} `, st: { fg: C.fg, bold: true } },
    { text: `♥ ${hp}/${maxHp}`, st: { fg: hpColor(hp, maxHp), bold: true } },
  ];
  if (p.block) playerSegs.push({ text: `  ⛨ ${p.block}`, st: { fg: C.cyan, bold: true } });
  if (typeof s.energy === 'number') {
    playerSegs.push({ text: `  ⚡ ${s.energy}/${s.max_energy ?? s.energy}`, st: { fg: C.yellow, bold: true } });
  }
  if (typeof s.stars === 'number' && (s.stars > 0 || String(p.name ?? '') === 'Regent')) {
    playerSegs.push({ text: `  ★ ${s.stars}`, st: { fg: C.gold, bold: true } });
  }
  const ppowers = powerListText(s.player_powers as PowerLike[] | undefined, locale);
  if (ppowers) playerSegs.push({ text: `  ${ppowers}`, st: { fg: C.purple } });
  area.segs(playerSegs);

  // Relics currently held (name + optional counter).
  const relics: any[] = (p.relics ?? []).filter(Boolean);
  if (relics.length > 0) {
    const names = relics
      .map((r: any) => {
        const nm = String(r.name ?? r.id ?? '?');
        return typeof r.counter === 'number' && Number.isFinite(r.counter) ? `${nm} ${r.counter}` : nm;
      })
      .join(' · ');
    area.wrap(`✦ ${ui(locale, 'combat.relics')}：${names}`, { fg: C.purple });
  }

  // Defect's orb belt: filled slots first (by index), empty slots after.
  const orbSlots = Number(s.orb_slots ?? 0);
  const orbs: any[] = Array.isArray(s.orbs) ? s.orbs : [];
  if (orbSlots > 0 || orbs.length > 0) {
    const total = Math.max(orbSlots, orbs.length);
    const segs: Seg[] = [
      { text: `◐ ${ui(locale, 'combat.orbs', { n: orbs.length, slots: total })}：`, st: { fg: C.cyan, bold: true } },
    ];
    for (let i = 0; i < total; i++) {
      const orb = orbs.find((o: any) => o.index === i) ?? orbs[i];
      if (i > 0) segs.push({ text: ' · ', st: { fg: C.dim } });
      if (orb) {
        const hasStats = typeof orb.passive === 'number' || typeof orb.evoke === 'number';
        const stats = hasStats
          ? `(${ui(locale, 'combat.orbStats', { p: orb.passive ?? '?', e: orb.evoke ?? '?' })})`
          : '';
        segs.push({ text: `${String(orb.name ?? '?')}${stats}`, st: { fg: C.blue, bold: true } });
      } else {
        segs.push({ text: ui(locale, 'combat.orbEmpty'), st: { fg: C.muted } });
      }
    }
    area.segs(segs);
  }

  // Necrobinder's pet (Osty).
  const osty: any = s.osty;
  if (osty && typeof osty === 'object') {
    if (osty.alive) {
      const segs: Seg[] = [{ text: `🦴 ${ui(locale, 'combat.osty')} `, st: { fg: C.green, bold: true } }];
      segs.push({
        text: `♥ ${osty.hp ?? 0}/${osty.max_hp ?? 0}`,
        st: { fg: hpColor(Number(osty.hp ?? 0), Number(osty.max_hp ?? 1)), bold: true },
      });
      if (osty.block) segs.push({ text: `  ⛨ ${osty.block}`, st: { fg: C.cyan, bold: true } });
      area.segs(segs);
    } else {
      area.line(`🦴 ${ui(locale, 'combat.ostyDown')}`, { fg: C.dim });
    }
  }

  if (opts.showPiles) {
    const piles = ui(locale, 'combat.piles', {
      draw: s.draw_pile_count ?? 0,
      discard: s.discard_pile_count ?? 0,
      exhaust: s.exhaust_pile_count ?? 0,
    });
    const potions = (p.potions ?? []).filter(Boolean);
    const potionSegs: Seg[] = [];
    if (potions.length > 0) {
      potionSegs.push({ text: '🧪 ', st: { fg: C.cyan } });
      for (let i = 0; i < potions.length; i++) {
        const pt: any = potions[i];
        const name = String(pt?.name ?? pt?.display_name ?? pt?.id ?? '?');
        if (i > 0) potionSegs.push({ text: '  ', st: { fg: C.dim } });
        potionSegs.push({
          text: `${i + 1}.${name}`,
          st: { fg: C.cyan, bold: true, underline: !opts.targetMode },
          hit: opts.targetMode ? undefined : { kind: 'command', cmd: `use ${i + 1}` },
        });
      }
    }
    if (area.w >= 64) {
      const segs: Seg[] = [{ text: piles, st: { fg: C.dim } }];
      if (potionSegs.length > 0) {
        potionSegs.unshift({ text: '  ·  ', st: { fg: C.dim } });
        segs.push(...potionSegs);
      }
      area.segs(segs);
    } else {
      // Narrow screens: give potions their own line so they stay readable/clickable.
      area.line(piles, { fg: C.dim });
      if (potionSegs.length > 0) area.segs(potionSegs);
    }
  }
}

function combatCardExtra(card: any, s: EngineState, locale: Locale): string {
  if (card.can_play !== false) return '';
  const noEnergy = typeof card.cost === 'number' && typeof s.energy === 'number' && card.cost > s.energy;
  return `[${ui(locale, noEnergy ? 'combat.cannotAfford' : 'combat.unplayable')}]`;
}

/** Height of one compact hand card block: title (with extra) + wrapped description + spacer. */
function compactHandCardHeight(card: any, locale: Locale, w: number, number: number, extra: string): number {
  const indent = 3;
  const inner = Math.max(4, w - indent);
  let rows = segsRows(cardHeadSegs(card, locale, { number, extra }), w);
  const note = enchantmentNote(card, locale);
  if (note) rows += wrapText(note, inner).length;
  if (card.upgrade_preview?.description) {
    rows += wrapText(`→ ${String(card.upgrade_preview.description).replace(/\n/g, ' / ')}`, inner).length;
  }
  if (card.description) {
    rows += wrapText(String(card.description), inner).length;
  }
  return rows + 1;
}

/**
 * Narrow screens: show each hand card as a full detail block (title + wrapped
 * description) so numbers/effects stay readable, with whole-block tap targets
 * and pagination when the hand does not fit.
 */
function paintCompactHand(area: Area, view: EngineView, s: EngineState, hand: any[], locale: Locale): void {
  if (hand.length === 0) {
    view.listPage = 0;
    view.listPages = 1;
    area.line(ui(locale, 'combat.hand') + '：（空）', { fg: C.dim });
    return;
  }
  const cards = hand.map((c) => liveCard(c, s, locale));
  const extras = cards.map((c) => combatCardExtra(c, s, locale));
  const heights = cards.map((c, i) => compactHandCardHeight(c, locale, area.w, i + 1, extras[i]!));
  const avail = Math.max(1, area.remaining);
  let pages = paginateByRows(heights, avail);
  if (pages.length > 1) pages = paginateByRows(heights, Math.max(1, avail - 1));
  const totalPages = Math.max(1, pages.length);
  const page = Math.min(Math.max(0, view.listPage), totalPages - 1);
  view.listPage = page;
  view.listPages = totalPages;
  const indices = pages[page] ?? [];
  for (const idx of indices) {
    const c = cards[idx]!;
    const playable = c.can_play !== false;
    const y0 = area.row;
    cardDetail(area, c, locale, { number: idx + 1, dim: !playable, extra: extras[idx] });
    // While choosing a target for the previous card, number keys pick enemies
    // instead, so hand cards are not clickable in that mode.
    if (!view.pending) area.hitRows(y0, area.row, { kind: 'command', cmd: String(idx + 1) });
    area.skip(1);
  }
  if (totalPages > 1) {
    const first = (indices[0] ?? 0) + 1;
    const last = (indices[indices.length - 1] ?? 0) + 1;
    area.row = Math.max(0, area.h - 1);
    drawPagerFooter(
      area,
      locale,
      ui(locale, 'pager.list', {
        page: page + 1,
        pages: totalPages,
        from: first,
        to: last,
        total: cards.length,
      }),
      { kind: 'page', delta: -1 },
      { kind: 'page', delta: 1 },
    );
  }
}

function paintCombat(area: Area, view: EngineView, step: Step): void {
  const locale = view.locale;
  const s: EngineState = step.state ?? {};
  paintBattleSide(area, s, locale, { showPiles: true, targetMode: !!view.pending });
  area.skip(1);

  const hand: any[] = s.hand ?? [];
  if (hand.length === 0) {
    area.line(ui(locale, 'combat.hand') + '：（空）', { fg: C.dim });
    view.listPages = 1;
    return;
  }
  if (area.w < 64) {
    paintCompactHand(area, view, s, hand, locale);
    return;
  }
  view.listPages = 1;
  for (let i = 0; i < hand.length; i++) {
    const c = liveCard(hand[i], s, locale);
    const playable = c.can_play !== false;
    const extra = combatCardExtra(c, s, locale);
    const y0 = area.row;
    cardOneLine(area, c, locale, { number: i + 1, numberColor: playable ? C.gold : C.muted, dim: !playable, extra });
    const note = enchantmentNote(c, locale);
    if (note) area.segs([{ text: note, st: { fg: C.purple } }], 3);
    // While choosing a target for the previous card, number keys pick enemies
    // instead, so hand cards are not clickable in that mode.
    if (!view.pending) area.hitRows(y0, area.row, { kind: 'command', cmd: String(i + 1) });
  }
}

function genericOptions(area: Area, step: Step, locale: Locale, opts: { withDescription?: boolean } = {}): void {
  const s: EngineState = step.state ?? {};
  const options: any[] = s.options ?? [];
  const eventOptions: any[] = Array.isArray(s.event_options) ? s.event_options : [];
  const compactGap = area.w < 64;
  if (options.length === 0) {
    if (eventOptions.length > 0) {
      for (let i = 0; i < eventOptions.length; i++) {
        const eo = eventOptions[i];
        const title = looksLikeLocKey(String(eo.title ?? '')) ? prettyLocKey(String(eo.title)) : String(eo.title ?? `#${eo.index}`);
        const locked = !!eo.is_locked;
        const y0 = area.row;
        area.segs([
          { text: `${i + 1}. `, st: { fg: locked ? C.muted : C.gold, bold: true } },
          { text: title, st: { fg: locked ? C.dim : C.white, bold: true } },
          ...(locked ? [{ text: `  [${ui(locale, 'label.locked')}]`, st: { fg: C.dim } }] : []),
        ]);
        if (opts.withDescription && eo.description) area.wrap(String(eo.description), { fg: C.dim }, 4);
        if (compactGap) area.skip(1);
        void y0;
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
    const y0 = area.row;
    area.segs([
      { text: `${i + 1}. `, st: { fg: enabled ? C.gold : C.muted, bold: true } },
      { text: title, st: { fg: enabled ? C.white : C.dim, bold: true } },
      ...(enabled ? [] : [{ text: `  [${ui(locale, 'label.locked')}]`, st: { fg: C.dim } }]),
    ]);
    if (opts.withDescription && desc) area.wrap(desc, { fg: C.dim }, 4);
    if (compactGap) area.skip(1);
    if (enabled) area.hitRows(y0, area.row, { kind: 'command', cmd: String(i + 1) });
  }
}

interface MapNodeLike {
  col: number;
  row: number;
  type?: string;
  visited?: boolean;
  current?: boolean;
  children?: { col?: number; row?: number }[];
}

function mapNodeStyle(type: unknown): { glyph: string; color: string } {
  switch (String(type ?? '')) {
    case 'Monster':
      return { glyph: '⚔', color: C.orange };
    case 'Elite':
      return { glyph: '☠', color: C.red };
    case 'Boss':
      return { glyph: '♛', color: C.gold };
    case 'RestSite':
      return { glyph: '♨', color: C.green };
    case 'Shop':
      return { glyph: '$', color: C.yellow };
    case 'Treasure':
      return { glyph: '✦', color: C.gold };
    case 'Unknown':
    case 'Event':
      return { glyph: '?', color: C.cyan };
    case 'Ancient':
      return { glyph: '◆', color: C.purple };
    default:
      return { glyph: '·', color: C.dim };
  }
}

type MapFloor = { row: number; nodes: MapNodeLike[] };

/** Page cursor shared by the map screen and the read-only map overlay. */
interface MapPageState {
  page: number;
  pages: number;
}

function paintMapChoices(
  area: Area,
  choices: { col: number; row: number; label: string }[],
  rowMap: Map<number, Map<number, MapNodeLike>>,
  locale: Locale,
): void {
  const compactGap = area.w < 64;
  for (let i = 0; i < choices.length; i++) {
    const c = choices[i];
    const node = rowMap.get(c.row)?.get(c.col);
    const { glyph, color } = mapNodeStyle(node?.type);
    const fallback = `${mapTypeName(node?.type, locale)} (${c.col},${c.row})`;
    const y0 = area.row;
    area.segs([
      { text: `${i + 1}. `, st: { fg: C.gold, bold: true } },
      { text: `${glyph} `, st: { fg: color, bold: true } },
      { text: c.label || fallback, st: { fg: C.white, bold: true } },
    ]);
    if (compactGap) area.skip(1);
    area.hitRows(y0, area.row, { kind: 'command', cmd: String(i + 1) });
  }
  if (choices.length === 0) area.line(ui(locale, 'map.noPath'), { fg: C.dim });
}

/**
 * Wide-terminal layout: the whole graph in one unbroken picture with floors
 * running left-to-right (floor 0 on the left) and the 7 map columns stacked
 * top-to-bottom. Fits in far less height than the vertical layout and uses the
 * horizontal space instead of splitting the graph into disconnected panels.
 * Returns false when the area is too small to show it in full.
 */
function paintMapHorizontal(
  area: Area,
  locale: Locale,
  flat: MapFloor[],
  maxCol: number,
  choiceNo: Map<string, number>,
  curCoord: { col: number; row: number } | null,
  choices: { col: number; row: number; label: string }[],
  rowMap: Map<number, Map<number, MapNodeLike>>,
  readonly: boolean,
): boolean {
  const floorCount = flat.length;
  if (floorCount === 0) return false;
  let spacing = 0;
  if ((floorCount - 1) * 6 + 3 <= area.w) spacing = 6;
  else if ((floorCount - 1) * 5 + 3 <= area.w) spacing = 5;
  if (spacing === 0) return false;

  const mapH = (maxCol + 1) * 2 - 1;
  const labelH = 1;
  const legendText = `${ui(locale, 'map.legend')} · ${ui(locale, 'map.flowHorizontal')}`;
  const legendLines = wrapText(legendText, area.w);
  const totalH = mapH + labelH + 1 + legendLines.length + 1 + choices.length;
  if (totalH > area.remaining) return false;

  const x0 = area.x + 1;
  const y0 = area.y + area.row;
  const xGlyph = (fi: number): number => x0 + fi * spacing;
  const yCol = (col: number): number => y0 + col * 2;
  const maxX = area.x + area.w;

  // ---- connectors: right-angle routes between adjacent floors ----
  // Each cell records the sides a line leaves through (N/E/S/W) so parallel
  // and branching routes merge into proper box-drawing junctions. Straight
  // hops stay a single horizontal line; upward/downward hops turn at a lane
  // column in the gap between the two floor columns.
  //
  // Hot (selectable next node) and cold routes are tracked separately. When
  // both share a cell, only the hot arms are drawn so a cold route passing
  // through the lane cannot look like an extra branch off the current node;
  // a one-cell gap is cut into the cold continuation beside it so the two
  // paths visibly stay separate.
  const N = 1, E = 2, S = 4, W = 8;
  const marks = new Map<string, { dirs: number; hotDirs: number; coldDirs: number }>();
  const addDir = (x: number, y: number, bits: number, hot: boolean): void => {
    if (x < area.x || x >= maxX) return;
    const key = `${x},${y}`;
    let mk = marks.get(key);
    if (!mk) {
      mk = { dirs: 0, hotDirs: 0, coldDirs: 0 };
      marks.set(key, mk);
    }
    mk.dirs |= bits;
    if (hot) mk.hotDirs |= bits;
    else mk.coldDirs |= bits;
  };
  const rowToIndex = new Map<number, number>();
  flat.forEach((fl, fi) => rowToIndex.set(fl.row, fi));

  for (let fi = 0; fi < floorCount - 1; fi++) {
    const fl = flat[fi]!;
    const next = flat[fi + 1]!;
    const nextCols = new Set(next.nodes.map((n) => n.col));
    const x = xGlyph(fi);
    const c0 = x + 2;
    const lane = x + 3;
    const cEnd = x + spacing - 1;
    for (const node of fl.nodes) {
      const c = node.col;
      const y = yCol(c);
      for (const child of node.children ?? []) {
        const p = Number(child?.col);
        const r = Number(child?.row);
        if (!Number.isFinite(p) || !Number.isFinite(r)) continue;
        if (rowToIndex.get(r) !== fi + 1 || !nextCols.has(p)) continue;
        const hot = choiceNo.has(`${p},${r}`);
        const y2 = yCol(p);
        if (p === c) {
          for (let cx = c0; cx <= cEnd; cx++) {
            addDir(cx, y, (cx > c0 ? W : 0) | (cx < cEnd ? E : 0), hot);
          }
          continue;
        }
        // Stub from source to the lane.
        addDir(c0, y, E, hot);
        addDir(lane, y, W, hot);
        // Vertical run along the lane between the two rows.
        const step = y2 > y ? 1 : -1;
        for (let cy = y; cy !== y2; cy += step) {
          const nextY = cy + step;
          addDir(lane, cy, step > 0 ? S : N, hot);
          if (nextY === y2) {
            addDir(lane, nextY, (step > 0 ? N : S) | E, hot);
          } else {
            addDir(lane, nextY, (step > 0 ? N : S) | (step > 0 ? S : N), hot);
          }
        }
        // Target row: horizontal from the lane to the target token.
        for (let cx = lane; cx <= cEnd; cx++) {
          addDir(cx, y2, (cx > lane ? W : 0) | (cx < cEnd ? E : 0), hot);
        }
      }
    }
  }
  const boxChar = (d: number): string => {
    const n = (d & N) !== 0;
    const e = (d & E) !== 0;
    const s = (d & S) !== 0;
    const w = (d & W) !== 0;
    const count = Number(n) + Number(e) + Number(s) + Number(w);
    if (count <= 1) return n || s ? '│' : '─';
    if (n && s && e && w) return '┼';
    if (n && s && e) return '├';
    if (n && s && w) return '┤';
    if (e && w && s) return '┬';
    if (e && w && n) return '┴';
    if (n && s) return '│';
    if (e && w) return '─';
    if (e && s) return '┌';
    if (w && s) return '┐';
    if (e && n) return '└';
    return '┘';
  };
  // Where a hot arm meets a cold route at a junction, open a one-cell gap
  // in the cold line immediately next to the hot cell (left/right only, so
  // vertical routes keep their shape).
  const blank = new Set<string>();
  for (const [key, mk] of marks) {
    if (!mk.hotDirs) continue;
    const spill = mk.coldDirs & ~mk.hotDirs;
    if (!(spill & (E | W))) continue;
    const comma = key.indexOf(',');
    const mx = Number(key.slice(0, comma));
    const my = Number(key.slice(comma + 1));
    for (const [bit, dx] of [[E, 1], [W, -1]] as const) {
      if (!(spill & bit)) continue;
      const nx = mx + dx;
      if (nx < area.x || nx >= maxX) continue;
      const nkey = `${nx},${my}`;
      const nm = marks.get(nkey);
      if (nm && !nm.hotDirs) blank.add(nkey);
    }
  }
  for (const [key, mk] of marks) {
    const comma = key.indexOf(',');
    const mx = Number(key.slice(0, comma));
    const my = Number(key.slice(comma + 1));
    if (mk.hotDirs) {
      area.s.put(mx, my, boxChar(mk.hotDirs), { fg: C.gold, bold: true }, maxX);
    } else if (!blank.has(key)) {
      area.s.put(mx, my, boxChar(mk.dirs), { fg: C.muted }, maxX);
    }
  }

  // ---- nodes ----
  for (let fi = 0; fi < floorCount; fi++) {
    const x = xGlyph(fi);
    for (const n of flat[fi]!.nodes) {
      const y = yCol(n.col);
      const { glyph, color } = mapNodeStyle(n.type);
      const isCur = n.current === true || (curCoord !== null && curCoord.col === n.col && curCoord.row === flat[fi]!.row);
      const no = choiceNo.get(`${n.col},${flat[fi]!.row}`);
      if (isCur) {
        area.s.put(x - 1, y, `[${glyph}]`, { fg: C.green, bold: true }, maxX);
      } else if (no !== undefined) {
        area.s.put(x - 1, y, String(no), { fg: C.gold, bold: true, underline: true }, maxX);
        area.s.put(x, y, glyph, { fg: color, bold: true, underline: true }, maxX);
        area.s.addHit({ x: x - 1, y, w: 3, h: 1, action: { kind: 'command', cmd: String(no) } });
      } else {
        area.s.put(x, y, glyph, n.visited ? { fg: C.muted } : { fg: color }, maxX);
      }
    }
  }

  // ---- floor numbers under each column ----
  const labelY = y0 + mapH;
  for (let fi = 0; fi < floorCount; fi++) {
    const txt = String(flat[fi]!.row);
    const lx = xGlyph(fi) - Math.floor((txt.length - 1) / 2);
    area.s.put(lx, labelY, txt, { fg: C.dim }, maxX);
  }

  area.row += mapH + labelH;
  area.skip(1);
  for (const ln of legendLines) area.line(ln, { fg: C.dim });
  if (!readonly) {
    area.skip(1);
    paintMapChoices(area, choices, rowMap, locale);
  }
  return true;
}

/**
 * Text map of the act. On wide areas the whole graph is drawn at once in a
 * horizontal layout (floors left to right) so every connection stays visible.
 * Narrow areas fall back to the original vertical map, stacked bottom-up and
 * folded into side-by-side panels when taller than the viewport. Selectable
 * next nodes carry their option number; the current node is bracketed; visited
 * nodes are dimmed.
 */
function paintMap(
  area: Area,
  step: Step,
  locale: Locale,
  ps: MapPageState,
  opts: { readonly?: boolean; fullMap?: any; drawFooter?: boolean } = {},
): void {
  const s: EngineState = step.state ?? {};
  const readonly = opts.readonly === true;
  const drawFooter = opts.drawFooter !== false;
  const fm: any = opts.fullMap ?? s.full_map;
  const options: any[] = readonly ? [] : (s.options ?? []).filter((o: any) => o.action === 'select_map_node');
  const choices: { col: number; row: number; label: string }[] = readonly
    ? []
    : options.length
      ? options.map((o) => ({
          col: Number(o.args?.col),
          row: Number(o.args?.row),
          label: String(o.label ?? '').trim(),
        }))
      : ((s.choices ?? []) as any[]).map((c) => ({ col: Number(c.col), row: Number(c.row), label: '' }));

  const rowMap = new Map<number, Map<number, MapNodeLike>>();
  const addNode = (raw: any): void => {
    if (!raw || typeof raw !== 'object') return;
    const col = Number(raw.col);
    const row = Number(raw.row);
    if (!Number.isFinite(col) || !Number.isFinite(row)) return;
    let rm = rowMap.get(row);
    if (!rm) {
      rm = new Map();
      rowMap.set(row, rm);
    }
    if (!rm.has(col)) rm.set(col, raw as MapNodeLike);
  };
  for (const r of Array.isArray(fm?.rows) ? fm.rows : []) {
    if (Array.isArray(r)) for (const n of r) addNode(n);
    else addNode(r);
  }
  addNode(fm?.boss);
  addNode(fm?.second_boss);

  // Fallback when the engine supplied no graph: plain option list.
  if (rowMap.size === 0) {
    ps.page = 0;
    ps.pages = 1;
    if (readonly) {
      area.line(ui(locale, 'map.unavailable'), { fg: C.dim });
      return;
    }
    if (choices.length > 0) {
      for (let i = 0; i < choices.length; i++) {
        const c = choices[i];
        const label = c.label || `${mapTypeName('', locale)} (${c.col},${c.row})`;
        const y0 = area.row;
        area.segs([
          { text: `${i + 1}. `, st: { fg: C.gold, bold: true } },
          { text: label, st: { fg: C.white, bold: true } },
        ]);
        area.hitRows(y0, area.row, { kind: 'command', cmd: String(i + 1) });
      }
    } else {
      area.line(ui(locale, 'map.noPath'), { fg: C.dim });
    }
    return;
  }

  const choiceNo = new Map<string, number>();
  choices.forEach((c, i) => choiceNo.set(`${c.col},${c.row}`, i + 1));

  const cur: any = fm?.current_coord;
  const curCoord = cur && Number.isFinite(Number(cur.col)) && Number.isFinite(Number(cur.row))
    ? { col: Number(cur.col), row: Number(cur.row) }
    : null;

  const rowNums = [...rowMap.keys()].sort((a, b) => a - b);
  const flat = rowNums.map((row) => ({
    row,
    nodes: [...rowMap.get(row)!.values()].sort((a, b) => a.col - b.col),
  }));
  const totalRows = flat.length;
  let maxCol = 0;
  for (const r of flat) for (const n of r.nodes) maxCol = Math.max(maxCol, n.col);

  if (paintMapHorizontal(area, locale, flat, maxCol, choiceNo, curCoord, choices, rowMap, readonly)) {
    ps.page = 0;
    ps.pages = 1;
    return;
  }

  const panelW = (maxCol + 1) * 4 + 2;
  const gutter = 2;
  const maxPanelsByWidth = Math.max(1, Math.floor((area.w + gutter) / (panelW + gutter)));

  // Reserve lines below the map for legend + options, then fit the graph.
  const legendText = ui(locale, 'map.legend');
  const legendLines = wrapText(legendText, area.w).length;
  const compactGap = area.w < 64;
  const choiceRows = readonly ? 0 : Math.max(1, choices.length) * (compactGap ? 2 : 1);
  const rowHeight = 2; // node line + connector line + panel header
  const layoutPanels = (withPager: boolean): { maxRowsPerPanel: number; totalPanels: number; pages: number } => {
    const reserved = legendLines + choiceRows + 2 + (withPager ? 1 : 0); // blanks + order hint + pager
    const availH = Math.max(4, area.h - reserved);
    const maxRowsPerPanel = Math.max(2, Math.floor(availH / rowHeight));
    const totalPanels = Math.max(1, Math.ceil(totalRows / maxRowsPerPanel));
    const pages = Math.max(1, Math.ceil(totalPanels / maxPanelsByWidth));
    return { maxRowsPerPanel, totalPanels, pages };
  };
  // Narrow portrait screens fit one panel column: page the floor bands instead
  // of clipping the upper floors off the bottom of the screen.
  let lay = layoutPanels(false);
  if (lay.pages > 1 && drawFooter) lay = layoutPanels(true);
  const { maxRowsPerPanel, totalPanels, pages } = lay;
  const page = Math.min(Math.max(0, ps.page), pages - 1);
  ps.page = page;
  ps.pages = pages;
  const firstPanel = page * maxPanelsByWidth;
  const lastPanel = Math.min(totalPanels, firstPanel + maxPanelsByWidth);
  const chunks: { rows: typeof flat; panelIdx: number }[] = [];
  for (let p = firstPanel; p < lastPanel; p++) {
    const slice = flat.slice(p * maxRowsPerPanel, (p + 1) * maxRowsPerPanel);
    if (slice.length > 0) chunks.push({ rows: slice, panelIdx: p });
  }

  const maxXAll = area.x + area.w;
  let blockH = 0;

  for (let k = 0; k < chunks.length; k++) {
    const { rows: chunk, panelIdx } = chunks[k]!;
    const px = area.x + k * (panelW + gutter);
    if (px >= maxXAll) break;
    const maxX = Math.min(maxXAll, px + panelW);
    const lo = chunk[0]!.row;
    const hi = chunk[chunk.length - 1]!.row;
    let range: string;
    if (chunk.length === 1) range = ui(locale, 'map.singleFloor', { row: lo });
    else if (lo === 0) range = ui(locale, 'map.rangeFromStart', { to: hi });
    else range = ui(locale, 'map.range', { from: lo, to: hi });
    const hasBoss = chunk.some((r) => r.nodes.some((n) => String(n.type) === 'Boss'));
    const header = `[${panelIdx + 1}] ${range}${hasBoss ? ui(locale, 'map.bossSuffix') : ''}`;
    area.s.put(px + 1, area.y, truncate(header, Math.max(4, maxX - px - 1)), { fg: k === 0 ? C.gold : C.dim, bold: k === 0 }, maxX);

    let line = 1;
    for (let j = chunk.length - 1; j >= 0; j--) {
      // ---- node line ----
      const yNode = area.y + line;
      for (const n of chunk[j]!.nodes) {
        const gx = px + 2 + n.col * 4;
        if (gx + 1 >= maxX || gx - 1 < area.x) continue;
        const { glyph, color } = mapNodeStyle(n.type);
        const isCur = n.current === true || (curCoord !== null && curCoord.col === n.col && curCoord.row === n.row);
        const no = choiceNo.get(`${n.col},${n.row}`);
        if (isCur) {
          area.s.put(gx - 1, yNode, `[${glyph}]`, { fg: C.green, bold: true }, maxX);
        } else if (no !== undefined) {
          area.s.put(gx - 1, yNode, String(no), { fg: C.gold, bold: true, underline: true }, maxX);
          area.s.put(gx, yNode, glyph, { fg: color, bold: true, underline: true }, maxX);
          area.s.addHit({ x: gx - 1, y: yNode, w: 3, h: 1, action: { kind: 'command', cmd: String(no) } });
        } else {
          area.s.put(gx, yNode, glyph, n.visited ? { fg: C.muted } : { fg: color }, maxX);
        }
      }
      line++;
      if (j > 0) {
        // ---- connector line between chunk[j-1] (lower) and chunk[j] (upper) ----
        const yConn = area.y + line;
        const lower = chunk[j - 1]!.nodes;
        const upper = chunk[j]!;
        const upperCols = new Set(upper.nodes.map((n) => n.col));
        const marks = new Map<number, { chars: Set<string>; hot: boolean }>();
        const mark = (pos: number, ch: string, hot: boolean): void => {
          let mk = marks.get(pos);
          if (!mk) {
            mk = { chars: new Set(), hot: false };
            marks.set(pos, mk);
          }
          mk.chars.add(ch);
          if (hot) mk.hot = true;
        };
        for (const n of lower) {
          const c = n.col;
          for (const child of n.children ?? []) {
            const p = Number(child?.col);
            if (!Number.isFinite(p) || !upperCols.has(p)) continue;
            const hot = choiceNo.has(`${p},${upper.row}`);
            if (p === c) mark(2 + c * 4, '│', hot);
            else if (p === c + 1) mark(4 + c * 4, '╱', hot);
            else if (p === c - 1) mark(c * 4, '╲', hot);
          }
        }
        for (const [pos, mk] of marks) {
          const ch = mk.chars.has('╱') && mk.chars.has('╲') ? '╳' : mk.chars.has('╱') ? '╱' : mk.chars.has('╲') ? '╲' : '│';
          const sx = px + pos;
          if (sx < area.x || sx >= maxX) continue;
          area.s.put(sx, yConn, ch, mk.hot ? { fg: C.gold, bold: true } : { fg: C.muted }, maxX);
        }
        line++;
      }
    }
    blockH = Math.max(blockH, line);
  }

  area.row = blockH;
  if (chunks.length > 1) area.line(ui(locale, 'map.orderHint'), { fg: C.dim });
  for (const ln of wrapText(legendText, area.w)) area.line(ln, { fg: C.dim });
  if (!readonly) {
    area.skip(1);
    paintMapChoices(area, choices, rowMap, locale);
  }
  if (pages > 1 && drawFooter) {
    area.row = Math.max(area.row, area.h - 1);
    drawPagerFooter(
      area,
      locale,
      ui(locale, 'pager.pageOnly', { page: page + 1, pages }),
      { kind: 'page', delta: -1 },
      { kind: 'page', delta: 1 },
    );
  }
}

/** Rows a styled segment list occupies when emitted through `Area.segs` at width `w`. */
function segsRows(segs: Seg[], w: number): number {
  let rows = 1;
  let cx = 0;
  for (const seg of segs) {
    for (const ch of String(seg.text ?? '')) {
      if (ch === '\n') {
        rows += 1;
        cx = 0;
        continue;
      }
      const cp = ch.codePointAt(0)!;
      if (cp < 32) continue;
      const cw = charWidth(cp);
      if (cw === 0) continue;
      if (cx + cw > w) {
        rows += 1;
        cx = 0;
      }
      cx += cw;
    }
  }
  return rows;
}

/** Total rows `cardDetail` needs for one card (including the blank spacer after it). */
function cardDetailHeight(card: any, locale: Locale, w: number, number: number): number {
  const indent = 3;
  const inner = Math.max(4, w - indent);
  let rows = segsRows(cardHeadSegs(card, locale, { number }), w);
  const note = enchantmentNote(card, locale);
  if (note) rows += wrapText(note, inner).length;
  if (card.upgrade_preview?.description) {
    rows += wrapText(`→ ${String(card.upgrade_preview.description).replace(/\n/g, ' / ')}`, inner).length;
  }
  if (card.description) {
    rows += wrapText(String(card.description), inner).length;
  }
  return rows + 1;
}

/** Greedy page packing: each card is kept whole, at least one card per page. */
function paginateByRows(heights: number[], capacity: number): number[][] {
  const cap = Math.max(1, capacity);
  const pages: number[][] = [];
  let cur: number[] = [];
  let used = 0;
  for (let i = 0; i < heights.length; i++) {
    const h = heights[i] ?? 1;
    if (cur.length > 0 && used + h > cap) {
      pages.push(cur);
      cur = [];
      used = 0;
    }
    cur.push(i);
    used += h;
  }
  if (cur.length > 0) pages.push(cur);
  return pages;
}

/** Footer with clickable prev/next buttons around a centered info line. */
function drawPagerFooter(
  area: Area,
  locale: Locale,
  info: string,
  prev?: ClickAction,
  next?: ClickAction,
  close?: ClickAction,
): void {
  const s = area.s;
  const y = area.y + area.row;
  const maxX = area.right;
  let left = area.x;
  let rightLimit = maxX;
  if (prev) {
    const label = ui(locale, 'pager.prev');
    s.put(left, y, label, { fg: C.gold }, maxX);
    s.addHit({ x: left, y, w: displayWidth(label), h: 1, action: prev });
    left += displayWidth(label) + 2;
  }
  if (next) {
    const label = ui(locale, 'pager.next');
    const w = displayWidth(label);
    const nx = maxX - w;
    if (nx >= left) {
      s.put(nx, y, label, { fg: C.gold }, maxX);
      s.addHit({ x: nx, y, w, h: 1, action: next });
      rightLimit = nx - 2;
    }
  }
  const avail = rightLimit - left;
  if (avail <= 0) return;
  const text = truncate(info, avail);
  const tw = displayWidth(text);
  const cx = left + Math.max(0, Math.floor((avail - tw) / 2));
  s.put(cx, y, text, { fg: C.dim }, rightLimit);
  if (close && tw > 0) s.addHit({ x: cx, y, w: tw, h: 1, action: close });
}

/**
 * Page a list of detailed cards to fit the remaining area. Global card numbers
 * stay stable across pages (so typing the printed number always works) and a
 * footer shows the page range and clickable prev/next buttons.
 */
function paintCardList(area: Area, view: EngineView, cards: any[], locale: Locale): void {
  if (cards.length === 0) {
    view.listPages = 1;
    return;
  }
  const heights = cards.map((c, i) => cardDetailHeight(c, locale, area.w, i + 1));
  const avail = Math.max(1, area.remaining);
  let pages = paginateByRows(heights, avail);
  // Need a row for the pager when the list spans more than one page.
  if (pages.length > 1) pages = paginateByRows(heights, Math.max(1, avail - 1));
  const totalPages = Math.max(1, pages.length);
  const page = Math.min(Math.max(0, view.listPage), totalPages - 1);
  view.listPage = page;
  view.listPages = totalPages;
  const indices = pages[page] ?? [];
  for (const idx of indices) {
    const y0 = area.row;
    cardDetail(area, cards[idx], locale, { number: idx + 1 });
    area.hitRows(y0, area.row, { kind: 'command', cmd: String(idx + 1) });
    area.skip(1);
  }
  if (totalPages > 1) {
    const first = (indices[0] ?? 0) + 1;
    const last = (indices[indices.length - 1] ?? 0) + 1;
    area.row = Math.max(0, area.h - 1);
    drawPagerFooter(
      area,
      locale,
      ui(locale, 'pager.list', {
        page: page + 1,
        pages: totalPages,
        from: first,
        to: last,
        total: cards.length,
      }),
      { kind: 'page', delta: -1 },
      { kind: 'page', delta: 1 },
    );
  }
}

function paintCardReward(area: Area, view: EngineView, step: Step, locale: Locale): void {
  const s: EngineState = step.state ?? {};
  const cards: any[] = s.cards ?? [];
  area.segs([{ text: ui(locale, 'reward.goldLine', { gold: s.player?.gold ?? 0 }), st: { fg: C.gold } }]);
  area.skip(1);
  if (cards.length === 0) {
    area.line('（没有卡牌奖励）', { fg: C.dim });
    view.listPages = 1;
    return;
  }
  paintCardList(area, view, cards, locale);
}

function paintCardSelect(area: Area, view: EngineView, step: Step, locale: Locale): void {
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
    area.skip(1);
    paintBattleSide(area, s, locale, { showPiles: false });
  }
  area.skip(1);

  const cards: any[] = s.cards ?? [];
  if (cards.length === 0) {
    area.line(ui(locale, 'msg.noMoreCards'), { fg: C.dim });
    view.listPages = 1;
    return;
  }
  paintCardList(
    area,
    view,
    cards.map((c) => liveCard(c, s, locale)),
    locale,
  );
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
    const y0 = area.row;
    area.segs([
      { text: `${i + 1}. `, st: { fg: C.gold, bold: true } },
      { text: String(o.label ?? ''), st: { fg: C.white, bold: true } },
    ]);
    if (detail?.kind === 'card') {
      const c = detail.item;
      const extraTags = [`${cardTypeName(c, locale)}`, `${ui(locale, 'label.cost', { n: c.card_cost ?? c.cost ?? '?' })}`];
      if (c.on_sale) extraTags.push(ui(locale, 'label.sale'));
      const ench = enchantmentName(c, locale);
      area.segs([
        { text: `    ${cardGlyph(c.type)} ${extraTags.join(' · ')}`, st: { fg: C.fg } },
        ...(ench ? [{ text: ` ✦${ench}`, st: { fg: C.purple, bold: true } }] : []),
        { text: ` — ${String(c.description ?? '').replace(/\n/g, ' ')}`, st: { fg: C.fg } },
      ]);
      const note = enchantmentNote(c, locale);
      if (note) area.segs([{ text: `    ${note}`, st: { fg: C.purple } }]);
    } else if (detail?.kind === 'relic') {
      area.segs([{ text: `    ✦ ${String(detail.item.description ?? '').replace(/\n/g, ' ')}`, st: { fg: C.purple } }]);
    } else if (detail?.kind === 'potion') {
      area.segs([{ text: `    🧪 ${String(detail.item.description ?? '').replace(/\n/g, ' ')}`, st: { fg: C.cyan } }]);
    }
    if (o.enabled !== false) area.hitRows(y0, area.row, { kind: 'command', cmd: String(i + 1) });
  }
  area.skip(1);
  const removal = options.find((o) => o.action === 'remove_card');
  if (removal) {
    const y0 = area.row;
    area.segs([
      { text: 'remove', st: { fg: C.yellow, bold: true } },
      { text: `  ${String(removal.label ?? '')}`, st: { fg: removal.enabled !== false ? C.fg : C.dim } },
    ]);
    if (removal.enabled !== false) area.hitRows(y0, area.row, { kind: 'command', cmd: 'remove' });
  }
  const leave = options.find((o) => o.action === 'leave_room' || o.action === 'proceed');
  if (leave) {
    const y0 = area.row;
    area.segs([
      { text: 'leave', st: { fg: C.yellow, bold: true } },
      { text: `   ${String(leave.label ?? '')}`, st: { fg: C.dim } },
    ]);
    if (leave.enabled !== false) area.hitRows(y0, area.row, { kind: 'command', cmd: 'leave' });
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
    const y0 = area.row;
    area.segs([
      { text: `${i + 1}. `, st: { fg: C.gold, bold: true } },
      { text: `${ui(locale, 'room.bundle')} ${i + 1}`, st: { fg: C.white, bold: true } },
    ]);
    const cards: any[] = b.cards ?? [];
    for (const c of cards) {
      const ench = enchantmentName(c, locale);
      area.segs([
        { text: `    ${cardGlyph(c.type)} ${cardTitle(c)} (${cardCost(c)}) `, st: { fg: C.fg } },
        ...(ench ? [{ text: `✦${ench} `, st: { fg: C.purple, bold: true } }] : []),
        { text: String(c.description ?? '').replace(/\n/g, ' '), st: { fg: C.dim } },
      ]);
      const note = enchantmentNote(c, locale);
      if (note) area.segs([{ text: `      ${note}`, st: { fg: C.purple } }]);
    }
    const y1 = area.row;
    area.hitRows(y0, y1, { kind: 'command', cmd: String(i + 1) });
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
      paintCombat(area, view, step);
      break;
    case 'map_select': {
      const ps: MapPageState = { page: view.listPage, pages: view.listPages };
      paintMap(area, step, locale, ps);
      view.listPage = ps.page;
      view.listPages = ps.pages;
      break;
    }
    case 'card_reward':
      paintCardReward(area, view, step, locale);
      break;
    case 'card_select':
      paintCardSelect(area, view, step, locale);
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
    const wrapped: { text: string; hdr: boolean }[] = [];
    for (const ln of ui(locale, 'help.lines').split('\n')) {
      const isHeader = ln.length > 0 && !ln.startsWith(' ');
      if (!ln.trim()) {
        wrapped.push({ text: '', hdr: false });
        continue;
      }
      for (const part of wrapText(ln, area.w)) wrapped.push({ text: part, hdr: isHeader });
    }
    const pageH = Math.max(1, h - 1);
    const pages = Math.max(1, Math.ceil(wrapped.length / pageH));
    const page = Math.min(Math.max(0, overlay.page), pages - 1);
    overlay.page = page;
    overlay.pages = pages;
    for (const ln of wrapped.slice(page * pageH, (page + 1) * pageH)) {
      area.line(ln.text, ln.hdr ? { fg: C.gold, bold: true } : { fg: C.fg });
    }
    area.row = h - 1;
    drawPagerFooter(
      area,
      locale,
      ui(locale, 'pager.pageOnly', { page: page + 1, pages }),
      pages > 1 ? { kind: 'page', delta: -1 } : undefined,
      pages > 1 ? { kind: 'page', delta: 1 } : undefined,
      { kind: 'closeOverlay' },
    );
    return;
  }

  if (overlay.kind === 'log') {
    titleOut.title = ui(locale, 'over.logTitle');
    const lines: { text: string; st: Style }[] = [];
    for (const entry of view.log) {
      const st: Style = entry.kind === 'action' ? { fg: C.gold, bold: true } : { fg: C.fg };
      for (const ln of wrapText(entry.text, area.w)) lines.push({ text: ln, st });
    }
    if (lines.length === 0) {
      overlay.pages = 1;
      area.line(ui(locale, 'log.empty'), { fg: C.dim });
      return;
    }
    const pageH = Math.max(1, h - 1);
    const pages = Math.max(1, Math.ceil(lines.length / pageH));
    const page = Math.min(Math.max(0, overlay.page), pages - 1);
    overlay.page = page;
    overlay.pages = pages;
    for (const ln of lines.slice(page * pageH, (page + 1) * pageH)) area.line(ln.text, ln.st);
    area.row = h - 1;
    drawPagerFooter(
      area,
      locale,
      ui(locale, 'over.page', { page: page + 1, pages }),
      pages > 1 ? { kind: 'page', delta: -1 } : undefined,
      pages > 1 ? { kind: 'page', delta: 1 } : undefined,
      { kind: 'closeOverlay' },
    );
    return;
  }

  if (overlay.kind === 'deck') {
    const deck: any[] = st.player?.deck ?? [];
    titleOut.title = ui(locale, 'over.deckTitle', { n: deck.length });
    if (area.w < 64 && deck.length > 0) {
      // Narrow screens: full card details (wrapped) with whole-card pages.
      const heights = deck.map((c, i) => cardDetailHeight(c, locale, area.w, i + 1));
      const avail = Math.max(1, h - 1);
      let pages = paginateByRows(heights, avail);
      if (pages.length > 1) pages = paginateByRows(heights, Math.max(1, avail - 1));
      const totalPages = Math.max(1, pages.length);
      const page = Math.min(Math.max(0, overlay.page), totalPages - 1);
      overlay.page = page;
      overlay.pages = totalPages;
      const indices = pages[page] ?? [];
      for (const idx of indices) {
        cardDetail(area, deck[idx], locale, { number: idx + 1 });
        area.skip(1);
      }
      area.row = h - 1;
      drawPagerFooter(
        area,
        locale,
        ui(locale, 'over.page', { page: page + 1, pages: totalPages }),
        totalPages > 1 ? { kind: 'page', delta: -1 } : undefined,
        totalPages > 1 ? { kind: 'page', delta: 1 } : undefined,
        { kind: 'closeOverlay' },
      );
      return;
    }
    const lines: { segs: Seg[] }[] = [];
    for (let i = 0; i < deck.length; i++) {
      const c = deck[i];
      const segs = cardHeadSegs(c, locale, { number: i + 1 });
      segs.push({ text: ' — ', st: { fg: C.muted } });
      segs.push({ text: String(c.description ?? '').replace(/\n/g, ' '), st: { fg: C.fg } });
      lines.push({ segs });
      const note = enchantmentNote(c, locale);
      if (note) lines.push({ segs: [{ text: `    ${note}`, st: { fg: C.purple } }] });
    }
    const pageH = Math.max(1, h - 1);
    const pages = Math.max(1, Math.ceil(lines.length / pageH));
    const page = Math.min(Math.max(0, overlay.page), pages - 1);
    overlay.page = page;
    overlay.pages = pages;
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
    drawPagerFooter(
      area,
      locale,
      ui(locale, 'over.page', { page: page + 1, pages }),
      pages > 1 ? { kind: 'page', delta: -1 } : undefined,
      pages > 1 ? { kind: 'page', delta: 1 } : undefined,
      { kind: 'closeOverlay' },
    );
    return;
  }

  if (overlay.kind === 'map') {
    titleOut.title = ui(locale, 'over.mapTitle');
    const ps: MapPageState = { page: overlay.page, pages: 1 };
    const mapArea = new Area(s, 2, y, s.cols - 4, Math.max(1, h - 1));
    paintMap(mapArea, step, locale, ps, {
      readonly: true,
      fullMap: st.full_map ?? view.mapData ?? null,
      drawFooter: false,
    });
    const total = Math.max(1, ps.pages);
    const page = Math.min(Math.max(0, ps.page), total - 1);
    overlay.page = page;
    overlay.pages = total;
    const footer = new Area(s, 2, y, s.cols - 4, h);
    footer.row = h - 1;
    drawPagerFooter(
      footer,
      locale,
      ui(locale, 'over.page', { page: page + 1, pages: total }),
      total > 1 ? { kind: 'page', delta: -1 } : undefined,
      total > 1 ? { kind: 'page', delta: 1 } : undefined,
      { kind: 'closeOverlay' },
    );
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
  overlay.page = page;
  overlay.pages = pages;
  for (const ln of wrapped.slice(page * pageH, (page + 1) * pageH)) {
    area.line(ln, { fg: C.fg });
  }
  area.row = h - 1;
  drawPagerFooter(
    area,
    locale,
    ui(locale, 'over.page', { page: page + 1, pages }),
    pages > 1 ? { kind: 'page', delta: -1 } : undefined,
    pages > 1 ? { kind: 'page', delta: 1 } : undefined,
    { kind: 'closeOverlay' },
  );
}

// ---------------------------------------------------------------------------
// Setup / loading
// ---------------------------------------------------------------------------

function saveSummaryText(save: SaveSummary, locale: Locale): string {
  const asc = save.ascension ? ` · A${save.ascension}` : '';
  return ui(locale, 'save.summary', {
    character: characterLabel(locale, save.character),
    floor: save.floor,
    hp: save.hp,
    maxHp: save.maxHp,
    seed: save.seed,
    asc,
  });
}

function paintMenu(area: Area, view: EngineView): void {
  const locale = view.locale;
  const save = view.save;
  const compactGap = area.w < 64;
  area.skip(1);
  if (save) {
    area.wrap(ui(locale, 'menu.welcome'), { fg: C.fg });
    area.skip(1);
    area.line(ui(locale, 'menu.saveTitle'), { fg: C.dim });
    area.wrap(saveSummaryText(save, locale), { fg: C.gold, bold: true }, 2);
    if (save.inCombat) {
      area.wrap(ui(locale, save.canResetTurn ? 'menu.turnResetNote' : 'menu.inCombatNote'), { fg: C.purple }, 2);
    }
    area.skip(1);
    const y1 = area.row;
    area.segs([
      { text: ' 1. ', st: { fg: C.gold, bold: true } },
      { text: ui(locale, 'menu.continue'), st: { fg: C.white, bold: true } },
    ]);
    if (compactGap) area.skip(1);
    area.hitRows(y1, area.row, { kind: 'command', cmd: 'continue' });
    const y2 = area.row;
    area.segs([
      { text: ' 2. ', st: { fg: C.gold, bold: true } },
      { text: ui(locale, 'menu.newRun'), st: { fg: C.white, bold: true } },
    ]);
    if (compactGap) area.skip(1);
    area.hitRows(y2, area.row, { kind: 'command', cmd: 'new' });
    area.skip(1);
    area.wrap(ui(locale, 'menu.hint'), { fg: C.dim });
  } else {
    const y0 = area.row;
    area.segs([
      { text: ' 1. ', st: { fg: C.gold, bold: true } },
      { text: ui(locale, 'menu.newRun'), st: { fg: C.white, bold: true } },
    ]);
    if (compactGap) area.skip(1);
    area.hitRows(y0, area.row, { kind: 'command', cmd: 'new' });
  }
}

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
    const compactGap = area.w < 64;
    const y0 = area.row;
    area.segs([
      { text: ` ${i + 1}. `, st: { fg: selected ? C.gold : C.muted, bold: selected } },
      { text: `${selected ? '▸ ' : '  '}${ui(locale, key)}`, st: { fg: selected ? C.gold : C.fg, bold: selected } },
      { text: `  (${id})`, st: { fg: C.dim } },
    ]);
    if (compactGap) area.skip(1);
    area.hitRows(y0, area.row, { kind: 'command', cmd: String(i + 1) });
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
  const startY = area.row;
  area.line(ui(locale, 'setup.start'), { fg: C.green });
  area.hitRows(startY, area.row, { kind: 'command', cmd: 'start' });
  area.line(ui(locale, 'setup.hint'), { fg: C.dim });
  if (view.save) {
    area.skip(1);
    area.wrap(ui(locale, 'setup.saveHint', { summary: saveSummaryText(view.save, locale) }), { fg: C.cyan });
    const homeY = area.row;
    area.line(ui(locale, 'setup.backHome'), { fg: C.gold });
    area.hitRows(homeY, area.row, { kind: 'command', cmd: 'home' });
  }
}

function paintRun(area: Area, view: EngineView, step: Step): void {
  if (view.overlay) return; // overlay painted separately over the box
  paintMain(area, view, step);
}

/** Right-hand action log column (shown on wide terminals). */
function paintLogPanel(s: Screen, view: EngineView, x: number, y: number, w: number, h: number): void {
  const locale = view.locale;
  s.box(x, y, w, h, ui(locale, 'log.title'), { fg: C.border }, { fg: C.gold, bold: true });
  const area = new Area(s, x + 2, y + 1, Math.max(4, w - 4), Math.max(1, h - 2));
  const lines: { text: string; st: Style }[] = [];
  for (const entry of view.log) {
    const st: Style = entry.kind === 'action' ? { fg: C.gold, bold: true } : { fg: C.fg };
    for (const ln of wrapText(entry.text, area.w)) lines.push({ text: ln, st });
  }
  if (lines.length === 0) {
    area.line(ui(locale, 'log.empty'), { fg: C.dim });
    return;
  }
  for (const ln of lines.slice(-area.h)) area.line(ln.text, ln.st);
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
      return ui(locale, 'combat.hint') + (view.listPages > 1 ? ui(locale, 'pager.inline') : '');
    case 'map_select':
      return ui(locale, 'map.hint') + (view.listPages > 1 ? ui(locale, 'pager.inline') : '');
    case 'card_reward':
      return ui(locale, 'reward.hint', { skip: s.can_skip === false ? '' : ui(locale, 'reward.skipAllowed') }) + (view.listPages > 1 ? ui(locale, 'pager.inline') : '');
    case 'event_choice':
      return ui(locale, 'event.hint');
    case 'rest_site':
      return ui(locale, 'rest.hint');
    case 'shop':
      return ui(locale, 'shop.hint');
    case 'card_select': {
      const min = Number(s.min_select ?? 1);
      const canSkip = s.can_skip === true || min === 0 || (s.options ?? []).some((o: any) => o.action === 'skip_select' && o.enabled !== false);
      return ui(locale, 'cardSelect.hint', { skip: canSkip ? ui(locale, 'cardSelect.skip') : '' }) + (view.listPages > 1 ? ui(locale, 'pager.inline') : '');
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
  const s = new Screen(Math.max(40, cols), Math.max(12, rows));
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
      // Clicking anywhere on the overlay closes it; pager buttons painted below sit on top.
      s.addHit({ x: 0, y, w: s.cols, h, action: { kind: 'closeOverlay' } });
      paintOverlay(s, view, y + 1, h - 2, overlayTitle);
      // Repaint the box border with title (title cells overwrite the top border)
      s.box(0, y, s.cols, h, truncate(overlayTitle.title, Math.max(4, s.cols - 8)), { fg: C.border }, { fg: C.gold, bold: true });
      void inner;
      drawRoomBar(s, view, roomKind(step, view.locale));
    } else {
      const showLog = s.cols >= 100;
      const logW = showLog ? Math.min(40, Math.max(26, Math.floor(s.cols * 0.24))) : 0;
      const mainW = showLog ? s.cols - logW - 1 : s.cols;
      s.box(0, 2, mainW, s.rows - 4, truncate(title, Math.max(4, mainW - 8)), { fg: C.border }, { fg: C.gold, bold: true });
      drawRoomBar(s, view, roomKind(step, view.locale), mainW - 1);
      const area = new Area(s, 2, 3, mainW - 4, s.rows - 6);
      paintRun(area, view, step);
      if (showLog) paintLogPanel(s, view, mainW + 1, 2, logW, s.rows - 4);
    }
  } else {
    drawTopBar(s, view);
    const y = 2;
    const h = s.rows - 4;
    if (view.phase === 'setup') {
      s.box(0, y, s.cols, h, ui(view.locale, 'setup.title'), { fg: C.border }, { fg: C.gold, bold: true });
      paintSetup(new Area(s, 2, y + 1, s.cols - 4, h - 2), view);
    } else if (view.phase === 'menu') {
      s.box(0, y, s.cols, h, ui(view.locale, 'menu.title'), { fg: C.border }, { fg: C.gold, bold: true });
      paintMenu(new Area(s, 2, y + 1, s.cols - 4, h - 2), view);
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
