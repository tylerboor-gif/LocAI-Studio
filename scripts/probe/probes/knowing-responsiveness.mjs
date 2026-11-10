// Probe (v6.8.6.5 Gate 5, stage knowing-a): live conversation versus background work on the owner's Mac, measured by the
// running LocAI. Posts numbers only (house rule 1): no question text, no memory content, no answers.
//   1. Idle: memory recall latency (a fixed synthetic question; read only), Qwen first text (a fixed "Say OK."; cancelled
//      right after the first text, so nothing is spoken), Qwen cancel latency.
//   2. Under load: the same, while synthetic sentences are embedded continuously on LocAI Senses (the shared embedder the
//      memory index uses). Nothing is written to the owner's memory, documents or conversations.
//   3. The priority layer's own counters (query wait p95, keyword fallbacks, index yields) from /tai/memory/status.
// "Before and after" on one commit: run once with LocAI started normally, once with `LOCAI_PRIORITY_OFF=1` (priorityOn says
// which). Navigation responsiveness is a browser measurement this probe cannot take (not reported).
import { launcher, sleep } from './launcher-client.mjs';
import { BUDGET } from './ready-voice-lib.mjs';

const QUESTION = 'synthetic probe question about a mixing session';
const LOAD = Array.from({ length: 48 }, (_, i) => `Synthetic background sentence number ${i} about nothing in particular.`);
const pct = (xs, q) => { if (!xs.length) return null; const a = [...xs].sort((x, y) => x - y); return Math.round(a[Math.min(a.length - 1, Math.floor(q * a.length))]); };

async function recallMs(ctx) {
  const t = performance.now();
  const r = await launcher(ctx, '/tai/memory/search', { text: QUESTION, limit: 5 }, 20_000);
  return r.ok ? { ms: performance.now() - t, fallback: r.body?.fallback === 'query-embedding-slow' } : null;
}
/** Exported for the probe test: first-text latency of one fixed local Qwen request, cancelled right after. */
export async function qwenFirstText(ctx) {
  const st = await launcher(ctx, '/tai/local/status');
  if (st.body?.state !== 'ready') return null;
  const f = ctx.fetchImpl ?? fetch;
  const requestId = `probe-${Date.now().toString(36)}`;
  const t = performance.now();
  let first = null, cancelMs = null;
  try {
    // v6.8.6.6: ready-a measured no Qwen sample at all (qwenSamples 0) with "Say OK." and 8 tokens. A short sentence with room
    // to answer, the same shape the overlap probe uses (which did stream), and a refusal is now counted by its HTTP status.
    const res = await f('http://127.0.0.1:8890/tai/local/generate', { method: 'POST', headers: { 'x-locai-client': 'locai-app', 'content-type': 'application/json' }, body: JSON.stringify({ requestId, messages: [{ role: 'system', content: 'Answer plainly in full sentences.' }, { role: 'user', content: 'Say that the parking garage is open.' }], maxTokens: 48 }), signal: AbortSignal.timeout(60_000) });
    if (!res.ok || !res.body) return { refused: res.status || 1 };
    // v6.8.6.6 corrective: the stream is NDJSON. The worker writes `{"type": "text", ...}` (Python's default separators put a
    // space after the colon), so matching the compact string `"type":"text"` never found a first text and the probe recorded
    // zero Qwen samples while ready-voice-overlap, which parses each line, saw 121. Parse each line, as the overlap probe does.
    const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '';
    while (first === null) {
      const { value, done } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let i; while (first === null && (i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        let e; try { e = JSON.parse(line); } catch { continue; }
        if (e.type === 'text') first = performance.now() - t;
      }
    }
    const c0 = performance.now();
    await launcher(ctx, '/tai/local/cancel', { requestId, cause: 'probe' });
    await reader.cancel().catch(() => undefined);
    cancelMs = performance.now() - c0;
  } catch { return { refused: 1 }; }
  return first === null ? { refused: 0 } : { first, cancelMs };
}
async function phase(ctx, n) {
  const recall = [], fallbacks = [], first = [], cancels = []; let refusedStatus = null;
  for (let i = 0; i < n; i++) {
    const r = await recallMs(ctx); if (r) { recall.push(r.ms); fallbacks.push(r.fallback ? 1 : 0); }
    const q = await qwenFirstText(ctx);
    if (q && q.first != null) { first.push(q.first); if (q.cancelMs != null) cancels.push(q.cancelMs); }
    else if (q && refusedStatus === null) refusedStatus = q.refused;   // 0: answered without any text event
    await sleep(200);
  }
  return { recallP50: pct(recall, 0.5), recallP95: pct(recall, 0.95), recallFallbacks: fallbacks.reduce((a, b) => a + b, 0), firstTextP50: pct(first, 0.5), firstTextP95: pct(first, 0.95), cancelP95: pct(cancels, 0.95), samples: recall.length, qwenSamples: first.length, qwenRefusedStatus: refusedStatus };
}

export async function run(ctx) {
  const status = await launcher(ctx, '/tai/memory/status');
  if (status.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!status.ok) return { status: 'fail', code: `HTTP_${status.status || 'ERROR'}` };
  const priorityOn = (status.body?.priority?.queryWaitBoundMs ?? 0) < 1e8;
  const idle = await phase(ctx, 6);
  // Background load on the shared embedder (synthetic sentences; LocAI Senses "language embed", governed by consent).
  let loading = true, loadCalls = 0, loadRefused = false;
  const loader = (async () => {
    while (loading) {
      const r = await launcher(ctx, '/tai/native/invoke', { app: 'senses', module: 'language', op: 'embed', args: { sentences: LOAD, language: 'en' } }, 30_000);
      if (r.body?.t !== 'result') { loadRefused = true; break; }
      loadCalls++;
    }
  })();
  await sleep(500);
  const load = loadRefused ? null : await phase(ctx, 6);
  loading = false; await loader;
  const after = (await launcher(ctx, '/tai/memory/status')).body?.priority ?? {};
  const metrics = { priorityOn, loadCalls,
    idleRecallP50Ms: idle.recallP50, idleRecallP95Ms: idle.recallP95, idleFirstTextP50Ms: idle.firstTextP50, idleFirstTextP95Ms: idle.firstTextP95, idleCancelP95Ms: idle.cancelP95,
    ...(load ? { loadRecallP50Ms: load.recallP50, loadRecallP95Ms: load.recallP95, loadRecallKeywordFallbacks: load.recallFallbacks, loadFirstTextP50Ms: load.firstTextP50, loadFirstTextP95Ms: load.firstTextP95, loadCancelP95Ms: load.cancelP95 } : {}),
    queryWaitP95Ms: after.queryWaitP95Ms ?? null, keywordFallbacks: after.keywordFallbacks ?? null, indexYields: after.indexYields ?? null, qwenSamples: idle.qwenSamples, ...(load ? { qwenSamplesLoad: load.qwenSamples } : {}), qwenRefusedStatus: idle.qwenRefusedStatus ?? load?.qwenRefusedStatus ?? null };
  for (const k of Object.keys(metrics)) if (metrics[k] === null) delete metrics[k];
  if (!idle.samples) return { status: 'fail', code: 'RECALL_UNAVAILABLE', metrics };
  if (loadRefused) return { status: 'not-run', code: 'LOAD_NOT_PERMITTED', metrics };   // Language consent off: no load phase
  // v6.8.6.6 provisional regression budget (ready-voice-lib BUDGET): judged under load, with priority on. A number that was
  // not measured is not a pass for it: no Qwen sample under load is NOT RUN, never an in-budget result.
  if (priorityOn && load) {
    const over = [[load.firstTextP95, BUDGET.firstTextP95Ms, 'FIRST_TEXT'], [load.cancelP95, BUDGET.cancelP95Ms, 'CANCEL'], [load.recallP95, BUDGET.recallP95Ms, 'RECALL']].find(([v, b]) => typeof v === 'number' && v > b);
    if (over) return { status: 'fail', code: `OVER_BUDGET_${over[2]}`, metrics };
    if (!load.qwenSamples) return { status: 'not-run', code: 'NO_QWEN_SAMPLE_UNDER_LOAD', metrics };
  }
  return { status: 'pass', code: priorityOn ? 'MEASURED_PRIORITY_ON' : 'MEASURED_PRIORITY_OFF', metrics };
}
