/**
 * Terminal renderer: turns GameApp state into an ANSI frame for xterm.js.
 * Layout follows the reference TUI: top status bar, main panels (Enemies / Hand / Piles)
 * with a Log column on the right, then a message line and an input line.
 */

import { localeName, t } from '../i18n';
import {
  ancientEpithet,
  ancientName,
  cardName,
  cardText,
  cardTypeIcon,
  costLabel,
  eventOptionText,
  eventPageText,
  eventTitle,
  potionDesc,
  powerDesc,
  relicDesc,
} from '../i18n/describe';
import {
  type CardInst,
  type Combat,
  type Creature,
  type MonsterInst,
  type PlayerState,
} from '../game/combat';
import { getCardDef, getPotionDef } from '../game/registry';
import { RunState, type MapNode, type RoomState } from '../game/run';
import { C, Screen, displayWidth, truncate, wrapText } from './screen';
import { ALL_CHARACTERS, renderLogEntry, type AppState } from './app';

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** Localized "Map — Act N: <name>" header for the current act. */
function mapTitle(run: RunState): string {
  return t('map.actTitle', { act: run.actIndex + 1, name: t(`act.${run.actId}`) });
}

function hpColor(hp: number, max: number): string {
  const r = max > 0 ? hp / max : 0;
  return r > 0.5 ? C.hpHigh : r > 0.25 ? C.hpMid : C.hpLow;
}

function hpBar(hp: number, max: number, width = 10): string {
  const r = max > 0 ? clamp(hp / max, 0, 1) : 0;
  const filled = Math.round(r * width);
  return '[' + '█'.repeat(filled) + '░'.repeat(Math.max(0, width - filled)) + ']';
}

function prettyId(id: string): string {
  return id.replace(/_/g, ' ');
}

// ---------------------------------------------------------------------------
// Intent / status text
// ---------------------------------------------------------------------------

function intentText(m: MonsterInst | null | undefined, target: Creature): string {
  const move = m?.nextMove;
  if (!move || move.intents.length === 0) return t('intent.unknown');
  const parts: string[] = [];
  for (const it of move.intents) {
    switch (it.kind) {
      case 'attack': {
        const dmg = it.damage ?? 0;
        const hits = it.hits ?? 1;
        parts.push(hits > 1 ? t('intent.attackHits', { dmg, hits }) : t('intent.attack', { dmg }));
        break;
      }
      case 'attackDefend':
        parts.push(t('intent.attackDefend', { dmg: it.damage ?? 0 }));
        break;
      case 'attackDebuff':
        parts.push(t('intent.attackDebuff', { dmg: it.damage ?? 0 }));
        break;
      case 'defend':
        parts.push(t('intent.defend'));
        break;
      case 'buff':
        parts.push(t('intent.buff'));
        break;
      case 'debuff':
        parts.push(t('intent.debuff'));
        break;
      case 'strongDebuff':
        parts.push(t('intent.strongDebuff'));
        break;
      case 'status':
        parts.push(t('intent.status'));
        break;
      case 'sleep':
        parts.push(t('intent.sleep'));
        break;
      case 'summon':
        parts.push(t('intent.summon'));
        break;
      case 'stun':
        parts.push(t('intent.stun'));
        break;
      case 'heal':
        parts.push('+HP');
        break;
      default:
        parts.push(t('intent.unknown'));
    }
  }
  void target;
  return parts.join(' + ');
}

function statusLine(cr: Creature): string {
  const out: string[] = [];
  for (const p of cr.powers) {
    if (!p.amount && p.defId !== 'barricade') continue;
    const name = t(`power.${p.defId}`);
    out.push(p.amount ? `${name} ${p.amount}` : name);
  }
  return out.join('  ');
}

// ---------------------------------------------------------------------------
// Top bar
// ---------------------------------------------------------------------------

function playerOf(state: AppState): PlayerState | null {
  return state.run ? state.run.player : null;
}

function drawTopBar(s: Screen, state: AppState): void {
  const y = 0;
  const w = s.cols;
  // background band
  for (let x = 0; x < w; x++) s.setCell(x, y, ' ', { bg: '#141210' });
  const run = state.run;
  const p = run?.player;
  let x = s.put(1, y, '⚔ ', { fg: C.gold, bg: '#141210' });
  x = s.put(x, y, t('app.title'), { fg: C.white, bold: true, bg: '#141210' }, w - 2);
  if (!run || !p) return;
  const sep = '  │  ';
  const sepSt = { fg: C.muted, bg: '#141210' };
  const combat = run.room?.type === 'combat' ? run.room.combat : null;
  // During a fight the live creature owns the current HP; run.player is only synced when
  // the combat ends, so reading it here would leave the health display stale.
  const hpNow = combat ? combat.playerCreature.hp : p.hp;
  const hpMax = combat ? combat.playerCreature.maxHp : p.maxHp;
  const segs: { text: string; st: any }[] = [];
  segs.push({ text: `♥ ${hpNow}/${hpMax}`, st: { fg: hpColor(hpNow, hpMax), bg: '#141210', bold: true } });
  if (combat) {
    if (combat.playerCreature.block > 0) segs.push({ text: `⛨ ${combat.playerCreature.block}`, st: { fg: C.cyan, bg: '#141210', bold: true } });
    segs.push({ text: `⚡ ${combat.energy}/${combat.maxEnergy}`, st: { fg: C.yellow, bg: '#141210', bold: true } });
  }
  segs.push({ text: `◈ ${p.gold}`, st: { fg: C.gold, bg: '#141210' } });
  segs.push({ text: `🂠 ${p.deck.length}`, st: { fg: C.blue, bg: '#141210' } });
  segs.push({ text: `▤ ${t('map.floor', { floor: run.floor })}`, st: { fg: C.gray, bg: '#141210' } });
  // right-aligned relics count; fit segments in remaining width
  const relicTxt = `🏺 ${p.relics.length}`;
  const limit = w - 2 - displayWidth(relicTxt) - 3;
  for (const seg of segs) {
    if (x + displayWidth(sep) + displayWidth(seg.text) > limit) break;
    x = s.put(x, y, sep, sepSt, w);
    x = s.put(x, y, seg.text, seg.st, w);
  }
  s.putRight(w - 2, y, relicTxt, { fg: C.purple, bg: '#141210' }, x + 2);
}

/** Second row: current room title + potion quick bar. */
function drawRoomBar(s: Screen, state: AppState): void {
  const run = state.run;
  if (!run) return;
  const y = 1;
  const w = s.cols;
  let title = '';
  let tone = C.gold;
  const room = run.room;
  if (!room) {
    title = mapTitle(run);
    tone = C.gold;
  } else if (room.type === 'combat') {
    title = `${t('room.' + (room.combat.roomType as any))} — ${t(`encounter.${room.encounter.id}`)}`;
    tone = C.red;
  } else if (room.type === 'ancient') {
    const ep = ancientEpithet(room.ancient.eventId);
    title = `✦ ${ancientName(room.ancient.eventId)}${ep ? ` — ${ep}` : ''}`;
    tone = C.gold;
  } else if (room.type === 'reward') title = t('reward.title');
  else if (room.type === 'rest') title = t('rest.title');
  else if (room.type === 'shop') title = t('shop.title');
  else if (room.type === 'treasure') title = t('treasure.title');
  else if (room.type === 'event') title = eventTitle(room.event.id);
  else if (room.type === 'over') title = room.won ? t('over.victory') : t('over.defeat');
  const p = run.player;
  // potion quick bar on the right (combat and reward rooms)
  let potionTxt = '';
  if (room?.type === 'combat' || room?.type === 'reward') {
    const parts: string[] = [];
    for (let i = 0; i < p.maxPotionSlots; i++) {
      const pot = p.potions[i];
      parts.push(pot ? `[${i + 1}] ${t(`potion.${pot.defId}`)}` : `[${i + 1}] —`);
    }
    potionTxt = '🧪 ' + parts.join('  ');
  }
  let x = s.put(1, y, title, { fg: tone, bold: true }, w - 1);
  if (potionTxt) {
    const pw = displayWidth(potionTxt);
    if (x + pw + 2 <= w - 1) s.putRight(w - 1, y, potionTxt, { fg: C.cyan });
  }
}

// ---------------------------------------------------------------------------
// Splash
// ---------------------------------------------------------------------------

const LOGO = [
  '╔══════════════════════════════════════════════╗',
  '║                                              ║',
  '║      S L A Y   T H E   S P I R E             ║',
  '║                  ·  2  ·                     ║',
  '║                                              ║',
  '╚══════════════════════════════════════════════╝',
];

function drawSplash(s: Screen, availH: number): void {
  // Build the splash as a list of rows; `null` entries are blank spacer rows that get
  // dropped when the terminal is too short (the bottom message/input bar always stays).
  type Line = { text: string; st: any } | null;
  const rowsOut: Line[] = [];
  if (s.cols >= 72) {
    for (let i = 0; i < LOGO.length; i++) {
      const st: any = i === 3 ? { fg: C.red, bold: true } : i === 0 || i === 5 ? { fg: C.borderBright, bold: true } : { fg: C.gold, bold: true };
      rowsOut.push({ text: LOGO[i]!, st });
    }
  } else {
    rowsOut.push({ text: 'SLAY THE SPIRE 2', st: { fg: C.gold, bold: true } });
  }
  rowsOut.push(null);
  rowsOut.push({ text: t('app.subtitle'), st: { fg: C.red, bold: true } });
  rowsOut.push(null);
  rowsOut.push({ text: t('app.tagline'), st: { fg: C.dim } });
  rowsOut.push(null);
  rowsOut.push({ text: t('ui.pressEnter'), st: { fg: C.white, bold: true } });
  rowsOut.push(null);
  rowsOut.push({ text: t('ui.langLine', { lang: localeLabel() }), st: { fg: C.cyan } });
  if (s.cols >= 80) {
    rowsOut.push(null);
    rowsOut.push({ text: t('app.disclaimer'), st: { fg: C.muted } });
  }
  const compact = rowsOut.length > availH;
  const lines = (compact ? rowsOut.filter((r): r is { text: string; st: any } => r !== null) : rowsOut) as Line[];
  const y0 = Math.max(0, Math.floor((availH - lines.length) / 2));
  lines.forEach((ln, i) => {
    if (ln) s.putCenter(0, y0 + i, s.cols, ln.text, ln.st);
  });
}

function localeLabel(): string {
  return localeName();
}

// ---------------------------------------------------------------------------
// Setup screen
// ---------------------------------------------------------------------------

function drawSetup(s: Screen, state: AppState): void {
  const boxW = Math.min(s.cols - 4, 86);
  const x = Math.max(2, Math.floor((s.cols - boxW) / 2));
  const boxH = Math.min(s.rows - 6, 26);
  const y = 2;
  s.box(x, y, boxW, boxH, t('setup.title'), { bg: '#11100e' }, { fg: C.gold, bold: true });
  let cy = y + 2;
  const lx = x + 3;
  const vx = x + 22;
  s.put(lx, cy, t('setup.character'), { fg: C.dim });
  s.put(vx, cy, t(`char.${state.setup.characterId}`), { fg: C.gold, bold: true });
  cy += 2;

  // character list
  for (const c of ALL_CHARACTERS) {
    if (cy >= y + boxH - 7) break;
    const selected = c.id === state.setup.characterId;
    const mark = selected ? '▸' : ' ';
    const name = t(`char.${c.id}`);
    const st = c.locked ? { fg: C.muted } : selected ? { fg: C.white, bold: true } : { fg: C.fg };
    let cx = s.put(x + 2, cy, mark, { fg: C.gold });
    cx = s.put(cx + 1, cy, name, st);
    if (c.locked) s.put(cx + 2, cy, `(${t('setup.locked')})`, { fg: C.muted, dim: true });
    else if (selected) s.put(cx + 2, cy, t(`char.desc.${c.id}`) && c.id === 'ironclad' ? t('char.desc.ironclad') : '', { fg: C.dim });
    cy++;
  }
  cy += 1;
  if (cy < y + boxH - 6) {
    s.put(lx, cy, t('setup.ascension'), { fg: C.dim });
    s.put(vx, cy, `${state.setup.ascension}`, { fg: C.yellow, bold: true });
    cy++;
  }
  if (cy < y + boxH - 5) {
    s.put(lx, cy, t('setup.seed'), { fg: C.dim });
    s.put(vx, cy, state.setup.seed || '—', { fg: C.cyan });
    cy++;
  }
  cy += 1;
  for (const ln of wrapText(t('setup.ascHint'), boxW - 6)) {
    if (cy >= y + boxH - 1) break;
    s.put(lx, cy++, ln, { fg: C.muted }, x + boxW - 2);
  }
  cy += 1;
  for (const ln of wrapText(t('setup.hint'), boxW - 6)) {
    if (cy >= y + boxH - 1) break;
    s.put(lx, cy++, ln, { fg: C.dim }, x + boxW - 2);
  }
}

// ---------------------------------------------------------------------------
// Map
// ---------------------------------------------------------------------------

const NODE_CHAR: Record<string, { ch: string; color: string }> = {
  monster: { ch: 'M', color: C.red },
  elite: { ch: 'E', color: C.orange },
  boss: { ch: 'B', color: C.red },
  rest: { ch: 'R', color: C.green },
  shop: { ch: '$', color: C.gold },
  treasure: { ch: 'T', color: C.yellow },
  unknown: { ch: '?', color: C.cyan },
};

// Box-drawing lookup for edge cells. Bitmask: D=2 (line continues down to the
// lower node), L=4 (continues left), R=8 (continues right).
const EDGE_CHARS: Record<number, string> = {
  2: '│',
  4: '─',
  6: '┐',
  8: '─',
  10: '┌',
  12: '─',
  14: '┬',
};

function drawMap(s: Screen, state: AppState, ax: number, ay: number, aw: number, ah: number): void {
  const run = state.run!;
  const map = run.map;
  const selectableNodes = run.selectable();
  const selectable = new Set(selectableNodes.map((n) => n.id));
  const optionIndex = new Map<number, number>();
  selectableNodes.forEach((n, i) => optionIndex.set(n.id, i + 1));
  const cols = map.width;
  const rowCount = map.height + 1; // rows 0..14 + boss
  const needBody = rowCount * 2 - 1; // node line + connector line per row

  const nodeLabel = (n: MapNode): string => {
    const info = NODE_CHAR[n.type] ?? NODE_CHAR.monster!;
    let label = info.ch;
    if (selectable.has(n.id)) label = `${optionIndex.get(n.id)}:${info.ch}`;
    if (run.current?.id === n.id) label = '@' + label;
    return label;
  };
  const nodeStyle = (n: MapNode): Record<string, unknown> => {
    const info = NODE_CHAR[n.type] ?? NODE_CHAR.monster!;
    const isSel = selectable.has(n.id);
    const isCur = run.current?.id === n.id;
    return isSel
      ? { fg: C.black, bg: C.gold, bold: true }
      : isCur
        ? { fg: C.white, bold: true, underline: true }
        : n.visited
          ? { fg: C.muted, dim: true }
          : { fg: info.color };
  };
  const rowIds = (r: number): number[] =>
    r === map.height ? (map.rows[map.height] ?? [map.bossId]) : (map.rows[r] ?? []);

  /** Connected layout: each map row is a node line followed by a connector line routing
   *  every edge (parent -> child) with box-drawing characters. `left` is the content edge. */
  const drawConnected = (left: number, top: number, width: number, rowLabelY: number): void => {
    const cellW = clamp(Math.floor(width / cols), 5, 12);
    const startX = left + Math.max(0, Math.floor((width - cols * cellW) / 2));
    const anchor = (col: number) => startX + col * cellW + Math.floor((cellW - 1) / 2);
    let cy = top;

    const drawNodeRow = (r: number): void => {
      for (const id of rowIds(r)) {
        const n = run.node(id);
        const label = nodeLabel(n);
        const x0 = anchor(n.col) - Math.floor(label.length / 2);
        s.put(x0, cy, label, nodeStyle(n), left + width);
      }
      // row number, right-aligned in the gutter left of the first column
      if (r > 0 && anchor(0) >= left + 3) {
        const num = String(r);
        s.put(left + 2 - num.length, cy, num, { fg: C.muted });
      }
      cy++;
    };

    const drawBand = (upperRow: number, lowerRow: number): void => {
      const upper = new Set(rowIds(upperRow));
      const cells = new Map<number, { mask: number; style: Record<string, unknown> }>();
      const add = (px: number, bits: number, style: Record<string, unknown>): void => {
        const cur = cells.get(px);
        if (!cur) {
          cells.set(px, { mask: bits, style });
          return;
        }
        cur.mask |= bits;
        if (Number(style.priority ?? 0) > Number(cur.style.priority ?? 0)) cur.style = style;
      };
      for (const lid of rowIds(lowerRow)) {
        const low = run.node(lid);
        for (const uid of low.children) {
          if (!upper.has(uid)) continue;
          const up = run.node(uid);
          const xu = anchor(up.col);
          const xl = anchor(low.col);
          // Highlight the edges leaving the player's current node toward the rooms they may enter.
          const frontier = run.current?.id === low.id && selectable.has(uid);
          const st: Record<string, unknown> = frontier
            ? { fg: C.gold, bold: true, priority: 2 }
            : low.visited && up.visited
              ? { fg: C.muted, priority: 0 }
              : { fg: C.dim, priority: 1 };
          if (xu === xl) {
            add(xu, 2, st);
          } else if (xu < xl) {
            add(xu, 2 | 8, st);
            for (let px = xu + 1; px < xl; px++) add(px, 4 | 8, st);
            add(xl, 4 | 2, st);
          } else {
            add(xu, 2 | 4, st);
            for (let px = xl + 1; px < xu; px++) add(px, 4 | 8, st);
            add(xl, 8 | 2, st);
          }
        }
      }
      for (const [px, cell] of cells) {
        s.put(px, cy, EDGE_CHARS[cell.mask] ?? '─', cell.style, left + width);
      }
      cy++;
    };

    drawNodeRow(map.height);
    for (let r = map.height; r >= 1; r--) {
      drawBand(r, r - 1);
      drawNodeRow(r - 1);
    }
    void rowLabelY;
  };

  // ---- Layout A: boxed map with legend, when the terminal is tall enough ----
  const boxW = Math.min(aw - 4, 100);
  const legendLines = wrapText(t('map.legend'), boxW - 4);
  const boxH = needBody + 2 + legendLines.length;
  if (ah >= boxH) {
    const bx = ax + Math.floor((aw - boxW) / 2);
    const by = ay + Math.floor((ah - boxH) / 2);
    s.box(bx, by, boxW, boxH, mapTitle(run), {}, { fg: C.gold, bold: true });
    drawConnected(bx + 2, by + 1, boxW - 4, 0);
    let ly = by + boxH - 1 - legendLines.length;
    for (const line of legendLines) {
      if (ly >= by + boxH - 1) break;
      s.put(bx + 2, ly++, line, { fg: C.dim }, bx + boxW - 1);
    }
    return;
  }

  // ---- Layout B: borderless map using the full area (no room for the legend) ----
  if (ah >= needBody) {
    const tightLeft = ax + 1;
    drawConnected(tightLeft, ay, aw - tightLeft + ax - 1, 0);
    // Title shares the top line with the boss node when there is room to its left.
    const title = mapTitle(run);
    const boss = run.node(map.bossId);
    const cellW = clamp(Math.floor((aw - tightLeft + ax - 1) / cols), 5, 12);
    const startX = tightLeft + Math.max(0, Math.floor((aw - tightLeft + ax - 1 - cols * cellW) / 2));
    const bossX = startX + boss.col * cellW + Math.floor((cellW - 1) / 2);
    const room = bossX - 2 - (tightLeft + 3);
    if (room >= 10) s.put(tightLeft + 3, ay, truncate(title, room), { fg: C.gold, bold: true });
    // If there are spare lines below, still show the legend.
    const spare = ah - needBody;
    if (spare >= legendLines.length) {
      let ly = ay + ah - legendLines.length;
      for (const line of legendLines) s.put(ax + 2, ly++, line, { fg: C.dim }, ax + aw - 1);
    }
    return;
  }

  // ---- Layout C: compact single-line fallback for very short terminals ----
  const compactBoxW = Math.min(aw - 2, 100);
  const compactLegend = wrapText(t('map.legend'), compactBoxW - 4);
  const compactH = Math.min(ah, rowCount + 3 + compactLegend.length);
  const bx = ax + Math.floor((aw - compactBoxW) / 2);
  const by = ay + Math.floor((ah - compactH) / 2);
  s.box(bx, by, compactBoxW, compactH, mapTitle(run), {}, { fg: C.gold, bold: true });
  const innerW = compactBoxW - 4;
  const cellW = Math.max(4, Math.floor(innerW / cols));
  const startX = bx + 2 + Math.max(0, Math.floor((innerW - cols * cellW) / 2));
  const legendTop = by + compactH - 1 - compactLegend.length;
  let cy = by + 1;
  const renderRow = (rowIdx: number): void => {
    if (cy >= legendTop) return;
    for (const id of rowIds(rowIdx)) {
      const n = run.node(id);
      s.put(startX + n.col * cellW, cy, nodeLabel(n), nodeStyle(n), bx + compactBoxW - 1);
    }
    if (rowIdx > 0) s.put(bx + 1, cy, String(rowIdx), { fg: C.muted });
    cy += 1;
  };
  renderRow(map.height);
  for (let r = map.height - 1; r >= 0; r--) renderRow(r);
  let ly = legendTop;
  for (const line of compactLegend) {
    if (ly >= by + compactH - 1) break;
    s.put(bx + 2, ly++, line, { fg: C.dim }, bx + compactBoxW - 1);
  }
}

// ---------------------------------------------------------------------------
// Combat panels
// ---------------------------------------------------------------------------

function drawEnemies(s: Screen, combat: Combat, x: number, y: number, w: number, h: number, state: AppState): void {
  s.box(x, y, w, h, t('combat.enemies'), {}, { fg: C.red, bold: true });
  const targeting = state.pending?.kind === 'target' || state.pending?.kind === 'potionTarget';
  const enemies = combat.enemies;
  // Target numbers always follow the alive enemies so "2 3" (card 2 on enemy 3) matches
  // the numbers shown here both before and during target selection.
  const aliveList = combat.hittableEnemies();
  let cy = y + 1;
  const maxY = y + h - 1;
  for (let i = 0; i < enemies.length; i++) {
    if (cy + 1 >= maxY) break;
    const e = enemies[i]!;
    const alive = e.alive;
    const pos = aliveList.indexOf(e) + 1;
    const idx = targeting ? (alive ? `[${pos}] ` : '    ') : alive ? `${pos}. ` : '   ';
    const name = t(`monster.${e.monster!.defId}`);
    const nameSt: any = alive ? { fg: C.white, bold: true } : { fg: C.muted, dim: true };
    let cx = s.put(x + 2, cy, idx, { fg: C.gold, bold: targeting }, y + w - 1);
    cx = s.put(cx, cy, name, nameSt, x + w - 1);
    if (alive) {
      cx = s.put(cx + 2, cy, 'HP ', { fg: C.dim });
      cx = s.put(cx, cy, `${e.hp}/${e.maxHp}`, { fg: hpColor(e.hp, e.maxHp), bold: true });
      cx = s.put(cx + 1, cy, hpBar(e.hp, e.maxHp, Math.min(12, Math.max(5, Math.floor(w / 5)))), { fg: hpColor(e.hp, e.maxHp) });
      if (e.block > 0) {
        cx = s.put(cx + 2, cy, `⛨ ${e.block}`, { fg: C.cyan, bold: true });
      }
    } else {
      s.put(cx + 2, cy, '✖', { fg: C.muted });
    }
    cy++;
    if (alive && cy < maxY) {
      let tx = s.put(x + 4, cy, '↳ ', { fg: C.dim });
      tx = s.put(tx, cy, intentText(e.monster, e), { fg: C.orange, bold: true }, x + w - 1);
      const sl = statusLine(e);
      if (sl) {
        const room = x + w - 2 - displayWidth(sl);
        if (room > tx + 2) s.put(room, cy, sl, { fg: C.magenta }, x + w - 1);
      }
      cy++;
    }
    if (cy < maxY) cy++; // spacer
  }
  if (enemies.length === 0) s.put(x + 2, y + 1, t('combat.noTargets'), { fg: C.dim });
}

function cardLine(s: Screen, card: CardInst, x: number, y: number, maxX: number, opts: { index?: number; selected?: boolean; dim?: boolean; showCost?: boolean } = {}): number {
  const def = getCardDef(card.defId);
  const name = cardName(card);
  const cost = opts.showCost === false ? '' : def.type === 'Curse' ? '    ' : `[${costLabel(card.cost)}] `;
  const typeIcon = cardTypeIcon(def.type);
  const typeColor = def.type === 'Attack' ? C.red : def.type === 'Skill' ? C.blue : def.type === 'Power' ? C.gold : C.gray;
  let cx = x;
  const dim = opts.dim === true;
  if (opts.index !== undefined) {
    cx = s.put(cx, y, `${opts.index}. `, { fg: C.gold, bold: true }, maxX);
  }
  cx = s.put(cx, y, cost, { fg: C.yellow, bold: true }, maxX);
  cx = s.put(cx, y, `${typeIcon} `, { fg: typeColor, bold: true }, maxX);
  cx = s.put(cx, y, name, dim ? { fg: C.muted } : { fg: opts.selected ? C.gold : C.white, bold: true }, maxX);
  return cx;
}

function cardBody(card: CardInst, combat: Combat | null = null): string {
  return cardText(card, { withKeywords: true, combat });
}

/** Draw a card body line, highlighting `*…*` spans (live-computed damage numbers). */
function putCardLine(s: Screen, x: number, y: number, text: string, st: any, maxX: number): number {
  let cx = x;
  let last = 0;
  const re = /\*([^*]+)\*/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) cx = s.put(cx, y, text.slice(last, m.index), st, maxX);
    const hot = st.dim ? { ...st, bold: true } : { ...st, fg: C.yellow, bold: true };
    cx = s.put(cx, y, m[0], hot, maxX);
    last = m.index + m[0].length;
  }
  if (last < text.length) cx = s.put(cx, y, text.slice(last), st, maxX);
  return cx;
}

function drawHand(s: Screen, combat: Combat, x: number, y: number, w: number, h: number): void {
  s.box(x, y, w, h, t('combat.hand', { turn: combat.turn }), {}, { fg: C.gold, bold: true });
  let cy = y + 1;
  const maxY = y + h - 1;
  const innerW = w - 4;
  if (combat.hand.length === 0) {
    s.put(x + 2, cy, t('combat.emptyHand'), { fg: C.dim });
    return;
  }
  for (let i = 0; i < combat.hand.length; i++) {
    if (cy >= maxY) break;
    const card = combat.hand[i]!;
    const playable = combat.canPlayCard(card, null) === null || (combat.hittableEnemies().length > 0 && combat.canPlayCard(card, combat.hittableEnemies()[0]!) === null);
    const def = getCardDef(card.defId);
    let cx = cardLine(s, card, x + 2, cy, x + w - 1, { index: i + 1, showCost: true });
    // cost/summary right side
    const rightTxt = `${t('card.' + card.defId) === card.defId ? prettyId(card.defId) : ''}`;
    void rightTxt;
    if (!playable) {
      s.put(cx + 1, cy, `(✖)`, { fg: C.muted, dim: true }, x + w - 1);
    } else {
      // show actual cost if modified (e.g. free attack)
      const eff = combat.effectiveCost(card);
      if (eff !== card.cost) s.put(cx + 1, cy, `→ [${costLabel(eff)}]`, { fg: C.green, bold: true }, x + w - 1);
    }
    cy++;
    if (cy >= maxY) break;
    const body = cardBody(card, combat);
    if (body) {
      const lines = wrapText(body, innerW - 2);
      // fit up to 2 lines per card
      const bodySt = { fg: playable ? C.fg : C.muted, dim: !playable };
      for (let li = 0; li < Math.min(lines.length, 2); li++) {
        if (cy >= maxY) break;
        putCardLine(s, x + 5, cy, lines[li]!, bodySt, x + w - 1);
        cy++;
      }
      if (lines.length > 2 && cy < maxY) {
        s.put(x + 5, cy, '…', { fg: C.muted });
        cy++;
      }
    }
    void def;
  }
}

function drawPiles(s: Screen, combat: Combat, x: number, y: number, w: number, h: number): void {
  s.box(x, y, w, h, '', {}, {});
  const line = t('combat.piles', {
    draw: combat.drawPile.length,
    discard: combat.discardPile.length,
    exhaust: combat.exhaustPile.length,
  });
  // Pack the three "[key] view <pile>: N" segments into up to two lines, breaking only at
  // the wide gaps between segments so a single key/label never splits mid-phrase.
  const innerW = w - 4;
  const segments = line.split(/\s{3,}/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const seg of segments) {
    const cand = cur ? `${cur}   ${seg}` : seg;
    if (cur && displayWidth(cand) > innerW) {
      lines.push(cur);
      cur = seg;
    } else {
      cur = cand;
    }
  }
  if (cur) lines.push(cur);
  const shown = lines.slice(0, Math.max(1, h - 2));
  const startY = y + (shown.length >= 2 ? 1 : Math.floor(h / 2));
  shown.forEach((ln, i) => s.put(x + 2, startY + i, truncate(ln, innerW), { fg: C.dim }, x + w - 1));
}

function drawLog(s: Screen, combat: Combat | null, run: RunState | null, x: number, y: number, w: number, h: number): void {
  s.box(x, y, w, h, t('combat.log'), {}, { fg: C.dim, bold: true });
  const innerW = w - 4;
  const lines: { text: string; st: any }[] = [];
  const entries = combat ? combat.log : [];
  for (const e of entries) {
    const txt = renderLogEntry(e);
    const tone = (e as any).tone as string | undefined;
    const color = tone === 'system' ? C.gold : tone === 'player' ? C.cyan : tone === 'enemy' ? C.red : tone === 'good' ? C.green : tone === 'bad' ? C.red : C.fg;
    for (const ln of wrapText('· ' + txt, innerW)) lines.push({ text: ln, st: { fg: color } });
  }
  if (lines.length === 0 && run && run.room && run.room.type === 'over') {
    lines.push({ text: run.room.won ? t('log.victory') : t('log.defeat'), st: { fg: run.room.won ? C.green : C.red, bold: true } });
  }
  const visible = lines.slice(-(h - 2));
  let cy = y + 1;
  for (const ln of visible) {
    if (cy >= y + h - 1) break;
    s.put(x + 2, cy++, ln.text, ln.st, x + w - 1);
  }
}

// ---------------------------------------------------------------------------
// Room views
// ---------------------------------------------------------------------------

function drawCombat(s: Screen, state: AppState, x: number, y: number, w: number, h: number): void {
  const run = state.run!;
  const room = run.room as Extract<RoomState, { type: 'combat' }>;
  const combat = room.combat;
  const logW = w >= 100 ? clamp(Math.floor(w * 0.3), 30, 46) : 0;
  const leftW = logW > 0 ? w - logW - 1 : w;
  const avail = h;
  const pilesH = 4;
  // Each enemy block is: name/HP line + intent line + one spacer row (the last spacers are
  // dropped), plus title and bottom border: 3 * n + 1 rows shows every enemy. Enemies take
  // priority over the hand when space is tight (the hand keeps at least 4 rows).
  const wantedEnemiesH = Math.max(4, combat.enemies.length * 3 + 1);
  const enemiesH = Math.min(wantedEnemiesH, Math.max(4, avail - pilesH - 4));
  const handH = Math.max(4, avail - enemiesH - pilesH);
  drawEnemies(s, combat, x, y, leftW, enemiesH, state);
  drawHand(s, combat, x, y + enemiesH, leftW, handH);
  drawPiles(s, combat, x, y + enemiesH + handH, leftW, pilesH);
  if (logW > 0) drawLog(s, combat, run, x + leftW + 1, y, logW, h);
}

function drawReward(s: Screen, state: AppState, x: number, y: number, w: number, h: number): void {
  const run = state.run!;
  const room = run.room as Extract<RoomState, { type: 'reward' }>;
  const r = room.reward;
  s.box(x, y, w, h, t('reward.title'), {}, { fg: C.gold, bold: true });
  let cy = y + 2;
  const cx = x + 3;
  // Gold and relic are claimed automatically when the reward screen opens (✓ marks them).
  // The potion reward is opt-in: it stays "pending" until the player types `potion`.
  const mark = '  ✓';
  s.put(cx, cy++, `◈ ${t('reward.gold', { amount: r.gold })}${r.goldTaken ? mark : ''}`, { fg: C.gold, bold: true });
  if (r.relicId) {
    s.put(
      cx,
      cy++,
      `🏺 ${t('reward.relic', { relic: t(`relic.${r.relicId}`) })}${r.relicTaken ? mark : ''}`,
      { fg: C.purple, bold: true },
    );
  }
  if (r.potionId) {
    const potion = t(`potion.${r.potionId}`);
    if (r.potionTaken) {
      s.put(cx, cy++, `🧪 ${t('reward.potion', { potion })}${mark}`, { fg: C.cyan });
    } else {
      s.put(cx, cy++, `🧪 ${t('reward.potionPending', { potion })}`, { fg: C.cyan, bold: true });
    }
  }
  cy++;
  if (r.cardChoices && r.cardChoices.length > 0) {
    s.put(cx, cy++, t('reward.cardHint'), { fg: C.dim });
    cy++;
    for (let i = 0; i < r.cardChoices.length; i++) {
      if (cy + 1 >= y + h - 2) break;
      const id = r.cardChoices[i]!;
      const def = getCardDef(id);
      const mock: CardInst = { uid: -1, defId: id, upgraded: false, vals: { ...def.base }, cost: def.cost, pile: 'none' } as unknown as CardInst;
      // mock card text uses base vals
      const taken = r.cardTaken;
      const stName: any = taken ? { fg: C.muted, dim: true } : { fg: C.white, bold: true };
      let lx = s.put(cx, cy, `${i + 1}. `, { fg: C.gold, bold: true }, x + w - 2);
      lx = s.put(lx, cy, `[${costLabel(def.cost)}] `, { fg: C.yellow, bold: true }, x + w - 2);
      lx = s.put(lx, cy, `${cardTypeIcon(def.type)} `, { fg: def.type === 'Attack' ? C.red : def.type === 'Skill' ? C.blue : C.gold }, x + w - 2);
      lx = s.put(lx, cy, t(`card.${id}`), stName, x + w - 2);
      s.put(lx + 2, cy, def.rarity, { fg: def.rarity === 'Rare' ? C.gold : def.rarity === 'Uncommon' ? C.blue : C.gray }, x + w - 2);
      cy++;
      const text = cardText(mock, { withKeywords: true });
      for (const ln of wrapText(text, w - 8)) {
        if (cy >= y + h - 3) break;
        s.put(cx + 3, cy++, ln, { fg: taken ? C.muted : C.fg, dim: taken }, x + w - 2);
      }
      cy++;
    }
  }
  let hint = r.cardTaken ? t('reward.nextHint') : t('reward.cardHint');
  if (r.potionId && !r.potionTaken) hint += `  ·  ${t('reward.potionHint')}`;
  if (run.canRerollReward()) hint += `  ·  ${t('reward.rerollHint')}`;
  if (run.canSacrificeReward()) hint += `  ·  ${t('reward.sacrificeHint')}`;
  s.put(cx, y + h - 2, hint, { fg: C.dim }, x + w - 2);
}

function drawRest(s: Screen, state: AppState, x: number, y: number, w: number, h: number): void {
  const run = state.run!;
  const room = run.room as Extract<RoomState, { type: 'rest' }>;
  s.box(x, y, w, h, t('rest.title'), {}, { fg: C.green, bold: true });
  const amount = Math.floor(run.player.maxHp * 0.3);
  let cy = y + 2;
  const used = room.rest.used;
  const restColors: Record<string, string> = { rest: C.green, smith: C.cyan, hatch: C.yellow, cook: C.orange, kindle: C.red, clone: C.purple };
  for (let i = 0; i < run.restOptions().length; i++) {
    const id = run.restOptions()[i]!;
    const text = id === 'rest' ? t('rest.rest', { amount }) : t(`rest.${id}`);
    s.put(x + 3, cy++, `[${i + 1}] ${text}`, { fg: used ? C.muted : (restColors[id] ?? C.fg), bold: !used });
  }
  cy += 2;
  s.put(x + 3, cy++, t('rest.hint'), { fg: C.dim }, x + w - 2);
  s.put(x + 3, y + h - 2, `♥ ${run.player.hp}/${run.player.maxHp}`, { fg: hpColor(run.player.hp, run.player.maxHp) });
}

function drawShop(s: Screen, state: AppState, x: number, y: number, w: number, h: number): void {
  const run = state.run!;
  const room = run.room as Extract<RoomState, { type: 'shop' }>;
  s.box(x, y, w, h, `${t('shop.title')}  ·  ◈ ${run.player.gold}`, {}, { fg: C.gold, bold: true });
  let cy = y + 2;
  const cx = x + 3;
  for (let i = 0; i < room.shop.items.length; i++) {
    if (cy >= y + h - 5) break;
    const it = room.shop.items[i]!;
    const affordable = run.player.gold >= it.price && !it.sold;
    const name = it.kind === 'card' ? t(`card.${it.id}`) : it.kind === 'relic' ? t(`relic.${it.id}`) : t(`potion.${it.id}`);
    const desc = it.kind === 'card' ? '' : it.kind === 'relic' ? relicDesc(it.id) : potionDesc(it.id);
    const icon = it.kind === 'card' ? '🂠' : it.kind === 'relic' ? '🏺' : '🧪';
    let lx = s.put(cx, cy, `${i + 1}. `, { fg: C.gold, bold: true }, x + w - 2);
    lx = s.put(lx, cy, `${icon} `, { fg: C.white }, x + w - 2);
    lx = s.put(lx, cy, name, it.sold ? { fg: C.muted, dim: true } : { fg: affordable ? C.white : C.gray, bold: true }, x + w - 2);
    const priceTxt = it.sold ? t('shop.sold') : t('shop.price', { price: it.price });
    s.put(lx + 2, cy, priceTxt, { fg: it.sold ? C.muted : affordable ? C.gold : C.red }, x + w - 2);
    cy++;
    if (desc) {
      for (const ln of wrapText(desc, w - 10)) {
        if (cy >= y + h - 4) break;
        s.put(cx + 3, cy++, ln, { fg: C.dim }, x + w - 2);
      }
    }
    cy++;
  }
  const ry = Math.min(cy, y + h - 4);
  s.put(cx, ry, `✂ ${t('shop.remove', { price: room.shop.removeUsed ? '—' : room.shop.removePrice })}`, { fg: room.shop.removeUsed ? C.muted : C.orange }, x + w - 2);
  s.put(cx, y + h - 2, t('shop.hint'), { fg: C.dim }, x + w - 2);
}

function drawAncient(s: Screen, state: AppState, x: number, y: number, w: number, h: number): void {
  const run = state.run!;
  const room = run.room as Extract<RoomState, { type: 'ancient' }>;
  const ep = ancientEpithet(room.ancient.eventId);
  const title = `✦ ${ancientName(room.ancient.eventId)}${ep ? ` — ${ep}` : ''}`;
  s.box(x, y, w, h, title, {}, { fg: C.gold, bold: true });
  const lx = x + 3;
  const maxX = x + w - 2;
  const maxY = y + h - 2;
  let cy = y + 2;
  const putWrapped = (text: string, st: any, indent: number) => {
    for (const ln of wrapText(text, w - 6 - indent)) {
      if (cy >= maxY) return;
      s.put(lx + indent, cy++, ln, st, maxX);
    }
  };
  putWrapped(t('event.choose', { name: ancientName(room.ancient.eventId) }), { fg: C.dim }, 0);
  cy++;
  for (let i = 0; i < room.ancient.options.length; i++) {
    if (cy >= maxY) break;
    const opt = room.ancient.options[i]!;
    if (opt.kind === 'locked') {
      let cx = s.put(lx, cy, `[${i + 1}] `, { fg: C.muted, bold: true }, maxX);
      cx = s.put(cx, cy, t('event.lockedOption'), { fg: C.muted, dim: true }, maxX);
      cy++;
      putWrapped(t('event.lockedDesc'), { fg: C.muted, dim: true }, 4);
      cy++;
      continue;
    }
    const label = t(opt.kind === 'cursed' ? 'event.cursed' : 'event.blessing');
    let cx = s.put(lx, cy, `[${i + 1}] `, { fg: C.gold, bold: true }, maxX);
    cx = s.put(cx, cy, t(`relic.${opt.relicId}`), { fg: opt.kind === 'cursed' ? C.red : C.cyan, bold: true }, maxX);
    s.put(cx + 2, cy, `(${label})`, { fg: opt.kind === 'cursed' ? C.red : C.dim, dim: opt.kind !== 'cursed' }, maxX);
    cy++;
    putWrapped(relicDesc(opt.relicId), { fg: C.fg }, 4);
    cy++;
  }
}

function drawEvent(s: Screen, state: AppState, x: number, y: number, w: number, h: number): void {
  const run = state.run!;
  const room = run.room as Extract<RoomState, { type: 'event' }>;
  const scene = room.event;
  s.box(x, y, w, h, eventTitle(scene.id), {}, { fg: C.cyan, bold: true });
  const lx = x + 3;
  const maxX = x + w - 2;
  const maxY = y + h - 2;
  let cy = y + 2;
  const putWrapped = (text: string, st: any, indent: number) => {
    for (const raw of text.split('\n')) {
      if (raw.trim() === '') {
        cy++;
        continue;
      }
      for (const ln of wrapText(raw, w - 6 - indent)) {
        if (cy >= maxY) return;
        s.put(lx + indent, cy++, ln, st, maxX);
      }
    }
  };
  putWrapped(eventPageText(scene.id, scene.page, scene.vars), { fg: C.fg }, 0);
  if (scene.options.length > 0) {
    if (cy < maxY) cy++;
    for (let i = 0; i < scene.options.length; i++) {
      if (cy >= maxY) break;
      const opt = scene.options[i]!;
      const key = opt.textKey ?? opt.key;
      const page = opt.textPage ?? scene.page;
      const label = eventOptionText(scene.id, page, key, 'title', scene.vars) || key;
      const desc = eventOptionText(scene.id, page, key, 'description', scene.vars);
      const tone = opt.locked ? C.muted : C.cyan;
      let cx = s.put(lx, cy, `[${i + 1}] `, { fg: opt.locked ? C.muted : C.gold, bold: true }, maxX);
      cx = s.put(cx, cy, label, { fg: tone, bold: !opt.locked, dim: !!opt.locked }, maxX);
      void cx;
      cy++;
      if (desc) putWrapped(desc, { fg: opt.locked ? C.muted : C.dim, dim: !!opt.locked }, 4);
      cy++;
    }
  }
}

function drawSimpleRoom(s: Screen, lines: [string, string][], title: string, tone: string, x: number, y: number, w: number, h: number, hint?: string): void {
  s.box(x, y, w, h, title, {}, { fg: tone, bold: true });
  let cy = y + 2;
  for (const [text, color] of lines) {
    for (const ln of wrapText(text, w - 6)) {
      if (cy >= y + h - (hint ? 3 : 1)) break;
      s.put(x + 3, cy++, ln, { fg: color, bold: true });
    }
  }
  if (hint) s.put(x + 3, y + h - 2, hint, { fg: C.dim }, x + w - 2);
}

function drawOver(s: Screen, state: AppState, x: number, y: number, w: number, h: number): void {
  const run = state.run!;
  const room = run.room as Extract<RoomState, { type: 'over' }>;
  const won = room.won;
  const title = won ? t('over.victory') : t('over.defeat');
  const tone = won ? C.green : C.red;
  s.box(x, y, w, h, '', {}, {});
  const midY = y + Math.floor(h / 2) - 3;
  s.putCenter(x, midY, w, title, { fg: tone, bold: true });
  s.putCenter(x, midY + 2, w, truncate(won ? t('over.victoryRun') : t('over.defeatSub'), w - 4), { fg: C.fg });
  s.putCenter(x, midY + 4, w, truncate(t('over.stats', {
    floor: run.floor,
    combats: run.stats.combatsWon,
    turns: run.stats.turns,
    gold: run.player.gold,
  }), w - 4), { fg: C.dim });
  s.putCenter(x, midY + 6, w, t('over.newHint'), { fg: C.gold, bold: true });
}

// ---------------------------------------------------------------------------
// Overlays & pickers
// ---------------------------------------------------------------------------

function drawOverlay(s: Screen, state: AppState, x: number, y: number, w: number, h: number): boolean {
  const ov = state.overlay;
  if (!ov || ov.kind === 'map') return false;
  const run = state.run;
  const bw = Math.min(w, 78);
  const bx = x + Math.max(0, Math.floor((w - bw) / 2));
  const bh = Math.min(h, ov.kind === 'help' ? 34 : 30);
  const by = y + Math.max(0, Math.floor((h - bh) / 2));
  const lines: { text: string; st: any }[] = [];
  let title = '';
  if (ov.kind === 'help') {
    title = t('help.title');
    const body = t('help.body');
    for (const ln of body.split('\n')) lines.push({ text: ln, st: ln === ln.toUpperCase() && ln.trim().length > 3 ? { fg: C.gold, bold: true } : { fg: C.fg } });
  } else if (ov.kind === 'deck' || ov.kind === 'pile') {
    let cards: CardInst[] = [];
    if (ov.kind === 'deck') {
      title = t('pick.deckTitle');
      cards = run ? run.player.deck : [];
    } else {
      title = t(ov.pile === 'draw' ? 'pick.drawTitle' : ov.pile === 'discard' ? 'pick.discardTitle' : 'pick.exhaustTitle');
      const combat = run?.room?.type === 'combat' ? run.room.combat : null;
      cards = combat ? (ov.pile === 'draw' ? combat.drawPile : ov.pile === 'discard' ? combat.discardPile : combat.exhaustPile) : [];
      if (ov.pile === 'draw') cards = [...cards].sort((a, b) => a.defId.localeCompare(b.defId));
    }
    if (cards.length === 0) lines.push({ text: t('combat.emptyHand'), st: { fg: C.dim } });
    // counts summary grouping
    const groups = new Map<string, number>();
    for (const c of cards) {
      const key = c.defId + (c.upgraded ? '+' : '');
      groups.set(key, (groups.get(key) ?? 0) + 1);
    }
    if (ov.kind === 'pile') {
      for (const c of cards) {
        const def = getCardDef(c.defId);
        lines.push({ text: `${def.type === 'Curse' ? '–' : costLabel(c.cost)} ${cardTypeIcon(def.type)} ${cardName(c)} — ${cardText(c)}`, st: { fg: C.fg } });
      }
    } else {
      // deck: grouped list
      const deck = run ? [...run.player.deck].sort((a, b) => {
        const ra = rarityOrder(getCardDef(a.defId).rarity);
        const rb = rarityOrder(getCardDef(b.defId).rarity);
        return ra - rb || cardName(a).localeCompare(cardName(b));
      }) : [];
      for (const c of deck) {
        const def = getCardDef(c.defId);
        lines.push({
          text: `${def.type === 'Curse' ? '–' : costLabel(c.cost)} ${cardTypeIcon(def.type)} ${cardName(c)} (${def.rarity}) — ${cardText(c)}`,
          st: { fg: C.fg },
        });
      }
    }
  } else if (ov.kind === 'relics') {
    title = t('pick.relicsTitle');
    const relics = run ? run.player.relics : [];
    if (relics.length === 0) lines.push({ text: '—', st: { fg: C.dim } });
    for (const r of relics) {
      lines.push({ text: `🏺 ${t(`relic.${r.defId}`)}`, st: { fg: C.purple, bold: true } });
      lines.push({ text: `   ${relicDesc(r.defId)}`, st: { fg: C.dim } });
    }
  }
  s.box(bx, by, bw, bh, title, { bg: '#11100e' }, { fg: C.gold, bold: true });
  const innerW = bw - 4;
  const wrapped: { text: string; st: any }[] = [];
  for (const ln of lines) {
    for (const part of wrapText(ln.text, innerW)) wrapped.push({ text: part, st: ln.st });
  }
  const vis = wrapped.slice(0, bh - 3);
  let cy = by + 1;
  for (const ln of vis) s.put(bx + 2, cy++, ln.text, ln.st, bx + bw - 1);
  s.put(bx + 2, by + bh - 2, t('ui.escToClose'), { fg: C.dim }, bx + bw - 1);
  return true;
}

function rarityOrder(r: string): number {
  return r === 'Basic' ? 0 : r === 'Common' ? 1 : r === 'Uncommon' ? 2 : r === 'Rare' ? 3 : 4;
}

function drawPending(s: Screen, state: AppState, x: number, y: number, w: number, h: number): void {
  const p = state.pending;
  if (!p) return;
  const run = state.run!;
  if (p.kind === 'target' || p.kind === 'potionTarget') {
    const combat = run.room?.type === 'combat' ? run.room.combat : null;
    if (!combat) return;
    const enemies = combat.hittableEnemies();
    s.box(x, y, w, Math.min(h, 8), p.kind === 'target' ? cardName(p.card) : t(`potion.${run.player.potions[p.slot]?.defId ?? ''}`), { bg: '#11100e' }, { fg: C.red, bold: true });
    let cy = y + 1;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i]!;
      let cx = s.put(x + 2, cy, `[${i + 1}] `, { fg: C.gold, bold: true }, x + w - 1);
      cx = s.put(cx, cy, t(`monster.${e.monster!.defId}`), { fg: C.white, bold: true }, x + w - 1);
      cx = s.put(cx + 2, cy, `${e.hp}/${e.maxHp}`, { fg: hpColor(e.hp, e.maxHp) }, x + w - 1);
      s.put(cx + 2, cy, hpBar(e.hp, e.maxHp, 10), { fg: hpColor(e.hp, e.maxHp) }, x + w - 1);
      cy++;
    }
    s.put(x + 2, cy, '0 — ' + t('ui.cancelled'), { fg: C.dim }, x + w - 1);
    return;
  }
  if (p.kind === 'potionReplace') {
    const slots = run.player.maxPotionSlots;
    s.box(
      x,
      y,
      w,
      Math.min(h, slots + 3),
      t('pick.replacePotion', { potion: t(`potion.${p.potionId}`) }),
      { bg: '#11100e' },
      { fg: C.cyan, bold: true },
    );
    let cy = y + 1;
    for (let i = 0; i < slots; i++) {
      const pot = run.player.potions[i];
      let cx = s.put(x + 2, cy, `[${i + 1}] `, { fg: C.gold, bold: true }, x + w - 1);
      cx = s.put(cx, cy, pot ? t(`potion.${pot.defId}`) : '—', pot ? { fg: C.cyan, bold: true } : { fg: C.dim }, x + w - 1);
      if (pot) {
        const desc = potionDesc(pot.defId);
        if (desc) s.put(cx + 2, cy, desc, { fg: C.dim }, x + w - 1);
      }
      cy++;
    }
    s.put(x + 2, cy, '0 — ' + t('ui.cancelled'), { fg: C.dim }, x + w - 1);
    return;
  }
  if (p.kind === 'bundlePick') {
    s.box(x, y, w, h, t('pick.bundle'), { bg: '#11100e' }, { fg: C.gold, bold: true });
    const maxY = y + h - 2;
    let cy = y + 1;
    for (let i = 0; i < p.bundles.length && cy < maxY; i++) {
      const bundle = p.bundles[i]!;
      const names = bundle.map((c) => cardName(c)).join(', ');
      s.put(x + 2, cy++, `${i + 1}. ${names}`, { fg: C.white, bold: true }, x + w - 1);
      for (const c of bundle) {
        if (cy >= maxY) break;
        const body = cardText(c, { withKeywords: false });
        s.put(x + 5, cy, truncate(`[${costLabel(c.cost)}] ${cardName(c)} — ${body}`, w - 8), { fg: C.dim }, x + w - 1);
        cy++;
      }
      cy++;
    }
    s.put(x + 2, maxY, t('pick.cancelHint'), { fg: C.dim }, x + w - 1);
    return;
  }
  if (p.kind === 'cardPick' || p.kind === 'smith' || p.kind === 'remove') {
    let title = '';
    let cards: CardInst[] = [];
    let markable: (c: CardInst) => boolean = () => true;
    if (p.kind === 'cardPick') {
      const key = `pick.${p.purpose}`;
      const tr = t(key);
      title = tr === key ? t('pick.upgrade') : tr;
      cards = p.cards;
    } else if (p.kind === 'smith') {
      title = t('pick.smith');
      cards = run.player.deck;
      markable = (c) => !c.upgraded && !!getCardDef(c.defId).upgrade;
    } else {
      title = t('pick.remove');
      cards = run.player.deck;
    }
    s.box(x, y, w, h, title, { bg: '#11100e' }, { fg: C.gold, bold: true });
    const maxY = y + h - 2;
    let cy = y + 1;
    let shown = 0;
    for (let i = 0; i < cards.length; i++) {
      if (cy >= maxY) break;
      const c = cards[i]!;
      const can = markable(c);
      let cx = cardLine(s, c, x + 2, cy, x + w - 1, { index: i + 1, dim: !can });
      if (!can) s.put(cx + 1, cy, '✖', { fg: C.muted }, x + w - 1);
      cy++;
      shown++;
      // text line for the highlighted or all? compact: only if room
      if (cy < maxY && (cards.length <= 12 || i < 12)) {
        const body = cardText(c, { withKeywords: false });
        s.put(x + 5, cy++, truncate(body, w - 8), { fg: can ? C.dim : C.muted, dim: !can }, x + w - 1);
      }
    }
    if (shown < cards.length) s.put(x + 2, maxY - 1, `… +${cards.length - shown}`, { fg: C.muted });
    s.put(x + 2, maxY, t('pick.cancelHint'), { fg: C.dim }, x + w - 1);
  }
}

// ---------------------------------------------------------------------------
// Bottom lines
// ---------------------------------------------------------------------------

function hintFor(state: AppState): string {
  const run = state.run;
  if (!run) return '';
  if (state.pending) {
    const p = state.pending;
    if (p.kind === 'target') {
      const combat = run.room?.type === 'combat' ? run.room.combat : null;
      const targets = combat ? combat.hittableEnemies().map((e, i) => `${i + 1}=${t(`monster.${e.monster!.defId}`)}`).join('  ') : '';
      return t('combat.targetPrompt', { card: cardName(p.card), targets });
    }
    if (p.kind === 'potionTarget') {
      const combat = run.room?.type === 'combat' ? run.room.combat : null;
      const targets = combat ? combat.hittableEnemies().map((e, i) => `${i + 1}=${t(`monster.${e.monster!.defId}`)}`).join('  ') : '';
      const defId = run.player.potions[p.slot]?.defId ?? '';
      return t('ui.choosePotionTarget', { potion: t(`potion.${defId}`), targets });
    }
    return t('pick.cancelHint');
  }
  if (state.overlay) return t('ui.escToClose');
  const room = run.room;
  if (!room) {
    const opts = run.selectable();
    const list = opts.map((n, i) => `${i + 1}=${t('room.' + n.type)}`).join('  ');
    return `${t('map.choose')}  ${list}`;
  }
  switch (room.type) {
    case 'ancient':
      return t('event.chooseHint');
    case 'event':
      return room.event.finished ? t('over.nextHint') : t('event.pickHint');
    case 'combat': {
      if (room.combat.phase === 'over') return t('ui.busy');
      if (room.combat.phase === 'enemy') return t('ui.busy');
      return `${t('combat.hint')} · ${t('combat.comboHint')}`;
    }
    case 'reward': {
      const r = room.reward;
      let hint = r.cardTaken ? t('reward.nextHint') : t('reward.cardHint');
      if (r.potionId && !r.potionTaken) hint += `  ·  ${t('reward.potionHint')}`;
      if (run.canRerollReward()) hint += `  ·  ${t('reward.rerollHint')}`;
      if (run.canSacrificeReward()) hint += `  ·  ${t('reward.sacrificeHint')}`;
      return hint;
    }
    case 'rest':
      return t('rest.hint');
    case 'shop':
      return t('shop.hint');
    case 'treasure':
      return t('over.nextHint');
    case 'over':
      return t('over.newHint');
  }
  return '';
}

// ---------------------------------------------------------------------------
// Main entry
// ---------------------------------------------------------------------------

export function renderFrame(state: AppState, cols: number, rows: number): Screen {
  const s = new Screen(Math.max(40, cols), Math.max(16, rows));
  s.clear({ fg: C.fg, bg: C.black });

  const msgY = s.rows - 2;
  const inputY = s.rows - 1;

  if (state.phase === 'splash') {
    drawSplash(s, msgY);
  } else if (state.phase === 'setup') {
    drawSetup(s, state);
  } else {
    const run = state.run;
    const room = run?.room ?? null;
    const mapPeek = state.overlay?.kind === 'map' && !!run;
    const mapView = mapPeek || (!!run && room === null && state.phase === 'run' && !state.overlay && !state.pending);
    drawTopBar(s, state);
    // The map reclaims the room-title row (its own box carries the title) so the connected
    // layout fits on normal terminal heights.
    if (!mapView) drawRoomBar(s, state);

    const mainX = 0;
    const mainY = mapView ? 1 : 2;
    const mainW = s.cols;
    const mainH = Math.max(4, s.rows - (mapView ? 3 : 4)); // map: rows 1..rows-3, else 2..rows-3
    // overlay / pending take precedence over the room view
    if (mapPeek) {
      drawMap(s, state, mainX, mainY, mainW, mainH);
    } else if (state.overlay) {
      if (!drawOverlay(s, state, mainX, mainY, mainW, mainH)) {
        drawRoom(s, state, room, mainX, mainY, mainW, mainH);
      }
    } else if (state.pending) {
      drawPending(s, state, mainX, mainY, mainW, mainH);
    } else {
      drawRoom(s, state, room, mainX, mainY, mainW, mainH);
    }
  }

  // Bottom message + input bar: shared by every phase (splash and setup included), so
  // typed characters, errors and hints are visible before the run starts.
  const msgColor = state.messageTone === 'error' ? C.red : state.messageTone === 'success' ? C.green : C.cyan;
  if (state.message) {
    s.put(1, msgY, truncate(state.message, s.cols - 2), { fg: msgColor });
  } else {
    s.put(1, msgY, truncate(hintFor(state), s.cols - 2), { fg: C.dim });
  }
  s.put(0, inputY, '❯ ', { fg: C.gold, bold: true });
  const ix = s.put(2, inputY, state.input, { fg: C.white, bold: true }, s.cols - 1);
  if (state.busy) {
    s.put(ix + 1, inputY, '…', { fg: C.yellow });
  }
  // cursor position (1-based for xterm)
  state.cursorX = Math.min(s.cols - 1, ix) + 1;
  state.cursorY = inputY + 1;
  return s;
}

function drawRoom(s: Screen, state: AppState, room: RoomState | null, x: number, y: number, w: number, h: number): void {
  const run = state.run;
  if (!run) return;
  if (!room) {
    drawMap(s, state, x, y, w, h);
    return;
  }
  const pad = w >= 100 ? 2 : 1;
  const rx = x + pad;
  const rw = w - pad * 2;
  switch (room.type) {
    case 'ancient':
      drawAncient(s, state, rx, y, rw, h);
      return;
    case 'event':
      drawEvent(s, state, rx, y, rw, h);
      return;
    case 'combat':
      drawCombat(s, state, x, y, w, h);
      return;
    case 'reward':
      drawReward(s, state, rx, y, rw, h);
      return;
    case 'rest':
      drawRest(s, state, rx, y, rw, h);
      return;
    case 'shop':
      drawShop(s, state, rx, y, rw, h);
      return;
    case 'treasure': {
      const tr = room.treasure;
      const lines: [string, string][] = [[`◈ ${t('treasure.gold', { amount: tr.gold })}`, C.gold]];
      if (tr.relicId) lines.push([`🏺 ${t('treasure.relic', { relic: t(`relic.${tr.relicId}`) })}`, C.purple]);
      drawSimpleRoom(s, lines, t('treasure.title'), C.yellow, rx, y, rw, h, t('over.nextHint'));
      return;
    }
    case 'over':
      drawOver(s, state, rx, y, rw, h);
      return;
  }
}

/** Render the full frame to an ANSI string ready for xterm.write(). */
export function renderApp(state: AppState, cols: number, rows: number): string {
  return renderFrame(state, cols, rows).toAnsi(C.black);
}

export { getPotionDef };
