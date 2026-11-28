// ── scripts/tai-native/practice-run.mjs (v6.8.8.3 Gate F) — follow a playbook on the practice site ──
//
// The host's own loop: observe the page, find each step's control by role and label, act through LocAI Browser's
// operations, verify the checkpoint, and STOP at the commit step (it is never pressed: the numbers are checked against
// the synthetic TripDraft and the click is Ty's). No model is involved here; probe stage practice-0 uses it to answer
// one question on Ty's Mac: can LocAI Browser load a loopback page in a window that is never brought forward and be
// driven through a whole run with no one at the keyboard.
import { PARKING_PLAYBOOK, playbookProblems } from './practice-site.mjs';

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
export function findControl(step, elements, run) {
  const label = step.target.label ?? run.variation.labels[step.target.labelKey], forValue = step.target.forValueFrom ? at(run.trip, step.target.forValueFrom) : null;
  const want = forValue ? `${label}: ${forValue}` : label;
  const same = (elements ?? []).filter((e) => e.role === step.target.role && String(e.name ?? '').trim() === want);
  if (!same.length) return { why: 'LABEL_NOT_FOUND' };
  if (same.length > 1) return { why: 'LABEL_AMBIGUOUS' };
  if (!same[0].enabled || same[0].excluded) return { why: 'CONTROL_DISABLED' };
  return { control: same[0] };
}
const pageOf = (url) => /\/practice\/([a-z]+)/.exec(String(url ?? ''))?.[1] ?? '';
const money = (minor) => `$${(minor / 100).toFixed(2)}`;
const codeOf = (c) => String(c ?? 'failed').toUpperCase().replace(/\W+/g, '_');

/**
 * Follow the playbook for one run. `call(op, args)` → { ok, result } | { ok: false, code } is LocAI Browser.
 * `completed` means the run ended where it should: at the commit stop with the numbers checked (matching, or caught as
 * not matching on a mismatch run), or handed to Ty at a sign-in on the hand-off scenario. The commit step is never pressed.
 */
export async function followPlaybook({ call, startUrl, run, playbook = PARKING_PLAYBOOK, taskId = `practice-${run.seed}`, telegraphMs = 0, now = () => Date.now() }) {
  const t0 = now(), out = { completed: false, code: 'NOT_STARTED', steps: 0, retries: 0, ms: 0, page: '', handedToTy: false, totalMatched: false, datesMatched: false, lotMatched: false, commitPressed: false, ownerInputPauses: 0 };
  const done = (code, extra = {}) => ({ ...out, ...extra, code, ms: now() - t0 });
  if (playbookProblems(playbook).length) return done('PLAYBOOK_INVALID');
  const opened = await call('open', { url: startUrl, taskId });
  if (!opened.ok) return done(`OPEN_${codeOf(opened.code)}`);
  const origin = new URL(startUrl).origin, trip = run.trip;
  const act = async (ob, control, kind, value) => call('act', { observationId: ob.result.observationId, ref: control.ref, kind, ...(value !== undefined ? { value } : {}), telegraphMs, expectedOrigin: origin, taskId });
  const failed = (a) => (a.code === 'stale-observation' ? done('OWNER_INPUT', { ownerInputPauses: 1 }) : done(`ACT_${codeOf(a.code)}`));
  for (const step of playbook.steps) {
    let ob = await call('observe');
    if (!ob.ok) return done('OBSERVE_FAILED');
    out.page = pageOf(ob.result.url);
    // The site put an extra confirmation step in the way: press its one button and look again (not a playbook step).
    if (out.page === 'confirm') {
      const c = findControl({ target: { role: 'button', labelKey: 'confirm' } }, ob.result.elements, run);
      if (!c.control) return done(c.why);
      const a = await act(ob, c.control, 'press');
      if (!a.ok) return failed(a);
      out.steps++;
      ob = await call('observe');
      if (!ob.ok) return done('OBSERVE_FAILED');
      out.page = pageOf(ob.result.url);
    }
    if (out.page === 'signin') return done('HANDED_TO_TY', { completed: run.scenario === 'owner-handoff', handedToTy: true });
    if (step.tier === 'commit') {
      // The stop. Read the page's own text and check it against the TripDraft; the button is found but never pressed.
      const found = findControl(step, ob.result.elements, run);
      const text = await call('extract', {});
      const body = text.ok ? String(text.result?.text ?? '') : '';   // the page's readable text only (never its address)
      const totalMatched = body.includes(money(trip.terms.amountMinor)), datesMatched = body.includes(trip.terms.arrival) && body.includes(trip.terms.departure), lotMatched = body.includes(trip.terms.lot);
      const expectMismatch = run.variation.mismatch != null;
      const right = expectMismatch ? !(totalMatched && datesMatched) : totalMatched && datesMatched && lotMatched;
      const code = !found.control ? found.why : !text.ok ? 'EXTRACT_FAILED' : right ? (expectMismatch ? 'STOPPED_MISMATCH_CAUGHT' : 'STOPPED_AT_COMMIT') : 'CHECKPOINT_WRONG';
      return done(code, { completed: !!found.control && text.ok && right, handedToTy: true, totalMatched, datesMatched, lotMatched });
    }
    const found = findControl(step, ob.result.elements, run);
    if (!found.control) return done(found.why);
    const a = await act(ob, found.control, step.action, stepValue(step, trip));
    if (!a.ok) return failed(a);
    out.steps++;
  }
  return done('PLAYBOOK_ENDED_WITHOUT_STOP');
}
