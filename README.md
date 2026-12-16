# Slay the Spire 2 — Text Edition

> 终端风格的《杀戮尖塔 2》文字版网页游戏 · TypeScript · 与游戏**逐位一致**的随机数机制

一个在浏览器里运行的终端 TUI 风格《Slay the Spire 2》文字复刻：用 xterm.js 当"显示器"，
用 TypeScript 重写了游戏的核心规则、随机数管线、卡牌/怪物/遗物/药水数值，界面完全由字符格构成
（圆角框、血条 `[███░░]`、Emoji、24 位色 ANSI）。

> 非官方同人项目，与 Mega Crit 无关。Slay the Spire 是 Mega Crit, LLC 的商标。

## 运行

```bash
npm install
npm run dev        # 本地开发服务器
npm run build      # 类型检查 + 产出 dist/ 静态站点（可直接托管到 GitHub Pages）
npm run preview    # 预览构建产物
npm test           # vitest：RNG 黄金向量 + 战斗规则 + 官方文本 + 无头整局冒烟测试
npm run extract-loc   # 从本机正版游戏重新抽取官方本地化文本（更新游戏后运行）
```

构建产物使用相对路径（`base: './'`），`dist/` 整个目录放到任意静态托管即可游玩。

## 操作

启动后直接键入命令，回车执行（支持 `↑/↓` 历史命令）：

| 场景 | 命令 |
| --- | --- |
| 标题 / 设置 | 回车开始 · `asc 0-10` · `seed <文本>` · `char ironclad` · `start` |
| 地图 | 输入房间编号进入 |
| 战斗 | `1-9` 打出手牌 · `3 2` 用第 3 张牌攻击第 2 个敌人 · `end`/`e` 结束回合 · `use N` 喝药水（`use N M` 指定敌人）· `z` `x` `c` 查看抽/弃/消耗堆 · `d` 牌组 · `r` 遗物 |
| 奖励 / 休息 / 商店 | `1-3` 选牌 · `skip` · `potion` 领取药水奖励（槽满时选一瓶替换，`potion N` 直接替换第 N 瓶）· `rest` / `smith` · `buy N` / `remove` · `next` |
| 任意房间 | `discard N`（或 `drop N`）丢弃第 N 瓶药水 |
| 任意时刻 | `?` 帮助 · `lang <代码>` 切换语言 · `new` 重开 · `Esc` 关闭面板/取消选择 |

## 多语言（官方的 16 种语言，内容文本为官方原文）

`en` · `zh-CN` 简体中文 · `zh-TW` 繁體中文 · `fr` · `it` · `de` · `es-ES` 西班牙语（卡斯蒂利亚）·
`es-419` 西班牙语（拉美）· `ja` · `ko` · `pl` · `pt-BR` · `ru` · `th` · `tr` · `id` Bahasa Indonesia

语言分两层：

1. **内容文本 = 官方原文**：`src/i18n/official/<locale>.json` 是从本机正版游戏（`SlayTheSpire2.pck`
   的 `localization/` 目录）抽出的官方本地化文件，覆盖 cards / powers / relics / potions / monsters /
   encounters / card_keywords / intents / characters / acts / static_hover_tips（每种语言约 4,150 个键）。
   游戏内的卡牌名、卡牌描述、能力、遗物、药水、怪物名、遭遇名、关键词全部直接取自这里。
   描述里的 `[gold]…[/gold]` 颜色标签与 `{Damage:diff()}`、`{Cards:plural:card|cards}`、
   `{IfUpgraded:show:…|…}`、`{Amount:cond:<0?…|…}` 等 SmartFormat 占位符由 `src/i18n/smart.ts`
   解析（含俄语/波兰语三复数形式、嵌套花括号、`energyIcons()` 等）；解析不了时回退到自有文案。
2. **界面 / 命令文本 = 本项目自译**：`src/i18n/locales/*.ts`（CLI 命令提示、帮助、日志、菜单等
   官方游戏里不存在的壳层文案），16 种语言齐全，缺失键回退英文。

重新抽取官方文本（游戏更新后运行）：

```bash
npm run extract-loc                                   # 默认读 D:/Applications/Steam/.../Slay the Spire 2
node tools/extract-official-loc.mjs --game "<游戏目录>"   # 或显式指定
```

脚本只读 `.pck` 里的 `localization/*.json`，不修改也不执行游戏文件。抽取时使用的游戏版本是
**v0.111.1**（`SlayTheSpire2.pck`）。

> ⚠️ 版权说明：`src/i18n/official/*.json` 是 Mega Crit 的官方本地化文本（由 Weblate 上的社区译者完成）。
> 本项目按"直接使用官方文本"的要求把它随仓库分发；如果要公开发布仓库，请自行确认这样做的授权风险。

字体与体积：官方文本全部打进主 bundle，`dist` 约 6.4 MB（gzip 约 1.3 MB）。
语言选择写入 `localStorage`，也可以用 `?lang=ja` 之类的 URL 参数（启动后用 `lang ja` 即可）。

## 已实现内容（Alpha）

- **随机数管线（逐位对齐原版）**：`MegaRandom`(xoshiro256** + splitmix64 播种)、`Rng` 包装器（counter 语义、
  `NextFloat`/`NextDouble`/`NextGaussianInt`/加权取样）、xxHash64 字符串种子（含 `"old"` 32 位旧哈希分支）、
  `RunRngSet` 12 条流 / `PlayerRngSet` 4 条流，全部用 `seed + xxHash64(snake_case(流名))` 派生。
  `tests/rng.test.ts` 用 29 条黄金向量校验。
- **战斗引擎**：伤害管线（先加算后乘算：力量 → 易伤 1.5× / 虚弱 0.75× / 缩小 0.7× → 截断 → 格挡 → 掉血）、
  格挡/治疗/抽牌/洗牌（`unstableShuffle` 子 Rng Fisher–Yates）/消耗/弃牌、回合流程、能力与遗物钩子、
  怪物状态机（`MoveState` / `RandomBranchState`（四种重复规则 + 冷却）/ `ConditionalBranchState`）。
- **内容**：铁甲战士 41 张牌（数值逐张对照参考实现）+ Slimed；9 种怪物；9 个遭遇（含 3 个弱遭遇池）；
  5 个遗物、5 种药水；第一幕 15 层分支地图、奖励/休息/商店/宝箱房间。
- **界面**：顶栏（HP/格挡/能量/金币/牌组/层数/遗物）+ 房间栏（药水）+ 敌人/手牌/牌堆/日志面板 +
  状态行 + 输入行；帮助、牌组、遗物、牌堆浮层；选目标、选牌（`await ui.chooseCard`）提示。
  地图用制表符连线把有路径的节点连起来（当前可走的路线高亮为金色），终端较矮时自动切换为无边框全屏地图，
  更矮时退回单行紧凑地图。
- **16 种语言（内容为官方原文）**、`?demo=setup|map|combat|zh|zhcombat` 自动化截图入口。

## 尚未完成 / 路线图

- 其余 5 个角色（Silent / Defect / Necrobinder / Regent / Fool）、全部卡池、第二至四幕、精英/Boss 遭遇、
  事件房间（当前"未知"固定给金币）、更多遗物与药水。
- 地图生成目前是**简化版**分支生成器，不是逐字移植的 `StandardActMap`。
- 战斗数值以外的演出细节（怪物台词、卡牌动画等）以文本日志替代。

## 目录结构

```
src/core/        rng.ts / rng-set.ts / hash.ts       —— 随机数与哈希
src/game/        types.ts registry.ts combat.ts run.ts —— 引擎、注册表、流程
src/game/content/ cards / powers / monsters / relics / potions / characters
src/i18n/        index.ts describe.ts smart.ts official.ts —— i18n 运行时与官方文本解析
src/i18n/official/ 16 语言官方文本 JSON（由 tools/extract-official-loc.mjs 生成）
src/i18n/locales/  16 语言界面/命令文本
src/tui/         screen.ts app.ts render.ts         —— 字符屏幕、状态机、渲染
src/main.ts      xterm 接入
tests/           rng.test.ts combat.test.ts official.test.ts smoke.test.ts
tools/           extract-official-loc.mjs             —— 从本机游戏 .pck 抽取官方本地化
```

## 参考

- [iRyougi/sts2-sim](https://github.com/iRyougi/sts2-sim) —— 游戏机制/数值 1:1 参考实现（C#，v0.115.0）
- [chloebrett/slay](https://github.com/chloebrett/slay) —— 终端界面样式参考（Rust ratatui）
