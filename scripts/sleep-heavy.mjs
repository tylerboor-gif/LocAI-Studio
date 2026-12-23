// ── scripts/sleep-heavy.mjs (v6.8.8.6 session 4, Gate M) — one overnight-style sleep pass, now, on request ──
//
//   node scripts/sleep-heavy.mjs
//
// Asks the running launcher for one pass with the heavier step (POST /tai/sleep/run-now { heavy: true }) and waits for it
// to finish: no time limit of its own (house rule: no outer timeouts). The pass keeps the night's caps (3 drafted lessons a
// night, 40 private-cloud calls in 24 hours) and never runs while a conversation is live, while Pause is on or with idle
// work off: then it says why and does nothing. A conversation started while it runs stops it (it says so). It prints how
// long it took, the private-cloud calls it made, and what the heavier step did. Codes and counts only. Needs LocAI running.
const LAUNCHER = 'http://127.0.0.1:8890';
const H = { 'x-locai-client': 'locai-app', 'content-type': 'application/json' };

const WHY = { conversation: 'a conversation is going on', paused: 'sleep is paused (Check-up › System & Spend › Sleep)', 'idle-work-off': '“Idle work” is off', 'memory-critical': 'the Mac is short of memory' };
const STOP = { kept: 'kept a change (Check-up › System & Spend › Sleep shows it with Undo)', 'nothing-to-try': 'had nothing to work on', 'no-draft': 'drafted nothing', unsupported: 'found no edit the runs supported',
  'composed-failed': 'the composed change failed its re-run', 'set-lost': 'the change would have cost the routing set a case', 'check-unavailable': 'a check could not run; it waits for the next night',
  cap: 'the night’s drafts are used up', conversation: 'stopped for a conversation' };
const took = (ms) => (!Number.isFinite(ms) ? '?' : ms < 90_000 ? `${Math.round(ms / 1000)} s` : `${Math.round(ms / 60_000)} min`);

/** The lines to print for the run's answer and the pass it made (from /tai/sleep/history). Pure. */
export function heavyRunLines(r, pass = null) {
  if (!r || r.ran === false) return [`No pass ran: ${WHY[r?.why] ?? r?.why ?? 'the launcher did not say why'}.`];
  const lines = [`Took ${took(r.tookMs)}; ${r.pccCalls ?? 0} private-cloud call${r.pccCalls === 1 ? '' : 's'}.`];
  if (r.yielded) lines.push(`It stopped (${WHY[r.yielded] ?? r.yielded}); the rest waits for the next pass.`);
  const h = pass?.heavy;
  lines.push(!h ? 'The heavier step did not run.' : `The heavier step ${STOP[h.stop] ?? (h.stop ? `stopped (${h.stop})` : 'did not finish')}${h.cases ? `: ${h.candidates ?? 0} candidates on ${h.cases} cases, ${h.decisions ?? 0} decisions` : ''}.`);
  lines.push(`${r.changes?.length ?? r.changes ?? 0} change(s) in this pass.`);
  return lines;
}

async function main() {
  const t0 = Date.now();
  console.log('Asking LocAI for one overnight-style sleep pass now. This waits until it finishes.');
  let r;
  try { r = await (await fetch(`${LAUNCHER}/tai/sleep/run-now`, { method: 'POST', headers: H, body: JSON.stringify({ heavy: true }) })).json(); }
  catch (e) { console.error(e?.cause?.code === 'ECONNREFUSED' ? 'LocAI is not running: start it (npm run dev) and try again.' : `The launcher did not answer: ${e?.message ?? e}`); process.exitCode = 1; return; }
  if (r?.ran !== false && !Number.isFinite(r?.tookMs)) r = { ...r, tookMs: Date.now() - t0 };
  let pass = null;
  if (r?.passId) { try { const h = await (await fetch(`${LAUNCHER}/tai/sleep/history?days=1`, { headers: H })).json(); pass = (h?.passes ?? []).find(p => p.passId === r.passId) ?? null; } catch { /* the lines say what they can */ } }
  for (const l of heavyRunLines(r, pass)) console.log(l);
}
if (import.meta.url === `file://${process.argv[1]}`) await main();
