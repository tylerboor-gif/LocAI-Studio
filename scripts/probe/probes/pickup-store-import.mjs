// v6.8.7.3 pickup-a (D3): the one-time copy of TAI's saved conversations and preferences from the browser to the Mac.
// The copy itself happens in the LocAI window at start (macStore.ts); this reads what the Mac-side store recorded:
//   imported          true once the copy finished and its counts matched
//   prefs, records    how many preferences and conversation records the browser listed (and the Mac now holds)
//   heldPrefs, heldRecords   what the Mac-side store holds now
// Counts only: never a key, a setting's value or a word of a conversation.
import { launcherFetch } from './pickup-lib.mjs';

/** Receipt from the store's status. Pure: tested on Linux. */
export function importResult(status) {
  if (!status) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  const imp = status.import, metrics = { imported: imp?.verified === true, prefs: Number(imp?.prefs ?? -1), records: Number(imp?.records ?? -1), heldPrefs: Number(status.prefs ?? -1), heldRecords: Number(status.records ?? -1) };
  if (!imp) return { status: 'fail', code: 'NOT_IMPORTED_YET', metrics, detail: { hint: 'Open LocAI in the browser once after pulling, then run this again.' } };
  if (imp.verified !== true) return { status: 'fail', code: 'COUNTS_DID_NOT_MATCH', metrics };
  if (metrics.heldPrefs < metrics.prefs || metrics.heldRecords < 0) return { status: 'fail', code: 'HELD_FEWER_THAN_IMPORTED', metrics };
  return { status: 'pass', code: 'IMPORTED_COUNTS_MATCH', metrics };
}

export async function run(ctx) {
  let status = null;
  try { const r = await launcherFetch(ctx)('/launcher/tai/store/status'); if (r.ok) status = await r.json(); else if (r.status === 404) return { status: 'fail', code: 'STORE_ROUTE_MISSING' }; }
  catch { status = null; }
  return importResult(status);
}
