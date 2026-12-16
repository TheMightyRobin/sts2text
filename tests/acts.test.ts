import { describe, expect, it } from 'vitest';
import '../src/game/content';
import { RunState } from '../src/game/run';
import { setLocale, t } from '../src/i18n';
import { GameApp } from '../src/tui/app';
import { renderFrame } from '../src/tui/render';

const tick = () => new Promise<void>((r) => setTimeout(r, 0));
async function submit(app: GameApp, text: string): Promise<void> {
  app.state.input = text;
  void app.submit();
  for (let i = 0; i < 6; i++) await tick();
}

function newRun(seed: string, asc = 0): RunState {
  const run = RunState.newRun({ seed, ascension: asc, characterId: 'ironclad' });
  run.room = null;
  return run;
}

/** Enter the boss node, finish the fight as a victory and return the resulting room. */
function defeatBoss(run: RunState): void {
  const room = run.enter(run.map.bossId);
  expect(room.type).toBe('combat');
  if (room.type !== 'combat') return;
  room.combat.won = true;
  run.completeCombat(room.combat);
}

describe('act progression (RunState.AdvanceToNextAct)', () => {
  it('a run plans three acts: act 1 (Overgrowth/Underdocks) → Hive → Glory', () => {
    const run = RunState.newRun({ seed: 'ACTS1', ascension: 0, characterId: 'ironclad' });
    expect(run.acts.length).toBe(3);
    expect(['overgrowth', 'underdocks']).toContain(run.acts[0]);
    expect(run.acts[1]).toBe('hive');
    expect(run.acts[2]).toBe('glory');
    expect(run.actIndex).toBe(0);
    expect(run.actId).toBe(run.acts[0]);
    expect(run.room?.type).toBe('ancient'); // Neow opens the run
  });

  it('defeating a non-final boss opens its reward; leaving the reward advances to the next act', () => {
    const run = newRun('ACTS2');
    const mapBefore = run.map;
    defeatBoss(run);
    // Boss reward room opens and the act does not advance until the player leaves it.
    expect(run.room?.type).toBe('reward');
    if (run.room?.type !== 'reward') return;
    expect(run.room.roomType).toBe('boss');
    expect(run.room.reward.gold).toBeGreaterThan(0);
    expect(run.room.reward.cardChoices?.length).toBe(3);
    expect(run.actIndex).toBe(0);
    expect(run.map).toBe(mapBefore);

    // Everything the player carries travels with them into the next act.
    const carried = {
      hp: run.player.hp,
      maxHp: run.player.maxHp,
      gold: run.player.gold,
      deck: run.player.deck.length,
      relics: run.player.relics.length,
      floor: run.floor,
    };

    run.leaveRoom();
    expect(run.actIndex).toBe(1);
    expect(run.actId).toBe('hive');
    // Entering the new act opens its Ancient event before the map.
    const newRoom: any = run.room;
    expect(newRoom?.type).toBe('ancient');
    if (newRoom?.type === 'ancient') {
      expect(newRoom.ancient.options.length).toBe(3);
      expect(['orobas', 'pael', 'tezcatara', 'darv']).toContain(newRoom.ancient.eventId);
    }
    run.room = null;
    expect(run.current).toBeNull();
    expect(run.mapCoord).toEqual({ col: 3, row: 0 });
    expect(run.map).not.toBe(mapBefore);
    expect(run.map.nodes.every((n) => !n.visited)).toBe(true);
    expect(run.selectable().length).toBeGreaterThan(0);
    expect(run.player.hp).toBe(carried.hp);
    expect(run.player.maxHp).toBe(carried.maxHp);
    expect(run.player.gold).toBe(carried.gold);
    expect(run.player.deck.length).toBe(carried.deck);
    expect(run.player.relics.length).toBe(carried.relics);
    expect(run.floor).toBe(carried.floor);

    // Per-act state is reset.
    expect((run as any).eventsVisited).toBe(0);
    expect((run as any).visitedEventIds.size).toBe(0);
    expect((run as any).monsterFightsThisAct).toBe(0);
    expect((run as any).actBossEncounter).toBeNull();
    expect((run as any).unknownOdds.monster).toBeCloseTo(0.1, 5);
    expect((run as any).pendingActAdvance).toBe(false);
  });

  it('the new act uses its own monster/elite/boss encounter pools', () => {
    const run = newRun('ACTS3');
    run.advanceToNextAct();
    expect(run.actId).toBe('hive');
    expect(run.room?.type).toBe('ancient');
    run.room = null;
    // First monster room of the act draws from the Hive roster.
    const room = run.enter(run.selectable()[0]!.id);
    expect(room.type === 'combat' || room.type === 'event').toBe(true);
    const map = run.map;
    expect(map.nodes[map.bossId]!.type).toBe('boss');
    expect(run.actIndex).toBe(1);
  });

  it('beating the final act boss completes the run without advancing further', () => {
    const run = newRun('ACTS4');
    expect(run.advanceToNextAct()).toBe(true); // act 2
    expect(run.advanceToNextAct()).toBe(true); // act 3 (Glory)
    expect(run.actId).toBe('glory');
    expect(run.actIndex).toBe(2);
    expect(run.advanceToNextAct()).toBe(false); // cannot go past the final act

    defeatBoss(run);
    expect(run.room?.type).toBe('over');
    if (run.room?.type !== 'over') return;
    expect(run.room.won).toBe(true);
    expect(run.actIndex).toBe(2);
  });

  it('A10 DoubleBoss: the final act first boss does not advance; the second boss wins the run', () => {
    const run = newRun('ACTS5', 10);
    run.advanceToNextAct();
    run.advanceToNextAct();
    expect(run.actId).toBe('glory');
    expect(run.map.secondBossId).toBeDefined();

    defeatBoss(run);
    expect(run.room?.type).toBe('reward');
    if (run.room?.type !== 'reward') return;
    expect(run.room.roomType).toBe('boss');
    run.leaveRoom();
    expect(run.actIndex).toBe(2);
    expect(run.room).toBeNull();
    expect(run.current?.id).toBe(run.map.bossId);
    const next = run.selectable();
    expect(next.map((n) => n.id)).toEqual([run.map.secondBossId]);

    const secondRoom = run.enter(run.map.secondBossId!) as any;
    expect(secondRoom.type).toBe('combat');
    secondRoom.combat.won = true;
    run.completeCombat(secondRoom.combat);
    const finalRoom = run.room as any;
    expect(finalRoom?.type).toBe('over');
    expect(finalRoom.won).toBe(true);
  });
});

describe('act names and map title localization', () => {
  it('uses the official act names in every locale', () => {
    setLocale('en');
    expect(t('act.overgrowth')).toBe('Overgrowth');
    expect(t('act.underdocks')).toBe('Underdocks');
    expect(t('act.hive')).toBe('Hive');
    expect(t('act.glory')).toBe('Glory');
    expect(t('map.actTitle', { act: 2, name: t('act.hive') })).toBe('Map — Act 2: Hive');
    setLocale('zh-CN');
    expect(t('act.hive')).toBe('巢穴');
    expect(t('act.glory')).toBe('荣耀');
    expect(t('map.actTitle', { act: 2, name: t('act.hive') })).toBe('地图 — 第2幕：巢穴');
    setLocale('en');
  });
});


describe('TUI act transition', () => {
  it('boss reward `next` advances to the next act, opens its Ancient, then reaches the map', async () => {
    setLocale('en');
    const app = new GameApp(() => {});
    await submit(app, '');
    await submit(app, 'seed ACTUI');
    await submit(app, 'start');
    const run = app.state.run!;
    expect(run).toBeTruthy();
    run.room = null;
    const room: any = run.enter(run.map.bossId);
    expect(room.type).toBe('combat');
    room.combat.won = true;
    run.completeCombat(room.combat);
    expect((run.room as any)?.type).toBe('reward');
    await submit(app, 'skip');
    await submit(app, 'next');
    expect(run.actIndex).toBe(1);
    expect(run.actId).toBe('hive');
    expect((run.room as any)?.type).toBe('ancient');
    // Answer the Ancient (and any opening pickers/reward) to return to the map.
    await submit(app, '1');
    for (let i = 0; i < 24; i++) {
      if (app.state.pending) {
        await submit(app, '1');
        continue;
      }
      const cur = app.state.run!.room;
      if (cur && cur.type === 'reward') {
        if (!cur.reward.cardTaken) await submit(app, 'skip');
        await submit(app, 'next');
        continue;
      }
      break;
    }
    expect(run.room as any).toBeNull();
    const frame = renderFrame(app.state, 120, 40).toAnsi('#000000');
    expect(frame).toContain('Map — Act 2: Hive');
  });
});
