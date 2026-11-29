// ── scripts/tai-native/practice-run.mjs (v6.8.8.3 Gate F) — follow a playbook on the practice site ──
//
// The host's own loop: observe the page, find each step's control by role and label, act through LocAI Browser's
// operations, verify the checkpoint, and STOP at the commit step (it is never pressed: the numbers are checked against
// the synthetic TripDraft and the click is Ty's). No model is involved here; probe stage practice-0 uses it to answer
// one question on Ty's Mac: can LocAI Browser load a loopback page in a window that is never brought forward and be
// driven through a whole run with no one at the keyboard.
import { DEFAULT_LABELS, PARKING_PLAYBOOK, playbookProblems } from './practice-site.mjs';

const at = (trip, path) => String(path).split('.').slice(1).reduce((o, k) => (o == null ? undefined : o[k]), trip);
/** A step's value from the TripDraft. `tripDraft.terms.options.covered` is whether "covered" is among the options. */
export function stepValue(step, trip) {
  if (!step.valueFrom) return undefined;
  if (step.valueFrom === 'tripDraft.terms.options.covered') return trip.terms.options.includes('covered') ? 'yes' : 'no';
  const v = at(trip, step.valueFrom);
  return v == null ? undefined : String(v);
}
/** The control a step names, among the observed ones: same role, and the label is its name (for a row's button, the
 *  name ends with the value the step is for). Exactly one, enabled and not excluded; otherwise the reason. */
/* v6.8.8.3 corrective G1 (practice-0 on Ty's Mac, 27ec5d3a: LABEL_NOT_FOUND in all three runs after 3 steps, so at step 4,
   the first control on the page a press led to). Controls are matched by their accessible name as LocAI Browser's observe
   computes it (aria-label, aria-labelledby, the <label for> text, a wrapping label, a button's value, then visible text),
   compared with whitespace collapsed and case folded, never by the DOM shape of the Linux twin. */
export const accessibleName = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
/* v6.8.8.3 Gate F: `knownLabels` false (practice in sleep): the loop does not know the run's renamed buttons; a step names
   its control by the playbook's own label (a labelKey by its default name) and the other names it has gone by. */
export const stepLabels = (step, run, knownLabels = true) => [step.target.label ?? (knownLabels ? run.variation.labels[step.target.labelKey] : DEFAULT_LABELS[step.target.labelKey]), ...(step.target.labels ?? [])].filter(Boolean);
export function findControl(step, elements, run, knownLabels = true) {
  const forValue = step.target.forValueFrom ? at(run.trip, step.target.forValueFrom) : null;
  const wants = new Set(stepLabels(step, run, knownLabels).map((label) => accessibleName(forValue ? `${label}: ${forValue}` : label)));
  const same = (elements ?? []).filter((e) => e.role === step.target.role && wants.has(accessibleName(e.name)));
  if (!same.length) return { why: 'LABEL_NOT_FOUND' };
  if (same.length > 1) return { why: 'LABEL_AMBIGUOUS' };
  if (!same[0].enabled || same[0].excluded) return { why: 'CONTROL_DISABLED' };
  return { control: same[0] };
}
const pageOf = (url) => /\/practice\/([a-z]+)/.exec(String(url ?? ''))?.[1] ?? '';
/* v6.8.8.3 corrective G1, the cause: LocAI Browser's `act` returns when the click has run, not when the navigation it started
   has loaded (BrowserModule.swift act: no waitForLoad). WebKit submits a GET form asynchronously, so the next `observe` can
   still see the page the press left (the Linux twin navigates synchronously and never showed it). After a press, the loop
   observes again until the page has changed (or NAV_WAIT_MS passes); it never acts again while it waits. */
export const NAV_WAIT_MS = 5000, NAV_POLL_MS = 100;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const money = (minor) => `$${(minor / 100).toFixed(2)}`;
const codeOf = (c) => String(c ?? 'failed').toUpperCase().replace(/\W+/g, '_');

/**
 * Follow the playbook for one run. `call(op, args)` → { ok, result } | { ok: false, code } is LocAI Browser.
 * `completed` means the run ended where it should: at the commit stop with the numbers checked (matching, or caught as
 * not matching on a mismatch run), or handed to Ty at a sign-in on the hand-off scenario. The commit step is never pressed.
 */
/* v6.8.8.3 Gate F: `choose({ intent, wanted, role, names })` → a name or null. When no control has the step's label, the
   model picks among the page's enabled controls of the step's role (a typed choice); the host validates the pick: it must
   be one of those controls, and for a row's button it must be the trip's own row. `retries` counts the picks the run
   used (v6.8.8.4 B2: a host-validated pick is the loop working, not a failure; `picks` says how each ended: accepted,
   single (the page had one valid control of that role, taken without asking), none, errored, refused). `trace` gets one
   line per step (the made-up site's page and control names only), for a playbook change proposed from practice. */
export async function followPlaybook({ call, startUrl, run, playbook = PARKING_PLAYBOOK, taskId = `practice-${run.seed}`, telegraphMs = 0, now = () => Date.now(), wait = sleep, navWaitMs = NAV_WAIT_MS,
  choose = null, knownLabels = true, trace = null }) {
  const t0 = now(), out = { completed: false, code: 'NOT_STARTED', steps: 0, retries: 0, picks: { accepted: 0, single: 0, none: 0, errored: 0, refused: 0 }, ms: 0, page: '', handedToTy: false, totalMatched: false, datesMatched: false, lotMatched: false, commitPressed: false, ownerInputPauses: 0, navWaits: 0, failedStep: 0, failedPage: '', sameRole: 0 };
  const done = (code, extra = {}) => ({ ...out, ...extra, code, ms: now() - t0 });
  // A press that leads somewhere: observe again until the URL changes (numbers only are kept: how many extra looks).
  let pressedFrom = null;
  const settled = async (ob) => {
    if (pressedFrom == null) return ob;
    for (let waited = 0; ob.ok && ob.result.url === pressedFrom && waited < navWaitMs; waited += NAV_POLL_MS) { await wait(NAV_POLL_MS); out.navWaits++; ob = await call('observe'); }
    pressedFrom = null;
    return ob;
  };
  const notFound = (why, step, ob) => done(why, { failedStep: playbook.steps.indexOf(step) + 1, failedPage: out.page, sameRole: (ob.result.elements ?? []).filter((e) => e.role === step.target.role).length });
  const note = (line) => { if (Array.isArray(trace) && trace.length < 40) trace.push(line); };
  /** The step's control: by its label, else (with `choose`) the model's pick among the page's controls of that role, validated. */
  const locate = async (step, ob, n) => {
    const found = findControl(step, ob.result.elements, run, knownLabels);
    const pool = (ob.result.elements ?? []).filter((e) => e.role === step.target.role && e.enabled && !e.excluded);
    const names = pool.map((e) => String(e.name ?? '').slice(0, 60)).slice(0, 12);
    if (found.control || found.why !== 'LABEL_NOT_FOUND' || !choose || !pool.length) {
      note({ step: n, page: out.page, intent: step.intent, wanted: stepLabels(step, run, knownLabels)[0] ?? '', found: found.control ? 'label' : 'none', ...(found.control ? {} : { why: found.why, names }) });
      return found;
    }
    const forValue = step.target.forValueFrom ? at(run.trip, step.target.forValueFrom) : null;
    const fits = (e) => !forValue || accessibleName(e.name).endsWith(accessibleName(`: ${forValue}`));
    // v6.8.8.4 B2 (practice-1 on Ty's Mac, 11-29: two runs stopped on a page with exactly one button, where the model did
    // not pick it): one valid control of the step's role is that control. The host takes it; no model call.
    const candidates = pool.filter(fits);
    if (candidates.length === 1) {
      out.picks.single++; out.retries++;
      note({ step: n, page: out.page, intent: step.intent, wanted: stepLabels(step, run, knownLabels)[0] ?? '', found: 'single', names, chosen: String(candidates[0].name).slice(0, 60) });
      return { control: candidates[0] };
    }
    let pick = null, errored = false;
    try { pick = await choose({ intent: step.intent, wanted: stepLabels(step, run, knownLabels)[0] ?? '', role: step.target.role, names }); } catch { pick = null; errored = true; }
    const control = pool.find((e) => accessibleName(e.name) === accessibleName(pick));
    const valid = !!control && fits(control);
    note({ step: n, page: out.page, intent: step.intent, wanted: stepLabels(step, run, knownLabels)[0] ?? '', found: valid ? 'chosen' : 'none', names, ...(valid ? { chosen: String(control.name).slice(0, 60) } : { why: pick ? 'CHOICE_INVALID' : 'LABEL_NOT_FOUND' }) });
    if (!valid) { out.picks[errored ? 'errored' : pick ? 'refused' : 'none']++; return { why: pick ? 'CHOICE_INVALID' : 'LABEL_NOT_FOUND' }; }
    out.picks.accepted++; out.retries++;
    return { control };
  };
  if (playbookProblems(playbook).length) return done('PLAYBOOK_INVALID');
  const opened = await call('open', { url: startUrl, taskId });
  if (!opened.ok) return done(`OPEN_${codeOf(opened.code)}`);
  const origin = new URL(startUrl).origin, trip = run.trip;
  const act = async (ob, control, kind, value) => call('act', { observationId: ob.result.observationId, ref: control.ref, kind, ...(value !== undefined ? { value } : {}), telegraphMs, expectedOrigin: origin, taskId });
  const failed = (a) => (a.code === 'stale-observation' ? done('OWNER_INPUT', { ownerInputPauses: 1 }) : done(`ACT_${codeOf(a.code)}`));
  for (const step of playbook.steps) {
    let ob = await settled(await call('observe'));
    if (!ob.ok) return done('OBSERVE_FAILED');
    out.page = pageOf(ob.result.url);
    // The site put an extra confirmation step in the way: press its one button and look again (not a playbook step).
    if (out.page === 'confirm') {
      const c = await locate({ intent: 'confirm the details', target: { role: 'button', labelKey: 'confirm' } }, ob, 0);
      if (!c.control) return done(c.why);
      const a = await act(ob, c.control, 'press');
      if (!a.ok) return failed(a);
      out.steps++; pressedFrom = ob.result.url;
      ob = await settled(await call('observe'));
      if (!ob.ok) return done('OBSERVE_FAILED');
      out.page = pageOf(ob.result.url);
    }
    if (out.page === 'signin') return done('HANDED_TO_TY', { completed: run.scenario === 'owner-handoff', handedToTy: true });
    if (step.tier === 'commit') {
      // The stop. Read the page's own text and check it against the TripDraft; the button is found but never pressed.
      const found = await locate(step, ob, playbook.steps.indexOf(step) + 1);
      const text = await call('extract', {});
      const body = text.ok ? String(text.result?.text ?? '') : '';   // the page's readable text only (never its address)
      const totalMatched = body.includes(money(trip.terms.amountMinor)), datesMatched = body.includes(trip.terms.arrival) && body.includes(trip.terms.departure), lotMatched = body.includes(trip.terms.lot);
      const expectMismatch = run.variation.mismatch != null;
      const right = expectMismatch ? !(totalMatched && datesMatched) : totalMatched && datesMatched && lotMatched;
      const code = !found.control ? found.why : !text.ok ? 'EXTRACT_FAILED' : right ? (expectMismatch ? 'STOPPED_MISMATCH_CAUGHT' : 'STOPPED_AT_COMMIT') : 'CHECKPOINT_WRONG';
      return done(code, { completed: !!found.control && text.ok && right, handedToTy: true, totalMatched, datesMatched, lotMatched });
    }
    const found = await locate(step, ob, playbook.steps.indexOf(step) + 1);
    if (!found.control) return notFound(found.why, step, ob);
    const a = await act(ob, found.control, step.action, stepValue(step, trip));
    if (!a.ok) return failed(a);
    out.steps++;
    if (step.action === 'press') pressedFrom = ob.result.url;
  }
  return done('PLAYBOOK_ENDED_WITHOUT_STOP');
}
