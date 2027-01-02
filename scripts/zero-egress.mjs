// ── scripts/zero-egress.mjs (v6.8.8.13 session 1, Gate 0.3) — the one reading of Zero-egress, for the page and the launcher ──
//
// His cloud settings are one saved record (`locai:tai:cloud-lanes:v1`, kept in the launcher's prefs.json). The page
// (src/utils/tai/cloudPrefs.ts) and the launcher read it by the rules here, so they cannot disagree:
//   · never saved       → Zero-egress is off (he has made no choice yet);
//   · saved and whole   → what he chose;
//   · anything else     → damaged, and read as ON: nothing leaves this Mac until he chooses again.
// Before, the launcher held a reading of its own (tai-voice-preview.mjs), used for one route, that let everything out when
// the store threw and overlooked a damaged field; the page read a damaged record as Zero-egress off.
//
// No Node import: the page's bundle reads this file too.

export const CLOUD_PREFS_KEY = 'locai:tai:cloud-lanes:v1';
/** `appleCloudOffBySwitch` (v6.9 s4, Gate 0) came later: a record without it is whole, and reads as false. */
export const CLOUD_PREF_FIELDS = Object.freeze(['appleCloud', 'autoEscalate', 'macgptShare', 'zeroEgress', 'appleCloudOffBySwitch']);
export const ZERO_EGRESS_ON = 'Zero-egress is on, so nothing leaves this Mac.';
export const ZERO_EGRESS_UNREADABLE = 'Your cloud settings could not be read, so nothing leaves this Mac.';
/** Where it is turned off, or chosen again (TaiControls.tsx). */
export const ZERO_EGRESS_WHERE = 'TIA › Abilities › Overview';
/** The code every refusal carries. */
export const ZERO_EGRESS_CODE = 'ZERO_EGRESS';
/** What the store hands out for the record when its whole file is damaged: never readable as settings. */
export const DAMAGED_RECORD = 'damaged';

/** The saved record as settings, or what is wrong with it: `missing`, or `damaged` with its reason in his words. Pure. */
export function readCloudRecord(raw) {
  if (raw == null) return { state: 'missing' };
  let v; try { v = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return { state: 'damaged', why: 'not readable as settings' }; }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { state: 'damaged', why: 'not a settings record' };
  const wrong = CLOUD_PREF_FIELDS.filter(k => k in v && typeof v[k] !== 'boolean');
  return wrong.length ? { state: 'damaged', why: wrong.join(', ') } : { state: 'ok', value: v };
}
/** Why nothing may leave this Mac by the saved record, or null. Pure. */
export function zeroEgressWhy(raw) {
  const r = readCloudRecord(raw);
  return r.state === 'damaged' ? ZERO_EGRESS_UNREADABLE : r.state === 'ok' && r.value.zeroEgress === true ? ZERO_EGRESS_ON : null;
}
/** The launcher's reader: `prefs()` gives every saved preference. A store that throws, or gives none back, blocks. */
export const zeroEgressReader = (prefs) => () => {
  try { const all = prefs(); return all && typeof all === 'object' ? zeroEgressWhy(all[CLOUD_PREFS_KEY]) : ZERO_EGRESS_UNREADABLE; }
  catch { return ZERO_EGRESS_UNREADABLE; }
};
/** One sentence more: where to change it. */
export const zeroEgressLine = (why) => `${why} ${why === ZERO_EGRESS_UNREADABLE ? 'Choose again' : 'Turn it off'} in ${ZERO_EGRESS_WHERE}.`;
/** Whether a native call sends something off this Mac: a page loaded or worked in LocAI Browser, an address opened in his own
 *  browser, something he named looked up by Music or Spotify. A page this Mac serves itself (LocAI's own, the practice pages)
 *  does not. v6.8.8.13 s2 (Gate 0.2): kept here, beside the setting's reading, so that the launcher (tai-native/services.mjs)
 *  and the page (capabilities/policy.ts, which holds an automation to it too) judge an address by one rule. Pure. */
export function sendsOut(module, op, args) {
  const elsewhere = (u) => { try { return !/^(?:localhost|127(?:\.\d{1,3}){3}|\[::1\])$/i.test(new URL(String(u ?? '')).hostname); } catch { return true; } };
  if (module === 'browser') return op === 'open' || op === 'navigate' ? elsewhere(args?.url) : op === 'fetchPages' ? !Array.isArray(args?.urls) || args.urls.some(elsewhere) : op === 'act' || op === 'back';
  if (module === 'apps') return op === 'openURL' && elsewhere(args?.url);
  return module === 'media' && op === 'play' && !(args?.app === 'music' && args?.search === false);   // his Music library only: nothing is looked up
}
