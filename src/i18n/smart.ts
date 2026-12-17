/**
 * Minimal interpreter for the official localization text markup.
 *
 * Official strings use BBCode-like colour tags (`[gold]…[/gold]`, `[blue]`, `[green]`,
 * `[red]`, `[purple]`) and SmartFormat-style placeholders with nested braces, e.g.
 *
 *   "Deal {Damage:diff()} damage.\nDraw {Cards:diff()} {Cards:plural:card|cards}."
 *   "{IfUpgraded:show:ALL cards|a card}"
 *   "{Amount:cond:<0?Decreases|Increases} attack damage by [blue]{Amount:abs()}[/blue]."
 *
 * `formatOfficial` returns the rendered plain text, or `null` when the template uses a
 * variable or formatter we do not know (callers then fall back to their own text).
 */

class Unresolved extends Error {}

const BB_TAG = /\[\/?(?:gold|blue|green|purple|red|orange|aqua|rainbow|sine|jitter|b|i|u|s|center|speed|wave|shake|pulse)\]/gi;

export function stripMarkup(s: string): string {
  return s.replace(BB_TAG, '');
}

const FORMATTERS = new Set([
  'diff',
  'inverseDiff',
  'abs',
  'percentMore',
  'percentLess',
  'energyIcons',
  'energyPrefix',
  'plural',
  'cond',
  'show',
]);

export interface FormatOptions {
  /** BCP-47-ish locale code (ours: en, zh-CN, ru, pl …) used for plural rules. */
  locale?: string;
  /** How to render `\n` in the template: as a space (inline text) or a newline. */
  newline?: ' ' | '\n';
}

export type FormatCtx = Record<string, unknown>;

export function formatOfficial(template: string, ctx: FormatCtx, opts: FormatOptions = {}): string | null {
  try {
    let out = evalTemplate(template, ctx, undefined, opts);
    out = stripMarkup(out);
    out = out.replace(/[ \t]*\n[ \t]*/g, opts.newline === '\n' ? '\n' : ' ');
    out = out.replace(/[ \t]{2,}/g, ' ');
    if (opts.newline !== '\n') out = out.trim();
    return out;
  } catch (e) {
    if (e instanceof Unresolved) return null;
    throw e;
  }
}

function evalTemplate(tpl: string, ctx: FormatCtx, self: unknown, opts: FormatOptions): string {
  let out = '';
  let i = 0;
  while (i < tpl.length) {
    const ch = tpl[i]!;
    if (ch === '{') {
      // find the matching closing brace (placeholders may nest braces)
      let depth = 0;
      let j = i;
      for (; j < tpl.length; j++) {
        if (tpl[j] === '{') depth++;
        else if (tpl[j] === '}') {
          depth--;
          if (depth === 0) break;
        }
      }
      if (j >= tpl.length) throw new Unresolved('unbalanced "{"');
      const inner = tpl.slice(i + 1, j);
      out += evalPlaceholder(inner, ctx, self, opts);
      i = j + 1;
    } else if (ch === '}') {
      throw new Unresolved('unbalanced "}"');
    } else {
      out += ch;
      i++;
    }
  }
  return out;
}

function evalPlaceholder(inner: string, ctx: FormatCtx, self: unknown, opts: FormatOptions): string {
  if (inner === '') {
    // `{}` inside a conditional body refers to the value being tested
    if (self === undefined) throw new Unresolved('empty placeholder');
    return String(self);
  }
  const colon = inner.indexOf(':');
  const varName = (colon < 0 ? inner : inner.slice(0, colon)).trim();
  let val: unknown;
  if (varName === '') {
    // `{:formatter}` inside a plural/cond/show body refers to the value being tested.
    if (self === undefined) throw new Unresolved('empty placeholder variable');
    val = self;
  } else {
    // SmartFormat object members like `{StarterRelic.StringValue}` resolve against the bare
    // variable name (the caller supplies the string directly).
    const lookupName = varName.endsWith('.StringValue') ? varName.slice(0, -'.StringValue'.length) : varName;
    if (!/^[A-Za-z_][A-Za-z0-9_.]*$/.test(varName)) throw new Unresolved(`bad variable "${varName}"`);
    if (!(lookupName in ctx)) throw new Unresolved(`unknown variable "${varName}"`);
    val = ctx[lookupName];
  }
  let rest = colon < 0 ? '' : inner.slice(colon);
  // `{Var:truthy|falsy}` (no formatter name) is a shorthand conditional, e.g.
  // `{InCombat://n(Deals {CalculatedDamage:diff()} damage)|}`.
  if (rest.startsWith(':') && !hasKnownFormatter(rest)) {
    const body = rest.slice(1);
    // A shorthand conditional always carries the `true|false` separator; anything else is
    // an unknown formatter and must trigger the caller's fallback text.
    if (!body.includes('|')) throw new Unresolved(`unknown formatter in "${inner}"`);
    return evalShow(body, val, ctx, opts);
  }
  let i = 0;
  while (i < rest.length) {
    const m = /^:([A-Za-z][A-Za-z0-9]*)/.exec(rest.slice(i));
    if (!m) throw new Unresolved(`bad formatter syntax in "{${inner}}"`);
    const name = m[1]!;
    if (!FORMATTERS.has(name)) throw new Unresolved(`unknown formatter "${name}"`);
    i += m[0].length;
    let arg: string | undefined;
    if (rest[i] === '(') {
      const close = rest.indexOf(')', i);
      if (close < 0) throw new Unresolved('unclosed "("');
      arg = rest.slice(i + 1, close);
      i = close + 1;
    }
    if (name === 'plural' || name === 'cond' || name === 'show') {
      if (rest[i] !== ':') throw new Unresolved(`formatter "${name}" expects a body`);
      i++;
      const start = i;
      let end = rest.length;
      let depth = 0;
      for (let j = i; j < rest.length; j++) {
        const c = rest[j]!;
        if (c === '{' || c === '(') depth++;
        else if (c === '}' || c === ')') depth--;
        else if (c === ':' && depth === 0) {
          // a following `:formatter` starts the next formatter in the chain
          const mm = /^:([A-Za-z][A-Za-z0-9]*)(?=[:(]|$)/.exec(rest.slice(j));
          if (mm && FORMATTERS.has(mm[1]!)) {
            end = j;
            break;
          }
        }
      }
      const body = rest.slice(start, end);
      i = end;
      val = applyBodyFormatter(name, arg, body, val, ctx, opts);
    } else {
      val = applySimple(name, arg, val);
    }
  }
  return String(val);
}

/** Whether `rest` (starting with ':') begins with `:formatterName` we know. */
function hasKnownFormatter(rest: string): boolean {
  const m = /^:([A-Za-z_][A-Za-z0-9_]*)/.exec(rest);
  if (!m) return false;
  if (FORMATTERS.has(m[1]!)) return true;
  // a formatter body itself may contain letters only — require ':' or '(' after the name
  // when the token is not a known formatter it is a shorthand conditional body
  return false;
}

function evalShow(body: string, val: unknown, ctx: FormatCtx, opts: FormatOptions): string {
  const parts = splitTop(body, '|');
  const chosen = truthy(val) ? parts[0] ?? '' : parts[1] ?? '';
  return chosen === '' ? '' : evalTemplate(chosen, ctx, val, opts);
}

function applySimple(name: string, arg: string | undefined, val: unknown): unknown {
  switch (name) {
    case 'diff':
    case 'inverseDiff':
      return val;
    case 'energyPrefix':
      return val;
    case 'abs': {
      const n = Number(val);
      if (!Number.isFinite(n)) throw new Unresolved('abs() on non-number');
      return Math.abs(n);
    }
    case 'percentMore':
    case 'percentLess': {
      const n = Number(val);
      if (!Number.isFinite(n)) throw new Unresolved(`${name}() on non-number`);
      return Math.round(n * 100);
    }
    case 'energyIcons': {
      const n = arg !== undefined && arg !== '' ? Number(arg) : Number(val);
      if (!Number.isFinite(n) || n <= 0) return '';
      return '⚡'.repeat(Math.min(10, Math.round(n)));
    }
    default:
      throw new Unresolved(`unknown formatter "${name}"`);
  }
}

function applyBodyFormatter(
  name: string,
  arg: string | undefined,
  body: string,
  val: unknown,
  ctx: FormatCtx,
  opts: FormatOptions,
): unknown {
  switch (name) {
    case 'show':
      return evalShow(body, val, ctx, opts);
    case 'plural': {
      const forms = splitTop(body, '|');
      const n = Number(val);
      if (!Number.isFinite(n)) throw new Unresolved('plural on non-number');
      const chosen = forms[selectPlural(n, forms.length, arg || opts.locale || 'en')] ?? '';
      return chosen === '' ? '' : evalTemplate(chosen, ctx, val, opts);
    }
    case 'cond': {
      const n = Number(val);
      const clauses = splitTop(body, '|');
      let chosen: string | null = null;
      for (let ci = 0; ci < clauses.length; ci++) {
        const clause = clauses[ci]!;
        const q = topLevelIndexOf(clause, '?');
        if (q >= 0) {
          if (!Number.isFinite(n)) throw new Unresolved('numeric condition on non-number');
          const test = clause.slice(0, q).trim();
          if (testCond(test, n)) {
            chosen = clause.slice(q + 1);
            break;
          }
          continue;
        }
        // No `test?` prefix: `cond:A|B` picks A when the value is truthy, B otherwise.
        // A trailing bare clause also acts as the fallback branch for numeric tests.
        if (truthy(val) || ci === clauses.length - 1) {
          chosen = clause;
          break;
        }
      }
      if (chosen === null || chosen === '') return '';
      return evalTemplate(chosen, ctx, val, opts);
    }
    default:
      throw new Unresolved(`unknown formatter "${name}"`);
  }
}

function truthy(v: unknown): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (typeof v === 'string') return v !== '' && v !== 'false' && v !== '0';
  return !!v;
}

function testCond(test: string, n: number): boolean {
  const m = /^(<=|>=|==|!=|<|>)\s*(-?\d+(?:\.\d+)?)$/.exec(test);
  if (!m) throw new Unresolved(`bad condition "${test}"`);
  const rhs = Number(m[2]);
  switch (m[1]) {
    case '<':
      return n < rhs;
    case '<=':
      return n <= rhs;
    case '>':
      return n > rhs;
    case '>=':
      return n >= rhs;
    case '==':
      return n === rhs;
    case '!=':
      return n !== rhs;
    default:
      return false;
  }
}

/** Split on `sep` only at brace/paren depth 0. */
function splitTop(s: string, sep: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (c === '{' || c === '(') depth++;
    else if (c === '}' || c === ')') depth--;
    if (c === sep && depth === 0) {
      parts.push(cur);
      cur = '';
    } else {
      cur += c;
    }
  }
  parts.push(cur);
  return parts;
}

function topLevelIndexOf(s: string, ch: string): number {
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (c === '{' || c === '(') depth++;
    else if (c === '}' || c === ')') depth--;
    else if (c === ch && depth === 0) return i;
  }
  return -1;
}

/** Choose a plural form: 1 form (invariant), 2 forms (singular/plural) or 3 forms (Slavic). */
export function selectPlural(n: number, count: number, locale: string): number {
  if (count <= 1) return 0;
  if (count === 2) return n === 1 ? 0 : 1;
  const lang = locale.toLowerCase().split(/[-_]/)[0];
  if (lang === 'ru' || lang === 'pl') {
    const n10 = Math.abs(n) % 10;
    const n100 = Math.abs(n) % 100;
    if (n10 === 1 && n100 !== 11) return 0;
    if (n10 >= 2 && n10 <= 4 && !(n100 >= 12 && n100 <= 14)) return 1;
    return 2;
  }
  return n === 1 ? 0 : Math.min(1, count - 1);
}
