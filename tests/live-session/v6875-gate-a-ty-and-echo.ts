// v6.8.7.5 Gate A, item 5 — every stored frame and summary names Ty, everything written from now on says Ty, and her own
// reply heard back (an echo) is never learned, noticed or used. Cause (Ty's checks): the Gate T corrective's migration
// rewrote only `tai-learned` rows, so noticed memories, saved conversation summaries and the note's lines still said "the
// owner" / "The boss" (Qwen: "the owner is still unsure about the build", from a Lately line); and with echo cancellation
// off her reply came back as Ty's turn and was noticed as his commitment. Real launcher memory store (temp dir), the real
// observer and the real noticer helpers. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createMemoryStore, tyFrame, tyInModelText, tyInSummary, tyInMemory } from '../../scripts/tai-store/memory.mjs';
import { NOTICE_INSTRUCTIONS, NOTICE_SCHEMA, EPISODE_INSTRUCTIONS, episodeTranscript, judgeProposal } from '../../scripts/tai-store/noticer.mjs';
import { learnFromOwnerText } from '../../src/utils/tai/memory/learner';
import { OWNER_FRAME, MEMORY_HEADERS } from '../../src/utils/tai/memory/packer';
import { NOTE_INSTRUCTIONS, NOTE_SCHEMA } from '../../src/utils/tai/memory/handoverNote';
import { summaryToSave } from '../../src/utils/tai/memory/rollingSummary';
import { isEchoOfReply, echoMeasure, lastReplyBefore, echoStats, ECHO_MIN_WORDS, ECHO_SIMILARITY, allWordsHers, herLead } from '../../src/utils/tai/memory/echo';
import { createMemoryObserver, endedSession } from '../../src/utils/tai/memory/observer';
import type { TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

/* ── 1. one migration for every stored frame and summary ── */
await provesAsync({ claim: ['v6875.a.stored_frames_and_summaries_name_ty'], evidence: ['production-behavior'], id: 'v6875.a.migration_rewrites_noticed_episodes_and_note', sourceRef: 'tai-store/memory.mjs MIGRATIONS[last] → migrateToTy: tyFrame, tyInModelText, tyInSummary, tyInHandoverNote' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-gate-a-ty-'));
  let store = createMemoryStore({ dir });
  let n = 0;
  const mk = (text: string, source: string, kind = 'fact', by = 'noticer') => store.put({ text, kind, source, sourceRefs: [], ...(kind === 'episode' ? { importKey: `episode:s${++n}` } : {}) }, { by }).memory.id as string;
  const rows: Record<string, [string, string, string]> = {};   // id → [before, after, why]
  const row = (before: string, after: string, source: string, kind = 'fact', why = '') => { rows[mk(before, source, kind, source === 'owner' ? 'owner' : source === 'tai-learned' ? 'tai' : source === 'imported' ? 'import' : 'noticer')] = [before, after, why]; };
  // Noticed memories: the noticer's fallback frame (Ty's words quoted) and the model's sentences.
  row('The boss said: "I\'m building a floating shelf above my desk for the synths"', 'Ty said: "I\'m building a floating shelf above my desk for the synths"', 'tai-noticed', 'fact', 'frame; his quoted words stay');
  row('The owner said: "the owner of the venue wants the mix by Friday"', 'Ty said: "the owner of the venue wants the mix by Friday"', 'tai-noticed', 'fact', 'inside his quote nothing changes');
  row("The owner is building a cedar rack above the owner's desk.", "Ty is building a cedar rack above Ty's desk.", 'tai-noticed', 'fact', 'role noun and possessive');
  row('The owner mentioned the boss wants the stems before the weekend.', 'Ty mentioned the boss wants the stems before the weekend.', 'tai-noticed', 'fact', 'an owner-era text: "the boss" is someone else');
  row('Ty mentioned that his boss is moving the session to Thursday.', 'Ty mentioned that his boss is moving the session to Thursday.', 'tai-noticed', 'fact', 'already Ty; "his boss" is not a role noun');
  // Conversation summaries (episodes), with the app's " After that: " tail of labelled turns.
  row('The owner asked what he is building above his desk; the owner is still unsure about the build. TAI suggested oak.', 'Ty asked what he is building above his desk; Ty is still unsure about the build. TAI suggested oak.', 'tai-noticed', 'episode', 'Ty\'s Lately example');
  row('Owner asked about monitor placement. TIA said "Sure, boss, the owner manual is in the drawer." After that: Owner: Thanks, the boss of the label called. TAI: Anytime, boss.', 'Ty asked about monitor placement. TIA said "Sure, boss, the owner manual is in the drawer." After that: Ty: Thanks, the boss of the label called. TIA: Anytime, boss.', 'tai-noticed', 'episode', 'labels only in the tail; her quoted "boss" stays');
  row('Boss asked TIA to compare two DAWs and decided on Logic. The boss will try the trial first.', 'Ty asked TIA to compare two DAWs and decided on Logic. Ty will try the trial first.', 'tai-noticed', 'episode', 'boss-era summary');
  row('Ty and TIA talked about the owner of the rehearsal space raising the rent.', 'Ty and TIA talked about the owner of the rehearsal space raising the rent.', 'tai-noticed', 'episode', '"the owner of" is someone else');
  // What Ty asked to remember: only the frame; the body is his words.
  row('The boss prefers the owner manual kept in the drawer.', 'Ty prefers the owner manual kept in the drawer.', 'tai-learned', 'preference', 'frame only');
  // Ty's own and imported memories are his words: never touched.
  row('The boss at my day job is Sam.', 'The boss at my day job is Sam.', 'owner', 'fact', 'his own words');
  row('The owner of the flat is Dana.', 'The owner of the flat is Dana.', 'imported', 'note', 'his imported file');
  store.handoverPut({ by: 'apple-model', writtenAt: Date.UTC(2026, 10, 16, 18), sections: {
    about: [{ text: 'The boss prefers the owner manual kept in the drawer.' }, { text: 'The boss at my day job is Sam.' }, { text: 'The owner calls the studio the boss room.', edited: true }],
    inProgress: [{ text: "The owner is building a cedar rack above the owner's desk." }, { text: 'Boss is finishing the synth shelf this week.', pinned: true }],
    lately: [{ text: 'Mon, Nov 16: The owner asked what he is building above his desk; the owner is still unsure about the build.', at: Date.UTC(2026, 10, 16) }] } });
  const path = store.path as string; store.close();
  // Back to the version before this build's rewrite, as Ty's store is today, and open it again.
  const db = new DatabaseSync(path), v = Number((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version);
  db.exec(`PRAGMA user_version = ${v - 1}`); db.close();
  store = createMemoryStore({ dir });
  for (const [id, [before, after, why]] of Object.entries(rows)) assert.equal(store.get(id).text, after, `${why}: ${before}`);
  const note = store.handoverGet()!;
  assert.deepEqual(note.sections.about.map((l: { text: string }) => l.text), ['Ty prefers the owner manual kept in the drawer.', 'The boss at my day job is Sam.', 'The owner calls the studio the boss room.'], 'a memory line gets its memory\'s rule; his own memory and his edited line stay');
  assert.deepEqual(note.sections.inProgress.map((l: { text: string }) => l.text), ["Ty is building a cedar rack above Ty's desk.", 'Ty is finishing the synth shelf this week.']);
  assert.equal(note.sections.inProgress[1].pinned, true, 'a pinned line stays pinned');
  assert.deepEqual(note.sections.lately.map((l: { text: string }) => l.text), ['Mon, Nov 16: Ty asked what he is building above his desk; Ty is still unsure about the build.']);
  // Runs once: opening again changes nothing; and every rule is idempotent on its own output.
  store.close(); store = createMemoryStore({ dir });
  for (const [id, [, after]] of Object.entries(rows)) { const m = store.get(id); assert.equal(m.text, after); assert.equal(tyInMemory(m), after, 'idempotent'); }
  store.close();
});

proves({ claim: ['v6875.a.stored_frames_and_summaries_name_ty'], evidence: ['production-behavior'], id: 'v6875.a.rewrite_rules_and_what_they_leave', sourceRef: 'tai-store/memory.mjs tyFrame, tyInModelText, tyInSummary' }, () => {
  assert.equal(tyFrame("The owner's name is Ty."), "Ty's name is Ty.");
  assert.equal(tyFrame('The owner told you: "the snare is a Ludwig"'), 'Ty told you: "the snare is a Ludwig"');
  assert.equal(tyFrame('The owner corrected TAI: the boss is Sam'), 'Ty corrected TIA: the boss is Sam', 'his correction is his words');
  for (const same of ['The ownership papers are in the blue folder.', 'The bossa nova record is on the shelf.', 'Ty said: "the boss wants it"']) assert.equal(tyFrame(same), same);
  // Model text: the address word, other people's bosses and owners, longer words, quotes: untouched.
  for (const same of ['Sure thing, boss.', 'Ty said his boss wants the mix.', 'The studio owner lent Ty a mic.', 'The owner of the shop called.', 'TIA said "the owner is right, boss".', 'The ownership and the bossa nova.'])
    assert.equal(tyInModelText(same), same, same);
  assert.equal(tyInModelText("The boss's band plays Friday; TIA told the boss to rest."), "Ty's band plays Friday; TIA told Ty to rest.");
  assert.equal(tyInModelText('Summary: Owner wants oak. Owner\'s desk is small.'), "Summary: Ty wants oak. Ty's desk is small.");
  assert.equal(tyInModelText('He said "the owner is unsure" and the owner left'), 'He said "the owner is unsure" and Ty left', 'outside the quote only');
  assert.equal(tyInModelText('The owner said: "unclosed quote about the owner'), 'Ty said: "unclosed quote about the owner', 'an unclosed quote protects to the end');
  assert.equal(tyInSummary('Boss: hi After that: Boss: the owner called TAI: ok'), 'Ty: hi After that: Ty: the owner called TIA: ok');
});

/* ── 2. everything that writes from now on writes "Ty" ── */
proves({ claim: ['v6875.a.writers_say_ty'], evidence: ['production-behavior'], id: 'v6875.a.learner_noticer_summaries_note_packer', sourceRef: 'memory/learner.ts, tai-store/noticer.mjs, memory/rollingSummary.ts, memory/handoverNote.ts, memory/packer.ts' }, () => {
  assert.equal(learnFromOwnerText('Remember that my snare is a Ludwig.')!.text, 'Ty said: "my snare is a Ludwig"');
  assert.equal(learnFromOwnerText('I prefer short answers.')!.text, 'Ty prefers short answers.');
  const turn = { id: 't1', text: "I'm building a cedar rack above my desk for the synths" };
  assert.equal((judgeProposal(turn, { keep: true, text: 'The owner is building a cedar rack above the desk for synths.', kind: 'fact', category: 'project', subject: 'cedar rack' }) as { keep: { text: string } }).keep.text, 'Ty is building a cedar rack above the desk for synths.');
  assert.equal(episodeTranscript({ turns: [{ role: 'user', text: 'Hi there' }, { role: 'assistant', text: 'Hello, boss.' }] }).text, 'Ty: Hi there\nTIA: Hello, boss.');
  assert.equal(summaryToSave({ ids: ['a'], summary: 'Ty asked.' }, [{ id: 'a', role: 'user', text: 'x' }, { id: 'b', role: 'user', text: 'More' }, { id: 'c', role: 'assistant', text: 'Sure' }]), 'Ty asked. After that: Ty: More TIA: Sure');
  for (const text of [NOTICE_INSTRUCTIONS, JSON.stringify(NOTICE_SCHEMA), EPISODE_INSTRUCTIONS, NOTE_INSTRUCTIONS, JSON.stringify(NOTE_SCHEMA), OWNER_FRAME, MEMORY_HEADERS.full, MEMORY_HEADERS.compact])
    assert.doesNotMatch(text, /\bowner\b|\bboss\b/i, text);
});

/* ── 3. her reply heard back is not Ty's turn ── */
const REPLY = "Your floating shelf is going above the desk, boss. I'd use two oak brackets and keep the synths on the lower level so the cables reach. Want me to add that to the build notes?";
proves({ claim: ['v6875.a.echo_is_not_his_turn'], evidence: ['production-behavior'], id: 'v6875.a.echo_measure', sourceRef: 'memory/echo.ts isEchoOfReply (LCS over the user turn, minimum words, reply share)' }, () => {
  assert.equal(ECHO_MIN_WORDS, 6); assert.equal(ECHO_SIMILARITY, 0.75);
  assert.ok(isEchoOfReply(REPLY, REPLY), 'verbatim');
  const noisy = "shelf is going above the desk boss I use two oak rackets and keep the since on the lower level so cables reach want me to add that to the bill notes";
  assert.ok(isEchoOfReply(noisy, REPLY), `clipped start, dropped and misheard words (${JSON.stringify(echoMeasure(noisy, REPLY))})`);
  assert.ok(isEchoOfReply("Sure, I'll add that to the build notes now.", "Sure, I'll add that to the build notes now, boss."), 'a short reply, heard back whole');
  for (const genuine of ['yes', 'Thanks!', 'Yes, add that to the build notes.', 'okay thanks that sounds good to me',
    'Wait, which oak brackets did you mean, and will the cables really reach the synths on the lower level if I move the desk to the window?'])
    assert.equal(isEchoOfReply(genuine, REPLY), false, `${genuine} (${JSON.stringify(echoMeasure(genuine, REPLY))})`);
  assert.equal(isEchoOfReply(REPLY, null), false, 'no reply, no echo');
  assert.equal(lastReplyBefore([{ id: 'a', role: 'assistant', t: 'one' }, { id: 'u', role: 'user', t: 'x' }, { id: 'b', role: 'assistant', t: 'two' }], 'u', x => x.t), 'one');
  assert.equal(lastReplyBefore(undefined, 'u', () => 'x'), null);
});

/* ── v6.8.8 Gate A2 item 6: numbers in digits, and her words in front of his (Ty's conversation tai-mws71spg-aqgq49) ── */
proves({ claim: undefined as never, evidence: ['production-behavior'], id: 'v688.a2_6.digits_and_her_words_in_front', sourceRef: 'memory/echo.ts echoMeasure (number tokens), allWordsHers, herLead' }, () => {
  // u3: "3" for her "three" is set aside: neither shared nor unshared.
  const R1 = 'Octopuses have three hearts!';
  const m = echoMeasure('Octopuses have 3 hearts.', R1);
  assert.deepEqual([m.userWords, m.shared, m.numbers], [3, 3, 1]);
  assert.ok(allWordsHers('Octopuses have 3 hearts.', R1));
  assert.equal(isEchoOfReply('Octopuses have 3 hearts.', R1), false, 'short: words alone never make it an echo (the voice side adds its sound)');
  // A long echo with digits for her spoken numbers, and her digits heard as words.
  assert.ok(isEchoOfReply('i set a timer for 10 minutes and i will tell you when the pasta is ready', 'Okay, I set a timer for ten minutes and I will tell you when the pasta is ready.'));
  const weather = "It's 72 degrees and sunny in Pittsburgh this afternoon, with a light breeze from the west.";
  assert.ok(isEchoOfReply('its seventy two degrees and sunny in pittsburgh this afternoon with a light breeze from the west', weather), JSON.stringify(echoMeasure('its seventy two degrees and sunny in pittsburgh this afternoon with a light breeze from the west', weather)));
  // Not hers: digits alone have no words to judge; his own numbers and words stay his.
  for (const genuine of ['42', 'set it for 20 minutes', 'what about 3 eggs'])
    assert.equal(allWordsHers(genuine, 'Okay, I set a timer for ten minutes.'), false, genuine);
  assert.equal(isEchoOfReply('set it for 20 minutes instead of 10 please', 'Okay, I set a timer for 10 minutes.'), false);

  // u9: one final ran from her words into his question. Whole, it is half hers (kept whole before); his part is the lead's rest.
  const R3 = "Exactly! It's a fascinating adaptation for their aquatic lifestyle.";
  const U9 = "It's a fascinating adaptation for their aquatic lifestyle.  Why is the sky blue?  Keep it short.";
  assert.equal(echoMeasure(U9, R3).similarity, 0.5); assert.equal(isEchoOfReply(U9, R3), false);
  const lead = herLead(U9, R3);
  assert.deepEqual(lead && { kept: lead.kept, removedWords: lead.removedWords, keptWords: lead.keptWords, short: lead.short }, { kept: 'Why is the sky blue? Keep it short.', removedWords: 8, keptWords: 8, short: false });
  // A common word of his that is also later in her reply does not pull the cut into his sentence.
  assert.equal(herLead(U9, `${R3} Down in the deep, the blue light is all they see.`)?.kept, 'Why is the sky blue? Keep it short.');
  // His words first: no lead. A one-word lead is short (the voice side must also have its sound in her playback).
  assert.equal(herLead('Why is the sky blue? Keep it short.', R3), null);
  assert.deepEqual(herLead('Exactly why is the sky blue', R3) && { kept: herLead('Exactly why is the sky blue', R3)!.kept, short: herLead('Exactly why is the sky blue', R3)!.short }, { kept: 'why is the sky blue', short: true });
  // A chunk holding her last word and his first is kept whole: his words are never removed.
  assert.equal(herLead("It's a fascinating adaptation for their aquatic lifestyle.Why is the sky blue?", R3)?.kept, 'lifestyle.Why is the sky blue?');
  // All hers is not a lead (the whole turn is judged as an echo, or not); none of hers is not a lead.
  assert.equal(herLead(R3, R3), null); assert.equal(herLead('yes', R3), null);
});

await provesAsync({ claim: ['v6875.a.echo_is_not_his_turn'], evidence: ['production-behavior'], id: 'v6875.a.observer_skips_echo_for_learning_and_noticing', sourceRef: 'memory/observer.ts observe(user.final) + endedSession/echoTurnIds; memory/rollingSummary.ts summaryToSave(leaveOut)' }, async () => {
  const learned: string[] = [], ended: Array<{ turns: Array<{ id: string; role: string; text: string }>; summary?: string }> = [], used: unknown[] = [];
  const obs = createMemoryObserver({ learn: async (_id, text) => { learned.push(text); return null; }, used: (async (...a: unknown[]) => { used.push(a); return []; }) as never,
    ended: (async (s: never) => { ended.push(s); return { queued: 1 }; }) as never, active: (async () => ({})) as never, handover: async () => null });
  const assistant = (id: string, text: string) => ({ id, role: 'assistant', generatedText: text, delivery: 'completed', status: 'final', text: '' });
  const user = (id: string, text: string) => ({ id, role: 'user', text, status: 'final' });
  const s = { sessionId: 'sess-gate-a', mode: 'qwen-apple', startedAt: 1, turns: [user('u1', 'Where should the shelf go?'), assistant('a1', REPLY), user('u2', REPLY), user('u3', 'I promise to finish the cedar rack this weekend.')] } as unknown as TaiSessionV1;
  const before = { ...echoStats };
  obs.observe({ type: 'user.final', at: 1, epoch: 1, turnId: 'u2', text: REPLY, source: 'apple-transcribed' } as never, s);
  obs.observe({ type: 'user.final', at: 2, epoch: 1, turnId: 'u3', text: 'I promise to finish the cedar rack this weekend.', source: 'apple-transcribed' } as never, s);
  obs.observe({ type: 'session.stopped', at: 3, epoch: 1 } as never, s);
  await new Promise(r => setTimeout(r, 20));
  assert.deepEqual(learned, ['I promise to finish the cedar rack this weekend.'], 'the echo is not learned from; his own turn is');
  assert.equal(echoStats.live - before.live, 1); assert.equal(echoStats.ended - before.ended, 1, 'counted, never kept as text');
  assert.deepEqual(ended[0]!.turns.map(t => t.id), ['u1', 'a1', 'u3'], 'the noticer never sees the echo');
  assert.deepEqual(endedSession(s).turns.map(t => t.id), ['u1', 'a1', 'u3']);
  assert.equal(summaryToSave({ ids: ['u1', 'a1'], summary: 'Ty asked where the shelf goes.' }, [...ended[0]!.turns.slice(0, 2), { id: 'u2', role: 'user', text: REPLY }, ended[0]!.turns[2]!], undefined, new Set(['u2'])),
    'Ty asked where the shelf goes. After that: Ty: I promise to finish the cedar rack this weekend.', 'the echo is not added after the summary');
});

finishEvidenceSuite('v6.8.7.5 Gate A item 5 · Ty in every stored frame and summary; her echo is not his turn · $0');
