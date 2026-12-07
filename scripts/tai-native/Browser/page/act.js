// LocAI Browser page script (v6.8.7.1 D2, Gate 5) — the body of an async function run in the "locai" content world.
// Arguments: observationId (string), ref (string), kind ('press' | 'type' | 'select' | 'scroll'), value (string),
// tier ('interact' | 'commit': what the host called the step).
// v6.8.8.6 session 6 (H2): LocAI Browser checks the tier itself before any press, type or select. This script runs after
// scripts/tai-native/commit-rules.mjs (BrowserModule.swift and the Linux twin put the two together), so `nativeRefusal`
// is the one rule set, applied here to the facts the host was shown for that control. A step the host called interact
// that the page makes commit is refused; a payment step is refused whatever the host called it. Without the rules, every
// press, type and select is refused (the safer reading).
// Script-driven events only: press = element.click(); type = focus, the native value setter, `input` and `change`;
// select = set the value and `change`; scroll = scrollBy. No coordinate clicks and no synthesized mouse events.
// Password, file, card and one-time-code fields are never typed into, whatever the host asked. If the site ignores
// the input (the value is not there afterwards), the step reports `site-ignored-input` and the host stops.
const L = window.__locai || (window.__locai = { domRevision: 0, observations: {}, order: [], ring: null, mine: new WeakSet() });
if (L.ring) { try { L.ring.remove(); } catch (e) {} L.ring = null; }
if (kind === 'scroll') { const dy = Number(value) || Math.round((window.innerHeight || 600) * 0.8); try { window.scrollBy(0, dy); } catch (e) {} return { done: true, kind, scrolled: dy }; }
const o = L.observations[observationId];
if (!o) return { error: 'unknown-observation' };
const el = o.refs[ref];
if (!el || !el.isConnected) return { error: 'unknown-ref' };
const lower = (a) => String(el.getAttribute(a) || '').toLowerCase();
// A password, card or one-time-code field is never touched, at any tier: that refusal comes before the tier check.
const excluded = el.tagName === 'INPUT' && (['password', 'file'].includes(lower('type')) || lower('autocomplete').split(/\s+/).some(w => w.startsWith('cc-')) || lower('autocomplete').includes('one-time-code'));
if (excluded && kind !== 'scroll') return { error: 'excluded-field' };
if (typeof nativeRefusal !== 'function') return { error: 'rules-missing' };
const shown = o.items && o.items[ref];
if (!shown) return { error: 'unknown-ref' };
const refused = nativeRefusal(shown, kind, typeof tier === 'string' ? tier : 'interact');
if (refused) return refused;
if (el.disabled || lower('aria-disabled') === 'true') return { error: 'disabled' };
const before = { url: location.href, domRevision: L.domRevision };
try { el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); } catch (e) { try { el.scrollIntoView(); } catch (e2) {} }
if (kind === 'press') {
  el.click();
  return { done: true, kind, before };
}
if (kind === 'type') {
  if (!(el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return { error: 'not-a-text-field' };
  const text = String(value == null ? '' : value).slice(0, 500);
  try { el.focus(); } catch (e) {}
  const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement && window.HTMLTextAreaElement.prototype : window.HTMLInputElement && window.HTMLInputElement.prototype;
  const setter = proto && Object.getOwnPropertyDescriptor(proto, 'value') && Object.getOwnPropertyDescriptor(proto, 'value').set;
  if (setter) setter.call(el, text); else el.value = text;
  const ev = (t) => { try { return new window.Event(t, { bubbles: true }); } catch (e) { const x = document.createEvent('Event'); x.initEvent(t, true, false); return x; } };
  el.dispatchEvent(ev('input')); el.dispatchEvent(ev('change'));
  if (String(el.value) !== text) return { error: 'site-ignored-input', valueChars: String(el.value).length };
  return { done: true, kind, chars: text.length, before };
}
if (kind === 'select') {
  if (el.tagName !== 'SELECT') return { error: 'not-a-select' };
  const want = String(value == null ? '' : value);
  const opt = [...el.options].find(x => x.value === want || String(x.textContent || '').trim() === want);
  if (!opt) return { error: 'no-such-option' };
  if (el.multiple) for (const x of [...el.options]) if (x !== opt) x.selected = false;
  opt.selected = true;   // a single select deselects the others itself
  try { el.value = opt.value; } catch (e) {}
  const ev = (() => { try { return new window.Event('change', { bubbles: true }); } catch (e) { const x = document.createEvent('Event'); x.initEvent('change', true, false); return x; } })();
  el.dispatchEvent(ev);
  if (el.value !== opt.value) return { error: 'site-ignored-input' };
  return { done: true, kind, before };
}
return { error: 'unknown-kind' };
