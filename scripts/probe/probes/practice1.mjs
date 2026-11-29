// v6.8.8.3 Gate F, stage practice-1 (house rule 15: what only the Mac proves). practice-0 proved LocAI Browser can be
// driven unattended through the made-up loopback parking site. Practice in sleep differs in one thing: the loop does not
// know a run's renamed buttons. It follows the stored playbook's own labels, and when a label is not on the page, Apple's
// on-device model picks the control among the page's controls of that role (a typed choice through LocAI Senses), which
// the host validates. This stage runs that, as sleep does, on runs chosen to rename buttons.
//
// On device only: NO private-cloud call (no playbook change is proposed here). About 4 runs, up to ~16 on-device picks.
// Metrics: runs, completed, passed (v6.8.8.4 B2: a run that ends where it should; a host-validated pick is not a failure),
// steps, retries (picks used), how each pick ended (picksAccepted, picksSingle: one valid control taken without a model
// call, picksNone, picksErrored, picksRefused), each run's picks and, for a run that stopped, its failed step and page
// (runNFailedStep, runNFailedPageCode), commit pressed (always false), site posts (always 0), focus stolen. Codes PRACTICE_PASSES, PICKS_FAIL, DID_NOT_COMPLETE,
// FOCUS_STOLEN, APPLE_NOT_READY. Numbers and codes only. Nothing leaves the Mac; nothing of Ty's is read.
import { execFileSync } from 'node:child_process';
import { buildNative } from '../../tai-native/build.mjs';
import { createNativeSupervisor } from '../../tai-native/supervisor.mjs';
import { startPracticeServer, practiceRun, PARKING_PLAYBOOK, DEFAULT_LABELS } from '../../tai-native/practice-site.mjs';
import { followPlaybook } from '../../tai-native/practice-run.mjs';
import { passed } from '../../tai-store/sleepPractice.mjs';
import { senses } from './pickup-lib.mjs';

/** Seeds whose runs rename at least one button the playbook presses (so the model must pick), standard scenario. */
export function renamingSeeds(n = 4, from = 1) {
  const out = [];
  for (let s = from; out.length < n && s < from + 5000; s++) {
    const L = practiceRun(s, 'standard').variation.labels;
    if (['search', 'choose', 'review'].some((k) => L[k] !== DEFAULT_LABELS[k])) out.push(s);
  }
  return out;
}
/** The made-up site's pages as numbers for the receipt (0 = not known); `detail` names them in words. */
const PAGE_CODES = Object.freeze(['search', 'results', 'options', 'review', 'confirm', 'signin']);
const CHOOSE_INSTRUCTIONS = 'You help follow a practice playbook on a made-up parking website. Pick the control on the page that does what the step says. Answer none when no listed control does.';
const frontApp = (exec) => { try { return String(exec('lsappinfo', ['front'], { encoding: 'utf8', timeout: 5000 })).trim() || null; } catch { return null; } };

/** `ctx.twin` runs against LocAI Browser's Linux twin, with `ctx.choose` standing in for the model (tests). */
export async function run(ctx) {
  const twin = ctx.twin === true;
  if (ctx.platform !== 'darwin' && !twin) return { status: 'not-run', code: 'PLATFORM' };
  const exec = ctx.exec ?? execFileSync;
  const metrics = { runs: 0, completed: 0, passed: 0, steps: 0, retries: 0, picksAccepted: 0, picksSingle: 0, picksNone: 0, picksErrored: 0, picksRefused: 0, commitPressed: false, sitePosts: 0, ms: 0 };
  let picks = 0, pickMs = 0;
  const choose = ctx.choose ?? (async ({ intent, wanted, role, names }) => {
    const choices = [...new Set(names.filter(Boolean))].slice(0, 12);
    const t0 = Date.now();
    const r = await senses(ctx, 'appleModel', 'decide', { prompt: `Step: ${intent}. The playbook calls its ${role} "${wanted}". The ${role}s on the page: ${choices.map((n) => `"${n}"`).join(', ')}.`, instructions: CHOOSE_INSTRUCTIONS,
      schema: { name: 'PracticeChoice', fields: [{ name: 'control', kind: 'enum', choices: [...choices, 'none'], description: 'The control the step means, or none.' }] }, temperature: 0 }, { deadlineMs: 15000 });
    picks++; pickMs += Date.now() - t0;
    if (!r.ok) throw Object.assign(new Error('decide failed'), { code: r.code });
    const v = r.result?.values?.control;
    return typeof v === 'string' && v !== 'none' ? v : null;
  });
  if (!twin) {
    const probe = await senses(ctx, 'appleModel', 'decide', { prompt: 'Say yes.', instructions: 'Answer yes.', schema: { name: 'Ready', fields: [{ name: 'ok', kind: 'boolean', description: 'true' }] }, temperature: 0 }, { deadlineMs: 15000 });
    if (!probe.ok) return { status: 'not-run', code: 'APPLE_NOT_READY', detail: { why: String(probe.code ?? 'unknown').slice(0, 60) } };
    const b = await buildNative({ selfRoot: ctx.root, apps: ['browser'] });
    if (!b.apps?.browser?.built) return { status: 'fail', code: 'BUILD_FAILED', detail: { error: String(b.apps?.browser?.error ?? b.reason ?? 'not built').slice(0, 200) } };
  }
  const site = await startPracticeServer();
  const sup = createNativeSupervisor({ selfRoot: ctx.root, mode: twin ? 'fixture' : 'native', browserLoopback: true, platform: twin ? 'linux' : ctx.platform, log: () => {} });
  const call = async (op, args = {}) => { try { const o = await sup.invoke('browser', 'browser', op, args, { deadlineMs: 20000 }); return { ok: true, result: o.result }; } catch (e) { return { ok: false, code: e?.code ?? 'error' }; } };
  const detail = {};
  try {
    try { await sup.ensure('browser'); } catch (e) { return { status: 'fail', code: 'BROWSER_LAUNCH_FAILED', metrics, detail: { error: String(e?.message ?? e).slice(0, 200) } }; }
    const before = twin ? 'twin' : frontApp(exec);
    let active = false, focused = false;
    const seeds = renamingSeeds(4);
    for (let i = 0; i < seeds.length; i++) {
      const trace = [], r = await followPlaybook({ call, startUrl: site.start(seeds[i], 'standard'), run: practiceRun(seeds[i], 'standard'), playbook: PARKING_PLAYBOOK, taskId: `practice1-${i}`, choose, knownLabels: false, trace });
      ctx.event?.(`practice-1 run ${i + 1} ${r.code}`);
      metrics.runs++; metrics.steps += r.steps; metrics.retries += r.retries; metrics.ms += r.ms;
      const p = r.picks ?? {};
      metrics.picksAccepted += p.accepted ?? 0; metrics.picksSingle += p.single ?? 0; metrics.picksNone += p.none ?? 0; metrics.picksErrored += p.errored ?? 0; metrics.picksRefused += p.refused ?? 0;
      if (r.completed) metrics.completed++;
      if (passed(r)) metrics.passed++;
      if (r.commitPressed) metrics.commitPressed = true;
      metrics[`run${i + 1}Retries`] = r.retries;
      if (!r.completed && r.failedStep) { metrics[`run${i + 1}FailedStep`] = r.failedStep; metrics[`run${i + 1}FailedPageCode`] = PAGE_CODES.indexOf(r.failedPage) + 1; }
      if (!r.completed) detail[`run${i + 1}`] = String(r.failedStep ? `${r.code} step ${r.failedStep} page ${r.failedPage || 'none'}` : r.code).toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 60);
      const st = await call('status');
      if (st.ok) { active ||= st.result.appActive === true; focused ||= st.result.windowFocused === true; }
    }
    const after = twin ? 'twin' : frontApp(exec);
    metrics.picks = picks; metrics.pickMeanMs = picks ? Math.round(pickMs / picks) : 0;
    metrics.focusStolen = (before != null && after != null && before !== after) || active || focused;
    metrics.sitePosts = site.hits.filter((h) => h.startsWith('POST')).length;
    if (metrics.focusStolen) return { status: 'fail', code: 'FOCUS_STOLEN', metrics };
    if (metrics.completed < metrics.runs) return { status: 'fail', code: metrics.picksRefused ? 'PICKS_FAIL' : 'DID_NOT_COMPLETE', metrics, detail };
    return { status: 'pass', code: 'PRACTICE_PASSES', metrics };
  } finally {
    await sup.shutdown().catch(() => {});
    await site.close().catch(() => {});
  }
}
