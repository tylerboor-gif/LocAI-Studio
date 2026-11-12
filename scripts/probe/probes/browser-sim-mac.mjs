// v6.8.7.1 browse-a / browse-b: LocAI Browser on this Mac, against its fixture pages on 127.0.0.1 (nothing leaves the Mac).
// Builds LocAI Browser.app if needed, starts it through the real supervisor, and runs browser-sim's check list: open and
// observe every fixture, excluded fields, readable text, http-only / download / redirect refused, dialogs, injection
// inert, mutating page makes the observation stale, live and evidence frames. Then measures live frames per second and
// writes one evidence frame to a temporary folder and checks its hash. Numbers and codes only.
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runBrowserSim } from '../../tai-native/browser-sim.mjs';
import { createNativeSupervisor } from '../../tai-native/supervisor.mjs';
import { createBrowserShow } from '../../tai-native/browser-show.mjs';
import { startFixtureServer } from '../../tai-native/browser-fixtures.mjs';

const code = (s) => String(s).toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 60);
/** camelCase metric key (receipt keys must start lowercase): "open-search-results" + "loadMs" → "openSearchResultsLoadMs". */
export const metricKey = (...parts) => parts.map(String).join('-').split(/[^A-Za-z0-9]+/).filter(Boolean).map((w, i) => i ? w[0].toUpperCase() + w.slice(1) : w[0].toLowerCase() + w.slice(1)).join('').slice(0, 48);

/**
 * The browser-sim steps as receipt fields. Metrics: step counts, and each failing step's own numbers. Detail (failing
 * steps only, scrubbed by the kit): `failN` = "<step>=<CODE>", `failNMetrics`, and the step's own explanation
 * (fixture page titles, 127.0.0.1 URLs, refusal codes, compiler lines).
 */
export function simFields(sim) {
  const metrics = { simSteps: sim.steps.length, simPassed: sim.steps.filter(s => s.status === 'pass').length, simFailed: sim.steps.filter(s => s.status === 'fail').length };
  const detail = {};
  let n = 0;
  for (const s of sim.steps) {
    if (s.status === 'pass') continue;
    n++;
    if (n > 6) { detail.moreFailures = String(sim.steps.filter(x => x.status !== 'pass').length - 6); break; }
    detail[`fail${n}`] = `${s.id}=${s.code}`;
    if (Object.keys(s.metrics ?? {}).length) detail[`fail${n}Metrics`] = JSON.stringify(s.metrics);
    for (const [k, v] of Object.entries(s.detail ?? {})) detail[metricKey(`fail${n}`, k)] = typeof v === 'string' ? v : JSON.stringify(v);
    for (const [k, v] of Object.entries(s.metrics ?? {})) if (typeof v === 'number' || typeof v === 'boolean') metrics[metricKey(s.id, k)] = v;
  }
  return { metrics, detail };
}

export async function run(ctx) {
  if (ctx.platform !== 'darwin') return { status: 'not-run', code: 'PLATFORM' };
  ctx.event?.('browser-sim started');
  const sim = await runBrowserSim({ twin: false, root: ctx.root, log: (l) => { const m = /^(PASS|FAIL|NOT-RUN)\s+(\S+)/i.exec(l); if (m) ctx.event?.(`browser-sim step ${m[2]} ${m[1]}`); } });
  const { metrics, detail } = simFields(sim);
  const firstFail = sim.steps.find(s => s.status !== 'pass');
  if (sim.notRun) return { status: 'not-run', code: 'PLATFORM', metrics };
  if (firstFail && (firstFail.id === 'build' || firstFail.id === 'launch' || firstFail.id === 'macos-version')) return { status: 'fail', code: firstFail.code, metrics, detail };

  // Live frames per second and one evidence frame, through the same launcher code (browser-show.mjs).
  const fixtures = await startFixtureServer();
  const sup = createNativeSupervisor({ selfRoot: ctx.root, mode: 'native', browserLoopback: true });
  const dir = mkdtempSync(join(tmpdir(), 'locai-probe-evidence-'));
  const show = createBrowserShow({ supervisor: sup, selfRoot: ctx.root, evidenceDir: dir });
  try {
    await sup.ensure('browser');
    await sup.invoke('browser', 'browser', 'open', { url: fixtures.url('mutating'), taskId: 'probe-browse' }, { deadlineMs: 20000 });
    const t0 = Date.now(); let ticks = 0, last = null;
    while (Date.now() - t0 < 4000) { const f = show.frame(); if (f && f.frameId !== last) { last = f.frameId; ticks++; } await new Promise(r => setTimeout(r, 50)); }
    metrics.liveDistinctFrames = ticks; metrics.liveFramesPerSecond = Math.round((show.status().snapshots / ((Date.now() - t0) / 1000)) * 10) / 10; metrics.liveSnapshots = show.status().snapshots;
    const ev = await show.capture({ taskId: 'probe-browse', purpose: 'outcome', step: 1 });
    const back = show.readEvidence('probe-browse', ev.frameId);
    metrics.evidenceBytes = ev.bytes; metrics.evidenceHashMatches = !!back && back.sha256 === ev.sha256 && createHash('sha256').update(back.bytes).digest('hex') === ev.sha256;
  } catch (e) { metrics.liveOrEvidenceError = true; detail.liveOrEvidenceError = String(e?.message ?? e); if (!firstFail) return { status: 'fail', code: `SHOW_${code(e?.code ?? 'error')}`, metrics, detail }; }
  finally { show.stop(); await sup.shutdown().catch(() => {}); await fixtures.close(); rmSync(dir, { recursive: true, force: true }); }
  if (firstFail) return { status: 'fail', code: firstFail.code === 'OK' ? code(firstFail.id) : firstFail.code, metrics, detail };
  if (!metrics.evidenceHashMatches) return { status: 'fail', code: 'EVIDENCE_HASH_MISMATCH', metrics };
  if (metrics.liveFramesPerSecond > 2.2) return { status: 'fail', code: 'LIVE_OVER_2_PER_SECOND', metrics };
  if (metrics.liveSnapshots < 1) return { status: 'fail', code: 'NO_LIVE_FRAMES', metrics };
  return { status: 'pass', code: 'OK', metrics };
}
