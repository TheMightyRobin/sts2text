import { describe, expect, it } from 'vitest';
import '../src/game/content';
import { LOCALES, setLocale, t } from '../src/i18n';
import { getCardDef } from '../src/game/registry';
import { VP } from '../src/game/types';
import { cardText } from '../src/i18n/describe';
import { GameApp } from '../src/tui/app';
import { renderFrame } from '../src/tui/render';

const tick = () => new Promise<void>((r) => setTimeout(r, 0));
const wait = async (n = 8) => {
  for (let i = 0; i < n; i++) await tick();
};
async function cmd(app: GameApp, text: string): Promise<void> {
  app.state.input = text;
  void app.submit();
  await wait();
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

/** Start a seeded run and enter the first (guaranteed combat) room. */
async function startCombat(seed = 'SMOKE1'): Promise<{ app: GameApp; combat: any }> {
  setLocale('en');
  const app = new GameApp(() => {});
  await cmd(app, '');
  await cmd(app, `seed ${seed}`);
  await cmd(app, 'start');
  await passOpening(app);
  await cmd(app, '1');
  const room = app.state.run!.room as any;
  expect(room?.type).toBe('combat');
  return { app, combat: room.combat };
}

describe('combined "card target" input', () => {
  it('plays card 3 on enemy 2 from a single command', async () => {
    const { app, combat } = await startCombat();
    expect(combat.enemies.length).toBeGreaterThan(1);
    const cardIdx = combat.hand.findIndex((c: any) => getCardDef(c.defId).target === 'AnyEnemy');
    expect(cardIdx).toBeGreaterThanOrEqual(0);
    const before = combat.enemies.map((e: any) => e.hp);
    const energy = combat.energy;

    await cmd(app, `${cardIdx + 1} 2`);

    expect(app.state.pending).toBeNull();
    expect(combat.energy).toBe(energy - 1);
    expect(combat.enemies[1].hp).toBeLessThan(before[1]);
    expect(combat.enemies[0].hp).toBe(before[0]);
  });

  it('reports an out-of-range target without spending energy', async () => {
    const { app, combat } = await startCombat();
    const cardIdx = combat.hand.findIndex((c: any) => getCardDef(c.defId).target === 'AnyEnemy');
    const energy = combat.energy;
    await cmd(app, `${cardIdx + 1} 9`);
    expect(app.state.pending).toBeNull();
    expect(combat.energy).toBe(energy);
    expect(app.state.message).not.toBe('');
  });

  it('re-submits "card target" when a target choice is already pending', async () => {
    const { app, combat } = await startCombat();
    const cardIdx = combat.hand.findIndex((c: any) => getCardDef(c.defId).target === 'AnyEnemy');
    expect(cardIdx).toBeGreaterThanOrEqual(0);
    await cmd(app, String(cardIdx + 1));
    expect(app.state.pending?.kind).toBe('target');
    const before = combat.enemies.map((e: any) => e.hp);
    await cmd(app, `${cardIdx + 1} 1`);
    expect(app.state.pending).toBeNull();
    expect(combat.enemies[0].hp).toBeLessThan(before[0]);
  });
});

describe('map rendering', () => {
  it('draws connector lines between linked rooms on tall terminals', async () => {
    setLocale('en');
    const app = new GameApp(() => {});
    await cmd(app, '');
    await cmd(app, 'seed SMOKE1');
    await cmd(app, 'start');
    await passOpening(app);
    expect(app.state.run!.room).toBeNull();
    const ansi = renderFrame(app.state, 120, 46).toAnsi('#0a0a0a');
    // box-drawing edges: verticals plus at least one corner / junction run
    expect(ansi).toContain('│');
    expect(ansi).toContain('─');
    expect(/[┌┐┬]/.test(ansi)).toBe(true);
  });

  it('falls back to the compact map on short terminals without throwing', async () => {
    setLocale('en');
    const app = new GameApp(() => {});
    await cmd(app, '');
    await cmd(app, 'seed SMOKE1');
    await cmd(app, 'start');
    await passOpening(app);
    expect(app.state.run!.room).toBeNull();
    expect(renderFrame(app.state, 100, 26).toAnsi('#0a0a0a').length).toBeGreaterThan(100);
  });
});

describe('reward room auto-claims', () => {
  it('grants the gold reward as soon as the reward room opens', async () => {
    const { app, combat } = await startCombat();
    const run = app.state.run!;
    const before = run.player.gold;
    combat.won = true;
    run.completeCombat(combat);
    expect(run.room?.type).toBe('reward');
    const reward = (run.room as any).reward;
    expect(reward.gold).toBeGreaterThan(0);
    expect(reward.goldTaken).toBe(true);
    expect(run.player.gold).toBe(before + reward.gold);
    // claimed items are marked in the reward panel
    expect(renderFrame(app.state, 120, 34).toAnsi('#0a0a0a')).toContain('✓');
    // leaving the room keeps the gold
    await cmd(app, 'skip');
    await cmd(app, 'next');
    expect(run.room).toBeNull();
    expect(run.player.gold).toBe(before + reward.gold);
  });

  it('adds an elite relic reward to the inventory', async () => {
    const { app, combat } = await startCombat();
    const run = app.state.run!;
    (combat as any).roomType = 'elite';
    combat.won = true;
    run.completeCombat(combat);
    const reward = (run.room as any).reward;
    expect(reward.relicId).toBeTruthy();
    expect(reward.relicTaken).toBe(true);
    expect(run.player.relics.some((x: any) => x.defId === reward.relicId)).toBe(true);
  });
});

describe('potion reward (opt-in) and discarding', () => {
  /** Finish a combat, then pin the reward to a known potion so the test is deterministic. */
  async function openPotionReward(potionId = 'fire_potion') {
    const { app, combat } = await startCombat();
    const run = app.state.run!;
    combat.won = true;
    run.completeCombat(combat);
    expect(run.room?.type).toBe('reward');
    const reward = (run.room as any).reward;
    reward.potionId = potionId;
    reward.potionTaken = false;
    return { app, run, reward };
  }

  it('does not auto-add the potion; `potion` takes it into a free slot', async () => {
    const { app, run, reward } = await openPotionReward();
    expect(reward.potionTaken).toBe(false);
    expect(run.player.potions.includes(null)).toBe(true);
    expect(run.player.potions.some((p: any) => p?.defId === 'fire_potion')).toBe(false);
    const frame = renderFrame(app.state, 120, 34).toAnsi('#0a0a0a');
    expect(frame).toContain('potion');

    await cmd(app, 'potion');
    expect(app.state.pending).toBeNull();
    expect(reward.potionTaken).toBe(true);
    expect(run.player.potions.some((p: any) => p?.defId === 'fire_potion')).toBe(true);
    expect(app.state.message).toContain('Fire Potion');
  });

  it('when all slots are full, asks which potion to replace and swaps it', async () => {
    const { app, run, reward } = await openPotionReward('fire_potion');
    run.player.potions = [{ defId: 'block_potion' }, { defId: 'strength_potion' }, { defId: 'swift_potion' }];

    await cmd(app, 'potion');
    expect(app.state.pending?.kind).toBe('potionReplace');
    expect(reward.potionTaken).toBe(false);
    expect(run.player.potions.map((p: any) => p.defId)).toEqual(['block_potion', 'strength_potion', 'swift_potion']);
    // the replace picker lists the current potions
    const picker = renderFrame(app.state, 120, 34).toAnsi('#0a0a0a');
    expect(picker).toContain('Strength Potion');

    await cmd(app, '2');
    expect(app.state.pending).toBeNull();
    expect(reward.potionTaken).toBe(true);
    expect(run.player.potions.map((p: any) => p?.defId)).toEqual(['block_potion', 'fire_potion', 'swift_potion']);
    expect(app.state.message).toContain('Strength Potion');
    expect(app.state.message).toContain('Fire Potion');
  });

  it('cancelling the replace prompt keeps the old potions and leaves the reward pending', async () => {
    const { app, run, reward } = await openPotionReward('fire_potion');
    run.player.potions = [{ defId: 'block_potion' }, { defId: 'strength_potion' }, { defId: 'swift_potion' }];
    await cmd(app, 'potion');
    expect(app.state.pending?.kind).toBe('potionReplace');
    await cmd(app, '0');
    expect(app.state.pending).toBeNull();
    expect(reward.potionTaken).toBe(false);
    expect(run.player.potions.map((p: any) => p.defId)).toEqual(['block_potion', 'strength_potion', 'swift_potion']);
  });

  it('`potion N` replaces a specific slot in one command', async () => {
    const { app, run, reward } = await openPotionReward('fire_potion');
    run.player.potions = [{ defId: 'block_potion' }, { defId: 'strength_potion' }, { defId: 'swift_potion' }];
    await cmd(app, 'potion 1');
    expect(app.state.pending).toBeNull();
    expect(reward.potionTaken).toBe(true);
    expect(run.player.potions.map((p: any) => p?.defId)).toEqual(['fire_potion', 'strength_potion', 'swift_potion']);
  });

  it('declining the potion (skip card, next) keeps the old potions', async () => {
    const { app, run } = await openPotionReward('fire_potion');
    run.player.potions = [{ defId: 'block_potion' }, { defId: 'strength_potion' }, { defId: 'swift_potion' }];
    await cmd(app, 'skip');
    await cmd(app, 'next');
    expect(run.room).toBeNull();
    expect(run.player.potions.map((p: any) => p.defId)).toEqual(['block_potion', 'strength_potion', 'swift_potion']);
  });

  it('`discard N` drops a potion and frees its slot', async () => {
    const { app, run, reward } = await openPotionReward('fire_potion');
    run.player.potions = [{ defId: 'block_potion' }, { defId: 'strength_potion' }, { defId: 'swift_potion' }];
    await cmd(app, 'discard 2');
    expect(run.player.potions.map((p: any) => p?.defId ?? null)).toEqual(['block_potion', null, 'swift_potion']);
    expect(app.state.message).toContain('Strength Potion');
    await cmd(app, 'potion');
    expect(reward.potionTaken).toBe(true);
    expect(run.player.potions.map((p: any) => p?.defId)).toEqual(['block_potion', 'fire_potion', 'swift_potion']);
  });
});

describe('splash / setup input line', () => {
  const rowText = (frame: ReturnType<typeof renderFrame>, y: number) => frame.cells[y]!.map((c) => c.ch).join('');

  it('renders typed characters and the cursor on the splash screen', () => {
    setLocale('en');
    const app = new GameApp(() => {});
    for (const ch of 'lang zh-CN') app.onData(ch);
    const frame = renderFrame(app.state, 100, 30);
    const inputRow = rowText(frame, 29);
    expect(inputRow).toContain('lang zh-CN');
    expect(app.state.cursorY).toBe(30);
    expect(app.state.cursorX).toBe(2 + 'lang zh-CN'.length + 1);
  });

  it('shows unknown-command feedback on the splash screen', async () => {
    setLocale('en');
    const app = new GameApp(() => {});
    for (const ch of 'bogus') app.onData(ch);
    app.onData('\r');
    await wait();
    const frame = renderFrame(app.state, 100, 30);
    expect(frame.cells[28]!.map((c) => c.ch).join('')).toContain('bogus');
    expect(app.state.phase).toBe('splash');
  });

  it('renders typed `seed` / `asc` commands on the setup screen and applies them on Enter', async () => {
    setLocale('en');
    const app = new GameApp(() => {});
    await cmd(app, '');
    expect(app.state.phase).toBe('setup');
    for (const ch of 'seed ABC123') app.onData(ch);
    let frame = renderFrame(app.state, 100, 30);
    expect(rowText(frame, 29)).toContain('seed ABC123');
    app.onData('\r');
    await wait();
    expect(app.state.setup.seed).toBe('ABC123');
    for (const ch of 'asc 7') app.onData(ch);
    frame = renderFrame(app.state, 100, 30);
    expect(rowText(frame, 29)).toContain('asc 7');
    app.onData('\r');
    await wait();
    expect(app.state.setup.ascension).toBe(7);
    frame = renderFrame(app.state, 100, 30);
    expect(app.state.phase).toBe('setup');
  });
});


describe('pile key labels and map peek (`m`)', () => {
  const flat = (app: GameApp, cols = 110, rows = 40): string => {
    const f = renderFrame(app.state, cols, rows);
    return f.cells.map((row) => row.map((c) => c.ch).join('')).join('\n').replace(/[ \t]+/g, ' ');
  };

  it('spells out what each pile key views in every locale', () => {
    for (const l of LOCALES) {
      setLocale(l.code);
      const hint = t('combat.piles', { draw: 1, discard: 2, exhaust: 3 });
      expect(hint, l.code).toMatch(/\[z\]/);
      expect(hint, l.code).toMatch(/\[x\]/);
      expect(hint, l.code).toMatch(/\[c\]/);
      expect(t('combat.hint'), l.code).toContain('`m`');
      expect(t('help.body'), l.code).toContain('m  /  map');
    }
    setLocale('en');
    expect(t('combat.piles', { draw: 1, discard: 2, exhaust: 3 })).toContain('View draw pile');
  });

  it('the combat screen shows explicit pile labels', async () => {
    const { app } = await startCombat();
    const txt = flat(app);
    expect(txt).toContain('View draw pile');
    expect(txt).toContain('View discard pile');
    expect(txt).toContain('View exhaust pile');
  });

  it('`m` opens the map from combat; `m` again or Esc closes it', async () => {
    const { app } = await startCombat();
    await cmd(app, 'm');
    expect(app.state.overlay).toEqual({ kind: 'map' });
    const mapTxt = flat(app);
    expect(mapTxt).toContain('@');
    expect(mapTxt).not.toContain('View draw pile');
    // typing another command while peeking does not act on the room
    await cmd(app, 'end');
    expect(app.state.overlay).toEqual({ kind: 'map' });
    await cmd(app, 'm');
    expect(app.state.overlay).toBeNull();
    expect(flat(app)).toContain('View draw pile');
    await cmd(app, 'map');
    expect(app.state.overlay).toEqual({ kind: 'map' });
    app.onData('\x1b');
    await wait();
    expect(app.state.overlay).toBeNull();
  });
});


describe('live damage preview on cards', () => {
  const flat = (app: GameApp, cols = 110, rows = 40): string => {
    const f = renderFrame(app.state, cols, rows);
    return f.cells.map((row) => row.map((c) => c.ch).join('')).join('\n').replace(/[ \t]+/g, ' ');
  };

  it('shows Vulnerable / Weak / Strength modified damage as *N* in card text', async () => {
    const { combat } = await startCombat();
    const strike = { defId: 'strike_ironclad', upgraded: false, vals: { damage: 6 } };
    // baseline (no modifiers): plain number, no markers
    expect(cardText(strike, { combat })).toBe('Deal 6 damage.');
    for (const e of combat.hittableEnemies()) await combat.applyPower(e, 'vulnerable', 2, combat.playerCreature, null);
    setLocale('en');
    expect(cardText(strike, { combat })).toBe('Deal *9* damage.');
    setLocale('zh-CN');
    expect(cardText(strike, { combat })).toBe('造成*9*点伤害。');
    setLocale('en');
    // Weak on the player: 6 * 0.75 * 1.5 (Vulnerable) = 6.75 -> 6, back to the plain value
    combat.playerCreature.powers.push({ defId: 'weak', amount: 1, owner: combat.playerCreature, justApplied: false } as any);
    expect(cardText(strike, { combat })).toBe('Deal 6 damage.');
    // Strength is additive before Weak/Vulnerable multiply: (6 + 3) * 0.75 * 1.5 = 10.125 -> 10
    combat.playerCreature.powers.push({ defId: 'strength', amount: 3, owner: combat.playerCreature, justApplied: false } as any);
    expect(cardText(strike, { combat })).toBe('Deal *10* damage.');
  });

  it('computes Body Slam from current Block and still applies modifiers', async () => {
    const { combat } = await startCombat();
    combat.playerCreature.block = 5;
    for (const e of combat.hittableEnemies()) await combat.applyPower(e, 'vulnerable', 2, combat.playerCreature, null);
    const body = { defId: 'body_slam', upgraded: false, vals: {} };
    expect(cardText(body, { combat })).toContain('*7*');
    expect(cardText(body, { combat })).toContain('Deals *7* damage');
  });

  it('renders the live number highlighted in the combat hand', async () => {
    const { app, combat } = await startCombat();
    setLocale('zh-CN');
    for (const e of combat.hittableEnemies()) await combat.applyPower(e, 'vulnerable', 2, combat.playerCreature, null);
    const atk = combat.hand.find(
      (c: any) => getCardDef(c.defId).type === 'Attack' && c.vals.damage !== undefined,
    );
    expect(atk).toBeTruthy();
    const expected = combat.previewDamage(combat.hittableEnemies()[0], combat.playerCreature, atk.vals.damage, VP.Move, atk);
    const txt = flat(app);
    expect(txt).toContain(`*${expected}*`);
  });
});


describe('enemy panel shows every enemy', () => {
  it('renders all three enemies on normal and short terminals', async () => {
    const { app, combat } = await startCombat();
    while (combat.enemies.length < 3) {
      const src = combat.enemies[combat.enemies.length % 2] ?? combat.enemies[0]!;
      combat.enemies.push(Object.assign(Object.create(Object.getPrototypeOf(src)), src, { powers: [...src.powers] }));
    }
    expect(combat.enemies.length).toBe(3);
    for (const [cols, rows] of [[110, 40], [110, 24]] as const) {
      const f = renderFrame(app.state, cols, rows);
      const txt = f.cells.map((row) => row.map((c) => c.ch).join('')).join('\n');
      expect((txt.match(/HP \d+\/\d+/g) ?? []).length, `${cols}x${rows}`).toBe(3);
    }
  });
});


describe('top bar health during combat', () => {
  const topRow = (app: GameApp, cols = 120, rows = 40): string => {
    const f = renderFrame(app.state, cols, rows);
    return f.cells[0]!.map((c) => c.ch).join('').replace(/[ \t]+/g, ' ');
  };

  it('reflects damage taken inside the fight before the combat ends', async () => {
    const { app, combat } = await startCombat();
    const pc = combat.playerCreature;
    expect(topRow(app)).toContain(`♥ ${pc.hp}/${pc.maxHp}`);
    pc.hp = Math.max(1, pc.hp - 4);
    const row = topRow(app);
    expect(row).toContain(`♥ ${pc.hp}/${pc.maxHp}`);
    expect(app.state.run!.player.hp).not.toBe(pc.hp);
  });

  it('updates the top bar when an enemy hits the player through the engine', async () => {
    const { app, combat } = await startCombat();
    const pc = combat.playerCreature;
    const before = pc.hp;
    await combat.damage([pc], 4, VP.Move, combat.enemies[0], null);
    expect(pc.hp).toBe(before - 4);
    expect(topRow(app)).toContain(`♥ ${pc.hp}/${pc.maxHp}`);
  });
});
