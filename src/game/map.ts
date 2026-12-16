/**
 * Faithful TypeScript port of the game's act map generator:
 *   MegaCrit.Sts2.Core.Map.StandardActMap / MapPointTypeCounts / MapPathPruning / MapPostProcessing
 * mirrored from sts2-sim's C# port (`src/Sts2Sim.Core/Map/*.cs`).
 *
 * Internal coordinates stay in the reference's coordinate space:
 *   row 0        = StartingMapPoint (Ancient; not exported as a map node — Neow is pre-map)
 *   rows 1..N    = generated room rows (N = act.BaseNumberOfRooms)
 *   row N + 1    = BossMapPoint
 *   row N + 2    = SecondBossMapPoint (A10 DoubleBoss on the final act)
 * `toMapData()` shifts room rows down by one so the TUI sees rows 0..N-1, boss at row N
 * (and the second boss at row N+1).
 */

import { Rng } from '../core/rng';

export enum MapPointType {
  Unassigned = 0,
  Unknown = 1,
  Shop = 2,
  Treasure = 3,
  RestSite = 4,
  Monster = 5,
  Elite = 6,
  Boss = 7,
  Ancient = 8,
}

export interface PointTypeCounts {
  numOfElites: number;
  numOfShops: number;
  numOfUnknowns: number;
  numOfRests: number;
}

export type ActId = 'overgrowth' | 'underdocks' | 'hive' | 'glory';

export interface ActMeta {
  id: ActId;
  /** Act index in the run (Hive and Glory follow the chosen act 1). */
  index: number;
  nameKey: string;
  baseRooms: number;
  weakEncounters: number;
}

export const ACT_META: Record<ActId, ActMeta> = {
  overgrowth: { id: 'overgrowth', index: 0, nameKey: 'act.overgrowth', baseRooms: 15, weakEncounters: 3 },
  underdocks: { id: 'underdocks', index: 0, nameKey: 'act.underdocks', baseRooms: 15, weakEncounters: 3 },
  hive: { id: 'hive', index: 1, nameKey: 'act.hive', baseRooms: 14, weakEncounters: 2 },
  glory: { id: 'glory', index: 2, nameKey: 'act.glory', baseRooms: 13, weakEncounters: 2 },
};

export type ActMapNodeType = 'monster' | 'elite' | 'boss' | 'rest' | 'shop' | 'treasure' | 'unknown';

export interface MapNode {
  id: number;
  col: number;
  row: number;
  type: ActMapNodeType;
  children: number[];
  parents: number[];
  visited: boolean;
}

export interface MapData {
  nodes: MapNode[];
  rows: number[][];
  bossId: number;
  /** A10 DoubleBoss: second boss fought on the final act, reaching the run's true victory. */
  secondBossId?: number;
  /** Row index of the last boss row (room rows are 0..height-1). */
  height: number;
  width: number;
}

// ---------------------------------------------------------------------------
// RNG + shuffle helpers (Helpers/ListExtensions.cs)
// ---------------------------------------------------------------------------

/** UnstableShuffle: one NextUnsignedLong on the parent stream + Fisher-Yates on a child. */
function unstableShuffle<T>(list: T[], rng: Rng): T[] {
  const child = new Rng(rng.nextUnsignedLong());
  let num = list.length;
  while (num > 1) {
    num--;
    const num2 = child.nextIntRange(0, num + 1);
    const value = list[num]!;
    const value2 = list[num2]!;
    list[num2] = value;
    list[num] = value2;
  }
  return list;
}

/** StableShuffle for comparable lists: sort ascending, then UnstableShuffle. */
function stableShuffle<T>(list: T[], rng: Rng, cmp: (a: T, b: T) => number): T[] {
  list.sort(cmp);
  return unstableShuffle(list, rng);
}

function shuffleNumbers(list: number[], rng: Rng): number[] {
  return stableShuffle(list, rng, (a, b) => a - b);
}

function comparePoints(a: ActPoint, b: ActPoint): number {
  return a.coord.col - b.coord.col || a.coord.row - b.coord.row;
}

// ---------------------------------------------------------------------------
// Map model (MapPoint.cs / ActMap.cs)
// ---------------------------------------------------------------------------

export class ActPoint {
  coord: { col: number; row: number };
  type: MapPointType = MapPointType.Unassigned;
  canBeModified = true;
  children: Set<ActPoint> = new Set();
  parents: Set<ActPoint> = new Set();

  constructor(col: number, row: number) {
    this.coord = { col, row };
  }

  addChildPoint(child: ActPoint): void {
    this.children.add(child);
    child.parents.add(this);
  }

  removeChildPoint(child: ActPoint): void {
    this.children.delete(child);
    child.parents.delete(this);
  }
}

// ---------------------------------------------------------------------------
// MapPointTypeCounts.cs
// ---------------------------------------------------------------------------

/** StandardRandomUnknownCount: gaussian mean 12, sd 1, clamped to [10, 14]. */
export function standardRandomUnknownCount(rng: Rng): number {
  return rng.nextGaussianInt(12, 1, 10, 14);
}

export function createPointTypeCounts(unknownCount: number, restCount: number, ascension = 0): PointTypeCounts {
  return {
    numOfUnknowns: unknownCount,
    numOfRests: restCount,
    numOfShops: 3,
    // Swarming Elites (A1+): 5 * 1.6 → 8 (banker's rounding like Math.Round).
    numOfElites: Math.round(5 * (ascension >= 1 ? 1.6 : 1)),
  };
}

/** ActModel.GetMapPointTypes — draw order (rest, then unknown) is RNG-relevant. */
export function drawPointTypeCounts(act: ActId, mapRng: Rng, ascension: number): PointTypeCounts {
  switch (act) {
    case 'overgrowth': {
      const restCount = mapRng.nextGaussianInt(7, 1, 6, 7);
      return createPointTypeCounts(standardRandomUnknownCount(mapRng), restCount, ascension);
    }
    case 'underdocks': {
      const restCount = mapRng.nextGaussianInt(7, 1, 6, 7);
      return createPointTypeCounts(standardRandomUnknownCount(mapRng), restCount, ascension);
    }
    case 'hive': {
      const restCount = mapRng.nextGaussianInt(6, 1, 6, 7);
      return createPointTypeCounts(standardRandomUnknownCount(mapRng) - 1, restCount, ascension);
    }
    case 'glory': {
      const restCount = mapRng.nextIntRange(5, 7);
      return createPointTypeCounts(standardRandomUnknownCount(mapRng) - 1, restCount, ascension);
    }
  }
}

// ---------------------------------------------------------------------------
// StandardActMap.cs
// ---------------------------------------------------------------------------

const ITERATIONS = 7;
const MAP_WIDTH = 7;
const MIN_INT = -2147483648;

const UPPER_MAP_POINT_RESTRICTIONS = 1 << MapPointType.RestSite;
const PARENT_MAP_POINT_RESTRICTIONS =
  (1 << MapPointType.Elite) | (1 << MapPointType.RestSite) | (1 << MapPointType.Treasure) | (1 << MapPointType.Shop);
const CHILD_MAP_POINT_RESTRICTIONS = PARENT_MAP_POINT_RESTRICTIONS;
const SIBLING_POINT_TYPE_RESTRICTIONS =
  (1 << MapPointType.RestSite) |
  (1 << MapPointType.Monster) |
  (1 << MapPointType.Unknown) |
  (1 << MapPointType.Elite) |
  (1 << MapPointType.Shop);

const LOWEST_ROW_BY_POINT_TYPE: number[] = (() => {
  const rows = new Array<number>(MapPointType.Ancient + 1).fill(MIN_INT);
  rows[MapPointType.RestSite] = 5;
  rows[MapPointType.Elite] = 6;
  return rows;
})();

function hasRestriction(mask: number, pointType: MapPointType): boolean {
  return (mask & (1 << pointType)) !== 0;
}

export class StandardActMap {
  private _grid: (ActPoint | null)[][]; // [col][row], 7 × mapLength
  private readonly _mapLength: number; // rooms + 1 (number of grid rows)
  private readonly _rng: Rng;
  private readonly _counts: PointTypeCounts;
  readonly startMapPoints: Set<ActPoint> = new Set();
  readonly startingMapPoint: ActPoint;
  readonly bossMapPoint: ActPoint;
  readonly secondBossMapPoint: ActPoint | null;

  constructor(
    mapRng: Rng,
    numberOfRooms: number,
    pointTypeCounts: PointTypeCounts,
    hasSecondBoss = false,
    enablePruning = true,
  ) {
    this._mapLength = numberOfRooms + 1;
    this._grid = Array.from({ length: MAP_WIDTH }, () => new Array<ActPoint | null>(this._mapLength).fill(null));
    this._rng = mapRng;
    this._counts = pointTypeCounts;
    this.bossMapPoint = new ActPoint(Math.floor(this.getColumnCount() / 2), this.getRowCount());
    this.startingMapPoint = new ActPoint(Math.floor(this.getColumnCount() / 2), 0);
    this.secondBossMapPoint = hasSecondBoss
      ? new ActPoint(Math.floor(this.getColumnCount() / 2), this.getRowCount() + 1)
      : null;

    this.generateMap();
    this.assignPointTypes();
    if (enablePruning) {
      pruneAndRepair(this._grid, this.startMapPoints, this, this._counts, this._rng, (t, p) =>
        this.isValidPointType(t, p),
      );
    }

    // Post-processing mutates coord.col; graph edges are untouched.
    this._grid = centerGrid(this._grid);
    this._grid = spreadAdjacentMapPoints(this._grid);
    this._grid = straightenPaths(this._grid);
  }

  getColumnCount(): number {
    return this._grid.length;
  }

  getRowCount(): number {
    return this._grid[0]!.length;
  }

  getPoint(col: number, row: number): ActPoint | null {
    if (col === this.bossMapPoint.coord.col && row === this.bossMapPoint.coord.row) return this.bossMapPoint;
    if (col === this.startingMapPoint.coord.col && row === this.startingMapPoint.coord.row) {
      return this.startingMapPoint;
    }
    const second = this.secondBossMapPoint;
    if (second && col === second.coord.col && row === second.coord.row) return second;
    if (col >= 0 && col < this.getColumnCount() && row >= 0 && row < this.getRowCount()) {
      return this._grid[col]![row] ?? null;
    }
    return null;
  }

  private cell(col: number, row: number): ActPoint | null {
    if (col < 0 || col >= this.getColumnCount() || row < 0 || row >= this.getRowCount()) return null;
    return this._grid[col]![row] ?? null;
  }

  private setCell(col: number, row: number, point: ActPoint | null): void {
    this._grid[col]![row] = point;
  }

  private getOrCreatePoint(col: number, row: number): ActPoint {
    const point = this.getPoint(col, row);
    if (point) return point;
    const created = new ActPoint(col, row);
    this._grid[col]![row] = created;
    return created;
  }

  *getAllMapPoints(): IterableIterator<ActPoint> {
    for (let col = 0; col < this.getColumnCount(); col++) {
      for (let row = 0; row < this.getRowCount(); row++) {
        const point = this._grid[col]![row];
        if (point) yield point;
      }
    }
  }

  getPointsInRow(row: number): ActPoint[] {
    const out: ActPoint[] = [];
    if (row < 0 || row >= this.getRowCount()) return out;
    for (let col = 0; col < this.getColumnCount(); col++) {
      const point = this._grid[col]![row];
      if (point) out.push(point);
    }
    return out;
  }

  private forEachInRow(rowIndex: number, fn: (p: ActPoint) => void): void {
    for (let col = 0; col < this.getColumnCount(); col++) {
      const point = this._grid[col]![rowIndex];
      if (point) fn(point);
    }
  }

  private pathGenerate(startingPoint: ActPoint): void {
    let current = startingPoint;
    while (current.coord.row < this._mapLength - 1) {
      const next = this.generateNextCoord(current);
      const nextPoint = this.getOrCreatePoint(next.col, next.row);
      current.addChildPoint(nextPoint);
      current = nextPoint;
    }
  }

  private generateNextCoord(current: ActPoint): { col: number; row: number } {
    const col = current.coord.col;
    const left = Math.max(0, col - 1);
    const right = Math.min(col + 1, 6);
    const offsets = shuffleNumbers([-1, 0, 1], this._rng);
    for (const offset of offsets) {
      const row = current.coord.row + 1;
      const candidateCol = offset === -1 ? left : offset === 0 ? col : right;
      if (!this.hasInvalidCrossover(current, candidateCol)) {
        return { col: candidateCol, row };
      }
    }
    throw new Error('Cannot find next node');
  }

  private hasInvalidCrossover(current: ActPoint, targetCol: number): boolean {
    const delta = targetCol - current.coord.col;
    if (delta === 0 || delta === 7) return false;
    const existing = this.cell(targetCol, current.coord.row);
    if (!existing) return false;
    for (const child of existing.children) {
      const childDelta = child.coord.col - existing.coord.col;
      if (childDelta === -delta) return true;
    }
    return false;
  }

  private generateMap(): void {
    for (let i = 0; i < ITERATIONS; i++) {
      let start = this.getOrCreatePoint(this._rng.nextIntRange(0, MAP_WIDTH), 1);
      if (i === 1) {
        while (this.startMapPoints.has(start)) {
          start = this.getOrCreatePoint(this._rng.nextIntRange(0, MAP_WIDTH), 1);
        }
      }
      this.startMapPoints.add(start);
      this.pathGenerate(start);
    }

    this.forEachInRow(this.getRowCount() - 1, (x) => x.addChildPoint(this.bossMapPoint));
    if (this.secondBossMapPoint) this.bossMapPoint.addChildPoint(this.secondBossMapPoint);
    this.forEachInRow(1, (x) => this.startingMapPoint.addChildPoint(x));
  }

  private assignPointTypes(): void {
    this.forEachInRow(this.getRowCount() - 1, (p) => {
      p.type = MapPointType.RestSite;
      p.canBeModified = false;
    });
    this.forEachInRow(this.getRowCount() - 7, (p) => {
      p.type = MapPointType.Treasure;
      p.canBeModified = false;
    });
    this.forEachInRow(1, (p) => {
      p.type = MapPointType.Monster;
      p.canBeModified = false;
    });

    const toAssign: MapPointType[] = [];
    for (let i = 0; i < this._counts.numOfRests; i++) toAssign.push(MapPointType.RestSite);
    for (let i = 0; i < this._counts.numOfShops; i++) toAssign.push(MapPointType.Shop);
    for (let i = 0; i < this._counts.numOfElites; i++) toAssign.push(MapPointType.Elite);
    for (let i = 0; i < this._counts.numOfUnknowns; i++) toAssign.push(MapPointType.Unknown);

    this.assignRemainingTypesToRandomPoints(toAssign);

    for (const point of this.getAllMapPoints()) {
      if (point.type === MapPointType.Unassigned) point.type = MapPointType.Monster;
    }

    this.bossMapPoint.type = MapPointType.Boss;
    this.startingMapPoint.type = MapPointType.Ancient;
    if (this.secondBossMapPoint) this.secondBossMapPoint.type = MapPointType.Boss;
  }

  private assignRemainingTypesToRandomPoints(queue: MapPointType[]): void {
    for (let round = 0; round < 3; round++) {
      if (queue.length === 0) break;
      const unassigned: ActPoint[] = [];
      for (const p of this.getAllMapPoints()) {
        if (p.type === MapPointType.Unassigned) unassigned.push(p);
      }
      stableShuffle(unassigned, this._rng, comparePoints);

      for (let u = 0; u < unassigned.length; u++) {
        if (queue.length === 0) break;
        const point = unassigned[u]!;
        point.type = this.getNextValidPointType(queue, point);
      }
    }
  }

  private getNextValidPointType(queue: MapPointType[], mapPoint: ActPoint): MapPointType {
    const count = queue.length;
    let chosen = MapPointType.Unassigned;
    let taken = false;
    for (let i = 0; i < count; i++) {
      const candidate = queue.shift()!;
      if (!taken && this.isValidPointType(candidate, mapPoint)) {
        chosen = candidate;
        taken = true;
      } else {
        queue.push(candidate);
      }
    }
    return chosen;
  }

  isValidPointType(pointType: MapPointType, mapPoint: ActPoint): boolean {
    return (
      this.isValidForUpper(pointType, mapPoint) &&
      isValidForLower(pointType, mapPoint) &&
      isValidWithParents(pointType, mapPoint) &&
      isValidWithChildren(pointType, mapPoint) &&
      isValidWithSiblings(pointType, mapPoint)
    );
  }

  private isValidForUpper(pointType: MapPointType, mapPoint: ActPoint): boolean {
    return mapPoint.coord.row < this._mapLength - 3 || !hasRestriction(UPPER_MAP_POINT_RESTRICTIONS, pointType);
  }

  /** Export a shifted, TUI-friendly copy of the generated map. */
  toMapData(): MapData {
    const nodes: MapNode[] = [];
    const idOf = new Map<ActPoint, number>();
    const roomRowCount = this.getRowCount() - 1; // room rows in output coordinates (0..baseRooms-1)

    const addPoint = (point: ActPoint, row: number): MapNode => {
      let existing = idOf.get(point);
      if (existing !== undefined) return nodes[existing]!;
      const node: MapNode = {
        id: nodes.length,
        col: point.coord.col,
        row,
        type: pointTypeToNodeType(point.type),
        children: [],
        parents: [],
        visited: false,
      };
      nodes.push(node);
      idOf.set(point, node.id);
      return node;
    };

    // Assign ids row-major in the reference grid order (rows 1..N, columns 0..6).
    for (let row = 1; row < this.getRowCount(); row++) {
      for (let col = 0; col < this.getColumnCount(); col++) {
        const point = this._grid[col]![row];
        if (point) addPoint(point, row - 1);
      }
    }
    const bossNode = addPoint(this.bossMapPoint, roomRowCount);
    const secondBossNode = this.secondBossMapPoint ? addPoint(this.secondBossMapPoint, roomRowCount + 1) : null;

    for (const [point, id] of idOf) {
      const node = nodes[id]!;
      node.children = [];
      for (const child of point.children) {
        const childId = idOf.get(child);
        if (childId !== undefined) node.children.push(childId);
      }
      node.parents = [];
      for (const parent of point.parents) {
        const parentId = idOf.get(parent);
        if (parentId !== undefined) node.parents.push(parentId);
      }
    }

    const bossRow = roomRowCount;
    const height = secondBossNode ? bossRow + 1 : bossRow;
    const rows: number[][] = Array.from({ length: height + 1 }, () => []);
    for (const node of nodes) {
      if (node.row >= 0 && node.row <= height) rows[node.row]!.push(node.id);
    }
    for (const r of rows) r.sort((a, b) => nodes[a]!.col - nodes[b]!.col);

    return {
      nodes,
      rows,
      bossId: bossNode.id,
      secondBossId: secondBossNode?.id,
      height,
      width: MAP_WIDTH,
    };
  }
}

function pointTypeToNodeType(t: MapPointType): ActMapNodeType {
  switch (t) {
    case MapPointType.Unknown:
      return 'unknown';
    case MapPointType.Shop:
      return 'shop';
    case MapPointType.Treasure:
      return 'treasure';
    case MapPointType.RestSite:
      return 'rest';
    case MapPointType.Elite:
      return 'elite';
    case MapPointType.Boss:
      return 'boss';
    case MapPointType.Monster:
    case MapPointType.Unassigned:
    default:
      return 'monster';
  }
}

function isValidForLower(pointType: MapPointType, mapPoint: ActPoint): boolean {
  const index = pointType as number;
  return index >= LOWEST_ROW_BY_POINT_TYPE.length || mapPoint.coord.row >= LOWEST_ROW_BY_POINT_TYPE[index]!;
}

function isValidWithParents(pointType: MapPointType, mapPoint: ActPoint): boolean {
  if (!hasRestriction(PARENT_MAP_POINT_RESTRICTIONS, pointType)) return true;
  for (const parent of mapPoint.parents) if (parent.type === pointType) return false;
  for (const child of mapPoint.children) if (child.type === pointType) return false;
  return true;
}

function isValidWithChildren(pointType: MapPointType, mapPoint: ActPoint): boolean {
  if (!hasRestriction(CHILD_MAP_POINT_RESTRICTIONS, pointType)) return true;
  for (const child of mapPoint.children) if (child.type === pointType) return false;
  return true;
}

function isValidWithSiblings(pointType: MapPointType, mapPoint: ActPoint): boolean {
  if (!hasRestriction(SIBLING_POINT_TYPE_RESTRICTIONS, pointType)) return true;
  for (const parent of mapPoint.parents) {
    for (const sibling of parent.children) {
      if (sibling !== mapPoint && sibling.type === pointType) return false;
    }
  }
  return true;
}

// ---------------------------------------------------------------------------
// MapPathPruning.cs
// ---------------------------------------------------------------------------

function pruneAndRepair(
  grid: (ActPoint | null)[][],
  startMapPoints: Set<ActPoint>,
  map: StandardActMap,
  counts: PointTypeCounts,
  rng: Rng,
  isValidPointType: (type: MapPointType, point: ActPoint) => boolean,
): void {
  for (let i = 0; i < 3; i++) {
    pruneDuplicateSegments(grid, startMapPoints, map.startingMapPoint, rng);
    if (!repairPrunedPointTypes(map, counts, rng, isValidPointType)) break;
  }
}

function repairPrunedPointTypes(
  map: StandardActMap,
  counts: PointTypeCounts,
  rng: Rng,
  isValidPointType: (type: MapPointType, point: ActPoint) => boolean,
): boolean {
  let anyRepaired = false;
  anyRepaired = repairPointType(map, MapPointType.Shop, counts.numOfShops, rng, isValidPointType) || anyRepaired;
  anyRepaired = repairPointType(map, MapPointType.Elite, counts.numOfElites, rng, isValidPointType) || anyRepaired;
  anyRepaired = repairPointType(map, MapPointType.RestSite, counts.numOfRests, rng, isValidPointType) || anyRepaired;
  anyRepaired = repairPointType(map, MapPointType.Unknown, counts.numOfUnknowns, rng, isValidPointType) || anyRepaired;
  return anyRepaired;
}

function repairPointType(
  map: StandardActMap,
  type: MapPointType,
  targetCount: number,
  rng: Rng,
  isValidPointType: (type: MapPointType, point: ActPoint) => boolean,
): boolean {
  const all = [...map.getAllMapPoints()];
  const current = all.filter((p) => p.type === type && p.canBeModified).length;
  let deficit = targetCount - current;
  if (deficit <= 0) return false;

  let repaired = false;
  const candidates = stableShuffle(
    all.filter((p) => p.type === MapPointType.Monster && p.canBeModified),
    rng,
    comparePoints,
  );
  if (type !== MapPointType.Unknown) {
    const unknownCandidates = stableShuffle(
      all.filter((p) => p.type === MapPointType.Unknown && p.canBeModified),
      rng,
      comparePoints,
    );
    candidates.push(...unknownCandidates);
  }
  for (const candidate of candidates) {
    if (deficit === 0) break;
    if (isValidPointType(type, candidate)) {
      candidate.type = type;
      deficit--;
      repaired = true;
    }
  }
  return repaired;
}

function pruneDuplicateSegments(
  grid: (ActPoint | null)[][],
  startMapPoints: Set<ActPoint>,
  startingMapPoint: ActPoint,
  rng: Rng,
): void {
  let iterations = 0;
  let matchingSegments = findMatchingSegments(startingMapPoint);
  while (prunePaths(grid, startMapPoints, matchingSegments, rng)) {
    iterations++;
    if (iterations > 50) throw new Error(`Unable to prune matching segments in ${iterations} iterations`);
    matchingSegments = findMatchingSegments(startingMapPoint);
  }
}

function generateSegmentKey(segment: ActPoint[]): string {
  const first = segment[0]!;
  const last = segment[segment.length - 1]!;
  const header =
    first.coord.row === 0
      ? `${first.coord.row}-${last.coord.col},${last.coord.row}-`
      : `${first.coord.col},${first.coord.row}-${last.coord.col},${last.coord.row}-`;
  return header + segment.map((p) => p.type as number).join(',');
}

function findMatchingSegments(startingMapPoint: ActPoint): ActPoint[][][] {
  const groups = new Map<string, ActPoint[][]>();
  const path: ActPoint[] = [];

  const addSegments = (): void => {
    const pathCount = path.length;
    for (let i = 0; i < pathCount - 1; i++) {
      const startPoint = path[i]!;
      if (!(startPoint.children.size > 1 || startPoint.coord.row === 0)) continue;
      for (let j = 2; j < pathCount - i; j++) {
        const end = path[i + j]!;
        if (end.parents.size < 2) continue;
        const length = j + 1;
        const segment = path.slice(i, i + length);
        const key = generateSegmentKey(segment);
        const existing = groups.get(key);
        if (existing) {
          if (hasOverlap(existing, path, i, length)) continue;
          existing.push(segment);
        } else {
          groups.set(key, [segment]);
        }
      }
    }
  };

  const visit = (point: ActPoint): void => {
    path.push(point);
    if (point.type === MapPointType.Boss) addSegments();
    else for (const child of point.children) visit(child);
    path.pop();
  };
  visit(startingMapPoint);

  const duplicates: { key: string; segments: ActPoint[][] }[] = [];
  for (const [key, segments] of groups) {
    if (segments.length > 1) duplicates.push({ key, segments });
  }
  if (duplicates.length === 0) return [];
  // StringComparer.Ordinal (matches JS default sort on ASCII keys).
  duplicates.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return duplicates.map((d) => d.segments);
}

function hasOverlap(existingSegments: ActPoint[][], path: ActPoint[], offset: number, length: number): boolean {
  for (const existing of existingSegments) {
    for (let i = 1; i <= existing.length - 2; i++) {
      if (i >= length) throw new RangeError('index');
      if (existing[i] === path[offset + i]) return true;
    }
  }
  return false;
}

function prunePaths(
  grid: (ActPoint | null)[][],
  startMapPoints: Set<ActPoint>,
  matchingSegments: ActPoint[][][],
  rng: Rng,
): boolean {
  for (const matching of matchingSegments) {
    unstableShuffle(matching, rng);
    if (pruneAllButLast(grid, startMapPoints, matching) !== 0) return true;
    if (breakAParentChildRelationshipInAnySegment(matching)) return true;
  }
  return false;
}

function pruneAllButLast(
  grid: (ActPoint | null)[][],
  startMapPoints: Set<ActPoint>,
  matches: ActPoint[][],
): number {
  let pruned = 0;
  for (let i = 0; i < matches.length; i++) {
    if (pruned === matches.length - 1) return pruned;
    if (pruneSegment(grid, startMapPoints, matches[i]!)) pruned++;
  }
  return pruned;
}

function isRemoved(grid: (ActPoint | null)[][], point: ActPoint): boolean {
  const col = point.coord.col;
  const row = point.coord.row;
  if (col < 0 || col >= grid.length || row < 0 || row >= grid[0]!.length) return true;
  return grid[col]![row] == null;
}

function isInMap(grid: (ActPoint | null)[][], point: ActPoint): boolean {
  if (isRemoved(grid, point) && point.type !== MapPointType.Ancient) {
    return point.type === MapPointType.Boss;
  }
  return true;
}

function pruneSegment(grid: (ActPoint | null)[][], startMapPoints: Set<ActPoint>, segment: ActPoint[]): boolean {
  let result = false;
  for (let i = 0; i < segment.length - 1; i++) {
    const point = segment[i]!;
    if (!isInMap(grid, point)) return true;

    let blocked = point.children.size > 1 || point.parents.size > 1;
    if (!blocked) {
      for (const n of point.parents) {
        if (n.children.size === 1 && !isRemoved(grid, n)) {
          blocked = true;
          break;
        }
      }
    }
    if (blocked) continue;

    let tailHasBranchingSingleParent = false;
    for (let k = i; k < segment.length; k++) {
      const n = segment[k]!;
      if (n.children.size > 1 && n.parents.size === 1) {
        tailHasBranchingSingleParent = true;
        break;
      }
    }
    if (tailHasBranchingSingleParent) continue;

    if (segment[segment.length - 1]!.parents.size === 1) return false;

    let hasStrandedOutsideChild = false;
    for (const c of point.children) {
      if (c.parents.size === 1 && segment.indexOf(c) < 0) {
        hasStrandedOutsideChild = true;
        break;
      }
    }
    if (!hasStrandedOutsideChild) {
      removePoint(grid, startMapPoints, point);
      result = true;
    }
  }
  return result;
}

function removePoint(grid: (ActPoint | null)[][], startMapPoints: Set<ActPoint>, point: ActPoint): void {
  const col = point.coord.col;
  const row = point.coord.row;
  if (col >= 0 && col < grid.length && row >= 0 && row < grid[0]!.length) grid[col]![row] = null;
  startMapPoints.delete(point);
  for (const child of [...point.children]) point.removeChildPoint(child);
  for (const parent of [...point.parents]) parent.removeChildPoint(point);
}

function breakAParentChildRelationshipInAnySegment(matches: ActPoint[][]): boolean {
  let result = false;
  for (const segment of matches) {
    if (breakAParentChildRelationshipInSegment(segment)) result = true;
  }
  return result;
}

function breakAParentChildRelationshipInSegment(segment: ActPoint[]): boolean {
  let result = false;
  for (let i = 0; i < segment.length - 1; i++) {
    const point = segment[i]!;
    if (point.children.size < 2) continue;
    const nextInSegment = segment[i + 1]!;
    if (nextInSegment.parents.size !== 1) {
      point.removeChildPoint(nextInSegment);
      result = true;
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// MapPostProcessing.cs
// ---------------------------------------------------------------------------

function isColumnEmpty(grid: (ActPoint | null)[][], col: number): boolean {
  for (let row = 0; row < grid[0]!.length; row++) {
    if (grid[col]![row] != null) return false;
  }
  return true;
}

function centerGrid(grid: (ActPoint | null)[][]): (ActPoint | null)[][] {
  const columns = grid.length;
  const rows = grid[0]!.length;
  const leftEmpty = isColumnEmpty(grid, 0) && isColumnEmpty(grid, 1);
  const rightEmpty = isColumnEmpty(grid, columns - 1) && isColumnEmpty(grid, columns - 2);
  let shift = 0;
  if (leftEmpty && !rightEmpty) shift = -1;
  else if (!leftEmpty && rightEmpty) shift = 1;
  if (shift === 0) return grid;

  if (shift > 0) {
    for (let row = 0; row < rows; row++) {
      for (let col = columns - 1; col >= 0; col--) {
        const point = grid[col]![row] ?? null;
        grid[col]![row] = null;
        const target = col + shift;
        if (target < columns) {
          grid[target]![row] = point;
          if (point) point.coord.col = target;
        }
      }
    }
  } else {
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < columns; col++) {
        const point = grid[col]![row] ?? null;
        grid[col]![row] = null;
        const target = col + shift;
        if (target >= 0) {
          grid[target]![row] = point;
          if (point) point.coord.col = target;
        }
      }
    }
  }
  return grid;
}

function straightenPaths(grid: (ActPoint | null)[][]): (ActPoint | null)[][] {
  const columns = grid.length;
  const rows = grid[0]!.length;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const point = grid[col]![row];
      if (!point || point.parents.size !== 1 || point.children.size !== 1) continue;
      const parent = [...point.parents][0]!;
      const child = [...point.children][0]!;
      const bothToTheRight = point.coord.col < child.coord.col && point.coord.col < parent.coord.col;
      const bothToTheLeft = point.coord.col > child.coord.col && point.coord.col > parent.coord.col;

      if (bothToTheRight && col < columns - 1) {
        const target = col + 1;
        if (grid[target]![row] != null) continue;
        point.coord.col = target;
        grid[col]![row] = null;
        grid[target]![row] = point;
      }
      if (bothToTheLeft && col > 0) {
        const target = col - 1;
        if (grid[target]![row] == null) {
          point.coord.col = target;
          grid[col]![row] = null;
          grid[target]![row] = point;
        }
      }
    }
  }
  return grid;
}

function getAllowedColumnRange(node: ActPoint, totalColumns: number): { min: number; max: number } {
  let min = 0;
  let max = totalColumns - 1;
  for (const parent of node.parents) {
    const c = parent.coord.col;
    if (c - 1 > min) min = c - 1;
    if (c + 1 < max) max = c + 1;
  }
  for (const child of node.children) {
    const c = child.coord.col;
    if (c - 1 > min) min = c - 1;
    if (c + 1 < max) max = c + 1;
  }
  return { min, max };
}

function computeGap(candidateCol: number, rowPoints: ActPoint[], current: ActPoint): number {
  let min = 2147483647;
  for (const other of rowPoints) {
    if (other !== current) min = Math.min(min, Math.abs(candidateCol - other.coord.col));
  }
  return min;
}

function spreadAdjacentMapPoints(grid: (ActPoint | null)[][]): (ActPoint | null)[][] {
  const columns = grid.length;
  const rows = grid[0]!.length;
  for (let row = 0; row < rows; row++) {
    const rowPoints: ActPoint[] = [];
    for (let col = 0; col < columns; col++) {
      const point = grid[col]![row];
      if (point) rowPoints.push(point);
    }
    let changed: boolean;
    do {
      changed = false;
      for (let idx = 0; idx < rowPoints.length; idx++) {
        const point = rowPoints[idx]!;
        const col = point.coord.col;
        const { min: minAllowed, max: maxAllowed } = getAllowedColumnRange(point, columns);
        let bestCol = col;
        let bestGap = computeGap(col, rowPoints, point);
        for (let candidate = minAllowed; candidate <= maxAllowed; candidate++) {
          if (candidate === col || (grid[candidate]![row] != null && grid[candidate]![row] !== point)) continue;
          const gap = computeGap(candidate, rowPoints, point);
          if (gap > bestGap) {
            bestCol = candidate;
            bestGap = gap;
          }
        }
        if (bestCol !== col) {
          grid[col]![row] = null;
          grid[bestCol]![row] = point;
          point.coord.col = bestCol;
          changed = true;
        }
      }
    } while (changed);
  }
  return grid;
}

// ---------------------------------------------------------------------------
// Run-level entry point
// ---------------------------------------------------------------------------

/** Rng stream name used for an act's map (C#: $"act_{actIndex + 1}_map"). */
export function actMapRng(runSeed: bigint, actIndex: number): Rng {
  return new Rng(runSeed, `act_${actIndex + 1}_map`);
}

/**
 * Generate an act map exactly like the game: draw point type counts from the act map RNG,
 * then run StandardActMap (with pruning + post-processing).
 */
export function buildActMap(
  runSeed: bigint,
  act: ActId,
  actIndex: number,
  ascension: number,
  hasSecondBoss = false,
): MapData {
  const rng = actMapRng(runSeed, actIndex);
  const counts = drawPointTypeCounts(act, rng, ascension);
  const map = new StandardActMap(rng, ACT_META[act].baseRooms, counts, hasSecondBoss);
  return map.toMapData();
}

/** Choose the run's three acts (ActDefinition.GetRandomList): act1 ∈ {Overgrowth, Underdocks}. */
export function chooseRunActs(runSeed: bigint): ActId[] {
  const rng = new Rng(runSeed, 'act_selection');
  const first: ActId = rng.nextItem(['overgrowth', 'underdocks'] as const)!;
  // Keep the singleton draws on Hive and Glory for RNG parity with the game.
  rng.nextItem(['hive'] as const);
  rng.nextItem(['glory'] as const);
  return [first, 'hive', 'glory'];
}

/**
 * GoldenPathActMap (Golden Compass): a fixed single-column path.
 * Room rows: Monster, Unknown, Monster, RestSite, Monster, RestSite, Unknown, Treasure,
 * Unknown, Treasure, Unknown, Shop, Elite, RestSite, Elite, RestSite; then the Boss.
 * Output rows are shifted down by one (the starting Ancient node is pre-map).
 */
export function buildGoldenPathMap(): MapData {
  const types: ActMapNodeType[] = [
    'monster', 'unknown', 'monster', 'rest', 'monster', 'rest', 'unknown', 'treasure',
    'unknown', 'treasure', 'unknown', 'shop', 'elite', 'rest', 'elite', 'rest',
  ];
  const col = 3;
  const nodes: MapNode[] = [];
  for (let i = 0; i < types.length; i++) {
    nodes.push({
      id: i,
      col,
      row: i,
      type: types[i]!,
      children: [],
      parents: [],
      visited: false,
    });
  }
  const bossRow = types.length;
  const bossId = nodes.length;
  nodes.push({ id: bossId, col, row: bossRow, type: 'boss', children: [], parents: [], visited: false });
  for (let i = 0; i < nodes.length - 1; i++) {
    nodes[i]!.children.push(i + 1);
    nodes[i + 1]!.parents.push(i);
  }
  const rows: number[][] = nodes.map((n) => [n.id]);
  return {
    nodes,
    rows,
    bossId,
    height: bossRow,
    width: 7,
  };
}
