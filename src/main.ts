import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import './style.css';
import './game/content';
import { initLocale, setLocale } from './i18n';
import { GameApp } from './tui/app';
import { renderApp } from './tui/render';

initLocale();
{
  const q = new URLSearchParams(location.search).get('lang');
  if (q) setLocale(q);
}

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

const app = new GameApp(() => scheduleRender());
let scheduled = false;
/** When true (screenshot / automation mode), paint synchronously instead of via rAF. */
let syncRender = false;

function paint(): void {
  if (term.cols < 40 || term.rows < 16) return;
  const frame = renderApp(app.state, term.cols, term.rows);
  // re-show the cursor at the computed input position
  term.write(frame + `\x1b[${app.state.cursorY};${app.state.cursorX}H\x1b[?25h`);
}

function scheduleRender(): void {
  if (syncRender) {
    paint();
    return;
  }
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    paint();
  });
}

term.onData((data) => {
  // Everything typed (including control keys) goes to the game shell.
  app.onData(data);
});

term.onKey((e) => {
  // Prevent browser/xterm behaviours the game does not use.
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

// initial paint once layout settles
requestAnimationFrame(() => {
  relayout();
  term.focus();
});

// Optional automation / screenshot hook: `?demo=map|setup|combat|zh|zhcombat` replays a few commands.
const demo = new URLSearchParams(location.search).get('demo');
if (demo) {
  const steps: Record<string, string[]> = {
    setup: ['\r'],
    map: ['\r', 'seed DEMO\r', 'start\r'],
    combat: ['\r', 'seed DEMO\r', 'start\r', '1\r'],
    zh: ['lang zh-CN\r'],
    zhcombat: ['lang zh-CN\r', '\r', 'seed DEMO\r', 'start\r', '1\r'],
  };
  setTimeout(async () => {
    syncRender = true;
    relayout();
    for (const k of steps[demo] ?? []) {
      for (const ch of k) app.onData(ch);
      await new Promise((r) => setTimeout(r, 200));
    }
    paint();
  }, 300);
}
