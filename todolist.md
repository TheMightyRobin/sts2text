# 待办清单（TODOLIST）

> 基于当前版本（在 `53a3b4b` 基础上加入幕间推进）整理。参考实现：`D:/MyLab/_refs/sts2-sim-main`（v0.115.0）。

## P0 — 让多幕流程真正可玩

- [x] **幕间推进**：击败非最终幕 Boss → 奖励房 → 离开时进入下一幕（`RunState.AdvanceToNextAct`），
  新幕地图/事件池/遭遇池/未知房概率重置，保留 HP/金币/牌组/遗物/药水；A10 终幕双 Boss 保持两段。
- [x] **每幕起点的其他先古之民事件**：进入 Hive（Orobas / Pael / Tezcatara）、Glory（Nonupeipe / Tanx / Vakuu）时
  按幕抽取先古之民（共享 Darv 在开局按 `SharedAncientPool` 分配到某幕），触发对应事件后再回到地图；非 Neow 的先古之民
  按 `AncientEventModel.CalculateVars` 治疗缺失生命（A2 旅人 80%）。已移植 74 个先古遗物/遗物池选项、17 张先古卡牌
  （含先古牌/诅咒/状态牌）、附魔系统（Imbued/Goopy/Swift/Instinct/Tezcatara's Ember/Clone/Glam）与 4 个新能力，
  以及休息处 Cook/Kindle/Clone、奖励 `reroll`/`sacrifice`、商店 Lord's Parasol 等依赖项。

## P1 — 事件池补全

- [ ] **Underdocks 事件池（12 个）** — `src/game/content/events_act2.ts`（新增），移植 `Models/Events/*.cs`。
- [ ] **Hive 事件池（10 个）** — `src/game/content/events_act3.ts`（新增）。
- [ ] **Glory 事件池（9 个）** — `src/game/content/events_act4.ts`（新增）。
- [ ] **共享事件池（19 个）** — 如 Relic Trader、Fake Merchant 等，`pools: ['shared']`。
- [ ] 以上接入前，非 Overgrowth 幕的 `?` 房间在 `RunState.buildEventSequence()` 中临时借用 Overgrowth 事件池；补齐后移除兜底。
- [ ] 事件相关近似项清理：
  - [ ] Byrdpip 的宠物生物与休息处 `EVOLVE` 选项（当前只计数 Byrd Swoop 打出次数）。
  - [ ] Whispering Hollow 第二瓶药水（当前直接塞入空药水栏）。
  - [ ] Luminous Choir 锁定项仅作为不可选行展示（确认版式/交互与原版一致）。
  - [ ] Aroma of Chaos 的 `{AromaPrinciple}` 当前传空串（原版为三行纯风味文本）。

## P1 — 其余 5 个角色

- [ ] **Silent**：卡池、初始牌组、初始遗物、角色选择 UI、`characters.ts` 注册。
- [ ] **Defect**：同上。
- [ ] **Necrobinder**：同上。
- [ ] **Regent**：同上。
- [ ] **Fool**：同上。
  - 参考：`Models/Cards/*`、`Models/Characters/*`、`Content/` 下角色卡池；本地官方文本已含全部 6 角色（`src/i18n/official/*.json`）。
  - 同步补 `tests/` 各角色冒烟与卡牌机制测试。

## P1 — 依赖角色的遗物

- [ ] **Kaleidoscope**（涅奥）：依赖其他角色卡池，需 5 角色卡池就绪。
- [ ] **Lead Paperweight**（涅奥）：依赖无色卡池。
- [ ] 核对 **Lava Rock** 的 Boss 额外遗物在 A10 双 Boss 流程中的实际触发（多幕推进接入后回归验证）。

## P2 — 数值与内容校对

- [ ] 升阶（A8 等）各项细节继续对照参考实现校对（当前已覆盖 A1-A7 部分项，A10 双 Boss 已接入）。
- [ ] 商店卡牌池、药水池目前为子集，补齐至与参考/原版一致。
- [ ] 卡牌 Affliction 系统（Galvanized / Hexed / Bound）尚未完整实现，当前为近似：
  - [ ] Galvanic 近似为“玩家打出 Power 牌时受伤害”。
  - [ ] Hex 近似为“有 hex 能力时手牌回合末全部虚无且随 Spectral Knight 死亡清除”。
  - [ ] Chains of Binding 用 `power.data.bound: Set<uid>` 近似每回合仅允许打 1 张。
- [ ] Dampen 降级还原目前通过重建 `vals`/`cost` 实现，未覆盖战斗中动态升级/生成的牌。
- [ ] Glory Boss 的 Dread（`AscensionManager.IsDread`）专属数值未移植（普通流程不涉及）。
- [ ] Paper Cuts 当前同步修改 `playerCreature.maxHp` 与 `run.player.maxHp`，确认与参考一致。
- [ ] 事件/卡牌中未识别的 SmartFormat 占位符会退化为空文本，逐项排查补齐。
- [ ] 先古之民相关近似项：
  - [ ] Prismatic Gem / Sea Glass 的多角色卡池：当前其他角色尚未移植，卡池退化为铁甲战士。
  - [ ] Osty / 充能球 / 箭矢系统未移植：Protector / Quadcast / Divine Shot 作为占位卡（Divine Shot 仅造成伤害）。
  - [ ] Pael's Legion 不召唤宠物生物，只实现“卡牌格挡翻倍、随后沉睡 2 回合”。
  - [ ] Whispering Earring 的首回合自动出牌为简化循环（最多 13 张，AnyEnemy 取第一个可命中敌人）。
  - [ ] Calling Bell 的 3 个遗物奖励用 `grantRandomRelic` ×3 近似（原版为三档奖励选择）。
  - [ ] Golden Compass 的特殊路径中 `?` 节点仍使用当前幕事件池（未按原版只允许事件）。
  - [ ] 先古之民事件选项 RNG 使用 `runSeed + xxHash64(事件类名)`（与参考的独立语义流略有差异）。

## P2 — 界面与打磨

- [ ] 战斗演出细节（怪物台词、卡牌动画等）以文本日志替代，评估是否需要在 TUI 增强提示。
- [ ] 事件房/休息处/新角色相关的 TUI 文案与帮助提示补全（16 语言界面文本）。
- [ ] 定期更新 `README.md` 与 `.workbuddy/memory/*.md`。

## 已完成（供对照）

- [x] v0.0.1 基础引擎、TUI、官方 16 语言文本抽取
- [x] 铁甲战士 87 卡、第一/二幕完整怪物与遭遇
- [x] 第三幕 Hive、第四幕 Glory 完整怪物/能力/状态牌/遭遇
- [x] 第一幕 Overgrowth 全部 13 个事件与 `?` 房间概率轮盘（`UnknownMapPointOdds`）
- [x] 地图 `StandardActMap` 逐字移植、A10 双 Boss、涅奥 8 遗物、2-4 幕完整

## 验证命令

```bash
npx tsc --noEmit
npx vitest run
npx vite build
```
