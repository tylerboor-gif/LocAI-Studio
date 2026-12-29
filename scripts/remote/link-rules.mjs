// ── scripts/remote/link-rules.mjs (v6.8.8.13 session 4, Gate A3) — what a phone may change, spend and approve, as rules ──
//
// Pure rules the launcher applies to a paired device, whatever the device or a model says of itself.
import { canonicalJson } from './tia-link-protocol.mjs';

/* ── A3.3: a phone tightens, never loosens ──
   Every switch of Abilities (src/utils/tai/capabilities/controls.ts) means "she may" when it is on, so off is always tighter; Zero-egress
   is the other way round. The ids are that file's own; a kind not named here is refused, so a new kind of switch is Mac-only until someone
   says what tighter means for it. */
export const SWITCH_KINDS = Object.freeze(['cap', 'own', 'cloud', 'realtime', 'paid', 'browser', 'see', 'hands', 'pref', 'mic', 'desk', 'master']);
const SWITCH = new RegExp(`^(${SWITCH_KINDS.join('|')}):[A-Za-z0-9_.-]{1,100}$`);
const wholeCents = (n) => Math.round(n * 100) / 100;
const LOOSER = Object.freeze({ ok: false, code: 'mac-only-loosen', reason: 'That would let more happen, so it is done at your Mac.' });
/** v6.9 S1 (C2): what a phone may find of his Shelf beyond documents by name. The launcher keeps both (scripts/tai-store/shelf.mjs); off until he turns one on at the Mac. */
export const SHELF_SWITCHES = Object.freeze({ 'shelf:pictures': Object.freeze({ key: 'pictures', label: 'Shelf pictures on your phone' }), 'shelf:spotlight': Object.freeze({ key: 'spotlight', label: 'Search approved folders with Spotlight' }) });
export const SHELF_GROUP = 'Files on your phone';
/** May a phone make this change, and who does it? `capUsd`: the daily limit now (0: none). Pure. */
export function classifyControl(control, value, { capUsd = 0 } = {}) {
  const no = (code, reason) => ({ ok: false, code, reason });
  if (control === 'phone-spend-cap') {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return no('invalid', 'A limit is an amount in dollars.');
    // Judged as the amount that will be kept: a hair above nothing would round to 0, and 0 is no limit at all.
    const usd = wholeCents(value);
    if (value > 0 && usd === 0) return no('invalid', 'A limit is at least one cent.');
    if (usd === capUsd) return { ok: true, by: 'launcher', control, value: usd };
    return usd > 0 && (capUsd === 0 || usd < capUsd) ? { ok: true, by: 'launcher', control, value: usd } : LOOSER;
  }
  if (typeof value !== 'boolean') return no('invalid', 'A switch is on or off.');
  if (control === 'zero-egress') return value ? { ok: true, by: 'launcher', control, value } : LOOSER;
  if (control === 'remote-access' || control === 'remote-look' || /^device:[A-Za-z0-9_-]{1,60}$/.test(control)) return value ? LOOSER : { ok: true, by: 'launcher', control, value };
  if (Object.hasOwn(SHELF_SWITCHES, control)) return value ? LOOSER : { ok: true, by: 'launcher', control, value };
  if (SWITCH.test(control) && control !== 'master:zero-egress') return value ? LOOSER : { ok: true, by: 'mind', control, value };
  return no('unknown-control', 'LocAI does not know that setting.');
}

/* ── v6.8.8.13 s5 (Gate 0): a paid brain a phone chose, for that phone's messages only (Ty, 24 December) ── */
/** What her mind says the phone's choice came to, taken field by field: the brain's id and name, and the choice that goes with each of its
 *  messages. Null: not one. Pure. */
export function phoneBrain(raw) {
  const o = raw && typeof raw === 'object' ? raw : {}, c = o.choice && typeof o.choice === 'object' ? o.choice : {};
  const word = (v, n) => typeof v === 'string' && /^[A-Za-z0-9_.:-]+$/.test(v) && v.length <= n;
  if (!word(o.id, 120) || !o.id.startsWith('paid:') || typeof o.name !== 'string' || !o.name.trim() || !word(c.model, 100) || !word(c.level, 20) || !Number.isInteger(c.maxOutput) || c.maxOutput < 1) return null;
  const tools = Array.isArray(c.tools) ? c.tools.filter((t) => word(t, 40)).slice(0, 10) : [];
  return { id: o.id, name: plain(o.name).trim().slice(0, 80), choice: { model: c.model, level: c.level, maxOutput: c.maxOutput, tools, ...(c.fast === true ? { fast: true } : {}) } };
}
/** Does a phone's choice answer its messages now? Not while paid brains are off (they are on the Mac's list only while they are on), nor while
 *  her card on the Mac has no deep brain to change. Nobody has said yet: it counts, and is held for. Pure. */
export const pickApplies = (brains, pick) => !!pick && (!brains || (brains.fixed !== true && !!brains.list?.some((b) => b.id === pick.id)));
/** Who answers, as this phone is told: its own choice while it applies, with only the web search and the fast price that are on at the Mac now
 *  (remoteRelay.ts sends no more than those); else hers. Pure. */
export function brainsFor(brains, pick) {
  if (!brains || !pickApplies(brains, pick)) return brains;
  const { model: _model, fast, tools, ...rest } = pick.choice, mac = brains.chosen?.paid ? brains.chosen.settings ?? {} : {};
  const settings = { ...rest, tools: (tools ?? []).filter((t) => mac.tools?.includes(t)), ...(fast && mac.fast ? { fast: true } : {}) };
  // Where a picture goes with this brain is what the Mac says of it now, never what it said when it was picked: his switch there may have moved since.
  const { sees: _his, ...others } = brains, sees = brains.list?.find((b) => b.id === pick.id)?.sees;
  return { ...others, chosen: { id: pick.id, name: pick.name, paid: true, settings, yours: true }, ...(sees ? { sees } : {}), ...(brains.chosen ? { mac: { id: brains.chosen.id, name: brains.chosen.name, paid: brains.chosen.paid === true } } : {}) };
}

/* ── A3.5: what an approval is for, in Home's own words ── */
/** Actions a paired phone may approve with its own key. Anything else, or anything the asker says sends, deletes or spends, is the
 *  Mac's: a new action is Mac-only until it is named here. */
const ORDINARY = Object.freeze({
  'sense.calendar.create': 'Add an event to your calendar', tai_calendar_create: 'Add an event to your calendar',
  'sense.reminders.create': 'Make a reminder', tai_reminder_create: 'Make a reminder',
  'mac.app.open': 'Open an app on your Mac', 'mac.media.control': 'Control what is playing on your Mac', 'mac.media.play': 'Play music on your Mac', 'mac.browser.open': 'Open a page in your Mac’s browser',
  'files.save-folder': 'Save a file in your save folder', 'files.documents': 'Write a new document', tai_document_new_copy: 'Write a new document', tai_document_pdf_copy: 'Write a new document and a PDF',
  'minutes.project-save': 'Save minutes to a Project', 'minutes.notes-send': 'Put minutes in Apple Notes', 'memory.remember': 'Remember something', 'timer.set': 'Set a timer', 'timer.cancel': 'Cancel a timer', 'mic.choose': 'Choose her microphone',
});
/** v6.9 s5: one step of a booking, raised by the launcher alone (link-bookings.mjs). Said by anyone else it is what its name says: it spends, and
 *  is the Mac's. */
export const BOOKING_ACTION = 'booking.press';
/** What she types of his before the button, on such a step. */
export const TYPES_FIRST = 'types first';
/** The first line says the whole of it: the button by its name, or that there is none. */
const bookingHead = (a) => { const button = a.control?.button, types = !!a.arguments?.[TYPES_FIRST]; return button ? `${types ? 'Type this and press' : 'Press'} “${plain(String(button))}”` : 'Type this, and press nothing'; };
const DELETES = /delete|remove|trash|erase/i, SENDS = /send|mail|message|share|publish|post|reply|invite/i, SPENDS = /spend|buy|pay|purchase|order|book|generate|escalate|video|image/i;
export function approvalTier(capabilityId, effect) {
  if (effect === 'delete' || effect === 'send' || effect === 'spend') return effect;
  if (Object.hasOwn(ORDINARY, capabilityId)) return 'ordinary';
  return DELETES.test(capabilityId) ? 'delete' : SENDS.test(capabilityId) ? 'send' : SPENDS.test(capabilityId) ? 'spend' : 'unknown';
}
/* A value stays on its own line and reads as it is: a line break in it cannot pass for another field, and a character that turns text
   around or cannot be seen is written out. */
// eslint-disable-next-line no-control-regex -- these are the characters it writes out
const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0]|\udb40[\udc00-\udfff]/g;
const plain = (s) => s.replace(/\r\n|[\n\r\u2028\u2029]/g, ' ⏎ ').replace(HIDDEN, (c) => c.split('').map((x) => `\\u${x.charCodeAt(0).toString(16).padStart(4, '0')}`).join(''));
const say = (v) => plain(typeof v === 'string' ? v : canonicalJson(v));
const lines = (o) => Object.keys(o ?? {}).filter((k) => o[k] !== undefined && o[k] !== null && o[k] !== '').sort().map((k) => `${plain(k)}: ${say(o[k])}`);
/** The words an approval shows, made by Home from the stored fields alone. Words that came with the ask (a model's or a page's own
 *  sentence) are not in it. The same fields always give the same text. Pure. */
export function shownText(a) {
  const part = (title, o) => { const l = lines(o); return l.length ? [`${title}:`, ...l.map((x) => `  ${x}`)] : []; };
  return [a.capabilityId === BOOKING_ACTION ? bookingHead(a) : Object.hasOwn(ORDINARY, a.capabilityId) ? ORDINARY[a.capabilityId] : `Do “${plain(a.capabilityId)}”`, ...lines(a.arguments), ...part('Terms', a.terms), ...part('Page', a.page), ...part('Control', a.control)].join('\n');
}

/* ── A3.4: a daily limit on what a phone's own paid calls may cost ──
   Mac TIA's spending is counted and never limited (Ty, 24 December). A phone's is limited, $5.00 a day unless he sets another on the
   Mac; 0 is no limit. A call holds something from its admission to its settlement, so several at once cannot all pass on the same last
   dollar. One whose cost is never learned counts as what it held. */
export const PHONE_CAP_DEFAULT_USD = 5;
export const PHONE_CAP_MAX_USD = 1000;
export const PHONE_HOLD_USD = 0.25;
const cents = (n) => Math.round(n * 1e6) / 1e6;
/** v6.8.8.14 s2 (Gate B1): what one open call holds: what LocAI says it costs, or, where it does not say, PHONE_HOLD_USD (an older record is only its time). */
const holdOf = (o) => (o && typeof o === 'object' && Number.isFinite(o.usd) && o.usd >= 0 ? o.usd : PHONE_HOLD_USD);
const heldIn = (open) => cents(Object.values(open).reduce((n, o) => n + holdOf(o), 0));
export const dayOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** `load()` gives the saved { capUsd, day, usd, open }; `save(next)` keeps it. */
export function createPhoneSpend({ load, save, now = () => Date.now() }) {
  const read = () => { const s = load() ?? {}, cap = s.capUsd; const base = { capUsd: Number.isFinite(cap) && cap >= 0 ? cap : PHONE_CAP_DEFAULT_USD, day: dayOf(now()), usd: 0, open: s.open && typeof s.open === 'object' ? s.open : {} }; return s.day === base.day ? { ...base, usd: Number.isFinite(s.usd) && s.usd >= 0 ? s.usd : base.capUsd } : base; };
  { // Calls still open when the launcher last ended: sent or not, nobody can say now, so each counts as what it held.
    const s = read(); if (Object.keys(s.open).length) save({ ...s, usd: cents(s.usd + heldIn(s.open)), open: {} }); }
  const view = () => { const s = read(); return { capUsd: s.capUsd, spentUsd: s.usd, heldUsd: heldIn(s.open), day: s.day }; };
  return { view,
    setCap(usd) { if (!Number.isFinite(usd) || usd < 0 || usd > PHONE_CAP_MAX_USD || (usd > 0 && wholeCents(usd) === 0)) return false; save({ ...read(), capUsd: wholeCents(usd) }); return true; },
    /** Before a paid call for a phone: null and it is held, or why not. `usd`: what LocAI says it will cost, where it knows. */
    admit(id, usd = null) {
      const s = read(), held = heldIn(s.open), known = typeof usd === 'number' && Number.isFinite(usd) && usd >= 0;
      if (s.open[id]) return null;
      if (known && s.capUsd > 0 && cents(s.usd + held + usd) > s.capUsd) return `This costs about $${usd.toFixed(2)}, and your phone has $${Math.max(0, s.capUsd - s.usd - held).toFixed(2)} left of its $${s.capUsd.toFixed(2)} for today. Raise the limit on your Mac, in TIA › Settings › System & Remote.`;
      if (!known && s.capUsd > 0 && cents(s.usd + held + Math.min(PHONE_HOLD_USD, s.capUsd)) > s.capUsd) return `Your phone has used $${s.usd.toFixed(2)} of its $${s.capUsd.toFixed(2)} for today. Raise the limit on your Mac, in TIA › Settings › System & Remote.`;
      save({ ...s, open: { ...s.open, [id]: known ? { at: now(), usd } : now() } }); return null;
    },
    /** `usd`: what it cost; null: it was sent and nobody knows; undefined: nothing was billed. A cost is counted whether or not the call was
     *  held: a brain can change between the ask and the answer. */
    settle(id, usd) { const s = read(), held = !!s.open[id], was = held ? holdOf(s.open[id]) : PHONE_HOLD_USD; if (!held && usd === undefined) return; const { [id]: _gone, ...open } = s.open; save({ ...s, open, usd: cents(s.usd + (usd === undefined ? 0 : usd === null || !Number.isFinite(usd) || usd < 0 ? was : usd)) }); },
  };
}
