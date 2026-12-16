import { describe, expect, it } from 'vitest';
import {
  ACT_META,
  MapPointType,
  StandardActMap,
  buildActMap,
  chooseRunActs,
  createPointTypeCounts,
  standardRandomUnknownCount,
} from '../src/game/map';
import { Rng } from '../src/core/rng';

const counts = (unknown = 12, rest = 7) => createPointTypeCounts(unknown, rest, 0);

describe('StandardActMap (ported from MegaCrit.Sts2.Core.Map)', () => {
  it('has 7 columns and mapLength+1 rows, like the reference', () => {
    const map = new StandardActMap(new Rng(1n), 15, counts(), false, false);
    expect(map.getColumnCount()).toBe(7);
    expect(map.getRowCount()).toBe(16);
    expect(map.bossMapPoint.coord).toEqual({ col: 3, row: 16 });
    expect(map.startingMapPoint.coord).toEqual({ col: 3, row: 0 });
  });

  it('starting point has 1..7 distinct children', () => {
    const map = new StandardActMap(new Rng(2n), 15, counts(), false, false);
    expect(map.startingMapPoint.children.size).toBeGreaterThanOrEqual(1);
    expect(map.startingMapPoint.children.size).toBeLessThanOrEqual(7);
    for (const child of map.startingMapPoint.children) expect(child.coord.row).toBe(1);
  });

  it('every non-boss point on rows 1..N-1 has at least one child; row N leads to the boss only', () => {
    const map = new StandardActMap(new Rng(3n), 15, counts(), false, false);
    for (const p of map.getAllMapPoints()) {
      if (p.coord.row === map.getRowCount() - 1) {
        expect([...p.children]).toEqual([map.bossMapPoint]);
      } else {
        expect(p.children.size).toBeGreaterThan(0);
      }
    }
    expect(map.bossMapPoint.children.size).toBe(0);
  });

  it('generates no X-shaped path crossovers', () => {
    const map = new StandardActMap(new Rng(4n), 15, counts(), false, false);
    for (const a of map.getAllMapPoints()) {
      for (const aChild of a.children) {
        const delta = aChild.coord.col - a.coord.col;
        if (delta === 0) continue;
        const b = map.getPoint(a.coord.col + delta, a.coord.row);
        if (!b) continue;
        for (const bChild of b.children) {
          const bDelta = bChild.coord.col - b.coord.col;
          expect(bDelta === -delta && bChild.coord.row === aChild.coord.row).toBe(false);
        }
      }
    }
  });

  it('is deterministic for the same seed', () => {
    const dump = (m: StandardActMap) =>
      [...m.getAllMapPoints()]
        .sort((a, b) => a.coord.col - b.coord.col || a.coord.row - b.coord.row)
        .map((p) => `${p.coord.col},${p.coord.row}:${p.type}:${[...p.children].map((c) => `${c.coord.col},${c.coord.row}`).join('|')}`);
    const a = new StandardActMap(new Rng(123n), 15, counts(), false, false);
    const b = new StandardActMap(new Rng(123n), 15, counts(), false, false);
    expect(dump(a)).toEqual(dump(b));
  });

  it('assigns Boss/Ancient and fixed rows (row 1 monster, row N rest, row N-7 treasure)', () => {
    const map = new StandardActMap(new Rng(5n), 15, counts(), false, false);
    expect(map.bossMapPoint.type).toBe(MapPointType.Boss);
    expect(map.startingMapPoint.type).toBe(MapPointType.Ancient);
    for (const p of map.getPointsInRow(1)) expect(p.type).toBe(MapPointType.Monster);
    for (const p of map.getPointsInRow(15)) expect(p.type).toBe(MapPointType.RestSite);
    for (const p of map.getPointsInRow(9)) expect(p.type).toBe(MapPointType.Treasure);
    expect([...map.getAllMapPoints()].some((p) => p.type === MapPointType.Unassigned)).toBe(false);
  });

  it('rejects RestSite in low rows', () => {
    const map = new StandardActMap(new Rng(10n), 15, counts(), false, false);
    const lowRow = map.getPointsInRow(map.getRowCount() - 2)[0]!;
    expect(map.isValidPointType(MapPointType.RestSite, lowRow)).toBe(false);
    expect(map.isValidPointType(MapPointType.Monster, lowRow)).toBe(true);
  });

  it('honours A1 Swarming Elites count (8 elites instead of 5)', () => {
    expect(createPointTypeCounts(12, 7, 0).numOfElites).toBe(5);
    expect(createPointTypeCounts(12, 7, 1).numOfElites).toBe(8);
  });

  it('standardRandomUnknownCount stays in [10, 14]', () => {
    const rng = new Rng(99n);
    for (let i = 0; i < 50; i++) {
      const v = standardRandomUnknownCount(rng);
      expect(v).toBeGreaterThanOrEqual(10);
      expect(v).toBeLessThanOrEqual(14);
    }
  });

  it('A10 second boss point is attached below the boss when requested', () => {
    const map = new StandardActMap(new Rng(78n), 15, counts(), true, false);
    expect(map.secondBossMapPoint).not.toBeNull();
    expect(map.secondBossMapPoint!.coord).toEqual({ col: 3, row: 17 });
    expect(map.bossMapPoint.children.has(map.secondBossMapPoint!)).toBe(true);
    expect(map.secondBossMapPoint!.type).toBe(MapPointType.Boss);
  });
});

describe('buildActMap (run-facing map data)', () => {
  it('creates playable maps for every act with expected sizes and fixed rows', () => {
    for (const act of ['overgrowth', 'underdocks', 'hive', 'glory'] as const) {
      const map = buildActMap(123456789n, act, ACT_META[act].index, 0, false);
      const rooms = ACT_META[act].baseRooms;
      expect(map.width).toBe(7);
      expect(map.height).toBe(rooms);
      expect(map.secondBossId).toBeUndefined();
      // Row 0 is the first room row (all monsters), last room row is all rest sites.
      for (const id of map.rows[0]!) expect(map.nodes[id]!.type).toBe('monster');
      for (const id of map.rows[rooms - 1]!) expect(map.nodes[id]!.type).toBe('rest');
      // Treasure row: C# row (mapLength - 7) shifted by -1.
      const treasureRow = rooms - 7;
      for (const id of map.rows[treasureRow]!) expect(map.nodes[id]!.type).toBe('treasure');
      // Boss row is the final row.
      expect(map.rows[map.height]).toEqual([map.bossId]);
      expect(map.nodes[map.bossId]!.type).toBe('boss');
      expect(map.nodes[map.bossId]!.row).toBe(map.height);
      // Every node is reachable from row 0.
      const reachable = new Set<number>();
      const stack = [...(map.rows[0] ?? [])];
      while (stack.length) {
        const id = stack.pop()!;
        if (reachable.has(id)) continue;
        reachable.add(id);
        stack.push(...map.nodes[id]!.children);
      }
      expect(reachable.size).toBe(map.nodes.length);
      // Node ids are contiguous and rows sorted by column.
      expect(map.nodes.every((n, i) => n.id === i)).toBe(true);
      for (const row of map.rows) {
        const cols = row.map((id) => map.nodes[id]!.col);
        expect(cols).toEqual([...cols].sort((a, b) => a - b));
      }
      // Edges are symmetric between children and parents.
      for (const n of map.nodes) {
        for (const c of n.children) expect(map.nodes[c]!.parents).toContain(n.id);
        for (const p of n.parents) expect(map.nodes[p]!.children).toContain(n.id);
      }
      // Only the boss has no children.
      for (const n of map.nodes) {
        if (n.id === map.bossId) expect(n.children).toEqual([]);
        else expect(n.children.length).toBeGreaterThan(0);
      }
    }
  });

  it('A10 adds a second boss row under the boss and connects it', () => {
    const map = buildActMap(42n, 'overgrowth', 0, 10, true);
    expect(map.secondBossId).toBeDefined();
    expect(map.height).toBe(16);
    const second = map.nodes[map.secondBossId!]!;
    expect(second.type).toBe('boss');
    expect(second.row).toBe(16);
    expect(map.nodes[map.bossId]!.children).toEqual([second.id]);
    expect(second.parents).toEqual([map.bossId]);
    expect(map.rows[16]).toEqual([second.id]);
  });

  it('chooseRunActs draws act 1 from Overgrowth/Underdocks then Hive and Glory', () => {
    const seen = new Set<string>();
    for (const seed of [1n, 2n, 3n, 4n, 5n, 6n, 7n, 8n]) {
      const acts = chooseRunActs(seed * 7919n);
      expect(acts.length).toBe(3);
      expect(['overgrowth', 'underdocks']).toContain(acts[0]);
      expect(acts[1]).toBe('hive');
      expect(acts[2]).toBe('glory');
      seen.add(acts[0]!);
    }
    expect(seen.size).toBe(2);
  });
});
