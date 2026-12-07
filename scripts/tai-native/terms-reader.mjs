// ── scripts/tai-native/terms-reader.mjs (v6.8.8.6 session 6, H3 and H6) — one reader of a booking page, for any site ──
//
// She reads the terms from a page she has never seen. Apple on device fills the terms (lot, in, out, vehicle, price,
// fees, total, cancelling), the confirmation and whether the page asks for payment, from the page's own text, as a typed
// answer. The host keeps a value only when it appears on the page as written (whitespace aside); a term the page does
// not show, or one the model wrote in its own words, is "not shown": never guessed, never worked out. The practice
// site's own layout reader is gone: the practice site is read by this reader too, so practice measures the reader she
// will use on a real page. Pure apart from `decide` (the launcher's Apple on-device typed call).

/** The terms, in the card's order. */
export const TERM_KEYS = Object.freeze(['lot', 'in', 'out', 'vehicle', 'price', 'fees', 'total', 'cancelling']);
/** Their titles on the card, and the labels the practice site writes its terms with. */
export const TERM_LABELS = Object.freeze({ lot: 'Lot', in: 'In', out: 'Out', vehicle: 'Vehicle', price: 'Price', fees: 'Fees', total: 'Total', cancelling: 'Cancelling' });
/** A term the page does not show. */
export const NOT_SHOWN = 'not shown';
/** How much of the page's text the reader is given at once (Apple on device has a small window). */
export const READER_MAX_CHARS = 6000;
/* v6.8.8.6 session 6B (E6): a longer page is read in parts of at most READER_MAX_CHARS, cut at a line end where there is
   one, each overlapping the one before by READER_OVERLAP_CHARS so a term on the cut is whole in one of them. At most
   READER_MAX_PARTS calls; a page longer than that keeps its first parts and always its last, where a total or the
   cancelling terms usually sit. Reading stops once every term is found. */
export const READER_OVERLAP_CHARS = 300;
export const READER_MAX_PARTS = 4;
/** The longest value kept for one term. */
export const TERM_MAX_CHARS = 160;

export const TERMS_INSTRUCTIONS = 'You read one page of a booking website for Ty. Copy each term exactly as the page writes it, word for word. Leave a field empty when the page does not show that term. Never work out, convert, add up or guess a value.';
export const TERMS_SCHEMA = Object.freeze({ name: 'BookingPage', fields: Object.freeze([
  { name: 'lot', kind: 'string', description: 'The parking lot or product being booked, as the page names it.' },
  { name: 'in', kind: 'string', description: 'When the car goes in: the entry or drop-off date and time, as the page writes it.' },
  { name: 'out', kind: 'string', description: 'When the car comes out: the exit or pick-up date and time, as the page writes it.' },
  { name: 'vehicle', kind: 'string', description: 'The licence plate or vehicle the booking is for, as the page writes it.' },
  { name: 'price', kind: 'string', description: 'The price before fees, as the page writes it.' },
  { name: 'fees', kind: 'string', description: 'Fees or taxes added to the price, as the page writes them.' },
  { name: 'total', kind: 'string', description: 'The total to pay, as the page writes it.' },
  { name: 'cancelling', kind: 'string', description: 'What the page says about cancelling, as written.' },
  { name: 'confirmation', kind: 'string', description: 'A booking confirmation or reference number the page shows, as written; empty if none.' },
  { name: 'asks_for_payment', kind: 'boolean', description: 'True if this page asks for card or payment details.' },
]) });

const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
/** The value as the page writes it, or null: non-empty, short, and found in the page's text (whitespace collapsed). Pure. */
export function asWritten(value, pageText) {
  const v = squash(value);
  if (!v || v.length > TERM_MAX_CHARS) return null;
  return squash(pageText).includes(v) ? v : null;
}

/** The page's text cut into parts of at most `max` characters, at a line end (else a space) past the part's middle,
 *  each starting `overlap` characters before the last one ended. Pure. */
export function pageParts(text, max = READER_MAX_CHARS, overlap = READER_OVERLAP_CHARS) {
  const t = String(text ?? ''), parts = [];
  if (t.length <= max) return [t];
  for (let at = 0; at < t.length;) {
    let end = Math.min(t.length, at + max);
    if (end < t.length) {
      // A line end past the part's middle, else a space past it (a page with no line ends), else the hard cut.
      const piece = t.slice(at, end), nl = piece.lastIndexOf('\n'), cut = nl > max / 2 ? nl : piece.lastIndexOf(' ');
      if (cut > max / 2) end = at + cut + 1;
    }
    parts.push(t.slice(at, end));
    if (end >= t.length) break;
    at = Math.max(at + 1, end - overlap);
  }
  return parts;
}

/**
 * Read one page. `text` is the page's readable text (LocAI Browser's extract). `decide(prompt, instructions, schema,
 * signal)` → { values } | null is Apple on device. Returns { ok: true, terms, shown, notShown, dropped, confirmation,
 * asksForPayment, parts, partsRead } or { ok: false, code }. `dropped` names the terms the model gave that are on the page
 * as written in none of the parts read. Each value is checked against the part it was read from; the first part (in page
 * order) that shows a term as written gives it. E6: a page longer than `maxChars` is read in parts (pageParts).
 */
export async function readPage({ text, decide, signal = null, maxChars = READER_MAX_CHARS, maxParts = READER_MAX_PARTS }) {
  const whole = String(text ?? '');
  if (!whole.trim()) return { ok: false, code: 'page-empty' };
  if (typeof decide !== 'function') return { ok: false, code: 'reader-unavailable' };
  const all = pageParts(whole, maxChars), parts = all.length > maxParts ? [...all.slice(0, maxParts - 1), all[all.length - 1]] : all;
  const found = {}, said = new Set();
  let confirmation = null, asksForPayment = false, read = 0;
  for (const [i, body] of parts.entries()) {
    if (!body.trim()) continue;
    let v = null;
    const where = parts.length > 1 ? ` (part ${i + 1} of ${parts.length})` : '';
    try { v = (await decide(`The page's text${where}:\n${body}`, TERMS_INSTRUCTIONS, TERMS_SCHEMA, signal))?.values ?? null; } catch { v = null; }
    if (!v || typeof v !== 'object') continue;
    read++;
    for (const k of TERM_KEYS) {
      const w = squash(v[k]);
      if (w) said.add(k);
      if (found[k]) continue;
      const kept = asWritten(w, body);
      if (kept) found[k] = kept;
    }
    confirmation ??= asWritten(v.confirmation, body);
    asksForPayment ||= v.asks_for_payment === true;
    if (TERM_KEYS.every((k) => found[k])) break;
  }
  if (!read) return { ok: false, code: 'reader-unavailable' };
  const terms = {}, shown = [], notShown = [], dropped = [];
  for (const k of TERM_KEYS) {
    if (found[k]) { terms[k] = found[k]; shown.push(k); } else { terms[k] = NOT_SHOWN; notShown.push(k); if (said.has(k)) dropped.push(k); }
  }
  return { ok: true, terms, shown, notShown, dropped, confirmation, asksForPayment, parts: all.length, partsRead: read };
}

/** The page shows terms worth a card: a total as written. Pure. */
export const showsTerms = (r) => !!r?.ok && r.terms.total !== NOT_SHOWN;
