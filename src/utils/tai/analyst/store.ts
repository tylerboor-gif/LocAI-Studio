// ── analyst/store.ts (v6.8.8 Gate A, item 2) — TIA's findings, kept on this Mac ──
//
// One store on this Mac, beside her transcripts (macStore.ts: the launcher's `.locai/tai/store/`; the browser's IndexedDB until v6.8.8.13 s3
// and still when no launcher answers; the backing is injectable for tests). TIA Home and a window both write it, so each change is made
// to what is stored at that moment, not to the copy this process read earlier. It survives a
// restart, is bounded (findings, judged pairs, remembered dismissals), and remembers what Ty dismissed so the same
// proposal is never made again. A finding without evidence is refused here, whatever wrote it.
import { onMacStoreAttached, recordOnMac, taiStoreAtomicUpdate, taiStoreGetStrict } from '../macStore';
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
export interface AnalystBacking { load(): Promise<string | null>; save(text: string): Promise<void>;
  /** One read-change-write that no other writer can come between. Absent: `load` once, then `save`. */
  update?(change: (stored: string | null) => string): Promise<void>;
  /** Whether another process may write it too (then a copy older than FRESH_MS is read again). */
  shared?(): boolean }

export const MAX_FINDINGS = 200, MAX_DISMISSED = 500, MAX_JUDGED = 500;
const KEY = 'tai:analyst:v1';
const EMPTY = (): AnalystState => ({ findings: [], dismissed: [], judged: {}, lastCleanupAt: null });

/** How old this process's copy may be before it is read again, while TIA Home may be writing too. */
export const FRESH_MS = 10_000;
const asText = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const macBacking: AnalystBacking = {
  async load() { return asText(await taiStoreGetStrict(KEY)); },
  async save(text) { await taiStoreAtomicUpdate([KEY], () => ({ [KEY]: text })); },
  async update(change) { await taiStoreAtomicUpdate([KEY], v => ({ [KEY]: change(asText(v[KEY])) })); },
  shared: () => recordOnMac(KEY),
};
let backing: AnalystBacking = macBacking;
let state: AnalystState | null = null, loading: Promise<AnalystState> | null = null, readAt = 0;
const listeners = new Set<() => void>();
let revision = 0;

export function setAnalystBackingForTests(b: AnalystBacking | null): void { backing = b ?? macBacking; state = null; loading = null; unsaved = []; }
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
/** What is stored, as a state (unreadable: empty, and the next save replaces it). Pure. */
function parseAnalyst(raw: string | null): AnalystState {
  let s = EMPTY();
  try {
    if (raw) { const v = JSON.parse(raw) as Partial<AnalystState>; s = { findings: Array.isArray(v.findings) ? v.findings.filter(hasEvidence) : [], dismissed: Array.isArray(v.dismissed) ? v.dismissed.map(String) : [], judged: v.judged && typeof v.judged === 'object' ? v.judged as Record<string, string> : {}, lastCleanupAt: typeof v.lastCleanupAt === 'number' ? v.lastCleanupAt : null }; }
  } catch { /* unreadable */ }
  return foldSameSubject(s);
}
export async function loadAnalyst(): Promise<AnalystState> {
  if (state && !(backing.shared?.() && Date.now() - readAt > FRESH_MS)) return state;
  loading ??= (async () => {
    try {
      const before = state, next = unsaved.reduce((s, c) => bound(c(s)), parseAnalyst(await backing.load()));   // what the store has not taken yet still stands
      state = next; readAt = Date.now();
      if (before && JSON.stringify(before) !== JSON.stringify(next)) emit();
      if (unsaved.length) void commit(s => s);   // it answers again: saved now
    }
    catch { state ??= EMPTY(); }   // the launcher away: the copy held stands
    return state;
  })().finally(() => { loading = null; });
  return loading;
}
onMacStoreAttached(() => { if (state) { readAt = 0; void loadAnalyst(); } });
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

type Change = (s: AnalystState) => AnalystState;
/** Changes the store has not taken yet, in order: made here at once, and made again to whatever is stored when it next answers. */
let unsaved: Change[] = [];
/** One change, made to what is stored at that moment. */
async function commit(change: Change): Promise<void> {
  state = bound(change(state ?? EMPTY()));
  emit();
  if (!backing.update) { try { await backing.save(JSON.stringify(state)); } catch { /* kept in memory; the next change saves again */ } return; }
  unsaved.push(change);
  const mine = unsaved.length;
  try {
    let kept = state;
    await backing.update(stored => { kept = unsaved.slice(0, mine).reduce((s, c) => bound(c(s)), parseAnalyst(stored)); return JSON.stringify(kept); });
    unsaved = unsaved.slice(mine); readAt = Date.now();
    const now = unsaved.reduce((s, c) => bound(c(s)), kept);
    if (JSON.stringify(now) !== JSON.stringify(state)) { state = now; emit(); }
  } catch { unsaved = unsaved.slice(-MAX_FINDINGS); }   // kept in memory; the next change saves these again
}

export const isDismissed = (s: AnalystState, id: string) => s.dismissed.includes(id);
/** Is a finding with this id already written (open, acted or dismissed)? Then it is not proposed again. */
export const isKnown = (s: AnalystState, id: string) => s.dismissed.includes(id) || s.findings.some(f => f.id === id);

/** The state with a finding written, or the same state when it is refused. Pure. */
function withFinding(s: AnalystState, f: Finding): AnalystState {
  if (f.subject === 'model-packet') return { ...s, findings: [...s.findings.filter(x => x.id !== f.id), f] };
  if (isKnown(s, f.id)) return s;
  // Gate A7: one open (or snoozed) proposal per subject. S4: newer evidence about it is added to that proposal.
  const same = s.findings.find(x => x.subject === f.subject && holdsPlace(x) && aboutOf(x) === aboutOf(f));
  if (!same) return { ...s, findings: [...s.findings, f] };
  const merged = mergeEvidence(same, f);
  return merged ? { ...s, findings: s.findings.map(x => x === same ? merged : x), dismissed: [...s.dismissed, f.id] } : s;
}
/** Write a finding. Refused (false) without evidence, when dismissed before, or when one with its id exists. A packet
 *  finding replaces the previous packet finding for the same model. */
export async function writeFinding(f: Finding): Promise<boolean> {
  const s = await loadAnalyst();
  if (!hasEvidence(f)) return false;
  const next = withFinding(s, f);
  if (next === s) return false;
  await commit(cur => withFinding(cur, f));
  return next.findings.some(x => x.id === f.id);
}
export async function setFindingState(id: string, next: Exclude<FindingState, 'open'>, at = Date.now()): Promise<Finding | null> {
  const s = await loadAnalyst();
  const f = s.findings.find(x => x.id === id);
  if (!f) return null;
  await commit(cur => ({ ...cur, findings: cur.findings.map(x => (x.id === id ? { ...x, state: next, stateAt: at } : x)), dismissed: next === 'dismissed' ? [...cur.dismissed, id] : cur.dismissed }));
  return { ...f, state: next, stateAt: at };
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
  await commit(cur => ({ ...cur, findings: cur.findings.map(f => (ids.has(f.id) && f.state === 'snoozed' ? { ...f, state: 'open' as const, stateAt: at } : f)) }));
  return back.length;
}

export async function rememberJudged(entries: Record<string, string>): Promise<void> {
  if (!Object.keys(entries).length) return;
  await loadAnalyst();
  await commit(s => ({ ...s, judged: { ...s.judged, ...entries } }));
}
export async function setLastCleanupAt(at: number): Promise<void> { await loadAnalyst(); await commit(s => ({ ...s, lastCleanupAt: at })); }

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
