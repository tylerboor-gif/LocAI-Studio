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
/** How much of the page's text the reader is given (Apple on device has a small window). */
export const READER_MAX_CHARS = 6000;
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

/**
 * Read one page. `text` is the page's readable text (LocAI Browser's extract). `decide(prompt, instructions, schema,
 * signal)` → { values } | null is Apple on device. Returns { ok: true, terms, shown, notShown, dropped, confirmation,
 * asksForPayment } or { ok: false, code }. `dropped` names the terms the model gave that are not on the page as written.
 */
export async function readPage({ text, decide, signal = null, maxChars = READER_MAX_CHARS }) {
  const body = String(text ?? '').slice(0, maxChars);
  if (!body.trim()) return { ok: false, code: 'page-empty' };
  if (typeof decide !== 'function') return { ok: false, code: 'reader-unavailable' };
  let v = null;
  try { v = (await decide(`The page's text:\n${body}`, TERMS_INSTRUCTIONS, TERMS_SCHEMA, signal))?.values ?? null; } catch { v = null; }
  if (!v || typeof v !== 'object') return { ok: false, code: 'reader-unavailable' };
  const terms = {}, shown = [], notShown = [], dropped = [];
  for (const k of TERM_KEYS) {
    const said = squash(v[k]), kept = asWritten(said, body);
    if (kept) { terms[k] = kept; shown.push(k); } else { terms[k] = NOT_SHOWN; notShown.push(k); if (said) dropped.push(k); }
  }
  return { ok: true, terms, shown, notShown, dropped, confirmation: asWritten(v.confirmation, body), asksForPayment: v.asks_for_payment === true };
}

/** The page shows terms worth a card: a total as written. Pure. */
export const showsTerms = (r) => !!r?.ok && r.terms.total !== NOT_SHOWN;
