// v6.8.8.3 Gate F, stage practice-0 (probe first, house rule 15): can LocAI Browser load a loopback practice page in a
// window that is never brought forward, and be driven through whole runs with no one at the keyboard?
//
// It builds LocAI Browser if needed, starts it through the real supervisor with loopback pages allowed, starts the
// practice site on 127.0.0.1 (scripts/tai-native/practice-site.mjs: a made-up parking site, nothing real), and follows
// the stock playbook through three randomised runs (a standard booking, one with the site's variations, and the
// sign-in hand-off) with the host's own loop (practice-run.mjs). It never asks LocAI Browser to show its window, never
// presses the commit step, and reads which app is in front before and after.
//
// Metrics: completed (runs that ended where they should), steps, the time, whether focus was stolen, whether the
// window became visible or active, and owner-input pauses. Codes: RUNS_UNATTENDED, FOCUS_STOLEN, DID_NOT_COMPLETE.
// Numbers and codes only. Nothing leaves the Mac; nothing of Ty's is read.
import { execFileSync } from 'node:child_process';
import { buildNative } from '../../tai-native/build.mjs';
import { createNativeSupervisor } from '../../tai-native/supervisor.mjs';
import { startPracticeServer, practiceRun } from '../../tai-native/practice-site.mjs';
import { followPlaybook } from '../../tai-native/practice-run.mjs';

export const RUNS = Object.freeze([[11, 'standard'], [6, 'standard'], [4, 'owner-handoff']]);
const code = (s) => String(s).toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 60);
/** The app in front, as macOS names it (an opaque id; compared, never posted). */
const frontApp = (exec) => { try { return String(exec('lsappinfo', ['front'], { encoding: 'utf8', timeout: 5000 })).trim() || null; } catch { return null; } };

/** `ctx.twin` runs the same steps against LocAI Browser's Linux twin (tests). */
export async function run(ctx) {
  const twin = ctx.twin === true;
  if (ctx.platform !== 'darwin' && !twin) return { status: 'not-run', code: 'PLATFORM' };
  const exec = ctx.exec ?? execFileSync;
  if (!twin) {
    ctx.event?.('practice-0 building LocAI Browser');
    const b = await buildNative({ selfRoot: ctx.root, apps: ['browser'] });
    if (!b.apps?.browser?.built) return { status: 'fail', code: 'BUILD_FAILED', detail: { error: String(b.apps?.browser?.error ?? b.reason ?? 'not built').slice(0, 200) } };
  }
  const site = await startPracticeServer();
  const sup = createNativeSupervisor({ selfRoot: ctx.root, mode: twin ? 'fixture' : 'native', browserLoopback: true, platform: twin ? 'linux' : ctx.platform, log: () => {} });
  const call = async (op, args = {}) => { try { const o = await sup.invoke('browser', 'browser', op, args, { deadlineMs: 20000 }); return { ok: true, result: o.result }; } catch (e) { return { ok: false, code: e?.code ?? 'error' }; } };
  const metrics = { runs: RUNS.length, completed: 0, steps: 0, ms: 0, ownerInputPauses: 0, commitPressed: false };
  const detail = {};
  try {
    try { await sup.ensure('browser'); } catch (e) { return { status: 'fail', code: 'BROWSER_LAUNCH_FAILED', metrics, detail: { error: String(e?.message ?? e).slice(0, 200) } }; }
    const before = twin ? 'twin' : frontApp(exec);
    let visible = false, active = false, focused = false;
    for (let i = 0; i < RUNS.length; i++) {
      const [seed, scenario] = RUNS[i], r = await followPlaybook({ call, startUrl: site.start(seed, scenario), run: practiceRun(seed, scenario), taskId: `practice0-${i}` });
      ctx.event?.(`practice-0 run ${i + 1} ${r.code}`);
      metrics[`run${i + 1}Completed`] = r.completed; metrics[`run${i + 1}Steps`] = r.steps; metrics[`run${i + 1}Ms`] = r.ms;
      metrics[`run${i + 1}NavWaits`] = r.navWaits;
      // v6.8.8.3 corrective G1: a stop names its step, the page it was on and how many controls had the step's role (the
      // made-up practice site's page names and counts only), so the next receipt says where a label was not found.
      if (r.completed) metrics.completed++; else detail[`run${i + 1}`] = code(r.failedStep ? `${r.code} step ${r.failedStep} page ${r.failedPage || 'none'} same role ${r.sameRole}` : r.code);
      metrics.steps += r.steps; metrics.ms += r.ms; metrics.ownerInputPauses += r.ownerInputPauses; if (r.commitPressed) metrics.commitPressed = true;
      const st = await call('status');
      if (st.ok) { visible ||= st.result.windowVisible === true; active ||= st.result.appActive === true; focused ||= st.result.windowFocused === true; }
    }
    const after = twin ? 'twin' : frontApp(exec);
    metrics.frontAppKnown = before != null && after != null;
    metrics.focusStolen = (before != null && after != null && before !== after) || active || focused;
    metrics.windowVisible = visible; metrics.appActive = active; metrics.windowFocused = focused;
    metrics.sitePosts = site.hits.filter((h) => h.startsWith('POST')).length;   // the site was never sent a submission
    const all = metrics.completed === RUNS.length;
    if (!all) return { status: 'fail', code: 'DID_NOT_COMPLETE', metrics, detail };
    if (metrics.focusStolen) return { status: 'fail', code: 'FOCUS_STOLEN', metrics };
    return { status: 'pass', code: 'RUNS_UNATTENDED', metrics };
  } finally {
    await sup.shutdown().catch(() => {});
    await site.close().catch(() => {});
  }
}
