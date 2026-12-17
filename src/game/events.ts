/**
 * Map-point event framework, ported from sts2-sim Models/EventModel.cs.
 *
 * Each event is a small state machine: `calculateVars` rolls its event-local values when
 * the room is entered (with the event's own Rng seeded from the run seed + event id, like
 * EventModel.BeginEvent), `options` derives the currently offered options from the scene
 * state, and each option's `run` mutates the run then moves to another page or finishes.
 *
 * Text comes from the official localization tables (src/i18n/official): the page narrative
 * is `<ID>.pages.<PAGE>.description`, each option's title/description is
 * `<ID>.pages.<PAGE>.options.<OPTION>.{title,description}`. Placeholders are filled from
 * `scene.vars`, which events populate with the game's DynamicVar names.
 */

import { Rng } from '../core/rng';
import { getDeterministicHashCode } from '../core/hash';

const MASK64 = 0xffffffffffffffffn;

export type EventPoolId = 'overgrowth' | 'underdocks' | 'hive' | 'glory' | 'shared';

export interface EventOptionView {
  /** Handler key (matched against EventOptionDef.key). */
  key: string;
  /** Official option key when the displayed text key differs from the handler key. */
  textKey?: string;
  /** Official page key when the option's text lives on another page (TabletOfTruth GIVE_UP). */
  textPage?: string;
  /** Option is shown but cannot be chosen (locked affordability / eligibility rows). */
  locked?: boolean;
  /** Per-option display variables merged over the scene vars when rendering this option. */
  vars?: Record<string, unknown>;
}

export interface EventScene {
  /** Official event entry id, e.g. 'AROMA_OF_CHAOS'. */
  id: string;
  /** Current page key used for the narrative and option texts. */
  page: string;
  options: EventOptionView[];
  finished: boolean;
  /** DynamicVar values substituted into the official texts. */
  vars: Record<string, unknown>;
  /** Event-private state (rolled costs, counters …). Also `data.optionMeta` for per-option vars. */
  data: Record<string, any>;
  /** Event-local RNG (not part of the run's named streams). */
  rng: Rng;
}

export interface EventCtx {
  run: any;
  scene: EventScene;
  rng: Rng;
  data: Record<string, any>;
  vars: Record<string, unknown>;
  /** Go to another page and recompute the offered options. */
  show(page: string, vars?: Record<string, unknown>): void;
  /** Recompute the offered options for the current page. */
  refresh(): void;
  /** End the event (no options left), optionally displaying another page first. */
  finish(page?: string, vars?: Record<string, unknown>): void;
}

export interface EventOptionDef {
  key: string;
  textKey?: string;
  textPage?: string;
  locked?: boolean;
  /** Per-option display variables merged over the scene vars (The Future of Potions etc.). */
  vars?: Record<string, unknown>;
  /** Handler; omitted means the option is locked. */
  run?: (ctx: EventCtx) => Promise<void> | void;
}

export interface EventDef {
  id: string;
  pools: EventPoolId[];
  /** RunState gate (EventModel.IsAllowed). */
  isAllowed?: (run: any) => boolean;
  initialPage?: string;
  /** EventModel.CalculateVars: roll event values before the first page is built. */
  calculateVars?: (ctx: EventCtx) => void;
  options: (ctx: EventCtx) => EventOptionDef[];
}

const eventDefs = new Map<string, EventDef>();

export function registerEvent(def: EventDef): void {
  if (eventDefs.has(def.id)) throw new Error(`duplicate event id ${def.id}`);
  eventDefs.set(def.id, def);
}

export function getEventDef(id: string): EventDef {
  const def = eventDefs.get(id);
  if (!def) throw new Error(`unknown event definition: ${id}`);
  return def;
}

export function allEvents(): EventDef[] {
  return [...eventDefs.values()];
}

/** Events in an act's pool: the act's own events (source order) followed by the shared events. */
export function eventPoolFor(act: string): string[] {
  const own = allEvents().filter((e) => e.pools.includes(act as EventPoolId)).map((e) => e.id);
  const shared = allEvents().filter((e) => e.pools.includes('shared')).map((e) => e.id);
  return [...own, ...shared];
}

/**
 * EventModel.cs: `Rng = new Rng(runState.Rng.Seed + playerSlotIndex + GetDeterministicHashCode(Id.Entry))`
 * (single player: playerSlotIndex is always 0).
 */
export function eventRng(runSeed: bigint, eventId: string): Rng {
  return new Rng((runSeed + getDeterministicHashCode(eventId)) & MASK64);
}

export function makeEventCtx(run: any, scene: EventScene): EventCtx {
  const def = getEventDef(scene.id);
  const ctx: EventCtx = {
    run,
    scene,
    rng: scene.rng,
    data: scene.data,
    vars: scene.vars,
    show(page, vars) {
      scene.page = page;
      if (vars) Object.assign(scene.vars, vars);
      refresh();
    },
    refresh() {
      refresh();
    },
    finish(page, vars) {
      if (page) scene.page = page;
      if (vars) Object.assign(scene.vars, vars);
      scene.options = [];
      scene.finished = true;
    },
  };
  function refresh(): void {
    const opts = def.options(ctx);
    const meta = scene.data.optionMeta as Record<string, unknown>[] | undefined;
    scene.options = opts.map((o, i) => ({
      key: o.key,
      textKey: o.textKey,
      textPage: o.textPage,
      locked: o.locked || !o.run,
      ...(o.vars ? { vars: o.vars } : meta?.[i]?.vars ? { vars: meta[i]!.vars as Record<string, unknown> } : {}),
    }));
    scene.finished = scene.options.length === 0;
  }
  return ctx;
}

/** Create the scene for an event that is being entered (BeginEvent + initial page). */
export function createEventScene(run: any, id: string): EventScene {
  const def = getEventDef(id);
  const scene: EventScene = {
    id,
    page: def.initialPage ?? 'INITIAL',
    options: [],
    finished: false,
    vars: {},
    data: {},
    rng: eventRng(run.rngSet.seed, id),
  };
  const ctx = makeEventCtx(run, scene);
  if (def.calculateVars) def.calculateVars(ctx);
  ctx.refresh();
  return scene;
}
