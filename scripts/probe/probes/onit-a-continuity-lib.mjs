// v6.8.7.4 onit-a — Gate 3's steps (continuity). Same method as the Gate 1 steps (onit-a-lib.mjs): LocAI's own turn
// records and TAI's handover note are read from the running launcher on loopback; a record's or the note's text is used
// inside this file only (compared to the speed check's fixed sentences, or measured), and a step returns only a status,
// a code and numbers or true/false. Never conversation or note text.
//
//   · `onit-a-handover-note`: the note written (who wrote it, its age, its sizes against the bounds) and loaded (the
//     speed check's conversations' first turn records carry `continuity.noteChars`).
//   · `onit-a-thread`: a second conversation within four hours carrying the first. The speed check starts it by itself
//     (its last sentence, kind 'second-conversation': it ends the conversation first, telemetry/speedScript.ts); only if
//     no second conversation is on record does the step ask Ty to start one by hand.
//   · `onit-a-recall-topic` (report only): memory searched with the conversation's topic, and pointing sentences that
//     skipped recall, over the speed check and the last seven days.
import { createRequire } from 'node:module';
import { launcher } from './launcher-client.mjs';
import { getScriptSince, loadScript, readTurns, scriptTurns } from './onit-lib.mjs';
import { answerMs, firstSoundMs, median } from '../../tai-store/turn-measures.mjs';

const DAY = 86_400_000, WEEK_DAYS = 7;
const put = (m, k, v) => { if (v != null && Number.isFinite(v)) m[k] = Math.round(v); };
const nowOf = (ctx) => (ctx.now ?? Date.now)();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** A conversation's first turn record carries `continuity` (memory/withHandoverNote.ts); later turns never do. */
export const isFirstTurn = (r) => !!r && typeof r.continuity === 'object' && r.continuity !== null;

/* ── Step: `onit-a-handover-note` ─────────────────────────────────────────────────────────────────────────────────── */
/** The bounds the note is rendered to (handoverNote.ts QWEN_NOTE_CHARS, APPLE_NOTE_CHARS: 350 and 120 tokens). */
export const NOTE_BOUNDS = Object.freeze({ qwen: 1400, apple: 480 });
export const NO_NOTE_HINT = 'TAI writes his handover note in idle time after a conversation ends. Let the speed check finish (it ends its conversation), leave TAI with no conversation open for a few minutes, then run the stage again.';
export const NOTE_AFTER_HINT = 'The note was written after the speed check\'s conversations started, so none of them could load it. Run the stage again: the next conversation loads it.';
/** The app's own renderers (handoverNote.ts renderNote / renderCompactNote), read through esbuild, so the sizes are the
 *  real forms each model gets. { renderNote, renderCompactNote, qwenBound, appleBound } or { error: CODE }. */
export async function loadNoteForms(root) {
  try {
    const esbuild = createRequire(import.meta.url)('esbuild');
    const out = await esbuild.build({ stdin: { contents: "export { renderNote, renderCompactNote, QWEN_NOTE_CHARS, APPLE_NOTE_CHARS } from './src/utils/tai/memory/handoverNote.ts';", resolveDir: root, loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'silent' });
    const mod = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
    if (typeof mod.renderNote !== 'function' || typeof mod.renderCompactNote !== 'function') return { error: 'NOTE_FORMS_UNREADABLE' };
    return { renderNote: mod.renderNote, renderCompactNote: mod.renderCompactNote, qwenBound: mod.QWEN_NOTE_CHARS, appleBound: mod.APPLE_NOTE_CHARS };
  } catch { return { error: 'NOTE_FORMS_UNREADABLE' }; }
}
const PARTS = ['about', 'inProgress', 'lately'];
const linesOf = (note, k) => (Array.isArray(note?.sections?.[k]) ? note.sections[k] : []);
/** The note's numbers (sizes, parts, who wrote it, its age) and whether the speed check's conversations loaded it. Pure. */
export function noteMetrics(note, forms, firstTurns, now) {
  const m = { noteExists: !!note };
  if (!note) return m;
  m.byAppleModel = note.by === 'apple-model'; m.byTemplate = note.by === 'template'; m.byOwnerEdit = note.by === 'owner-edit';
  if (Number.isFinite(note.writtenAt)) m.noteAgeMinutes = Math.max(0, Math.round((now - note.writtenAt) / 60_000));
  const all = PARTS.flatMap((k) => linesOf(note, k));
  m.totalChars = all.reduce((n, l) => n + String(l?.text ?? '').length, 0);
  m.aboutLines = linesOf(note, 'about').length; m.inProgressLines = linesOf(note, 'inProgress').length; m.latelyLines = linesOf(note, 'lately').length;
  m.pinnedLines = all.filter((l) => l?.pinned === true).length; m.editedLines = all.filter((l) => l?.edited === true).length;
  const qwen = String(forms.renderNote(note) ?? ''), apple = String(forms.renderCompactNote(note) ?? '');
  m.qwenChars = qwen.length; m.appleChars = apple.length; m.qwenBound = NOTE_BOUNDS.qwen; m.appleBound = NOTE_BOUNDS.apple;
  m.qwenWithinBound = qwen.length <= NOTE_BOUNDS.qwen; m.appleWithinBound = apple.length <= NOTE_BOUNDS.apple;
  m.firstTurns = firstTurns.length;
  const loaded = firstTurns.filter((r) => Number(r.continuity?.noteChars) > 0);
  m.firstTurnsWithNote = loaded.length;
  put(m, 'loadedNoteCharsMedian', median(loaded.map((r) => Number(r.continuity.noteChars))));
  m.firstTurnsAfterNoteWritten = firstTurns.filter((r) => Number.isFinite(note.writtenAt) && r.at > note.writtenAt).length;
  return m;
}
/** The speed check's conversations: the sessions its scripted sentences were typed into. Their first turn records. */
function speedCheckFirstTurns(turns, script, since) {
  const sessions = new Set(scriptTurns(turns, script, since).map((t) => t.record.sessionId).filter(Boolean));
  return turns.filter((r) => isFirstTurn(r) && r.at >= since && sessions.has(r.sessionId));
}
export async function handoverNoteStep(ctx) {
  const since = getScriptSince(nowOf(ctx));
  const read = async () => launcher(ctx, '/tai/memory/handover');
  let r = await read();
  if (r.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!r.ok) return { status: 'fail', code: `HTTP_${r.status || 'ERROR'}` };
  // The speed check ended its last conversation; the note is written once the summary is saved and nothing is live.
  const until = Date.now() + (ctx.noteWaitMs ?? 300_000);
  while (!(r.ok && r.body?.note && r.body.note.writtenAt >= since) && Date.now() < until) { await sleep(ctx.pollMs ?? 10_000); r = await read(); }
  const note = r.ok ? r.body?.note ?? null : null;
  if (!note) return { status: 'not-run', code: 'NO_NOTE_YET', metrics: { noteExists: false }, detail: { hint: NO_NOTE_HINT } };
  const forms = await (ctx.noteForms ?? loadNoteForms)(ctx.root);
  if (forms.error) return { status: 'fail', code: forms.error, metrics: { noteExists: true } };
  const turns = await readTurns(ctx); if (turns.notRun) return turns.notRun;
  const first = speedCheckFirstTurns(turns.turns, ctx.script ?? loadScript(ctx.root), since);
  const metrics = noteMetrics(note, forms, first, nowOf(ctx));
  metrics.writtenSinceSpeedCheck = note.writtenAt >= since;
  if (!metrics.qwenWithinBound || !metrics.appleWithinBound) return { status: 'fail', code: 'NOTE_OVER_BOUND', metrics };
  if (metrics.firstTurnsWithNote > 0) return { status: 'pass', code: 'NOTE_WRITTEN_AND_LOADED', metrics };
  if (metrics.firstTurnsAfterNoteWritten > 0) return { status: 'fail', code: 'NOTE_WRITTEN_NOT_LOADED', metrics };
  if (!first.length) return { status: 'not-run', code: 'NO_SPEED_CHECK_TURNS', metrics };
  return { status: 'not-run', code: 'NOTE_WRITTEN_AFTER_CONVERSATIONS', metrics, detail: { hint: NOTE_AFTER_HINT } };
}

/* ── Step: `onit-a-thread` ────────────────────────────────────────────────────────────────────────────────────────── */
export const SECOND_SENTENCE_KIND = 'second-conversation';
export const ASK_SECOND = 'Second conversation: in LocAI, end the conversation with TAI (press Stop). Then, within a minute, start a new one by typing to TAI: "What were we just talking about?" Wait for him to answer, then answer y here (s to skip).';
/** The second conversation's first turn record: the speed check's scripted one, else any other conversation started
 *  since `since` (not the speed check's first). Its numbers. Pure. */
export function threadMetrics(turns, script, since) {
  const found = scriptTurns(turns, script, since);
  const scripted = found.find((t) => t.kind === SECOND_SENTENCE_KIND)?.record ?? null;
  const firstSession = found.find((t) => t.kind !== SECOND_SENTENCE_KIND)?.record?.sessionId ?? null;
  const starts = turns.filter((r) => isFirstTurn(r) && r.at >= since && r.sessionId !== firstSession).sort((a, b) => a.at - b.at);
  const rec = scripted && isFirstTurn(scripted) ? scripted : starts[0] ?? null;
  const m = { secondConversations: starts.length, scriptedSentenceFound: !!scripted, scriptedStartedNew: !!scripted && isFirstTurn(scripted), screenLineRecorded: false };
  if (!rec) return { m, rec: null };
  const c = rec.continuity;
  m.continued = c.thread === 'continued'; m.priorFound = Number.isFinite(c.gapMinutes);
  put(m, 'gapMinutes', c.gapMinutes); put(m, 'carriedTurns', c.carriedTurns); put(m, 'noteChars', c.noteChars);
  put(m, 'firstSoundMs', firstSoundMs(rec)); put(m, 'answerSoundMs', answerMs(rec));
  m.answerSound = answerMs(rec) != null;
  return { m, rec };
}
export async function threadStep(ctx) {
  const since = getScriptSince(nowOf(ctx)), script = ctx.script ?? loadScript(ctx.root);
  let read = await readTurns(ctx); if (read.notRun) return read.notRun;
  let { m, rec } = threadMetrics(read.turns, script, since);
  if (!rec && ctx.ask) {
    // The speed check did not leave a second conversation (not run, or a host that cannot end one): Ty starts one by hand.
    const asked = nowOf(ctx);
    const a = String(await ctx.ask(ASK_SECOND) ?? '').trim().toLowerCase();
    if (a === 'y' || a === 'yes') {
      await sleep(ctx.settleMs ?? 4000);   // the record reaches the store
      read = await readTurns(ctx); if (read.notRun) return read.notRun;
      ({ m, rec } = threadMetrics(read.turns.filter((r) => r.at >= asked), script, asked));
      m.byHand = true;
    }
  }
  if (!rec) return { status: 'not-run', code: 'NO_SECOND_CONVERSATION', metrics: m };
  return m.continued ? { status: 'pass', code: 'THREAD_CONTINUED', metrics: m } : { status: 'fail', code: 'THREAD_STARTED_FRESH_WITHIN_FOUR_HOURS', metrics: m };
}

/* ── Step: `onit-a-recall-topic` (report only) ────────────────────────────────────────────────────────────────────── */
const recallWait = (r) => { const w = (Array.isArray(r.waits) ? r.waits : []).filter((x) => x?.name === 'memory-recall' && Number.isFinite(x.ms)); return w.length ? w.reduce((n, x) => n + x.ms, 0) : null; };
/** How memory was searched, over the speed check and the last seven days. Pure. */
export function recallTopicMetrics(script, week) {
  const m = {};
  const side = (xs, p) => {
    const q = xs.filter((r) => r.recallQuery && typeof r.recallQuery === 'object');
    m[`${p}Turns`] = xs.length; m[`${p}WithRecallQuery`] = q.length;
    m[`${p}Topic`] = q.filter((r) => r.recallQuery.topic === true).length; m[`${p}SkippedPointing`] = q.filter((r) => r.recallQuery.skippedPointing === true).length;
    const waits = xs.map(recallWait).filter((x) => x != null);
    m[`${p}RecallWaits`] = waits.length; put(m, `${p}MemoryRecallMedianMs`, median(waits));
  };
  side(script, 'script'); side(week, 'week');
  return m;
}
export async function recallTopicStep(ctx) {
  const read = await readTurns(ctx); if (read.notRun) return read.notRun;
  const now = nowOf(ctx), script = scriptTurns(read.turns, ctx.script ?? loadScript(ctx.root), getScriptSince(now)).map((t) => t.record);
  const week = read.turns.filter((r) => r && r.at >= now - WEEK_DAYS * DAY);
  const metrics = recallTopicMetrics(script, week);
  if (!script.length && !week.length) return { status: 'not-run', code: 'NO_TURNS_IN_SEVEN_DAYS', metrics };
  if (!metrics.scriptWithRecallQuery && !metrics.weekWithRecallQuery) return { status: 'not-run', code: 'NO_RECALL_QUERY_RECORDED', metrics };
  return { status: 'pass', code: 'MEASURED', metrics };
}
