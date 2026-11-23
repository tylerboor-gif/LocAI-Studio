// ── browser/webTables.ts (v6.8.8 Gate A, item 2) — a page's table reaches a model as one sentence per row ──────────────
//
// Cause (Ty's Mac, "What time do the Pittsburgh Steelers play today?"): the answer was right (1:00 PM ET at the Eagles)
// and then added an invented "double-header… Ravens vs. Panthers". The page reader (scripts/tai-native/Browser/page/
// extract.js) put a new line after each table ROW but nothing between CELLS, so a schedule reached the model as runs of
// cells with no header names ("Week 12Philadelphia EaglesSun 11/221:00 PM"), and a small model joined one row's teams
// to another row's time. Now each row is one plain sentence that names every cell by its column's header, so a row
// carries its own team and cannot be merged with the next:
//
//   "Week 12: opponent Philadelphia Eagles; date Sunday, November 22; time 1:00 PM ET."
//
// With a caption, the caption leads each row (a row quoted alone in a passage keeps what table it came from). A table
// without headers gets positional wording ("Column 1 is …; column 2 is …"): no header name is invented. Empty cells are
// left out. The page reader (extract.js, a page script that cannot import this file) applies the same rule; a test
// runs both on the same tables and requires the same sentences (tests/live-session/v688-gate-a-web-tables.ts).
//
// numbersIn / everyNumberIn: a check that a value a model gave (a time, a price) is in the passage it cites. Pure.

export interface WebTable { caption?: string; headers: readonly string[]; rows: readonly (readonly string[])[] }

const clean = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim();
/** A header inside a sentence: "Opponent" → "opponent"; an acronym stays ("TV", "AFC North"). */
const inner = (h: string) => /^[A-Z][a-z]/.test(h) ? h[0].toLowerCase() + h.slice(1) : h;
const upper = (s: string) => s ? s[0].toUpperCase() + s.slice(1) : s;

/** One plain sentence for one row, each cell with its header's name. Empty string for a row with no text. */
export function rowSentence(headers: readonly string[], row: readonly string[], caption?: string): string {
  const heads = headers.map(clean), named = heads.some(Boolean);
  const cells = row.map(clean);
  const parts: Array<{ label: string; value: string }> = [];
  cells.forEach((value, i) => { if (value) parts.push({ label: named && heads[i] ? heads[i] : `column ${i + 1}`, value }); });
  if (!parts.length) return '';
  const cap = clean(caption).replace(/[\s.:;,]+$/, '');
  let body: string;
  if (named) {
    const [lead, ...rest] = parts;
    body = `${cap ? inner(lead.label) : lead.label} ${lead.value}${rest.length ? `: ${rest.map(p => `${inner(p.label)} ${p.value}`).join('; ')}` : ''}`;
  } else {
    body = parts.map(p => `${p.label} is ${p.value}`).join('; ');
  }
  const sentence = cap ? `${cap}, ${body}` : upper(body);
  return /[.!?]$/.test(sentence) ? sentence : `${sentence}.`;
}

/** Every row of a table as a sentence, in order (rows with no text are left out). */
export function tableToSentences(t: WebTable): string[] {
  return t.rows.map(r => rowSentence(t.headers, r, t.caption)).filter(Boolean);
}

/* Numbers, normalised so the same amount written two ways compares equal:
     · currency signs and thousands separators go: "$1,250.00" → "1250", "€3,000" → "3000";
     · a fraction's trailing zeros go: "2.50" → "2.5", "10.00" → "10"; ".5" → "0.5";
     · a K, M or B written against the number multiplies it: "128K" → "128000", "1.5M" → "1500000", "3B" → "3000000000";
     · a clock time is one token, hour without a leading zero: "01:00" → "1:00", "13:05" → "13:05";
     · a sign, a percent sign and an ordinal ending are not part of the number: "-4" → "4", "15%" → "15", "22nd" → "22";
     · digits joined by "/" or "-" are separate numbers: "11/22" → "11", "22"; "2025-26" → "2025", "26";
     · digits written against a letter before them are a name, not a number: "W1", "Q3", "H2O" have none.
   Numbers written as words ("three") are not read. */
const NUMBER = /(?<![A-Za-z\d])(\d{1,2}:\d{2})(?!\d)|(?<![A-Za-z\d])(\d{1,3}(?:,\d{3})+|\d+)?(\.\d+)?([kKmMbB](?![a-zA-Z]))?/g;
const SCALE: Record<string, number> = { k: 3, m: 6, b: 9 };
function normalise(intPart: string, frac: string, suffix: string): string {
  let digits = intPart.replace(/,/g, '') || '0';
  let fraction = frac ? frac.slice(1) : '';
  const shift = suffix ? SCALE[suffix.toLowerCase()] : 0;
  if (shift) { const moved = fraction.padEnd(shift, '0'); digits += moved.slice(0, shift); fraction = moved.slice(shift); }
  digits = digits.replace(/^0+(?=\d)/, '');
  fraction = fraction.replace(/0+$/, '');
  return fraction ? `${digits}.${fraction}` : digits;
}

/** The numbers in a text, normalised (see above), in order. */
export function numbersIn(text: string): string[] {
  const out: string[] = [];
  for (const m of String(text ?? '').matchAll(NUMBER)) {
    if (m[1]) { out.push(m[1].replace(/^0(?=\d)/, '')); continue; }
    if (!m[2] && !m[3]) continue;
    if (m[3] && !m[2] && /\d$/.test(String(text).slice(0, m.index))) continue;   // the ".5" of "2.5" was read with it
    out.push(normalise(m[2] ?? '', m[3] ?? '', m[4] ?? ''));
  }
  return out;
}

/** True when every number in `value` occurs in `passageText` under the same normalisation (a value with no number: true). */
export function everyNumberIn(value: string, passageText: string): boolean {
  const have = new Set(numbersIn(passageText));
  return numbersIn(value).every(n => have.has(n));
}
