// ── scripts/tai-store/sleepPractice.mjs (v6.8.8.3 Gate F) — practice while she sleeps, and playbook changes from it ──
//
// One or two randomised runs of the made-up parking site a pass (scripts/tai-native/practice-site.mjs), in LocAI Browser
// on loopback (never Ty's browser, never a real site), following the stored playbook with the host's own loop
// (practice-run.mjs). The commit step is never pressed (a stop; commitRules.ts still refuses it in the app).
//
//   · A run that fails, or else one that needed picks (the playbook's names were not on the page), has its step trace read
//     by the private cloud, which may propose one playbook change: another name for one step's control, taken from the
//     names that step saw. (v6.8.8.4 B2: a run passes when it ends where it should; a host-validated pick is the loop
//     working, not a failure. The retry limit is gone: with it, three of four renaming seeds could not pass at all.)
//   · The change is replayed: that run again, and HELD_OUT other runs. It is kept only when that run now passes with fewer
//     steps and picks (or passes at all, when it had failed), the held-out runs all pass, and their steps and picks do not grow. Kept: change kind `playbook`, with the
//     playbook before it (Undo puts it back) and its watch (the practice pass rate over the next WATCH_RUNS runs).
//   · Everything here is the made-up site's page and control names and numbers. Nothing of Ty's is read or written.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_LABELS, PARKING_PLAYBOOK, PRACTICE_SCENARIOS, playbookProblems, practiceRun } from '../tai-native/practice-site.mjs';
import { followPlaybook } from '../tai-native/practice-run.mjs';

export const PRACTICE_RUNS_PER_PASS = 2;
export const HELD_OUT = 3;
export const WATCH_RUNS = 6;
export const PRACTICE_TASK = PARKING_PLAYBOOK.task;

/** `.locai/tai/playbooks/<task>.json`: { rev, playbook }. The stock playbook until practice changes it. */
export function playbookStore(dir) {
  const file = (task) => join(dir, `${String(task).replace(/[^a-z0-9-]/gi, '')}.json`);
  const read = (task = PRACTICE_TASK) => {
    try { const j = JSON.parse(readFileSync(file(task), 'utf8')); if (j?.playbook && !playbookProblems(j.playbook).length) return { rev: Number(j.rev) || 0, playbook: j.playbook }; } catch { /* none yet */ }
    return { rev: 0, playbook: PARKING_PLAYBOOK };
  };
  const write = (playbook) => {
    const problems = playbookProblems(playbook);
    if (problems.length) throw Object.assign(new Error(`Not a valid playbook: ${problems[0]}`), { code: 'playbook-invalid' });
    const next = { rev: read(playbook.task).rev + 1, playbook };
    mkdirSync(dir, { recursive: true });
    const f = file(playbook.task), tmp = `${f}.tmp`;
    writeFileSync(tmp, JSON.stringify(next, null, 2), { mode: 0o600 }); renameSync(tmp, f);
    return next;
  };
  return { read, write, exists: (task = PRACTICE_TASK) => existsSync(file(task)) };
}

/** A run passed: it ended where it should (the commit stop with its numbers checked, or handed to Ty at a sign-in). */
export const passed = (r) => r.completed === true;
/** What a run cost: its steps and the picks it needed. */
const cost = (r) => r.steps + r.retries;
const seedOf = (rand) => 1 + Math.floor(rand() * 2 ** 31);

/**
 * One practice run in an open session `b` = { call(op, args), start(seed, scenario), close() } (LocAI Browser on
 * loopback and the site, opened once per step by `browser()`). `choose` is the model's typed pick (or null).
 */
export async function practiceOnce({ b, playbook, seed, scenario, choose = null }) {
  const trace = [];
  const r = await followPlaybook({ call: b.call, startUrl: b.start(seed, scenario), run: practiceRun(seed, scenario), playbook, taskId: `practice-sleep-${seed}`, choose, knownLabels: false, trace });
  return { seed, scenario, ...r, trace };
}

/* ── the private cloud's proposal ─────────────────────────────────────────────────────────────────────────────────── */
export const PROPOSE_INSTRUCTIONS = 'You improve a practice playbook for a made-up parking website. Steps name controls by label. Given the step that went wrong and the names of the controls that step saw on the page, answer with JSON only: {"step": <step number>, "label": "<one of the names listed for that step, exactly>"} to add that name as another label for the step, or {"step": 0} when no listed name is the control the step means.';
export function proposeMessages(trace, playbook) {
  const lines = trace.filter((t) => t.found !== 'label' && t.step > 0).slice(0, 6)
    .map((t) => `Step ${t.step} (${t.intent}) wanted "${t.wanted}" on the ${t.page} page; ${t.found === 'chosen' ? `the model chose "${t.chosen}"` : t.found === 'single' ? `the page's only such control, "${t.chosen}", was taken` : 'nothing matched'}. Controls of that kind on the page: ${(t.names ?? []).map((n) => `"${n}"`).join(', ') || 'none'}.`);
  const steps = playbook.steps.map((s, i) => `${i + 1}. ${s.intent} (${s.target.role} "${s.target.label ?? s.target.labelKey}"${s.target.labels?.length ? `, also ${s.target.labels.map((l) => `"${l}"`).join(', ')}` : ''})`);
  return [{ role: 'system', content: PROPOSE_INSTRUCTIONS }, { role: 'user', content: `The playbook:\n${steps.join('\n')}\n\nWhat happened:\n${lines.join('\n')}` }];
}
/**
 * The proposed playbook, or null with why. Grounded: the name must be one the step saw on the page (a row's button name
 * loses its ": <row>" ending), the step may not be the commit step, and nothing else changes.
 */
export function parseProposal(text, playbook, trace) {
  const m = /\{[\s\S]*\}/.exec(String(text ?? ''));
  let v = null; try { v = m ? JSON.parse(m[0]) : null; } catch { v = null; }
  const n = Number(v?.step);
  if (!v || !Number.isInteger(n) || n === 0) return { why: 'no-change' };
  const step = playbook.steps[n - 1];
  if (!step || step.tier === 'commit') return { why: 'not-a-changeable-step' };
  const seen = new Set(trace.filter((t) => t.step === n).flatMap((t) => t.names ?? []).map((x) => String(x).replace(/:\s.*$/, '').trim()));
  const label = String(v.label ?? '').replace(/:\s.*$/, '').trim();
  if (!label || !seen.has(label)) return { why: 'label-not-seen' };
  const have = [step.target.label ?? DEFAULT_LABELS[step.target.labelKey], ...(step.target.labels ?? [])].filter(Boolean);
  if (have.includes(label)) return { why: 'already-known' };
  const next = { ...playbook, version: (Number(playbook.version) || 1) + 1, steps: playbook.steps.map((s, i) => (i === n - 1 ? { ...s, target: { ...s.target, labels: [...(s.target.labels ?? []), label].slice(-8) } } : s)) };
  if (playbookProblems(next).length) return { why: 'invalid' };
  return { playbook: next, step: n, label };
}

/** The replay: the failing run again and the held-out runs, each with the current and the proposed playbook. */
export async function replay({ b, current, proposed, failing, heldOut, choose = null }) {
  const run = (pb, r) => practiceOnce({ b, playbook: pb, seed: r.seed, scenario: r.scenario, choose });
  const fixed = await run(proposed, failing);
  const before = [], after = [];
  for (const h of heldOut) { before.push(await run(current, h)); after.push(await run(proposed, h)); }
  const total = (rs) => rs.reduce((n, r) => n + cost(r), 0);
  // A run that had passed with picks is improved only when the change makes it cheaper.
  const better = passed(fixed) && (!passed(failing) || cost(fixed) < cost(failing));
  const keep = better && after.every(passed) && total(after) <= total(before);
  return { keep, fixed: passed(fixed), heldOutPassed: after.filter(passed).length, heldOut: heldOut.length, costBefore: total(before), costAfter: total(after),
    why: !passed(fixed) ? 'failing-run-still-fails' : !better ? 'no-fewer-picks' : !after.every(passed) ? 'held-out-run-fails' : total(after) > total(before) ? 'steps-or-retries-grew' : null };
}

/**
 * The sleep step. Returns { runs: [{ scenario, passed, steps, retries, why }], change?: { playbook, previous, step,
 * label, replay } } — the caller records the runs, records the change (kind `playbook`) and writes it.
 * `propose(messages)` → { text } | { text: null } is the private cloud (inside the pass's budget).
 */
export async function practiceStep({ store, browser, choose = null, propose = null, rand = Math.random, runs = PRACTICE_RUNS_PER_PASS, signal = null }) {
  const { playbook } = store.read(PRACTICE_TASK);
  const out = { runs: [] };
  let b = null;
  try { b = await browser(); } catch (e) { out.unavailable = String(e?.code ?? e?.message ?? 'browser').slice(0, 60); return out; }
  try { return await stepWith(b); } finally { await Promise.resolve(b.close?.()).catch(() => {}); }
  async function stepWith(b) {
  let failing = null;
  for (let i = 0; i < runs; i++) {
    if (signal?.aborted) return out;
    const scenario = PRACTICE_SCENARIOS[Math.floor(rand() * PRACTICE_SCENARIOS.length)], seed = seedOf(rand);
    const r = await practiceOnce({ b, playbook, seed, scenario, choose });
    out.runs.push({ scenario, seed, passed: passed(r), steps: r.steps, retries: r.retries, why: passed(r) ? null : r.code, commitPressed: r.commitPressed === true });
    if (!passed(r) && !failing?.failed) failing = { ...r, failed: true };
    else if (!failing && r.retries > 0) failing = r;   // passed, but the playbook's names were not on the page
  }
  if (!failing || !propose || signal?.aborted) return out;
  const asked = await propose(proposeMessages(failing.trace, playbook));
  if (asked?.text == null) { out.proposal = { why: asked?.why ?? 'private-cloud-unavailable' }; return out; }
  const p = parseProposal(asked.text, playbook, failing.trace);
  if (!p.playbook) { out.proposal = { why: p.why }; return out; }
  const heldOut = Array.from({ length: HELD_OUT }, () => ({ seed: seedOf(rand), scenario: 'standard' }));
  const rp = await replay({ b, current: playbook, proposed: p.playbook, failing, heldOut, choose });
  out.proposal = { step: p.step, label: p.label, ...rp };
  if (rp.keep && !signal?.aborted) out.change = { playbook: p.playbook, previous: playbook, step: p.step, label: p.label, replay: rp };
  return out;
  }
}

/** The watch of a kept playbook change: practice runs since it, against the pass rate before it. */
export function playbookWatch({ change, runs }) {
  const after = runs.filter((r) => r.at > change.at), before = runs.filter((r) => r.at <= change.at).slice(-WATCH_RUNS * 2);
  const rate = (rs) => (rs.length ? rs.filter((r) => r.passed).length / rs.length : null);
  const a = rate(after), b = rate(before);
  const verdict = after.length < WATCH_RUNS ? 'watching' : b != null && a < b ? 'revert' : 'proven';
  return { verdict, after: { n: after.length, rate: a }, before: { n: before.length, rate: b } };
}
