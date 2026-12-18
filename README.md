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

卡牌附魔（如华彩、锋利、灵巧等）会在牌组、卡牌奖励/选牌、商店与战斗手牌中以紫色 `✦附魔名` 标出，
并在详情行显示效果说明（中英文，如 `✦ 华彩：这张牌每场战斗能够重放一次。`）。

## 部署到 Cloudflare

本仓库使用 Cloudflare Workers 静态资源托管（纯静态，无 Worker 逻辑），`wrangler.jsonc` 已把
`assets.directory` 指向 `./dist`。在 Cloudflare 控制台用 GitHub 仓库
`TheMightyRobin/sts2text` 创建 Workers 项目时填写：

| 项目 | 值 |
| --- | --- |
| 项目名称 | `sts2text` |
| 构建命令 | `npm run build` |
| 部署命令 | `npx wrangler deploy` |
| 预览命令 | `npx wrangler versions upload` |

本地手动部署（需先 `npx wrangler login`）：

```bash
npm run build
npx wrangler deploy
```

## SEO 与首页

线上站点：<https://sts2text.aitoolmars.com/>

- 首页 `index.html` 内联了完整的静态首页内容（唯一 H1、游戏介绍、玩法说明、功能列表、FAQ、中文简介、
  页脚声明）与内联 CSS；不依赖 JavaScript 即可被抓取。默认打开 `/` 显示静态首页，点击
  **Play the Text Edition** 进入游戏；`/?lang=en`、`/?lang=zh`、`/?play=1` 会跳过首页直接进入游戏。
- 3.9 MB 压缩的 WASM 引擎延迟到进入游戏时才加载；首页本身不请求引擎。
- 已配置：title、meta description、canonical、robots meta、Open Graph / Twitter Card、
  JSON-LD（`WebSite` + `VideoGame` + `FAQPage`，FAQ 文本与页面一致）、favicon、apple-touch-icon。
- `public/` 随构建复制到 `dist/`：`robots.txt`（允许抓取并声明 sitemap）、`sitemap.xml`、
  `404.html`、`og-cover.png`（1200×630）、`screenshot-combat.webp`（真实游戏截图，带 alt/宽高/懒加载）、
  `_headers`（`/assets/*` 长缓存 immutable）。
- `wrangler.jsonc` 使用 `not_found_handling: "404-page"`：不存在的路径返回 **404 状态码**与自定义
  404 页（带 `noindex, follow`），不再用 SPA 回退把所有路径都返回 200。
- `vite.config.ts` 的 `base` 为 `/`（站点部署在自定义域名根路径），便于后续增加静态子页面。

本地验证：

```bash
npm run build
npx wrangler dev --port 8787 --ip 127.0.0.1   # 本地模拟 Cloudflare 静态资源
curl -i http://127.0.0.1:8787/robots.txt
curl -i http://127.0.0.1:8787/sitemap.xml
curl -i http://127.0.0.1:8787/not-a-page       # 应为 404 + 自定义 404 页
```

部署后在 Google Search Console / Bing Webmaster Tools 提交
`https://sts2text.aitoolmars.com/sitemap.xml`，并可用 `curl -I` 核对线上 `robots.txt`、
`sitemap.xml`、`og-cover.png`、canonical 与页面源码。

## 操作

启动后直接键入命令，回车执行；`Tab` 或 `Ctrl+C` 清空输入，`Esc` 关闭浮层 / 取消目标选择。
卡牌列表、牌组/遗物/记录浮层可用 `n`（下一页）/`p`（上一页）、`PageDown`/`PageUp`、`↑`/`↓`
或鼠标滚轮翻页。

桌面端也可用鼠标点击（与键盘命令等价；普通区域是箭头光标，悬停可点击区域变成手型，
输入行显示文本光标，拖拽仍可选中文本）：

- **战斗**：点手牌出牌；需要目标时点敌人，或点房间栏 `[取消]`；点 `[结束回合]` 结束回合；点抽牌堆行里的药水名（`🧪 1.药水名`）使用对应药水（若该药水需要目标，再点敌人）。
- **选牌 / 奖励**：点整张卡牌选择；分页时点底部分页条两侧的 `‹ 上一页` / `下一页 ›`；`[跳过]` 跳过。
- **地图 / 事件 / 篝火 / 商店 / 卡包**：点带编号的选项、地图上的可选节点、商店商品或 `remove` / `leave`。
- **房间栏按钮**：`[地图]` `[牌组]` `[遗物]` `[记录]` `[帮助]` 打开/切换对应浮层（`[地图]` 随时以只读方式查看当前幕地图并标出当前位置）；`[主页]` 退回主页面。点击浮层内任意位置或底部「关闭」收起。
- **设置**：点击角色行切换角色，点击开始提示开始游戏。

手机竖屏（粗指针触屏或窗口宽度 ≤ 820px）会自动切换到竖屏触控模式，仍沿用同一套终端配色与等宽字体：

- 按屏宽动态字号（约 44 列，10–14px），顶栏只保留生命/金币/能量/星星，房间栏只保留标题与楼层；
  窄屏不再显示右侧行动记录栏。
- 屏幕底部出现大号触控按钮栏：当前主要操作（`结束回合` / `跳过` / `取消` / `关闭` / `继续对局` / `新的一局` / `开始游戏`）、
  列表分页 `‹` `›`，以及 `地图` `牌组` `遗物` `记录` `帮助` `主页` `中/EN` `输入`。
- 行动记录默认隐藏，点 `记录` 以全屏浮层查看（可翻页，点 `关闭` 或浮层任意位置收起）；`牌组` 浮层同样以
  可读的多行卡牌分页展示。
- 战斗手牌改为每张牌独占一段（标题 + 自动换行的完整描述，整段可点）；牌太多时自动分页，可点底部分页按钮、
  触控栏 `‹`/`›` 或上下滑动翻页。地图在竖屏按楼层分页显示，同样可点按钮或上下滑动翻页。
- 药水行在窄屏单独占一行（`🧪 1.药水名 2.药水名`），每瓶药水都可点击使用。
- 点击卡牌/选项不会弹出软键盘；只有点最底部输入行或触控栏 `输入` 才会聚焦输入框并唤起键盘，
  点任意其他区域会自动收起键盘。支持上下滑动翻页与 `touch-action`/安全区适配（`viewport-fit=cover`、
  `visualViewport` 动态高度）。

| 场景 | 命令 |
| --- | --- |
| 设置 | 回车 / `start` 开始 · `1-5` 选角色 · `char <名字>` · `seed <文本>` · `asc <0-20>` |
| 战斗 | 输入编号打出手牌 · 目标提示下输入敌人编号（`0` 取消）· `end` 结束回合 · `use N`（或点击药水名）喝第 N 瓶药水 |
| 地图 | 输入编号选择路径 |
| 卡牌奖励 | 输入编号选牌 · `skip` 跳过 · `n` / `p` 翻页 |
| 选牌（锻造/移除/变化等） | 输入编号选牌（跨页编号连续）· `n` / `p` 翻页 · `skip` 跳过（若允许） |
| 事件 / 休息 / 宝箱 / 选项 | 输入编号选择 · `skip` 跳过（若允许） |
| 商店 | `buy N`（或直接输入编号）· `remove` 移除卡牌 · `leave` 离开 |
| 任意时刻 | `map`（`m`）地图 · `deck`（`d`）牌组 · `relics`（`r`）遗物 · `log` 行动记录 · `help`（`?`）帮助 · `home` 回主页面 · `lang zh\|en` 切换语言 · `new` 新开一局 · `Esc` 关闭 |
| 主页面（有存档时） | `1` / Enter / `continue` 继续之前的对局 · `2` / `new` 新开一局 |

界面语言与游戏内容语言一致（引擎提供 zh/en 文本）。宽屏（≥100 列）右侧常驻「行动记录」栏；
窄屏可用 `log` 浮层查看。每次成功操作后自动存档到 `localStorage['sts2text.autosave']`；
`game_over` 清除存档。刷新或回到主页面时，若检测到存档会先进入主页面，可选择「继续之前的对局」或「新开一局」。

战斗中的存档与读档：每个玩家回合开始时会把该回合开始的存档快照记录到 `localStorage['sts2text.turnsave']`。
在战斗中退回主页面（或刷新页面）再点「继续之前的对局」，会回到**本回合开始**重新出牌（与《杀戮尖塔》的
Save & Quit 行为一致）；在非战斗界面继续则恢复上次操作的进度。

## 项目结构

```
src/engine/          WASM 引擎客户端：client.ts（信封/存档/动作）、wasmLoad.ts（解压 gzip）、pkg/（已提交的 .js/.d.ts/.wasm.gz）
src/tui/             xterm 控制器与渲染：
  engine-app.ts        输入 -> 引擎 action、存档恢复、语言切换、分页/翻页
  engine-render.ts     各 decision 屏幕（战斗/地图/奖励/选牌/商店/事件/浮层）与地图可视化
  engine-text.ts       界面文案（中/英）与卡牌/意图/遗物显示辅助
  engine-view.ts       EngineView 状态类型
  screen.ts            字符格缓冲、CJK 宽字符、换行、ANSI 输出、可点击热区
src/main.ts          xterm 初始化、FitAddon/动态字号/视口适配、鼠标与触控输入、底部触控按钮栏
tools/engine-smoke.mjs  Node 端引擎冒烟测试
index.html           静态首页（内联样式、SEO 内容、JSON-LD）+ #app 挂载点
public/              robots.txt / sitemap.xml / 404.html / favicon.svg / og-cover.png / screenshot-combat.webp / _headers
vite.config.ts / wrangler.jsonc / tsconfig.json
```


### 关于引擎

- 规则与内容全部由 [`spire-mentor`](https://github.com/tfriedel/spire-mentor)（MIT）的 Rust crate
  `sts2-workbench` / `sts2-workbench-wasm` 提供；编译时关闭 `ppo`/`e2e`（零 AI），只打包纯规则引擎。
- 浏览器在主线程实例化 WASM（动作调用亚毫秒级），用 `DecompressionStream` 解压 `.gz`，无需后端或 Worker。
- 本地对引擎做了少量补丁：把战斗 `stars`、实时卡牌数值 `stats` 字段写入视图、
  实时伤害/格挡预览走 `card_damage_live`/`card_block_live`，并修正 `choose_branch` 的 else 分支以正确渲染中文卡面。
  重新编译需在 `.ref/spire-mentor-main/sts2-rs` 下执行
  `cargo build --profile wasm-release --target wasm32-unknown-unknown -p sts2-workbench-wasm --no-default-features`，
  再用 `wasm-bindgen --target web --omit-default-module-path --out-dir ... --out-name sts2_workbench_wasm`
  生成胶水并对输出 wasm 做 gzip，覆盖 `src/engine/pkg/sts2_workbench_wasm_bg.wasm.gz`。

### 已知限制

- 引擎 Rust 后端未实现 `discard_potion`，界面不提供战斗中丢弃药水命令。
- 少数新卡在引擎内置中文数据缺少描述模板时会回退英文。
- 移动端只针对竖屏优化；横屏仍按窄屏布局显示（不单独排版）。窄屏覆盖层/手牌以外的小字号长文本会按宽度截断或换行。

## 参考

- [tfriedel/spire-mentor](https://github.com/tfriedel/spire-mentor) —— Rust 引擎与 WASM workbench（MIT）
- [chloebrett/slay](https://github.com/chloebrett/slay) —— 终端界面样式参考
