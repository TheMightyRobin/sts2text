/**
 * Browser smoke page for milestone 1: run a fixed-seed Ironclad start on the
 * WASM engine and print the Chinese state + action log to the page and console.
 * This page is temporary; milestone 2 wires the same client into the xterm TUI.
 */
import { getEngine, type ActionReply, type Step } from './client';

const logs: string[] = [];
const log = (line: string) => {
  logs.push(line);
  console.log(line);
  const pre = document.getElementById('log');
  if (pre) pre.textContent = logs.join('\n');
};

function describe(step: Step): string {
  const s = step.state as Record<string, any>;
  const parts = [
    `decision=${step.decision}`,
    `floor=${s.floor ?? '-'}`,
    `act=${s.act_display_name ?? s.act_name ?? '-'}`,
  ];
  if (s.player) parts.push(`hp=${s.player.hp}/${s.player.max_hp}`, `gold=${s.player.gold ?? '-'}`);
  if (s.hand) parts.push(`energy=${s.energy}/${s.max_energy}`, `hand=${s.hand.length}`, `enemies=${s.enemies?.length ?? 0}`);
  return parts.join(' ');
}

function enabledOptions(s: Record<string, any>): { action: string; args?: Record<string, unknown>; label?: string }[] {
  return (s.options ?? []).filter((o: any) => o.enabled !== false);
}

async function run(): Promise<void> {
  const engine = await getEngine('zh');
  const act = (action: string, args: Record<string, unknown> = {}): ActionReply => {
    const reply = engine.action(action, args);
    if (reply.error) throw new Error(`engine rejected ${action}: ${reply.error}`);
    return reply;
  };

  let step = engine.start({ character: 'Ironclad', seed: 'E2E1', ascension: 0 });
  log(`开局：${describe(step)}`);

  let sawCombat = false;
  let clearedCombat = false;
  let claimedReward = false;

  for (let i = 0; i < 200; i++) {
    const s = step.state as Record<string, any>;

    if (sawCombat && !clearedCombat && step.decision !== 'combat_play') {
      clearedCombat = true;
      log(`战斗结束：${describe(step)}`);
    }

    if (clearedCombat) {
      if (!claimedReward) {
        if (step.decision !== 'card_reward') throw new Error(`expected card_reward, got ${step.decision}`);
        log(`战斗奖励：${(s.cards ?? []).map((c: any) => `${c.name}(${c.cost})`).join('，')}`);
        const opts = enabledOptions(s);
        if (opts.length) {
          log(`  选择奖励：${opts[0].label ?? ''}`);
          step = act(opts[0].action, opts[0].args ?? {}).step;
        } else {
          step = act('skip_card_reward').step;
        }
        claimedReward = true;
        continue;
      }
      if (step.decision !== 'map_select') throw new Error(`expected map_select, got ${step.decision}`);
      log('PASS：铁甲战士从涅奥走到首战胜利、领取奖励并回到地图。');
      document.body.dataset.result = 'pass';
      return;
    }

    if (step.decision === 'combat_play') {
      if (!sawCombat) {
        sawCombat = true;
        const p = s.player;
        log(`首次进入战斗：玩家 ${p.hp}/${p.max_hp} 生命 · 能量 ${s.energy}/${s.max_energy}`);
        log(`  手牌：${s.hand.map((c: any) => `[${c.index}] ${c.name}(${c.cost})`).join(' | ')}`);
        for (const e of s.enemies ?? []) {
          log(`  敌人 [${e.index}] ${e.display_name ?? e.name} ${e.hp}/${e.max_hp}`);
        }
      }
      const playable = (s.hand ?? []).find((c: any) => c.can_play !== false && (c.cost == null || c.cost <= s.energy));
      const enemy = (s.enemies ?? []).find((e: any) => e.hp > 0);
      if (playable && enemy) {
        const args: Record<string, unknown> = { card_index: playable.index };
        if (playable.type === 'Attack') args.target_index = enemy.index;
        log(`  出牌：${playable.name}`);
        step = act('play_card', args).step;
        continue;
      }
      step = act('end_turn').step;
      continue;
    }

    if (step.decision === 'map_select') {
      const choice = s.choices?.[0];
      if (!choice) throw new Error('map_select had no reachable choices');
      log(`  地图：前往 (${choice.col},${choice.row}) ${choice.type ?? ''}`);
      step = act('select_map_node', { col: choice.col, row: choice.row }).step;
      continue;
    }

    const opts = enabledOptions(s);
    if (!opts.length) throw new Error(`no generic move at ${step.decision}`);
    log(`  ${step.decision}：${opts[0].label ?? ''}`);
    step = act(opts[0].action, opts[0].args ?? {}).step;
  }
  throw new Error('smoke loop exited early');
}

run().catch((err) => {
  log(`FAIL：${err instanceof Error ? err.stack ?? err.message : String(err)}`);
  document.body.dataset.result = 'fail';
});
