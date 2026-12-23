// ── insights/client.ts (v6.8.7.2 D4, D5, D10) — the TAI's models lens talks to the launcher here ──
//
// Reads happen when a tab is open: the summary when the lens opens or the range changes, a live hardware sample once a
// second only while the Health tab is visible, check-up progress only while a run the owner started is going. Nothing
// polls in the background. Verdicts are not computed here: insights/verdicts.ts owns them.
import type { Sample } from './verdicts';

type Fetch = typeof fetch;
let fetchImpl: Fetch = (...a) => fetch(...a);
export function setInsightsTransportForTests(f: Fetch | null): void { fetchImpl = f ?? ((...a) => fetch(...a)); }
const HEADERS = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };

export type InsightsRange = 'today' | '7d' | '30d';
export type ModelKey = 'apple' | 'qwen';
export type SpeedPoint = Sample & { estimate?: boolean };
export interface ModelAggregate { turns: number; lastUsed: number | null; firstWordsMs: SpeedPoint[]; wordsPerSecond: SpeedPoint[]; wholeTurnMs: SpeedPoint[];
  /** v6.8.7.5 Gate 10 item 5: tokens a second, from the turn receipts (absent from a launcher before Gate 10). */
  readingTokensPerSecond?: SpeedPoint[]; writingTokensPerSecond?: SpeedPoint[] }
/** v6.8.7.3 Gate 0: `residentBytes` is the process's memory in use (its footprint where `memoryBasis` says so). */
export interface ProcessReading { running: boolean; residentBytes: number | null; state?: string; footprintBytes?: number | null; rssBytes?: number | null; memoryBasis?: 'footprint-top' | 'footprint-vmmap' | 'rss' }
export interface HardwareSample {
  id?: string; at: number; source?: string;
  memoryPressure: 'normal' | 'warning' | 'critical' | 'unknown'; thermalState: 'nominal' | 'fair' | 'serious' | 'critical' | 'unknown';
  lowPowerMode: boolean | null; totalMemBytes: number | null; freeMemBytes: number | null; load1?: number | null; otherBytes: number | null;
  /** v6.8.7.3 Gate 0: free plus what macOS can reclaim at once (vm_stat), the number to show; "free" alone misleads on macOS. */
  availableMemBytes?: number | null; availableBasis?: 'vm_stat' | 'os' | 'unknown';
  processes: Partial<Record<'qwen' | 'voice' | 'senses' | 'browser' | 'launcher', ProcessReading>>;
  /** v6.8.7.4 D0: a Desk Lab reading (`source: 'desk-lab'`, `refId` the run): frames analysed a second, LocAI Senses' processor use (one core = 100). */
  refId?: string; analysisPerSecond?: number | null; cpuPercent?: number | null;
  osBuild?: string | null; notMeasured?: Record<string, string>; systemSource?: string; model?: string;
}
export interface SkillRun { runId: string; at: number; size: 'quick' | 'full'; engine: string; judge: string | null; samples: number; passed: number; graded: Record<string, number>; osBuild: string | null; /** v6.8.7.4: the run's own numbers (e.g. first words per question, ms). */ metrics?: Record<string, number> | null;
  failures: Array<{ id: string; input?: string; expected?: string; actual?: string; grade?: string }>;
  /** v6.8.8.9 s6 (0b.6): the local model a local run measured (absent: Qwen's) */ localModel?: string }
export interface SkillHistory { skillId: string; subject: string; runs: SkillRun[] }
export interface InsightsSummary {
  generatedAt: number; range: InsightsRange; since: number; turns: number;
  models: Record<ModelKey, ModelAggregate>;
  /** v6.8.8.9 s5 (0.4): the local seat per local model (profile key); absent from an older launcher */
  localModels?: Record<string, ModelAggregate>;
  routing: { apple: number; appleAssisted: number; qwen: number; web: number; cloud: number; none: number; /** v6.8.8.2 Gate B: of the deep turns, those the private cloud answered (absent before) */ deepPcc?: number; /** v6.8.8.2 B7: of the deep turns, those Apple on device answered as the private cloud's fallback */ deepApple?: number };
  /** Per kind of request (the router's intent) in the range: who answered, re-asks and Ty's ratings. */
  byIntent: Record<string, { n: number; apple: number; qwen: number; web: number; cloud: number; reasked: number; rated: number; ratingSum: number; interact: number }>;
  skills: SkillHistory[];
  lastCheckup: { runId: string; at: number; size: string; osBuild: string | null; graded: Record<string, number>; skills: number } | null;
  hardware: HardwareSample[]; retentionDays: number | null;
}

/* v6.8.8.11 s5. Cause (the boot check, now and then): leaving Check-up while its summary was still arriving ended the read half way,
   and a body that could not be read came back as `{}`, a good answer with nothing in it; the page drew it and fell over. Only a
   refusal may have no readable body. */
async function readAnswer<T>(r: Response): Promise<T> {
  if (r.ok) return await r.json() as T;
  const body = await r.json().catch(() => ({})) as { error?: string };
  throw new Error(body.error ?? `LocAI answered ${r.status}.`);
}
async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  return readAnswer<T>(await fetchImpl(`/launcher${path}`, { headers: HEADERS, signal }));
}
async function post<T>(path: string, payload: unknown): Promise<T> {
  return readAnswer<T>(await fetchImpl(`/launcher${path}`, { method: 'POST', headers: HEADERS, body: JSON.stringify(payload) }));
}

export const insightsSummary = (range: InsightsRange, signal?: AbortSignal) => get<InsightsSummary>(`/tai/insights/summary?range=${range}`, signal);
/** One live sample for the Health tab while it is visible. Not stored. */
export const liveHealth = (signal?: AbortSignal) => get<HardwareSample>('/tai/insights/health', signal);
/** v6.8.7.4 D0: one STORED reading for a running Desk Lab (every five seconds), with its analysis rate. */
export const recordDeskLabHealth = (reading: { runId: string; analysisPerSecond?: number; cpuPercent?: number }) => post<HardwareSample>('/tai/insights/health/desk-lab', reading);

// ── check-ups (the launcher's `evals` service) ──
export interface EvalSkill { id: string; name: string; subjects: string[]; judged: boolean; quickMs: number; fullMs: number }
export interface EvalsList { skills: EvalSkill[]; subjects: Record<string, string>; estimates: Record<'quick' | 'full', number>;
  /** v6.8.8.2 Gate A: "Check-up · Private cloud": its time and the calls of Apple's allowance it spends (absent from an older launcher). */
  privateCloud?: { estimateMs: number; calls: number; skills: string[]; /** v6.8.8.7 s2 (A4): whether the account allows it now, in words */ plan?: { allowed: boolean; line: string; /** v6.8.8.7 s3 (F3) */ overridable?: boolean; overrideLine?: string } };
  /** v6.8.8.3 Gate A: what a check-up asks by default, and whether Qwen is loaded now (absent from an older launcher). */
  defaultSubjects?: string[]; qwenLoaded?: boolean;
  /** v6.8.8.9 s2 (G1): "On this Mac only": its subjects, its time (with Qwen too) and its line, said before he presses it. */
  onThisMac?: { subjects: string[]; estimateMs: number; withQwenMs: number; pccCalls: number; line: string };
  /** v6.8.8.9 s5 (0.4): the installed local models, one check-up subject each */ localModels?: Array<{ key: string; label: string }> }
export interface EvalsStatus { engine: 'swift' | 'fixture'; ready: boolean; firstRun: boolean; running: EvalProgress | null;
  /** v6.8.8.3 Gate A: the last check-up that failed, kept until Ty dismisses it (v6.8.8.8 s6, T4: read as Z1 reads a run). */
  failed?: EvalProgress | null;
  /** v6.8.8.8 s6 (T4): a kept check-up whose only failures were steps with no result, recorded before Z1: a finished run
   *  with those steps not run, shown as a new run's not-run lines are. */
  last?: EvalProgress | null }
/** One step of a check-up that failed: which and why, in one line (6C, K5: the runner's own output stays in the launcher's log). */
export interface EvalFailure { skillId: string; subject: string; reason: string; at: number }
/** v6.8.8.6 session 6C (K5): a failed private-cloud call, in numbers and codes (scripts/locai-pcc-service.mjs callFacts). */
export interface EvalCall { code: string; httpStatus: number | null; finishReason: string | null; bytes: number; ms: number | null; /** v6.8.8.7 s1 (P1): what Apple said */ message?: string }
/** 6C (K5): a step that could not run: its one line and its failed calls. Counted as not run, never as wrong. */
export interface EvalNotRun { skillId: string; subject: string; reason: string; calls?: EvalCall[]; at: number }
export interface EvalProgress { runId: string; /** when it began (the launcher's word) */ startedAt?: number; state: 'running' | 'done' | 'cancelled' | 'failed' | 'yielded'; reason?: string | null; size: string; engine: string; preparing?: boolean; pccCalls?: number; /** v6.8.8.7 s2 (A4): what the run spends of the private cloud and what is left, in words */ pccPlanLine?: string;
  done: number; total?: number; steps?: Array<{ skillId: string; subject: string; samples: number; estimateMs: number }>;
  results?: Array<{ skillId: string; subject: string; passed: number; samples: number; graded: Record<string, number> | null; engine: string; /** 6C (K5): samples whose call failed */ notRun?: number; calls?: EvalCall[] }>;
  failures?: EvalFailure[]; /** 6C (K5) */ notRun?: EvalNotRun[] }
/** 6C (K5): one failed call as a line of numbers and codes. Pure. */
/** v6.8.8.7 s1 (P1): Apple's own words come first, when it said anything. */
export const callLine = (c: EvalCall) => `${c.message ? `Apple said "${c.message}" · ` : ''}${c.code}${c.httpStatus != null ? ` · HTTP ${c.httpStatus}` : ''} · finish ${c.finishReason ?? 'none'} · ${c.bytes} bytes · ${c.ms != null ? `${c.ms} ms` : 'time not known'}`;
export const evalsStatus = () => get<EvalsStatus>('/tai/evals/status');
export const evalsList = () => get<EvalsList>('/tai/evals/list');
/** v6.8.8 Gate A (item 4): a check-up carries Apple's light profile's real instructions, so the identity cases of "Carries
 *  a conversation" ask "Who are you?" with what a light turn really runs under. Never fatal: without them the launcher
 *  uses the dataset's stand-in. */
async function appleLightForEvals(): Promise<string | undefined> {
  try {
    const [{ personaFor }, { BRAIN_MANIFESTS }, { appleLightAsRead, appleLightOpened }, { learnedNow, readLearned }, { loadTaiBehavior }] = await Promise.all([import('../persona'), import('../brains/manifests'), import('../brains/appleBrain'), import('../telemetry/client'), import('../behaviorPrefs')]);
    /* K5 (session 5A): the light instructions a session really opened with (its facts, note and learned habits); before
       any session opened, the light persona with the behaviour text and the learned habits, as a session would open now.
       Before, the persona alone: the check-up asked "Who are you?" under instructions no light turn runs under. */
    const opened = appleLightOpened();
    if (opened) return opened;
    await readLearned(800);
    return appleLightAsRead(personaFor(BRAIN_MANIFESTS['apple-intelligence'], loadTaiBehavior().text, undefined, undefined, learnedNow().habits?.apple || undefined).text);   // R2a: as a light turn reads it
  } catch { return undefined; }
}
/** v6.8.8.2 Gate A: the private cloud is checked in Qwen's (deep) seat, so it gets Qwen's real instructions for the owner's
 *  current settings (the layout a turn sends). Never fatal: without them the check-up uses its stand-in. */
async function qwenInstructionsForEvals(): Promise<{ label: 'production-new'; text: string } | undefined> {
  try { const { qwenCheckupInstructions } = await import('../qwenPrompt'); const text = qwenCheckupInstructions('new'); return text.trim() ? { label: 'production-new', text: text.slice(0, 32_000) } : undefined; }
  catch { return undefined; }
}
/** v6.8.8.2 B10: for the private cloud, exactly what the deep seat sends: its system text and the turn note in front of
 *  Ty's words (qwenResponder.ts deepSeatCheckupTurn), for the owner's current capabilities, behaviour and handover note. */
async function pccTurnForEvals(): Promise<{ system: string; prefix: string; web?: { note: string; owner: string } } | undefined> {
  try {
    const [{ deepSeatCheckupTurn }, { currentCapabilitySnapshot }, { fullCapabilityFacts }, { loadTaiBehavior }, { loadHandoverNote }, { WEB_INSTRUCTION }] = await Promise.all([
      import('../qwenResponder'), import('../capabilities/dispatch'), import('../capabilities/capabilityList'), import('../behaviorPrefs'), import('../memory/handoverNote'), import('../browser/webLookup')]);
    const snapshot = (() => { try { return currentCapabilitySnapshot(); } catch { return null; } })();
    const note = await loadHandoverNote().catch(() => null);
    // v6.8.8.2 Gate F (F1.4): and the web turn's note, so web-faithfulness is asked as a deep web turn is.
    const t = deepSeatCheckupTurn({ capabilityFacts: snapshot ? fullCapabilityFacts(snapshot) : [], behaviorText: loadTaiBehavior().text, handoverNote: note?.qwen?.trim() || undefined, webInstruction: WEB_INSTRUCTION });
    return t.system.trim() ? { system: t.system.slice(0, 64_000), prefix: t.prefix.slice(0, 8_000), ...(t.web ? { web: { note: t.web.note.slice(0, 8_000), owner: t.web.owner.slice(0, 200) } } : {}) } : undefined;
  } catch { return undefined; }
}
export const evalsRun = async (o: { skillIds?: string[]; subjects?: string[]; size: 'quick' | 'full'; /** v6.8.8.7 s3 (F3): Ty's "Run it anyway" */ override?: boolean; /** v6.8.8.9 s5 (0.4): the local model the local subject runs on */ localModel?: string }) => {
  const appleLightInstructions = await appleLightForEvals();
  // v6.8.8.2 Gate C (C8b): every check-up runs Qwen (and the private cloud) under her real instructions, as her turns do;
  // before, the app's check-up gave Qwen the short stand-in and only the probe's runs gave the real ones (each result's
  // `instructions` says which).
  const qwenInstructions = o.subjects?.some(s => s === 'qwen' || s === 'pcc') ? await qwenInstructionsForEvals() : undefined;
  const pccTurn = o.subjects?.includes('pcc') ? await pccTurnForEvals() : undefined;
  return post<EvalProgress>('/tai/evals/run', { skills: o.skillIds, subjects: o.subjects, size: o.size, ...(o.override ? { override: true } : {}), ...(o.localModel && o.subjects?.includes('qwen') ? { localModel: o.localModel } : {}), ...(appleLightInstructions ? { appleLightInstructions } : {}), ...(qwenInstructions ? { qwenInstructions } : {}), ...(pccTurn ? { pccTurn } : {}) });
};
export const evalsProgress = (runId: string) => get<EvalProgress>(`/tai/evals/progress?runId=${encodeURIComponent(runId)}`);
export const evalsDismiss = (runId: string) => post<{ dismissed: boolean }>('/tai/evals/dismiss', { runId });
export const evalsCancel = (runId: string) => post<{ cancelled: boolean }>('/tai/evals/cancel', { runId });
