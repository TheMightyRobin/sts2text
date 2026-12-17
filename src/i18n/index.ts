/**
 * i18n runtime. 16 locales mirroring Slay the Spire 2's official languages:
 * English, Simplified Chinese, Traditional Chinese, French, Italian, German,
 * Spanish (Castilian), Spanish (Latin American), Japanese, Korean, Polish,
 * Portuguese (Brazil), Russian, Thai, Turkish, Indonesian.
 *
 * Two layers are merged per locale:
 *   1. `locales/*.ts`  — this project's own UI / shell strings (CLI commands, help, logs).
 *   2. `official/*.json` — official game text for content names (cards, powers, relics,
 *      potions, monsters, encounters, keywords), extracted from the player's own game
 *      install by tools/extract-official-loc.mjs. Official content wins over layer 1;
 *      card/power/relic/potion descriptions are resolved with placeholder values in
 *      describe.ts (see smart.ts for the markup interpreter).
 *
 * `en` is the complete base dictionary. Missing keys fall back to English, then the key.
 */

import en from './locales/en';
import fr from './locales/fr';
import it from './locales/it';
import de from './locales/de';
import esES from './locales/es-ES';
import ja from './locales/ja';
import ko from './locales/ko';
import pl from './locales/pl';
import ptBR from './locales/pt-BR';
import ru from './locales/ru';
import zhCN from './locales/zh-CN';
import zhTW from './locales/zh-TW';
import es419 from './locales/es-419';
import th from './locales/th';
import tr from './locales/tr';
import id from './locales/id';
import { contentOverlay } from './official';

export interface LocaleInfo {
  code: string;
  /** Native display name. */
  name: string;
  /** English name. */
  english: string;
}

export const LOCALES: LocaleInfo[] = [
  { code: 'en', name: 'English', english: 'English' },
  { code: 'zh-CN', name: '简体中文', english: 'Simplified Chinese' },
  { code: 'zh-TW', name: '繁體中文', english: 'Traditional Chinese' },
  { code: 'fr', name: 'Français', english: 'French' },
  { code: 'it', name: 'Italiano', english: 'Italian' },
  { code: 'de', name: 'Deutsch', english: 'German' },
  { code: 'es-ES', name: 'Español (España)', english: 'Spanish (Castilian)' },
  { code: 'es-419', name: 'Español (Latinoamérica)', english: 'Spanish (Latin America)' },
  { code: 'ja', name: '日本語', english: 'Japanese' },
  { code: 'ko', name: '한국어', english: 'Korean' },
  { code: 'pl', name: 'Polski', english: 'Polish' },
  { code: 'pt-BR', name: 'Português (Brasil)', english: 'Portuguese (Brazil)' },
  { code: 'ru', name: 'Русский', english: 'Russian' },
  { code: 'th', name: 'ไทย', english: 'Thai' },
  { code: 'tr', name: 'Türkçe', english: 'Turkish' },
  { code: 'id', name: 'Bahasa Indonesia', english: 'Indonesian' },
];

export type MessageKey = keyof typeof en;
type Dict = Record<string, string>;

const UI_DICTS: Record<string, Partial<Dict>> = {
  en,
  'zh-CN': zhCN,
  'zh-TW': zhTW,
  fr,
  it,
  de,
  'es-ES': esES,
  'es-419': es419,
  ja,
  ko,
  pl,
  'pt-BR': ptBR,
  ru,
  th,
  tr,
  id,
};

/** UI strings + official content names, merged per locale. */
const DICTS: Record<string, Dict> = {};
for (const l of LOCALES) {
  DICTS[l.code] = { ...(UI_DICTS[l.code] ?? {}), ...contentOverlay(l.code) } as Dict;
}

const STORAGE_KEY = 'sts2text.locale';
let current = 'en';

export function normalizeLocale(code: string | null | undefined): string | null {
  if (!code) return null;
  const c = code.trim();
  const exact = LOCALES.find((l) => l.code.toLowerCase() === c.toLowerCase());
  if (exact) return exact.code;
  const lower = c.toLowerCase();
  if (lower === 'zh-tw' || lower === 'zh-hant' || lower === 'zh-hk' || lower === 'zh-mo' || lower === 'tw') return 'zh-TW';
  if (lower === 'zh' || lower === 'zh-cn' || lower === 'zh-hans' || lower === 'cn') return 'zh-CN';
  if (lower.startsWith('es-419') || lower.startsWith('es-mx') || lower.startsWith('es-ar') || lower === 'latam') return 'es-419';
  if (lower.startsWith('es')) return 'es-ES';
  if (lower.startsWith('pt')) return 'pt-BR';
  if (lower === 'in' || lower === 'ind' || lower.startsWith('id')) return 'id';
  const base = lower.split(/[-_]/)[0]!;
  const byBase = LOCALES.find((l) => l.code.toLowerCase().split('-')[0] === base);
  return byBase ? byBase.code : null;
}

export function setLocale(code: string): boolean {
  const norm = normalizeLocale(code);
  if (!norm) return false;
  current = norm;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, current);
    if (typeof document !== 'undefined') document.documentElement.lang = current;
  } catch {
    /* storage may be unavailable (private mode / node) */
  }
  return true;
}

export function getLocale(): string {
  return current;
}

export function initLocale(): string {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = normalizeLocale(localStorage.getItem(STORAGE_KEY));
      if (saved) current = saved;
    }
  } catch {
    /* ignore */
  }
  return current;
}

/** Translate a key with `{name}` parameter interpolation. Falls back to English, then the key itself. */
export function t(key: string, params?: Record<string, string | number>): string {
  const dict = DICTS[current];
  let s = dict?.[key] ?? DICTS.en?.[key] ?? key;
  if (params) {
    s = s.replace(/\{(\w+)\}/g, (_m, name: string) => (name in params ? String(params[name]) : `{${name}}`));
  }
  return s;
}

/** Raw dictionary lookup for a specific locale (no English fallback); undefined when absent. */
export function uiDictGet(locale: string, key: string): string | undefined {
  return DICTS[locale]?.[key];
}

/** Whether a key has a real translation in the current locale (not just English fallback). */
export function hasTranslation(key: string): boolean {
  return DICTS[current]?.[key] !== undefined;
}

export function localeName(code = current): string {
  return LOCALES.find((l) => l.code === code)?.name ?? code;
}
