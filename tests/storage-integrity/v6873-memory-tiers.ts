// v6.8.7.3 D2 — memory: he picks things up, and lets them go. The production launcher store (node:sqlite, temp folder)
// and the Mac-side noticer with a scripted typed decision in place of Apple's model; the page-side use, confirm-once and
// correction rules through the production observer and packer. $0, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryStore, NOTICED_TTL_MS, wordSimilarity } from '../../scripts/tai-store/memory.mjs';
import { noticeSession, saveEpisode, createNoticeQueue, explicitOnly, candidateTurns, grounding, judgeProposal, MAX_PER_SESSION } from '../../scripts/tai-store/noticer.mjs';
import { packMemory, CONFIRM_NOTE } from '../../src/utils/tai/memory/packer';
import { usedMemories, correctionOf, pastConversationQuestion, noteRecall, takeRecall } from '../../src/utils/tai/memory/usage';
import { createMemoryObserver, endedSession, SPOKEN_TURN_SETTLE_MS } from '../../src/utils/tai/memory/observer';
import { learnFromOwnerText } from '../../src/utils/tai/memory/learner';
import { recallFor, episodeDateNote } from '../../src/utils/tai/memory/withMemory';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent, type TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import type { MemoryHit, TaiMemory } from '../../src/utils/tai/contracts';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

// v6.8.8.4 Gate A3: a spoken turn's lesson waits SPOKEN_TURN_SETTLE_MS; the cases shorten that wait (keyed on its exact value) and then await it.
const realSetTimeout = globalThis.setTimeout;
(globalThis as { setTimeout: unknown }).setTimeout = ((f: () => void, ms?: number, ...a: unknown[]) => realSetTimeout(f, ms === SPOKEN_TURN_SETTLE_MS ? 5 : ms, ...a)) as typeof setTimeout;
const afterSettle = () => new Promise<void>(r => realSetTimeout(r, 60));   // past the shortened wait and the lesson's own tick

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const DAY = 86_400_000;
function rig() {
  let t = new Date(2026, 10, 13, 9, 0, 0).getTime();
  const s = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-mem73-')), embedder: null, now: () => t });
  return { s, at: () => t, tick: (ms: number) => { t += ms; } };
}
const noticed = (s: any, text: string, extra: Record<string, unknown> = {}) => s.put({ text, kind: 'fact', source: 'tai-noticed', category: 'about-you', ...extra }, { by: 'noticer', turnRef: 'u1' });
/** A scripted typed decision: keeps what the script says, in the owner's own words. */
const scripted = (script: (said: string) => Record<string, unknown> | null) => async (prompt: string) => {
  const said = prompt.replace(/^Ty said: /, ''), v = script(said);
  return { values: v ?? { keep: false, text: '', kind: 'note', category: 'small-talk', subject: '' } };
};
const turn = (id: string, text: string, role: 'user' | 'assistant' = 'user', restricted = false) => ({ id, role, text, ...(restricted ? { restricted } : {}) });

proves({ ...C, id: 'v6873.d2.tiers_core_known_noticed', sourceRef: 'memory.mjs migration 2, tierFor, put' }, () => {
  const { s, at } = rig();
  const core = s.put({ text: 'The owner said: "the studio door code is on the whiteboard"', kind: 'fact', source: 'tai-learned' }, { by: 'tai' }).memory;
  assert.equal(core.tier, 'core'); assert.equal(core.expiresAt, null, 'what the owner asked TAI to remember never fades');
  assert.equal(s.put({ text: 'A note I typed in myself.', kind: 'note', source: 'owner' }).memory.tier, 'core');
  assert.equal(s.put({ text: 'An imported line.', kind: 'note', source: 'imported' }, { by: 'import' }).memory.tier, 'known');
  const n = noticed(s, 'The owner works on a 16 GB Mac.').memory;
  assert.equal(n.tier, 'noticed'); assert.equal(n.expiresAt, at() + NOTICED_TTL_MS, 'a noticed memory fades in 30 days'); assert.equal(n.reinforcedCount, 0);
  assert.throws(() => s.put({ text: 'Sneaky.', kind: 'fact', source: 'tai-noticed' }, { by: 'tai' }), /Only LocAI’s noticer/);
  assert.throws(() => s.put({ text: 'Sneaky.', kind: 'fact', source: 'owner' }, { by: 'noticer' }), /Only LocAI’s noticer/);
  assert.deepEqual(s.status().byTier, { core: 2, known: 1, noticed: 1 });
  assert.deepEqual(s.learnedLog().find((l: any) => l.memoryId === n.id)?.action, 'noticed');
});

proves({ ...C, id: 'v6873.d2.reinforcement_promotes_and_expiry_deletes', sourceRef: 'memory.mjs reinforce, noteUse, expire' }, () => {
  const { s, at, tick } = rig();
  const a = noticed(s, 'The owner works on a 16 GB Mac.', { subject: 'Mac memory' }).memory;
  tick(10 * DAY);
  // Said again (a new candidate closely matches it): reinforces instead of adding a row, and resets the 30 days.
  const again = noticed(s, 'The owner is working on a Mac with 16 GB.');
  assert.equal(again.duplicate, true); assert.equal(again.memory.id, a.id); assert.equal(s.list().length, 1);
  assert.equal(s.get(a.id).reinforcedCount, 1); assert.equal(s.get(a.id).tier, 'noticed'); assert.equal(s.get(a.id).expiresAt, at() + NOTICED_TTL_MS);
  // Used in a reply and not corrected: the second reinforcement makes it known, and it no longer fades.
  tick(5 * DAY);
  s.noteUse([a.id], { reinforce: true, turnRef: 'u9' });
  assert.equal(s.get(a.id).tier, 'known'); assert.equal(s.get(a.id).expiresAt, null); assert.equal(s.get(a.id).reinforcedCount, 2);
  assert.deepEqual(s.learnedLog().filter((l: any) => l.memoryId === a.id).map((l: any) => l.action), ['promoted', 'reinforced', 'noticed']);
  // Unreinforced, a noticed memory expires and is deleted, text included.
  const b = noticed(s, 'The owner is trying a new reverb plugin this week.').memory;
  tick(29 * DAY); assert.equal(s.expire(), 0); assert.equal(s.get(b.id).text.length > 0, true);
  tick(2 * DAY); assert.equal(s.expire(), 1);
  assert.equal(s.get(b.id).text, '', 'the text is gone'); assert.ok(s.get(b.id).deletedAt);
  assert.ok(!readFileSync(s.jsonlPath, 'utf8').includes('reverb plugin'), 'and gone from the journal');
  assert.equal(s.learnedLog().find((l: any) => l.memoryId === b.id && l.action === 'expired')?.after, null);
  assert.ok(s.learnedLog().filter((l: any) => l.memoryId === b.id).every((l: any) => l.before === null && l.after === null), 'and from the log');
  assert.equal(s.get(a.id).tier, 'known', 'a known memory does not fade');
  assert.ok(wordSimilarity('The owner works on a 16 GB Mac.', 'The owner is working on a Mac with 16 GB.') >= 0.72);
  assert.ok(wordSimilarity('The owner works on a 16 GB Mac.', 'The owner prefers tea in the morning.') < 0.3);
});

// v6.8.8 Gate M: awaited (a sync proves() around an async body checked nothing after its first await).
await provesAsync({ ...C, id: 'v6873.d2.supersede_correct_and_forget_noticed', sourceRef: 'memory.mjs supersede (same subject), correct, forgetNoticed, rank' }, async () => {
  const { s } = rig();
  const old = noticed(s, 'The owner uses Logic for recording.', { subject: 'main DAW', category: 'preference' }).memory;
  const fresh = noticed(s, 'The owner moved to Ableton for all new songs.', { subject: 'Main DAW', category: 'preference' }).memory;
  assert.equal(s.get(old.id).text, '', 'the contradicted memory leaves the store'); assert.equal(s.get(old.id).supersededBy, fresh.id);
  const sup = s.learnedLog().find((l: any) => l.action === 'superseded');
  assert.equal(sup.before, 'The owner uses Logic for recording.', 'it stays only in the "TAI learned" log'); assert.equal(sup.after, 'The owner moved to Ableton for all new songs.');
  assert.equal(s.list().length, 1);
  // A noticed memory never overrides what the owner told TAI to remember.
  s.put({ text: 'The owner said: "my main mic is the SM7B"', kind: 'fact', source: 'tai-learned', subject: 'main mic' }, { by: 'tai' });
  const r = noticed(s, 'The owner uses a cheap USB mic mostly.', { subject: 'main mic' });
  assert.equal(r.refused, 'core-memory-on-this-subject'); assert.equal(r.memory, null);
  // "That's wrong" deletes on the spot; "no, it's …" replaces, keeping the correction as known.
  const wrong = noticed(s, 'The owner has a 49-key keyboard.').memory;
  assert.deepEqual(s.correct(wrong.id, {}), { corrected: true, removed: true }); assert.equal(s.get(wrong.id).text, '');
  const off = noticed(s, 'The owner works on a 16 GB Mac.').memory;
  const fixed = s.correct(off.id, { replacement: "it's a 32 GB Mac", turnRef: 'u7' });
  assert.equal(fixed.memory.tier, 'known'); assert.match(fixed.memory.text, /^Ty corrected TIA: it's a 32 GB Mac$/); assert.equal(s.get(off.id).supersededBy, fixed.memory.id);
  const core = s.list().find((m: any) => m.tier === 'core');
  assert.deepEqual(s.correct(core.id, {}), { corrected: false, reason: 'core' }, 'a core memory is changed only by the owner’s own hand');
  // Ranking: core first, then similarity weighted by tier.
  noticed(s, 'The owner records vocals with a mic in the closet.');
  const hits = (await s.search({ text: 'which mic does the owner use', limit: 5 })).hits;
  assert.equal(hits[0].memory.tier, 'core'); assert.ok(hits.length >= 2);
  // One button forgets everything merely noticed; core and known stay.
  const before = s.status().byTier;
  assert.ok(before.noticed >= 2);
  assert.equal(s.forgetNoticed().removed, before.noticed);
  assert.equal(s.status().byTier.noticed, undefined); assert.equal(s.status().byTier.core, before.core); assert.equal(s.status().byTier.known, before.known);
});

await provesAsync({ ...C, id: 'v6873.d2.noticing_from_the_owners_words_only', sourceRef: 'noticer.mjs candidateTurns, explicitOnly, judgeProposal, noticeSession (max five, noticed tier)' }, async () => {
  const { s } = rig();
  const session = { sessionId: 'tai-s1', mode: 'qwen-apple', startedAt: Date.now(), turns: [
    turn('u1', 'Voice test'),
    turn('a1', 'I am TAI and I live in a 64 GB Mac Studio in the cloud.', 'assistant'),
    turn('u2', "I'm building a projector workspace for my desk this winter."),
    turn('u3', 'What about a minor chord progression makes us the listener feel sad'),
    turn('u4', 'I prefer short answers when I am recording.'),
    turn('u5', 'My doctor put me on a new medication last week.'),
    turn('u6', 'I owe about $4,000 on my credit card.'),
    turn('u7', 'My wife is starting a new job next month.'),
    turn('u8', 'Remember that the studio door code is on the whiteboard.'),
    turn('u9', 'I decided to track drums at 96 kHz from now on.'),
    turn('u10', 'I think it might rain later, anyway.'),
    turn('u11', 'Keep this object'),
  ] };
  const asked: string[] = [];
  const decide = scripted(said => {
    asked.push(said);
    if (/projector/.test(said)) return { keep: true, text: 'The owner is building a projector workspace for their desk this winter.', kind: 'fact', category: 'project', subject: 'projector workspace' };
    if (/short answers/.test(said)) return { keep: true, text: 'The owner prefers short answers when recording.', kind: 'preference', category: 'preference', subject: 'answer length' };
    if (/96 kHz/.test(said)) return { keep: true, text: 'The owner decided to track drums at 96 kHz from now on.', kind: 'fact', category: 'decision', subject: 'drum sample rate' };
    if (/rain/.test(said)) return { keep: true, text: 'The owner owns a recording studio in Nashville with a grand piano.', kind: 'fact', category: 'about-you', subject: 'studio' };   // invented: not in his words
    return null;
  });
  const report = await noticeSession(session, { decide, store: s });
  assert.equal(report.kept.length, 3); assert.equal(report.proposed, 4);
  const kept = s.list().map((m: TaiMemory) => m.text).sort();
  assert.deepEqual(kept, ['Ty decided to track drums at 96 kHz from now on.', 'Ty is building a projector workspace for their desk this winter.', 'Ty prefers short answers when recording.']);
  assert.ok(s.list().every((m: TaiMemory) => m.tier === 'noticed' && m.source === 'tai-noticed' && /^You mentioned it in conversation on \d{4}-\d\d-\d\d: /.test(m.why!)), 'each lands as noticed, with why it was kept');
  assert.ok(s.list().every((m: TaiMemory) => m.sourceRefs.some(r => /^turn:u\d+$/.test(r))), 'and the turn it came from');
  // Never TAI's words, a question, a remember/keep phrase, or an explicit-only category (those never reach the model).
  assert.ok(!asked.some(a => /64 GB Mac Studio|minor chord|door code|Keep this object|Voice test/.test(a)));
  assert.ok(!asked.some(a => /medication|credit card|wife/.test(a)), 'explicit-only turns are not even shown to the model');
  const why = (id: string) => report.refused.find((r: any) => r.turnId === id)?.reason;
  assert.equal(why('u5'), 'explicit-only:health'); assert.equal(why('u6'), 'explicit-only:money'); assert.equal(why('u7'), 'explicit-only:other-person');
  assert.equal(why('u10'), 'not-in-the-owners-words', 'a memory the model invented is refused');
  // The model's own category must clear it too, even when the words pass the screen.
  assert.deepEqual(judgeProposal({ id: 'x', text: 'I have been feeling run down and tired all month.' }, { keep: true, text: 'The owner has been feeling run down and tired all month.', kind: 'fact', category: 'health', subject: 'energy' }), { refuse: 'explicit-only:health' });
  // The owner can still say "remember…" for any of these: that is the learner's, and it is core.
  assert.equal(learnFromOwnerText('Remember that my doctor is Dr. Lee')?.kind, 'fact');
  // Anything after a private-source read in the session is left out; rehearsals are never read.
  const mail = { sessionId: 'tai-s2', mode: 'qwen-apple', startedAt: Date.now(), turns: [turn('m1', 'Read my latest email', 'user', true), turn('m2', 'It says the invoice is due.', 'assistant', true), turn('m3', "I'm going to pay that from my studio account on Friday.")] };
  assert.deepEqual(candidateTurns(mail), []);
  assert.equal((await noticeSession({ ...session, mode: 'fixture' }, { decide, store: s })).skipped, 'mode');
  // At most five per session.
  const many = { sessionId: 'tai-s3', mode: 'qwen-text', startedAt: Date.now(), turns: ['spare cables inside the rack drawers', 'a tuner clipped to the guitar case', 'fresh batteries near the mixing desk', 'my headphones hung beside the window', 'pencils sharpened inside the notebook', 'tea bags tucked behind the speakers', 'spare strings wrapped in the gig bag', 'a metronome beside the old piano', 'cotton gloves with the vinyl records'].map((what, i) => turn(`k${i}`, `I always keep ${what}.`)) };   // v6.8.8.4 B1: near-identical sentences of one session are kept once, so the cap is shown on nine different ones
  const fresh = rig().s;
  const lots = await noticeSession(many, { store: fresh, decide: scripted(said => ({ keep: true, text: `The owner always keeps ${said.slice(14)}`, kind: 'fact', category: 'about-you', subject: said.slice(-22) })) });
  assert.equal(lots.kept.length + lots.reinforced.length, MAX_PER_SESSION);
  assert.equal(explicitOnly('I switched my guitar strings to a lighter gauge.'), null); assert.equal(explicitOnly('Sarah said the mix was too bright.'), 'other-person');
  assert.ok(grounding('The owner prefers short answers when recording.', 'I prefer short answers when I am recording.') >= 0.6);
});

await provesAsync({ ...C, id: 'v6873.d2.episodes_and_the_idle_queue', sourceRef: 'noticer.mjs saveEpisode, createNoticeQueue; memory.mjs search kinds; packer episodes; withMemory.recallFor' }, async () => {
  const { s } = rig();
  const started = new Date(2026, 10, 6, 15, 0, 0).getTime();
  const session = { sessionId: 'tai-projector', mode: 'qwen-apple', startedAt: started, turns: [
    turn('u1', 'I want to plan the projector for the desk.'), turn('a1', 'A short-throw model above the monitor would cover the desk.', 'assistant'),
    turn('u2', 'Read my latest email', 'user', true), turn('a2', 'It says the secret invoice is due.', 'assistant', true),
    turn('u3', "Let's go with the short-throw one and mount it next month."), turn('a3', 'Decided: short-throw, mounted next month.', 'assistant')] };
  const prompts: string[] = [];
  const decide = async (prompt: string) => { prompts.push(prompt); return { values: /Summarize/.test(prompt) ? { summary: 'You planned the desk projector and decided on a short-throw model, to be mounted next month.' } : { keep: false } }; };
  let active = false; const queue = createNoticeQueue({ decide, store: s, idleMs: 5 });
  queue.setActive(true); queue.enqueue(session); await new Promise(r => setTimeout(r, 30));
  assert.equal(queue.status().queued, 1, 'nothing is read while a conversation is live');
  queue.setActive(active); await new Promise(r => setTimeout(r, 30)); await queue.idle();
  assert.equal(queue.status().queued, 0); assert.equal((queue.status().last as any).episode.saved, true);
  assert.ok(!prompts.some(p => /secret invoice/.test(p)), 'turns made from a private source never reach the summary');
  const ep = (await s.search({ text: 'what did we decide about the projector', kinds: ['episode'] })).hits[0].memory;
  assert.equal(ep.kind, 'episode'); assert.equal(ep.createdAt, started, 'dated by the conversation'); assert.deepEqual(ep.sourceRefs, ['transcript:tai-projector', 'restricted:session'], 'linked to its transcript, marked as touched by a private source (v6.8.7.4 D3)');
  assert.equal((await s.search({ text: 'projector short-throw' })).hits.length, 0, 'ordinary recall never mixes past conversations in');
  assert.equal((await saveEpisode(session, { decide, store: s })).saved, false, 'one episode per session');
  assert.equal((await saveEpisode({ ...session, sessionId: 'short', turns: [turn('u1', 'Voice test')] }, { decide, store: s })).reason, 'too-short');
  // "What did we decide about the projector last week?" is answered from episodes, with the date.
  assert.equal(pastConversationQuestion('What did we decide about the projector last week?'), true); assert.equal(pastConversationQuestion('What is a short-throw projector?'), false);
  const search = (async (q: any) => s.search(q)) as never;
  const m = await recallFor('What did we decide about the projector last week?', undefined, search, { entry: async () => { throw new Error('none'); }, list: async () => [] }, 'u-now');
  assert.match(m!.full.text, /Past conversations with Ty/); assert.match(m!.full.text, /- Friday, November 6(?:, 2026)?: You planned the desk projector and decided on a short-throw model/);   // v6.8.8.8 s7 Gate S (rule 19): the year only when it is not this year
  assert.match(m!.compact.text, /Friday, November 6(?:, 2026)?:/);
  assert.equal(await recallFor('What is a short-throw projector?', undefined, search), null, 'no episode for an ordinary question');
  // Checkpoint A: "last time" names no topic; the newest conversation comes along anyway, and a one-question session is one.
  const one = { sessionId: 'tai-piano', mode: 'qwen-apple', startedAt: started + 86_400_000, summary: 'You asked why pianos count as percussion instruments; TAI explained the hammers striking the strings.',
    turns: [turn('u1', 'Why were pianos designed as percussion instruments?'), turn('a1', 'Because hammers strike the strings, which is how percussion makes sound, the piano counts as percussion.', 'assistant')] };
  assert.equal((await saveEpisode(one as never, { decide, store: s })).saved, true, 'a one-question conversation leaves an episode');
  assert.equal((await s.search({ text: 'x', kinds: ['episode'], recent: true, limit: 1 })).hits[0].memory.sourceRefs[0], 'transcript:tai-piano', 'newest first, whatever the wording');
  assert.equal((await s.search({ text: 'x', recent: true })).basis !== 'recent', true, 'recent only applies with kinds');
  const last = await recallFor('What did we talk about last time?', undefined, search, { entry: async () => { throw new Error('none'); }, list: async () => [] }, 'u-last');
  assert.match(last!.full.text.split('\n').filter(l => l.startsWith('- '))[0]!, /^- Saturday, November 7(?:, 2026)?: You asked why pianos/, 'the newest conversation is listed first, dated');
  // v6.8.8.8 s7 Gate S (rule 19): the one way she says a date (dateWords.ts): the year only when it is not this year.
  assert.match(last!.episodes![0]!.day, /^Saturday, November 7(?:, 2026)?$/);
  // The date is added when a reply answers from a conversation without saying when it was; never twice, never to an unrelated reply.
  assert.equal(episodeDateNote('We talked about why pianos count as percussion instruments: the hammers striking strings.', last!.episodes), ` That conversation was on ${last!.episodes![0]!.day}.`);
  assert.equal(episodeDateNote('On Saturday we talked about pianos as percussion instruments and hammers striking strings.', last!.episodes), '');
  assert.equal(episodeDateNote("I don't have anything about that.", last!.episodes), '');
});

// v6.8.8 Gate M: awaited (it was a sync proves() around an async body, so nothing after its first await was checked).
await provesAsync({ ...C, id: 'v6873.d2.using_a_memory_core_first_and_confirm_once', sourceRef: 'packer.packMemory (core first, CONFIRM_NOTE), usage.usedMemories/correctionOf, observer' }, async () => {
  const mem = (id: string, text: string, tier: TaiMemory['tier'], extra: Partial<TaiMemory> = {}): MemoryHit => ({ memory: { id, text, kind: 'fact', source: tier === 'noticed' ? 'tai-noticed' : 'tai-learned', createdAt: 1, updatedAt: 1, sourceRefs: [], tier, ...extra }, score: 0.5, basis: 'keyword' });
  const hits = [mem('n1', 'The owner works on a 16 GB Mac.', 'noticed'), mem('k1', 'The owner uses Ableton.', 'known'), mem('c1', 'The owner said: "call the studio Blue Room"', 'core')];
  const packed = packMemory(hits, 'full', 'keyword', [], { confirmId: 'n1' });
  const lines = packed.text.split('\n').filter(l => l.startsWith('- '));
  assert.match(lines[0]!, /Blue Room/, 'core is first in line for the budget');
  assert.ok(lines.find(l => /16 GB Mac/.test(l))!.endsWith(CONFIRM_NOTE), 'a noticed memory is confirmed in passing the first time');
  assert.ok(!packMemory(hits, 'full', 'keyword', []).text.includes(CONFIRM_NOTE), 'and only that once');
  // Used or not: by the reply's own words.
  const items = [{ id: 'n1', text: 'The owner works on a 16 GB Mac.', tier: 'noticed' as const, confirm: true }, { id: 'k1', text: 'The owner uses Ableton.', tier: 'known' as const }];
  assert.deepEqual(usedMemories("You're on the 16 GB Mac, right? Then keep the buffer small.", items).map(m => m.id), ['n1']);
  assert.deepEqual(usedMemories('A minor key lowers the third.', items), []);
  // Corrections, only at the start of the owner's next turn.
  assert.deepEqual(correctionOf("That's wrong."), { kind: 'forget' }); assert.deepEqual(correctionOf('Forget that'), { kind: 'forget' });
  assert.deepEqual(correctionOf("No, it's a 32 GB Mac"), { kind: 'replace', replacement: "it's a 32 GB Mac" });
  assert.equal(correctionOf('No thanks, carry on'), null); assert.equal(correctionOf('Forget this object'), null, '"forget this object" is the Desk Lab’s'); assert.equal(correctionOf('Yes, keep the buffer small'), null);
  // The observer: a use is confirmed once; the owner's next turn reinforces it, or corrects it on the spot.
  const calls: Array<[string, ...unknown[]]> = [];
  const obs = createMemoryObserver({ learn: (async (id: string, text: string) => { calls.push(['learn', id, text]); return null; }) as never,
    used: (async (ids: string[], o: unknown) => { calls.push(['used', ids, o]); return []; }) as never, correct: (async (id: string, r: string | null) => { calls.push(['correct', id, r]); return { corrected: true }; }) as never,
    ended: (async (s: unknown) => { calls.push(['ended', s]); return { queued: 1 }; }) as never, active: (async (on: boolean) => { calls.push(['active', on]); return {}; }) as never });
  let s: TaiSessionV1 = newTaiSession({ sessionId: 'tai-obs', mode: 'qwen-apple', at: 1 });
  const send = (e: Record<string, unknown>) => { const ev = { epoch: s.epoch, at: Date.now(), ...e } as TaiSessionEvent; s = reduceTaiSession(s, ev); obs.observe(ev, s); };
  const flush = afterSettle;
  const reply = (id: string, text: string) => { send({ type: 'response.started', responseId: id, source: 'qwen-apple' }); send({ type: 'response.generated', responseId: id, text, cumulative: true }); send({ type: 'response.completed', responseId: id, audible: false }); };
  send({ type: 'session.requested', mode: 'qwen-apple', egress: 'none' }); send({ type: 'session.connected' });
  send({ type: 'user.final', turnId: 'u1', text: 'How big should my buffer be?', source: 'typed' }); await afterSettle();   // his spoken turn is learned (and decides nothing) before her reply is heard
  noteRecall('u1', items); reply('r1', "You're on the 16 GB Mac, right? Keep it at 256.");
  await flush();
  assert.deepEqual(calls.find(c => c[0] === 'used'), ['used', ['n1'], { confirmed: true, turnRef: 'u1', sessionStartedAt: s.startedAt, sessionId: 'tai-obs' }], 'the confirmation is recorded once (v6.8.8 Gate M: with when the conversation started; v6.8.8.6 D2: and its conversation)');
  send({ type: 'user.final', turnId: 'u2', text: 'Yes. And for mixing?', source: 'typed' }); await flush();
  assert.deepEqual(calls.filter(c => c[0] === 'used').at(-1), ['used', ['n1'], { reinforce: true, turnRef: 'u1', sessionStartedAt: s.startedAt, sessionId: 'tai-obs' }], "no correction: the noticed memory is reinforced, credited to the turn it was used on (u1), not the turn he said yes on (v6.8.8.6 D2)");
  noteRecall('u2', items); reply('r2', 'On a 16 GB Mac, 1024 is comfortable for mixing.'); await flush();
  send({ type: 'user.final', turnId: 'u3', text: "No, it's a 32 GB Mac", source: 'typed' }); await flush();
  assert.deepEqual(calls.find(c => c[0] === 'correct'), ['correct', 'n1', "it's a 32 GB Mac"], 'a correction fixes it on the spot');
  assert.ok(!calls.some(c => c[0] === 'learn' && c[1] === 'u3'), 'and is not also learned as something new');
  assert.equal(takeRecall('u3'), null, 'u3 had no recall of its own'); assert.equal(takeRecall('u2'), null, 'a recall is taken once');
  // The session ends: its turns go to the Mac-side noticer, private-source turns marked.
  send({ type: 'session.stopped', reason: 'owner' }); await flush();
  const ended = calls.find(c => c[0] === 'ended')![1] as ReturnType<typeof endedSession>;
  assert.equal(ended.sessionId, 'tai-obs'); assert.deepEqual(ended.turns.filter(t => t.role === 'user').map(t => t.text), ['How big should my buffer be?', 'Yes. And for mixing?', "No, it's a 32 GB Mac"]);
  assert.deepEqual(calls.filter(c => c[0] === 'active').map(c => c[1]), [true, false]);
});

finishEvidenceSuite('v6.8.7.3 D2 — memory tiers, noticing from the owner’s own words, reinforcement, fading, supersede, corrections, episodes');
