// LocAI Browser page script (v6.8.7.1 D2) — the body of an async function run in the "locai" content world.
// Arguments: observationId (string), maxElements (number). Lists visible interactive elements with ephemeral refs.
// Excluded fields (password, file, card, one-time code) are listed without a value, and are never typed into.
const L = window.__locai || (window.__locai = { domRevision: 0, observations: {}, order: [], ring: null, mine: new WeakSet() });
// v6.8.8.6 session 6 (H3, H8): a site's own drop-down lists their entries as options (ParkRDU's times are not native selects).
const SEL = 'a[href],button,input,select,textarea,[role=button],[role=link],[role=checkbox],[role=radio],[role=tab],[role=menuitem],[role=combobox],[role=searchbox],[role=option],[role=menuitemradio]';
const vw = window.innerWidth || 0, vh = window.innerHeight || 0, layout = vw > 0 && vh > 0;
const clean = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
const lower = (el, a) => String(el.getAttribute(a) || '').toLowerCase();
const isExcluded = (el) => {
  if (!el || el.tagName !== 'INPUT') return false;
  const t = lower(el, 'type') || 'text', ac = lower(el, 'autocomplete');
  return t === 'password' || t === 'file' || ac.startsWith('cc-') || ac.split(/\s+/).some(w => w.startsWith('cc-')) || ac.includes('one-time-code');
};
const byId = (id) => { try { return document.getElementById(id); } catch (e) { return null; } };
/* v6.9 session 6 (0.1). Cause: a control had one name, and a label for screen readers (aria-label) was taken for it without a look at what is written
   on the control, so a button that shows "Pay $480" and is labeled "Continue" was "Continue" to the commit rules, to her words, to the Mac's card and to
   the iPhone's. A control has two names now: what he sees on it (`seenOn`) and what it is labeled (`labelOf`). Where they agree, or one holds the other's
   words, it has one name, as before; where they differ, `name` says both, what he sees first, and each also goes along by itself (visibleName, ariaLabel),
   for the rules to judge (commit-rules.mjs). */
const NAME = 80;
/** What the page draws of an element's text. A style's capitals are not the page's own words, so the source's are kept where only they differ. */
const drawnText = (el) => {
  const all = String(el.textContent || ''), seen = layout && typeof el.innerText === 'string' ? el.innerText : all;
  return clean(seen, 400).toLowerCase() === clean(all, 400).toLowerCase() ? all : seen;
};
/** Words a style writes before or after a control (never an icon font's sign). */
const styled = (el, at) => {
  if (!layout || !window.getComputedStyle) return '';
  try { const m = /^"((?:[^"\\]|\\.)*)"/.exec(String(window.getComputedStyle(el, at).content || '')); return m && /[\p{L}\p{N}]/u.test(m[1]) ? m[1] : ''; } catch (e) { return ''; }
};
const labelText = (el) => {
  if (el.id) { try { const l = document.querySelector(`label[for="${String(el.id).replace(/"/g, '\\"')}"]`); if (l && clean(l.textContent, NAME)) return clean(l.textContent, NAME); } catch (e) {} }
  const wrap = el.closest && el.closest('label');
  return wrap ? clean(wrap.textContent, NAME) : '';
};
const inputKind = (el) => (el.tagName === 'INPUT' ? lower(el, 'type') || 'text' : '');
/** A field shows its value; the words beside it, its label, are what he sees it called. */
const isField = (el) => ['SELECT', 'TEXTAREA'].includes(el.tagName) || (el.tagName === 'INPUT' && !['submit', 'button', 'reset', 'image'].includes(inputKind(el)));
const seenOn = (el) => {
  if (isField(el)) return labelText(el);
  if (el.tagName === 'INPUT') return clean(el.getAttribute(inputKind(el) === 'image' ? 'alt' : 'value'), NAME);
  const text = clean(`${styled(el, '::before')} ${drawnText(el)} ${styled(el, '::after')}`, NAME);
  if (text) return text;
  const img = el.querySelector && el.querySelector('img[alt]');
  return img ? clean(img.getAttribute('alt'), NAME) : '';
};
const labelOf = (el) => {
  const aria = clean(el.getAttribute('aria-label'), NAME), by = el.getAttribute('aria-labelledby');
  const named = by ? clean(by.split(/\s+/).map(id => byId(id)).filter(Boolean).map(n => n.textContent).join(' '), NAME) : '';
  if (aria && named && sameWords(aria) !== sameWords(named)) return clean(`${aria}, ${named}`, NAME);
  return aria || named || (isField(el) ? '' : labelText(el));
};
/** A name's words, for comparing two: case, spaces, punctuation and characters nobody sees aside. */
const sameWords = (s) => String(s || '').replace(/[\p{Cf}\u034f\u115f\u1160\u3164]/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const holds = (a, b) => ` ${a} `.includes(` ${b} `);
/** { name, visibleName?, ariaLabel? }: the two are given only where they differ. */
const namesOf = (el) => {
  const seen = seenOn(el), label = labelOf(el), s = sameWords(seen), l = sameWords(label);
  if (!s && !l) return { name: seen || label || clean(el.getAttribute('title') || el.getAttribute('placeholder') || el.getAttribute('name'), NAME) };
  if (!s || holds(l, s)) return { name: label };   // nothing readable on it (an icon), or the label says it and more
  if (!l || holds(s, l)) return { name: seen };
  // Both, short enough to be read whole: at NAME characters a name counts as cut off, and only one that was cut may read so.
  const room = NAME - 1 - seen.length - ' (labeled )'.length;
  return { name: room >= label.length ? `${seen} (labeled ${label})` : room >= 12 ? `${seen} (labeled ${label.slice(0, room - 1)}…)` : seen, visibleName: seen, ariaLabel: label };
};
const nameOf = (el) => namesOf(el).name;
const roleOf = (el) => {
  const r = lower(el, 'role'); if (r) return r;
  const t = el.tagName.toLowerCase();
  if (t === 'a') return 'link';
  if (t === 'button') return 'button';
  if (t === 'select') return 'combobox';
  if (t === 'textarea') return 'textbox';
  const it = lower(el, 'type') || 'text';
  return ['submit', 'button', 'reset', 'image'].includes(it) ? 'button' : it === 'checkbox' ? 'checkbox' : it === 'radio' ? 'radio' : it === 'search' ? 'searchbox' : 'textbox';
};
const isSubmit = (el) => {
  const t = el.tagName.toLowerCase(), it = lower(el, 'type');
  if (t === 'button') return !it || it === 'submit';
  return t === 'input' && (it === 'submit' || it === 'image');
};
const formFacts = (el) => {
  const f = el.form || (el.closest && el.closest('form'));
  if (!f) return null;
  const fields = [...f.querySelectorAll('input,select,textarea')];
  const textish = new Set(['text', 'search', 'hidden', '']);
  return {
    method: (lower(f, 'method') || 'get'),
    sensitive: fields.some(isExcluded),
    onlyTextInputs: fields.every(x => x.tagName === 'INPUT' && (textish.has(lower(x, 'type')) || ['submit', 'button', 'image'].includes(lower(x, 'type')))),
    actionOrigin: (() => { try { return new URL(f.getAttribute('action') || location.href, location.href).origin; } catch (e) { return null; } })(),
  };
};
const hidden = (el, r) => {
  if (el.hidden || lower(el, 'aria-hidden') === 'true') return true;
  if (el.tagName === 'INPUT' && lower(el, 'type') === 'hidden') return true;
  if (layout) {
    if (!r || r.width <= 0 || r.height <= 0) return true;
    const cs = window.getComputedStyle ? window.getComputedStyle(el) : null;
    if (cs && (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0)) return true;
  }
  return false;
};
/* v6.8.8.6 session 6 (H8): the row or card a button, link or option sits in, by its heading or first words, so "Book now"
   beside "Central" can be told from "Book now" beside "Economy". The page's own words; never a value of Ty's. */
const contextOf = (el) => {
  const box = el.closest && el.closest('li,tr,article,fieldset,[role=row],[role=listitem],[role=article],[class*=card],[class*=Card],[class*=product],[class*=Product]');
  if (!box || box === el) return '';
  const head = box.querySelector('h1,h2,h3,h4,h5,h6,strong,b,legend,th,[class*=title],[class*=Title],[class*=name],[class*=Name]');
  const t = clean(head && head !== el && !el.contains(head) ? head.textContent : box.textContent, 80);
  return t === nameOf(el) ? '' : t;
};
const all = [...document.querySelectorAll(SEL)];
const elements = [], refs = {}, items = {};
let visibleTotal = 0;
for (const el of all) {
  const r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
  if (hidden(el, r)) continue;
  visibleTotal++;
  if (elements.length >= maxElements) continue;
  const ref = `e${elements.length + 1}`;
  refs[ref] = el;
  const tag = el.tagName.toLowerCase(), excluded = isExcluded(el);
  const item = { ref, role: roleOf(el), ...namesOf(el), tag, enabled: !el.disabled && lower(el, 'aria-disabled') !== 'true', excluded };
  if (tag === 'input') item.inputType = lower(el, 'type') || 'text';
  if (tag === 'input' && el.getAttribute('autocomplete')) item.autocomplete = lower(el, 'autocomplete');
  if ((tag === 'input' || tag === 'textarea') && el.getAttribute('placeholder')) item.placeholder = clean(el.getAttribute('placeholder'), 60);
  if (tag === 'select') item.options = [...el.options].slice(0, 60).map(o => clean(o.textContent, 40));
  if (['button', 'link', 'option', 'menuitem', 'menuitemradio', 'radio'].includes(item.role)) { const c = contextOf(el); if (c) item.context = c; }
  if (!excluded && (tag === 'input' || tag === 'textarea' || tag === 'select') && !['submit', 'button', 'image', 'reset'].includes(item.inputType || '')) item.value = clean(el.value, 200);
  if (r) item.bounds = { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) };
  item.inViewport = !layout || !r ? true : r.bottom > 0 && r.right > 0 && r.top < vh && r.left < vw;
  if (tag === 'a') { try { item.targetOrigin = new URL(el.getAttribute('href'), location.href).origin; } catch (e) { item.targetOrigin = null; } }
  if (isSubmit(el)) item.submit = true;
  const ff = formFacts(el); if (ff) item.form = ff;
  elements.push(item);
  items[ref] = item;
}
const text = String((document.body && (document.body.innerText || document.body.textContent)) || '');
let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
// H2: the facts the host was shown are kept with the refs, so act.js checks the tier on exactly what the host classified.
L.observations[observationId] = { refs, items, domRevision: L.domRevision, url: location.href };
L.order.push(observationId);
while (L.order.length > 3) delete L.observations[L.order.shift()];
return { url: location.href, title: clean(document.title, 300), textHash: h.toString(16).padStart(8, '0'), textChars: text.length, elements, count: elements.length, visibleTotal, truncated: visibleTotal > elements.length, domRevision: L.domRevision };
