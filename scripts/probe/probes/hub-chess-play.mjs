// v6.8.7.5 Gate 5 — stage hub-chess, part `play`: Ty opens the artifact the job made and plays three moves, letting the
// model reply each time. The viewer's Host line writes what the page asked the host for (suite `hub-play`,
// src/utils/hubProbeRows.ts playRow). It passes only if a live model call completed (the other side moved).
// It also reports, for the Gate 3b Hold (first-open flicker), the viewer's counts from the first five seconds of the first
// open (suite `hub-open`): stage height changes, frame size reports and scrollbar toggles. Counts only; nothing is changed.
import { askAndRead, newestRow, notRunOf, say, count } from './hub-rows.mjs';

export const SUITE = 'hub-play';
export const OPEN_SUITE = 'hub-open';
export const OWNER_TIME = 'Expected owner time: about two minutes.';
export const ASK = 'Play: in LocAI open Hub › Mission Control › the job you just made › Open artifact, play three moves and let the other side reply each time, and leave the artifact open. Answer y when you have played.';

const COUNTS = ['receipts', 'liveModelCompleted', 'modelRefused', 'modelFailed', 'stateSaved', 'stateRead', 'undeclared', 'permissionDenied'];

export function classifyPlay(row, rows = row ? 1 : 0, open = null) {
  const m = row?.metrics ?? {}, o = open?.metrics ?? null;
  const metrics = {
    rows, ...Object.fromEntries(COUNTS.map(k => [k, count(m[k])])),
    openMeasured: !!o, firstOpen: o?.firstOpen === true,
    stageHeightChanges: count(o?.stageHeightChanges), frameSizeReports: count(o?.frameSizeReports), scrollbarToggles: count(o?.scrollbarToggles),
  };
  if (!row) return { status: 'not-run', code: 'NO_PLAY_ROW', metrics };
  if (!metrics.receipts) return { status: 'fail', code: 'PAGE_ASKED_THE_HOST_FOR_NOTHING', metrics };
  if (metrics.liveModelCompleted) return { status: 'pass', code: metrics.undeclared ? 'MODEL_MOVED_BUT_A_CALL_WAS_UNDECLARED' : 'MODEL_MOVED', metrics };
  const code = metrics.undeclared ? 'CALL_UNDECLARED' : metrics.permissionDenied ? 'PERMISSION_DENIED' : metrics.modelRefused ? 'MODEL_REFUSED' : metrics.modelFailed ? 'MODEL_CALL_FAILED' : 'MODEL_NEVER_ASKED';
  return { status: 'fail', code, metrics };
}

export async function run(ctx) {
  say(ctx, OWNER_TIME);
  const r = await askAndRead(ctx, { suite: SUITE, ask: ASK, ready: m => count(m.liveModelCompleted) > 0, waitingFor: 'the artifact viewer’s reading of a completed live model call for this commit' });
  const nr = notRunOf(r); if (nr) return nr;
  const open = (await newestRow(ctx, OPEN_SUITE, m => m.firstOpen === true)) ?? (await newestRow(ctx, OPEN_SUITE));
  const out = classifyPlay(r.row, r.rows, open);
  return { ...out, metrics: { ...out.metrics, waitedMs: r.waitedMs } };
}
