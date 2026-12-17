/**
 * Application state machine & command handling for the terminal UI.
 * Views are drawn in render.ts from this state.
 */

import { getLocale, localeName, LOCALES, setLocale, t } from '../i18n';
import { cardName } from '../i18n/describe';
import {
  Cmd,
  type CardInst,
  type Combat,
  type CombatUi,
  type Creature,
} from '../game/combat';
import { getCardDef, getCharacterDef, getPotionDef } from '../game/registry';
import { RunState, type MapNode, type RoomState } from '../game/run';
import { revealCrystalSphere, sphereCount, sphereInProgress } from '../game/content/events_shared';
import { VP } from '../game/types';
import '../game/content';

export type Phase = 'splash' | 'setup' | 'run';

export type Overlay =
  | { kind: 'help' }
  | { kind: 'deck' }
  | { kind: 'relics' }
  | { kind: 'map' }
  | { kind: 'pile'; pile: 'draw' | 'discard' | 'exhaust' };

export type Pending =
  | { kind: 'target'; card: CardInst }
  | { kind: 'potionTarget'; slot: number }
  | { kind: 'cardPick'; purpose: string; cards: CardInst[]; resolve: (c: CardInst | null) => void }
  | { kind: 'bundlePick'; bundles: CardInst[][]; resolve: (b: CardInst[] | null) => void }
  | { kind: 'smith' }
  | { kind: 'remove' }
  /** Reward room: all potion slots are full — choose which potion to discard for the reward. */
  | { kind: 'potionReplace'; potionId: string };

export interface SetupState {
  characterId: string;
  ascension: number;
  seed: string;
}

export interface AppState {
  phase: Phase;
  input: string;
  message: string;
  messageTone: 'info' | 'error' | 'success';
  setup: SetupState;
  run: RunState | null;
  overlay: Overlay | null;
  pending: Pending | null;
  busy: boolean;
  history: string[];
  historyIndex: number;
  /** cursor position computed by the renderer for the real xterm cursor */
  cursorX: number;
  cursorY: number;
  /** transient message set by entering a room */
  roomMessage: string;
}

export const ALL_CHARACTERS: { id: string; locked: boolean }[] = [
  { id: 'ironclad', locked: false },
  { id: 'silent', locked: false },
  { id: 'defect', locked: true },
  { id: 'necrobinder', locked: true },
  { id: 'regent', locked: true },
  { id: 'fool', locked: true },
];

export class GameApp {
  state: AppState;
  private renderCb: () => void;

  constructor(renderCb: () => void) {
    this.renderCb = renderCb;
    this.state = {
      phase: 'splash',
      input: '',
      message: '',
      messageTone: 'info',
      setup: { characterId: 'ironclad', ascension: 0, seed: '' },
      run: null,
      overlay: null,
      pending: null,
      busy: false,
      history: [],
      historyIndex: -1,
      cursorX: 0,
      cursorY: 0,
      roomMessage: '',
    };
  }

  refresh(): void {
    this.renderCb();
  }

  info(msg: string): void {
    this.state.message = msg;
    this.state.messageTone = 'info';
  }
  ok(msg: string): void {
    this.state.message = msg;
    this.state.messageTone = 'success';
  }
  error(msg: string): void {
    this.state.message = msg;
    this.state.messageTone = 'error';
  }

  // -------------------------------------------------------------------------
  // Raw keyboard input from xterm
  // -------------------------------------------------------------------------
  onData(data: string): void {
    if (this.state.busy) return;
    if (data === '\r' || data === '\n') {
      void this.submit();
      return;
    }
    if (data === '\x7f' || data === '\b') {
      this.state.input = this.state.input.slice(0, -1);
      this.refresh();
      return;
    }
    if (data === '\x1b') {
      void this.onEscape();
      return;
    }
    if (data === '\x03') {
      this.state.input = '';
      this.refresh();
      return;
    }
    if (data === '\x1b[A' || data === '\x1b[B') {
      // history navigation
      const h = this.state.history;
      if (h.length === 0) return;
      if (data === '\x1b[A') {
        this.state.historyIndex = this.state.historyIndex < 0 ? h.length - 1 : Math.max(0, this.state.historyIndex - 1);
      } else {
        this.state.historyIndex = this.state.historyIndex < 0 ? -1 : Math.min(h.length - 1, this.state.historyIndex + 1);
        if (this.state.historyIndex === h.length - 1) this.state.historyIndex = -1;
      }
      this.state.input = this.state.historyIndex >= 0 ? h[this.state.historyIndex]! : '';
      this.refresh();
      return;
    }
    // printable input
    for (const ch of data) {
      const cp = ch.codePointAt(0)!;
      if (cp >= 32 && cp !== 127) this.state.input += ch;
    }
    this.refresh();
  }

  async onEscape(): Promise<void> {
    if (this.state.pending) {
      this.cancelPending();
      return;
    }
    if (this.state.overlay) {
      this.state.overlay = null;
      this.refresh();
      return;
    }
    if (this.state.input) {
      this.state.input = '';
      this.refresh();
    }
  }

  private cancelPending(): void {
    const p = this.state.pending;
    if (!p) return;
    this.state.pending = null;
    if (p.kind === 'cardPick') p.resolve(null);
    if (p.kind === 'bundlePick') p.resolve(null);
    this.info(t('ui.cancelled'));
    this.refresh();
  }

  // -------------------------------------------------------------------------
  // Card pick requests coming from the combat engine (await c.ui.chooseCard)
  // -------------------------------------------------------------------------
  private ui(): CombatUi {
    return {
      chooseCard: (purpose: string, cards: CardInst[]) =>
        new Promise<CardInst | null>((resolve) => {
          // A picker needs keyboard input, so never keep the app locked busy while waiting.
          this.state.busy = false;
          this.state.pending = { kind: 'cardPick', purpose, cards, resolve };
          this.state.overlay = null;
          this.refresh();
        }),
      chooseBundle: (bundles: CardInst[][]) =>
        new Promise<CardInst[] | null>((resolve) => {
          this.state.busy = false;
          this.state.pending = { kind: 'bundlePick', bundles, resolve };
          this.state.overlay = null;
          this.refresh();
        }),
    };
  }

  // -------------------------------------------------------------------------
  // Submit current input line
  // -------------------------------------------------------------------------
  async submit(): Promise<void> {
    const raw = this.state.input.trim();
    const hadInput = raw.length > 0;
    this.state.input = '';
    if (hadInput) {
      this.state.history.push(raw);
      this.state.historyIndex = -1;
    }
    const parts = raw.split(/\s+/).filter(Boolean);
    const cmd = (parts[0] ?? '').toLowerCase();
    const arg = parts[1] ?? '';

    // Overlay: only escape/close or language/help handled
    if (this.state.overlay) {
      const mapToggle = this.state.overlay.kind === 'map' && (cmd === 'm' || cmd === 'map');
      if (cmd === '' || cmd === 'q' || cmd === 'esc' || cmd === 'close' || mapToggle) {
        this.state.overlay = null;
        this.refresh();
        return;
      }
      if (cmd === 'lang') {
        this.handleLang(arg);
        return;
      }
      if (cmd === 'help' || cmd === '?') {
        this.state.overlay = { kind: 'help' };
        this.refresh();
        return;
      }
      this.info(t('ui.escToClose'));
      this.refresh();
      return;
    }

    // Global commands (any phase)
    if (cmd === 'lang' || cmd === 'language' || cmd === 'l') {
      if (cmd === 'l' && this.state.pending) {
        // fallthrough: 'l' is not a global shortcut while pending
      } else {
        this.handleLang(arg || '');
        return;
      }
    }
    if (cmd === 'help' || cmd === '?') {
      this.state.overlay = { kind: 'help' };
      this.refresh();
      return;
    }
    if (cmd === 'new') {
      this.toSetup();
      return;
    }

    if (this.state.phase === 'splash') {
      if (cmd === '' || cmd === 'enter' || cmd === 'start') {
        this.toSetup();
        return;
      }
      this.error(t('ui.unknownCommand', { cmd: raw }));
      this.refresh();
      return;
    }

    if (this.state.phase === 'setup') {
      this.handleSetup(cmd, arg, parts);
      return;
    }

    if (cmd === 'd' || cmd === 'deck') {
      this.state.overlay = { kind: 'deck' };
      this.refresh();
      return;
    }
    if (cmd === 'r' || cmd === 'relics') {
      this.state.overlay = { kind: 'relics' };
      this.refresh();
      return;
    }

    // Pending numeric pickers come first
    if (this.state.pending) {
      await this.handlePending(cmd, raw);
      return;
    }

    const run = this.state.run;
    if (!run) return;

    // Peek at the map from any room (`m` / `map`; pressing it again or Esc closes it).
    if (cmd === 'm' || cmd === 'map') {
      if (!run.room) {
        // Already on the map screen.
        this.refresh();
        return;
      }
      this.state.overlay = { kind: 'map' };
      this.state.message = '';
      this.refresh();
      return;
    }

    // Discard a potion from any room (`discard N` / `drop N`).
    if (cmd === 'discard' || cmd === 'drop' || cmd === 'toss') {
      if (arg === '') {
        this.error(t('ui.discardHint'));
        this.refresh();
        return;
      }
      const slot = Number(arg) - 1;
      const removed = run.discardPotion(slot);
      if (removed) this.ok(t('ui.discardedPotion', { potion: t(`potion.${removed}`) }));
      else this.error(t('ui.potionEmpty'));
      this.refresh();
      return;
    }

    // Combat pile overlays
    if (run.room?.type === 'combat') {
      const combat = run.room.combat;
      if (cmd === 'z') {
        this.state.overlay = { kind: 'pile', pile: 'draw' };
        this.refresh();
        return;
      }
      if (cmd === 'x') {
        this.state.overlay = { kind: 'pile', pile: 'discard' };
        this.refresh();
        return;
      }
      if (cmd === 'c') {
        this.state.overlay = { kind: 'pile', pile: 'exhaust' };
        this.refresh();
        return;
      }
      void combat;
    }

    if (!run.room) {
      await this.handleMap(cmd, raw);
      return;
    }
    switch (run.room.type) {
      case 'ancient':
        await this.handleAncient(run, cmd, arg);
        return;
      case 'combat':
        await this.handleCombat(run.room.combat, cmd, raw, arg, parts);
        return;
      case 'reward':
        await this.handleReward(run, cmd, raw, arg, parts);
        return;
      case 'rest':
        await this.handleRest(run, cmd, raw);
        return;
      case 'shop':
        this.handleShop(run, cmd, parts);
        return;
      case 'treasure':
        if (cmd === 'next' || cmd === 'enter' || cmd === '') {
          run.leaveRoom();
          this.state.message = '';
          this.refresh();
        } else {
          this.error(t('ui.unknownCommand', { cmd: raw }));
          this.refresh();
        }
        return;
      case 'event':
        await this.handleEvent(run, cmd, arg);
        return;
      case 'over':
        if (cmd === 'enter' || cmd === 'start') {
          this.toSetup();
        } else {
          this.error(t('over.newHint'));
          this.refresh();
        }
        return;
    }
  }

  private handleLang(arg: string): void {
    if (!arg) {
      this.info(t('ui.langList', { list: LOCALES.map((l) => l.code).join(', ') }));
      this.refresh();
      return;
    }
    if (setLocale(arg)) {
      this.ok(t('ui.langSet', { lang: localeName() }));
    } else {
      this.error(t('ui.langUnknown', { list: LOCALES.map((l) => l.code).join(', ') }));
    }
    this.refresh();
  }

  private toSetup(): void {
    this.state.phase = 'setup';
    this.state.run = null;
    this.state.pending = null;
    this.state.overlay = null;
    this.state.message = '';
    this.state.roomMessage = '';
    this.info(t('setup.ready'));
    this.refresh();
  }

  private handleSetup(cmd: string, arg: string, parts: string[]): void {
    const s = this.state.setup;
    if (cmd === 'start' || cmd === 'enter' || cmd === '') {
      this.startRun();
      return;
    }
    if (cmd === 'asc') {
      const n = Number(arg);
      if (!Number.isInteger(n) || n < 0 || n > 10) {
        this.error(t('setup.ascHint'));
        this.refresh();
        return;
      }
      s.ascension = n;
      this.ok(t('ui.ascSet', { asc: n }));
      this.refresh();
      return;
    }
    if (cmd === 'seed') {
      s.seed = arg ?? '';
      if (s.seed === '') {
        this.ok(t('setup.seed') + ': (random)');
      } else {
        this.ok(t('ui.seedSet', { seed: s.seed }));
      }
      this.refresh();
      return;
    }
    if (cmd === 'char' || cmd === 'character') {
      const found = ALL_CHARACTERS.find((c) => c.id === arg.toLowerCase());
      if (!found) {
        this.error(t('ui.outOfRange'));
      } else if (found.locked) {
        this.error(t('ui.lockedChoice'));
      } else {
        s.characterId = found.id;
        this.ok(t('ui.charSet', { name: t(`char.${found.id}`) }));
      }
      this.refresh();
      return;
    }
    this.error(t('ui.unknownCommand', { cmd: parts.join(' ') }));
    this.refresh();
  }

  startRun(): void {
    const s = this.state.setup;
    const run = RunState.newRun({ seed: s.seed, ascension: s.ascension, characterId: s.characterId });
    run.ui = this.ui();
    this.state.run = run;
    this.state.phase = 'run';
    this.state.overlay = null;
    this.state.pending = null;
    this.ok(t('ui.seedSet', { seed: run.seedString }));
    this.refresh();
  }

  // -------------------------------------------------------------------------
  // Pending numeric picks
  // -------------------------------------------------------------------------
  private async handlePending(cmd: string, raw: string): Promise<void> {
    const p = this.state.pending!;
    const run = this.state.run!;
    // While a target is pending a player may still type the combined "card target" form
    // (e.g. "3 2"): re-submit it as a normal combat command using the card they typed.
    const two = /^\[?(\d+)\]?\s+\[?(\d+)\]?$/.exec(raw.replace(/\s+/g, ' '));
    if (two && (p.kind === 'target' || p.kind === 'potionTarget') && run.room?.type === 'combat') {
      this.state.pending = null;
      const combat = run.room.combat;
      await this.handleCombat(combat, two[1]!, raw, two[2]!, [two[1]!, two[2]!]);
      return;
    }
    if (cmd === '0' || cmd === 'cancel') {
      this.cancelPending();
      return;
    }
    const n = Number(cmd);
    if (!Number.isInteger(n)) {
      if (p.kind === 'cardPick') this.info(t('pick.cancelHint'));
      else this.error(t('ui.needNumber'));
      this.refresh();
      return;
    }
    if (p.kind === 'cardPick') {
      const card = p.cards[n - 1];
      if (!card) {
        this.error(t('ui.outOfRange'));
        this.refresh();
        return;
      }
      this.state.pending = null;
      p.resolve(card);
      this.refresh();
      return;
    }
    if (p.kind === 'bundlePick') {
      const bundle = p.bundles[n - 1];
      if (!bundle) {
        this.error(t('ui.outOfRange'));
        this.refresh();
        return;
      }
      this.state.pending = null;
      p.resolve(bundle);
      this.refresh();
      return;
    }
    if (p.kind === 'target') {
      const enemies = run.room?.type === 'combat' ? run.room.combat.hittableEnemies() : [];
      const target = enemies[n - 1];
      if (!target) {
        this.error(t('ui.outOfRange'));
        this.refresh();
        return;
      }
      this.state.pending = null;
      await this.playCardAndResolve(p.card, target);
      return;
    }
    if (p.kind === 'potionTarget') {
      const enemies = run.room?.type === 'combat' ? run.room.combat.hittableEnemies() : [];
      const target = enemies[n - 1];
      if (!target) {
        this.error(t('ui.outOfRange'));
        this.refresh();
        return;
      }
      this.state.pending = null;
      if (run.room?.type === 'combat') {
        await run.usePotion(run.room.combat, p.slot, n - 1);
        this.afterPlayerAction(run.room.combat);
      }
      return;
    }
    if (p.kind === 'potionReplace') {
      const res = run.claimRewardPotion(n - 1);
      if (!res.ok) {
        this.error(t('ui.outOfRange'));
        this.refresh();
        return;
      }
      this.state.pending = null;
      if (res.replaced) {
        this.ok(t('reward.potionReplaced', { old: t(`potion.${res.replaced}`), potion: t(`potion.${p.potionId}`) }));
      } else {
        this.ok(t('reward.potionTaken', { potion: t(`potion.${p.potionId}`) }));
      }
      this.refresh();
      return;
    }
    if (p.kind === 'smith') {
      const card = run.player.deck[n - 1];
      if (!card) {
        this.error(t('ui.outOfRange'));
        this.refresh();
        return;
      }
      if (run.restUpgrade(card.uid)) {
        this.state.pending = null;
        this.ok(t('rest.upgraded', { card: cardName(card) }));
      } else {
        this.error(t('ui.lockedChoice'));
      }
      this.refresh();
      return;
    }
    if (p.kind === 'remove') {
      const card = run.player.deck[n - 1];
      if (!card) {
        this.error(t('ui.outOfRange'));
        this.refresh();
        return;
      }
      if (run.removeCardAtShop(card.uid)) {
        this.state.pending = null;
        this.ok(t('shop.removed', { card: cardName(card) }));
      } else {
        this.error(t('shop.cannotAfford'));
      }
      this.refresh();
      return;
    }
    void raw;
  }

  // -------------------------------------------------------------------------
  // Ancient starting events (Neow / Orobas / Pael / Tezcatara / Nonupeipe / Tanx /
  // Vakuu / Darv)
  // -------------------------------------------------------------------------
  private async handleAncient(run: RunState, cmd: string, arg: string): Promise<void> {
    const room = run.room;
    if (!room || room.type !== 'ancient') return;
    let n = -1;
    if (/^\d+$/.test(cmd)) n = Number(cmd);
    else if ((cmd === 'choose' || cmd === 'take' || cmd === 'pick' || cmd === 'blessing' || cmd === 'c') && /^\d+$/.test(arg)) {
      n = Number(arg);
    }
    if (n < 1 || n > room.ancient.options.length) {
      this.error(t('event.chooseHint'));
      this.refresh();
      return;
    }
    const opt = room.ancient.options[n - 1]!;
    if (opt.kind === 'locked') {
      this.error(t('event.locked'));
      this.refresh();
      return;
    }
    this.state.message = '';
    const relicId = await run.chooseAncient(n - 1);
    if (!relicId) {
      this.error(t('ui.outOfRange'));
      this.refresh();
      return;
    }
    this.ok(t('reward.relic', { relic: t(`relic.${relicId}`) }));
    if (run.room?.type === 'reward') this.state.roomMessage = t('reward.title');
    else this.state.roomMessage = '';
    this.refresh();
  }

  // -------------------------------------------------------------------------
  // Map-point events (unknown rooms)
  // -------------------------------------------------------------------------
  private async handleEvent(run: RunState, cmd: string, arg: string): Promise<void> {
    const room = run.room;
    if (!room || room.type !== 'event') return;
    const scene = room.event;
    if (scene.finished) {
      if (cmd === 'next' || cmd === 'enter' || cmd === '') {
        run.leaveRoom();
        this.state.message = '';
        this.state.roomMessage = run.room?.type === 'reward' ? t('reward.title') : '';
        this.refresh();
      } else {
        this.error(t('ui.unknownCommand', { cmd }));
        this.refresh();
      }
      return;
    }
    // Event custom interactions: Crystal Sphere minigame reveal commands.
    if (scene.id === 'CRYSTAL_SPHERE' && sphereInProgress(scene)) {
      const m = /^(reveal|r|small|s)\s+(\d+)\s+(\d+)$/i.exec(`${cmd} ${arg}`.trim());
      if (!m) {
        this.info(t('event.crystal.reveal', { n: sphereCount(scene) }));
        this.refresh();
        return;
      }
      const before = sphereCount(scene);
      const x = Number(m[2]);
      const y = Number(m[3]);
      const ok = revealCrystalSphere(run, scene, x, y, m[1]!.toLowerCase().startsWith('r'));
      if (!ok) {
        this.error(t('event.crystal.outOfRange'));
        this.refresh();
        return;
      }
      if (sphereCount(scene) > 0) this.state.message = t('event.crystal.cellRevealed', { n: before - sphereCount(scene) });
      else this.ok(t('event.crystal.done'));
      this.refresh();
      return;
    }
    let n = -1;
    if (/^\d+$/.test(cmd)) n = Number(cmd);
    else if ((cmd === 'choose' || cmd === 'pick' || cmd === 'c') && /^\d+$/.test(arg)) n = Number(arg);
    if (n < 1 || n > scene.options.length) {
      this.error(t('event.pickHint'));
      this.refresh();
      return;
    }
    const view = scene.options[n - 1]!;
    if (view.locked) {
      this.error(t('event.locked'));
      this.refresh();
      return;
    }
    this.state.message = '';
    this.state.busy = true;
    this.refresh();
    await run.chooseEventOption(n - 1);
    this.state.busy = false;
    if (run.room?.type === 'combat') {
      await run.room.combat.start();
      this.state.roomMessage = `${t('room.monster')} — ${t(`encounter.${run.room.encounter.id}`)}`;
    } else if (run.room?.type === 'over') {
      this.state.roomMessage = '';
    }
    this.refresh();
  }

  // -------------------------------------------------------------------------
  // Map
  // -------------------------------------------------------------------------
  private async handleMap(cmd: string, raw: string): Promise<void> {
    const run = this.state.run!;
    const options = run.selectable();
    if (options.length === 0) {
      this.error(t('map.noMoves'));
      this.refresh();
      return;
    }
    let index = -1;
    if (cmd === '' || cmd === 'enter') {
      if (options.length === 1) index = 0;
    } else {
      const n = Number(cmd);
      if (Number.isInteger(n)) index = n - 1;
    }
    if (index < 0 || index >= options.length) {
      this.error(t('map.choose'));
      this.refresh();
      return;
    }
    await this.enterNode(options[index]!);
    void raw;
  }

  private async enterNode(node: MapNode): Promise<void> {
    const run = this.state.run!;
    this.state.message = '';
    const room = run.enter(node.id);
    if (room.type === 'combat') {
      await room.combat.start();
      this.state.roomMessage = `${t('room.' + node.type)} — ${t(`encounter.${room.encounter.id}`)}`;
      this.state.message = '';
      this.refresh();
      return;
    }
    if (room.type === 'reward') {
      this.state.roomMessage = t('reward.title');
    } else if (room.type === 'rest') {
      this.state.roomMessage = t('rest.title');
    } else if (room.type === 'shop') {
      this.state.roomMessage = t('shop.title');
    } else if (room.type === 'treasure') {
      this.state.roomMessage = t('treasure.title');
    } else if (room.type === 'event') {
      this.state.roomMessage = '';
    } else if (room.type === 'over') {
      this.state.roomMessage = '';
    }
    this.refresh();
  }

  // -------------------------------------------------------------------------
  // Combat
  // -------------------------------------------------------------------------
  private async handleCombat(combat: Combat, cmd: string, raw: string, arg: string, parts: string[]): Promise<void> {
    const run = this.state.run!;
    if (combat.phase === 'over') {
      this.afterPlayerAction(combat);
      return;
    }
    if (combat.phase !== 'player') {
      this.error(t('reason.notYourTurn'));
      this.refresh();
      return;
    }
    if (cmd === 'end' || cmd === 'e') {
      this.state.busy = true;
      this.refresh();
      await combat.endTurn();
      this.state.busy = false;
      this.afterPlayerAction(combat);
      return;
    }
    if (cmd === 'use' || cmd === 'potion' || cmd === 'p') {
      // support "use 1", "use" (first potion), "[1]" and "use 1 2" (potion on enemy 2)
      const idx = Math.max(0, (Number(parts[1]) || 1) - 1);
      const targetArg = parts[2] !== undefined ? Number(parts[2]) : undefined;
      await this.tryUsePotion(combat, idx, targetArg);
      return;
    }
    // "3" plays card 3; "3 2" plays card 3 on the 2nd enemy in one step.
    const m = /^\[?(\d+)\]?(?:\s+\[?(\d+)\]?)?$/.exec(raw.replace(/\s+/g, ' '));
    if (m) {
      const idx = Number(m[1]) - 1;
      const card = combat.hand[idx];
      if (!card) {
        this.error(t('ui.outOfRange'));
        this.refresh();
        return;
      }
      const def = getCardDef(card.defId);
      const explicitTarget = m[2] !== undefined ? Number(m[2]) : null;
      let target: Creature | null = null;
      if (def.target === 'AnyEnemy') {
        const enemies = combat.hittableEnemies();
        if (enemies.length === 0) {
          this.error(t('combat.noTargets'));
          this.refresh();
          return;
        }
        if (explicitTarget !== null) {
          const picked = enemies[explicitTarget - 1];
          if (!picked) {
            this.error(t('ui.outOfRange'));
            this.refresh();
            return;
          }
          const reason = combat.canPlayCard(card, picked);
          if (reason) {
            this.error(t('log.cannotPlay', { reason: t(reason) }));
            this.refresh();
            return;
          }
          await this.playCardAndResolve(card, picked);
          return;
        }
        if (enemies.length > 1) {
          const reason = combat.canPlayCard(card, enemies[0]!);
          if (reason) {
            this.error(t('log.cannotPlay', { reason: t(reason) }));
            this.refresh();
            return;
          }
          this.state.pending = { kind: 'target', card };
          this.state.message = '';
          this.refresh();
          return;
        }
        target = enemies[0]!;
      }
      await this.playCardAndResolve(card, target);
      return;
    }
    this.error(t('ui.unknownCommand', { cmd: raw }));
    void arg;
    void parts;
    void run;
    this.refresh();
  }

  private async playCardAndResolve(card: CardInst, target: Creature | null): Promise<void> {
    const run = this.state.run!;
    if (run.room?.type !== 'combat') return;
    const combat = run.room.combat;
    this.state.busy = true;
    this.refresh();
    const name = cardName(card);
    const ok = await combat.playCard(card, target);
    this.state.busy = false;
    if (ok) {
      this.state.message = t('log.playCard', { card: name });
      this.state.messageTone = 'info';
    } else {
      // message already set by engine log; mirror the last log entry for visibility
      const last = combat.log[combat.log.length - 1];
      if (last) {
        this.state.message = t(last.k, last.p);
        this.state.messageTone = 'error';
      }
    }
    this.afterPlayerAction(combat);
  }

  private async tryUsePotion(combat: Combat, slot: number, targetNumber?: number): Promise<void> {
    const run = this.state.run!;
    const potion = run.player.potions[slot];
    if (!potion) {
      this.error(t('ui.potionEmpty'));
      this.refresh();
      return;
    }
    const def = getPotionDef(potion.defId);
    if (def.target === 'enemy') {
      const enemies = combat.hittableEnemies();
      if (targetNumber !== undefined) {
        if (!Number.isInteger(targetNumber) || !enemies[targetNumber - 1]) {
          this.error(t('ui.outOfRange'));
          this.refresh();
          return;
        }
        const ok = await run.usePotion(combat, slot, targetNumber - 1);
        if (!ok) this.error(t('ui.outOfRange'));
        this.afterPlayerAction(combat);
        return;
      }
      if (enemies.length > 1) {
        this.state.pending = { kind: 'potionTarget', slot };
        this.refresh();
        return;
      }
      const ok = await run.usePotion(combat, slot, 0);
      if (!ok) this.error(t('ui.outOfRange'));
      this.afterPlayerAction(combat);
      return;
    }
    await run.usePotion(combat, slot);
    this.afterPlayerAction(combat);
  }

  private afterPlayerAction(combat: Combat): void {
    const run = this.state.run!;
    if (combat.phase === 'over') {
      run.completeCombat(combat);
      this.state.roomMessage = '';
      this.state.message = '';
      if (run.room?.type === 'reward') {
        this.state.roomMessage = t('reward.title');
      }
      this.refresh();
      return;
    }
    this.refresh();
  }

  // -------------------------------------------------------------------------
  // Reward / rest / shop
  // -------------------------------------------------------------------------
  private async handleReward(run: RunState, cmd: string, raw: string, arg: string, parts: string[]): Promise<void> {
    const room = run.room;
    if (!room || room.type !== 'reward') return;
    const r = room.reward;

    // Driftwood: reroll the card reward once.
    if (cmd === 'reroll' || cmd === 'rr') {
      if (!run.canRerollReward()) {
        this.info(t('reward.rerollUnavailable'));
      } else if (run.rerollRewardCards()) {
        this.ok(t('reward.rerolled'));
      }
      this.refresh();
      return;
    }
    // Pael's Wing: sacrifice the card reward (every 2nd sacrifice grants a relic).
    if (cmd === 'sacrifice' || cmd === 'sac') {
      if (!run.canSacrificeReward()) {
        this.info(t('reward.sacrificeUnavailable'));
      } else {
        const got = await run.sacrificeRewardCard();
        if (got) this.ok(t('reward.sacrificedRelic', { relic: t(`relic.${got}`) }));
        else this.ok(t('reward.sacrificed'));
      }
      this.refresh();
      return;
    }

    // Potion reward: opt-in. `potion` takes it (asks which potion to replace when slots are full),
    // `potion N` replaces the potion in slot N directly.
    if (cmd === 'potion' || cmd === 'p' || cmd === 'take' || cmd === 'grab') {
      let slotArg = '';
      if (cmd === 'take' || cmd === 'grab') {
        if (arg === 'potion' || arg === '') slotArg = parts[2] ?? '';
        else {
          this.error(t('ui.unknownCommand', { cmd: raw }));
          this.refresh();
          return;
        }
      } else {
        slotArg = arg;
      }
      if (!r.potionId || r.potionTaken) {
        this.info(t('reward.potionNone'));
        this.refresh();
        return;
      }
      let slot: number | undefined;
      if (slotArg !== '') {
        const si = Number(slotArg);
        if (!Number.isInteger(si)) {
          this.error(t('ui.needNumber'));
          this.refresh();
          return;
        }
        slot = si - 1;
      }
      const res = run.claimRewardPotion(slot);
      if (res.ok) {
        if (res.replaced) {
          this.ok(t('reward.potionReplaced', { old: t(`potion.${res.replaced}`), potion: t(`potion.${r.potionId}`) }));
        } else {
          this.ok(t('reward.potionTaken', { potion: t(`potion.${r.potionId}`) }));
        }
      } else if (res.reason === 'full') {
        // Let the player choose which current potion to discard (1..maxPotionSlots or 0 to cancel).
        this.state.pending = { kind: 'potionReplace', potionId: r.potionId };
        this.state.message = '';
      } else if (res.reason === 'invalidSlot') {
        this.error(t('ui.outOfRange'));
      } else {
        this.info(t('reward.potionNone'));
      }
      this.refresh();
      return;
    }

    const n = Number(cmd);
    if (Number.isInteger(n) && n >= 1 && n <= 3) {
      if (r.cardTaken) {
        this.error(t('reward.nextHint'));
      } else if (run.takeRewardCard(n - 1)) {
        this.ok(t('reward.cardTaken', { card: t(`card.${r.cardChoices![n - 1]}`) }));
      } else {
        this.error(t('ui.outOfRange'));
      }
      this.refresh();
      return;
    }
    if (cmd === 'skip') {
      run.skipRewardCard();
      this.ok(t('reward.skipped'));
      this.refresh();
      return;
    }
    if (cmd === 'next' || cmd === 'enter' || cmd === '') {
      if (!r.cardTaken) {
        this.info(t('reward.cardHint'));
        this.refresh();
        return;
      }
      const actBefore = run.actIndex;
      run.leaveRoom();
      this.state.message = '';
      this.state.roomMessage = '';
      if (run.actIndex !== actBefore) {
        this.ok(t('act.entered', { act: run.actIndex + 1, name: t(`act.${run.actId}`) }));
      }
      this.refresh();
      return;
    }
    this.error(t('ui.unknownCommand', { cmd: raw }));
    this.refresh();
  }

  private async handleRest(run: RunState, cmd: string, raw: string): Promise<void> {
    const room = run.room;
    if (!room || room.type !== 'rest') return;
    if (cmd === 'next' || cmd === 'enter' || cmd === '') {
      run.leaveRoom();
      this.state.message = '';
      this.state.roomMessage = '';
      this.refresh();
      return;
    }
    // Resolve both text names and positional numbers against the options actually shown.
    const order = run.restOptions();
    let action = cmd;
    if (/^\d+$/.test(cmd)) action = order[Number(cmd) - 1] ?? '';
    if (!['rest', 'smith', 'hatch', 'cook', 'kindle', 'clone'].includes(action)) {
      this.error(t('ui.unknownCommand', { cmd: raw }));
      this.refresh();
      return;
    }
    if (room.rest.used) {
      this.info(t('rest.hint'));
      this.refresh();
      return;
    }
    if (action === 'rest') {
      const healed = run.restHeal();
      room.rest.used = true;
      this.ok(t('rest.healed', { amount: healed }));
      this.refresh();
      return;
    }
    if (action === 'smith') {
      const upgradable = run.player.deck.filter((c) => !c.upgraded && getCardDef(c.defId).upgrade);
      if (upgradable.length === 0) {
        this.error(t('rest.nothing'));
        this.refresh();
        return;
      }
      // Picker indexes into the full deck list; mark cards that can be upgraded in the renderer.
      this.state.pending = { kind: 'smith' };
      this.info(t('pick.smith'));
      this.refresh();
      return;
    }
    if (action === 'hatch') {
      if (!run.canHatchEgg()) {
        this.error(t('rest.nothing'));
        this.refresh();
        return;
      }
      await run.restHatch();
      room.rest.used = true;
      this.ok(t('rest.hatched'));
      this.refresh();
      return;
    }
    if (action === 'cook') {
      if (!run.canCook()) {
        this.error(t('rest.needTwoCards'));
        this.refresh();
        return;
      }
      this.state.message = '';
      const ok = await run.restCook();
      if (ok) {
        room.rest.used = true;
        this.ok(t('rest.cooked'));
      }
      this.refresh();
      return;
    }
    if (action === 'kindle') {
      if (!run.restKindle()) {
        this.error(t('rest.nothing'));
        this.refresh();
        return;
      }
      room.rest.used = true;
      this.ok(t('rest.kindled'));
      this.refresh();
      return;
    }
    if (action === 'clone') {
      if (!run.restClone()) {
        this.error(t('rest.nothing'));
        this.refresh();
        return;
      }
      room.rest.used = true;
      this.ok(t('rest.cloned'));
      this.refresh();
      return;
    }
  }

  private handleShop(run: RunState, cmd: string, parts: string[]): void {
    const room = run.room;
    if (!room || room.type !== 'shop') return;
    if (parts[0] === 'buy') {
      const n = Number(parts[1]);
      if (!Number.isInteger(n) || n < 1 || n > room.shop.items.length) {
        this.error(t('ui.outOfRange'));
        this.refresh();
        return;
      }
      const item = room.shop.items[n - 1]!;
      if (item.sold) {
        this.error(t('shop.sold'));
      } else if (run.buyItem(n - 1)) {
        this.ok(t('shop.bought', { item: item.kind === 'card' ? t(`card.${item.id}`) : item.kind === 'relic' ? t(`relic.${item.id}`) : t(`potion.${item.id}`) }));
      } else {
        this.error(t('shop.cannotAfford'));
      }
      this.refresh();
      return;
    }
    if (cmd === 'remove') {
      if (room.shop.removeUsed) {
        this.error(t('shop.removeUsed'));
      } else if (run.player.gold < room.shop.removePrice) {
        this.error(t('shop.cannotAfford'));
      } else {
        this.state.pending = { kind: 'remove' };
        this.info(t('pick.remove'));
      }
      this.refresh();
      return;
    }
    if (cmd === 'next' || cmd === 'enter' || cmd === '') {
      run.leaveRoom();
      this.state.message = '';
      this.state.roomMessage = '';
      this.refresh();
      return;
    }
    this.error(t('shop.hint'));
    this.refresh();
  }
}

/** Used by render: convert a log entry into localized text. */
export function renderLogEntry(e: { k: string; p?: Record<string, string | number> }): string {
  return t(e.k, e.p);
}

export { Cmd, VP };
export type { RoomState };
