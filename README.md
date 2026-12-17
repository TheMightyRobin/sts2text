# Slay the Spire 2 — Text Edition

> 终端风格的《杀戮尖塔 2》文字版网页游戏：xterm.js 前端 + 开源 Rust 引擎
> [`spire-mentor`](https://github.com/tfriedel/spire-mentor)（编译为 WebAssembly，纯静态、零后端、零 AI）。

在浏览器里用终端界面游玩《杀戮尖塔 2》：顶栏状态、地图、战斗手牌与敌人意图、卡牌奖励、
商店、事件、篝火、宝箱等全部以等宽字符格呈现，中英双语，进度自动存于 `localStorage`。

> 非官方同人项目，与 Mega Crit 无关。Slay the Spire 是 Mega Crit, LLC 的商标。
> 游戏内卡牌/遗物/事件等文本版权属于 Mega Crit；本项目仅自用，不公开托管游戏美术或音频资产。

## 运行

```bash
npm install
npm run dev        # 本地开发服务器（默认 http://127.0.0.1:5173）
npm run build      # 类型检查 + 产出 dist/ 静态站点（base: './'，可放任意子路径）
npm run preview    # 预览构建产物
npm test           # Node 冒烟测试：加载 wasm，跑通铁甲战士 涅奥→首战→奖励→地图
```

支持语言：简体中文 / English（默认中文，可用 `?lang=en` 或界面内 `lang zh|en` 切换）。

## 操作

启动后直接键入命令，回车执行；`Tab` 或 `Ctrl+C` 清空输入，`Esc` 关闭浮层 / 取消目标选择。
卡牌列表、牌组/遗物/记录浮层可用 `n`（下一页）/`p`（上一页）、`PageDown`/`PageUp`、`↑`/`↓`
或鼠标滚轮翻页。

桌面端也可用鼠标点击（与键盘命令等价，悬停可点击区域会变成手型，拖拽仍可选中文本）：

- **战斗**：点手牌出牌；需要目标时点敌人，或点房间栏 `[取消]`；点 `[结束回合]` 结束回合。
- **选牌 / 奖励**：点整张卡牌选择；分页时点底部分页条两侧的 `‹ 上一页` / `下一页 ›`；`[跳过]` 跳过。
- **地图 / 事件 / 篝火 / 商店 / 卡包**：点带编号的选项、地图上的可选节点、商店商品或 `remove` / `leave`。
- **房间栏按钮**：`[牌组]` `[遗物]` `[记录]` `[帮助]` 打开/切换对应浮层；点击浮层内任意位置或底部「关闭」收起。
- **设置**：点击角色行切换角色，点击开始提示开始游戏。

| 场景 | 命令 |
| --- | --- |
| 设置 | 回车 / `start` 开始 · `1-5` 选角色 · `char <名字>` · `seed <文本>` · `asc <0-20>` |
| 战斗 | 输入编号打出手牌 · 目标提示下输入敌人编号（`0` 取消）· `end` 结束回合 · `use N` 喝第 N 瓶药水 |
| 地图 | 输入编号选择路径 |
| 卡牌奖励 | 输入编号选牌 · `skip` 跳过 · `n` / `p` 翻页 |
| 选牌（锻造/移除/变化等） | 输入编号选牌（跨页编号连续）· `n` / `p` 翻页 · `skip` 跳过（若允许） |
| 事件 / 休息 / 宝箱 / 选项 | 输入编号选择 · `skip` 跳过（若允许） |
| 商店 | `buy N`（或直接输入编号）· `remove` 移除卡牌 · `leave` 离开 |
| 任意时刻 | `deck`（`d`）牌组 · `relics`（`r`）遗物 · `log` 行动记录 · `help`（`?`）帮助 · `lang zh\|en` 切换语言 · `new` 新开一局 · `Esc` 关闭 |

界面语言与游戏内容语言一致（引擎提供 zh/en 文本）。宽屏（≥100 列）右侧常驻「行动记录」栏；
窄屏可用 `log` 浮层查看。每次成功操作后自动存档到 `localStorage['sts2text.autosave']`，
刷新页面会从上次进度继续；`game_over` 清除存档。

## 项目结构

```
src/engine/          WASM 引擎客户端：client.ts（信封/存档/动作）、wasmLoad.ts（解压 gzip）、pkg/（已提交的 .js/.d.ts/.wasm.gz）
src/tui/             xterm 控制器与渲染：
  engine-app.ts        输入 -> 引擎 action、存档恢复、语言切换、分页/翻页
  engine-render.ts     各 decision 屏幕（战斗/地图/奖励/选牌/商店/事件/浮层）与地图可视化
  engine-text.ts       界面文案（中/英）与卡牌/意图/遗物显示辅助
  engine-view.ts       EngineView 状态类型
  screen.ts            字符格缓冲、CJK 宽字符、换行、ANSI 输出、可点击热区
src/main.ts          xterm 初始化、FitAddon 自适应、输入/滚轮/鼠标点击接线
tools/engine-smoke.mjs  Node 端引擎冒烟测试
index.html / vite.config.ts / tsconfig.json
```

旧的自研 TypeScript 引擎、旧 i18n、旧测试与 M1 临时冒烟页已在里程碑 4 删除。

### 关于引擎

- 规则与内容全部由 [`spire-mentor`](https://github.com/tfriedel/spire-mentor)（MIT）的 Rust crate
  `sts2-workbench` / `sts2-workbench-wasm` 提供；编译时关闭 `ppo`/`e2e`（零 AI），只打包纯规则引擎。
- 引擎源码放在本地 `.ref/spire-mentor-main`（**gitignored，不入库**）；主项目只提交编译产物
  `src/engine/pkg/sts2_workbench_wasm_bg.wasm.gz`（约 3.9MB，原始 wasm 约 13.4MB）及其 JS 胶水与类型。
- 浏览器在主线程实例化 WASM（动作调用亚毫秒级），用 `DecompressionStream` 解压 `.gz`，无需后端或 Worker。
- 本地对引擎做了少量补丁（位于 `.ref`，不入库）：把战斗 `stars`、实时卡牌数值 `stats` 字段写入视图、
  实时伤害/格挡预览走 `card_damage_live`/`card_block_live`，并修正 `choose_branch` 的 else 分支以正确渲染中文卡面。
  重新编译需在 `.ref/spire-mentor-main/sts2-rs` 下执行
  `cargo build --profile wasm-release --target wasm32-unknown-unknown -p sts2-workbench-wasm --no-default-features`，
  再用 `wasm-bindgen --target web --omit-default-module-path --out-dir ... --out-name sts2_workbench_wasm`
  生成胶水并对输出 wasm 做 gzip，覆盖 `src/engine/pkg/sts2_workbench_wasm_bg.wasm.gz`。

### 已知限制

- 引擎 Rust 后端未实现 `discard_potion`，界面不提供战斗中丢弃药水命令。
- 少数新卡在引擎内置中文数据缺少描述模板时会回退英文。
- 已支持桌面端鼠标点击；移动端竖屏触控适配尚未实现。

## 参考

- [tfriedel/spire-mentor](https://github.com/tfriedel/spire-mentor) —— Rust 引擎与 WASM workbench（MIT）
- [chloebrett/slay](https://github.com/chloebrett/slay) —— 终端界面样式参考
