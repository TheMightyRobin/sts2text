/* tslint:disable */
/* eslint-disable */

/**
 * The workbench, one per worker.
 */
export class Workbench {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * `GET /api/mcts-runs/aggregate` over `logs_json`.
     */
    static aggregate_runs(logs_json: string): string;
    /**
     * `POST /api/live/save` minus the storage: the payload to persist.
     * `saved_at` is the host clock as ISO-8601 (`2026-09-02T10:00:00Z`).
     */
    build_save(name: string, saved_at: string): string;
    /**
     * Dispatch one `/api/*` route. `method` is `GET` or `POST`.
     */
    call(method: string, route: string, body_json: string): string;
    /**
     * The streaming advisor routes (`…/card-advisor/stream`,
     * `…/decision-advisor/stream`): `on_frame` receives each NDJSON frame
     * as a JSON **string** (`{"type": "start"|"tick"|"result"|"error", …}`),
     * in order, the last one terminal; the worker posts each to the page,
     * which turns them into the response body. The return value is the
     * usual reply envelope with status 200 and a null body — the frames ARE
     * the response. See `sts2_workbench::api::Workbench::call_stream`.
     */
    call_stream(method: string, route: string, body_json: string, on_frame: Function): string;
    /**
     * Ironclad's Dread student's weights filename (`/e2e/<file>`,
     * v0.114.0), fetched only when a Dread Ironclad run needs it. `load_e2e`
     * takes its bytes too.
     */
    static e2e_dread_file(): string;
    /**
     * The e2e student's weights filename the page fetches on demand
     * (`/e2e/<file>`).
     */
    static e2e_file(): string;
    /**
     * The Fool's student's weights filename (`/e2e/<file>`, v0.114.0),
     * fetched only when a Fool run needs it. `load_e2e` takes its bytes too.
     */
    static e2e_fool_file(): string;
    /**
     * The live session's tree without node states (`null` when no run).
     */
    export_persist(): string;
    /**
     * A sweep as the host stores it (`"null"` for an unknown id).
     */
    export_sweep(id: string): string;
    /**
     * Whether the e2e student is loaded.
     */
    has_e2e(): boolean;
    /**
     * Whether Ironclad's Dread student is loaded.
     */
    has_e2e_dread(): boolean;
    /**
     * Whether the Fool's student is loaded.
     */
    has_e2e_fool(): boolean;
    /**
     * Whether a run is live (cheap probe for the worker).
     */
    has_live_run(): boolean;
    /**
     * Whether `character`'s champion is loaded.
     */
    has_ppo(character: string): boolean;
    /**
     * Whether a sweep still has trials to play.
     */
    has_running_sweep(): boolean;
    /**
     * Rebuild the session from `export_persist` output. `progress` is
     * called with `(done, total)` while the active path replays. The body
     * is the enriched active step.
     */
    import_persist(payload_json: string, progress: Function): string;
    /**
     * Restore a stored sweep; the usual reply envelope.
     */
    import_sweep(doc_json: string): string;
    /**
     * Load the e2e student from the fetched `.e2ew` bytes; the live run
     * picks it up. 400 when the bytes are not a weights file of the build
     * the student plays.
     */
    load_e2e(bytes: Uint8Array): string;
    /**
     * Load `character`'s champion from the fetched ONNX bytes; the live
     * run picks it up if it is that character's. 400 with tract's error
     * text when the bytes are not a loadable export.
     */
    load_ppo(character: string, bytes: Uint8Array): string;
    /**
     * `POST /api/load {path}` with the stored log text: parse it into the
     * replay store; `{status, body: {count, resume}}`.
     */
    load_run(path: string, text: string): string;
    /**
     * `GET /api/mcts-runs` over `logs_json` = `[[filename, text], …]`.
     */
    static mcts_runs(logs_json: string): string;
    /**
     * `config_json`: `{"assets_base": "https://…", "lang": "zh"}`
     * (`assets_base` defaults to `/assets`; `lang` to English — `"zh"`
     * shows game text in Simplified Chinese when the bundle carries it).
     */
    constructor(config_json: string);
    /**
     * The champion ONNX filename the page should fetch for `character`
     * (`/ppo/<file>`), as JSON `{"status", "body": "<file>"}` (400 for an
     * unknown character).
     */
    static ppo_champion_file(character: string): string;
    /**
     * `POST /api/saves/load`: restore a stored payload; the body is the
     * enriched step. `now` (ISO-8601, the host's clock) stamps the run log
     * of the live run the restore replaces (`take_run_log`).
     */
    restore_save(payload_json: string, now: string): string;
    /**
     * The list-view header of a stored payload (`GET /api/saves` rows).
     */
    static save_header(payload_json: string): string;
    /**
     * Record why the page could not fetch the Dread weights.
     */
    set_e2e_dread_error(reason: string): void;
    /**
     * Record why the page could not fetch the e2e weights.
     */
    set_e2e_error(reason: string): void;
    /**
     * Record why the page could not fetch the Fool's weights.
     */
    set_e2e_fool_error(reason: string): void;
    /**
     * Record why the page could not fetch `character`'s champion (offline,
     * a 404 …) so the panel and the brain can say so.
     */
    set_ppo_error(character: string, reason: string): void;
    /**
     * Play up to `max_trials` trials of the oldest running sweep; JSON
     * `{"active": bool, "finished": [ids]}`.
     */
    sweep_tick(max_trials: number): string;
    /**
     * The run log the last `/api/live/quit` wrote, as JSON
     * `{"filename", "text"}`, or `null` — collected once by the page,
     * which stores it under `filename`.
     */
    take_run_log(): string;
}

/**
 * Crate version, so the worker can log which engine build it loaded.
 */
export function version(): string;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_workbench_free: (a: number, b: number) => void;
    readonly version: () => [number, number];
    readonly workbench_aggregate_runs: (a: number, b: number) => [number, number];
    readonly workbench_build_save: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly workbench_call: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly workbench_call_stream: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: any) => [number, number];
    readonly workbench_e2e_dread_file: () => [number, number];
    readonly workbench_export_persist: (a: number) => [number, number];
    readonly workbench_export_sweep: (a: number, b: number, c: number) => [number, number];
    readonly workbench_has_e2e: (a: number) => number;
    readonly workbench_has_live_run: (a: number) => number;
    readonly workbench_has_ppo: (a: number, b: number, c: number) => number;
    readonly workbench_has_running_sweep: (a: number) => number;
    readonly workbench_import_persist: (a: number, b: number, c: number, d: any) => [number, number];
    readonly workbench_import_sweep: (a: number, b: number, c: number) => [number, number];
    readonly workbench_load_e2e: (a: number, b: number, c: number) => [number, number];
    readonly workbench_load_ppo: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly workbench_load_run: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly workbench_mcts_runs: (a: number, b: number) => [number, number];
    readonly workbench_new: (a: number, b: number) => [number, number, number];
    readonly workbench_ppo_champion_file: (a: number, b: number) => [number, number];
    readonly workbench_restore_save: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly workbench_save_header: (a: number, b: number) => [number, number];
    readonly workbench_set_e2e_dread_error: (a: number, b: number, c: number) => void;
    readonly workbench_set_ppo_error: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly workbench_sweep_tick: (a: number, b: number) => [number, number];
    readonly workbench_take_run_log: (a: number) => [number, number];
    readonly workbench_has_e2e_dread: (a: number) => number;
    readonly workbench_has_e2e_fool: (a: number) => number;
    readonly workbench_set_e2e_error: (a: number, b: number, c: number) => void;
    readonly workbench_set_e2e_fool_error: (a: number, b: number, c: number) => void;
    readonly workbench_e2e_file: () => [number, number];
    readonly workbench_e2e_fool_file: () => [number, number];
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
