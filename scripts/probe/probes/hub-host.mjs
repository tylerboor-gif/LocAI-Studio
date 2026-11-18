// v6.8.7.5 Gate 3 — stage hub-1, part `host`: Ty opens the old chess artifact and tries a move; the artifact viewer's Host
// line writes a row (suite `hub-host`, src/utils/hubProbeRows.ts hostRow) with what the page asked for and the host's
// outcome code. The code names the cause (expected: state.write · undeclared). Codes and counts only.
import { askAndRead, notRunOf, say, count } from './hub-rows.mjs';

export const SUITE = 'hub-host';
export const OWNER_TIME = 'Expected owner time: about one minute.';
export const ASK = 'Host: in LocAI open Hub › Mission Control › "Chess Smoke Take a-billion" › Open artifact, try the move e2 to e4, and leave the artifact open. Answer y when you have tried the move.';

const token = s => String(s ?? '').replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '').toUpperCase().slice(0, 24);

/** "state.write · undeclared, model.invoke · completed" → pairs. */
export const outcomePairs = s => String(s ?? '').split(',').map(x => x.split('·').map(y => y.trim())).filter(p => p.length === 2 && p[0] && p[1]);

export function classifyHost(row, rows = row ? 1 : 0) {
  const m = row?.metrics ?? {};
  const pairs = outcomePairs(m.outcomes);
  const metrics = {
    rows, receipts: count(m.receipts), completed: count(m.completed), denied: count(m.denied), failed: count(m.failed),
    stateWriteUndeclared: pairs.some(([c, o]) => c === 'state.write' && o === 'undeclared'),
    stateReadUndeclared: pairs.some(([c, o]) => c === 'state.read' && o === 'undeclared'),
    modelRefused: pairs.some(([c, o]) => c === 'model.invoke' && o !== 'completed'),
    permissionDenied: pairs.some(([, o]) => o === 'permission-denied'),
  };
  if (!row) return { status: 'not-run', code: 'NO_HOST_ROW', metrics };
  if (!metrics.receipts) return { status: 'fail', code: 'HOST_NO_REQUESTS', metrics };
  /* The first refusal names the cause; with none, the newest receipt's outcome. */
  const refused = pairs.find(([, o]) => o !== 'completed');
  const [cap, outcome] = refused ?? [m.lastCapability, m.lastCode || m.lastState];
  return { status: 'pass', code: `HOST_${token(cap)}_${token(outcome)}`.slice(0, 64), metrics };
}

export async function run(ctx) {
  say(ctx, OWNER_TIME);
  const r = await askAndRead(ctx, { suite: SUITE, ask: ASK, ready: m => count(m.receipts) > 0, waitingFor: 'the artifact viewer’s Host reading for this commit' });
  const nr = notRunOf(r); if (nr) return nr;
  const out = classifyHost(r.row, r.rows);
  return { ...out, metrics: { ...out.metrics, waitedMs: r.waitedMs } };
}
