<div align="center">

[English](README.md) | [简体中文](README.zh-CN.md)

<img src="public/apple-touch-icon.png" width="88" height="88" alt="STS2Text icon: a terminal prompt on a dark tile">

<h1>Slay the Spire 2 — Text Edition</h1>

A terminal-style browser deckbuilder inspired by Slay the Spire 2. Build a deck, choose your path up the Spire, and play a full run right in your browser — no download or account required.

[![Play Online](https://img.shields.io/badge/Play%20Online-sts2text.aitoolmars.com-D97706?style=flat&logo=googlechrome&logoColor=white)](https://sts2text.aitoolmars.com/)

[![TypeScript 5.9](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Rust / WebAssembly engine](https://img.shields.io/badge/Engine-Rust%20%2F%20WebAssembly-654FF0?style=flat&logo=rust&logoColor=white)](https://github.com/tfriedel/spire-mentor)
[![xterm.js terminal UI](https://img.shields.io/badge/Terminal-xterm.js-2D2D2D?style=flat)](https://xtermjs.org/)
[![Unofficial fan-made project](https://img.shields.io/badge/Project-Unofficial%20fan--made-6B7280?style=flat)](#disclaimer)

[Features](#features) · [Screenshots](#screenshots) · [How to Play](#how-to-play) · [Credits](#credits)

</div>

## Online Demo

**Play online: <https://sts2text.aitoolmars.com/>**

The game runs entirely in the browser, with keyboard and mouse support on desktop and a touch-friendly portrait layout on phones.

## Screenshots

![Home screen with a saved run ready to continue](public/screenshot-home.png)

*Home screen — continue a saved run or start a new one.*

![Combat screen showing enemies and intents, player health, energy, relics and hand cards](public/screenshot-combat.webp)

*Combat — enemy intents, relics, energy and card details are shown in the terminal.*

![In-game map overlay showing the branching floor layout and room types](public/screenshot-map.png)

*Map — a full-act view of floors, branching paths and room types.*

## Features

- **Terminal-style interface.** Every screen — combat, map, rewards, shop, events and campfires — is drawn in a monospace terminal-style layout with color-coded cards, enemies, relics and intents.
- **Deckbuilding combat.** Spend energy to play cards, block incoming damage, and manage buffs, debuffs and character-specific mechanics. Card descriptions, upgrade previews and damage numbers are shown where you need them.
- **Five playable characters.** Ironclad, Silent, Defect, Regent and Necrobinder, each with their own cards and mechanics.
- **Roguelike run structure.** Climb branching act maps with monsters, elites, rest sites, shops, treasure chests, unknown events, Ancients and bosses.
- **Cards, relics and potions.** Collect card rewards and relics, upgrade, remove, transform or enchant cards throughout the run, and use potions during combat.
- **Seeds and Ascension.** Choose a custom seed and play from Ascension 0 to 20.
- **Save and resume.** Your run is saved automatically in the browser. Continue from the home screen after refreshing or closing the tab.
- **English and Simplified Chinese.** Switch languages at any time with the `lang` command. A few newer cards may fall back to English in Chinese mode.
- **Desktop and mobile.** Play with the keyboard or mouse on desktop, or use the portrait touch layout on a phone. Long card lists and maps are paginated.

## How to Play

Open the [online demo](https://sts2text.aitoolmars.com/). If a saved run is found, the home screen lets you continue it or start a new one. Otherwise you begin on the New Run screen: choose one of the five characters with `1`–`5`, optionally set a seed or Ascension level, and press `Enter` to start.

- **Map.** Type the number of a reachable location or click/tap it. Press `map` (or `m`, or the Map button) at any time to view the current act map and your position.
- **Combat.** Type the number of a card to play it, or click/tap the card. If a card needs a target, enter the enemy's number or click/tap that enemy; press `0` or `Esc` to cancel. Press `end` (or End Turn) to finish your turn. Potions appear above your hand — click a potion name or type `use N` to drink one.
- **Rewards and rooms.** Pick a numbered option or click/tap it. Card rewards can be skipped with `skip` when allowed. At a rest site you can rest or upgrade a card; in a shop use `buy N`, `remove` or `leave`.
- **Deck, relics and log.** Use `deck` (`d`), `relics` (`r`) and `log` to open the corresponding panels; `home` returns to the home screen.
- **Paging.** Use `n` / `p`, `PageUp` / `PageDown`, the arrow keys, the mouse wheel, or swipe vertically on touch screens.
- **Saving.** Progress is saved automatically after every action. If you return to Home during combat and continue, the fight restarts at the beginning of the current turn so you can replay it; outside combat it resumes where you left off. Starting a new run overwrites the saved run, and game over clears it.
- **Mobile.** On a phone, the bottom toolbar shows the current context action (`End Turn`, `Skip`, `Cancel` and so on) alongside `Map`, `Deck`, `Relics`, `Log`, `Help`, `Home`, `中/EN` and `Type`. Tap `Type` (or the input line) to bring up the keyboard.

Type `help` (or `?`) at any time to see the full command list.

## Technology

STS2Text is written in TypeScript and renders the terminal interface with [xterm.js](https://xtermjs.org/). The game rules come from [spire-mentor](https://github.com/tfriedel/spire-mentor), an open-source Rust engine compiled to WebAssembly. Everything runs in the browser; no backend is required to play.

## Development

Requires Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev
```

Then open <http://127.0.0.1:5173/play>.

## Disclaimer

This is an unofficial, fan-made project and is not affiliated with, endorsed by, or associated with Mega Crit.

Slay the Spire and Slay the Spire 2 are trademarks of their respective owners. This project does not include original game artwork or audio.

## Credits

- [tfriedel/spire-mentor](https://github.com/tfriedel/spire-mentor) — open-source Slay the Spire 2 rules engine and workbench used via WebAssembly (MIT).
- [chloebrett/slay](https://github.com/chloebrett/slay) — terminal interface inspiration (MIT).
- [xterm.js](https://github.com/xtermjs/xterm.js) — terminal renderer for the browser (MIT).
