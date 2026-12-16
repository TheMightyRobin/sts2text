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
| 先古之民（涅奥 / 欧洛巴斯 / 佩尔 / 特兹卡塔拉 / 诺奴佩普 / 坦克斯 / 瓦库 / 达弗） | `1-3`（或 `choose N`）选择一项祝福（每幕起点触发，非涅奥会先治疗缺失生命） |
| 地图 | 输入房间编号进入 |
| 战斗 | `1-9` 打出手牌 · `3 2` 用第 3 张牌攻击第 2 个敌人 · `end`/`e` 结束回合 · `use N` 喝药水（`use N M` 指定敌人）· `z` `x` `c` 查看抽/弃/消耗堆 · `d` 牌组 · `r` 遗物 |
| 奖励 / 休息 / 商店 | `1-3` 选牌 · `skip` · `potion` 领取药水奖励（槽满时选一瓶替换，`potion N` 直接替换第 N 瓶）· `reroll`（Driftwood）· `sacrifice`（Pael's Wing）· `rest` / `smith` / `hatch` / `cook` / `kindle` / `clone`（或选项编号）· `buy N` / `remove` · `next` |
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
- **内容**：铁甲战士完整单机卡池 85 张（官方 v0.111.1 文本 + sts2-sim 数值，注册表另含 5 张多人牌、Giant Rock 衍生物、
  Slimed、Ascender's Bane、Greed、Injury、Neow's Fury 等先古牌/诅咒/状态牌与先古卡牌，共 113 张；含 Expect a Fight 的
  v0.111.1 力量格挡版本、Rampage/Thrash 战斗内成长、Primal Force 变形、Corruption/Aggression/Infernal Blade/Stoke 等
  全部新能力与回合内计数钩子）；状态牌 Dazed / Wound / Infection / Beckon / Soot（均按原版结算：Ethereal、不可打出、
  回合末在手扣血）。
  110 个遗物定义（5 个基础遗物 + 涅奥遗物 28 个 + 先古之民遗物 74 个，另有占位/无效果遗物）、5 种药水；
  多幕 15 层分支地图、奖励/休息/商店/宝箱房间。
- **开局先古之民「涅奥」**：按 `Neow.GenerateInitialOptions`（`Rng(runSeed + playerSlot + hash("Neow"))`）生成 3 选 1
  （1 个诅咒遗物 + 2 个正向遗物，含条件互斥/过滤与 `UnstableShuffle`）。遗物一次性效果（金币/最大生命/随从遗物/
  选牌变化/移除/升级/初始牌/奖励房、Scroll Boxes 两组 2 普通+1 罕见卡包选一、Silken Tress 清空金币+首个卡牌奖励
  全选项附魔 Glam、Winged Boots 3 次无视路线跳房间等）与被动钩子（涅奥之怒、Booming Conch 抽牌、Stone Humidifier
  休息加血、Silver Crucible 前 3 次卡牌奖励升级且首个宝箱为空等）均已接入；事件面板与选项在 16 语言下显示官方
  遗物名与说明。Glam 附魔牌在每场战斗中首次打出会额外结算一次。
- **各幕起点的先古之民事件**：第一幕固定为涅奥；进入 Hive（第二幕）时从 Orobas / Pael / Tezcatara 中抽取，进入 Glory
  （第三幕）时从 Nonupeipe / Tanx / Vakuu 中抽取；共享先古之民 Darv 在开局按参考的 `SharedAncientPool` 规则分配到某一幕。
  非涅奥的先古之民在事件开始时按 `AncientEventModel.CalculateVars` 治疗缺失生命（A2 旅人为 80%）。选项池按参考逐条移植：
  Orobas 的三池（Electric Shrymp / Glass Eye / Prismatic Gem / Sea Glass、Alchemical Coffer / Driftwood / Radiant Pearl /
  Sand Castle、Touch of Orobas / Archaic Tooth 或锁定项）、Pael 的 Goopy/可移除牌数量门槛与宠物否决、Tezcatara 的
  Basic Strike 门槛、Nonupeipe / Tanx 的打乱三选、Vakuu 的三组各一、Darv 的按幕过滤 + Dusty Tome 替换。新增 74 个遗物
  （含一次性选牌/附魔/删牌/变化/升级、Driftwood 重选奖励、Pael's Wing 献祭奖励、Golden Compass 特殊地图、Toy Box 蜡制遗物、
  Lord's Parasol 清空商店、Runic Pyramid 保留手牌、Velvet Choker 每回合 6 张上限、Snecko Eye 混乱等）、17 张先古卡牌
  （Relax / Luminesce / Brightest Flame / Apotheosis / Maul / Whistle / Wish / Apparition / Suppress / Protector /
  Meteor Shower / Quadcast / Divine Shot 与 Enthralled / Folly / Curse of the Bell / Soot）、附魔系统（Imbued / Goopy /
  Swift / Instinct / Tezcatara's Ember / Clone / Glam）与 4 个能力（Draw Cards Next Turn / Energy Next Turn / Blur /
  Confused），并接入休息处 Cook / Kindle / Clone 选项。
  - 已知近似：Prismatic Gem / Sea Glass 的其他角色卡池暂退化为铁甲战士；Osty / 充能球 / 箭矢系统未移植
    （Protector / Quadcast / Divine Shot 为占位）；Pael's Legion 不召唤宠物；Whispering Earring 首回合自动出牌为简化循环；
    Calling Bell 用随机遗物 ×3 近似；Golden Compass 特殊路径上的 `?` 节点仍使用当前幕事件池。
- **第一幕「Overgrowth」完整遭遇表**（逐条移植 sts2-sim `Overgrowth.cs` 与对应怪物/能力）：
  4 个弱遭遇（Fuzzy Wurm Crawler、Shrinker Beetle、Lone Nibbit、Slimes）、10 个普通遭遇（Cubex Construct、
  Flyconid、Fogmog、Inklets、Mawler、Nibbits、Ruby Raiders ×5、Shrinker Beetle + Fuzzy Wurm Crawler、Slimes、
  Slithering Strangler（随机副怪）、Snapping Jaxfruit + Flyconid、Vine Shambler）、3 个精英（Bygone Effigy、
  Byrdonis、Phrog Parasite + 4 Wrigglers）、3 个 Boss（Ceremonial Beast（Plow → Stun → Beast Cry）、
  The Kin（Kin Priest + 2 Kin Follower，击杀祭司随从溃散）、Vantom）。新能力 Artifact / Slippery / Illusion /
  Minion / Constrict / Tangled / Slow / Territorial / Infested / Plow / Ringing 及其钩子（死亡复活、随从溃散、
  召唤、回合末触发、伤害上限/掉血限制、可出牌检查等）全部接入引擎。
- **第二幕「Underdocks」完整遭遇表**（逐条移植 `Underdocks*.cs`）：4 个弱遭遇（Corpse Slugs、Seapunk、
  Sludge Spinner、Toadpoles）、10 个普通遭遇（Cultists、Fossil Stalker、Gremlin Merc、Haunted Ship、
  Living Fog、Punch Construct、Seapunk + Calcified Cultist、Sewer Clam、Two-Tailed Rats ×3、Corpse Slugs）、
  3 个精英（Phantasmal Gardeners ×4、Skulking Colony、Terror Eel）、3 个 Boss（Lagavulin Matriarch（Asleep +
  Plating）、Soul Fysh（Beckon 状态牌 + Intangible）、Waterfall Giant（Steam Eruption 蓄压 → About to Blow →
  Explode））。新能力 Hardened Shell / Skittish / Smoggy / Shriek / Asleep / Ravenous / Suck / Vigor /
  Intangible / Thorns / Thievery / Heist / Surprise / Steam Eruption 与整组怪物 AI 状态机均已接入。
  幕列表按 `act_selection` 随机（首幕 Overgrowth / Underdocks），每幕的遭遇池（弱/普通/精英/Boss）均可在该幕地图中正常抽取。
- **第三幕「Hive」完整遭遇表**（逐条移植 `Hive.cs` / `HiveEncounters.*.cs` 与对应怪物/能力）：
  4 个弱遭遇（Bowlbugs、Exoskeletons（3）、Thieving Hopper、Tunneler）、10 个普通遭遇（Bowlbugs Swarm、Chompers ×2、
  Exoskeletons（4）、Hunter Killer、Louse Progenitor、Mass of Mytes、Ovicopter + Tough Eggs、Slumbering Beetle 组合、
  Spiny Toad、The Obscura）、3 个精英（Decimillipede（3 段，Reattach 25 重接）、Entomancer（Personal Hive）、
  Infested Prism（Vital Spark））、3 个 Boss（Kaiser Crab（Crusher + Rocket：Surrounded 背击 / Crab Rage）、
  Knowledge Demon（Curse of Knowledge 的 Disintegration / Mind Rot / Sloth / Waste Away）、The Insatiable（Sandpit +
  Frantic Escape））。新增能力 Imbalanced / Reattach / Personal Hive / Hard to Kill / Tender / Vital Spark / Tainted /
  Slumber / Hatch / Disintegration / Mind Rot / Sloth / Waste Away / Back Attack / Surrounded / Crab Rage /
  Escape Artist / Flutter / Swipe / Burrowed / Sandpit 与状态牌 Toxic / Frantic Escape；Surrounded 背击增伤、
  Frantic Escape 战斗内涨价、卡牌偷取与归还（Swipe）等引擎钩子均已接入。
- **第四幕「Glory」完整遭遇表**（逐条移植 `Glory.cs` / `GloryEncounters.BatchA/BatchB/Bosses.cs` 与对应怪物/能力）：
  3 个弱遭遇（Devoted Sculptor（Ritual 9）、Scrolls of Biting（3 卷，随机起手）、Turret Operator（Living Shield +
  Turret Operator））、9 个普通遭遇（Axebots（Stock 2，击杀后原地补位并 +10 最大生命）、Construct Menagerie（Punch
  Construct + 2 Cubex Construct）、Fabricator（bot1..bot4 召唤 Guardbot/Noisebot/Zapbot/Stabbot，4 个存活队友后改为
  Disintegrate）、Frog Knight（Plating + 半血 Beetle Charge）、Globe Head（Galvanic：玩家打能力牌受 6/8 伤害）、
  Owl Magistrate（Soar 减半 → Verdict 移除）、Scrolls of Biting（4 卷，第 4 卷固定从 More Teeth 起手）、Slimed
  Berserker（10 Slimed 入弃牌堆）、The Lost & The Forgotten（Possess Strength / Speed 偷取并归还））、3 个精英
  （Knights（Flail Knight / Spectral Knight（Hex 全场虚无）/ Magi Knight（Dampen 降级全部升级牌））、Mecha Knight
  （Artifact 3，Flamethrower 塞 4 张 Burn）、Soul Nexus）、3 个 Boss（Aeonglass（Withering Presence + Increasing
  Intensity 强化凋零）、Queen（Torch Head Amalgam 随从；Puppet Strings 的 Chains of Binding 每回合前 3 张抽牌被束缚、
  同回合只能打 1 张束缚牌；You Are Mine；随从阵亡后转为 Off With Your Head → Execution → Enrage）、Test Subject（三形态
  复活：Adaptable + Enrage → Painful Stabs + Multi Claw 连击递增 → Nemesis 无实体 + Phase 3 Lacerate / Big Pounce /
  Burning Growl））。新增能力 Stock / Galvanic / Soar / Hex / Dampen / Paper Cuts / Rampart / Possess Strength /
  Possess Speed / Withering Presence / Adaptable / Enrage / Painful Stabs / Nemesis / Chains of Binding /
  High Voltage 与状态牌 Burn / Wither（可被 FakeUpgrade 叠加回合末伤害）；引擎新增 `afterAnyDeath` 能力钩子、
  怪物级 `afterAllyDied` 钩子（Queen 随从死亡转阶段）与 0 HP 复活行动（Test Subject 在敌方回合以 RESPAWN_MOVE 复活）。
- **第一幕地图事件（? 房间）**（逐条移植 `Models/Events/*.cs` 与 `UnknownMapPointOdds`）：
  - `?` 房间按原版概率轮盘判定：怪物 10% / 精英禁用 / 宝箱 2% / 商店 3% / 其余为事件；未命中的类型按基础概率累加、
    命中的类型重置（消耗 `UnknownMapPoint` 随机流一次），连续商店或前方全是商店时排除商店。
  - 事件池按幕打乱（`UnstableShuffle` + UpFront 流）并顺序抽取，跳过未满足 `IsAllowed` 或已见过的事件。
  - 13 个 Overgrowth 事件：Aroma of Chaos（变化 1 张 / 升级 1 张）、Byrdonis Nest（+7 最大生命 / 取得异鸟之蛋任务牌，
    可在休息处孵化成异鸟扑击并获得 Byrdpip）、Dense Vegetation（+61~99 金并失去 8 生命 / 休息后战 4 只 Wriggler）、
    Jungle Maze Adventure（单挑 150±15 金并失去 18 生命 / 合作 50±15 金）、Luminous Choir（删 2 张牌并加入 Spore Mind /
    付 100~148 金换随机遗物，金币不足显示锁定项）、Morphic Grove（失去全部金币并变化 2 张牌 / +5 最大生命）、
    Sapphire Seed（回复 9 生命并升级 1 张牌 / 为 1 张牌附魔 Sown）、Sunken Statue（取得石中剑——击败 5 个精英后变为
    玉中剑每战 +3 力量 / 获得 101~121 金并失去 7 生命）、Tablet of Truth（砸碎 +20 生命 / 连续解读 5 次，每次失去
    3/6/12/24/(最大生命-1) 点最大生命并升级随机牌，第 5 次升级全部牌）、Unrest Site（回满并得到 Poor Sleep /
    失去 8 最大生命换随机遗物）、Wellspring（获得 1 瓶随机药水 / 删 1 张牌并加入 Guilty——5 场战斗后自动移除）、
    Whispering Hollow（付 26~44 金换 2 瓶药水 / 失去 9 生命并变化 1 张牌）、Wood Carvings（把一张基础牌变为 Peck 或
    Toric Toughness / 为一张牌附魔 Slither）。
  - 新增事件卡牌 Spore Mind、Poor Sleep、Guilty、Peck、Toric Toughness、Byrdonis Egg、Byrd Swoop（Quest/Event 稀有度，
    不进随机奖励池）、遗物 Sword of Stone / Sword of Jade / Byrdpip、能力 Toric Toughness、附魔 Sown（每战首次打出
    +1 能量）与 Slither（抽到时本场战斗费用随机 0~3）；事件文本全部走官方 16 语言页面/选项文案。
  - 已知近似：Byrdpip 的宠物生物与 EVOLVE 休息处选项未实现（Byrdpip 只计数异鸟扑击打出次数）；Whispering Hollow 的第二瓶
    药水直接塞入空药水栏；Luminous Choir 的锁定项仅作为不可选项展示。
- **幕间推进**：击败非最终幕 Boss 后开启 Boss 奖励房，离开奖励房时进入下一幕（`RunState.AdvanceToNextAct`）：
  保留生命/最大生命/金币/牌组/遗物/药水，清空当前节点、已见事件、`UnknownMapPoint` 概率、弱遭遇计数与 Boss 抽取，
  按新幕生成地图、事件池与遭遇池，并触发该幕的先古之民事件，选完祝福后回到地图。A10 终幕仍保持双 Boss：第一个 Boss
  奖励后不换幕，第二个 Boss 节点紧随其后；击败最终幕 Boss 才结算整局胜利。地图标题与界面提示改为按当前幕显示官方幕名
  （密林/暗港/巢穴/荣耀，16 语言取自 `OVERGROWTH/UNDERDOCKS/HIVE/GLORY.title`）。
- **升阶（A1-A7 已覆盖的部分）**：A1 精英节点更多；A2 初始生命为 80%；A3 战斗金币 ×0.75；A4 药水栏 -1；
  A5 初始牌组加入「进阶之灾」（Eternal/Unplayable/Ethereal，不可移除/变化）；A6 商店删牌 100 金；
  A7 卡牌奖励稀有度概率调整。怪物血量/伤害的 A8/A9 数值已随怪物定义接入（`ToughEnemies`/`DeadlyEnemies`）。
- **界面**：顶栏（HP/格挡/能量/金币/牌组/层数/遗物）+ 房间栏（药水）+ 敌人/手牌/牌堆/日志面板 +
  状态行 + 输入行；帮助、牌组、遗物、牌堆浮层；选目标、选牌（`await ui.chooseCard`）提示。
  地图用制表符连线把有路径的节点连起来（当前可走的路线高亮为金色），终端较矮时自动切换为无边框全屏地图，
  更矮时退回单行紧凑地图。
- **16 种语言（内容为官方原文）**、`?demo=setup|map|combat|zh|zhcombat` 自动化截图入口。

## 尚未完成 / 路线图

- **地图**：`src/game/map.ts` 逐字移植 `StandardActMap`（7 列路径生成 + X 型交叉规则、点类型队列分配与
  五条合法性规则、`MapPathPruning` 重复路径剪枝与类型修补、`MapPostProcessing` 居中/分散/拉直），
  各幕点数按原版抽取（Overgrowth/Underdocks 休息 7±1 与 ? 12±1；Hive 6±1 / ?-1；Glory 5-6 / ?-1；
  A1+ 精英 8 个）。A10 终幕自动挂第二个 Boss 节点；幕列表按 `act_selection` 随机（Overgrowth/Underdocks）。
- **尚未完成 / 路线图**：
  - 其余幕的事件池（Underdocks 12 / Hive 10 / Glory 9）与 19 个共享事件；在它们接入前，非 Overgrowth 幕的 `?`
    事件房临时借用 Overgrowth 事件池；
  - 先古之民相关近似：Prismatic Gem / Sea Glass 的其他角色卡池、Osty / 充能球 / 箭矢系统（Protector / Quadcast /
    Divine Shot 占位）、Pael's Legion 宠物、Whispering Earring 自动出牌、Calling Bell 三档遗物奖励、
    Golden Compass 特殊路径的 `?` 节点事件限制；
  - 其余 5 个角色（Silent / Defect / Necrobinder / Regent / Fool）及其卡池、初始牌组/遗物；
  - 依赖上述内容的涅奥遗物：Kaleidoscope（其他角色卡池）、Lead Paperweight（无色卡池）；Massive Scroll 为
    多人专属（单人永不出现在涅奥选项）；Lava Rock 的 Boss 额外遗物已接入 Boss 奖励；
  - 其余升阶项（A8 等）细节以参考实现为准继续校对；事件、商店卡牌与药水池仍为子集。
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
tests/           rng.test.ts combat.test.ts official.test.ts smoke.test.ts ui.test.ts neow.test.ts
                 ironclad.test.ts relics2.test.ts map.test.ts act1.test.ts act2.test.ts act3.test.ts act4.test.ts
                 events.test.ts acts.test.ts ancients.test.ts
tools/           extract-official-loc.mjs             —— 从本机游戏 .pck 抽取官方本地化
```

## 参考

- [iRyougi/sts2-sim](https://github.com/iRyougi/sts2-sim) —— 游戏机制/数值 1:1 参考实现（C#，v0.115.0）
- [chloebrett/slay](https://github.com/chloebrett/slay) —— 终端界面样式参考（Rust ratatui）
