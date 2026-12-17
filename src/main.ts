import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import './style.css';
import { EngineApp } from './tui/engine-app';
import { renderEngine } from './tui/engine-render';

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

function paint(): void {
  if (term.cols < 40 || term.rows < 16) return;
  const frame = renderEngine(app.view, term.cols, term.rows);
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
(window as unknown as { __sts2app?: EngineApp }).__sts2app = app;

term.onData((data) => {
  app.onData(data);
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
