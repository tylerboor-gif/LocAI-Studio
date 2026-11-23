// v6.8.7.5 Gate 3 — shared reading for stage hub-1: the newest numbers-and-flags row the Hub page wrote for this exact
// commit (src/utils/hubProbeRows.ts), with a wait that says what it waits for. Never spends, creates or sends.
import { launcher, sleep as realSleep } from './launcher-client.mjs';
import { sourceRows } from './hands-workspace-evidence.mjs';

export const LOOK_BACK_MS = 60 * 60_000;
export const WAIT_MS = 45_000;
const EVERY_MS = 3_000, SAY_EVERY_MS = 15_000;

export const nowOf = ctx => (ctx.now ?? Date.now)();
export const say = (ctx, t) => { try { (ctx.out ?? process.stdout).write(`${t}\n`); } catch { /* no terminal */ } };
export const yes = a => ['y', 'yes'].includes(String(a ?? '').trim().toLowerCase());
export const count = v => (Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0);

async function readRows(ctx, suite, since) {
  const r = await launcher(ctx, `/tai/telemetry/bench?suite=${suite}&limit=500&since=${Math.max(0, Math.floor(since))}`);
  if (r.notRunning) return { notRunning: true, rows: [] };
  if (!r.ok) return { rows: [] };
  return { rows: sourceRows(r.body.runs, ctx.identity, since, suite).filter(x => x.event === suite && x.metrics && typeof x.metrics === 'object').sort((a, b) => a.at - b.at) };
}

/**
 * Ask once, then read the newest row of `suite` for this commit until `ready(row)` or the wait ends.
 * Returns { notRunning } | { skipped } | { needsOwner } | { row, rows, waitedMs }.
 */
export async function askAndRead(ctx, { suite, ask, ready, waitingFor }) {
  const ping = await launcher(ctx, '/tai/telemetry/retention');
  if (ping.notRunning) return { notRunning: true };
  if (!ctx.ask) return { needsOwner: true };
  const since = nowOf(ctx) - (ctx.lookBackMs ?? LOOK_BACK_MS);
  if (!yes(await ctx.ask(`${ask} [y/s]`))) return { skipped: true };
  const t0 = nowOf(ctx), limit = ctx.waitMs ?? WAIT_MS;
  let nextSay = 0, read = { rows: [] }, row = null;
  for (;;) {
    read = await readRows(ctx, suite, since);
    if (read.notRunning) return { notRunning: true };
    row = read.rows.at(-1) ?? null;
    const waited = nowOf(ctx) - t0;
    if ((row && ready(row.metrics)) || waited >= limit) break;
    if (waited >= nextSay) {
      say(ctx, `Waiting for ${waitingFor} (${Math.round(waited / 1000)} s so far, giving up after ${Math.round(limit / 1000)} s): ${row ? 'a reading arrived but is not complete yet' : 'no reading for this commit yet. If this stays, restart LocAI so it runs this commit'}.`);
      nextSay += ctx.sayEveryMs ?? SAY_EVERY_MS;
    }
    await (ctx.sleep ?? realSleep)(ctx.everyMs ?? EVERY_MS);
  }
  return { row, rows: read.rows.length, waitedMs: Math.round(nowOf(ctx) - t0) };
}

/** v6.8.7.5 Gate 5 — the newest row of another suite for this commit, without asking again (null when there is none). */
export async function newestRow(ctx, suite, pick = () => true) {
  const read = await readRows(ctx, suite, nowOf(ctx) - (ctx.lookBackMs ?? LOOK_BACK_MS));
  return read.rows.filter(r => pick(r.metrics)).at(-1) ?? null;
}

/** v6.8.8 Gate 0b (item 4): what was running in the longest freezes, as the page stored it beside the row's counts
 *  (src/utils/perf/longTasks.ts). Passed on as the result's `freezes`; scripts/probe/receipt.mjs keeps only its fixed
 *  shape (names and numbers) and only for probes marked "freezes" in the probe list. Nothing when the row has none. */
export const freezesOf = row => (row?.freezes && typeof row.freezes === 'object' ? { freezes: row.freezes } : {});

/** The common not-run answers, or null to carry on. */
export function notRunOf(r) {
  if (r.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (r.needsOwner) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  if (r.skipped) return { status: 'not-run', code: 'OWNER_SKIPPED' };
  return null;
}
