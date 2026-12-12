// ── analyst/store.ts (v6.8.8 Gate A, item 2) — TIA's findings, kept on this Mac ──
//
// One store, persisted the way tickets are (IndexedDB through idb.ts; the backing is injectable for tests). It survives a
// restart, is bounded (findings, judged pairs, remembered dismissals), and remembers what Ty dismissed so the same
// proposal is never made again. A finding without evidence is refused here, whatever wrote it.
import { aboutOf, hasEvidence, holdsPlace, mergeEvidence, type Finding, type FindingState, type FindingSubject } from './finding';

export interface AnalystState {
  findings: Finding[];
  /** keys of findings Ty dismissed (never proposed again) */
  dismissed: string[];
  /** candidate keys a model already judged, with the verdict code (never asked again) */
  judged: Record<string, string>;
  /** when the downtime clean-up last ran (epoch ms) */
  lastCleanupAt: number | null;
}
export interface AnalystBacking { load(): Promise<string | null>; save(text: string): Promise<void> }

export const MAX_FINDINGS = 200, MAX_DISMISSED = 500, MAX_JUDGED = 500;
const KEY = 'tai:analyst:v1';
const EMPTY = (): AnalystState => ({ findings: [], dismissed: [], judged: {}, lastCleanupAt: null });

const idbBacking: AnalystBacking = {
  async load() { const { idbGet } = await import('../../idb'); const v = await idbGet(KEY); return typeof v === 'string' && v ? v : null; },
  async save(text) { const { idbPut } = await import('../../idb'); await idbPut(KEY, text); },
};
let backing: AnalystBacking = idbBacking;
let state: AnalystState | null = null, loading: Promise<AnalystState> | null = null;
const listeners = new Set<() => void>();
let revision = 0;

export function setAnalystBackingForTests(b: AnalystBacking | null): void { backing = b ?? idbBacking; state = null; loading = null; }
export const subscribeFindings = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const findingsRevision = () => revision;
const emit = () => { revision++; for (const f of [...listeners]) { try { f(); } catch { /* a reader never breaks the store */ } } };

function bound(s: AnalystState): AnalystState {
  const judged = Object.entries(s.judged);
  return {
    findings: s.findings.slice(-MAX_FINDINGS),
    dismissed: [...new Set(s.dismissed)].slice(-MAX_DISMISSED),
    judged: Object.fromEntries(judged.slice(-MAX_JUDGED)),
    lastCleanupAt: s.lastCleanupAt,
  };
}
export async function loadAnalyst(): Promise<AnalystState> {
  if (state) return state;
  loading ??= (async () => {
    let s = EMPTY();
    try {
      const raw = await backing.load();
      if (raw) { const v = JSON.parse(raw) as Partial<AnalystState>; s = { findings: Array.isArray(v.findings) ? v.findings.filter(hasEvidence) : [], dismissed: Array.isArray(v.dismissed) ? v.dismissed.map(String) : [], judged: v.judged && typeof v.judged === 'object' ? v.judged as Record<string, string> : {}, lastCleanupAt: typeof v.lastCleanupAt === 'number' ? v.lastCleanupAt : null }; }
    } catch { /* unreadable: start empty; the next save replaces it */ }
    state = foldSameSubject(s); return state;
  })();
  return loading;
}
/** S4: proposals already stored twice for one subject (written before the subject rule) become one: the newest keeps
 *  its place with the others' evidence added; the others' ids are remembered as known, so they are not proposed again. */
export function foldSameSubject(s: AnalystState): AnalystState {
  const keep = new Map<string, Finding>(), folded: string[] = [];
  for (const f of [...s.findings].sort((a, b) => b.createdAt - a.createdAt)) {
    if (!holdsPlace(f) || f.subject === 'model-packet') continue;
    const k = `${f.subject}|${aboutOf(f)}`, first = keep.get(k);
    if (!first) { keep.set(k, f); continue; }
    const have = new Set(first.evidence.map(e => `${e.kind}:${e.ref}`));
    keep.set(k, { ...first, about: aboutOf(first), evidence: [...first.evidence, ...f.evidence.filter(e => !have.has(`${e.kind}:${e.ref}`))] });
    folded.push(f.id);
  }
  if (!folded.length) return s;
  const gone = new Set(folded), byId = new Map([...keep.values()].map(f => [f.id, f]));
  return { ...s, findings: s.findings.filter(f => !gone.has(f.id)).map(f => byId.get(f.id) ?? f), dismissed: [...s.dismissed, ...folded] };
}
/** The findings as held now (synchronous; empty until the store has loaded). */
export const findingsNow = (): readonly Finding[] => state?.findings ?? [];

async function commit(next: AnalystState): Promise<void> {
  state = bound(next);
  emit();
  try { await backing.save(JSON.stringify(state)); } catch { /* kept in memory; the next change saves again */ }
}

export const isDismissed = (s: AnalystState, id: string) => s.dismissed.includes(id);
/** Is a finding with this id already written (open, acted or dismissed)? Then it is not proposed again. */
export const isKnown = (s: AnalystState, id: string) => s.dismissed.includes(id) || s.findings.some(f => f.id === id);

/** Write a finding. Refused (false) without evidence, when dismissed before, or when one with its id exists. A packet
 *  finding replaces the previous packet finding for the same model. */
export async function writeFinding(f: Finding): Promise<boolean> {
  const s = await loadAnalyst();
  if (!hasEvidence(f)) return false;
  if (f.subject === 'model-packet') { await commit({ ...s, findings: [...s.findings.filter(x => x.id !== f.id), f] }); return true; }
  if (isKnown(s, f.id)) return false;
  // Gate A7: one open (or snoozed) proposal per subject. S4: newer evidence about it is added to that proposal.
  const same = s.findings.find(x => x.subject === f.subject && holdsPlace(x) && aboutOf(x) === aboutOf(f));
  if (same) {
    const merged = mergeEvidence(same, f);
    if (merged) await commit({ ...s, findings: s.findings.map(x => x === same ? merged : x), dismissed: [...s.dismissed, f.id] });
    return false;
  }
  await commit({ ...s, findings: [...s.findings, f] });
  return true;
}
export async function setFindingState(id: string, next: Exclude<FindingState, 'open'>, at = Date.now()): Promise<Finding | null> {
  const s = await loadAnalyst();
  const f = s.findings.find(x => x.id === id);
  if (!f) return null;
  const updated: Finding = { ...f, state: next, stateAt: at };
  await commit({ ...s, findings: s.findings.map(x => (x.id === id ? updated : x)), dismissed: next === 'dismissed' ? [...s.dismissed, id] : s.dismissed });
  return updated;
}
export const dismissFinding = (id: string, at?: number) => setFindingState(id, 'dismissed', at);
export const markFindingActed = (id: string, at?: number) => setFindingState(id, 'acted', at);
/** v6.8.8.2 Gate E2: "Later". The finding leaves the open list until the next conversation starts. */
export const snoozeFinding = (id: string, at?: number) => setFindingState(id, 'snoozed', at);
/** A new conversation began at `at`: everything snoozed before it is open again. Returns how many came back. */
export async function reopenSnoozed(at = Date.now()): Promise<number> {
  const s = await loadAnalyst();
  const back = s.findings.filter(f => f.state === 'snoozed' && (f.stateAt ?? 0) < at);
  if (!back.length) return 0;
  const ids = new Set(back.map(f => f.id));
  await commit({ ...s, findings: s.findings.map(f => (ids.has(f.id) ? { ...f, state: 'open' as const, stateAt: at } : f)) });
  return back.length;
}

export async function rememberJudged(entries: Record<string, string>): Promise<void> {
  if (!Object.keys(entries).length) return;
  const s = await loadAnalyst();
  await commit({ ...s, judged: { ...s.judged, ...entries } });
}
export async function setLastCleanupAt(at: number): Promise<void> { const s = await loadAnalyst(); await commit({ ...s, lastCleanupAt: at }); }

export function findingsOf(subject: FindingSubject): Finding[] { return (state?.findings ?? []).filter(f => f.subject === subject); }
export function packetFindingFor(modelKey: string): Finding | undefined { return (state?.findings ?? []).find(f => f.subject === 'model-packet' && f.packet?.modelKey === modelKey); }

/** What a clean-up run needs from the store, read fresh at each call (cleanup.ts CleanupStore). Load first. */
export function cleanupStore() {
  const cur = () => state ?? EMPTY();
  return {
    known: (id: string) => isKnown(cur(), id),
    judged: (key: string) => key in cur().judged,
    // Gate A7: a snoozed proposal still holds its place among the ten (I1: one that has retired does not).
    openCount: () => cur().findings.filter(f => f.subject === 'cleanup' && holdsPlace(f)).length,
    write: writeFinding,
    rememberJudged,
  };
}
