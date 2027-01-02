// ── teacher/lesson.ts (v6.8.8.8 session 8, Gate M2) — "Teach her": a lesson Ty starts, from her free path's own misses ──
// N1: TIA › Check-up, beside the check-ups: at most LESSON_MAX_CASES cases, the paid model on the "Apple + Paid Cloud" card,
// the estimated dollars from that model's price record, said before he presses; Stop ends it. The page makes the paid calls
// while LocAI is open (the launcher holds no key).
// N2: the cases: the last conversation replay's sentences the private cloud missed (allowed only here, because he asked:
// each row is kept `askedFor: true`; passive sleep still ignores every test run), and this week's own turns the private
// cloud answered that he re-asked or corrected (the launcher's sleep.mjs teacherCases). None carries a restricted source.
// N3: the paid model is asked the same turn as the deep seat sends it: its own responder, his history before it, the tools
// it would be offered (none is run), and what it may see as it stands in Abilities (the responder's own paid sight). Its
// answer and first tool are kept as the turn's reference, with the private cloud's own answer then and the private cloud's
// request for that turn (built at its seam: teacher/teacher.ts pccRequestFor). Its cost is a "lesson" row in the paid spend.
// N4: sleep uses these rows that night as it uses any pair (sleepTeacher.mjs). Nothing else changes.
import type { TaiResponderContext } from '../responder';
import type { TaiTurnV1 } from '../sessionProtocol';
import { keepTeacherRow, type TeacherRowIn } from '../sleep/client';
import { teacherSeat, type TeacherSeat } from './seat';
import { pccRequestFor } from './teacher';
import { spineRule } from '../turn/tools';
import { studentTool } from './teacher';
import { paidChoice, paidModelOf, type PaidModel } from '../brains/paidChoice';
import { rateOrNull } from '../../pricing';
import { benchRuns, telemetryTurns } from '../telemetry/client';
import { REPLAY_TURNS } from '../telemetry/replay';
import { judgeReplay, REPLAY_SUITE, type ReplayRecord } from '../../../../scripts/probe/probes/replay-lib.mjs';

/** [Ty, 12-12] at most ten cases a lesson. */
export const LESSON_MAX_CASES = 10;
/** The estimate's size of one case (his turn, its history and her prompt in; one spoken answer out). */
export const LESSON_TOKENS = Object.freeze({ input: 8000, output: 800 });
export interface LessonCase { askedTurnId: string; sessionId: string | null; at: number; intent: string; prompt: string; response: string; tool: string | null; history: Array<{ prompt: string; response: string }>; from: 'replay' | 'week' }

/** The estimated dollars of n cases for a paid model, from its price record (null: no price). Pure. */
export function lessonUsd(model: Pick<PaidModel, 'provider' | 'id'>, n: number, rate: (provider: 'gemini' | 'anthropic', id: string) => [number, number] | null = (p, id) => rateOrNull(p, id)): number | null {
  const r = rate(model.provider, model.id);
  return r ? n * (LESSON_TOKENS.input * r[0] + LESSON_TOKENS.output * r[1]) / 1_000_000 : null;
}
/** N1: the line before he presses. Pure. */
export function lessonLine(o: { cases: number; model: string | null; usd: number | null; /** v6.8.8.9 s8 (T6) */ student?: 'pcc' | 'local' }): string {
  if (!o.model) return 'Choose a paid model on the “Apple + Paid Cloud” card to teach her.';
  if (!o.cases) return `Nothing to teach right now: ${o.student === 'local' ? 'the model on this Mac' : 'her private cloud'} has no missed replay sentence and nothing you re-asked or corrected this week.`;
  return `${o.cases} case${o.cases === 1 ? '' : 's'}, answered by ${o.model}, about ${o.usd == null ? 'an unknown amount (no price record)' : `$${o.usd < 0.01 ? o.usd.toFixed(4) : o.usd.toFixed(2)}`}. She uses the lesson at her next sleep pass.`;
}

/** N2 (replay): the last finished private-cloud replay's missed sentences the private cloud answered, from its own records.
 *  Pure over its inputs. */
/* v6.8.8.9 s8 (T6): for the seat in use: the private cloud's misses (`pcc`), or the model on this Mac's (`qwen`, the local seat's route). */
export function replayMissCases(runs: ReadonlyArray<Record<string, unknown>>, records: readonly ReplayRecord[], brain: 'pcc' | 'qwen' = 'pcc'): LessonCase[] {
  const run = [...runs].filter(r => r?.suiteId === REPLAY_SUITE && r?.event === 'replay-run' && r?.state === 'finished' && !(r.metrics as { paidSeat?: number } | undefined)?.paidSeat
    && Number.isFinite((r.metrics as { startedAt?: number } | undefined)?.startedAt)).sort((a, b) => (b.metrics as { startedAt: number }).startedAt - (a.metrics as { startedAt: number }).startedAt)[0];
  if (!run) return [];
  const m = run.metrics as { startedAt: number; endedAt?: number }, since = m.startedAt, until = (m.endedAt ?? since) + 60_000;
  const inRun = records.filter(r => r.at >= since && r.at <= until) as Array<ReplayRecord & { askedTurnId?: string; sessionId?: string; restricted?: string[]; route?: { deepBrain?: string; deepTool?: { called?: string[] }; intent?: string } }>;
  const judged = judgeReplay(inRun, REPLAY_TURNS, { since }) as Array<{ id: string; right: boolean }>;
  const out: LessonCase[] = [];
  for (const j of judged) {
    if (j.right) continue;
    const t = REPLAY_TURNS.find(x => x.id === j.id), key = (s: string) => s.trim().toLowerCase();
    const r = [...inRun].reverse().find(x => key(String(x.text?.prompt ?? '')) === key(String(t?.text ?? '')) && x.route?.deepBrain === brain);
    if (!r || (r.restricted?.length ?? 0) > 0 || !String(r.text?.response ?? '').trim()) continue;
    const before = inRun.filter(x => x.sessionId === r.sessionId && x.at < r.at).sort((a, b) => a.at - b.at).slice(-4).map(x => ({ prompt: String(x.text?.prompt ?? ''), response: String(x.text?.response ?? '') }));
    out.push({ askedTurnId: r.askedTurnId ?? `replay-${since}-${j.id}`, sessionId: r.sessionId ?? null, at: r.at, intent: r.route?.intent ?? 'unknown', prompt: String(r.text?.prompt ?? ''), response: String(r.text?.response ?? ''),
      tool: r.route?.deepTool?.called?.[0] ?? null, history: before, from: 'replay' });
  }
  return out;
}

const HEADERS = { 'X-LocAI-Client': 'locai-app' };
/** N2: both kinds, the replay's first, at most LESSON_MAX_CASES. */
export async function lessonCases(d: { fetch?: typeof fetch; runs?: () => Promise<{ runs: Array<Record<string, unknown>> }>; turns?: () => Promise<{ turns: unknown[] }>; /** T6: the seat in use (default: from the teacher's seat) */ student?: 'pcc' | 'local' } = {}): Promise<LessonCase[]> {
  const student = d.student ?? (teacherSeat()?.localSeated?.() ? 'local' : 'pcc'), brain = student === 'local' ? 'qwen' : 'pcc';
  const [runs, turns, week] = await Promise.all([
    (d.runs ?? (() => benchRuns(REPLAY_SUITE)))().catch(() => ({ runs: [] })),
    (d.turns ?? (() => telemetryTurns(1000)))().catch(() => ({ turns: [] })),
    (d.fetch ?? fetch)(`/launcher/tai/sleep/teacher-cases?limit=10&brain=${brain}`, { headers: HEADERS }).then(r => (r.ok ? r.json() : { cases: [] })).catch(() => ({ cases: [] })) as Promise<{ cases?: Array<Omit<LessonCase, 'from'>> }>]);
  const replay = replayMissCases(runs.runs ?? [], (turns.turns ?? []) as ReplayRecord[], brain);
  const seen = new Set(replay.map(c => c.askedTurnId));
  return [...replay, ...(week.cases ?? []).filter(c => !seen.has(c.askedTurnId)).map(c => ({ ...c, from: 'week' as const }))].slice(0, LESSON_MAX_CASES);
}

/** His turns before the case as the deep seat's history (his words and her replies). Pure. */
export function historyOf(c: LessonCase): TaiTurnV1[] {
  return c.history.flatMap((h, i) => [{ id: `lesson-u${i}`, role: 'user', text: h.prompt, status: 'final', startedAt: i, updatedAt: i } as unknown as TaiTurnV1,
    { id: `lesson-a${i}`, role: 'assistant', responseId: `lesson-a${i}`, generatedText: h.response, heardText: h.response, delivery: 'heard', startedAt: i, updatedAt: i } as unknown as TaiTurnV1]);
}

export interface LessonProgress { done: number; total: number; kept: number; failed: number }
/** N3: ask the paid model each case as the deep seat would, keep each reference beside its turn. Stop (`signal`) ends it.
 *  Returns what was kept. Never runs a tool. */
export async function runLesson(cases: readonly LessonCase[], o: { signal?: AbortSignal; onProgress?: (p: LessonProgress) => void; seat?: TeacherSeat | null; keep?: (row: TeacherRowIn) => Promise<unknown>; now?: () => number } = {}): Promise<LessonProgress> {
  const seat = o.seat === undefined ? teacherSeat() : o.seat, model = paidModelOf(paidChoice()?.model)?.label ?? paidChoice()?.model ?? null;
  const p: LessonProgress = { done: 0, total: Math.min(cases.length, LESSON_MAX_CASES), kept: 0, failed: 0 };
  if (!seat || !model) return p;
  for (const c of cases.slice(0, LESSON_MAX_CASES)) {
    if (o.signal?.aborted) break;
    const context: TaiResponderContext = { turnIndex: c.history.length, currentTurnId: `lesson-${c.askedTurnId}`, history: historyOf(c), origin: 'typed', spendAs: 'lesson', ...(o.signal ? { signal: o.signal } : {}) } as TaiResponderContext;
    try {
      const calls: string[] = [], paidTools = seat.toolsFor(context, 'paid'), ruleOf = (tools: readonly unknown[] | null, brain: 'pcc' | 'paid' | 'local') => seat.ruleFor?.(tools, brain) ?? spineRule();
      const answer = await seat.paid.respond(c.prompt, { ...context, ...(paidTools?.length ? { turnTools: { tools: paidTools, rule: ruleOf(paidTools, 'paid'), onCall: k => { calls.push(k.name); } } } : {}) });
      if (o.signal?.aborted) break;
      // T6: the request is the seat in use's: the model on this Mac's when his Deep brain is one (built dry, nothing loaded).
      const local = !!seat.local && seat.localSeated?.() === true;
      const tools = seat.toolsFor(context, local ? 'local' : 'pcc');
      const request = local ? await pccRequestFor(seat.local!, c.prompt, context, tools, ruleOf(tools, 'local'), { prepare: false }) : await pccRequestFor(seat.pcc, c.prompt, context, tools, ruleOf(tools, 'pcc'));
      if (!request || (!String(answer ?? '').trim() && !calls.length)) { p.failed++; }
      else {
        await (o.keep ?? keepTeacherRow)({ askedTurnId: c.askedTurnId, ...(c.sessionId ? { sessionId: c.sessionId } : {}), at: (o.now ?? Date.now)(), intent: c.intent, model, askedFor: true, ...(local ? { student: 'local' as const } : {}), by: 'lesson',
          reference: { text: String(answer ?? '').slice(0, 4000), tool: studentTool(calls[0]) }, free: { text: c.response, tool: studentTool(c.tool) }, request });
        p.kept++;
      }
    } catch (e) { if (o.signal?.aborted || (e as Error)?.name === 'AbortError') break; p.failed++; }
    p.done++; o.onProgress?.({ ...p });
  }
  return p;
}
