/**
 * Deterministic hashing, ported 1:1 from Slay the Spire 2's StringHelper
 * (as reflected in sts2-sim `Helpers/StringHelper.cs`).
 */

const PRIME64_1 = 0x9e3779b185ebca87n;
const PRIME64_2 = 0xc2b2ae3d27d4eb4fn;
const PRIME64_3 = 0x165667b19e3779f9n;
const PRIME64_4 = 0x85ebca77c2b2ae63n;
const PRIME64_5 = 0x27d4eb2f165667c5n;
const MASK64 = 0xffffffffffffffffn;

function rotl64(x: bigint, r: number): bigint {
  return ((x << BigInt(r)) | (x >> BigInt(64 - r))) & MASK64;
}

function readU64LE(buf: Uint8Array, off: number): bigint {
  let v = 0n;
  for (let i = 7; i >= 0; i--) v = (v << 8n) | BigInt(buf[off + i]!);
  return v;
}

function readU32LE(buf: Uint8Array, off: number): bigint {
  return (
    BigInt(buf[off]!) |
    (BigInt(buf[off + 1]!) << 8n) |
    (BigInt(buf[off + 2]!) << 16n) |
    (BigInt(buf[off + 3]!) << 24n)
  );
}

function mergeRound(acc: bigint, val: bigint): bigint {
  let v = (rotl64((val * PRIME64_2) & MASK64, 31) * PRIME64_1) & MASK64;
  v = ((acc ^ v) * PRIME64_1 + PRIME64_4) & MASK64;
  return v;
}

/** xxHash64 (seed 0) over the UTF-8 bytes of `input`. Matches System.IO.Hashing.XxHash64. */
export function xxHash64(input: string | Uint8Array): bigint {
  const data = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const len = data.length;
  let h: bigint;
  let i = 0;

  if (len >= 32) {
    let v1 = (PRIME64_1 + PRIME64_2) & MASK64;
    let v2 = PRIME64_2;
    let v3 = 0n;
    let v4 = (-PRIME64_1) & MASK64;
    const limit = len - 32;
    while (i <= limit) {
      v1 = (rotl64((v1 + readU64LE(data, i) * PRIME64_2) & MASK64, 31) * PRIME64_1) & MASK64;
      v2 = (rotl64((v2 + readU64LE(data, i + 8) * PRIME64_2) & MASK64, 31) * PRIME64_1) & MASK64;
      v3 = (rotl64((v3 + readU64LE(data, i + 16) * PRIME64_2) & MASK64, 31) * PRIME64_1) & MASK64;
      v4 = (rotl64((v4 + readU64LE(data, i + 24) * PRIME64_2) & MASK64, 31) * PRIME64_1) & MASK64;
      i += 32;
    }
    h = (rotl64(v1, 1) + rotl64(v2, 7) + rotl64(v3, 12) + rotl64(v4, 18)) & MASK64;
    h = mergeRound(h, v1);
    h = mergeRound(h, v2);
    h = mergeRound(h, v3);
    h = mergeRound(h, v4);
  } else {
    h = PRIME64_5;
  }

  h = (h + BigInt(len)) & MASK64;

  while (i + 8 <= len) {
    const k1 = (rotl64((readU64LE(data, i) * PRIME64_2) & MASK64, 31) * PRIME64_1) & MASK64;
    h = (rotl64(h ^ k1, 27) * PRIME64_1 + PRIME64_4) & MASK64;
    i += 8;
  }
  if (i + 4 <= len) {
    h = (rotl64(h ^ ((readU32LE(data, i) * PRIME64_1) & MASK64), 23) * PRIME64_2 + PRIME64_3) & MASK64;
    i += 4;
  }
  while (i < len) {
    h = (rotl64(h ^ ((BigInt(data[i]!) * PRIME64_5) & MASK64), 11) * PRIME64_1) & MASK64;
    i += 1;
  }

  h ^= h >> 33n;
  h = (h * PRIME64_2) & MASK64;
  h ^= h >> 29n;
  h = (h * PRIME64_3) & MASK64;
  h ^= h >> 32n;
  return h;
}

/**
 * v0.109+ deterministic string hash: XxHash64 of UTF-8 bytes, seed 0.
 * Used for run seeds and per-purpose stream seeds.
 */
export function getDeterministicHashCode(str: string): bigint {
  return xxHash64(str);
}

/**
 * Legacy 31-bit-style hash (pre-v0.109), only used for "old" prefixed seeds.
 * Ported verbatim (C# int arithmetic is 32-bit wrapping).
 */
export function getDeterministicHashCodeOld(str: string): number {
  let num = 352654597 | 0;
  let num2 = num;
  for (let i = 0; i < str.length; i += 2) {
    num = (((num << 5) + num) | 0) ^ str.charCodeAt(i);
    if (i === str.length - 1) break;
    num2 = (((num2 << 5) + num2) | 0) ^ str.charCodeAt(i + 1);
  }
  return (num + Math.imul(num2, 1566083941)) | 0;
}

function isAlnumCode(c: number): boolean {
  return (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
}

function isUpperCode(c: number): boolean {
  return c >= 65 && c <= 90;
}

/**
 * Equivalent of the game's regex replace `([A-Za-z0-9]|\G(?!^))([A-Z])` -> `$1_$2`.
 * The `\G(?!^)` branch lets a match start with an empty group 1 right where the previous match
 * ended (but never at position 0), which matters for runs of capitals ("ABC" -> "A_B_C").
 */
function insertCamelUnderscores(text: string): string {
  let out = '';
  let i = 0;
  let lastEnd = 0;
  while (i < text.length) {
    const c1 = text.charCodeAt(i);
    const nextIsUpper = i + 1 < text.length && isUpperCode(text.charCodeAt(i + 1));
    if (isAlnumCode(c1) && nextIsUpper) {
      out += text[i]! + '_' + text[i + 1]!;
      i += 2;
      lastEnd = i;
      continue;
    }
    if (i === lastEnd && i > 0 && isUpperCode(c1)) {
      out += '_' + text[i]!;
      i += 1;
      lastEnd = i;
      continue;
    }
    out += text[i]!;
    i += 1;
  }
  return out;
}

/** "CombatCardGeneration" -> "combat_card_generation" (game StringHelper.SnakeCase). */
export function snakeCase(txt: string): string {
  return insertCamelUnderscores(txt.trim()).toLowerCase();
}

/** Game StringHelper.Slugify: "StrikeRegent" -> "STRIKE_REGENT". */
export function slugify(txt: string): string {
  return insertCamelUnderscores(txt.trim())
    .toUpperCase()
    .replace(/\s+/g, '_')
    .replace(/[^A-Z0-9_]/g, '');
}
