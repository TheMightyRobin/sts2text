import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import './style.css';
import { EngineApp } from './tui/engine-app';
import { renderEngineFrame } from './tui/engine-render';
import type { HitRegion } from './tui/screen';

const container = document.getElementById('terminal')!;
const term = new Terminal({
  allowProposedApi: true,
  cursorBlink: true,
  cursorStyle: 'bar',
  fontFamily: '"JetBrains Mono", "Cascadia Mono", "Sarasa Mono SC", "Noto Sans Mono CJK SC", "Microsoft YaHei Mono", Consolas, "Courier New", monospace',
  fontSize: 15,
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

function paint(): void {
  if (term.cols < 40 || term.rows < 16) return;
  const screen = renderEngineFrame(app.view, term.cols, term.rows);
  hits = screen.hits;
  (window as unknown as { __sts2hits?: HitRegion[] }).__sts2hits = hits;
  const frame = screen.toAnsi('#0a0a0a');
  // re-show the cursor at the computed input position
  term.write(frame + `\x1b[${app.view.cursorY};${app.view.cursorX}H\x1b[?25h`);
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
// Debug / automation hook (used by local smoke scripts; harmless in production).
(window as unknown as { __sts2app?: EngineApp; __sts2term?: Terminal }).__sts2app = app;
(window as unknown as { __sts2app?: EngineApp; __sts2term?: Terminal }).__sts2term = term;

term.onData((data) => {
  app.onData(data);
});

// Mouse / touch clicks resolve to rendered hit regions via the terminal grid.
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

let downAt: { x: number; y: number } | null = null;
container.addEventListener('pointerdown', (ev) => {
  if (ev.button !== 0) return;
  downAt = { x: ev.clientX, y: ev.clientY };
});
container.addEventListener('pointerup', (ev) => {
  if (ev.button !== 0 || !downAt) return;
  const dx = ev.clientX - downAt.x;
  const dy = ev.clientY - downAt.y;
  downAt = null;
  // Drags are text selection / scrolling, not clicks.
  if (Math.hypot(dx, dy) > 6) return;
  const cell = cellAtPoint(ev.clientX, ev.clientY);
  if (!cell) return;
  const hit = hitAtCell(cell.col, cell.row);
  if (!hit) return;
  ev.preventDefault();
  app.onClick(hit.action);
});
container.addEventListener('pointermove', (ev) => {
  if (ev.pointerType === 'touch') return;
  const cell = cellAtPoint(ev.clientX, ev.clientY);
  const hit = cell ? hitAtCell(cell.col, cell.row) : null;
  container.style.cursor = hit ? 'pointer' : '';
});
container.addEventListener('pointerleave', () => {
  container.style.cursor = '';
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

function relayout(): void {
  try {
    fit.fit();
  } catch {
    /* container not measured yet */
  }
  scheduleRender();
}

const ro = new ResizeObserver(() => relayout());
ro.observe(container);
window.addEventListener('resize', relayout);

// Paint the loading screen immediately, then boot the WASM engine.
requestAnimationFrame(() => {
  relayout();
  term.focus();
  paint();
});

void app.init().then(() => {
  relayout();
  paint();
  term.focus();
});
