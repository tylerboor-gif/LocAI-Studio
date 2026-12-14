/** v6.8.8.8 session 2 (S1, S2) — the one test of "this came from a test run". Pure; no imports.
 *
 *  Cause (Ty's card of 12-09): "TIA picked up a working habit: 'When asked for three things, provide only the first thing,
 *  formatted short.' Why: Ty steered the same way … in 5 conversations this week." The steering was the replay's own f2
 *  ("Actually, just the first thing."), said in five replay runs. Gate M's scripted windows kept the noticer and her own
 *  puts out of a scripted run, but sleep read every turn record the launcher keeps, so working habits, routing lessons, the
 *  heavier step, practice's watch and the week's friction all learned from the replay's made-up sentences.
 *
 *  A turn is from a test run when its record carries the replay's mark (`replay: true`, set by the page's turn recorder for
 *  a conversation of the replay: telemetry/replayGate.ts), or, for turns recorded before that mark existed, when its
 *  conversation started inside a scripted window the launcher records (memory.mjs: the probe kit, the speed check and the
 *  replay each open one). A conversation's start is its earliest turn in the records. Everything that learns from turns
 *  reads this: the sleep pass (sleep.mjs `ownTurns`), the noticer's skip (memory.mjs `scriptedSession`), and the marks on
 *  what test runs already taught (S2: `memoryFromTestRun`, `evidenceFromTestRun`). */

/** Whether a time falls inside any of the windows (an open window runs to now). */
export function inWindows(at, windows) {
  const t = Number(at);
  return Number.isFinite(t) && (Array.isArray(windows) ? windows : []).some(w => Number.isFinite(w?.startedAt) && t >= w.startedAt && t <= (w.endedAt ?? Infinity));
}

/** The test, built once from the turn records in hand and the windows. `session(id)`, `turn(record)`, `own(records)`
 *  (the records that are not from a test run, order kept), `known(turnId)` (the record, or null), `sessionKnown(id)`. */
export function testRunOf({ turns = [], windows = [] } = {}) {
  const firstAt = new Map(), marked = new Set(), byId = new Map();
  for (const r of Array.isArray(turns) ? turns : []) {
    if (!r || typeof r !== 'object') continue;
    if (typeof r.turnId === 'string') byId.set(r.turnId, r);
    const id = typeof r.sessionId === 'string' && r.sessionId ? r.sessionId : null;
    if (!id) continue;
    if (r.replay === true) marked.add(id);
    const at = Number(r.at);
    if (Number.isFinite(at) && (!firstAt.has(id) || at < firstAt.get(id))) firstAt.set(id, at);
  }
  const session = (id) => typeof id === 'string' && !!id && (marked.has(id) || (firstAt.has(id) && inWindows(firstAt.get(id), windows)));
  const turn = (r) => !!r && (r.replay === true || (typeof r.sessionId === 'string' && r.sessionId ? session(r.sessionId) : inWindows(r.at, windows)));
  const sessionKnown = (id) => firstAt.has(id) || marked.has(id);
  return { session, sessionKnown, turn, own: (records) => (Array.isArray(records) ? records : []).filter(r => !turn(r)), known: (turnId) => byId.get(String(turnId ?? '')) ?? null, windows };
}

/** S2: a kept change's evidence is from a test run when every turn it names is a known turn of a test run. Turns the
 *  records no longer hold decide nothing; when none of them is known, the change's own time decides (inside a window). */
export function evidenceFromTestRun(test, { turnIds = [], at = null } = {}) {
  const known = (Array.isArray(turnIds) ? turnIds : []).map(id => test.known(id)).filter(Boolean);
  if (known.length) return known.every(r => test.turn(r));
  return at != null && inWindows(at, test.windows);
}

/** S2: a memory learned from a test run: every conversation or turn it names (`transcript:<conversation>`,
 *  `session:<conversation>`, `turn:<turn>`) that the records know is from a test run; when none is known, it was kept
 *  inside a window. What Ty added, imported or LocAI verified is never marked. */
export function memoryFromTestRun(test, m) {
  if (!m || m.deletedAt || m.kind === 'handover' || !['tai-learned', 'tai-noticed'].includes(m.source)) return false;
  const refs = (Array.isArray(m.sourceRefs) ? m.sourceRefs : []).filter(r => typeof r === 'string');
  const verdicts = [];
  for (const r of refs) {
    const s = /^(?:transcript|session):(.+)$/.exec(r), t = /^turn:(.+)$/.exec(r);
    if (s) { if (test.sessionKnown(s[1])) verdicts.push(test.session(s[1])); }
    else if (t) { const rec = test.known(t[1]); if (rec) verdicts.push(test.turn(rec)); }
  }
  if (verdicts.length) return verdicts.every(Boolean);
  return inWindows(m.createdAt, test.windows);
}
