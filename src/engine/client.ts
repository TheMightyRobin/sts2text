/**
 * Thin browser-side client for the spire-mentor engine (Rust/WASM).
 *
 * The engine is the `sts2-workbench` crate: JSON in / JSON out, with the same
 * `/api/*` routes the reference web workbench uses. We run it on the main
 * thread — text-game actions take sub-millisecond time — and call it through
 * `Workbench.call(method, route, bodyJson)`, which returns a JSON envelope
 * `{ status, body }`.
 */

import init, { Workbench } from './pkg/sts2_workbench_wasm.js';
import wasmUrl from './pkg/sts2_workbench_wasm_bg.wasm.gz?url';
import { engineResponse } from './wasmLoad';

export interface Envelope<T = unknown> {
  status: number;
  body: T;
}

/** A live step: the decision name plus the whole enriched state behind it. */
export interface Step {
  idx: number;
  decision: string;
  state: Record<string, unknown>;
  meta?: {
    turn?: number | null;
    step_no?: number;
    floor?: number | null;
    act?: number | null;
    act_name?: string | null;
  };
  [key: string]: unknown;
}

/** `POST /api/live/action` response. A rejected move comes back as `error`. */
export interface ActionReply {
  step: Step;
  error: string | null;
  label: string;
  details: string[];
}

export interface StartOptions {
  character?: string;
  seed?: string;
  ascension?: number;
  act1?: string;
}

export class EngineApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {
    super(describeError(status, body));
    this.name = 'EngineApiError';
  }
}

function describeError(status: number, body: unknown): string {
  if (body && typeof body === 'object' && 'detail' in body) {
    const detail = (body as { detail?: unknown }).detail;
    if (typeof detail === 'string') return detail;
    if (detail != null) return JSON.stringify(detail);
  }
  return typeof body === 'string' ? body : `engine request failed (${status})`;
}

export class Sts2Engine {
  private constructor(private readonly wb: Workbench) {}

  /** Load the WASM module and construct the Chinese-language workbench. */
  static async load(lang = 'zh'): Promise<Sts2Engine> {
    await init({ module_or_path: engineResponse(wasmUrl) });
    return new Sts2Engine(new Workbench(JSON.stringify({ lang })));
  }

  /** Raw route call. Throws on HTTP status >= 400. */
  call<T = unknown>(method: string, route: string, body?: unknown): T {
    const raw = this.wb.call(method, route, body === undefined ? '' : JSON.stringify(body));
    const env = JSON.parse(raw) as Envelope<T>;
    if (env.status >= 400) throw new EngineApiError(env.status, env.body);
    return env.body;
  }

  /** Start a new live run. Defaults to Ironclad, Ascension 0. */
  start(options: StartOptions = {}): Step {
    return this.call<Step>('POST', '/api/live/start', {
      character: 'Ironclad',
      seed: 'STS2TEXT',
      ascension: 0,
      backend: 'rust',
      ...options,
    });
  }

  /** Current live step. */
  state(): Step {
    return this.call<Step>('GET', '/api/live/state');
  }

  /** Apply an action to the live run. Engine-side rule rejections land in `error`. */
  action(action: string, args: Record<string, unknown> = {}): ActionReply {
    return this.call<ActionReply>('POST', '/api/live/action', { action, args });
  }
}

let enginePromise: Promise<Sts2Engine> | null = null;

/** Shared engine instance (loads once per page). */
export function getEngine(lang = 'zh'): Promise<Sts2Engine> {
  enginePromise ??= Sts2Engine.load(lang);
  return enginePromise;
}
