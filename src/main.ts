import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import './style.css';
import { EngineApp } from './tui/engine-app';
import { renderEngineFrame } from './tui/engine-render';
import { ui } from './tui/engine-text';
import type { ClickAction, EngineView } from './tui/engine-view';
import type { HitRegion } from './tui/screen';
import type { Step } from './engine/client';

const container = document.getElementById('terminal')!;
const touchbar = document.getElementById('touchbar')!;
const landingEl = document.getElementById('seo-home');
const enterBtn = document.getElementById('enter-game') as HTMLButtonElement | null;
const gameEl = document.getElementById('app');
let landingOpen = !!landingEl && !landingEl.hidden;
const BASE_FONT_SIZE = 15;
const MIN_COMPACT_FONT_SIZE = 10;
const MAX_COMPACT_FONT_SIZE = 14;
const COMPACT_TARGET_COLS = 44;

const term = new Terminal({
  allowProposedApi: true,
  cursorBlink: true,
  cursorStyle: 'bar',
  fontFamily: '"JetBrains Mono", "Cascadia Mono", "Sarasa Mono SC", "Noto Sans Mono CJK SC", "Microsoft YaHei Mono", Consolas, "Courier New", monospace',
  fontSize: BASE_FONT_SIZE,
  lineHeight: 1.15,
  letterSpacing: 0,
  scrollback: 0,
  convertEol: false,
  theme: {
    background: '#0a0a0a',
    foreground: '#ebdfca',
    cursor: '#e6b84c',
    cursorAccent: '#0a0a0a',
    selectionBackground: '#3a3226',
  },
});
const fit = new FitAddon();
term.loadAddon(fit);
term.open(container);

let scheduled = false;
let hits: HitRegion[] = [];
let pointerAt: { x: number; y: number } | null = null;
let activePointer: { id: number; x: number; y: number; type: string } | null = null;

/** Phones / tablets: coarse touch pointer or a narrow browser window. */
function isCoarsePointer(): boolean {
  return window.matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && window.innerWidth <= 900);
}

function isTouchUi(): boolean {
  return isCoarsePointer() || window.innerWidth <= 820;
}

/** Font size that keeps roughly 44 columns on portrait phones (desktop stays 15px). */
function pickFontSize(width: number): number {
  if (width > 900) return BASE_FONT_SIZE;
  const raw = width / (COMPACT_TARGET_COLS * 0.6);
  return Math.max(MIN_COMPACT_FONT_SIZE, Math.min(MAX_COMPACT_FONT_SIZE, Math.floor(raw)));
}

function syncViewport(): void {
  const vv = window.visualViewport;
  const root = document.documentElement.style;
  const h = vv ? vv.height : window.innerHeight;
  const top = vv ? vv.offsetTop : 0;
  root.setProperty('--app-height', `${Math.max(1, Math.round(h))}px`);
  root.setProperty('--app-top', `${Math.max(0, Math.round(top))}px`);
}

function updateTouchUiClass(): void {
  document.body.classList.toggle('touch-ui', isTouchUi());
}

function textareaEl(): HTMLTextAreaElement | null {
  return container.querySelector('.xterm-helper-textarea') as HTMLTextAreaElement | null;
}

function focusInput(): void {
  term.focus();
  updateTouchbar();
}

function blurTextareaOnly(): void {
  const ta = textareaEl();
  if (ta && document.activeElement === ta) ta.blur();
  try {
    term.blur();
  } catch {
    /* ignore */
  }
}

function blurInput(): void {
  blurTextareaOnly();
  updateTouchbar();
}

// ---------------------------------------------------------------------------
// Touch toolbar (shown on phones / narrow portrait windows)
// ---------------------------------------------------------------------------

type BarSpecial = 'input';

interface BarBtn {
  id: string;
  label: string;
  action?: ClickAction;
  special?: BarSpecial;
  primary?: boolean;
  active?: boolean;
  icon?: boolean;
}

let barSig = '';

function canSkipStep(step: Step): boolean {
  const s = (step.state ?? {}) as Record<string, any>;
  if (step.decision === 'card_reward') return s.can_skip !== false;
  if (step.decision === 'card_select') {
    const min = Number(s.min_select ?? 1);
    return s.can_skip === true || min === 0 || (s.options ?? []).some((o: any) => o.action === 'skip_select' && o.enabled !== false);
  }
  return false;
}

function barButtons(view: EngineView): BarBtn[] {
  const locale = view.locale;
  const step = view.step;
  const out: BarBtn[] = [];
  if (view.phase === 'menu') {
    if (view.save) {
      out.push({ id: 'continue', label: ui(locale, 'btn.continue'), action: { kind: 'command', cmd: 'continue' }, primary: true });
    }
    out.push({ id: 'new', label: ui(locale, 'btn.newRun'), action: { kind: 'command', cmd: 'new' }, primary: !view.save });
  } else if (view.phase === 'setup') {
    out.push({ id: 'start', label: ui(locale, 'btn.start'), action: { kind: 'command', cmd: 'start' }, primary: true });
    if (view.save) out.push({ id: 'home', label: ui(locale, 'bar.home'), action: { kind: 'command', cmd: 'home' } });
  } else if (view.phase === 'run' && step) {
    const overlay = view.overlay;
    if (overlay) {
      if ((overlay.pages ?? 1) > 1) {
        out.push({ id: 'prev', label: '‹', action: { kind: 'page', delta: -1 }, icon: true, primary: false });
        out.push({ id: 'next', label: '›', action: { kind: 'page', delta: 1 }, icon: true });
      }
      out.push({ id: 'close', label: ui(locale, 'btn.close'), action: { kind: 'closeOverlay' }, primary: true });
    } else {
      if (view.pending) {
        out.push({ id: 'cancel', label: ui(locale, 'btn.cancel'), action: { kind: 'cancel' }, primary: true });
      } else if (step.decision === 'combat_play') {
        out.push({ id: 'end', label: ui(locale, 'btn.endTurn'), action: { kind: 'command', cmd: 'end' }, primary: true });
      } else if ((step.decision === 'card_reward' || step.decision === 'card_select') && canSkipStep(step)) {
        out.push({ id: 'skip', label: ui(locale, 'btn.skip'), action: { kind: 'command', cmd: 'skip' }, primary: true });
      } else if (step.decision === 'game_over') {
        out.push({ id: 'new', label: ui(locale, 'btn.newRun'), action: { kind: 'command', cmd: 'new' }, primary: true });
      }
      if (view.listPages > 1) {
        out.push({ id: 'prev', label: '‹', action: { kind: 'page', delta: -1 }, icon: true });
        out.push({ id: 'next', label: '›', action: { kind: 'page', delta: 1 }, icon: true });
      }
    }
    out.push({ id: 'map', label: ui(locale, 'bar.map'), action: { kind: 'toggleOverlay', overlay: 'map' }, active: overlay?.kind === 'map' });
    out.push({ id: 'deck', label: ui(locale, 'bar.deck'), action: { kind: 'toggleOverlay', overlay: 'deck' }, active: overlay?.kind === 'deck' });
    out.push({ id: 'relics', label: ui(locale, 'bar.relics'), action: { kind: 'toggleOverlay', overlay: 'relics' }, active: overlay?.kind === 'relics' });
    out.push({ id: 'log', label: ui(locale, 'bar.log'), action: { kind: 'toggleOverlay', overlay: 'log' }, active: overlay?.kind === 'log' });
    out.push({ id: 'help', label: ui(locale, 'bar.help'), action: { kind: 'toggleOverlay', overlay: 'help' }, active: overlay?.kind === 'help' });
    out.push({ id: 'home', label: ui(locale, 'bar.home'), action: { kind: 'command', cmd: 'home' } });
  } else {
    return out;
  }
  out.push({ id: 'lang', label: ui(locale, 'bar.lang'), action: { kind: 'command', cmd: 'lang' } });
  const ta = textareaEl();
  const inputFocused = !!ta && document.activeElement === ta;
  out.push({ id: 'input', label: ui(locale, 'bar.input'), special: 'input', active: inputFocused });
  return out;
}

function onBarClick(b: BarBtn): void {
  if (b.special === 'input') {
    const ta = textareaEl();
    if (ta && document.activeElement === ta) blurInput();
    else focusInput();
    return;
  }
  // Tapping a toolbar action on touch dismisses the soft keyboard first.
  if (isCoarsePointer()) blurTextareaOnly();
  if (b.action) app.onClick(b.action);
  if (!isCoarsePointer()) {
    // Narrow desktop windows keep keyboard focus on the terminal.
    requestAnimationFrame(() => {
      const ta = textareaEl();
      if (ta && document.activeElement !== ta) term.focus();
    });
  }
}

function updateTouchbar(): void {
  const buttons = barButtons(app.view);
  const sig = buttons
    .map((b) => [b.id, b.label, b.primary ? 1 : 0, b.active ? 1 : 0, b.icon ? 1 : 0, b.action ? JSON.stringify(b.action) : ''].join('|'))
    .join(';');
  if (sig === barSig) return;
  barSig = sig;
  const frag = document.createDocumentFragment();
  for (const b of buttons) {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = b.label;
    el.dataset.id = b.id;
    if (b.primary) el.classList.add('primary');
    if (b.active) el.classList.add('active');
    if (b.icon) el.classList.add('icon');
    el.addEventListener('click', (ev) => {
      ev.preventDefault();
      onBarClick(b);
    });
    frag.appendChild(el);
  }
  touchbar.replaceChildren(frag);
  touchbar.dataset.ready = '1';
}

// ---------------------------------------------------------------------------
// Frame painting
// ---------------------------------------------------------------------------

function paint(): void {
  if (landingOpen) return;
  if (term.cols < 40 || term.rows < 12) {
    updateTouchbar();
    return;
  }
  const screen = renderEngineFrame(app.view, term.cols, term.rows);
  hits = screen.hits;
  (window as unknown as { __sts2hits?: HitRegion[] }).__sts2hits = hits;
  const frame = screen.toAnsi('#0a0a0a');
  // re-show the cursor at the computed input position
  term.write(frame + `\x1b[${app.view.cursorY};${app.view.cursorX}H\x1b[?25h`);
  if (pointerAt) updateCursorClass(pointerAt.x, pointerAt.y);
  updateTouchbar();
}

function scheduleRender(): void {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    paint();
  });
}

const app = new EngineApp(() => scheduleRender());
// Debug / automation hooks (used by local smoke scripts; harmless in production).
(window as unknown as { __sts2app?: EngineApp; __sts2term?: Terminal }).__sts2app = app;
(window as unknown as { __sts2app?: EngineApp; __sts2term?: Terminal }).__sts2term = term;

term.onData((data) => {
  app.onData(data);
});

// ---------------------------------------------------------------------------
// Mouse / touch input mapped to rendered hit regions
// ---------------------------------------------------------------------------

function cellAtPoint(clientX: number, clientY: number): { col: number; row: number } | null {
  const screenEl = container.querySelector('.xterm-screen') as HTMLElement | null;
  if (!screenEl) return null;
  const rect = screenEl.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const col = Math.floor(((clientX - rect.left) / rect.width) * term.cols);
  const row = Math.floor(((clientY - rect.top) / rect.height) * term.rows);
  if (col < 0 || row < 0 || col >= term.cols || row >= term.rows) return null;
  return { col, row };
}

function hitAtCell(col: number, row: number): HitRegion | null {
  for (let i = hits.length - 1; i >= 0; i--) {
    const h = hits[i]!;
    if (col >= h.x && col < h.x + h.w && row >= h.y && row < h.y + h.h) return h;
  }
  return null;
}

function updateCursorClass(clientX: number, clientY: number): void {
  container.classList.remove('cursor-pointer', 'cursor-text');
  const cell = cellAtPoint(clientX, clientY);
  if (!cell) return;
  if (hitAtCell(cell.col, cell.row)) container.classList.add('cursor-pointer');
  else if (cell.row === term.rows - 1) container.classList.add('cursor-text');
}

container.addEventListener('pointerdown', (ev) => {
  if (ev.pointerType === 'mouse' && ev.button !== 0) return;
  const cell = cellAtPoint(ev.clientX, ev.clientY);
  const onInput = !!cell && cell.row === term.rows - 1;
  activePointer = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, type: ev.pointerType };
  if (ev.pointerType === 'touch') {
    // Do not focus the hidden textarea (soft keyboard) or select text on taps;
    // only tapping the input line may open the keyboard.
    if (!onInput) {
      ev.preventDefault();
      blurTextareaOnly();
    }
  }
});

container.addEventListener('pointerup', (ev) => {
  const ap = activePointer;
  if (!ap || ap.id !== ev.pointerId) return;
  activePointer = null;
  const dx = ev.clientX - ap.x;
  const dy = ev.clientY - ap.y;
  const cell = cellAtPoint(ev.clientX, ev.clientY);

  if (ap.type === 'mouse') {
    if (ev.button !== 0) return;
    // Drags are text selection, not clicks.
    if (Math.hypot(dx, dy) > 6) return;
    if (!cell) return;
    const hit = hitAtCell(cell.col, cell.row);
    if (!hit) return;
    ev.preventDefault();
    app.onClick(hit.action);
    return;
  }

  // Touch / pen: swipe vertically to page through lists, overlays and maps.
  if (Math.abs(dy) >= 36 && Math.abs(dy) > Math.abs(dx) * 1.4) {
    app.onWheel(dy < 0 ? 1 : -1);
    return;
  }
  if (Math.hypot(dx, dy) > 12) return;
  if (!cell) return;
  if (cell.row === term.rows - 1) {
    focusInput();
    return;
  }
  const hit = hitAtCell(cell.col, cell.row);
  if (!hit) return;
  app.onClick(hit.action);
});

container.addEventListener('pointercancel', () => {
  activePointer = null;
});

container.addEventListener('pointermove', (ev) => {
  if (ev.pointerType === 'touch') return;
  pointerAt = { x: ev.clientX, y: ev.clientY };
  updateCursorClass(ev.clientX, ev.clientY);
});
container.addEventListener('pointerleave', () => {
  pointerAt = null;
  container.classList.remove('cursor-pointer', 'cursor-text');
});

// Wheel / trackpad scrolling turns pages in card lists and paged overlays.
container.addEventListener(
  'wheel',
  (ev) => {
    ev.preventDefault();
    app.onWheel(ev.deltaY);
  },
  { passive: false },
);

term.onKey((e) => {
  if (e.domEvent.key === 'PageUp' || e.domEvent.key === 'PageDown' || e.domEvent.key === 'Tab') {
    e.domEvent.preventDefault();
  }
});

// Keep the xterm textarea mobile-keyboard friendly and reflect its focus on the toolbar.
{
  const ta = textareaEl();
  if (ta) {
    ta.setAttribute('autocapitalize', 'off');
    ta.setAttribute('autocorrect', 'off');
    ta.setAttribute('spellcheck', 'false');
    ta.setAttribute('enterkeyhint', 'send');
    ta.addEventListener('focus', () => updateTouchbar());
    ta.addEventListener('blur', () => updateTouchbar());
  }
}

// ---------------------------------------------------------------------------
// Layout / viewport
// ---------------------------------------------------------------------------

function relayout(): void {
  syncViewport();
  updateTouchUiClass();
  const width = container.clientWidth;
  if (width > 0) {
    const nextFont = pickFontSize(width);
    if (term.options.fontSize !== nextFont) term.options.fontSize = nextFont;
  }
  try {
    fit.fit();
  } catch {
    /* container not measured yet */
  }
  scheduleRender();
}

let relayoutQueued = false;
function queueRelayout(): void {
  if (relayoutQueued) return;
  relayoutQueued = true;
  requestAnimationFrame(() => {
    relayoutQueued = false;
    relayout();
  });
}

const ro = new ResizeObserver(() => relayout());
ro.observe(container);
window.addEventListener('resize', relayout);
window.addEventListener('orientationchange', queueRelayout);
window.visualViewport?.addEventListener('resize', queueRelayout);
window.visualViewport?.addEventListener('scroll', queueRelayout);

// ---------------------------------------------------------------------------
// Static homepage overlay: hide it when the player enters the game.
// The engine (3.9 MB compressed WASM) is only loaded after the player enters,
// so the static homepage paints without downloading or compiling the engine.
// ---------------------------------------------------------------------------

let booted = false;

function bootGame(): void {
  if (booted) return;
  booted = true;
  requestAnimationFrame(() => {
    relayout();
    paint();
    if (!isCoarsePointer() && !landingOpen) term.focus();
  });
  void app.init().then(() => {
    relayout();
    paint();
    if (!isCoarsePointer() && !landingOpen) term.focus();
  });
}

function enterGame(): void {
  if (!landingOpen) return;
  landingOpen = false;
  if (landingEl) landingEl.hidden = true;
  if (gameEl) {
    gameEl.removeAttribute('inert');
    gameEl.removeAttribute('aria-hidden');
  }
  const active = document.activeElement;
  if (active instanceof HTMLElement && landingEl?.contains(active)) active.blur();
  relayout();
  paint();
  if (!isCoarsePointer()) term.focus();
  updateTouchbar();
  bootGame();
}

enterBtn?.addEventListener('click', (ev) => {
  ev.preventDefault();
  enterGame();
});

// Direct links such as /?lang=en or /?lang=zh (and /?play=1) skip the homepage.
{
  const params = new URLSearchParams(location.search);
  if (params.has('lang') || params.has('play')) enterGame();
  else if (!landingOpen) bootGame();
}
