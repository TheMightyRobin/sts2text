<div align="center">

[English](README.md) | [简体中文](README.zh-CN.md)

<img src="public/apple-touch-icon.png" width="88" height="88" alt="STS2Text 图标：深色方块上的终端提示符">

<h1>Slay the Spire 2 — Text Edition</h1>

一款受《杀戮尖塔 2》启发的终端风格浏览器卡牌游戏。构筑你的牌组，选择前进的路线，在浏览器中直接完成一整局高塔冒险——无需下载，也无需注册账号。

[![Play Online](https://img.shields.io/badge/Play%20Online-sts2text.aitoolmars.com-D97706?style=flat&logo=googlechrome&logoColor=white)](https://sts2text.aitoolmars.com/)

[![TypeScript 5.9](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Rust / WebAssembly 引擎](https://img.shields.io/badge/Engine-Rust%20%2F%20WebAssembly-654FF0?style=flat&logo=rust&logoColor=white)](https://github.com/tfriedel/spire-mentor)
[![xterm.js 终端界面](https://img.shields.io/badge/Terminal-xterm.js-2D2D2D?style=flat)](https://xtermjs.org/)
[![非官方同人项目](https://img.shields.io/badge/Project-Unofficial%20fan--made-6B7280?style=flat)](#免责声明)

[功能特色](#功能特色) · [游戏截图](#游戏截图) · [玩法说明](#玩法说明) · [致谢](#致谢)

</div>

## 在线游玩

**立即游玩：<https://sts2text.aitoolmars.com/>**

游戏完全在浏览器中运行：桌面端支持键盘与鼠标操作，手机端提供适合竖屏的触控界面。

## 游戏截图

![带有存档的主页面，可继续之前的对局或新开一局](public/screenshot-home.png)

*主页面——继续之前的对局，或开始新的一局。*

![战斗界面：显示敌人及其意图、玩家生命、能量、遗物与手牌](public/screenshot-combat.webp)

*战斗——敌人意图、遗物、能量与卡牌详情都以终端风格显示。*

![游戏中的地图浮层，显示分支路线与各楼层房间类型](public/screenshot-map.png)

*地图——查看当前幕的全部楼层、分支路线与房间类型。*

## 功能特色

- **终端风格界面。** 战斗、地图、奖励、商店、事件和篝火等所有画面都以等宽终端布局呈现，卡牌、敌人、遗物与意图用不同颜色区分。
- **卡牌构筑战斗。** 消耗能量打出卡牌、格挡伤害，并处理增益、减益以及各角色特有的机制。卡牌描述、升级预览和伤害数值都会在需要的地方直接显示。
- **五名可选角色。** 铁甲战士、静默猎手、故障机器人、储君与亡灵契约师，各自拥有不同的牌组和机制。
- **Roguelike 冒险结构。** 沿着分支地图向上攀登，途中会遭遇普通敌人、精英、篝火、商店、宝箱、未知事件、先古和首领。
- **卡牌、遗物与药水。** 收集卡牌奖励和遗物，在冒险途中升级、移除、变化或附魔卡牌，并在战斗中使用药水。
- **种子与进阶。** 支持自定义种子，以及 0–20 级进阶。
- **自动存档与继续。** 对局进度会自动保存在浏览器中，刷新页面或关闭标签页后可从主页面继续。
- **简体中文与 English。** 随时输入 `lang` 命令切换界面与游戏语言；少数较新的卡牌在中文模式下可能回退为英文。
- **桌面端与手机。** 桌面端可用键盘命令或鼠标点击操作；手机竖屏会自动切换为触控布局，较长的卡牌列表和地图支持分页查看。

## 玩法说明

打开[在线试玩](https://sts2text.aitoolmars.com/)。如果检测到存档，主页面会让你选择继续之前的对局或新开一局；否则会进入「新的征程」界面：用 `1`–`5` 选择角色，可以顺便设置种子或进阶等级，按 `Enter` 开始。

- **地图。** 输入可前往地点的编号，或直接点击 / 轻触。任何时候都可以输入 `map`（或 `m`，或点击「地图」按钮）查看当前幕的地图与自己的位置。
- **战斗。** 输入卡牌编号，或点击 / 轻触卡牌来打出。需要选择目标时，输入敌人编号或点击该敌人；按 `0` 或 `Esc` 取消。输入 `end`（或点击「结束回合」）结束回合。药水显示在手牌上方——点击药水名或输入 `use N` 即可使用。
- **奖励与房间。** 输入选项编号或点击 / 轻触对应选项。卡牌奖励在允许时可以输入 `skip` 跳过。篝火处可以休息或升级卡牌；商店中可用 `buy N`、`remove`、`leave`。
- **牌组、遗物与记录。** 输入 `deck`（`d`）、`relics`（`r`）、`log` 打开对应面板；`home` 返回主页面。
- **翻页。** 可使用 `n` / `p`、`PageUp` / `PageDown`、方向键、鼠标滚轮，或在触屏上上下滑动。
- **存档。** 每次操作后都会自动保存。战斗中退回主页面再继续，会回到本回合开始重新出牌；非战斗状态下则恢复上次的进度。新开一局会覆盖旧存档，游戏结束时清除存档。
- **手机操作。** 手机底部工具栏会显示当前可用的操作（如「结束回合」「跳过」「取消」），以及「地图」「牌组」「遗物」「记录」「帮助」「主页」「中/EN」「输入」。点「输入」或最底部输入行即可唤起键盘。

随时输入 `help`（或 `?`）可以查看完整命令列表。

## 技术简介

STS2Text 使用 TypeScript 编写，终端界面基于 [xterm.js](https://xtermjs.org/) 渲染。游戏规则来自开源 Rust 引擎 [spire-mentor](https://github.com/tfriedel/spire-mentor)，并编译为 WebAssembly 在浏览器中运行。游戏不需要后端服务器。

## 本地开发

需要 Node.js 20.19+ 或 22.12+。

```bash
npm install
npm run dev
```

然后在浏览器打开 <http://127.0.0.1:5173/play>。

## 免责声明

这是一个非官方的同人项目，与 Mega Crit 没有任何隶属、背书或关联关系。

Slay the Spire 与 Slay the Spire 2 是其各自权利人的商标。本项目不包含原版游戏的美术或音频素材。

## 致谢

- [tfriedel/spire-mentor](https://github.com/tfriedel/spire-mentor) —— 开源《杀戮尖塔 2》规则引擎与 workbench，本项目通过 WebAssembly 使用（MIT）。
- [chloebrett/slay](https://github.com/chloebrett/slay) —— 终端界面风格参考（MIT）。
- [xterm.js](https://github.com/xtermjs/xterm.js) —— 浏览器终端渲染组件（MIT）。
