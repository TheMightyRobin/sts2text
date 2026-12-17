/**
 * Headless smoke test for the WASM engine used by the text client.
 *
 * Loads the exact gzipped artifact shipped to the browser, starts an Ironclad
 * run on a fixed seed, picks the Neow blessing, walks the map into the first
 * fight, plays cards, ends turns until the fight is won, and claims the reward.
 *
 * Run: node tools/engine-smoke.mjs
 */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import init, { Workbench } from '../src/engine/pkg/sts2_workbench_wasm.js';

const wasm = gunzipSync(readFileSync(new URL('../src/engine/pkg/sts2_workbench_wasm_bg.wasm.gz', import.meta.url)));
await init({ module_or_path: wasm });

const wb = new Workbench(JSON.stringify({ lang: 'zh' }));

function call(method, route, body) {
  const env = JSON.parse(wb.call(method, route, body === undefined ? '' : JSON.stringify(body)));
  if (env.status >= 400) throw new Error(`${method} ${route} -> ${env.status} ${JSON.stringify(env.body)}`);
  return env.body;
}

function act(action, args = {}) {
  const reply = call('POST', '/api/live/action', { action, args });
  if (reply.error) throw new Error(`engine rejected ${action} ${JSON.stringify(args)}: ${reply.error}`);
  return reply;
}

function describe(step) {
  const s = step.state;
  const parts = [
    `decision=${step.decision}`,
    `floor=${s.floor ?? '-'}`,
    `act=${s.act_display_name ?? s.act_name ?? '-'}`,
  ];
  if (s.player) parts.push(`hp=${s.player.hp}/${s.player.max_hp}`, `gold=${s.player.gold ?? '-'}`);
  if (s.hand) parts.push(`energy=${s.energy}/${s.max_energy}`, `hand=${s.hand.length}`, `enemies=${s.enemies?.length ?? 0}`);
  if (s.options?.length) parts.push(`options=${s.options.filter((o) => o.enabled !== false).length}`);
  return parts.join(' ');
}

function printCombat(step) {
  const s = step.state;
  const p = s.player;
  console.log(`  玩家：${p.display_name ?? p.name} ${p.hp}/${p.max_hp} 生命 · 格挡 ${p.block} · 能量 ${s.energy}/${s.max_energy}`);
  console.log(`  手牌：${s.hand.map((c) => `[${c.index}] ${c.name}${c.upgraded ? '+' : ''}(${c.cost ?? 'X'}) ${c.description}`).join(' | ')}`);
  for (const e of s.enemies ?? []) {
    const intent = (e.intents ?? []).map((i) => `${i.display_name ?? i.type}${i.damage ? ` ${i.damage}` : ''}`).join('，') || '未知';
    console.log(`  敌人 [${e.index}] ${e.display_name ?? e.name} ${e.hp}/${e.max_hp} 生命 · 格挡 ${e.block} · 意图：${intent}`);
  }
  console.log(`  抽牌堆 ${s.draw_pile_count} · 弃牌堆 ${s.discard_pile_count} · 消耗堆 ${s.exhaust_pile_count}`);
}

let step = call('POST', '/api/live/start', {
  character: 'Ironclad',
  seed: 'E2E1',
  ascension: 0,
  backend: 'rust',
});
console.log('开局：', describe(step));

const enabledOptions = (s) => (s.options ?? []).filter((o) => o.enabled !== false);
const aliveEnemy = (s) => (s.enemies ?? []).find((e) => e.hp > 0);

let sawCombat = false;
let clearedCombat = false;
let claimedReward = false;

for (let turn = 0; turn < 200; turn++) {
  const s = step.state;

  if (sawCombat && !clearedCombat && step.decision !== 'combat_play') {
    clearedCombat = true;
    console.log('战斗结束：', describe(step));
  }

  if (clearedCombat) {
    if (!claimedReward) {
      if (step.decision !== 'card_reward') {
        throw new Error(`expected card_reward after combat, got ${step.decision}`);
      }
      const cards = (s.cards ?? []).map((c) => `${c.name}(${c.cost})`).join('，');
      console.log(`战斗奖励：${cards || '无卡牌奖励'}`);
      const opts = enabledOptions(s);
      if (opts.length) {
        console.log('  选择奖励：', opts[0].label);
        step = act(opts[0].action, opts[0].args ?? {}).step;
      } else {
        step = act('skip_card_reward').step;
      }
      claimedReward = true;
      continue;
    }
    if (step.decision !== 'map_select') {
      throw new Error(`expected to be back at map_select after reward, got ${step.decision}`);
    }
    console.log('PASS：铁甲战士从涅奥走到首战胜利、领取奖励并回到地图。');
    process.exit(0);
  }

  if (step.decision === 'combat_play') {
    if (!sawCombat) {
      sawCombat = true;
      console.log('首次进入战斗：');
      printCombat(step);
    }
    const playable = (s.hand ?? []).find((c) => c.can_play !== false && (c.cost == null || c.cost <= s.energy));
    const enemy = aliveEnemy(s);
    if (playable && enemy) {
      const args = { card_index: playable.index };
      if (playable.type === 'Attack') args.target_index = enemy.index;
      step = act('play_card', args).step;
      console.log(`  出牌：${playable.name} → ${playable.type === 'Attack' ? (enemy.display_name ?? enemy.name) : '自身'}`);
      continue;
    }
    step = act('end_turn').step;
    if (step.decision === 'combat_play') console.log(`  结束回合 → 第 ${step.state.round} 回合`);
    continue;
  }

  const opts = enabledOptions(s);
  if (step.decision === 'map_select') {
    const choice = s.choices?.[0];
    if (!choice) throw new Error('map_select had no reachable choices');
    console.log(`  地图：前往 (${choice.col},${choice.row}) ${choice.type ?? ''}`);
    step = act('select_map_node', { col: choice.col, row: choice.row }).step;
    continue;
  }
  if (opts.length) {
    console.log(`  ${step.decision}：${opts[0].label}`);
    step = act(opts[0].action, opts[0].args ?? {}).step;
    continue;
  }
  throw new Error(`no generic move at decision ${step.decision}: ${JSON.stringify(s).slice(0, 500)}`);
}

throw new Error(`smoke loop exited early (decision ${step.decision})`);
