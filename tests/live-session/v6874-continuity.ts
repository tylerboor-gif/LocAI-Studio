// v6.8.7.4 Gate 3 (D3) — continuity: the handover note, threads, and recall that follows the topic.
// The real launcher memory store (createTaiServices, loopback) behind the real memory client; the note writer with a
// scripted Apple model (or none); the real withHandoverNote and withMemory wrappers around a recording responder; the
// thread from scripted transcript records. $0, no model, no network beyond loopback.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setMemoryTransportForTests, memoryStatus, memorySearch, memoryList, handoverGet, handoverPut, briefingGet } from '../../src/utils/tai/memory/client';
import { renderBriefing } from '../../src/utils/tai/memory/briefingCard';
import { writeHandoverNote, saveOwnerEdit, renderNote, renderCompactNote, loadHandoverNote, scheduleHandoverNote, QWEN_NOTE_CHARS, APPLE_NOTE_CHARS, NOTE_GUIDANCE, type HandoverNote, type NoteDecide } from '../../src/utils/tai/memory/handoverNote';
import { withHandoverNote, startFresh, continuityView, resetContinuityForTests, type ContinuityDeps } from '../../src/utils/tai/memory/withHandoverNote';
import { THREAD_WINDOW_MS, carryThread } from '../../src/utils/tai/memory/thread';
import { withMemory } from '../../src/utils/tai/memory/withMemory';
import { pointingSentence, topicLine, recallQuery, resetRecallTopicForTests } from '../../src/utils/tai/memory/recallTopic';
import { beginEarly, earlyStats, resetEarlyStartForTests } from '../../src/utils/tai/floor/earlyStart';
import { continuityFacts, resetContinuityFactsForTests } from '../../src/utils/tai/telemetry/continuity';
import { createMemoryObserver } from '../../src/utils/tai/memory/observer';
import { cloudSafeHistory } from '../../src/utils/tai/sourcePolicy';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnV1, TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiHistoryIndex, TaiTranscriptRecord } from '../../src/utils/tai/transcriptStore';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : undefined), platform: 'linux' });
const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
const port = (server.address() as { port: number }).port;
const toLauncher = ((input: string, init?: RequestInit) => fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch;
setNativeTransportForTests(toLauncher); setMemoryTransportForTests(toLauncher);
type Store = { put: (m: Record<string, unknown>, o?: Record<string, unknown>) => { memory: { id: string } } };
const store = tai.memory() as Store;

const DAY = 86_400_000, T0 = new Date(2026, 10, 14, 14, 14).getTime();
// What memory holds: core memories, noticed projects and commitments, explicit-only ones, and past conversations.
store.put({ text: 'The owner mixes in Logic Pro on a 16 GB MacBook Pro.', kind: 'fact', source: 'owner', sourceRefs: [] });
store.put({ text: 'The owner prefers short spoken answers.', kind: 'preference', source: 'owner', sourceRefs: [] });
store.put({ text: 'The owner said: "my doctor moved my medication to mornings"', kind: 'fact', source: 'tai-learned', sourceRefs: [] });   // explicit-only words (health)
store.put({ text: 'The owner said: "check the email from the label"', kind: 'fact', source: 'tai-learned', sourceRefs: [] });   // Mail
store.put({ text: 'The owner is building a projector mount for the studio desk.', kind: 'fact', source: 'tai-noticed', category: 'project', subject: 'projector mount', sourceRefs: ['turn:u1'] }, { by: 'noticer' });
store.put({ text: 'The owner committed to finishing the album artwork by Friday.', kind: 'event', source: 'tai-noticed', category: 'commitment', subject: 'album artwork', sourceRefs: ['turn:u2'] }, { by: 'noticer' });
store.put({ text: 'The owner pays the studio rent on the first.', kind: 'fact', source: 'tai-noticed', category: 'money', subject: 'studio rent', sourceRefs: ['turn:u3'] }, { by: 'noticer' });
const episode = (id: string, days: number, text: string, restricted = false) => store.put({ text, kind: 'episode', source: 'tai-noticed', createdAt: T0 - days * DAY, why: 'A summary of a past conversation.',
  sourceRefs: [`transcript:${id}`, restricted ? 'restricted:session' : 'restricted:none'], importKey: `episode:${id}` }, { by: 'noticer' });
episode('s1', 1, 'Planned the projector mount: a short-throw projector on a ceiling arm, wiring left for later.');
episode('s2', 2, 'Talked through the album artwork colours and settled on deep blue with a silver logo.');
episode('s3', 3, 'Worked out a practice routine for the guitar solo, slow then faster each day.');
episode('s4', 4, 'SECRET-INVOICE talk after reading mail about the label invoice.', true);   // touched a private source
episode('s5', 5, 'Compared two microphones for vocals and chose the dynamic one for the untreated room.');
episode('s6', 6, 'Sorted the sample library folders by instrument and tempo.');
episode('s7', 7, 'Set up the monitor speakers at ear height and moved them off the wall.');
const FORBIDDEN = /doctor|medication|e-?mail|\brent\b|SECRET-INVOICE|invoice/i;

// A scripted Apple model that condenses faithfully (each line is a shortened copy of what it was given).
const faithful: NoteDecide = async (prompt) => {
  const part = (title: string) => (prompt.split(`${title}`)[1] ?? '').split('\n\n')[0]!.split('\n').slice(1).filter(l => l.startsWith('- ')).map(l => l.slice(2)).join('\n');
  const recent = (prompt.split('Recent conversations')[1] ?? '').split('\n').filter(l => /^\d+:/.test(l)).map(l => l.split(':')[0] + ': ' + l.split(': ').slice(1).join(': ').split(/[,:]/)[0]).join('\n');
  return { about: part('About ('), inProgress: part('In progress ('), lately: recent };
};

await provesAsync({ ...C, id: 'v6874.d3.note_from_memory_within_bounds_template', sourceRef: 'writeHandoverNote(decide: null) → /tai/memory/{list,handover} → renderNote / renderCompactNote' }, async () => {
  const before = await memoryStatus();
  const note = await writeHandoverNote({ decide: null, now: () => T0 });
  assert.equal(note.by, 'template', 'no model: the plain template, and it says so');
  assert.equal(note.writtenAt, T0, 'it records when it was written');
  const qwen = renderNote(note), apple = renderCompactNote(note);
  assert.ok(qwen.length <= QWEN_NOTE_CHARS && qwen.length > 200, `Qwen form within about 350 tokens (${qwen.length} chars)`);
  assert.ok(apple.length <= APPLE_NOTE_CHARS && apple.length > 60, `Apple form within about 120 tokens (${apple.length} chars)`);
  assert.match(qwen, /Logic Pro/); assert.match(qwen, /projector mount for the studio desk/); assert.match(qwen, /album artwork by Friday/);
  assert.ok(qwen.includes(NOTE_GUIDANCE), 'the instruction travels with the note, in the same block');
  assert.match(qwen, /plain template/, 'the note says what wrote it');
  assert.ok(!FORBIDDEN.test(qwen) && !FORBIDDEN.test(apple), 'explicit-only, Mail and restricted-source material never appear');
  assert.ok(note.sections.lately.length >= 3 && note.sections.lately.length <= 5, 'Lately: three to five conversations');
  // v6.8.8.8 s7 Gate S (rule 19): each line's day is the one way she says a date (full weekday and month; written at T0, so no year).
  assert.ok(note.sections.lately.every(l => /^[A-Z][a-z]+day, [A-Z][a-z]+ \d{1,2}: /.test(l.text)), 'one dated line each');
  assert.match(note.sections.lately[0]!.text, /projector/, 'newest first');
  assert.match(apple, /Logic Pro/, 'Apple form: About first');
  assert.match(apple, /projector/, 'Apple form: the newest Lately line');
  // It is not a memory: nothing was added to memory, and recall and the list never return it.
  const after = await memoryStatus();
  assert.equal(after.memories, before.memories, 'writing the note adds no memory');
  assert.ok(!(await memoryList({ limit: 2000 })).some(m => (m.kind as string) === 'handover' || m.id === 'tai-handover-note'), 'the memory list never shows it');
  const hits = (await memorySearch({ text: 'Lately projector Logic Pro handover note written plain template', limit: 50 })).hits;
  assert.ok(!hits.some(h => h.memory.id === 'tai-handover-note' || /Written|handover/.test(h.memory.text)), 'recall never returns the note');
  const allKinds = (await memorySearch({ text: 'projector', limit: 50, kinds: ['episode', 'handover' as never] })).hits;
  assert.ok(!allKinds.some(h => h.memory.id === 'tai-handover-note'), 'not even when asked for by kind');
});

await provesAsync({ ...C, id: 'v6874.d3.note_by_apple_model_or_template_on_failure', sourceRef: 'writeHandoverNote(decide) → appleSections (grounded, screened) | templateSections' }, async () => {
  const ok = await writeHandoverNote({ decide: faithful, now: () => T0 + 1000 });
  assert.equal(ok.by, 'apple-model', 'Apple’s model wrote it');
  assert.match(renderNote(ok), /Apple's on-device model/);
  assert.ok(!FORBIDDEN.test(renderNote(ok)));
  const failed = await writeHandoverNote({ decide: async () => { throw new Error('model unavailable'); }, now: () => T0 + 2000 });
  assert.equal(failed.by, 'template', 'the model failed: the plain template');
  const invented = await writeHandoverNote({ decide: async () => ({ about: 'The owner has a doctor appointment\nThe owner owns a sailing boat', inProgress: 'Repainting the kitchen', lately: '1: went skiing' }), now: () => T0 + 3000 });
  assert.equal(invented.by, 'template', 'ungrounded model lines are never kept: the template instead');
  assert.ok(!/sailing|skiing|kitchen|doctor/.test(renderNote(invented)));
  assert.equal((await handoverGet())!.by, 'template');
});

await provesAsync({ ...C, id: 'v6874.d3.pinned_and_owner_edits_survive_rewrites', sourceRef: 'saveOwnerEdit → /tai/memory/handover; writeHandoverNote mergeKept' }, async () => {
  const cur = (await handoverGet())!;
  const pinnedText = cur.sections.about[1]!.text;
  const edited: HandoverNote = { ...cur, sections: { ...cur.sections,
    about: cur.sections.about.map((l, i) => (i === 1 ? { ...l, pinned: true as const } : l)),
    inProgress: [{ text: 'Ty is finishing the album artwork this week, then the mount.', edited: true, pinned: true }, ...cur.sections.inProgress.slice(1)] } };
  const saved = await saveOwnerEdit(edited, { now: () => T0 + 5000 });
  assert.equal(saved.by, 'owner-edit', 'an owner edit is kept and marked');
  assert.match(renderNote(saved), /Ty, who edited it/);
  const rewritten = await writeHandoverNote({ decide: faithful, now: () => T0 + 9000 });
  assert.equal(rewritten.by, 'apple-model');
  assert.ok(rewritten.sections.about.some(l => l.text === pinnedText && l.pinned), 'a pinned line survives a rewrite verbatim');
  assert.ok(rewritten.sections.inProgress.some(l => l.text === 'Ty is finishing the album artwork this week, then the mount.' && l.edited), 'the owner’s edited line survives verbatim');
  assert.ok(renderNote(rewritten).length <= QWEN_NOTE_CHARS && renderCompactNote(rewritten).length <= APPLE_NOTE_CHARS);
  assert.ok(renderCompactNote(rewritten).indexOf(pinnedText) > -1, 'Apple form: pinned lines come first');
});

await provesAsync({ ...C, id: 'v6874.d3.written_after_a_conversation_ends', sourceRef: 'memory/observer session.stopped → ended → handover() ; scheduleHandoverNote coalesces' }, async () => {
  let ended = 0, handover = 0;
  const obs = createMemoryObserver({ ended: async () => { ended++; return { queued: 1 }; }, active: async () => ({}), learn: async () => null, handover: async () => { handover++; } });
  const s = { sessionId: 'tai-obs', mode: 'qwen-apple', startedAt: T0, state: 'stopped', turns: [{ id: 'u', role: 'user', text: 'hello there friend', status: 'final' }] } as unknown as TaiSessionV1;
  obs.observe({ type: 'session.stopped', epoch: 1, at: T0, reason: 'x' } as never, s);
  for (let i = 0; i < 50 && !handover; i++) await new Promise(r => setTimeout(r, 5));
  assert.equal(ended, 1); assert.equal(handover, 1, 'the note is scheduled once the conversation has ended');
  let idles = 0;
  const a = scheduleHandoverNote({ decide: null, now: () => T0 + 20000, idle: async () => { idles++; await new Promise(r => setTimeout(r, 10)); } });
  const b = scheduleHandoverNote({ decide: null, now: () => T0 + 20000, idle: async () => { idles++; } });
  assert.equal(a, b, 'one at a time');
  const n = await a;
  assert.equal(n!.by, 'template'); assert.equal(idles, 2, 'a call while one runs asks for exactly one more pass');
});

// ── the note and the thread reach the brain ──
interface Seen { text: string; c: TaiResponderContext }
const recorder = (seen: Seen[]): TaiResponder => ({ source: 'qwen-local', label: 'recorder', async respond(text, c) { seen.push({ text, c }); return 'ok'; } });
const uturn = (id: string, text: string, extra: Partial<TaiTurnV1> = {}): TaiTurnV1 => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: T0, updatedAt: T0, revisions: 0, ...extra } as TaiTurnV1);
const aturn = (id: string, text: string, extra: Partial<TaiTurnV1> = {}): TaiTurnV1 => ({ id, role: 'assistant', responseId: `r-${id}`, source: 'qwen-local', generatedText: text, heardText: text, heardMs: 1, delivery: 'heard', startedAt: T0, updatedAt: T0, ...extra } as TaiTurnV1);
const priorTurns = [uturn('p1', 'Help me plan the projector mount for the studio desk.'), aturn('p2', 'A ceiling arm works best for a short-throw projector.'),
  uturn('p3', 'Read my latest email from the label.', { restrictedSources: ['mail'] }), aturn('p4', 'It says the artwork is due Friday.'),
  uturn('p5', 'What cable length do I need for the mount?'), aturn('p6', 'About five metres of HDMI from the desk to the ceiling.')];
const ENDED = T0;
const record = (id: string, turns: TaiTurnV1[], extra: Partial<TaiSessionV1> = {}): TaiTranscriptRecord => ({ version: 1, retainedAt: ENDED, rawAudioPersisted: false, restrictionsKept: true,
  session: { sessionId: id, mode: 'qwen-apple', startedAt: ENDED - 600_000, endedAt: ENDED, turns, state: 'stopped', ...extra } as TaiSessionV1 });
const threadDeps = (now: number, records: TaiTranscriptRecord[], summary: string | null = 'You planned the projector mount: ceiling arm, five metres of cable.'): ContinuityDeps => ({
  now: () => now, index: async () => ({ version: 1, preferences: { enabled: true, maxSessions: 20, maxAgeDays: 30 }, deletedIds: [], entries: records.map((r, i) => ({ id: r.session.sessionId, title: '', mode: 'qwen-apple', startedAt: ENDED, updatedAt: ENDED - i, bytes: 1, state: 'stopped' })) }) as TaiHistoryIndex,
  load: async id => records.find(r => r.session.sessionId === id) ?? null, summary: async () => summary, loadNote: () => loadHandoverNote(), originOf: () => 'local' });
const turnCtx = (sid: string, turnId: string, history: TaiTurnV1[] = []): TaiResponderContext => ({ turnIndex: history.length, sessionId: sid, currentTurnId: turnId, history });

await provesAsync({ ...C, id: 'v6874.d3.thread_within_four_hours_continues_with_restrictions', sourceRef: 'withHandoverNote → resolveThread (transcript records + saved summary) → context.history; sourcePolicy.cloudSafeHistory' }, async () => {
  resetContinuityForTests(); resetContinuityFactsForTests();
  const seen: Seen[] = [];
  const r = withHandoverNote(recorder(seen), { mode: 'qwen-apple', deps: threadDeps(ENDED + THREAD_WINDOW_MS - 60_000, [record('tai-prev', priorTurns)]) });
  await r.respond('And which projector did we pick?', turnCtx('tai-new', 'n1', [uturn('n1', 'And which projector did we pick?')]));
  const h = seen[0]!.c.history!;
  assert.equal(h[0]!.id, 'carried-summary:tai-prev', 'the saved summary comes first');
  assert.match((h[0] as { text: string }).text, /^Earlier conversation \(it ended at 2:14 pm; TIA's own summary/, 'marked as earlier context');
  assert.deepEqual(h.slice(1, 3).map(t => t.id), ['carried:p5', 'carried:p6'], 'then the last two turns');
  assert.match((h[1] as { text: string }).text, /^\(From the earlier conversation that ended at 2:14 pm\)/);
  assert.equal(h[3]!.id, 'n1', 'then this conversation');
  assert.deepEqual(h[0]!.restrictedSources, ['mail'], 'the summary inherits the restrictions of what it stands for');
  assert.deepEqual(h[2]!.restrictedSources, ['mail'], 'a local answer made after a Mail read stays restricted (lineage)');
  assert.equal(h[1]!.restrictedSources, undefined, 'an owner turn that read nothing private is not restricted');
  const safe = cloudSafeHistory(h);
  assert.ok(!safe.history.some(t => t.id === 'carried-summary:tai-prev' || t.id === 'carried:p6'), 'restricted carried turns never reach a cloud request');
  assert.ok(seen[0]!.c.handoverNote && seen[0]!.c.handoverNoteCompact, 'the note reaches the brain on the first turn');
  assert.ok(seen[0]!.c.handoverNoteCompact!.length <= APPLE_NOTE_CHARS);
  const view = continuityView('tai-new')!;
  assert.equal(view.status, 'continued'); assert.equal(view.continuingFrom, ENDED);
  const stored = (await handoverGet())!;
  assert.deepEqual(continuityFacts('n1')?.continuity, { thread: 'continued', gapMinutes: 239, carriedTurns: 2, noteChars: renderNote(stored).length, noteBy: stored.by, noteAgeMinutes: Math.round((ENDED + THREAD_WINDOW_MS - 60_000 - stored.writtenAt) / 60_000), cardChars: renderBriefing(await briefingGet()).length /* rule 19, v6.8.8.11 s4: the Briefing Card's size too */ }, 'the first turn record says it continued, the gap, and the note it started with (numbers only; v6.8.8.2 D4: the lines that fit each turn are on its route, noteFit)');
  // The next turn: the same note, the same carried context; "Start fresh" then drops the carried context.
  await r.respond('Thanks', turnCtx('tai-new', 'n2', [uturn('n1', 'x'), aturn('n1a', 'y'), uturn('n2', 'Thanks')]));
  // v6.8.8.2 D4 (it replaces "every note line on every turn"): later turns get lines of the SAME stored note, only those
  // that fit the turn (fitNote); never another note.
  { const all = new Set(renderNote(stored).split('\n')); for (const l of (seen[1]!.c.handoverNote ?? '').split('\n')) assert.ok(all.has(l), `a line of the same note on later turns: ${l.slice(0, 60)}`); }
  assert.equal(seen[1]!.c.history![0]!.id, 'carried-summary:tai-prev');
  assert.equal(continuityFacts('n2')?.continuity, undefined, 'continuity goes on the first turn record only');
  assert.ok(startFresh('tai-new'));
  await r.respond('Something else now', turnCtx('tai-new', 'n3', [uturn('n3', 'Something else now')]));
  assert.ok(!seen[2]!.c.history!.some(t => t.id.startsWith('carried')), '"Start fresh" drops the carried context');
  { const all = new Set(renderNote(stored).split('\n')); assert.ok(seen[2]!.c.handoverNote !== undefined && seen[2]!.c.handoverNote.split('\n').every(l => all.has(l)), 'the note stays (its lines that fit the turn, v6.8.8.2 D4)'); }
  assert.equal(continuityView('tai-new')!.dropped, true);
});

await provesAsync({ ...C, id: 'v6874.d3.thread_after_four_hours_or_not_local_starts_fresh', sourceRef: 'withHandoverNote / carryThread window, origin and own-local rules' }, async () => {
  resetContinuityForTests(); resetContinuityFactsForTests();
  const seen: Seen[] = [];
  const late = withHandoverNote(recorder(seen), { mode: 'qwen-apple', deps: threadDeps(ENDED + THREAD_WINDOW_MS + 60_000, [record('tai-prev', priorTurns)]) });
  await late.respond('Hello again', turnCtx('tai-late', 'l1', [uturn('l1', 'Hello again')]));
  assert.deepEqual(seen[0]!.c.history!.map(t => t.id), ['l1'], '4 h 1 m after: fresh');
  assert.ok(seen[0]!.c.handoverNote, 'fresh, with the note');
  assert.equal(continuityFacts('l1')?.continuity?.thread, 'fresh'); assert.equal(continuityFacts('l1')?.continuity?.gapMinutes, 241);
  // A remote or trigger turn never carries a thread.
  const remote = withHandoverNote(recorder(seen), { mode: 'qwen-apple', deps: { ...threadDeps(ENDED + 3600_000, [record('tai-prev', priorTurns)]), originOf: () => 'remote' } });
  await remote.respond('From my phone', turnCtx('tai-remote', 'm1', [uturn('m1', 'From my phone')]));
  assert.ok(!seen[1]!.c.history!.some(t => t.id.startsWith('carried')), 'a remote-device conversation never continues');
  const trig = withHandoverNote(recorder(seen), { mode: 'qwen-apple', deps: { ...threadDeps(ENDED + 3600_000, [record('tai-prev', priorTurns)]), originOf: () => 'trigger' } });
  await trig.respond('Morning brief', turnCtx('tai-trigger', 't1', [uturn('t1', 'Morning brief')]));
  assert.ok(!seen[2]!.c.history!.some(t => t.id.startsWith('carried')), 'a trigger-started conversation never continues');
  // The earlier conversation came from a paired device: it is not carried on; the one before it is.
  const fromPhone = record('tai-phone', [uturn('f1', 'Remote question', { from: 'from iPhone' } as never), aturn('f2', 'Remote answer')]);
  const both = withHandoverNote(recorder(seen), { mode: 'qwen-apple', deps: threadDeps(ENDED + 3600_000, [fromPhone, record('tai-prev', priorTurns)]) });
  await both.respond('Carry on', turnCtx('tai-own', 'o1', [uturn('o1', 'Carry on')]));
  assert.equal(seen[3]!.c.history![0]!.id, 'carried-summary:tai-prev', 'only Ty’s own local conversation is carried');
  // MacGPT (answers made off this Mac) never carries a thread in.
  const mac = withHandoverNote(recorder(seen), { mode: 'macgpt', deps: threadDeps(ENDED + 3600_000, [record('tai-prev', priorTurns)]) });
  await mac.respond('Carry on', turnCtx('tai-mac', 'g1', [uturn('g1', 'Carry on')]));
  assert.ok(!seen[4]!.c.history!.some(t => t.id.startsWith('carried')));
  // A short conversation with no saved summary: just its last two turns.
  const short = carryThread({ sessionId: 's', mode: 'qwen-apple', endedAt: ENDED, turns: priorTurns.slice(0, 2), restrictionsKnown: true }, null, ENDED + 3 * 3600_000 + 59 * 60_000)!;
  assert.deepEqual(short.turns.map(t => t.id), ['carried:p1', 'carried:p2']); assert.equal(short.summarized, false);
  // A record saved before restrictions were kept is never carried (its restrictions are unknown).
  assert.equal(carryThread({ sessionId: 's', mode: 'qwen-apple', endedAt: ENDED, turns: priorTurns, restrictionsKnown: false }, 'x', ENDED + 60_000), null);
});

// ── recall follows the topic ──
const hit = (id: string, text: string) => ({ memory: { id, text, kind: 'fact', source: 'owner', tier: 'core', createdAt: 1, updatedAt: 1, sourceRefs: [] }, score: 0.9, basis: 'keyword' as const });
await provesAsync({ ...C, id: 'v6874.d3.recall_uses_topic_pointing_without_topic_recalls_nothing', sourceRef: 'withMemory → recallTopic.topicLine/recallQuery/pointingSentence → memory search; telemetry recallQuery' }, async () => {
  resetEarlyStartForTests(); resetRecallTopicForTests(); resetContinuityFactsForTests();
  const queries: string[] = [];
  const search = (async (q: { text: string }) => { queries.push(q.text); return { basis: 'keyword', model: null, hits: /projector/.test(q.text) ? [hit('m-proj', 'The projector mount needs a ceiling arm.')] : [] }; }) as never;
  const seen: Seen[] = [];
  const mem = withMemory(recorder(seen), { search });
  assert.ok(pointingSentence('what is this?') && pointingSentence('and that one?') && !pointingSentence('what about the projector?'));
  await mem.respond('what is this?', turnCtx('s', 'q1', [uturn('q1', 'what is this?')]));
  assert.equal(queries.length, 0, 'a pointing sentence with no topic recalls nothing');
  assert.equal(seen[0]!.c.memory, undefined);
  assert.deepEqual(continuityFacts('q1')?.recallQuery, { topic: false, skippedPointing: true });
  const history = [uturn('h1', "I'm mounting the projector above the studio desk."), aturn('h2', 'Good plan.'), uturn('q2', 'what is this?')];
  assert.match(topicLine(history, { turnId: 'q2' }), /projector/);
  await mem.respond('what is this?', turnCtx('s', 'q2', history));
  assert.equal(queries.length, 1, 'the same sentence with a topic recalls');
  assert.equal(queries[0], recallQuery('what is this?', topicLine(history, { turnId: 'q2' })), 'searched with the sentence and the topic line');
  assert.match(seen[1]!.c.memory!.full.text, /ceiling arm/);
  assert.deepEqual(continuityFacts('q2')?.recallQuery, { topic: true, skippedPointing: false });
  // A carried earlier conversation gives the first turn its topic.
  const carried = carryThread({ sessionId: 'x', mode: 'qwen-apple', endedAt: ENDED, turns: priorTurns, restrictionsKnown: true }, 'Planned the projector mount and the cable run.', ENDED + 60_000)!;
  // Checkpoint A (C4): a pointing sentence skips recall even in a continued thread (only a topic named in this
  // conversation counts for it; Ty's desk look waited 7.6 s on a recall by the carried topic)…
  await mem.respond('and that one?', turnCtx('s2', 'q3', [...carried.turns, uturn('q3', 'and that one?')]));
  assert.equal(queries.length, 1, 'a pointing sentence in a continued thread recalls nothing');
  assert.deepEqual(continuityFacts('q3')?.recallQuery, { topic: true, skippedPointing: true });
  // …while any other sentence in the continued thread is still searched with the carried topic.
  await mem.respond('how heavy is the mount?', turnCtx('s2', 'q4', [...carried.turns, uturn('q4', 'how heavy is the mount?')]));
  assert.match(queries[1]!, /projector/, 'the carried thread’s topic is used');
});

await provesAsync({ ...C, id: 'v6874.d3.early_memory_search_still_reused', sourceRef: 'withMemory registerEarlyWork(memory-search) + takeEarly: same query early and in the turn' }, async () => {
  resetEarlyStartForTests(); resetRecallTopicForTests();
  let calls = 0;
  const search = (async (q: { text: string }) => { calls++; return { basis: 'keyword', model: null, hits: [hit('m1', `Memory for ${q.text}`)] }; }) as never;
  const seen: Seen[] = [];
  const mem = withMemory(recorder(seen), { search });
  beginEarly('Tell me about the projector mount plans');
  await mem.respond('Tell me about the projector mount plans.', turnCtx('e', 'e1', [uturn('e1', 'Tell me about the projector mount plans.')]));
  assert.equal(calls, 1, 'no topic yet: the early search is the turn’s search');
  assert.equal(earlyStats.used, 1);
  // The next turn: the topic as of the last turn is known, so the early search is built the same way and reused.
  const h2 = [uturn('e1', 'Tell me about the projector mount plans.'), aturn('e1a', 'Sure.'), uturn('e2', 'What length of cable do I need')];
  beginEarly('What length of cable do I need');
  await mem.respond('What length of cable do I need', turnCtx('e', 'e2', h2));
  assert.equal(calls, 2, 'with a topic: still one search, begun early and reused');
  assert.equal(earlyStats.used, 2);
  assert.match(seen[1]!.c.memory!.full.text, /projector/, 'the reused search carried the topic');
});

server.close();
finishEvidenceSuite('v6.8.7.4 Gate 3 (D3) — the handover note, threads within four hours, and recall that follows the topic (real launcher memory store over loopback; scripted Apple model and transcripts)');
