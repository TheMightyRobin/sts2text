#!/usr/bin/env node
/**
 * Extract official Slay the Spire 2 localization text from a local game install
 * (Godot .pck archive) and emit merged per-locale JSON files into
 * src/i18n/official/<locale>.json.
 *
 * Usage:
 *   node tools/extract-official-loc.mjs [--game <path-to-game-dir>] [--out <dir>]
 *
 * The game directory is resolved from --game, then $STS2_GAME_DIR, then the
 * default Steam locations. Only localization/*.json files are read from the
 * archive; nothing is executed or modified in the game installation.
 *
 * Source files included (the "core" content set):
 *   cards, powers, relics, potions, monsters, encounters, card_keywords,
 *   intents, characters, acts, static_hover_tips
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

/** Official localization folder -> locale code used by this project. */
const LANG_MAP = {
  eng: 'en',
  deu: 'de',
  spa: 'es-ES', // Spanish (Castilian)
  esp: 'es-419', // Spanish (Latin American)
  fra: 'fr',
  ind: 'id',
  ita: 'it',
  jpn: 'ja',
  kor: 'ko',
  pol: 'pl',
  ptb: 'pt-BR',
  rus: 'ru',
  tha: 'th',
  tur: 'tr',
  zhs: 'zh-CN',
  zht: 'zh-TW',
};

const CORE_FILES = [
  'cards',
  'powers',
  'relics',
  'potions',
  'monsters',
  'encounters',
  'card_keywords',
  'intents',
  'characters',
  'acts',
  'static_hover_tips',
  'ancients',
  'events',
];

const DEFAULTS = [
  'D:/Applications/Steam/steamapps/common/Slay the Spire 2',
  'C:/Program Files (x86)/Steam/steamapps/common/Slay the Spire 2',
  '/home/.steam/steam/steamapps/common/Slay the Spire 2',
];

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--game') out.game = argv[++i];
    else if (a === '--out') out.out = argv[++i];
    else if (a === '--help' || a === '-h') out.help = true;
  }
  return out;
}

function resolveGameDir(explicit) {
  const candidates = [explicit, process.env.STS2_GAME_DIR, ...DEFAULTS].filter(Boolean);
  for (const dir of candidates) {
    const pck = findPck(dir);
    if (pck) return { dir, pck };
  }
  throw new Error(
    `Could not find SlayTheSpire2 .pck file. Tried:\n${candidates.map((c) => `  - ${c}`).join('\n')}\n` +
      'Pass --game <dir> or set STS2_GAME_DIR.',
  );
}

function findPck(dir) {
  if (!dir || !fs.existsSync(dir)) return null;
  const preferred = path.join(dir, 'SlayTheSpire2.pck');
  if (fs.existsSync(preferred)) return preferred;
  for (const f of fs.readdirSync(dir)) {
    if (f.toLowerCase().endsWith('.pck')) return path.join(dir, f);
  }
  return null;
}

/** Parse a Godot PCK archive index. Supports pack format 2 (Godot 4.x) and 3 (Godot 4.5+). */
function readPckIndex(pckPath) {
  const fd = fs.openSync(pckPath, 'r');
  try {
    const header = Buffer.alloc(128);
    fs.readSync(fd, header, 0, 128, 0);
    const magic = header.toString('ascii', 0, 4);
    if (magic !== 'GDPC') throw new Error(`${pckPath} is not a Godot PCK archive (magic=${JSON.stringify(magic)})`);
    const version = header.readUInt32LE(4);
    const flags = header.readUInt32LE(20);
    const fileBase = Number(header.readBigUInt64LE(24));
    const relBase = (flags & 2) !== 0; // PACK_REL_FILEBASE

    let dirOffset;
    let entryCount;
    if (version >= 3) {
      dirOffset = Number(header.readBigUInt64LE(32));
    } else {
      dirOffset = fileBase;
    }
    const idx = Buffer.alloc(4);
    fs.readSync(fd, idx, 0, 4, dirOffset);
    entryCount = idx.readUInt32LE(0);

    const entries = [];
    let pos = dirOffset + 4;
    // Entries are variable length; read in chunks with a small buffered reader.
    let buf = Buffer.alloc(0);
    let bufFilePos = pos;
    const ensure = (n) => {
      if (buf.length >= n) return;
      const chunk = Buffer.alloc(Math.max(n, 1 << 16));
      const read = fs.readSync(fd, chunk, 0, chunk.length, bufFilePos);
      buf = Buffer.concat([buf.subarray(0), chunk.subarray(0, read)]);
      bufFilePos += read;
      if (buf.length < n) throw new Error('Unexpected end of PCK index');
    };
    const take = (n) => {
      ensure(n);
      const out = buf.subarray(0, n);
      buf = buf.subarray(n);
      return out;
    };

    for (let i = 0; i < entryCount; i++) {
      const plen = take(4).readUInt32LE(0);
      const rawPath = take(plen);
      const pathStr = rawPath.toString('utf8').replace(/\0+$/, '');
      // v3 has no padding; v2 pads the path to a 4-byte boundary.
      if (version < 3) {
        const pad = (4 - (plen % 4)) % 4;
        if (pad) take(pad);
      }
      const offset = Number(take(8).readBigUInt64LE(0));
      const size = Number(take(8).readBigUInt64LE(0));
      take(16); // md5
      const eflags = take(4).readUInt32LE(0);
      entries.push({
        path: pathStr,
        offset: relBase ? fileBase + offset : offset,
        size,
        encrypted: (eflags & 1) !== 0,
      });
    }
    return { version, flags, fileBase, entries };
  } finally {
    fs.closeSync(fd);
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log('Usage: node tools/extract-official-loc.mjs [--game <dir>] [--out <dir>]');
    return;
  }
  const { dir, pck } = resolveGameDir(args.game);
  const outDir = path.resolve(args.out ?? path.join(ROOT, 'src/i18n/official'));
  console.log(`Game dir : ${dir}`);
  console.log(`Archive  : ${pck}`);
  const { version, entries } = readPckIndex(pck);
  console.log(`PCK      : format v${version}, ${entries.length} files`);

  // Group localization entries: localization/<lang>/<file>.json
  const wanted = new Map(); // lang -> Map(file -> entry)
  for (const e of entries) {
    const m = /^localization\/([^/]+)\/([^/]+)\.json$/.exec(e.path);
    if (!m) continue;
    const [, lang, file] = m;
    if (!LANG_MAP[lang] || !CORE_FILES.includes(file)) continue;
    if (e.encrypted) {
      console.warn(`skip encrypted entry: ${e.path}`);
      continue;
    }
    if (!wanted.has(lang)) wanted.set(lang, new Map());
    wanted.get(lang).set(file, e);
  }

  fs.mkdirSync(outDir, { recursive: true });
  const fd = fs.openSync(pck, 'r');
  let totalKeys = 0;
  try {
    for (const [lang, files] of [...wanted.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      const merged = {};
      for (const file of CORE_FILES) {
        const e = files.get(file);
        if (!e) {
          console.warn(`  [${lang}] missing ${file}.json`);
          continue;
        }
        const raw = Buffer.alloc(e.size);
        fs.readSync(fd, raw, 0, e.size, e.offset);
        let data;
        try {
          data = JSON.parse(raw.toString('utf8'));
        } catch (err) {
          throw new Error(`Failed to parse localization/${lang}/${file}.json: ${err.message}`);
        }
        for (const [k, v] of Object.entries(data)) {
          if (typeof v === 'string') merged[k] = v;
        }
      }
      const code = LANG_MAP[lang];
      const outFile = path.join(outDir, `${code}.json`);
      fs.writeFileSync(outFile, JSON.stringify(merged), 'utf8');
      const n = Object.keys(merged).length;
      totalKeys += n;
      console.log(
        `  ${lang.padEnd(3)} -> ${code.padEnd(7)} ${String(n).padStart(5)} keys  ${(fs.statSync(outFile).size / 1024).toFixed(0)} KB`,
      );
    }
  } finally {
    fs.closeSync(fd);
  }
  console.log(`Done: ${wanted.size} locales, ${totalKeys} keys total -> ${outDir}`);
}

main();
