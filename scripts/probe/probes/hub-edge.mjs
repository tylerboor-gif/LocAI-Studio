// v6.8.7.5 Gate 0 (F1) — stage hub-0: does the Hub reach the bottom of the window? The Hub page writes a numbers-and-flags
// row (suite `hub-edge`, src/utils/hubEdge.ts) whenever its bottom edge changes; this probe asks Ty once to open a job in
// Mission Control, then reads the newest row recorded for this exact commit. Pixels and true/false only.
import { launcher, sleep as realSleep } from './launcher-client.mjs';
import { sourceRows } from './hands-workspace-evidence.mjs';

export const SUITE = 'hub-edge';
export const OWNER_TIME = 'Expected owner time: about one minute.';
export const ASK = 'Hub bottom edge: in LocAI open Hub › Mission Control, click any job in the Jobs list so its Board shows, and leave the window as it is. Answer y when the Board is showing.';
/** Rows written before the question still count: the page writes only when the edge changes, and Ty may already be there. */
export const LOOK_BACK_MS = 30 * 60_000;
export const WAIT_MS = 45_000;
const EVERY_MS = 3_000, SAY_EVERY_MS = 15_000, TOLERANCE_PX = 1;

const nowOf = ctx => (ctx.now ?? Date.now)();
const sleepOf = ctx => ctx.sleep ?? realSleep;
const say = (ctx, t) => { try { (ctx.out ?? process.stdout).write(`${t}\n`); } catch { /* no terminal */ } };
const yes = a => ['y', 'yes'].includes(String(a ?? '').trim().toLowerCase());
const num = v => (Number.isFinite(v) ? Math.round(v) : -1);

/** The newest row for this commit, preferring one taken with a Board on screen. */
export function pickEdgeRow(rows) {
  const edge = rows.filter(r => r.event === 'hub-edge' && r.metrics && typeof r.metrics === 'object').sort((a, b) => a.at - b.at);
  return edge.filter(r => r.metrics.hasBoard === true).at(-1) ?? edge.at(-1) ?? null;
}

export function classifyEdge(row, rowCount = row ? 1 : 0) {
  const m = row?.metrics ?? {};
  const metrics = {
    rows: rowCount, windowHeight: num(m.windowHeight), hubGap: num(m.hubGap), jobsGap: num(m.jobsGap), boardGap: num(m.boardGap),
    mountGap: Number.isFinite(m.windowHeight) && Number.isFinite(m.mountBottom) && m.mountBottom >= 0 ? Math.max(0, Math.round(m.windowHeight - m.mountBottom)) : -1,
    hasBoard: m.hasBoard === true, reachesEdge: m.reachesEdge === true,
  };
  if (!row) return { status: 'not-run', code: 'NO_EDGE_ROW', metrics };
  if (!metrics.hasBoard) return { status: 'not-run', code: 'NO_BOARD_SHOWN', metrics };
  const short = [metrics.hubGap, metrics.jobsGap, metrics.mountGap].some(g => g > TOLERANCE_PX);
  return short ? { status: 'fail', code: 'HUB_SHORT_OF_EDGE', metrics } : { status: 'pass', code: 'REACHES_EDGE', metrics };
}

async function readEdgeRows(ctx, since) {
  const r = await launcher(ctx, `/tai/telemetry/bench?suite=${SUITE}&limit=500&since=${Math.max(0, Math.floor(since))}`);
  if (r.notRunning) return { notRunning: true, rows: [] };
  if (!r.ok) return { rows: [] };
  return { rows: sourceRows(r.body.runs, ctx.identity, since, SUITE) };
}

export async function run(ctx) {
  say(ctx, OWNER_TIME);
  const ping = await launcher(ctx, '/tai/telemetry/retention');
  if (ping.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const since = nowOf(ctx) - (ctx.lookBackMs ?? LOOK_BACK_MS);
  if (!yes(await ctx.ask(`${ASK} [y/s]`))) return { status: 'not-run', code: 'OWNER_SKIPPED' };
  const t0 = nowOf(ctx), limit = ctx.waitMs ?? WAIT_MS;
  let nextSay = 0, read = { rows: [] }, row = null;
  for (;;) {
    read = await readEdgeRows(ctx, since);
    if (read.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
    row = pickEdgeRow(read.rows);
    const waited = nowOf(ctx) - t0;
    if (row?.metrics?.hasBoard === true || waited >= limit) break;
    if (waited >= nextSay) {
      say(ctx, `Waiting for the Hub page's edge reading for this commit (${Math.round(waited / 1000)} s so far, giving up after ${Math.round(limit / 1000)} s): ${row ? 'a reading arrived, but without a Board on screen' : 'no reading yet. If this stays, restart LocAI so it runs this commit'}.`);
      nextSay += ctx.sayEveryMs ?? SAY_EVERY_MS;
    }
    await sleepOf(ctx)(ctx.everyMs ?? EVERY_MS);
  }
  const out = classifyEdge(row, read.rows.filter(r => r.event === 'hub-edge').length);
  return { ...out, metrics: { ...out.metrics, waitedMs: Math.round(nowOf(ctx) - t0) } };
}
