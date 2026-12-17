/**
 * Cell-buffer screen with ANSI output for xterm.js. Supports wide (CJK) characters,
 * colors, bold/dim, single-line rounded boxes and text wrapping.
 */

import type { ClickAction } from './engine-view';

export interface Style {
  fg?: string;
  bg?: string;
  bold?: boolean;
  dim?: boolean;
  underline?: boolean;
  inverse?: boolean;
}

export const C = {
  fg: '#ebdfca',
  dim: '#7f7768',
  muted: '#5f594e',
  border: '#4d463b',
  borderBright: '#b99b62',
  red: '#e06c5a',
  green: '#8fbf6f',
  yellow: '#e6c35c',
  cyan: '#7fc8d8',
  magenta: '#d18fc4',
  orange: '#e09a55',
  blue: '#8ea8e0',
  white: '#f6f1e6',
  gold: '#e6b84c',
  purple: '#b08fe0',
  gray: '#9a948a',
  hpHigh: '#9bcf7d',
  hpMid: '#e6c35c',
  hpLow: '#e06c5a',
  black: '#0a0a0a',
};

interface Cell {
  ch: string;
  st: Style;
  /** second half of a wide character */
  cont?: boolean;
}

/** A rectangular group of cells (inclusive origin, exclusive end) that reacts to clicks. */
export interface HitRegion {
  x: number;
  y: number;
  w: number;
  h: number;
  action: ClickAction;
}

export function charWidth(cp: number): number {
  if (cp === 0) return 0;
  if (cp < 32) return 0;
  if (cp >= 0x0300 && cp <= 0x036f) return 0; // combining diacritics
  if (cp >= 0x200b && cp <= 0x200f) return 0;
  if (cp === 0xfe0f || cp === 0xfe0e) return 0;
  if (
    (cp >= 0x1100 && cp <= 0x115f) ||
    cp === 0x2329 ||
    cp === 0x232a ||
    (cp >= 0x2e80 && cp <= 0x303e) ||
    (cp >= 0x3041 && cp <= 0x33ff) ||
    (cp >= 0x3400 && cp <= 0x4dbf) ||
    (cp >= 0x4e00 && cp <= 0x9fff) ||
    (cp >= 0xa000 && cp <= 0xa4cf) ||
    (cp >= 0xa960 && cp <= 0xa97f) ||
    (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe10 && cp <= 0xfe19) ||
    (cp >= 0xfe30 && cp <= 0xfe6f) ||
    (cp >= 0xff00 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6) ||
    (cp >= 0x1f000 && cp <= 0x1faff) ||
    (cp >= 0x16fe0 && cp <= 0x16fe4) ||
    (cp >= 0x17000 && cp <= 0x18cff) ||
    (cp >= 0x1b000 && cp <= 0x1b2ff) ||
    (cp >= 0x20000 && cp <= 0x3fffd)
  ) {
    return 2;
  }
  return 1;
}

export function displayWidth(text: string): number {
  let w = 0;
  for (const ch of text) w += charWidth(ch.codePointAt(0)!);
  return w;
}

/** Truncate text to a display width, appending "…" when cut. */
export function truncate(text: string, maxWidth: number): string {
  if (maxWidth <= 0) return '';
  if (displayWidth(text) <= maxWidth) return text;
  let out = '';
  let w = 0;
  for (const ch of text) {
    const cw = charWidth(ch.codePointAt(0)!);
    if (w + cw > maxWidth - 1) break;
    out += ch;
    w += cw;
  }
  return out + '…';
}

/** Greedy word-wrap by display width. Handles CJK (breaks anywhere) and Latin (breaks on spaces). */
export function wrapText(text: string, width: number): string[] {
  if (width <= 0) return [];
  const out: string[] = [];
  for (const rawLine of text.split('\n')) {
    if (rawLine === '') {
      out.push('');
      continue;
    }
    // tokenise: runs of non-space latin + single spaces + individual wide chars
    const tokens: string[] = [];
    let buf = '';
    for (const ch of rawLine) {
      const cp = ch.codePointAt(0)!;
      if (cp === 32) {
        if (buf) tokens.push(buf);
        buf = '';
        tokens.push(' ');
      } else if (charWidth(cp) === 2) {
        if (buf) tokens.push(buf);
        buf = '';
        tokens.push(ch);
      } else {
        buf += ch;
      }
    }
    if (buf) tokens.push(buf);
    let line = '';
    let lineW = 0;
    for (const tk of tokens) {
      const tw = displayWidth(tk);
      if (lineW + tw > width && lineW > 0) {
        // if token alone is too wide, hard-split it
        if (tw > width && tk !== ' ') {
          let piece = '';
          let pw = 0;
          for (const ch of tk) {
            const cw = charWidth(ch.codePointAt(0)!);
            if (pw + cw > width) {
              out.push(line + piece);
              line = '';
              lineW = 0;
              piece = '';
              pw = 0;
            }
            piece += ch;
            pw += cw;
          }
          line = piece;
          lineW = pw;
          continue;
        }
        out.push(line.replace(/\s+$/, ''));
        line = tk === ' ' ? '' : tk;
        lineW = tk === ' ' ? 0 : tw;
      } else {
        line += tk;
        lineW += tw;
      }
    }
    out.push(line.replace(/\s+$/, ''));
  }
  return out;
}

function sgr(st: Style): string {
  let out = '';
  if (st.bold) out += '\x1b[1m';
  if (st.dim) out += '\x1b[2m';
  if (st.underline) out += '\x1b[4m';
  if (st.inverse) out += '\x1b[7m';
  if (st.fg) out += `\x1b[38;2;${hexRgb(st.fg)}m`;
  if (st.bg) out += `\x1b[48;2;${hexRgb(st.bg)}m`;
  return out;
}

const rgbCache = new Map<string, string>();
function hexRgb(hex: string): string {
  let v = rgbCache.get(hex);
  if (v) return v;
  const h = hex.replace('#', '');
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  v = `${r};${g};${b}`;
  rgbCache.set(hex, v);
  return v;
}

export class Screen {
  readonly cols: number;
  readonly rows: number;
  cells: Cell[][];
  /** Clickable regions registered while painting (later registrations sit on top). */
  readonly hits: HitRegion[] = [];

  constructor(cols: number, rows: number) {
    this.cols = cols;
    this.rows = rows;
    this.cells = Array.from({ length: rows }, () => new Array<Cell>(cols).fill(null as any));
  }

  /** Add a clickable region, clamped to the screen bounds. */
  addHit(region: HitRegion): void {
    const x0 = Math.max(0, Math.floor(region.x));
    const y0 = Math.max(0, Math.floor(region.y));
    const x1 = Math.min(this.cols, Math.floor(region.x + region.w));
    const y1 = Math.min(this.rows, Math.floor(region.y + region.h));
    if (x1 <= x0 || y1 <= y0) return;
    this.hits.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0, action: region.action });
  }

  /** Topmost hit region covering the given cell, if any. */
  hitAt(col: number, row: number): HitRegion | null {
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const h = this.hits[i]!;
      if (col >= h.x && col < h.x + h.w && row >= h.y && row < h.y + h.h) return h;
    }
    return null;
  }

  clear(st: Style = {}): void {
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) this.cells[y]![x] = { ch: ' ', st };
    }
  }

  setCell(x: number, y: number, ch: string, st: Style): void {
    if (y < 0 || y >= this.rows || x < 0 || x >= this.cols) return;
    this.cells[y]![x] = { ch, st };
  }

  /** Write text at (x, y), clipped to maxX (exclusive). Returns the x after the last written cell. */
  put(x: number, y: number, text: string, st: Style = {}, maxX: number = this.cols): number {
    if (y < 0 || y >= this.rows) return x;
    let cx = x;
    for (const ch of text) {
      if (ch === '\n') break;
      const cp = ch.codePointAt(0)!;
      let w = charWidth(cp);
      if (w === 0) {
        // combining mark: attach to previous cell
        if (cx - 1 >= 0 && cx - 1 < this.cols) {
          const prev = this.cells[y]![cx - 1]!;
          if (prev && prev.ch) prev.ch += ch;
        }
        continue;
      }
      if (cx + w > maxX || cx + w > this.cols) break;
      if (cx < 0) {
        cx += w;
        continue;
      }
      this.cells[y]![cx] = { ch, st };
      if (w === 2) this.cells[y]![cx + 1] = { ch: '', st, cont: true };
      cx += w;
    }
    return cx;
  }

  /** put() with right alignment ending at xEnd. */
  putRight(xEnd: number, y: number, text: string, st: Style = {}, minX = 0): number {
    const w = displayWidth(text);
    const x = Math.max(minX, xEnd - w);
    this.put(x, y, text, st, xEnd);
    return x;
  }

  /** Centered text within [x, x + w). */
  putCenter(x: number, y: number, w: number, text: string, st: Style = {}): void {
    const tw = displayWidth(text);
    const start = x + Math.max(0, Math.floor((w - tw) / 2));
    this.put(start, y, text, st, x + w);
  }

  fill(x: number, y: number, w: number, h: number, ch = ' ', st: Style = {}): void {
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) {
        this.setCell(xx, yy, ch, st);
      }
    }
  }

  /** Draw a rounded box with an optional title in the top border. */
  box(x: number, y: number, w: number, h: number, title = '', st: Style = {}, titleSt: Style = {}): void {
    if (w < 2 || h < 2) return;
    const bs: Style = { fg: st.fg ?? C.border, bg: st.bg, dim: st.dim };
    // background fill
    if (st.bg) this.fill(x, y, w, h, ' ', { bg: st.bg });
    // borders
    this.put(x, y, '╭' + '─'.repeat(Math.max(0, w - 2)) + '╮', bs, x + w);
    this.put(x, y + h - 1, '╰' + '─'.repeat(Math.max(0, w - 2)) + '╯', bs, x + w);
    for (let yy = y + 1; yy < y + h - 1; yy++) {
      this.setCell(x, yy, '│', bs);
      this.setCell(x + w - 1, yy, '│', bs);
    }
    if (title) {
      const label = ` ${title} `;
      this.put(x + 1, y, label, { ...titleSt, bg: st.bg ?? titleSt.bg }, x + w - 1);
    }
  }

  /** Horizontal separator inside a box. */
  hline(x: number, y: number, w: number, st: Style = {}, left = '├', right = '┤', fill = '─'): void {
    this.setCell(x, y, left, st);
    for (let i = 1; i < w - 1; i++) this.setCell(x + i, y, fill, st);
    this.setCell(x + w - 1, y, right, st);
  }

  toAnsi(background = '#0a0a0a'): string {
    let out = '\x1b[0m\x1b[?25l';
    for (let y = 0; y < this.rows; y++) {
      let cur: Style = {};
      let line = '';
      for (let x = 0; x < this.cols; x++) {
        const cell = this.cells[y]![x]!;
        if (cell.cont) continue;
        const st = cell.st;
        if (st !== cur) {
          line += '\x1b[0m' + sgr({ ...st, bg: st.bg ?? background });
          cur = st;
        }
        line += cell.ch || ' ';
      }
      out += `\x1b[${y + 1};1H` + line + '\x1b[0m';
    }
    out += '\x1b[0m\x1b[J';
    return out;
  }
}
