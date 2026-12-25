// ── hubBrief.ts (v6.8.7.5 Gate 4) — THE BRIEF: ONE BOX, AT MOST TWO QUESTIONS, A CREW THAT PICKS ITSELF ──
//
// A job starts from "What do you want?" with optional plain acceptance lines. It is stored on the job as
// { ask, acceptance[], questions[] }. The Lead's first reply may be up to two questions instead of a plan; they appear
// in the conversation, the owner answers through hubCommands.answer, and planning continues with the answers. The Lead
// says which success criterion covers each line of the brief; the plan check (hubPlanCheck.ts) names any line left out.
//
// Also here: the crew that picks itself (from the role presets in Squad order and real cost history) and the one line
// that says who does what.

import type { HubJob, HubRole, RolePreset } from './hub';
import { roleFromPreset, workerFitness, observedTaskCostRange, SPEAKER_LABEL } from './hub';
import type { ThreadStore, HubThreadMessage } from './hubThread';
import { addThreadMessage } from './hubThread';
import { defaultTextModel } from './modelDefaults';
import { providerIdForSpeaker } from './providerNames';
import { parseStructuredObject } from './hubStructuredProtocol';
import { clearAttention, requestAttention } from './attention';
import { fmtUsd } from './hubCost';
import { repositoryCrew, independentChecks } from './hubCiLane';
import { procedureIndexBlock } from './hubProcedures';
import { fmtBytes } from './hubJobExtras';

export const MAX_BRIEF_QUESTIONS = 2;
export const MAX_ACCEPTANCE_LINES = 12;

export interface BriefQuestion { id: string; text: string; askedAt: number; answer?: string; answeredAt?: number }
/** Which success criteria cover a brief line. Lines are numbered from 1; line 1 is the ask itself. */
export interface BriefCoverage { line: number; criteria: string[] }
export interface HubBrief {
  ask: string;
  acceptance: string[];
  questions: BriefQuestion[];
  coverage?: BriefCoverage[];
  /** v6.8.7.5 Gate 9 — files you attached in the box (hubJobFiles.ts): names, types and sizes (Ty, 2026-11-19). No content
   *  reaches the Lead before Go. */
  attached?: { count: number; bytes: number; files?: Array<{ name: string; type: string; bytes: number; readAs?: string }> };
  /** v6.8.7.5 Gate 9 — the saved procedures' names and descriptions, shown to the Lead when it plans (hubProcedures.ts). */
  procedures?: Array<{ name: string; description: string }>;
  /** v6.8.7.5 Gate 9 — what a Roundtable left unresolved (its dissent), carried as open questions for the Lead to settle. */
  open?: string[];
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** A brief from the box and its optional acceptance lines (one per line; leading bullets are dropped). */
export function makeBrief(ask: string, acceptance: string | readonly string[] = []): HubBrief {
  return { ask: ask.trim(), acceptance: acceptanceLines(acceptance).slice(0, MAX_ACCEPTANCE_LINES).map(l => l.slice(0, 400)), questions: [] };
}
/** One "you will know it is right when" per line, without its bullet or number, each once. */
export const acceptanceLines = (acceptance: string | readonly string[]): string[] => [...new Set((typeof acceptance === 'string' ? acceptance.split('\n') : [...acceptance])
  .map(l => clean(l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, ''))).filter(Boolean))];

/** v6.8.8 Gate 0 (issue 62) — the job's name, from the request's first line. It used to be the first 60 characters, so a
 *  long request was cut mid-phrase ("…my next gig with") and TAI read all of it in every update. A name that fits is kept;
 *  a longer one is cut at the last space inside the limit, loses any trailing comma or dash, and ends with "…" so it
 *  is plain that it is short. No word lists. */
export const JOB_NAME_MAX = 40;
export function jobNameFrom(text: string, max = JOB_NAME_MAX): string {
  const line = (text.split('\n').find(l => l.trim()) ?? '').replace(/\s+/g, ' ').trim();
  if (line.length <= max) return line;
  const head = line.slice(0, max + 1), cut = head.lastIndexOf(' ');
  const kept = (cut > 0 ? head.slice(0, cut) : line.slice(0, max)).replace(/[\s,;:–—-]+$/u, '');
  return `${kept}…`;
}

/** Every line the plan must cover: the ask, then each acceptance line. */
export const briefLines = (brief: HubBrief): string[] => [clean(brief.ask), ...brief.acceptance];

const DONE_WHEN = 'It is done when:';
/** The job's goal, built from the brief and every answer given so far. Workers and checks read this. */
export function briefGoal(brief: HubBrief): string {
  const answered = brief.questions.filter(q => q.answer);
  return [
    brief.ask.trim(),
    brief.acceptance.length ? `${DONE_WHEN}\n${brief.acceptance.map(l => `- ${l}`).join('\n')}` : '',
    answered.length ? `The owner also said:\n${answered.map(q => `- Asked “${q.text}”: ${q.answer}`).join('\n')}` : '',
    brief.open?.length ? `Open questions the Roundtable left for the Lead (decide each and say how in the plan):\n${brief.open.map(q => `- ${q}`).join('\n')}` : '',
    brief.attached ? attachedLine(brief.attached) : '',
  ].filter(Boolean).join('\n\n');
}

/** The "What do you want?" box's two fields, read back out of a goal briefGoal wrote. A goal with nothing about being done, or with
 *  more written after that list, is all request. */
export function askOfGoal(goal: string): { ask: string; acceptance: string } {
  const at = goal.lastIndexOf(`${DONE_WHEN}\n- `), rest = at < 0 ? [] : goal.slice(at + DONE_WHEN.length + 1).trimEnd().split('\n');
  if (!rest.length || rest.some(l => !l.startsWith('- ')) || (at > 0 && goal[at - 1] !== '\n')) return { ask: goal, acceptance: '' };
  return { ask: goal.slice(0, at).trimEnd(), acceptance: rest.map(l => l.slice(2)).join('\n') };
}

/** Gate 9 — what every seat reads about attached files, in the goal: names, types and sizes, never content (Ty, 2026-11-19).
 *  v6.8.8.5 Gate A (A1): only the fact. How a seat reads them is its workspace's to say (hubJobWorkspace.ts lists a writer's
 *  input files with the tool that reads them); the goal reaches the checker too, which is sent no tools. Before, the goal
 *  told every seat "the crew lists them with list_files and reads them with read_file", the checker included. */
export function attachedLine(a: NonNullable<HubBrief['attached']>): string {
  const list = (a.files ?? []).map(f => `${f.name} (${f.type}, ${fmtBytes(f.bytes)}${f.readAs ? `; read its text as ${f.readAs}` : ''})`);
  return `The owner attached ${a.count === 1 ? 'one file' : `${a.count} files`} to this job${list.length ? `: ${list.join(', ')}` : ` (${fmtBytes(a.bytes)} in all)`}.`;
}
/** What the Lead is told about attached files when it plans: they are held until the plan is approved, then the workers
 *  read them, so it plans tasks that read them. No tool is named: the planning turn has none. */
export function attachedPlanningLine(a: NonNullable<HubBrief['attached']>): string {
  return [
    'ATTACHED FILES: their contents stay on the owner\'s Mac until the plan is approved; then the workers can read them.',
    (a.files ?? []).some(f => f.readAs) ? 'A PDF or Word file is there twice: its text (the .txt name in the goal) and the original, for a worker that runs code and must produce an updated file.' : '',
    'Plan tasks that read them; do not guess at their contents.',
  ].filter(Boolean).join(' ');
}

export const openBriefQuestions = (brief: HubBrief | undefined): BriefQuestion[] => (brief?.questions ?? []).filter(q => !q.answer);
/** The Lead may still ask: nothing has been asked yet on this brief. */
export const mayAskQuestions = (brief: HubBrief | undefined): boolean => !!brief && brief.questions.length === 0;

/** What the planning turn is told about the brief. */
export function briefPromptBlock(brief: HubBrief, opts: { mayAsk: boolean }): string {
  const lines = briefLines(brief);
  return [
    'THE OWNER\'S BRIEF, line by line:',
    ...lines.map((l, i) => `${i + 1}. ${l}`),
    'Every numbered line must be covered by at least one success criterion. On each criterion add "covers":[<line numbers>] naming the brief lines it proves.',
    opts.mayAsk
      ? `If, and only if, you cannot plan without a fact only the owner has, reply with {"questions":["…"]} INSTEAD of a plan: at most ${MAX_BRIEF_QUESTIONS} short questions, each answerable in a sentence. You get one such reply; after the answers you must plan. Do not ask what you can reasonably decide yourself.`
      : !brief.questions.length ? ''
        : openBriefQuestions(brief).length ? 'The owner has not answered every question. Plan now on your best reading, say what you assumed in the task details, and do not ask again.'
          : 'The owner has answered your questions (they are in the goal). Plan now; do not ask again.',
    /* Gate 9 — names and descriptions of saved procedures; the full text reaches the crew only for the one chosen, after Go. */
    brief.procedures?.length ? procedureIndexBlock(brief.procedures) : '',
    brief.attached ? attachedPlanningLine(brief.attached) : '',
  ].filter(Boolean).join('\n');
}

/**
 * The Lead's reply, when it is questions and not a plan. Null when the reply carries tasks, carries no usable question,
 * or is not one JSON object.
 */
export function readLeadQuestions(text: string): string[] | null {
  let value: Record<string, unknown>;
  try { value = parseStructuredObject(text, v => Array.isArray(v.questions)).value; } catch { return null; }
  if (Array.isArray(value.tasks) && value.tasks.length) return null;
  if (!Array.isArray(value.questions)) return null;
  const questions = [...new Set(value.questions.filter((q): q is string => typeof q === 'string').map(clean).filter(Boolean))].slice(0, MAX_BRIEF_QUESTIONS).map(q => q.slice(0, 500));
  return questions.length ? questions : null;
}

/** Read "covers" off each criterion of a plan reply. Unknown criteria and out-of-range lines are dropped. */
export function readBriefCoverage(plan: unknown, lineCount: number): BriefCoverage[] {
  const raw = plan && typeof plan === 'object' ? (plan as { acceptanceCriteria?: unknown }).acceptanceCriteria : undefined;
  const byLine = new Map<number, string[]>();
  for (const c of Array.isArray(raw) ? raw : []) {
    if (!c || typeof c !== 'object' || typeof (c as { id?: unknown }).id !== 'string') continue;
    const covers = (c as { covers?: unknown }).covers;
    for (const n of Array.isArray(covers) ? covers : []) {
      const line = typeof n === 'number' ? n : Number(n);
      if (!Number.isInteger(line) || line < 1 || line > lineCount) continue;
      byLine.set(line, [...(byLine.get(line) ?? []), (c as { id: string }).id]);
    }
  }
  return [...byLine.entries()].sort((a, b) => a[0] - b[0]).map(([line, criteria]) => ({ line, criteria: [...new Set(criteria)] }));
}

/** Brief lines no current success criterion covers. Empty when there is no brief. */
export function uncoveredLines(job: Pick<HubJob, 'brief' | 'acceptanceContract'>): Array<{ line: number; text: string }> {
  if (!job.brief) return [];
  const live = new Set((job.acceptanceContract?.criteria ?? []).map(c => c.id));
  const covered = new Set((job.brief.coverage ?? []).filter(c => c.criteria.some(id => live.has(id))).map(c => c.line));
  return briefLines(job.brief).map((text, i) => ({ line: i + 1, text })).filter(l => !covered.has(l.line));
}

// ── Questions in the conversation ────────────────────────────────────────────
/** Put the Lead's questions on the brief and in the conversation, and raise attention. */
export function recordLeadQuestions(store: ThreadStore, jobId: string, leadId: string, questions: readonly string[]): BriefQuestion[] {
  const asked: BriefQuestion[] = [];
  for (const text of questions.slice(0, MAX_BRIEF_QUESTIONS)) {
    const m = addThreadMessage(store, jobId, { kind: 'question', roleId: leadId, text, status: 'open' });
    asked.push({ id: m.id, text, askedAt: m.at });
  }
  store.patch(jobId, j => (j.brief ? { brief: { ...j.brief, questions: [...j.brief.questions, ...asked] } } : {}));
  if (asked.length) requestAttention('hub', 'question', asked.length === 1 ? 'The Lead has a question before it plans' : `The Lead has ${asked.length} questions before it plans`);
  return asked;
}

/**
 * The owner's answer to one of the Lead's brief questions. Null when the question is not a brief question (a worker's
 * ask_owner question goes through answerQuestion). `remaining` is how many brief questions are still open.
 */
export function answerBriefQuestion(store: ThreadStore, jobId: string, questionId: string, text: string): { ok: boolean; reason?: string; remaining: number } | null {
  const job = store.get(jobId);
  const q = job?.brief?.questions.find(x => x.id === questionId);
  if (!job || !job.brief || !q) return null;
  const remaining = () => openBriefQuestions(store.get(jobId)?.brief).length;
  if (q.answer) return { ok: false, reason: 'You already answered that question.', remaining: remaining() };
  const answer = text.trim();
  if (!answer) return { ok: false, reason: 'Type an answer first.', remaining: remaining() };
  const at = Date.now();
  addThreadMessage(store, jobId, { kind: 'answer', roleId: (job.thread ?? []).find((m: HubThreadMessage) => m.id === questionId)?.roleId ?? '', text: answer.slice(0, 4000), replyTo: questionId });
  store.patch(jobId, j => {
    if (!j.brief) return {};
    const brief = { ...j.brief, questions: j.brief.questions.map(x => x.id === questionId ? { ...x, answer: answer.slice(0, 4000), answeredAt: at } : x) };
    return { brief, goal: briefGoal(brief), thread: (j.thread ?? []).map(m => m.id === questionId ? { ...m, status: 'answered' as const } : m) };
  });
  if (!store.all().some(j => (j.thread ?? []).some(m => m.kind === 'question' && m.status === 'open'))) clearAttention('hub', 'question');
  return { ok: true, remaining: remaining() };
}

// ── The crew that picks itself ───────────────────────────────────────────────
export interface CrewInputs {
  presets: readonly RolePreset[];
  catalogs: Partial<Record<string, ReadonlyArray<{ id: string }>>>;
  connections: ReadonlyArray<{ id: string; credentialPresent?: boolean; configComplete?: boolean; connected?: boolean }>;
}
export type Seat = 'leads' | 'builds' | 'checks' | 'researches';
/** A Researcher only finds things out; it is never the seat that checks somebody's work. */
const researches = (r: Pick<HubRole, 'preset' | 'canWrite'>) => r.preset === 'Researcher' && !r.canWrite;
/** What a seat does on a job, from the role itself. Pure. */
export const seatKind = (r: Pick<HubRole, 'kind' | 'canWrite' | 'preset'>): Seat => (r.kind === 'lead' ? 'leads' : researches(r) ? 'researches' : r.canWrite ? 'builds' : 'checks');
export interface PickedCrew { roles: HubRole[]; seats: Array<{ seat: Seat; roleId: string; why: string }>; problem?: string }

function seatedRole(p: RolePreset, inputs: CrewInputs): HubRole | null {
  const conn = inputs.connections.find(c => c.id === providerIdForSpeaker(p.provider));
  const usable = !!conn && (conn.connected ?? (!!conn.credentialPresent && conn.configComplete !== false));
  const catalog = [...(inputs.catalogs[p.provider] ?? [])];
  const model = p.model || defaultTextModel(p.provider, catalog);
  if (!usable || !model || !catalog.some(m => m.id === model)) return null;
  const role = roleFromPreset(p, model);
  /* The planner asks for JSON in the prompt on routes without a native schema, so a Lead does not need native structured output. */
  return workerFitness(role, { audio: false, textOnly: true, write: p.canWrite, tools: [], structuredOutput: false }).fit === 'proven' ? role : null;
}

/** Squad order decides, unless your own receipts show a later candidate is cheaper for the same seat. */
function choose(candidates: HubRole[], seat: Seat): { role: HubRole; why: string } | null {
  if (!candidates.length) return null;
  const measured = candidates.map(role => ({ role, cost: observedTaskCostRange(role.provider, role.model, { taskClass: role.kind, operation: 'worker' }) }));
  const first = measured[0];
  const cheaper = first.cost ? measured.filter(m => m.cost && m.cost.highUsd < first.cost!.lowUsd).sort((a, b) => a.cost!.highUsd - b.cost!.highUsd)[0] : undefined;
  const pick = cheaper ?? first;
  const range = pick.cost ? `${fmtUsd(pick.cost.lowUsd)}–${fmtUsd(pick.cost.highUsd)} a task on your past jobs` : 'no cost history yet';
  return { role: pick.role, why: cheaper ? `Cheaper than ${first.role.name} for the seat that ${seat}: ${range}.` : `First connected choice in Squad for the seat that ${seat}; ${range}.` };
}

/**
 * A Lead, a builder that may write, and (when one is connected) a read-only checker on a different provider from the
 * builder. A crew of one is the builder alone, which plans its own work.
 */
export function pickCrew(inputs: CrewInputs): PickedCrew {
  const seated = inputs.presets.map(p => seatedRole(p, inputs)).filter((r): r is HubRole => !!r);
  const lead = choose(seated.filter(r => r.kind === 'lead'), 'leads');
  const builder = choose(seated.filter(r => r.kind !== 'lead' && r.canWrite), 'builds');
  if (!builder) return { roles: [], seats: [], problem: 'No connected crew member can write. Connect a provider in Settings, or set the crew up by hand.' };
  const readers = seated.filter(r => r.kind !== 'lead' && !r.canWrite && !researches(r) && r.id !== builder.role.id);
  const checker = lead ? choose([...readers.filter(r => r.provider !== builder.role.provider), ...readers.filter(r => r.provider === builder.role.provider)], 'checks') : null;
  const picked = [...(lead ? [{ seat: 'leads' as const, ...lead }] : []), { seat: 'builds' as const, ...builder }, ...(checker ? [{ seat: 'checks' as const, ...checker }] : [])];
  return {
    roles: picked.map(p => ({ ...p.role, selectionDetail: p.role.selectionDetail ?? p.why })),
    seats: picked.map(p => ({ seat: p.seat, roleId: p.role.id, why: p.why })),
  };
}

/** v6.8.8.12 s2B (A2): the crew he put together on Squad, for the one box. Pure. */
export const crewOf = (roles: readonly HubRole[]): PickedCrew => ({ roles: [...roles], seats: roles.map(r => ({ seat: seatKind(r), roleId: r.id, why: 'You sent this party from Squad.' })) });

/** "Claude leads, GPT builds, Gemini checks" — from the crew as it stands on the job.
 *  v6.8.8.4 Gate D: a repository job (`build` on the job, or `repository` on a draft) says who checks it: the CI Mac checks
 *  each change, and the seat on another provider from the writer reads the diff (hubCiLane diffReviewer). */
export function crewLine(job: Pick<HubJob, 'roles'> & { build?: unknown; codeJob?: { lane?: string } }, opts: { repository?: boolean; /** v6.8.8.5 session 4 (Gate T): what the crew did, said in place of what it will do. */ did?: string } = {}): string {
  const label = (r: HubRole) => SPEAKER_LABEL[r.provider] ?? r.provider;
  if (opts.repository || job.build) {
    const roles = repositoryCrew(job.roles), lead = roles.find(r => r.kind === 'lead'), writers = roles.filter(r => r !== lead && r.canWrite);
    if (!roles.length) return 'No crew yet';
    const writer = writers[0] ?? lead!;
    const who = writers.length ? [lead ? `${label(lead)} leads` : '', `${[...new Set(writers.map(label))].join(' and ')} builds`].filter(Boolean).join(', ') : `${label(writer)} plans and builds`;
    if (opts.did) return `${who}; ${opts.did}`;
    const checks = job.codeJob?.lane === 'remote-verified' ? 'the provider sandbox checks each change' : 'your CI Mac checks each change';
    /* v6.8.8.4 Gate G (G4): said before anything is spent, per writing provider: who reads its diff, or that no one can. */
    const pairs = independentChecks(roles), missing = pairs.filter(p => !p.reviewer), readers = [...new Set(pairs.flatMap(p => (p.reviewer ? [label(p.reviewer)] : [])))];
    /* Two writers on different providers read each other's diffs, so either every writer has a reader or none has. */
    if (missing.length) return `${who}; ${checks}, and no seat on another provider reads the diff yet`;
    return `${who}; ${checks} and ${readers.join(' and ')} ${readers.length > 1 ? 'read' : 'reads'} the diff`;
  }
  const lead = job.roles.find(r => r.kind === 'lead');
  const workers = job.roles.filter(r => r !== lead);
  const builders = workers.filter(r => r.canWrite), checkers = workers.filter(r => !r.canWrite && !researches(r)), readers = workers.filter(researches);
  const names = (rs: HubRole[]) => [...new Set(rs.map(label))].join(' and ');
  if (!job.roles.length) return 'No crew yet';
  if (job.roles.length === 1) return `${label(job.roles[0])} plans and builds`;
  return [lead ? `${label(lead)} leads` : '', builders.length ? `${names(builders)} ${builders.length > 1 && new Set(builders.map(label)).size > 1 ? 'build' : 'builds'}` : '', checkers.length ? `${names(checkers)} ${checkers.length > 1 && new Set(checkers.map(label)).size > 1 ? 'check' : 'checks'}` : '', readers.length ? `${names(readers)} researches` : '']
    .filter(Boolean).join(', ');
}

// ── v6.8.7.5 Gate 9 — a brief from elsewhere (the Roundtable) ────────────────
/* The Roundtable asks; the Hub page, which holds the engine and the crew, starts the job through hubCommands.start, the
   same as the one box. */
export interface BriefJobRequest { name?: string; ask: string; acceptance: string[]; open: string[]; files: Array<{ name: string; text: string; bytes: number }>;
  /** v6.8.8.4 Gate D2: a job on LocAI's own code (the one box's "LocAI's code" pill). */
  target?: 'locai';
  /** v6.8.8.4 Gate D2: open the one box with it (crew, estimate, Start) instead of starting at once. */
  review?: boolean;
  /** v6.8.8.12 s2B (A2): with `review`: the crew the box opens with (Squad's "Send party to a new job"). */
  crew?: HubRole[];
  /** v6.8.8.4 Gate E (E3): the model an integration job wires in, recorded on the job so its evidence names it. */
  integrates?: import('./hubBuildThread').IntegrationTarget[];
  /** The room's structured hand-off: the real source evidence behind its latest answers (never the transcript). */
  handoff?: import('./handoffEnvelope').RoundtableHandoff }
let pendingBriefJob: BriefJobRequest | null = null;
const briefJobListeners = new Set<() => void>();
export function requestBriefJob(req: BriefJobRequest): void { pendingBriefJob = req; for (const fn of [...briefJobListeners]) fn(); }
export function takeBriefJobRequest(): BriefJobRequest | null { const r = pendingBriefJob; pendingBriefJob = null; return r; }
export function subscribeBriefJobRequests(fn: () => void): () => void { briefJobListeners.add(fn); return () => { briefJobListeners.delete(fn); }; }
