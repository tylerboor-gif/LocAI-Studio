// ── scripts/tai-native/step-runner.mjs (v6.8.8.6 session 5B, G1) — the one step runner ──
//
// One loop for every page TIA works through LocAI Browser: the app's errand on the practice site (tai-standing/booking.mjs),
// sleep practice (tai-store/sleepPractice.mjs through practice-run.mjs followPlaybook) and the probes (practice-0,
// practice-1). Not a copy in each: they all call this.
//
//   observe   LocAI Browser's own read of the page (its controls, its observation id)
//   pick      the caller's: a step's control by role and label, or a validated pick among the page's own controls
//   check     the host's checks before every act: the site (the page is still on the origin the task opened), staleness
//             (an observation past its expiry is read again, never acted on), and the tier (commit-rules.mjs on the
//             observed control, and the step's own tier: commit wins). A commit step is never pressed by the loop.
//   act       LocAI Browser's act (it also refuses a changed origin and a stale observation in code)
//   wait      LocAI Browser's act returns when the click has run, not when the page it started has loaded
//             (BrowserModule.swift act): after a press the runner reads the page until it has changed or the wait ends
//   changed   what the press changed: the address, the page in place, or nothing (the caller decides what that means)
//
// The only press of a commit step is `pressApproved`: the step card's one control, once, after Ty's yes, on an origin the
// caller allows for that one press (v6.8.8.6 session 6 H1: tai-standing/booking.mjs allows the booking's own site only
// while his yes to that control on that page is being carried out). Everything else is refused here, and LocAI Browser
// refuses it again inside the page (H2: act.js runs commit-rules.mjs `nativeRefusal` with the tier the host sends).
import { classifyStep } from './commit-rules.mjs';

export const NAV_WAIT_MS = 5000, NAV_POLL_MS = 100;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const codeOf = (c) => String(c ?? 'failed').toUpperCase().replace(/\W+/g, '_');
/** The stricter of the step's own tier and the rules' tier for the observed control. Pure. */
export function stepTier(stepTier, control, kind, classify = classifyStep) {
  const d = classify(control, kind);
  return stepTier === 'commit' || d.tier === 'commit' ? { tier: 'commit', rules: d.rules } : { tier: d.tier, rules: d.rules };
}
/** What a press changed, from the page before and after. Pure. */
export function changeOf(before, after) {
  if (!before || !after) return 'none';
  if (before.url !== after.url) return 'url';
  return before.domRevision !== after.domRevision || before.textHash !== after.textHash ? 'page' : 'none';
}

/**
 * The runner for one task. `call(op, args)` → { ok, result } | { ok: false, code } is LocAI Browser.
 * `allowPress(origin)`: whether `pressApproved` may press a commit step on this origin (default: never).
 */
export function createStepRunner({ call, startUrl, taskId, telegraphMs = 0, now = () => Date.now(), wait = sleep, navWaitMs = NAV_WAIT_MS, classify = classifyStep, allowPress = () => false, stats = null }) {
  const origin = new URL(startUrl).origin;
  const s = stats ?? { navWaits: 0, reads: 0, staleReads: 0 };
  let pressedFrom = null;
  const onSite = (ob) => { try { return new URL(String(ob.result?.url ?? '')).origin === origin; } catch { return false; } };
  const fresh = (ob) => !(Number.isFinite(ob.result?.expiresAt) && now() > ob.result.expiresAt);
  /** Read the page: after a press, until it has changed (or the wait ends); then the site and staleness checks. */
  async function observe() {
    let ob = await call('observe'); s.reads++;
    if (pressedFrom != null) {
      for (let waited = 0; ob.ok && ob.result.url === pressedFrom.url && waited < navWaitMs; waited += NAV_POLL_MS) { await wait(NAV_POLL_MS); s.navWaits++; ob = await call('observe'); s.reads++; }
      pressedFrom = null;
    }
    if (ob.ok && !fresh(ob)) { s.staleReads++; ob = await call('observe'); s.reads++; }
    if (ob.ok && !onSite(ob)) return { ok: false, code: 'site-changed' };
    return ob;
  }
  // H2 (v6.8.8.6 session 6): the host's tier goes with every act, and LocAI Browser checks it again inside the page.
  const actRaw = (ob, control, kind, value, tier = 'interact') => call('act', { observationId: ob.result.observationId, ref: control.ref, kind, ...(value !== undefined ? { value } : {}), telegraphMs, expectedOrigin: origin, taskId, tier });
  /** One interact step, after the host's checks. A commit-tier step is refused (`commit-tier`), never pressed. */
  async function act(ob, control, kind, value, tier = 'interact') {
    if (!onSite(ob)) return { ok: false, code: 'site-changed' };
    if (!fresh(ob)) return { ok: false, code: 'stale-observation' };
    const t = stepTier(tier, control, kind, classify);
    if (t.tier === 'commit') return { ok: false, code: 'commit-tier', rules: t.rules };
    const a = await actRaw(ob, control, kind, value);
    if (a.ok && kind === 'press') pressedFrom = { url: ob.result.url };
    return a;
  }
  /** G3/G4: the card's one control, once, after Ty's yes, on an allowed origin. Waits for the page; says what changed. */
  async function pressApproved(ob, control, { waitMs = navWaitMs } = {}) {
    if (!onSite(ob)) return { ok: false, code: 'site-changed' };
    if (!allowPress(origin)) return { ok: false, code: 'commit-refused' };
    if (!fresh(ob)) return { ok: false, code: 'stale-observation' };
    const a = await actRaw(ob, control, 'press', undefined, 'commit');
    if (!a.ok) return a;
    let after = await call('observe'); s.reads++;
    for (let waited = 0; after.ok && after.result.url === ob.result.url && waited < waitMs; waited += NAV_POLL_MS) { await wait(NAV_POLL_MS); s.navWaits++; after = await call('observe'); s.reads++; }
    return { ok: true, pressed: true, after: after.ok ? after : null, changed: after.ok ? changeOf(ob.result, after.result) : 'none' };
  }
  return { origin, stats: s, open: () => call('open', { url: startUrl, taskId }), observe, act, pressApproved, extract: () => call('extract', {}) };
}
