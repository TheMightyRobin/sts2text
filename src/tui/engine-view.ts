import type { Step } from '../engine/client';
import type { Locale } from './engine-text';

export type OverlayKind = 'help' | 'deck' | 'relics' | 'log' | 'map';

/** One line in the action/history log (engine `label` or `details` entry). */
export interface LogEntry {
  text: string;
  kind: 'action' | 'detail';
}

export type EnginePending =
  | { kind: 'target'; cardIndex: number }
  | { kind: 'potionTarget'; slot: number };

export interface SetupState {
  character: string;
  seed: string;
  ascension: number;
}

/** Summary of the autosave shown on the home page (parsed from localStorage). */
export interface SaveSummary {
  character: string;
  seed: string;
  ascension: number;
  floor: number;
  act: number;
  hp: number;
  maxHp: number;
  savedAt: string;
  stepCount: number;
  inCombat: boolean;
  canResetTurn: boolean;
}

export interface OverlayState {
  kind: OverlayKind;
  page: number;
  /** Total pages of the overlay, filled in by the renderer. */
  pages?: number;
}

/** Action triggered by clicking a rendered hit region (mouse / tap). */
export type ClickAction =
  | { kind: 'command'; cmd: string }
  | { kind: 'page'; delta: number }
  | { kind: 'toggleOverlay'; overlay: OverlayKind }
  | { kind: 'closeOverlay' }
  | { kind: 'cancel' };

export interface EngineView {
  phase: 'loading' | 'error' | 'menu' | 'setup' | 'run';
  fatalError: string;
  locale: Locale;
  setup: SetupState;
  step: Step | null;
  input: string;
  /** 1-based cursor column / row for xterm after painting. */
  cursorX: number;
  cursorY: number;
  message: string;
  tone: '' | 'info' | 'error' | 'success';
  /** Short persistent notice shown next to the room title (e.g. chest reveal). */
  notice: string;
  overlay: OverlayState | null;
  pending: EnginePending | null;
  /** Autosave summary for the home page / setup screen. */
  save: SaveSummary | null;
  /** Full act map snapshot for the read-only map overlay (outside map_select). */
  mapData: Record<string, unknown> | null;
  /** Page index / page count for paginated card lists (`card_select`, `card_reward`). */
  listPage: number;
  listPages: number;
  /** Action history accumulated from engine replies (shown in the side panel). */
  log: LogEntry[];
}

/** Loosely-typed live state payload (engine JSON). */
export type EngineState = Record<string, any>;
