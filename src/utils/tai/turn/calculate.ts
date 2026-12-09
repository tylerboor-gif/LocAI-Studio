// ── turn/calculate.ts (v6.8.8.8 session 1, D3) — arithmetic is LocAI's ──
// The deep brain's `calculate` tool hands LocAI an expression; LocAI works it out exactly here and hands the result back,
// so a sum is never the model's guess ("17 times 23, plus 9" was 399). A small parser, no `eval`, no Function: numbers,
// + − × ÷ (and * / x), parentheses, percent (a number followed by %, which is that number hundredths) and powers (^ or **).
// Anything else is refused: a letter, a name, an empty or unbalanced expression, a result that is not a finite number.
// Pure.

export interface Calculation { ok: true; expression: string; value: number; text: string }
export interface CalculationRefused { ok: false; expression: string; why: 'empty' | 'too-long' | 'not-arithmetic' | 'unbalanced' | 'divide-by-zero' | 'not-finite' | 'too-deep' }
export const CALCULATE_MAX_CHARS = 200;
const MAX_DEPTH = 32;

type Tok = { k: 'num'; v: number } | { k: 'op'; v: '+' | '-' | '*' | '/' | '^' | '%' | '(' | ')' };

/** The expression's tokens, or null when it holds anything that is not arithmetic. Pure. */
function tokens(src: string): Tok[] | null {
  const s = src.replace(/[−–—]/g, '-').replace(/[×✕✖·]/g, '*').replace(/[÷∕]/g, '/').replace(/\*\*/g, '^');
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i]!;
    if (/\s/.test(c)) { i++; continue; }
    // A number: digits with optional thousands commas (1,234) and one decimal point; or a leading point (.5).
    const num = /^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|^\.\d+/.exec(s.slice(i));
    if (num) { out.push({ k: 'num', v: Number(num[0].replace(/,/g, '')) }); i += num[0].length; continue; }
    if ('+-*/^%()'.includes(c)) { out.push({ k: 'op', v: c as Extract<Tok, { k: 'op' }>['v'] }); i++; continue; }
    // "x" between two operands is a times sign (17 x 23); anything else that is a letter is refused.
    if ((c === 'x' || c === 'X') && out.length && (out.at(-1)!.k === 'num' || out.at(-1)!.v === ')' || out.at(-1)!.v === '%')) { out.push({ k: 'op', v: '*' }); i++; continue; }
    return null;
  }
  return out;
}

class Refuse extends Error { readonly why: CalculationRefused['why']; constructor(why: CalculationRefused['why']) { super(why); this.why = why; } }

/** Grammar (lowest to highest): sum := product (('+'|'-') product)*; product := unary (('*'|'/') unary)*;
 *  unary := ('+'|'-') unary | power; power := postfix ('^' unary)?  (right-associative, binds tighter than a leading minus
 *  on its left: -2^2 = -4); postfix := atom '%'*; atom := number | '(' sum ')'. */
function evaluate(toks: Tok[]): number {
  let p = 0, depth = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => { const t = peek(); return !!t && t.k === 'op' && t.v === v; };
  const deeper = <T>(f: () => T): T => { if (++depth > MAX_DEPTH) throw new Refuse('too-deep'); try { return f(); } finally { depth--; } };
  const sum = (): number => deeper(() => {
    let v = product();
    while (isOp('+') || isOp('-')) { const op = (toks[p++] as { v: string }).v; const r = product(); v = op === '+' ? v + r : v - r; }
    return v;
  });
  const product = (): number => {
    let v = unary();
    while (isOp('*') || isOp('/')) {
      const op = (toks[p++] as { v: string }).v; const r = unary();
      if (op === '/' && r === 0) throw new Refuse('divide-by-zero');
      v = op === '*' ? v * r : v / r;
    }
    return v;
  };
  const unary = (): number => deeper(() => {
    if (isOp('-')) { p++; return -unary(); }
    if (isOp('+')) { p++; return unary(); }
    return power();
  });
  const power = (): number => {
    const base = postfix();
    if (isOp('^')) { p++; return base ** unary(); }
    return base;
  };
  const postfix = (): number => {
    let v = atom();
    while (isOp('%')) { p++; v = v / 100; }
    return v;
  };
  const atom = (): number => {
    const t = peek();
    if (!t) throw new Refuse('not-arithmetic');
    if (t.k === 'num') { p++; return t.v; }
    if (t.v === '(') {
      p++; const v = sum();
      if (!isOp(')')) throw new Refuse('unbalanced');
      p++; return v;
    }
    throw new Refuse(t.v === ')' ? 'unbalanced' : 'not-arithmetic');
  };
  const v = sum();
  if (p !== toks.length) throw new Refuse(isOp(')') ? 'unbalanced' : 'not-arithmetic');
  return v;
}

/** A result as words a person reads: whole numbers as they are, others to at most ten decimal places, no trailing zeros. Pure. */
export function numberText(v: number): string {
  if (Object.is(v, -0)) return '0';
  if (Number.isInteger(v) && Math.abs(v) < 1e21) return String(v);
  const t = v.toFixed(10).replace(/0+$/, '').replace(/\.$/, '');
  return t === '-0' ? '0' : t;
}

/** Work out an arithmetic expression exactly as written, or say why not. Never throws. Pure. */
export function calculate(expression: unknown): Calculation | CalculationRefused {
  const e = typeof expression === 'string' ? expression.replace(/\s+/g, ' ').trim() : '';
  if (!e) return { ok: false, expression: '', why: 'empty' };
  if (e.length > CALCULATE_MAX_CHARS) return { ok: false, expression: e.slice(0, CALCULATE_MAX_CHARS), why: 'too-long' };
  // A trailing "=" or "= ?" the model may add is not part of the sum.
  const body = e.replace(/\s*=\s*\??\s*$/, '');
  const toks = tokens(body);
  if (!toks || !toks.length) return { ok: false, expression: e, why: 'not-arithmetic' };
  try {
    const value = evaluate(toks);
    if (!Number.isFinite(value)) return { ok: false, expression: e, why: 'not-finite' };
    // Ten significant decimal places hide binary noise (0.1 + 0.2 is 0.3).
    const clean = Math.abs(value) < 1e15 ? Math.round(value * 1e10) / 1e10 : value;
    return { ok: true, expression: e, value: clean, text: numberText(clean) };
  } catch (err) {
    if (err instanceof Refuse) return { ok: false, expression: e, why: err.why };
    return { ok: false, expression: e, why: 'not-arithmetic' };
  }
}
