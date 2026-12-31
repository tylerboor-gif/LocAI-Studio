// ── scripts/tai-native/site-step.mjs (v6.8.8.6 session 6, H1, H4, H7, H8) — her next step on a booking page ──
//
// One page of a booking site, observed by LocAI Browser, and what Ty has confirmed for this errand. Her next step is,
// in this order:
//   1. the site's playbook (learned from the run he watched: the steps taken, by role and label) when its control is on
//      this page; no model call;
//   2. else Apple on device picks among the page's own controls, as a typed answer: one control, fill or press, the value
//      it takes (a name from VALUE_KEYS, never a value it writes), and why (PURPOSES).
// The host checks every pick: the control is one of those listed; a fill takes a value Ty confirmed, rendered by the
// host; a lot is pressed only on the control the page names with the lot he confirmed (H8); a time only on an entry
// that is that time. A value he has not given is `needs` (she asks). Nothing here acts: booking.mjs decides the tier
// and asks first for a commit step (H1) and for every personal value (H4). Pure apart from `decide`.

export const VALUE_KEYS = Object.freeze(['in-date', 'in-time', 'out-date', 'out-time', 'lot', 'plate', 'name', 'email', 'phone']);
/** Values about Ty himself: each is typed only after he sees it on the step card and says yes (H4). */
export const PERSONAL_KEYS = Object.freeze(['plate', 'name', 'email', 'phone']);
export const PURPOSES = Object.freeze(['search', 'choose-lot', 'choose-time', 'continue', 'details', 'reserve', 'guest', 'open-list']);
/** Why she presses, in her words (the host's sentence, never the model's). */
export const PURPOSE_WORDS = Object.freeze({ search: 'to find parking for your dates', 'choose-lot': 'to choose the lot you confirmed', 'choose-time': 'to set the time',
  continue: 'to go on to the next step', details: 'to give the details', reserve: 'to reserve it', guest: 'to go on as a guest, without an account', 'open-list': 'to open a list on the page' });
/** What each value is, said to Ty and to Apple. */
export const VALUE_WORDS = Object.freeze({ 'in-date': 'the day the car goes in', 'in-time': 'the time the car goes in', 'out-date': 'the day the car comes out', 'out-time': 'the time the car comes out',
  lot: 'the lot', plate: 'the licence plate', name: 'your name', email: 'your email', phone: 'your phone number' });
/** The most controls Apple is shown on one page, and the most steps on one page before she stops and shows Ty. */
export const MAX_CHOICES = 24, MAX_STEPS_PER_PAGE = 8;

/** The booking sites she knows. `practice` is the made-up site this Mac serves; its playbook is the site's own. */
export const PARKRDU_URL = 'https://parkrdu.com/RaleighDurhamBooking/';
export const BOOKING_SITES = Object.freeze({
  practice: Object.freeze({ id: 'practice', name: 'the practice site', label: 'practice site on this Mac' }),
  parkrdu: Object.freeze({ id: 'parkrdu', name: 'ParkRDU', label: 'ParkRDU · parkrdu.com', url: PARKRDU_URL }),
});

const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
export const accessible = (s) => squash(s).toLowerCase();
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** "18:30" from what he said ("6:30 pm", "18:30", "6pm", "noon" is not read: he says a time). Null otherwise. Pure. */
export function timeOf(said) {
  const m = /^\s*(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m\.?\s*$/i.exec(String(said ?? '')) ?? /^\s*(\d{1,2}):(\d{2})\s*$/.exec(String(said ?? ''));
  if (!m) return null;
  let h = Number(m[1]); const min = Number(m[2] ?? 0), ap = m[3]?.toLowerCase();
  if (min > 59 || h > 23 || (ap && (h < 1 || h > 12))) return null;
  if (ap === 'p' && h < 12) h += 12;
  if (ap === 'a' && h === 12) h = 0;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}
/** "6:30 pm" for "18:30". Pure. */
export function timeSaid(hhmm) {
  const m = /^(\d{2}):(\d{2})$/.exec(String(hhmm ?? '')); if (!m) return '';
  const h = Number(m[1]); return `${h % 12 || 12}:${m[2]} ${h < 12 ? 'am' : 'pm'}`;
}
/** A date as a page's field takes it: its placeholder's order, a date input's own form, else month/day/year. Pure. */
export function dateFor(iso, control = {}) {
  if (!ISO.test(String(iso))) return '';
  const [y, mo, d] = String(iso).split('-'), ph = accessible(control.placeholder);
  if (control.inputType === 'date' || /y{2,4}\W?m{1,2}\W?d{1,2}/.test(ph)) return iso;
  if (/d{1,2}\W?m{1,2}\W?y{2,4}/.test(ph)) return `${d}/${mo}/${y}`;
  return `${mo}/${d}/${y}`;
}
/** "Tue, Dec 15, 2026". Pure. */
export function daySaid(iso) {
  if (!ISO.test(String(iso))) return '';
  const t = new Date(`${iso}T12:00:00Z`);
  return `${DAYS[t.getUTCDay()]}, ${MONTHS[t.getUTCMonth()]} ${t.getUTCDate()}, ${t.getUTCFullYear()}`;
}
/** Does an entry on the page name this time (its own words, "6:30 PM", "18:30", "6:30pm")? Pure. */
export function namesTime(text, hhmm) {
  const want = timeOf(squash(text).replace(/\s+/g, ' '));
  return !!want && want === hhmm;
}
/** Does a control's name, or the row it sits in, name the lot Ty confirmed (as a whole word, any case)? Pure. */
export function namesLot(control, lot) {
  const l = accessible(lot); if (!l) return false;
  const re = new RegExp(`(^|[^a-z0-9])${l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`, 'i');
  return re.test(accessible(control?.name)) || re.test(accessible(control?.context));
}

/** The value of a key for this errand, as a page's control takes it; null when Ty has not given it. Pure. */
export function valueFor(key, values, control = {}) {
  const v = values ?? {}, p = v.personal ?? {};
  if (key === 'in-date') return v.in ? dateFor(v.in, control) : null;
  if (key === 'out-date') return v.out ? dateFor(v.out, control) : null;
  if (key === 'in-time') return v.inTime ? timeSaid(v.inTime).toUpperCase() : null;
  if (key === 'out-time') return v.outTime ? timeSaid(v.outTime).toUpperCase() : null;
  if (key === 'lot') return v.lot || null;
  return PERSONAL_KEYS.includes(key) && p[key] ? String(p[key]) : null;
}
/** The keys this errand still lacks for a step. Pure. */
export const missingFor = (key, values) => (valueFor(key, values) == null ? [key === 'in-time' ? 'inTime' : key === 'out-time' ? 'outTime' : key] : []);

const FILLABLE = new Set(['textbox', 'searchbox', 'combobox']);
const PRESSABLE = new Set(['button', 'link', 'option', 'menuitem', 'menuitemradio', 'radio', 'tab', 'combobox']);
/** The page's controls she may choose among: enabled, never a password, card or code field, never a link off the site,
 *  never a checkbox (an agreement is Ty's). Each with a label unique on the page (its row added when the name repeats). */
export function choicesOf(elements, origin, skip = new Set()) {
  const pool = (elements ?? []).filter((e) => e.enabled !== false && !e.excluded && !skip.has(e.ref)
    && (FILLABLE.has(e.role) || PRESSABLE.has(e.role)) && !(e.role === 'link' && e.targetOrigin && e.targetOrigin !== origin) && squash(e.name));
  const seen = new Map(), out = [];
  for (const e of pool) {
    let label = squash(e.name).slice(0, 60);
    if (pool.filter((x) => accessible(x.name) === accessible(e.name)).length > 1 && e.context) label = `${label} · ${squash(e.context).slice(0, 40)}`;
    const n = (seen.get(label) ?? 0) + 1; seen.set(label, n);
    out.push({ label: n > 1 ? `${label} (${n})` : label, control: e });
    if (out.length >= MAX_CHOICES) break;
  }
  return out;
}

/** v6.9 s6 (0.1): the names a control goes by: the one it is shown as, what is written on it, what it is labeled (observe.js namesOf), as a trail keeps them. */
const goesBy = (e) => [...new Set([e?.name, e?.visibleName, e?.ariaLabel].filter(Boolean).map((n) => accessible(n).slice(0, 60)))];
/** A playbook step's control on this page: same role, the label as its name (a lot step: the one naming his lot). A control whose written words are its
 *  value ("6:00 AM" labeled "Arrival time") is known by its label (`also`), and one learned by its label alone is still known. */
export function playbookControl(step, elements, values) {
  const known = [step.label, step.also].filter(Boolean).map((n) => accessible(n).slice(0, 60));
  const same = (elements ?? []).filter((e) => e.role === step.role && e.enabled !== false && !e.excluded && goesBy(e).some((n) => known.includes(n) || (step.key === 'lot' && n.startsWith(known[0]))));
  const fit = step.key === 'lot' ? same.filter((e) => namesLot(e, values?.lot)) : step.context ? same.filter((e) => accessible(e.context) === accessible(step.context)) : same;
  return fit.length === 1 ? fit[0] : same.length === 1 && step.key !== 'lot' ? same[0] : null;
}

export const PICK_INSTRUCTIONS = 'You help TIA fill in a booking website for Ty, one step at a time. Pick the one next control to fill in or press to move the booking forward. To fill a field, name the value it takes from the list. Choose none when the next step would need something not listed, or when nothing on the page moves the booking forward. Never pick a link to another page of information.';
/** The typed answer's schema for one page. Pure. */
export function pickSchema(labels) {
  return { name: 'BookingStep', fields: [
    { name: 'action', kind: 'enum', choices: ['fill', 'press', 'none'], description: 'fill: type or choose a value in a field. press: press a button, link or entry. none: no listed step moves the booking forward.' },
    { name: 'control', kind: 'enum', choices: [...labels, 'none'], description: 'The control, by its label exactly as listed.' },
    { name: 'value', kind: 'enum', choices: [...VALUE_KEYS, 'none'], description: 'For a fill, or an entry that is a value (a lot, a time), which value it takes; none otherwise.' },
    { name: 'purpose', kind: 'enum', choices: [...PURPOSES, 'none'], description: 'Why this step: search (find parking for the dates), choose-lot, choose-time, continue, details, reserve, guest (go on without an account), open-list.' },
  ] };
}
/** The prompt for one page: what Ty confirmed (by name only: the values stay with the host), what is done, the controls. */
export function pickPrompt({ goal, values, done, title, choices }) {
  const has = VALUE_KEYS.map((k) => `${k} (${VALUE_WORDS[k]}): ${valueFor(k, values) != null ? 'known' : 'not given yet'}`).join('; ');
  return `Ty asked: ${squash(goal).slice(0, 120) || 'book airport parking'}.\nValues: ${has}.\nDone on this page: ${done.length ? done.join('; ') : 'nothing yet'}.\nThe page: ${squash(title).slice(0, 100)}.\nIts controls: ${choices.map((c) => `"${c.label}" (${c.control.role}${c.control.value ? `, now "${squash(c.control.value).slice(0, 30)}"` : ''})`).join(', ')}.`;
}

/**
 * The next step on this page. `ob` is LocAI Browser's observation; `values` what Ty confirmed ({in, out, inTime, outTime,
 * lot, personal}); `done` the steps taken on this page (words, for the prompt); `skip` the refs already handled;
 * `playbook` the site's steps (or null); `decide` Apple on device. Returns one of:
 *   { kind: 'fill', control, key, value, from }  { kind: 'press', control, purpose, key?, from }
 *   { kind: 'needs', keys }  { kind: 'none', why }
 * `from` is 'playbook' or 'picked'.
 */
export async function nextStep({ ob, origin, values, goal = '', done = [], skip = new Set(), playbook = null, decide = null, signal = null }) {
  const els = ob?.result?.elements ?? [], path = pathOf(ob?.result?.url);
  for (const step of playbook?.steps ?? []) {
    if (step.page !== path) continue;
    const c = playbookControl(step, els, values);
    if (!c || skip.has(c.ref)) continue;
    const r = checked({ action: step.action, control: c, key: step.key ?? null, purpose: step.purpose ?? 'continue' }, values);
    return { ...r, from: 'playbook' };
  }
  if (typeof decide !== 'function') return { kind: 'none', why: 'no-picker' };
  const choices = choicesOf(els, origin, skip);
  if (!choices.length) return { kind: 'none', why: 'no-controls' };
  let v = null;
  try { v = (await decide(pickPrompt({ goal, values, done, title: ob?.result?.title, choices }), PICK_INSTRUCTIONS, pickSchema(choices.map((c) => c.label)), signal))?.values ?? null; } catch { v = null; }
  if (!v || v.action === 'none' || v.control === 'none') return { kind: 'none', why: v ? 'picked-none' : 'picker-unavailable' };
  const hit = choices.find((c) => c.label === v.control);
  if (!hit) return { kind: 'none', why: 'pick-not-listed' };
  const key = VALUE_KEYS.includes(v.value) ? v.value : null, purpose = PURPOSES.includes(v.purpose) ? v.purpose : 'continue';
  return { ...checked({ action: v.action, control: hit.control, key, purpose }, values), from: 'picked' };
}
/** The host's check of one step, picked or from the playbook. Pure. */
export function checked({ action, control, key, purpose }, values) {
  if (action === 'fill') {
    if (!FILLABLE.has(control.role)) return { kind: 'none', why: 'fill-not-a-field' };
    if (!key) return { kind: 'none', why: 'fill-without-value' };
    const value = valueFor(key, values, control);
    if (value == null) return { kind: 'needs', keys: missingFor(key, values) };
    if (control.role === 'combobox' && Array.isArray(control.options)) {
      const opt = control.options.find((o) => (key.endsWith('-time') ? namesTime(o, key === 'in-time' ? values.inTime : values.outTime) : key === 'lot' ? namesLot({ name: o }, values.lot) : accessible(o) === accessible(value)));
      if (!opt) return { kind: 'none', why: 'no-such-option' };
      return { kind: 'fill', control, key, value: opt, select: true };
    }
    return { kind: 'fill', control, key, value };
  }
  if (action !== 'press' || !PRESSABLE.has(control.role)) return { kind: 'none', why: 'not-pressable' };
  // A press that is a value: the entry must be that value on the page (H8: the lot by its name; a time by its words).
  if (key === 'lot' || purpose === 'choose-lot') {
    if (!values?.lot) return { kind: 'needs', keys: ['lot'] };
    return namesLot(control, values.lot) ? { kind: 'press', control, purpose: 'choose-lot', key: 'lot' } : { kind: 'none', why: 'not-the-lot' };
  }
  if (key === 'in-time' || key === 'out-time') {
    const want = key === 'in-time' ? values?.inTime : values?.outTime;
    if (!want) return { kind: 'needs', keys: [key === 'in-time' ? 'inTime' : 'outTime'] };
    if (namesTime(control.name, want) || (control.role === 'option' && [control.visibleName, control.ariaLabel].some((n) => n && namesTime(n, want)))) return { kind: 'press', control, purpose: 'choose-time', key };
    // A site's own drop-down shows its current time on the control that opens it: pressing it opens the list (ParkRDU's
    // times are not native selects); the time itself is chosen on the next step, by its words.
    return ['button', 'link', 'combobox'].includes(control.role) ? { kind: 'press', control, purpose: 'open-list' } : { kind: 'none', why: 'not-the-time' };
  }
  return { kind: 'press', control, purpose };
}
export const pathOf = (url) => { try { return new URL(String(url)).pathname; } catch { return ''; } };

/** What the page shows that is Ty's alone: a card or code field (payment), a password field (signing in). Pure. */
export function pageGate(elements) {
  const els = elements ?? [];
  const ac = (e) => String(e.autocomplete ?? '').toLowerCase();
  if (els.some((e) => ac(e).split(/\s+/).some((w) => w.startsWith('cc-')))) return 'payment';
  if (els.some((e) => String(e.inputType ?? '').toLowerCase() === 'password' || ac(e).includes('one-time-code'))) return 'sign-in';
  return null;
}

/** One step of the trail a run leaves (for the site's playbook): the page's path, role, label, the value's name. Pure. */
export const trailStep = (path, kind, control, key, purpose, tier) => ({ page: path, action: kind, role: control.role, label: squash(control.name).slice(0, 60), ...(control.ariaLabel ? { also: squash(control.ariaLabel).slice(0, 60) } : {}),
  ...(control.context && key !== 'lot' ? { context: squash(control.context).slice(0, 40) } : {}), ...(key ? { key } : {}), ...(purpose ? { purpose } : {}), tier });
/** A playbook learned from a run's trail: its steps in order, each once (H7). Holds no value of Ty's. Pure. */
export function playbookFrom(origin, trail, now) {
  const seen = new Set(), steps = [];
  for (const s of trail ?? []) { const k = `${s.page}|${s.action}|${s.role}|${accessible(s.label)}|${s.key ?? ''}`; if (seen.has(k)) continue; seen.add(k); steps.push(s); }
  return { origin, learnedAt: now, steps: steps.slice(0, 60) };
}
