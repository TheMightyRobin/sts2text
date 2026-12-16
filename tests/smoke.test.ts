import { describe, expect, it } from 'vitest';
import '../src/game/content';
import { LOCALES, setLocale } from '../src/i18n';
import { GameApp } from '../src/tui/app';
import { renderApp } from '../src/tui/render';

const tick = () => new Promise<void>((r) => setTimeout(r, 0));
const wait = async (n = 4) => {
  for (let i = 0; i < n; i++) await tick();
};

/** Fire-and-forget command (submitting may block on a UI prompt by design). */
function send(app: GameApp, text: string): void {
  app.state.input = text;
  void app.submit();
}

async function cmd(app: GameApp, text: string): Promise<void> {
  send(app, text);
  await wait(6);
}

/** Answer Neow and clear any opening picker / reward room so the map is reachable. */
async function passOpening(app: GameApp): Promise<void> {
  const run = app.state.run!;
  if (run.room?.type !== 'ancient') return;
  await cmd(app, '1');
  for (let i = 0; i < 16; i++) {
    if (app.state.pending) {
      await cmd(app, '1');
      continue;
    }
    const cur = app.state.run!.room;
    if (cur && cur.type === 'reward') {
      if (!cur.reward.cardTaken) await cmd(app, 'skip');
      await cmd(app, 'next');
      continue;
    }
    break;
  }
}

describe('GameApp headless smoke test', () => {
  it('boots, starts a seeded run, fights a combat and renders every state', async () => {
    setLocale('en');
    const app = new GameApp(() => {});
    await cmd(app, '');
    expect(app.state.phase).toBe('setup');
    await cmd(app, 'seed SMOKE1');
    await cmd(app, 'asc 0');
    await cmd(app, 'start');
    expect(app.state.phase).toBe('run');
    const run = app.state.run!;
    expect(run.seedString).toBe('SMOKE1');
    await passOpening(app);
    expect(run.room).toBeNull();

    const mapFrame = renderApp(app.state, 120, 36);
    expect(mapFrame.length).toBeGreaterThan(100);
    expect(mapFrame).toContain('Map');

    await cmd(app, '1');
    const room = run.room;
    expect(room?.type).toBe('combat');
    if (room?.type !== 'combat') return;
    const combat = room.combat;
    expect(combat.hand.length).toBeGreaterThan(0);
    expect(combat.energy).toBe(3);

    let frame = renderApp(app.state, 120, 36);
    expect(frame).toContain('Enemies');

    const sig = () => `${combat.hand.length}/${combat.energy}/${combat.discardPile.length}/${combat.exhaustPile.length}`;
    const phase = (): string => combat.phase;
    const isBusy = (): boolean => app.state.busy;

    let guard = 0;
    while (phase() !== 'over' && guard++ < 300) {
      if (app.state.pending) {
        send(app, '1');
        await wait(8);
        continue;
      }
      if (isBusy()) {
        await tick();
        continue;
      }
      if (phase() !== 'player') {
        await wait(3);
        continue;
      }
      let played = false;
      for (let i = 1; i <= combat.hand.length && phase() === 'player'; i++) {
        const before = sig();
        send(app, String(i));
        await wait(4);
        if (app.state.pending) {
          send(app, '1');
          await wait(8);
        }
        if (phase() === 'over' || sig() !== before) {
          played = true;
          break;
        }
      }
      if (phase() === 'over') break;
      if (phase() === 'player' && !played) {
        send(app, 'end');
        await wait(10);
        for (let k = 0; k < 30 && (phase() === 'enemy' || isBusy()); k++) await tick();
      }
      if (app.state.pending) {
        send(app, '1');
        await wait(8);
      }
      if (guard % 7 === 0) {
        frame = renderApp(app.state, 100, 30);
        expect(frame.length).toBeGreaterThan(50);
        renderApp(app.state, 60, 20);
      }
    }

    expect(phase()).toBe('over');
    await wait(10);
    frame = renderApp(app.state, 120, 36);
    expect(frame.length).toBeGreaterThan(100);

    if (run.room?.type === 'reward') {
      await cmd(app, '1');
      await cmd(app, 'next');
      expect(run.room).toBeNull();
    }
  }, 20000);

  it('renders every locale without missing keys crashing', async () => {
    const codes = LOCALES.map((l) => l.code);
    expect(codes.length).toBe(16);
    for (const code of codes) {
      expect(setLocale(code)).toBe(true);
      const app = new GameApp(() => {});
      await cmd(app, '');
      await cmd(app, 'seed LOC');
      await cmd(app, 'start');
      await passOpening(app);
      const frame = renderApp(app.state, 110, 34);
      expect(frame.length).toBeGreaterThan(100);
      await cmd(app, '1');
      const f2 = renderApp(app.state, 110, 34);
      expect(f2.length).toBeGreaterThan(100);
    }
    setLocale('en');
  }, 20000);
});
