# 待办清单 v2（重排优先级，聚焦"可玩"）

> 基于 `todolist.md` 重排。原则：**砍掉 P2 无底洞，一次一个角色，每个里程碑有硬性"完成"标准**。
> 参考：`sts2-sim`（C#，v0.115.0，数值 1:1）＋ `sts2-rl-agent/decompiled`（反编译官方源码，权威）。
> 官方 16 语言文本已含全部 6 角色（`src/i18n/official/*.json`，键为大写 SNAKE_CASE）。

## 现状结论（已核实）

- 引擎 / RNG / 战斗 / 四幕怪物 / 铁甲战士 85 牌 / 先古之民 / 附魔 / 幕间推进 **已完成**（32,614 行 TS）。
- 事件池 4 个文件已写但未提交（`events_underdocks/hive/glory/shared.ts`，共 ~3,037 行）——**基本完成，缺收尾**。
- **真正缺口 = 其余 5 个角色**（Silent / Defect / Necrobinder / Regent / Fool），每个 ≈ 再来一遍铁甲战士。
- 已确认 Silent 需要的引擎新钩子：**弃牌触发**（Reflex/Tactician/Sneaky）、**下 N 次双打**（Burst/Phantasmal 类）。

## 里程碑 0 — 干净基线（10 分钟）

- [ ] `git commit` 当前工作区（事件池 + 角色骨架等未提交改动落盘成基线）。
- 完成标准：`git status` 干净，`npx tsc --noEmit` 通过。

## 里程碑 1 — Silent（猎人）

按依赖顺序，每批做完跑 `npx tsc --noEmit` + `npx vitest run`：

- [ ] **1a 引擎钩子**：`CardDef.onDiscard`（弃牌时触发）+ 战斗 `afterCardDiscarded` 管线；必要时 `modifyCardPlayCount`（双打）。
- [ ] **1b 卡牌移植** `src/game/content/cards_silent.ts`（新增，~89 张 + Shiv）：
  - 基础：Strike_Silent / Defend_Silent / Neutralize / Survivor
  - 攻击：Slice / Sneaky / Sucker Punch / Dagger Throw / Dagger Spray / Poisoned Stab / Backstab / Dash / Flechettes / Skewer(X) / Malaise(X) / Choke / Bouncing Flask / Grand Finale / etc.
  - 技能：Deadly Poison / Blade Dance / Cloak and Dagger / Infinite Blades / Storm of Steel / Acrobatics / Backflip / Prepared / Reflex / Tactician / Concentrate / Setup / Burst / Blur / Escape Plan / Expertise / Well Laid Plans / Calculated Gamble / Adrenaline / Outmaneuver / Doppelganger / Nightmare / Phantasmal Killer
  - 能力：Accuracy / Afterimage / Envenom / Footwork / Noxious Fumes / Serpent Form / Wraith Form / Tools of the Trade / Infinite Blades
  - 生成牌：Shiv（0 费 Attack 4/6，Exhaust，`Shiv` tag；Fan of Knives 时变 AOE）
- [ ] **1c 新能力** `powers.ts`：accuracy / afterimage / envenom / noxious_fumes / serpent_form / wraith_form（Intangible + 每回合扣敏捷）/ phantasmal 等，加入 `OFFICIAL_POWERS`。
- [ ] **1d i18n**：Silent 全部卡牌 id 加入 `OFFICIAL_CARDS`；`CardTag` 加 `'Shiv'`；确认 `CardRarity` 覆盖 Token→Special。
- [ ] **1e 角色注册**：`characters.ts` 注册 Silent（HP70/Gold99/能量3/牌组=5Strike+5Defend+Neutralize+Survivor/遗物 Ring of the Snake）；`SILENT_CARD_POOL`。
- [ ] **1f 起始遗物** `relics.ts`：Ring of the Snake（每回合抽牌 +1）。
- [ ] **1g 解锁**：`app.ts` ALL_CHARACTERS 中 silent `locked: false`；`index.ts` 引入新模块。
- [ ] **1h 测试**：`tests/` 加 silent 冒烟 + 卡牌机制测试（毒、Shiv、弃牌触发）。
- 完成标准：`npx tsc --noEmit` 干净；`npx vitest run` 全绿；`char silent && start` 可玩通一局。

## 里程碑 2-5 — Defect / Necrobinder / Regent / Fool

- [ ] 每角色同 1a-1h 流程（各自新卡池、起始遗物、角色机制如 Defect 充能球）。
- [ ] 依赖补全：Kaleidoscope / Lead Paperweight（需其他角色卡池就绪后回归）。
- 每角色完成标准同里程碑 1。

## 里程碑 6 — 事件池收尾（已写 90%，低成本）

- [ ] 4 个事件文件接入 `index.ts` 后回归：非 Overgrowth 幕 `?` 房不再借用 Overgrowth 池。
- [ ] 清理 todolist.md 中 4 条已知近似（Byrdpip EVOLVE / Whispering Hollow 第二瓶药 / Luminous Choir 锁定项 / Aroma 占位符）——**可延后**。

## 明确砍掉 / 无限期延后（不进 ¥15 预算）

- [ ] ~~P2 升阶细节 A8+~~、~~Affliction 完整系统~~、~~商店/药水池补全~~、~~16 语言 TUI 文案打磨~~、~~战斗演出细节~~。

## 验证命令

```bash
npx tsc --noEmit
npx vitest run
npx vite build
```
