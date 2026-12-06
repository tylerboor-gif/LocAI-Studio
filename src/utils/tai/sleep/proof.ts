// ── sleep/proof.ts (v6.8.8.6 session 2B, Gate H2 item 1) — how each kind of sleep change was shown to be worth keeping ──
// Cause of "Cannot read properties of undefined (reading 'after')" on Check-up (Ty, 12-05): SleepHistory's proofLine read
// `replay.sources.after` and `replay.set.after` on ANY change with a replay. Only a routing lesson's replay has that shape
// (scripts/tai-store/sleepLearn.mjs replayLesson). The practice step's playbook change (scripts/tai-store/sleep.mjs:422,
// its replay from sleepPractice.mjs `replay()`) stores { fixed, heldOut, heldOutPassed, costBefore, costAfter }: that writer's
// record took the page down. Now each kind reads only its own shape, every field is checked, and a record of an unknown kind
// or a broken shape gets its stored reason (or a plain line), never a throw. Pure.

type Rec = Record<string, unknown>;
const obj = (v: unknown): Rec | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Rec) : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const pct = (x: number) => `${Math.round(x * 100)}%`;
const s = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export interface ProofInput { kind?: unknown; reason?: unknown; replay?: unknown; evidence?: unknown }

/** The routing lesson's replay (sleepLearn.mjs replayLesson). */
function lessonProof(replay: Rec | null): string | null {
  const src = obj(replay?.sources), set = obj(replay?.set);
  const n = num(src?.n), after = num(src?.after), before = num(src?.before);
  if (n == null || after == null) return null;
  const setN = num(set?.n), setAfter = num(set?.after), lost = Array.isArray(set?.lost) ? set!.lost.length : null;
  return `Replay on Apple: ${after} of ${s(n, 'source turn', 'source turns')} right${before != null ? ` (was ${before})` : ''}${setN != null ? `; routing set ${setAfter ?? '?'} of ${setN}${lost ? `, lost ${lost}` : ', lost none'}` : ''}.`;
}
/** Gate E (session 4): the heavier overnight step's comparison (sleep.mjs heavyStep: replay.heavy). Every run is counted
 *  against "now", the cases right as she is; A is the general candidate, B the one for this kind of turn. */
function heavyProof(replay: Rec | null): string | null {
  const h = obj(replay?.heavy);
  const cases = num(h?.cases), nowRight = num(h?.now);
  if (!h || cases == null || nowRight == null) return null;
  const arm = (name: string, v: unknown) => { const a = obj(v); const f = num(a?.fixed), b = num(a?.broke); return f == null || b == null ? null : `${name} fixed ${f}, broke ${b}`; };
  const runs = [arm('general (A)', h.A), arm('this kind (B)', h.B), arm('composed', h.composed)].filter(Boolean).join('; ');
  const set = obj(h.set), lost = num(set?.lost), setN = num(set?.n);
  return `Compared on ${s(cases, 'case', 'cases')}: ${nowRight} right as she is${runs ? `; ${runs}` : ''}${lost != null ? `; routing set${setN != null ? ` of ${setN}` : ''} lost ${lost === 0 ? 'none' : lost}` : ''}.`;
}
/** The practice step's replay (sleepPractice.mjs replay): the failing run, the held-out runs, steps and retries. */
function playbookProof(replay: Rec | null): string | null {
  const heldOut = num(replay?.heldOut), passed = num(replay?.heldOutPassed);
  if (heldOut == null || passed == null) return null;
  const before = num(replay?.costBefore), after = num(replay?.costAfter);
  return `Practice replay: the failing run ${replay?.fixed === true ? 'now passes' : 'still fails'}; ${passed} of ${s(heldOut, 'held-out run', 'held-out runs')} pass${after != null ? `; steps and retries ${after}${before != null ? ` (were ${before})` : ''}` : ''}.`;
}
/** A routing pin's evidence (sleep.mjs:296: evidence.rates, light lane against the deep seat). Not a replay. */
function pinProof(evidence: Rec | null): string | null {
  const rates = obj(evidence?.rates), light = obj(rates?.light), deep = obj(rates?.deep);
  const lt = num(light?.turns), lr = num(light?.rate);
  if (lt == null || lr == null) return null;
  const dt = num(deep?.turns), dr = num(deep?.rate), days = num(rates?.windowDays) ?? 7;
  return `Evidence: trouble on ${pct(lr)} of ${s(lt, 'light turn', 'light turns')}${dt != null && dr != null ? `, ${pct(dr)} of ${s(dt, 'deep turn', 'deep turns')}` : ''}, over ${days} days.`;
}
/** A working habit's dream test (sleep.mjs:394: evidence.pairs, withWins, conversations). */
function habitProof(evidence: Rec | null): string | null {
  const pairs = num(evidence?.pairs);
  if (pairs == null) return null;
  const wins = num(evidence?.withWins) ?? 0, conv = num(evidence?.conversations);
  return `Dream test: the answer with the habit won ${wins} of ${pairs}${conv != null ? `; seen in ${s(conv, 'conversation', 'conversations')}` : ''}.`;
}
/** A memory demote's turns (sleep.mjs:535: evidence.turnIds). */
function turnsProof(evidence: Rec | null, reason: string): string | null {
  const ids = Array.isArray(evidence?.turnIds) ? evidence!.turnIds.length : 0;
  return ids ? `${reason}${reason ? ' ' : ''}(${s(ids, 'turn', 'turns')} of evidence)` : null;
}

/** The proof line of one change, for its own kind. Never throws. */
export function proofLine(c: ProofInput | null | undefined): string {
  const reason = typeof c?.reason === 'string' ? c.reason.trim() : '';
  try {
    const replay = obj(c?.replay), evidence = obj(c?.evidence);
    const line = c?.kind === 'decision-lesson' ? (obj(replay?.heavy) ? heavyProof(replay) : lessonProof(replay))
      : c?.kind === 'playbook' ? playbookProof(replay)
      : c?.kind === 'routing-pin' ? pinProof(evidence)
      : c?.kind === 'working-habit' ? habitProof(evidence)
      : c?.kind === 'memory-demote' ? turnsProof(evidence, reason)
      : null;   // memory-retire, memory-rewrite, note-rewrite and any kind not known here: their stored reason
    if (line) return line;
  } catch { /* a malformed record: its reason below */ }
  return reason || 'No proof was recorded for this change.';
}
