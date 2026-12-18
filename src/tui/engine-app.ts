/**
 * Controller for the text client: owns the WASM engine, feeds it terminal
 * input, and translates each decision screen's commands into engine actions.
 */

import { Sts2Engine, type ActionReply, type Step } from '../engine/client';
import {
  CHARACTER_ALIASES,
  CHARACTERS,
  characterLabel,
  ui,
  type Locale,
} from './engine-text';
import type {
  ClickAction,
  EnginePending,
  EngineState,
  EngineView,
  OverlayKind,
  SaveSummary,
  SetupState,
} from './engine-view';

const AUTOSAVE_KEY = 'sts2text.autosave';
const AUTOSAVE_META_KEY = 'sts2text.autosave.meta';
const TURN_SAVE_KEY = 'sts2text.turnsave';
const LANG_KEY = 'sts2text.lang';

/** Metadata stored alongside the autosave (not part of the engine save payload). */
interface SaveMeta {
  decision: string;
  inCombat: boolean;
  turnKey: string;
}

/** Snapshot taken at the start of each player combat turn (save & load reset). */
interface TurnCheckpoint {
  key: string;
  save: unknown;
}

function nowIso(): string {
  return new Date().toISOString();
}

function randomSeed(): string {
  const n = Math.floor(Math.random() * 0xffffffff) >>> 0;
  return n.toString(36).toUpperCase().padStart(6, '7');
}

function normalizeLocale(raw: string | null | undefined): Locale {
  const v = String(raw ?? '').trim().toLowerCase();
  if (v === 'en' || v.startsWith('en-') || v === 'english') return 'en';
  return 'zh';
}

function storageGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode / quota — saves are best-effort */
  }
}

function storageRemove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

/** Locale requested by /play?lang=en|zh, then the saved preference, then Chinese. */
function readInitialLocale(): Locale {
  const query = new URLSearchParams(location.search).get('lang');
  if (query !== null && query.trim() !== '') return normalizeLocale(query);
  return normalizeLocale(storageGet(LANG_KEY) ?? 'zh');
}

/** Reflect the active language in the address bar so /play?lang=en|zh is shareable. */
function syncLangParam(locale: Locale): void {
  try {
    const url = new URL(location.href);
    if (url.searchParams.get('lang') === locale) return;
    url.searchParams.set('lang', locale);
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  } catch {
    /* history may be unavailable in sandboxed frames */
  }
}

function errText(e: unknown): string {
  if (e instanceof Error) return e.message;
  return String(e);
}

export class EngineApp {
  readonly view: EngineView;
  private engine: Sts2Engine | null = null;
  private busy = false;
  /** Identity (`act|floor|round`) of the current player combat turn. */
  private turnKey = '';

  constructor(private readonly onChange: () => void) {
    const setup: SetupState = { character: 'Ironclad', seed: randomSeed(), ascension: 0 };
    this.view = {
      phase: 'loading',
      fatalError: '',
      locale: readInitialLocale(),
      setup,
      step: null,
      input: '',
      cursorX: 1,
      cursorY: 1,
      message: '',
      tone: '',
      notice: '',
      overlay: null,
      pending: null,
      save: null,
      mapData: null,
      listPage: 0,
      listPages: 1,
      log: [],
    };
  }

  // -------------------------------------------------------------------------
  // Boot / persistence
  // -------------------------------------------------------------------------

  async init(): Promise<void> {
    const query = new URLSearchParams(location.search).get('lang');
    const locale = normalizeLocale(query ?? storageGet(LANG_KEY) ?? 'zh');
    this.view.locale = locale;
    if (query !== null) storageSet(LANG_KEY, locale);
    syncLangParam(locale);
    try {
      const engine = await Sts2Engine.load(locale);
      this.engine = engine;
      this.view.save = this.readSaveSummary();
      // With an existing save, land on the home page so the player can pick
      // continue vs. a fresh run; otherwise go straight to the new-run setup.
      this.view.phase = this.view.save ? 'menu' : 'setup';
    } catch (e) {
      this.view.phase = 'error';
      this.view.fatalError = ui(locale, 'boot.failed', { msg: errText(e) });
    }
    this.onChange();
  }

  private readMeta(): SaveMeta | null {
    const raw = storageGet(AUTOSAVE_META_KEY);
    if (!raw) return null;
    try {
      const m = JSON.parse(raw);
      if (!m || typeof m !== 'object') return null;
      return {
        decision: String(m.decision ?? ''),
        inCombat: m.inCombat === true,
        turnKey: String(m.turnKey ?? ''),
      };
    } catch {
      return null;
    }
  }

  private readTurnCheckpoint(): TurnCheckpoint | null {
    const raw = storageGet(TURN_SAVE_KEY);
    if (!raw) return null;
    try {
      const tc = JSON.parse(raw);
      if (!tc || typeof tc !== 'object' || typeof tc.key !== 'string' || !tc.save) return null;
      return { key: tc.key, save: tc.save };
    } catch {
      return null;
    }
  }

  private clearSave(): void {
    storageRemove(AUTOSAVE_KEY);
    storageRemove(AUTOSAVE_META_KEY);
    storageRemove(TURN_SAVE_KEY);
  }

  private readSaveSummary(): SaveSummary | null {
    const raw = storageGet(AUTOSAVE_KEY);
    if (!raw) return null;
    try {
      const p = JSON.parse(raw) as Record<string, any>;
      if (!p || typeof p !== 'object' || Array.isArray(p)) throw new Error('bad save');
      const prog = p.progress && typeof p.progress === 'object' ? p.progress : {};
      const meta = this.readMeta();
      const tc = this.readTurnCheckpoint();
      const inCombat = meta?.inCombat === true;
      return {
        character: String(p.character ?? ''),
        seed: String(p.seed ?? ''),
        ascension: Number(p.ascension ?? 0) || 0,
        floor: Number(prog.floor ?? 0) || 0,
        act: Number(prog.act ?? 0) || 0,
        hp: Number(prog.hp ?? 0) || 0,
        maxHp: Number(prog.max_hp ?? 0) || 0,
        savedAt: String(p.saved_at ?? ''),
        stepCount: Number(p.step_count ?? 0) || 0,
        inCombat,
        canResetTurn: inCombat && !!meta?.turnKey && !!tc && tc.key === meta.turnKey,
      };
    } catch {
      this.clearSave();
      return null;
    }
  }

  private continueRun(): void {
    if (!this.engine) return;
    const v = this.view;
    const raw = storageGet(AUTOSAVE_KEY);
    if (!raw) {
      this.clearSave();
      v.save = null;
      this.goSetup();
      return;
    }
    let payload: unknown;
    try {
      payload = JSON.parse(raw);
    } catch {
      this.clearSave();
      v.save = null;
      this.goSetup();
      return;
    }
    const meta = this.readMeta();
    let usedTurnSave = false;
    if (meta?.inCombat) {
      const tc = this.readTurnCheckpoint();
      if (tc && tc.key === meta.turnKey) {
        payload = tc.save;
        usedTurnSave = true;
      }
    }
    try {
      const step = this.engine.restoreSave(payload, nowIso());
      if (!step || typeof step !== 'object' || !step.state) throw new Error('bad step');
      v.phase = 'run';
      v.step = step;
      v.pending = null;
      v.overlay = null;
      v.mapData = null;
      v.listPage = 0;
      v.listPages = 1;
      v.log = [];
      v.notice = '';
      v.tone = 'info';
      v.message = ui(v.locale, usedTurnSave ? 'msg.turnReset' : 'msg.restored');
      this.turnKey = meta?.inCombat ? (meta.turnKey ?? '') : '';
      this.updateNotice(step);
      this.autosave();
    } catch (e) {
      this.clearSave();
      v.save = null;
      v.phase = 'setup';
      v.step = null;
      v.tone = 'error';
      v.message = `✗ ${errText(e)}`;
    }
    this.onChange();
  }

  private autosave(): void {
    if (!this.engine || !this.view.step) return;
    const step = this.view.step;
    if (step.decision === 'game_over') {
      this.clearSave();
      this.view.save = null;
      this.turnKey = '';
      return;
    }
    try {
      const payload = this.engine.buildSave('auto', nowIso());
      storageSet(AUTOSAVE_KEY, JSON.stringify(payload));
      const s: EngineState = (step.state ?? {}) as EngineState;
      const enemies: any[] = Array.isArray(s.enemies) ? s.enemies : [];
      const inCombat = step.decision === 'combat_play' || (step.decision === 'card_select' && enemies.length > 0);
      let turnKey = this.turnKey;
      if (step.decision === 'combat_play' && typeof s.round === 'number' && s.round > 0) {
        turnKey = `${s.act ?? ''}|${s.floor ?? ''}|${s.round}`;
        this.turnKey = turnKey;
      } else if (!inCombat) {
        turnKey = '';
        this.turnKey = '';
      }
      const meta: SaveMeta = { decision: step.decision, inCombat, turnKey };
      storageSet(AUTOSAVE_META_KEY, JSON.stringify(meta));
      if (!inCombat) {
        storageRemove(TURN_SAVE_KEY);
      } else if (step.decision === 'combat_play' && turnKey) {
        // Keep the snapshot from the start of this turn; overwrite only when a
        // new turn (or a new fight) begins.
        const existing = this.readTurnCheckpoint();
        if (!existing || existing.key !== turnKey) {
          const tc: TurnCheckpoint = { key: turnKey, save: payload };
          storageSet(TURN_SAVE_KEY, JSON.stringify(tc));
        }
      }
    } catch {
      /* ignore */
    }
  }

  // -------------------------------------------------------------------------
  // Input plumbing
  // -------------------------------------------------------------------------

  onData(data: string): void {
    // Page through card lists / paged overlays with PageUp/PageDown/arrows.
    if (this.handleNavKey(data)) return;
    // Ignore remaining arrow/function key escape sequences so they don't type junk.
    if (data.startsWith('\x1b[') || data.startsWith('\x1bO')) return;
    for (const ch of data) {
      if (ch === '\r' || ch === '\n') {
        void this.submit();
      } else if (ch === '\x7f' || ch === '\b') {
        if (this.view.input) {
          this.view.input = this.view.input.slice(0, -1);
          this.onChange();
        }
      } else if (ch === '\x1b') {
        this.handleEsc();
      } else if (ch === '\x03' || ch === '\t') {
        this.view.input = '';
        this.onChange();
      } else if (ch >= ' ') {
        this.view.input += ch;
        this.onChange();
      }
    }
  }

  /** Mouse wheel / trackpad scroll: same paging as n / p. */
  onWheel(deltaY: number): void {
    if (!Number.isFinite(deltaY) || deltaY === 0) return;
    this.pageBy(deltaY > 0 ? 1 : -1);
  }

  /** Click / tap on a rendered hit region (same semantics as typing the command). */
  onClick(action: ClickAction): void {
    if (this.busy) return;
    const v = this.view;
    switch (action.kind) {
      case 'cancel':
        this.handleEsc();
        return;
      case 'closeOverlay':
        if (v.overlay) {
          v.overlay = null;
          this.onChange();
        }
        return;
      case 'toggleOverlay':
        if (v.phase === 'run') this.toggleOverlay(action.overlay);
        return;
      case 'page':
        this.pageBy(action.delta);
        return;
      case 'command':
        v.input = action.cmd;
        void this.submit();
        return;
    }
  }

  private handleNavKey(data: string): boolean {
    if (data === '\x1b[6~' || data === '\x1b[B' || data === '\x1bOB') return this.pageBy(1);
    if (data === '\x1b[5~' || data === '\x1b[A' || data === '\x1bOA') return this.pageBy(-1);
    return false;
  }

  private pageBy(delta: number): boolean {
    const v = this.view;
    if (v.phase !== 'run' || !v.step) return false;
    if (v.overlay) {
      if (v.overlay.kind === 'help') return false;
      v.overlay.page = Math.max(0, v.overlay.page + delta);
      this.onChange();
      return true;
    }
    if (v.pending) return false;
    return this.turnListPage(delta);
  }

  private turnListPage(delta: number): boolean {
    const decision = this.view.step?.decision;
    const paged =
      decision === 'card_select' ||
      decision === 'card_reward' ||
      ((decision === 'combat_play' || decision === 'map_select') && this.view.listPages > 1);
    if (!paged) return false;
    this.view.listPage = Math.max(0, this.view.listPage + delta);
    this.view.message = '';
    this.view.tone = '';
    this.onChange();
    return true;
  }

  private handleEsc(): void {
    if (this.view.pending) {
      this.view.pending = null;
      this.setMessage(ui(this.view.locale, 'msg.cancelled'), 'info');
      return;
    }
    if (this.view.overlay) {
      this.view.overlay = null;
      this.onChange();
      return;
    }
    if (this.view.input) {
      this.view.input = '';
      this.onChange();
    }
  }

  private setMessage(text: string, tone: EngineView['tone'] = 'info'): void {
    this.view.message = text;
    this.view.tone = tone;
    this.onChange();
  }

  private setError(text: string): void {
    this.view.message = `✗ ${text}`;
    this.view.tone = 'error';
    this.onChange();
  }

  private toggleOverlay(kind: OverlayKind): void {
    if (this.view.overlay?.kind === kind) {
      this.view.overlay = null;
    } else {
      if (kind === 'map') this.view.mapData = this.fetchMapData();
      this.view.overlay = { kind, page: 0 };
    }
    this.view.message = '';
    this.view.tone = '';
    this.onChange();
  }

  private fetchMapData(): Record<string, unknown> | null {
    const st: EngineState = (this.view.step?.state ?? {}) as EngineState;
    try {
      const reply = this.engine?.liveMap();
      const fm = reply?.graphs?.[0]?.full_map;
      if (fm && typeof fm === 'object') return fm;
    } catch {
      /* fall back to the map attached to the current step */
    }
    const fm = st.full_map;
    return fm && typeof fm === 'object' ? fm : null;
  }

  // -------------------------------------------------------------------------
  // Submit (Enter)
  // -------------------------------------------------------------------------

  async submit(): Promise<void> {
    if (this.busy) return;
    const raw = this.view.input;
    this.view.input = '';
    const line = raw.trim();
    const parts = line.length ? line.split(/\s+/) : [];
    const cmd = (parts[0] ?? '').toLowerCase();
    const arg1 = parts[1] ?? '';

    // Global commands
    if (cmd === 'lang' || cmd === 'language' || cmd === 'l') {
      const target: Locale = arg1
        ? normalizeLocale(arg1)
        : this.view.locale === 'zh'
          ? 'en'
          : 'zh';
      await this.switchLanguage(target);
      return;
    }

    // Overlay navigation
    if (this.view.overlay) {
      if (cmd === 'n' || cmd === 'next' || cmd === 'pagedown') {
        this.view.overlay.page += 1;
        this.onChange();
        return;
      }
      if (cmd === 'p' || cmd === 'prev' || cmd === 'pageup') {
        this.view.overlay.page = Math.max(0, this.view.overlay.page - 1);
        this.onChange();
        return;
      }
      if (cmd === 'help' || cmd === '?' || cmd === 'h') {
        this.toggleOverlay('help');
        return;
      }
      if (cmd === 'deck' || cmd === 'd') {
        this.toggleOverlay('deck');
        return;
      }
      if (cmd === 'relics' || cmd === 'r') {
        this.toggleOverlay('relics');
        return;
      }
      if (cmd === 'log' || cmd === 'history') {
        this.toggleOverlay('log');
        return;
      }
      if (cmd === 'map' || cmd === 'm') {
        this.toggleOverlay('map');
        return;
      }
      if (cmd === 'home' || cmd === 'menu' || cmd === 'title') {
        this.goHome();
        return;
      }
      if (cmd === 'new' || cmd === 'restart') {
        this.goSetup();
        return;
      }
      this.view.overlay = null;
      this.onChange();
      return;
    }

    if (this.view.phase === 'menu') {
      this.submitMenu(cmd);
      return;
    }
    if (this.view.phase === 'setup') {
      this.submitSetup(cmd, arg1, parts);
      return;
    }
    if (this.view.phase !== 'run' || !this.view.step || !this.engine) {
      this.onChange();
      return;
    }

    if (cmd === 'help' || cmd === '?' || cmd === 'h') {
      this.toggleOverlay('help');
      return;
    }
    if (cmd === 'deck' || cmd === 'd') {
      this.toggleOverlay('deck');
      return;
    }
    if (cmd === 'relics' || cmd === 'r') {
      this.toggleOverlay('relics');
      return;
    }
    if (cmd === 'log' || cmd === 'history') {
      this.toggleOverlay('log');
      return;
    }
    if (cmd === 'map' || cmd === 'm') {
      this.toggleOverlay('map');
      return;
    }
    if (cmd === 'home' || cmd === 'menu' || cmd === 'title') {
      this.goHome();
      return;
    }

    // Pending target selection takes priority over screen commands.
    if (this.view.pending) {
      this.submitPending(line, cmd);
      return;
    }

    if (this.view.step.decision === 'game_over') {
      if (cmd === 'new' || cmd === 'restart' || cmd === '' || cmd === 'enter' || cmd === 'start') {
        this.goSetup();
        return;
      }
      this.setError(ui(this.view.locale, 'msg.unknownCommand', { cmd: raw }));
      return;
    }

    if (cmd === 'new') {
      this.goSetup();
      return;
    }

    // Empty Enter: accept the sole enabled option on a choice screen.
    if (cmd === '') {
      const single = this.singleEnabledOption(this.view.step);
      if (single) {
        this.applyAction(single.action, single.args ?? {});
        return;
      }
      this.onChange();
      return;
    }

    this.view.message = '';
    this.view.tone = '';
    this.view.notice = '';

    switch (this.view.step.decision) {
      case 'combat_play':
        this.submitCombat(cmd, arg1, parts);
        break;
      case 'map_select':
        this.submitMap(cmd);
        break;
      case 'card_reward':
        this.submitCardReward(cmd);
        break;
      case 'card_select':
        this.submitCardSelect(cmd);
        break;
      case 'event_choice':
      case 'rest_site':
      case 'rewards':
      case 'treasure':
      case 'bundle_select':
        this.submitOptions(cmd);
        break;
      case 'shop':
        this.submitShop(cmd, arg1);
        break;
      default:
        this.submitOptions(cmd);
        break;
    }
  }

  private submitMenu(cmd: string): void {
    const v = this.view;
    const locale = v.locale;
    if (cmd === 'help' || cmd === '?' || cmd === 'h') {
      this.setMessage(ui(locale, 'menu.hint'), 'info');
      return;
    }
    if (cmd === '' || cmd === '1' || cmd === 'continue' || cmd === 'c' || cmd === 'resume' || cmd === 'start') {
      if (v.save) {
        this.continueRun();
        return;
      }
      this.goSetup();
      return;
    }
    if (cmd === '2' || cmd === 'new' || cmd === 'n' || cmd === 'restart') {
      this.goSetup();
      return;
    }
    this.setError(ui(locale, 'msg.unknownCommand', { cmd }));
  }

  private goHome(): void {
    const v = this.view;
    if (v.phase === 'run' && v.step) this.autosave();
    v.save = this.readSaveSummary();
    v.phase = v.save ? 'menu' : 'setup';
    v.step = null;
    v.pending = null;
    v.overlay = null;
    v.mapData = null;
    v.listPage = 0;
    v.listPages = 1;
    v.message = '';
    v.tone = '';
    v.notice = '';
    v.log = [];
    this.turnKey = '';
    this.onChange();
  }

  private goSetup(): void {
    this.view.save = this.readSaveSummary();
    this.view.phase = 'setup';
    this.view.step = null;
    this.view.pending = null;
    this.view.overlay = null;
    this.view.mapData = null;
    this.view.listPage = 0;
    this.view.listPages = 1;
    this.view.message = '';
    this.view.tone = '';
    this.view.notice = '';
    this.view.log = [];
    this.turnKey = '';
    this.view.setup = {
      character: this.view.setup.character,
      seed: randomSeed(),
      ascension: this.view.setup.ascension,
    };
    this.onChange();
  }

  private submitSetup(cmd: string, arg1: string, parts: string[]): void {
    const v = this.view;
    const locale = v.locale;
    const clearMsg = (): void => {
      v.message = '';
      v.tone = '';
    };
    if (cmd === 'help' || cmd === '?' || cmd === 'h') {
      this.setMessage(ui(locale, 'setup.hint'), 'info');
      return;
    }
    if (cmd === 'home' || cmd === 'menu' || cmd === 'title') {
      this.goHome();
      return;
    }
    if (cmd === 'start' || cmd === 'begin' || cmd === 'go' || cmd === '') {
      void this.startRun();
      return;
    }
    if (/^[1-5]$/.test(cmd)) {
      v.setup.character = CHARACTERS[Number(cmd) - 1].id;
      clearMsg();
      this.onChange();
      return;
    }
    if (cmd === 'char' || cmd === 'character' || cmd === 'c') {
      if (/^[1-5]$/.test(arg1)) {
        v.setup.character = CHARACTERS[Number(arg1) - 1].id;
      } else {
        const alias = CHARACTER_ALIASES[arg1.toLowerCase()];
        if (!alias) {
          this.setError(ui(locale, 'msg.unknownChar', { name: arg1 || '?' }));
          return;
        }
        v.setup.character = alias;
      }
      clearMsg();
      this.onChange();
      return;
    }
    if (cmd === 'seed' || cmd === 's') {
      const value = parts.slice(1).join(' ').trim();
      v.setup.seed = value || randomSeed();
      clearMsg();
      this.onChange();
      return;
    }
    if (cmd === 'asc' || cmd === 'ascension' || cmd === 'a') {
      const n = Number(arg1);
      if (!Number.isInteger(n) || n < 0 || n > 20) {
        this.setError(ui(locale, 'msg.outOfRange'));
        return;
      }
      v.setup.ascension = n;
      clearMsg();
      this.onChange();
      return;
    }
    this.setError(ui(locale, 'msg.unknownCommand', { cmd: cmd }));
  }

  private async startRun(): Promise<void> {
    if (!this.engine) return;
    const v = this.view;
    const locale = v.locale;
    const seed = v.setup.seed.trim() || randomSeed();
    v.setup.seed = seed;
    try {
      const step = this.engine.start({
        character: v.setup.character,
        seed,
        ascension: v.setup.ascension,
      });
      v.phase = 'run';
      v.step = step;
      v.pending = null;
      v.overlay = null;
      v.save = null;
      v.listPage = 0;
      v.listPages = 1;
      v.notice = '';
      v.mapData = null;
      v.log = [];
      this.turnKey = '';
      storageRemove(TURN_SAVE_KEY);
      v.tone = 'success';
      v.message = ui(locale, 'setup.started', {
        character: characterLabel(locale, v.setup.character),
        seed,
        asc: v.setup.ascension,
      });
      this.updateNotice(step);
      this.autosave();
    } catch (e) {
      v.tone = 'error';
      v.message = `✗ ${errText(e)}`;
    }
    this.onChange();
  }

  private async switchLanguage(target: Locale): Promise<void> {
    if (target === this.view.locale) {
      this.onChange();
      return;
    }
    if (!this.engine) {
      this.view.locale = target;
      storageSet(LANG_KEY, target);
      syncLangParam(target);
      this.onChange();
      return;
    }
    this.busy = true;
    const v = this.view;
    const wasRun = v.phase === 'run' && !!v.step;
    try {
      // A run must survive the engine swap: snapshot it first, restore into the
      // new workbench, and only then swap. On failure the old run stays intact.
      const payload = wasRun ? this.engine.buildSave('auto', nowIso()) : null;
      const next = await Sts2Engine.load(target);
      const restored = wasRun ? next.restoreSave(payload, nowIso()) : null;
      if (wasRun && (!restored || typeof restored !== 'object' || !restored.state)) {
        throw new Error('restore failed');
      }
      this.engine = next;
      v.locale = target;
      storageSet(LANG_KEY, target);
      syncLangParam(target);
      if (restored) {
        v.phase = 'run';
        v.step = restored;
      }
      v.pending = null;
      v.overlay = null;
      v.mapData = null;
      v.listPage = 0;
      v.listPages = 1;
      v.tone = 'info';
      v.message = ui(target, 'msg.langChanged', { lang: target === 'zh' ? '简体中文' : 'English' });
    } catch (e) {
      this.busy = false;
      this.setError(errText(e));
      return;
    }
    if (this.view.phase === 'run' && this.view.step) this.autosave();
    this.busy = false;
    this.onChange();
  }

  // -------------------------------------------------------------------------
  // Pending target picking
  // -------------------------------------------------------------------------

  private submitPending(line: string, cmd: string): void {
    const v = this.view;
    const locale = v.locale;
    const pending = v.pending!;
    if (cmd === '0' || cmd === 'cancel' || cmd === 'esc') {
      v.pending = null;
      this.setMessage(ui(locale, 'msg.cancelled'), 'info');
      return;
    }
    if (!/^\d+$/.test(cmd)) {
      this.setError(ui(locale, 'msg.pressEsc'));
      return;
    }
    const step = v.step!;
    const state: EngineState = (step.state ?? {}) as EngineState;
    const enemies: any[] = (state.enemies ?? []).filter((e: any) => (e.hp ?? 1) > 0);
    const enemy = enemies[Number(cmd) - 1];
    if (!enemy) {
      this.setError(ui(locale, 'msg.outOfRange'));
      return;
    }
    v.pending = null;
    v.message = '';
    v.tone = '';
    v.notice = '';
    if (pending.kind === 'target') {
      this.applyAction('play_card', { card_index: pending.cardIndex, target_index: enemy.index });
    } else {
      this.applyAction('use_potion', { potion_index: pending.slot, target_index: enemy.index });
    }
    void line;
  }

  // -------------------------------------------------------------------------
  // Applying actions
  // -------------------------------------------------------------------------

  private applyAction(action: string, args: Record<string, unknown>): void {
    if (!this.engine) return;
    let reply: ActionReply;
    try {
      reply = this.engine.action(action, args);
    } catch (e) {
      this.setError(errText(e));
      return;
    }
    this.applyReply(reply);
  }

  private applyReply(reply: ActionReply): void {
    if (reply.error) {
      this.setError(reply.error);
      return;
    }
    this.view.step = reply.step;
    this.view.pending = null;
    this.view.overlay = null;
    this.view.listPage = 0;
    this.view.listPages = 1;
    this.view.message = '';
    this.view.tone = '';
    // Append the engine's action label + state diff as the side-panel log.
    const label = typeof reply.label === 'string' ? reply.label.trim() : '';
    if (label) this.view.log.push({ text: label, kind: 'action' });
    for (const raw of Array.isArray(reply.details) ? reply.details : []) {
      const text = String(raw ?? '').trim();
      if (!text || text === label) continue;
      this.view.log.push({ text, kind: 'detail' });
    }
    if (this.view.log.length > 400) this.view.log.splice(0, this.view.log.length - 400);
    this.updateNotice(reply.step);
    this.autosave();
    this.onChange();
  }

  private updateNotice(step: Step): void {
    const locale = this.view.locale;
    const rv: any = (step.state as EngineState | undefined)?.room_reveal;
    if (rv && rv.kind === 'treasure') {
      const gold = Number(rv.gold ?? 0);
      if (rv.relic) {
        this.view.notice = ui(locale, 'msg.roomRevealRelic', { gold, relic: String(rv.relic.name ?? rv.relic.id ?? '?') });
      } else if (rv.relic === null) {
        this.view.notice = ui(locale, 'msg.roomRevealEmpty', { gold });
      } else {
        this.view.notice = ui(locale, 'msg.roomRevealGold', { gold });
      }
    } else {
      this.view.notice = '';
    }
  }

  private stateOf(): EngineState {
    return (this.view.step?.state ?? {}) as EngineState;
  }

  private singleEnabledOption(step: Step): { action: string; args?: Record<string, unknown> } | null {
    if (step.decision === 'combat_play') return null;
    const s: EngineState = step.state ?? {};
    const options: any[] = (s.options ?? []).filter((o: any) => o.enabled !== false);
    if (options.length === 1) return { action: String(options[0].action), args: options[0].args ?? {} };
    return null;
  }

  // -------------------------------------------------------------------------
  // Combat
  // -------------------------------------------------------------------------

  private submitCombat(cmd: string, arg1: string, _parts: string[]): void {
    const locale = this.view.locale;
    const step = this.view.step!;
    const s = this.stateOf();
    const hand: any[] = s.hand ?? [];
    const aliveEnemies: any[] = (s.enemies ?? []).filter((e: any) => (e.hp ?? 1) > 0);

    if (cmd === 'end' || cmd === 'e' || cmd === 'endturn' || cmd === 'et') {
      this.applyAction('end_turn', {});
      return;
    }

    if (cmd === 'use' || cmd === 'potion' || cmd === 'p' || cmd === 'u') {
      const potions: any[] = (s.player?.potions ?? []).filter(Boolean);
      if (!/^\d+$/.test(arg1)) {
        this.setError(ui(locale, 'msg.unknownCommand', { cmd: 'use ' + arg1 }));
        return;
      }
      const slot = Number(arg1) - 1;
      if (slot < 0 || slot >= potions.length) {
        this.setError(ui(locale, 'msg.noPotion'));
        return;
      }
      this.tryUsePotion(slot, aliveEnemies);
      return;
    }

    if (/^\d+$/.test(cmd)) {
      const n = Number(cmd);
      if (n === 0) {
        this.onChange();
        return;
      }
      const card = hand[n - 1];
      if (!card) {
        this.setError(ui(locale, 'msg.outOfRange'));
        return;
      }
      const needsTarget = card.target_type === 'AnyEnemy';
      if (card.can_play === false) {
        this.setError(ui(locale, 'msg.cardUnavailable'));
        return;
      }
      if (needsTarget) {
        if (aliveEnemies.length === 0) {
          this.setError(ui(locale, 'msg.noTarget'));
          return;
        }
        if (aliveEnemies.length === 1) {
          this.applyAction('play_card', { card_index: card.index, target_index: aliveEnemies[0].index });
          return;
        }
        this.view.pending = { kind: 'target', cardIndex: card.index };
        this.view.message = '';
        this.view.tone = '';
        this.onChange();
        return;
      }
      this.applyAction('play_card', { card_index: card.index });
      return;
    }

    this.setError(ui(locale, 'msg.unknownCommand', { cmd }));
  }

  private tryUsePotion(slot: number, aliveEnemies: any[]): void {
    const locale = this.view.locale;
    if (!this.engine) return;
    // Try without a target first; potions that need one come back with an error mentioning it.
    let reply: ActionReply;
    try {
      reply = this.engine.action('use_potion', { potion_index: slot });
    } catch (e) {
      this.setError(errText(e));
      return;
    }
    if (reply.error) {
      const needsTarget = /target|目标|enemy|敌人/i.test(reply.error);
      if (needsTarget) {
        if (aliveEnemies.length === 0) {
          this.setError(ui(locale, 'msg.noTarget'));
          return;
        }
        if (aliveEnemies.length === 1) {
          this.applyAction('use_potion', { potion_index: slot, target_index: aliveEnemies[0].index });
          return;
        }
        this.view.pending = { kind: 'potionTarget', slot };
        this.view.message = '';
        this.view.tone = '';
        this.onChange();
        return;
      }
      this.setError(reply.error);
      return;
    }
    this.applyReply(reply);
  }

  // -------------------------------------------------------------------------
  // Map / rewards / events / options
  // -------------------------------------------------------------------------

  private submitMap(cmd: string): void {
    const locale = this.view.locale;
    const step = this.view.step!;
    const s = this.stateOf();
    const opts: any[] = (s.options ?? []).filter((o: any) => o.action === 'select_map_node');
    if (opts.length === 0) {
      this.setError(ui(locale, 'msg.outOfRange'));
      return;
    }
    const chosen = this.pickOption(cmd, opts, locale);
    if (!chosen) return;
    this.applyAction(String(chosen.action), chosen.args ?? {});
    void step;
  }

  private pickOption(cmd: string, opts: any[], locale: Locale): any | null {
    if (!/^\d+$/.test(cmd)) {
      this.setError(ui(locale, 'msg.unknownCommand', { cmd }));
      return null;
    }
    const n = Number(cmd);
    const o = opts[n - 1];
    if (!o) {
      this.setError(ui(locale, 'msg.outOfRange'));
      return null;
    }
    if (o.enabled === false) {
      this.setError(ui(locale, 'msg.disabled'));
      return null;
    }
    return o;
  }

  private submitCardReward(cmd: string): void {
    const locale = this.view.locale;
    const s = this.stateOf();
    const cards: any[] = s.cards ?? [];
    if (cmd === 'n' || cmd === 'next' || cmd === 'pagedown') {
      this.turnListPage(1);
      return;
    }
    if (cmd === 'p' || cmd === 'prev' || cmd === 'pageup') {
      this.turnListPage(-1);
      return;
    }
    if (cmd === 'skip' || cmd === 's') {
      if (s.can_skip === false) {
        this.setError(ui(locale, 'msg.disabled'));
        return;
      }
      this.applyAction('skip_card_reward', {});
      return;
    }
    if (!/^\d+$/.test(cmd)) {
      this.setError(ui(locale, 'msg.unknownCommand', { cmd }));
      return;
    }
    const card = cards[Number(cmd) - 1];
    if (!card) {
      this.setError(ui(locale, 'msg.outOfRange'));
      return;
    }
    this.applyAction('select_card_reward', { card_index: card.index });
  }

  private submitCardSelect(cmd: string): void {
    const locale = this.view.locale;
    const s = this.stateOf();
    const cards: any[] = s.cards ?? [];
    const min = Number(s.min_select ?? 1);
    const canSkip =
      s.can_skip === true || min === 0 || (s.options ?? []).some((o: any) => o.action === 'skip_select' && o.enabled !== false);
    if (cmd === 'n' || cmd === 'next' || cmd === 'pagedown') {
      this.turnListPage(1);
      return;
    }
    if (cmd === 'p' || cmd === 'prev' || cmd === 'pageup') {
      this.turnListPage(-1);
      return;
    }
    if (cmd === 'skip' || cmd === 's' || cmd === 'skip_select') {
      if (!canSkip) {
        this.setError(ui(locale, 'msg.disabled'));
        return;
      }
      this.applyAction('skip_select', {});
      return;
    }
    if (!/^\d+$/.test(cmd)) {
      this.setError(ui(locale, 'msg.unknownCommand', { cmd }));
      return;
    }
    const n = Number(cmd);
    const card = cards[n - 1];
    if (!card) {
      this.setError(ui(locale, 'msg.outOfRange'));
      return;
    }
    const opts: any[] = s.options ?? [];
    const opt = opts[n - 1];
    if (opt && opt.action === 'select_cards' && opt.enabled !== false && cards.length === opts.filter((o: any) => o.action === 'select_cards').length) {
      this.applyAction('select_cards', opt.args ?? { indices: String(card.index) });
      return;
    }
    this.applyAction('select_cards', { indices: String(card.index) });
  }

  private submitOptions(cmd: string): void {
    const locale = this.view.locale;
    const step = this.view.step!;
    const s = this.stateOf();
    const opts: any[] = s.options ?? [];
    if (cmd === 'skip' || cmd === 's') {
      const skipOpt = opts.find((o: any) => o.action === 'skip_select' || o.action === 'skip_reward' || o.action === 'skip_card_reward');
      if (skipOpt && skipOpt.enabled !== false) {
        this.applyAction(String(skipOpt.action), skipOpt.args ?? {});
        return;
      }
      if (step.decision === 'card_reward' && s.can_skip !== false) {
        this.applyAction('skip_card_reward', {});
        return;
      }
      this.setError(ui(locale, 'msg.disabled'));
      return;
    }
    if (step.decision === 'bundle_select') {
      const bundles: any[] = s.bundles ?? [];
      if (/^\d+$/.test(cmd)) {
        const b = bundles[Number(cmd) - 1];
        if (!b) {
          this.setError(ui(locale, 'msg.outOfRange'));
          return;
        }
        this.applyAction('select_bundle', { bundle_index: b.index ?? Number(cmd) - 1 });
        return;
      }
      this.setError(ui(locale, 'msg.unknownCommand', { cmd }));
      return;
    }
    if (opts.length === 0) {
      this.setError(ui(locale, 'msg.outOfRange'));
      return;
    }
    const chosen = this.pickOption(cmd, opts, locale);
    if (!chosen) return;
    this.applyAction(String(chosen.action), chosen.args ?? {});
  }

  // -------------------------------------------------------------------------
  // Shop
  // -------------------------------------------------------------------------

  private submitShop(cmd: string, arg1: string): void {
    const locale = this.view.locale;
    const s = this.stateOf();
    const opts: any[] = s.options ?? [];
    const buyOpts = opts.filter((o: any) => ['buy_card', 'buy_relic', 'buy_potion'].includes(String(o.action)));

    let numToken = '';
    if (cmd === 'buy' || cmd === 'b' || cmd === 'take') numToken = arg1;
    else if (/^\d+$/.test(cmd)) numToken = cmd;

    if (numToken) {
      if (!/^\d+$/.test(numToken)) {
        this.setError(ui(locale, 'msg.unknownCommand', { cmd: 'buy ' + numToken }));
        return;
      }
      const n = Number(numToken);
      const o = buyOpts[n - 1];
      if (!o) {
        this.setError(ui(locale, 'msg.outOfRange'));
        return;
      }
      if (o.enabled === false) {
        this.setError(ui(locale, 'msg.disabled'));
        return;
      }
      this.applyAction(String(o.action), o.args ?? {});
      return;
    }

    if (cmd === 'remove' || cmd === 'removal') {
      const o = opts.find((x: any) => x.action === 'remove_card' && x.enabled !== false);
      if (!o) {
        this.setError(ui(locale, 'msg.disabled'));
        return;
      }
      this.applyAction('remove_card', {});
      return;
    }

    if (cmd === 'leave' || cmd === 'next' || cmd === 'e' || cmd === 'exit' || cmd === 'q') {
      const o = opts.find((x: any) => x.action === 'leave_room' || x.action === 'proceed');
      if (o) {
        this.applyAction(String(o.action), o.args ?? {});
      } else {
        this.applyAction('leave_room', {});
      }
      return;
    }

    this.setError(ui(locale, 'msg.unknownCommand', { cmd }));
  }
}
