# 待办清单 v3（换引擎：spire-mentor WASM + Cloudflare Pages 纯静态）

> 取代 v2 的"手写引擎"路线。核心决策：**不再自己移植卡牌/RNG/i18n**，改用
> [`spire-mentor`](https://github.com/tfriedel/spire-mentor) 的 Rust 引擎（MIT），
> 编译成 WASM 跑在浏览器里，`/api/*` 全部由 WASM 应答，**零后端**，部署到 Cloudflare Pages。
>
> 已验证（`.ref/spire-mentor-main`，v0.111.1）：
> - 完整战斗+整局规则，5 角色 / 580 卡 / 297 遗物 / 272 能力，与本体 C# 对齐 99.4–100%。
> - 内置中文本地化：`new Workbench({ lang: "zh" })` 直接出中文卡名/描述。
> - 引擎层 `sts2-workbench` 是"JSON 进 / JSON 出 / 无 I/O"，`sts2-workbench-wasm` 是它的 wasm-bindgen 壳。
> - API 契约：`POST /api/live/start` → `GET /api/live/state` → `POST /api/live/action`，
>   action 有 `play_card` / `end_turn` / `select_cards` / `select_map_node` / `choose_option` 等，
>   每个响应带 `decision` 字段告知下一步该选什么。
> - 仓库自带 `static` 模式（`VITE_WORKBENCH_MODE=static`），就是为 Cloudflare Pages 纯静态设计的。

## 关键取舍（定死了，别回头）

1. **关掉 AI 特性**：wasm 用 `--no-default-features` 编译，砍掉 `ppo`（tract-onnx 运行时）和
   `e2e`（学生网络）。文字游戏不需要 AI 建议，砍掉后 wasm 更小、编译更快、运行时零 fetch。
2. **不上美术/音频**：纯文字，绕开"美术是游戏资产、不可公开托管"的限制，也不装 `cwebp`/`_art-into-dist`。
3. **主线程跑 WASM**：文字游戏单次 action 亚毫秒级，不搞 Web Worker，更简单。
4. **保留我们已有的**：xterm 前端 + 输入循环 + `package.json`/`vite.config`。删除自研引擎
   （`src/game/` 下的 card/power/combat/relic 移植代码）。

## 里程碑 0 — 工具链 + 编译出 wasm（在 `.ref` 里，不动主项目）✅ 完成

- [x] 0a 装 Rust：`rustup` 1.99.1 + `wasm32-unknown-unknown` + `wasm-bindgen-cli` 0.2.120（锁定 Cargo.lock 版本）；VS Build Tools 2022（MSVC 14.44）。
- [x] 0b 编译：`cargo build --profile wasm-release --target wasm32-unknown-unknown -p sts2-workbench-wasm`
      （首次用全量默认特性，4m13s；`wasm-bindgen --target web --omit-default-module-path` 产出
      `sts2_workbench_wasm.js` + `sts2_workbench_wasm.d.ts` + `sts2_workbench_wasm_bg.wasm`）。
- [x] 0c 记录体积：`_bg.wasm` = **33.7MB（32.1MiB）→ 超 Cloudflare 25MiB 单文件上限**；gzip 后 **8.7MB**。
      结论：走预 gzip + 客户端 `DecompressionStream` 解压（照抄仓库 `wasmLoad.ts`）；可选优化：关 ppo/e2e 再砍体积。
- **完成标准**：✅ `.js/.wasm/.d.ts` 三件套齐、体积有数、核心路由（start/state/action）API 已确认（`Workbench.call(method,route,body)`）。

## 里程碑 1 — 最小可玩 demo（主项目里跑通一局）

- [ ] 1a 把 wasm 三件套拷进主项目（如 `src/wasm/pkg/`），`vite.config.ts` 加 alias（照抄它的 `resolve.alias`）。
- [ ] 1b 写最小适配层 `src/engine/client.ts`：
      `new Workbench(JSON.stringify({ lang: "zh" }))` → `call("POST","/api/live/start",…)`
      → 循环 `call("GET","/api/live/state")` + `call("POST","/api/live/action",…)`。
- [ ] 1c 用固定 seed 铁甲战士，在浏览器 console 里打印一局中文局面，能出牌、进战斗、结束回合、过战斗。
- **完成标准**：浏览器里从 Neow 奖励打到第一个战斗结束（纯文字），`npx tsc --noEmit` 干净。

## 里程碑 2 — 接入 xterm 前端（替换自研引擎）

- [ ] 2a 写渲染层：`state` JSON → 终端文本（手牌/费用/能量/敌人/意图/能力/遗物/地图/事件/商店）。
- [ ] 2b 输入循环：出牌(索引+目标)、结束回合、选卡、选地图节点、事件选项、商店买卡。
- [ ] 2c 对接存档：`build_save`/`restore_save` 或 `export_persist` → `localStorage`。
- **完成标准**：现有 TUI 能完整玩通一局三章，中文正确，刷新后可续档。

## 里程碑 3 — 部署到 Cloudflare Pages

- [ ] 3a `vite build` 出 `dist/`；按需加 `public/_headers`（wasm 的 `application/wasm`、`no-transform`）
      和 `public/_redirects`（如需 SPA fallback）。
- [ ] 3b 连接 GitHub 仓库自动构建，或 `wrangler pages deploy dist`（`npx wrangler@latest`）。
- **完成标准**：线上 URL 能玩、纯静态、无 Functions/Worker、刷新不丢存档。

## 里程碑 4 — 清理 + 收尾

- [ ] 4a 删除自研引擎（`src/game/content/cards_*` / `powers_*` / `combat.ts` / `relics.ts` / `characters.ts` 等），
      以及 `tools/_silent_cards_dump.txt`；确认 `src/i18n/` 若不再用则一并删。
- [ ] 4b 更新 README：说明用 spire-mentor 引擎（MIT，引用 + 版权声明：卡牌文字属 Mega Crit，仅自用）。
- **完成标准**：`git status` 干净，`npx tsc --noEmit` + `npx vitest run`（若有剩余测试）+ `npx vite build` 全绿。

## 验证命令

```bash
# 引擎（在 .ref/spire-mentor-main/sts2-rs）
cargo build --release --target wasm32-unknown-unknown -p sts2-workbench-wasm --no-default-features

# 前端（主项目 D:/MyLab/sts2text）
npx tsc --noEmit
npx vite build
# 部署
npx wrangler pages deploy dist
```

## 明确不做 / 无限期延后

- ~~AI 建议（MCTS/PPO/e2e）~~、~~美术/音频/战斗演出~~、~~Web Worker 架构~~、~~自研引擎的 i18n 与卡牌移植~~。
