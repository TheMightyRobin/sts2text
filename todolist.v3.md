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
- [x] 0b 零 AI 编译：仅给 wasm crate 传 `--no-default-features` 不够（原 Cargo.toml 硬编码启用 `ppo`/`e2e`）。
      已在本地 `.ref` 修改：`sts2-workbench-wasm/Cargo.toml` 的 sts2-workbench 依赖改为 `default-features = false`；
      并修复上游关闭 `e2e` 后 2 处未加 cfg 的引用（`sts2-workbench/src/api.rs` 的 `live_start_faithful` 版本分支、`session_runmode.rs` 的 `autobattle_verdict` 的 `brain` 字段）。
      构建：`cargo build --profile wasm-release --target wasm32-unknown-unknown -p sts2-workbench-wasm --no-default-features`；
      `wasm-bindgen --target web --omit-default-module-path --out-dir src/engine/pkg --out-name sts2_workbench_wasm <wasm>`；
      对 wasm-bindgen **处理后**的 `sts2_workbench_wasm_bg.wasm` 做 gzip（不是 target 里的原始 wasm）。
- [x] 0c 体积：零 AI 原始 wasm **13.4MB（低于 25MiB 上限）**；gzip 后 **3.8MB**。主项目只提交
      `src/engine/pkg/` 的 `.js` / `.d.ts` / `.wasm.gz`，由 `src/engine/wasmLoad.ts` 在浏览器/Node 侧用 `DecompressionStream` / `zlib` 解压。
- **完成标准**：✅ `.js/.d.ts/.gz` 三件套齐、体积有数、核心路由（start/state/action）已验证（中文/英文两种显示语言）。

## 里程碑 1 — 最小可玩 demo（主项目里跑通一局）✅ 完成

- [x] 1a wasm 三件套在 `src/engine/pkg/`；`src/engine/client.ts` 直接相对导入，`vite.config.ts` 增加 `engine.html` 构建入口。
- [x] 1b 适配层 `src/engine/client.ts`：`init` + `new Workbench({ lang: 'zh' })` → `start` / `state` / `action`，
      解析 `{status, body}` 信封；`src/engine/wasmLoad.ts` 负责 gzip 嗅探与解压。
- [x] 1c 固定 seed 铁甲战士（`E2E1`，A0）：无头脚本 `node tools/engine-smoke.mjs` 从涅奥→首战→奖励→回地图全通过；
      临时浏览器页 `engine.html`（无头 Chrome 验证 `data-result="pass"`），`npx tsc --noEmit` 与 `npm run build` 干净。
- **完成标准**：✅ 浏览器（`/engine.html`）与 Node 均能从 Neow 打到第一个战斗结束，中文局面文本正确。

## 里程碑 2 — 接入 xterm 前端（替换自研引擎） ✅ 完成

- [x] 2a 渲染层：`src/tui/engine-text.ts`（中英双语界面文案 + 卡牌/意图/地图辅助）、`engine-render.ts`
      （顶栏/房间栏/主框/消息与输入行；战斗手牌与敌人意图、地图、卡牌奖励、选牌含升级预览与战斗敌人列表、
      事件/遗物奖励/首领遗物、篝火、商店、卡包、Blitz 宝箱奖励、结算；帮助/牌组/遗物浮层分页）。
- [x] 2b 输入层：`engine-app.ts` 把终端输入翻译为引擎 action（出牌+多敌人待选目标、结束回合、用药水、
      选图、选牌/跳过、事件/首领遗物选项、商店购买/移除/离开、卡包选择、选牌升级等），
      支持 `lang zh|en` 运行时切换（建新 Workbench 并 restore 当前局面，不丢进度）。
- [x] 2c 存档：每次成功 action 后 `build_save` 写入 `localStorage['sts2text.autosave']`，启动/刷新
      `restore_save` 续档；损坏存档自动丢弃；`game_over` 清除存档。
- [x] 入口切换：`src/main.ts` 改用 `EngineApp` + `renderEngine`；`src/engine/client.ts` 增加 `buildSave`/`restoreSave`。
- 验证：`npx tsc --noEmit`、`npm run build` 干净；无头 Chrome 实跑中/英各一局（Neow→战斗→奖励→地图→商店/移除→篝火/锻造→失败→重开），
  局中切语言与刷新续档均保持局面；另用引擎生成的存档逐屏校验了卡包选择、首领遗物、篝火、宝箱揭示提示与药水使用。
  注意：引擎 Rust 后端未实现 `discard_potion`（返回 not supported），TUI 不暴露丢弃药水命令。
- **完成标准**：✅ 现有 TUI 可完整游玩（中/英），刷新可续档；逐屏中文正确（少数新卡中文描述引擎数据缺失时回退英文）。

## 里程碑 2.5 — 前端信息完善（地图 / 战斗资源 / 行动记录） ✅ 完成

- [x] 地图可视化：`map_select` 读取 `state.full_map`（rows/children/visited/current/boss/second_boss）与 `choices`。
      宽屏默认**整张地图横向展开**（楼层 0→16 从左到右、7 个列位自上而下，直角连线合并成分叉/交汇，不拆图），
      可选节点标数字并金色高亮路径，当前节点 `[ ]`，已访问节点变暗；窄屏放不下时回退为纵向分栏地图。
      节点用图例符号 + 颜色区分类型，下方保留图例（宽屏附「楼层从左到右」）与编号选项列表。中英双语。
- [x] 战斗信息：玩家行增加 `★ 星星`（储君）；新增遗物行（名称+计数）、充能球行（故障机器人：`N/slots`、被动/激发、
      `空` 槽位）、奥斯提行（亡灵契约师宠物 HP/格挡/倒下）；顶栏同步显示 `★`。`card_select` 的战斗分支复用同一状态区。
- [x] 行动记录：累积引擎每个 action 回复的 `label` 与 `details`（中文本地化短句），宽屏（≥100 列）在右侧常驻
      「行动记录」分栏显示最新条目，窄屏可用 `log` 覆盖层分页查看；新开一局清空，切语言保留，不随存档持久化。
- [x] 引擎小补丁（`.ref`，gitignored）：`sts2-workbench/src/game.rs` `fill_combat` 把 `view.stars` 写入 `state.stars`
      （含战斗内选择界面），重新编译零 AI wasm 并更新 `src/engine/pkg/sts2_workbench_wasm_bg.wasm.gz`（3.92MB）。
- [x] 战斗卡牌实时数值：手牌与战斗内选牌用引擎的实时预览（`damage_preview` 已改走 `card_damage_live`，
      `block_preview` 走 `card_block_live`）改写卡面文字，力量/虚弱/易伤/锻造等即时生效（如君王之剑 10+8→18、
      易伤打击 6→9、虚弱打击 6→4；多敌人数值不同时追加“实际伤害：[1] x · [2] y”）。
      引擎补丁另注入 `targettype`/`hitcount`/`calculatedblock`/`gainsblock` 并修正 `choose_branch` 的 else 分支，
      解决 `SOVEREIGN_BLADE` 等模板在中文下回退英文（`Deal 10 damage.`）的问题；重编零 AI wasm。
- [x] 选牌列表分页：`card_select`（锻造/移除/变化等）与 `card_reward` 按可用高度整张分页，底部显示
      `第 x/y 页 · from-to/total · n 下一页 · p 上一页 · ↑↓/滚轮`；全局编号跨页保持，可直接输入编号选牌。
      支持命令 `n`/`p`、PageDown/PageUp、↑↓ 与鼠标滚轮翻页（覆盖层 deck/log/relics 也支持滚轮），换步/新局重置页码。
- 验证：无头 Chrome E2E 覆盖铁甲战士/故障机器人/储君/亡灵契约师（中文）与英文窄窗口：地图分栏/当前标记/图例/选项、
  遗物/球/星/奥斯提渲染、右侧记录与 `log` 覆盖层、刷新后从地图续档；`node tools/engine-smoke.mjs` 仍通过。

## 里程碑 3 — 部署到 Cloudflare（Workers 静态资源）

- [x] 3a `vite build` 出 `dist/`；新增 `wrangler.jsonc`（`name: sts2text`、`assets.directory: ./dist`、
      `not_found_handling: single-page-application`），并加入 `wrangler` devDependency；
      `npx wrangler deploy --dry-run` 通过（纯静态资源，不需要 `_headers` / `_redirects`）。
- [ ] 3b 在 Cloudflare Workers Builds 连接 GitHub 仓库 `TheMightyRobin/sts2text`：项目名 `sts2text`、
      构建命令 `npm run build`、部署命令 `npx wrangler deploy`、预览命令 `npx wrangler versions upload`。
- **完成标准**：线上 URL 能玩、纯静态、无 Functions/Worker、刷新不丢存档。

## 里程碑 4 — 清理 + 收尾 ✅ 完成

- [x] 4a 删除自研引擎（`src/game/content/cards_*` / `powers_*` / `combat.ts` / `relics.ts` / `characters.ts` 等），
      以及 `tools/_silent_cards_dump.txt`；确认 `src/i18n/` 若不再用则一并删。
      实际删除：`src/game/`、`src/core/`、`src/i18n/`、旧界面 `src/tui/app.ts` + `src/tui/render.ts`、旧 `tests/`（全部只测旧引擎）、
      `tools/extract-official-loc.mjs`、M1 临时页 `engine.html` + `src/engine/browser-smoke.ts`；
      `vite.config.ts` 去掉 engine 入口、`tsconfig.json` 只含 `src`、`package.json` 移除 vitest/extract-loc（`npm test` 改跑 `tools/engine-smoke.mjs`）。
- [x] 4b 更新 README：说明用 spire-mentor 引擎（MIT，引用 + 版权声明：卡牌文字属 Mega Crit，仅自用）。
- **验证**：`npx tsc --noEmit`、`npm run build`、`node tools/engine-smoke.mjs` 全部通过。
- **完成标准**：`git status` 干净，`npx tsc --noEmit` + `npx vitest run`（若有剩余测试）+ `npx vite build` 全绿。

## 里程碑 5 — 交互升级：桌面鼠标点击 + 移动端竖屏适配

- [x] 5a 桌面端鼠标点击：沿用 xterm 终端渲染（配色、等宽文字风格不变），渲染时记录可点击热区，
      `pointerup` 按字符格换算坐标命中后走与键盘相同的 action。
      覆盖：战斗手牌出牌 / 待选目标点敌人 / 取消、结束回合按钮；地图节点（横向整图节点与选项列表均可点）；
      事件/篝火/商店（购买项、移除、离开）/ 卡包/奖励与选牌（整张卡及分页 `‹ 上一页` `下一页 ›` 按钮）；
      房间栏按钮 `牌组 / 遗物 / 记录 / 帮助`（浮层可切换，点击浮层内容/关闭区域或翻页按钮关闭/翻页）；
      设置界面点击角色与开始；可点击区域悬停变手型。键盘命令、n/p、↑↓、PageUp/Down、滚轮全部保留。
      实现：`Screen.hits`/`HitRegion` + `ClickAction`（engine-view），`Area.hitRows` 绘制时登记热区，
      `main.ts` 监听 pointerdown/up/move（拖拽超过 6px 不算点击）、按 `.xterm-screen` 网格换算；
      无头 Chrome 实测设置/事件选项/地图节点/出牌/结束回合/多敌人目标与取消/浮层开关/选牌分页与选牌全部通过。
- [x] 5b 移动端竖屏适配：只针对竖屏优化（不要求横屏），保持现配色与终端文字风格，仍走 xterm。
      视口 `viewport-fit=cover` + `100dvh`/`visualViewport` + `safe-area-inset-*`；按屏宽动态字号（约 44 列，12–14px）；
      窄屏紧凑布局（顶栏/房间栏按钮收拢、手牌改可点的大行、地图保留纵向/分页回退）；底部触控按钮栏
      （牌组/遗物/记录/结束回合等），行动记录在竖屏默认隐藏、点击「记录」以浮层显示；
      `touch-action: manipulation`、禁长按选中与页面回弹；点击操作不自动唤起软键盘，仅在显式输入时聚焦。
      实现：`style.css`/`index.html` 视口与安全区、`#app` flex 纵排 + `#touchbar`；`main.ts` 按宽度选字号
      （≤900px 目标 44 列 10–14px，桌面 15px）、`visualViewport`/`ResizeObserver` 重排、触屏 `pointerdown`
      阻止自动聚焦/选中（仅输入行与「输入」按钮聚焦）、上下滑动翻页、底部触控栏动态渲染（主操作/翻页/浮层/语言/输入）；
      `engine-render.ts` 窄屏 <72 列紧凑顶栏与房间栏、手牌整段多行卡片 + 自动分页、地图纵向按楼层分页、
      选项/事件/设置大行间距、浮层帮助换行分页/窄屏牌组分页；`engine-app.ts` 允许战斗手牌与地图分页；
      光标改为普通箭头，悬停热区手型、输入行 I-beam。
      无头 Chrome（390×844 触屏模拟，47 列 14px）实测：触控手牌出牌/结束回合/记录浮层/牌组多行浮层/输入行聚焦打字
      提交/点外部收起键盘/中英切换/地图两页与按钮及滑动翻页/事件选项/选牌点卡；桌面 1200×850 复测触控栏隐藏、
      手型/箭头/I-beam 光标与鼠标点牌。`npx tsc --noEmit`、`npm run build`、`node tools/engine-smoke.mjs` 通过。
- [x] 5c 卡牌附魔提示：卡牌奖励/选牌、牌组浮层（宽窄屏）、战斗手牌（桌面单行 + 说明行 / 窄屏整段）、
      商店与卡包中的附魔牌显示紫色 `✦附魔名` 标记及效果说明（中英文，如 `✦ 华彩：这张牌每场战斗能够重放一次。`
      / `✦ Glam: This card has Replay once per combat.`）。
      引擎补丁：`combat_view.rs` 手牌/牌堆复制 `enchantment`/`enchantment_amount`；`game.rs` 奖励牌用
      `card_reward_option_enchantments` 盖章、`fill_combat_choice` 保留附魔；`emit/combat.rs` 战斗内选牌带附魔；
      前端 `engine-text.ts` 内置附魔中英名称与描述表（`enchantmentName`/`enchantmentEffect`/`enchantmentNote`）。
      无头 Chrome 实测（华彩三张奖励、牌组、战斗手牌，中/英、桌面/移动端）全部显示；重编 wasm 并压缩。
- [x] 5d 主页面 / 随时地图 / 回合读档：
      房间栏新增 `[地图]`（任意界面只读查看当前幕地图，通过引擎 `GET /api/live/map` 获取 `full_map`，
      标出当前位置与已访问节点，窄屏分页可翻页）与 `[主页]`；触控栏同步新增 `地图` / `主页` 并在 ≤440px 收窄内边距保证单行。
      新增 `menu` 阶段主页面：启动/刷新/退回主页时若检测到存档，显示存档摘要（角色/楼层/生命/种子/进阶）并可选
      `继续之前的对局` 或 `新开一局`；设置页在有存档时显示提示并可返回主页面。
      战斗回合存档：`autosave()` 在 `combat_play` 回合开始时写入 `sts2text.turnsave`（key=`act|floor|round`），
      并记录 `sts2text.autosave.meta`（是否在战斗中/回合 key）；战斗中退回主页或刷新后再继续会还原回合开始快照
      （`restore_save` 重放动作线回到回合开始），非战斗则恢复最新存档；新开一局/游戏结束清除回合存档。
      命令新增 `map`/`m`、`home`/`menu`，主页面 `1`/Enter/`continue`、`2`/`new`；帮助与 README 同步更新。
      验证：无头 Chrome 实测（中文 1200×850 / 390×844 触屏、英文主页面）：房间栏 6 个按钮、战斗中地图浮层（只读+图例+页码+关闭）、
      打出牌→主页→继续回到第 1 回合开始（手牌/能量还原）、结束回合到第 2 回合出牌→主页→继续回到第 2 回合开始、
      刷新后进主页面继续同样重置回合、新开一局/设置页返回主页、移动端触控栏 9 按钮单行与地图 2 页翻页、89–114 列房间栏完整显示；
      `npx tsc --noEmit`、`npm run build`、`node tools/engine-smoke.mjs` 通过。
- [x] 5e 药水鼠标点击修复：战斗中抽牌堆行的药水（`🧪 1.药水名 …`）此前只是纯文本，没有点击热区。
      `engine-render.ts` 的 `Seg` 增加可选 `hit`，`Area.segs` 支持为带 `hit` 的段按实际绘制位置注册热区
      （跨行自动拆成多行热区）；药水逐瓶渲染为可点击段（`command: use N`，青色加粗下划线，悬停手型），
      选择目标期间不注册热区；窄屏（`area.w < 64`）药水另起一行避免被抽牌堆文字挤断。
      验证：无头 Chrome 实测桌面点击火焰药水（敌人 39→19、药水 2→1）、多瓶药水点击第 3 瓶虚弱药水命中正确、
      390×844 窄屏药水完整成行并点击肌肉药水获得力量；`npx tsc --noEmit`、`npm run build`、`node tools/engine-smoke.mjs` 通过。
- **完成标准**：桌面端可全鼠标通关一局（含目标选择、选牌分页、商店、浮层）；手机竖屏可正常游玩且行动记录可点击显隐；
  `npx tsc --noEmit`、`npm run build`、`node tools/engine-smoke.mjs` 全绿。

## 里程碑 6 — SEO 技术审计与首页优化（2026-12-18）

- 初始审计问题：`index.html` 只有 JS 挂载点与一条 meta description（无静态正文/H1/canonical/OG/JSON-LD）；
  `robots.txt`、`sitemap.xml`、favicon、OG 图均缺失；`wrangler.jsonc` 的
  `not_found_handling: "single-page-application"` 让 `/robots.txt`、`/sitemap.xml`、`/about` 及任意不存在路径
  都返回 200 的 `index.html`（软 404，且 robots/sitemap 实际不可用）；`viewport` 含
  `maximum-scale=1.0, user-scalable=no` 影响移动可访问性；`vite.config.ts` 为 `base: './'` 不利于后续子页面；
  无 OG/Twitter 卡片、结构化数据、图片 alt。
- 首页：`index.html` 内联静态首页（英文主内容 + 中文简介），唯一 H1、title（58 字符）、
  description（151 字符）、canonical `https://sts2text.aitoolmars.com/`、robots meta、OG/Twitter、
  JSON-LD `WebSite` + `VideoGame` + `FAQPage`（7 问，页面文本与 schema 一致），四个目标关键词自然覆盖；
  明确声明非官方同人项目、与 Mega Crit 无关，内容与实际功能一致（五角色/种子/进阶 0–20/自动存档/
  回合开始快照/中英/键鼠与手机竖屏/附魔提示等）。静态首页为覆盖层，游戏终端保持挂载与原有逻辑不变；
  点击「Play the Text Edition」隐藏首页、移除 `inert` 并聚焦终端；`?lang=en|zh`、`?play=1` 直接进入游戏。
  引擎（3.9 MB gz WASM）延迟到进入游戏时才加载，首页阶段 0 个 wasm 请求；无脚本时显示 noscript 提示。
- 技术：新增 `public/robots.txt`、`public/sitemap.xml`、`public/404.html`、`public/favicon.svg`、
  `public/apple-touch-icon.png`、`public/og-cover.png`（1200×630，无头 Chrome 渲染）、
  `public/screenshot-combat.webp`（1200×720 真实战斗截图，带 alt/宽高/懒加载）、`public/_headers`
  （`/assets/*` immutable 长缓存，图片 1 天）；`wrangler.jsonc` 改为 `404-page`；
  `vite.config.ts` `base: '/'`；移除 viewport 的禁止缩放；`main.ts` 接入首页进入/延迟启动；
  修复战斗英文界面残留的中文「意图」标签（`combat.intent`）。
- 未来页面评估（暂不创建）：`/about` 品牌与项目声明可做独立页；`/guides/` 可做玩法/角色/萌新指南，
  搜索价值最高；`/cards/`、`/relics/` 数据量大，需按角色/类型分页并注意与官方 wiki 的重复内容；
  `/changelog/` 适合作为更新日志聚合页，维护成本低。上线时各自独立静态 HTML、独立 title/description/
  canonical、加入 sitemap，并在首页提供 `<a>` 链接；当前未创建任何未来路由，避免死链。
- 验证：无头 Chrome 实测首页元数据/单 H1/JSON-LD FAQ 与可见文本一致/关键词覆盖/图片加载与 alt、
  点击 CTA 后终端获焦且键盘可输入、战斗/地图/主页继续回到回合开始、`/?lang=en` 自动进入英文、
  390×844 触屏首页无横向溢出且 CTA 可点击、移动端进入后触控栏单行；`wrangler dev` 实测
  `/robots.txt` text/plain、`/sitemap.xml` application/xml、未知路径 404 + 自定义页、
  `/assets/*` immutable 缓存头；`npx tsc --noEmit`、`npm run build`、`node tools/engine-smoke.mjs` 通过。

## 里程碑 6b — 页面路由拆分与 GitHub 入口（2026-12-18）

- GitHub 仓库 `TheMightyRobin/sts2text` 的 About → Website 设置为 `https://sts2text.aitoolmars.com/`
  （`PATCH /repos/...` 更新 homepage，同时更新 description 与 topics）。
- 站点拆成三个页面：
  - `/`（`index.html`）：英文落地页，纯静态 HTML/CSS，不加载游戏 JS/WASM；右上角 GitHub 仓库链接 + 中文切换，
    CTA 指向 `/play?lang=en`。
  - `/zh`（`zh.html`）：中文落地页，独立 title/description/canonical/OG/JSON-LD/FAQ 与 `lang="zh-CN"`，
    右上角 GitHub 仓库链接 + English 切换，CTA 指向 `/play?lang=zh`；与 `/` 通过 hreflang 互链。
  - `/play`（`play.html`）：实际游戏页（xterm + WASM），`?lang=en|zh` 决定初始语言并写入 localStorage；
    游戏内 `lang` 命令切换后同步更新 URL 查询参数、`<html lang>` 与 `document.title`。
  - 旧链接 `/?lang=en|zh`、`/?play=1` 由落地页内联脚本跳转到 `/play`。
- 落地页共享样式抽到 `src/landing.css`；`vite.config.ts` 多入口（`index/zh/play.html`）、`appType: 'mpa'`、
  开发/预览中间件重写 `/zh`、`/play`；`wrangler.jsonc` 增加 `html_handling: "auto-trailing-slash"`。
- `public/sitemap.xml` 增加 `/zh`（含 hreflang）与 `/play`；`public/404.html` 提供中英文与游玩入口。
- 验证：无头 Chrome 35/35 项通过（两页元数据/单 H1/hreflang/GitHub 链接位于右上角/CTA 目标/无 JS 包与 wasm 请求/
  中文切换点击 → `/zh` → 中文游戏、英文 CTA → `/play?lang=en` 英文游戏、游戏内切换语言 URL 同步、
  旧链接跳转、390×844 移动端无横向溢出且 GitHub 与语言按钮仍在顶部右侧）；`wrangler dev` 实测
  `/` `/zh` `/play` 200、`/zh/` `/play/` 307、未知路径 404、robots/sitemap MIME 正常；`tsc`、`build`、`engine-smoke` 通过。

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
