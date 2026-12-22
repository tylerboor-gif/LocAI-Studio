// v6.8.8 Gate M2 — TAI recalls what is relevant, learns from typed turns, and says when recall gave up. $0, no model,
// no network beyond loopback. From Ty's transcripts tai-mwqup66o-2xym2p and tai-mwqvf338-iqttmd and his memory export of
// 2026-11-21 (store backend apple-nl, model apple-nl/sentence/en/r1).
// Item 1: an embedding hit is kept only when the memory and the turn share a content word (the store's stemmed
//         tokenizer). Raw similarity did not separate relevant from unrelated (0.53 vs 0.51 vs 0.33 vs 0.39–0.41).
// Item 2: typed turns are learned, reinforce and correct like spoken ones; scripted runs stay skipped.
// Item 3: route.memory says when recall gave up (never absent); the store's query-embedding wait ends before the app's.
// Item 4: a memory Ty added himself is packed as his words.
// The production launcher store (node:sqlite, temp folder) with a stand-in embedder that reproduces the similarities
// measured on Ty's Mac, the production withMemory, observer, learner and packer, recording stand-ins for the model.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryStore, QUERY_EMBED_WAIT_MS } from '../../scripts/tai-store/memory.mjs';
import { createMemoryObserver } from '../../src/utils/tai/memory/observer';
import { learnFromOwnerText } from '../../src/utils/tai/memory/learner';
import { noteRecall } from '../../src/utils/tai/memory/usage';
import { withMemory, recallFor, aboutOf, MEMORY_WAIT_MS } from '../../src/utils/tai/memory/withMemory';
import { packMemory, MEMORY_BUDGETS, OWNER_FRAME } from '../../src/utils/tai/memory/packer';
import { recallQuery } from '../../src/utils/tai/memory/recallTopic';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent, type TaiSessionV1, type TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import type { MemoryHit } from '../../src/utils/tai/contracts';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

// The memory texts. The monitors memory is Ty's own, word for word. The shelves memory is the speed check's sentence 16
// as the noticer keeps it. The verified records are in verifiedMemoryText's own form (capabilities/verifiedMemory.ts).
const T = {
  monitors: 'My studio monitors are Mackie Thump Pro XLs',
  shelves: 'The owner wants to put three shelves above the studio desk for the small synths.',
  vocals: 'The owner records vocals in the closet.',
  notesRecord: 'Saved “LocAI shortcut test” to Apple Notes on Nov 20, 2026, 4:12 PM.',
  calendarRecord: 'Added “Dentist” to the calendar for Nov 24, 2026, 9:00 AM (on Nov 20, 2026, 4:15 PM; a past action: read the calendar for whether it is still there).',
} as const;
type Key = keyof typeof T;
const Q = {
  monitors: 'What monitors do I use in the studio?',
  building: 'What am I building above my desk?',
  castIron: 'How long should I preheat a cast iron pan?',
  thanks: 'thanks',
  shortcut: 'Did you add the LocAI shortcut test?',
  calendar: "What's on my calendar tomorrow?",
} as const;
// Similarities as measured on Ty's Mac (the rest 0.23 to 0.26); the shortcut and calendar rows are the same shape.
const SIM: Record<string, Partial<Record<Key, number>>> = {
  [Q.monitors]: { monitors: 0.33, shelves: 0.30, vocals: 0.24, notesRecord: 0.40, calendarRecord: 0.39 },
  [Q.building]: { monitors: 0.26, shelves: 0.53, vocals: 0.23, notesRecord: 0.40, calendarRecord: 0.39 },
  [Q.castIron]: { monitors: 0.24, shelves: 0.51, vocals: 0.24, notesRecord: 0.41, calendarRecord: 0.39 },
  [Q.thanks]: { monitors: 0.25, shelves: 0.30, vocals: 0.25, notesRecord: 0.40, calendarRecord: 0.40 },
  [Q.shortcut]: { monitors: 0.25, shelves: 0.25, vocals: 0.23, notesRecord: 0.60, calendarRecord: 0.45 },
  [Q.calendar]: { monitors: 0.24, shelves: 0.26, vocals: 0.24, notesRecord: 0.40, calendarRecord: 0.50 },
};
const KEYS = Object.keys(T) as Key[], DIM = KEYS.length + 1;
/** Each memory is its own axis; a query is the measured similarities plus the remainder on axis 0 (unit length). */
function embedFor(text: string): number[] {
  const k = KEYS.find(x => T[x] === text);
  if (k) { const v = new Array(DIM).fill(0); v[KEYS.indexOf(k) + 1] = 1; return v; }
  const row = Object.entries(SIM).find(([q]) => text === q || text.startsWith(`${q} (`))?.[1] ?? {};
  // v6.8.8.11 s4: a memory with no measured similarity is on an axis no question here is near (likeness alone can recall now).
  if (/^The owner said/.test(text)) { const v = new Array(DIM).fill(0); v[1] = 0.6; v[2] = -0.8; return v; }
  const v = new Array(DIM).fill(0); let sq = 0;
  KEYS.forEach((x, i) => { const s = row[x] ?? 0.25; v[i + 1] = s; sq += s * s; });
  v[0] = Math.sqrt(Math.max(0, 1 - sq));
  return v;
}
const MODEL = 'apple-nl/sentence/en/r1';
const embedder = (slow = false) => ({ embed: async (sentences: string[]) => (slow && !KEYS.some(k => T[k] === sentences[0]) ? new Promise<never>(() => {}) : { vectors: sentences.map(embedFor), model: MODEL }) });

async function tyStore(opts: { slow?: boolean } = {}) {
  const s = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-gate-m2-')), embedder: embedder(opts.slow), isVerifiedActivity: () => true });
  const ids = {} as Record<Key, string>;
  ids.monitors = s.put({ text: T.monitors, kind: 'note', source: 'owner' }).memory.id;
  ids.shelves = s.put({ text: T.shelves, kind: 'fact', source: 'tai-noticed', category: 'about-you', sourceRefs: ['turn:u16'] }, { by: 'noticer' }).memory.id;
  ids.vocals = s.put({ text: T.vocals, kind: 'fact', source: 'tai-noticed', category: 'about-you', sourceRefs: ['turn:u3'] }, { by: 'noticer' }).memory.id;
  ids.notesRecord = s.put({ text: T.notesRecord, kind: 'event', source: 'tai-verified', sourceRefs: ['activity:act-notes'] }, { by: 'verifier' }).memory.id;
  ids.calendarRecord = s.put({ text: T.calendarRecord, kind: 'event', source: 'tai-verified', sourceRefs: ['activity:act-cal', 'eventId:ev-1'] }, { by: 'verifier' }).memory.id;
  await s.idle();
  return { s, ids };
}
type Store = Awaited<ReturnType<typeof tyStore>>['s'];
const found = async (s: Store, text: string, about: string | null = text) => (await s.search({ text, limit: 12, ...(about != null ? { about } : {}) })) as { basis: string; hits: MemoryHit[]; fallback?: string };
const idsOf = (r: { hits: MemoryHit[] }) => r.hits.map(h => h.memory.id);

const RELEVANT = { claim: 'v688.m2.recall_needs_a_shared_word', evidence: 'production-behavior' as const };
await provesAsync({ ...RELEVANT, id: 'v688.m2.tys_turns_recall_only_what_shares_a_word', sourceRef: 'memory.mjs search (sharesContentWord, gateWords over simWords) with similarities measured on Ty’s Mac' }, async () => {
  const { s, ids } = await tyStore();
  const mon = await found(s, Q.monitors);
  assert.equal(mon.basis, 'hybrid');   // rule 19, v6.8.8.11 s4: his words and the embedding together
  assert.ok(idsOf(mon).includes(ids.monitors), 'the monitors question keeps the monitors memory (0.33)');
  assert.ok(!idsOf(mon).includes(ids.notesRecord) && !idsOf(mon).includes(ids.calendarRecord), 'and not the unrelated verified records (0.40, 0.39)');
  const building = await found(s, Q.building);
  assert.ok(idsOf(building).includes(ids.shelves), '"What am I building above my desk?" keeps the shelves memory (0.53)');
  assert.ok(!idsOf(building).includes(ids.notesRecord) && !idsOf(building).includes(ids.calendarRecord), '"am" does not match a record’s "AM"');
  assert.deepEqual(idsOf(await found(s, Q.castIron)), [], 'the cast iron question keeps none (shelves scored 0.51)');
  assert.deepEqual(idsOf(await found(s, Q.thanks)), [], '"thanks" keeps none');
  const shortcut = await found(s, Q.shortcut);
  assert.equal(idsOf(shortcut)[0], ids.notesRecord, 'a verified action record comes back for a question about it');
  for (const h of shortcut.hits) assert.equal(h.basis, 'embedding');
  assert.ok(shortcut.hits[0]!.score > 0.59, 'ranked by embedding, raw score unchanged');
});

await provesAsync({ ...RELEVANT, id: 'v688.m2.the_check_reads_the_sentence_not_the_topic_line', sourceRef: 'withMemory → recallFor(search { text: recallQuery, about: text }) → memory.mjs search; recallTopic.recallQuery' }, async () => {
  const { s, ids } = await tyStore();
  // In Ty's check conversation the topic line carries "studio desk" into the cast iron question's query.
  const q = recallQuery(Q.castIron, 'studio remember desk faces window monitors');
  assert.deepEqual(idsOf(await found(s, q, Q.castIron)), [], 'the sentence decides: no studio memory for the cast iron question');
  // A pointing sentence names nothing itself: it is checked against its topic (v6.8.7.4 D3 recall-follows-topic).
  const pq = recallQuery('what about that one?', 'shelves synths');
  assert.deepEqual(aboutOf('what about that one?'), {}, 'no `about` for a pointing sentence');
  assert.ok(idsOf(await found(s, pq, null)).includes(ids.shelves));
  assert.deepEqual(idsOf(await found(s, pq, 'what about that one?')), [], 'checked against its own words it would find nothing');
  // The production turn path sends the sentence as `about`.
  const seen: Array<{ text: string; about?: string }> = [];
  const m = await recallFor(Q.castIron, undefined, (async (q: { text: string; about?: string; limit: number }) => { seen.push(q); return s.search(q); }) as never, {}, 'u3', q);
  assert.equal(m, null, 'nothing recalled');
  assert.deepEqual(seen[0], { text: q, limit: 12, includeEpisodes: true, about: Q.castIron });
});

await provesAsync({ ...RELEVANT, id: 'v688.m2.core_obeys_the_gate_kinds_unchanged_calendar_rule_kept', sourceRef: 'memory.mjs search rank (core first), kinds/recent; withMemory.recallFor CORR-03 isCalendarActionMemory' }, async () => {
  const { s, ids } = await tyStore();
  // Core keeps its place at the top, but only when it shares a word.
  const desk = s.put({ text: 'The owner said: "my studio desk faces the window"', kind: 'fact', source: 'tai-learned' }, { by: 'tai', turnRef: 'u1' }).memory;
  await s.idle();
  assert.equal(desk.tier, 'core');
  const mon = await found(s, Q.monitors);
  const cores = mon.hits.filter(h => h.memory.tier === 'core').map(h => h.memory.id);
  assert.deepEqual(idsOf(mon).slice(0, cores.length), cores, 'core first');
  assert.ok(cores.includes(desk.id) && cores.includes(ids.monitors));
  assert.ok(!idsOf(await found(s, Q.castIron)).includes(desk.id), 'a core memory with no shared word is not recalled');
  // Past conversations asked for by kind are unchanged (no shared word needed).
  const ep = s.put({ text: 'Talked through the cable run behind the rack.', kind: 'episode', source: 'tai-noticed', sourceRefs: ['transcript:s-1'], importKey: 'episode:s-1' }, { by: 'noticer' }).memory;
  await s.idle();
  assert.deepEqual(idsOf(await s.search({ text: 'what did we talk about last time?', limit: 2, kinds: ['episode'], recent: true }) as { hits: MemoryHit[] }), [ep.id]);
  assert.ok(idsOf(await s.search({ text: 'what did we talk about last time?', limit: 4, kinds: ['episode'] }) as { hits: MemoryHit[] }).includes(ep.id));
  // A calendar question still never recalls past calendar actions (CORR-03), though the store keeps the record.
  assert.ok(idsOf(await found(s, Q.calendar)).includes(ids.calendarRecord), 'the store shares "calendar"');
  const m = await recallFor(Q.calendar, undefined, (async (q: Parameters<Store['search']>[0]) => s.search(q)) as never, { entry: async () => { throw new Error('no ledger'); } });
  assert.ok(!(m?.full.ids ?? []).includes(ids.calendarRecord), 'recallFor drops it for a calendar turn');
});

const TYPED = { claim: 'v688.m2.typed_turns_count', evidence: 'production-behavior' as const };
await provesAsync({ ...TYPED, id: 'v688.m2.a_typed_turn_is_learned_reinforces_and_corrects', sourceRef: 'observer.ts observe(user.typed) → learn / used(reinforce) / correct(sessionStartedAt); learner.learnFromOwnerText' }, async () => {
  const calls: Array<[string, ...unknown[]]> = [];
  const obs = createMemoryObserver({ learn: (async (id: string, text: string) => { calls.push(['learn', id, text]); return null; }) as never,
    used: (async (ids: string[], o: unknown) => { calls.push(['used', ids, o]); return []; }) as never,
    correct: (async (...a: unknown[]) => { calls.push(['correct', ...a]); return { corrected: true }; }) as never,
    ended: (async () => ({ queued: 0 })) as never, active: (async () => ({})) as never, handover: async () => null });
  let s: TaiSessionV1 = newTaiSession({ sessionId: 'tai-m2-typed', mode: 'qwen-apple', at: 4321 });
  const send = (e: Record<string, unknown>) => { const ev = { epoch: s.epoch, at: Date.now(), ...e } as TaiSessionEvent; s = reduceTaiSession(s, ev); obs.observe(ev, s); };
  const flush = () => new Promise(r => setTimeout(r, 5));
  const reply = (id: string, text: string) => { send({ type: 'response.started', responseId: id, source: 'qwen-apple' }); send({ type: 'response.generated', responseId: id, text, cumulative: true }); send({ type: 'response.completed', responseId: id, audible: false }); };
  send({ type: 'session.requested', mode: 'qwen-apple', egress: 'none' }); send({ type: 'session.connected' });
  // Ty's typed line from 2026-11-21.
  send({ type: 'user.typed', turnId: 't1', text: 'Remember that my studio monitors are Mackie Thump Pro XLs' }); await flush();
  assert.deepEqual(calls.find(c => c[0] === 'learn'), ['learn', 't1', 'Remember that my studio monitors are Mackie Thump Pro XLs'], 'a typed "remember…" is learned');
  assert.deepEqual(learnFromOwnerText('Remember that my studio monitors are Mackie Thump Pro XLs'), { text: 'Ty said: "my studio monitors are Mackie Thump Pro XLs"', kind: 'fact' });
  // TAI used a noticed memory; Ty's next typed turn is not a correction: it reinforces.
  noteRecall('t2', [{ id: 'n1', text: 'The owner works on a 16 GB Mac.', tier: 'noticed' }]);
  send({ type: 'user.typed', turnId: 't2', text: 'How big should my buffer be?' });
  reply('r2', 'On your 16 GB Mac, 256 is fine.'); await flush();
  send({ type: 'user.typed', turnId: 't3', text: 'And for mixing?' }); await flush();
  assert.deepEqual(calls.filter(c => c[0] === 'used').at(-1), ['used', ['n1'], { reinforce: true, turnRef: 't2', sessionStartedAt: s.startedAt, sessionId: 'tai-m2-typed' }], 'a typed turn reinforces, credited to the turn (t2) the memory was used on (v6.8.8.6 D2)');
  // A typed correction fixes it on the spot, and says when the conversation started (a scripted one is skipped).
  noteRecall('t3', [{ id: 'n1', text: 'The owner works on a 16 GB Mac.', tier: 'noticed' }]);
  reply('r3', 'For mixing on the 16 GB Mac, 1024.'); await flush();
  send({ type: 'user.typed', turnId: 't4', text: "No, it's a 32 GB Mac", from: 'from iPhone' }); await flush();
  assert.deepEqual(calls.find(c => c[0] === 'correct'), ['correct', 'n1', "it's a 32 GB Mac", 't3', s.startedAt, { sessionId: 'tai-m2-typed', heardOn: 't4' }], 'a typed correction (here from the paired iPhone) corrects the memory, on the turn it was used on (t3), heard on t4 (v6.8.8.6 D2)');
  assert.ok(!calls.some(c => c[0] === 'learn' && c[1] === 't4'), 'and is not also learned');
  // One turn is handled once, whichever event carries it.
  send({ type: 'user.typed', turnId: 't1', text: 'Remember that my studio monitors are Mackie Thump Pro XLs' }); await flush();
  assert.equal(calls.filter(c => c[0] === 'learn' && c[1] === 't1').length, 1);
  // Notes mode (no model) still learns nothing.
  const notes = createMemoryObserver({ learn: (async () => { calls.push(['notes-learn']); return null; }) as never });
  notes.observe({ type: 'user.typed', epoch: 1, at: 1, turnId: 'n-1', text: 'Remember that the door code is 4411' } as TaiSessionEvent, { ...s, mode: 'text' } as TaiSessionV1);
  await flush();
  assert.ok(!calls.some(c => c[0] === 'notes-learn'));
});

proves({ ...TYPED, id: 'v688.m2.a_scripted_conversation_corrects_nothing', sourceRef: 'memory.mjs correct(sessionStartedAt) → startedScripted, skipScripted; Ty’s own correction never refused' }, () => {
  let t = new Date(2026, 10, 21, 9, 0, 0).getTime();
  const s = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-gate-m2c-')), embedder: null, now: () => t });
  const before = t;
  const m = s.put({ text: 'The owner works on a 16 GB Mac.', kind: 'fact', source: 'tai-noticed', category: 'about-you', sourceRefs: ['turn:u1'] }, { by: 'noticer' }).memory;
  t += 60_000; s.openScripted('speed-check'); t += 60_000;
  const inside = t;
  assert.deepEqual(s.correct(m.id, { replacement: "it's a 32 GB Mac", turnRef: 'speed-7', sessionStartedAt: inside }), { corrected: false, skipped: 'scripted-run' }, 'the speed check’s typed sentence corrects nothing');
  assert.equal(s.get(m.id).text, 'The owner works on a 16 GB Mac.');
  assert.equal(s.learnedLog(100).filter((l: { action: string }) => l.action === 'skipped').length, 1, 'one "Skipped: a scripted run" line');
  assert.equal(s.correct(m.id, { replacement: "it's a 32 GB Mac", turnRef: 'u9', sessionStartedAt: before }).corrected, true, 'a conversation started before the window corrects as before');
});

const GAVE_UP = { claim: 'v688.m2.recall_says_when_it_gave_up', evidence: 'production-behavior' as const };
await provesAsync({ ...GAVE_UP, id: 'v688.m2.route_memory_is_never_absent', sourceRef: 'withMemory respond → noRecall (gaveUpAfterMs) on the first route' }, async () => {
  const routes: TaiTurnRoute[] = [];
  const inner = { source: 'qwen-local' as const, label: 'x', model: { requested: 'q', resolved: 'q' }, async respond(_t: string, c: { onRoute?: (r: TaiTurnRoute) => void; memory?: unknown }) { c.onRoute?.({ answeredBy: 'qwen' } as TaiTurnRoute); c.onRoute?.({ answeredBy: 'qwen' } as TaiTurnRoute); return c.memory ? 'with' : 'without'; } };
  const hung = withMemory(inner as never, { waitMs: 40, search: (() => new Promise(r => setTimeout(() => r({ basis: 'embedding', model: MODEL, hits: [] }), 120))) as never });
  assert.equal(await hung.respond(Q.monitors, { turnIndex: 1, currentTurnId: 'g1', onRoute: (r: TaiTurnRoute) => routes.push(r) } as never), 'without', 'the turn goes on without memory');
  assert.deepEqual(routes[0]!.memory, { recalled: 0, basis: 'none', ms: 40, ids: [], scores: [], gaveUpAfterMs: 40 }, 'recalled 0, gave up after 40 ms');
  assert.equal(routes[1]!.memory, undefined, 'said once, on the first route');
  await new Promise(r => setTimeout(r, 150));   // the late recall finishes (it is still a governed dispatch)
  routes.length = 0;
  const empty = withMemory(inner as never, { search: (async () => ({ basis: 'embedding', model: MODEL, hits: [] })) as never });
  await empty.respond(Q.castIron, { turnIndex: 2, currentTurnId: 'g2', onRoute: (r: TaiTurnRoute) => routes.push(r) } as never);
  const none = routes[0]!.memory!;
  assert.deepEqual([none.recalled, none.basis, none.gaveUpAfterMs], [0, 'none', undefined], 'found nothing: recalled 0, and it did not give up');
});

await provesAsync({ ...GAVE_UP, id: 'v688.m2.a_slow_embedding_answers_by_keyword_inside_the_apps_wait', sourceRef: 'memory.mjs QUERY_EMBED_WAIT_MS < withMemory MEMORY_WAIT_MS − 150; search keyword fallback' }, async () => {
  assert.ok(QUERY_EMBED_WAIT_MS + 150 <= MEMORY_WAIT_MS, `store ${QUERY_EMBED_WAIT_MS} ms, app ${MEMORY_WAIT_MS} ms`);
  // Ty's round A: the query embedding is slow (p95 1,095 ms). The store falls back to keyword before the app gives up.
  const { s, ids } = await tyStore({ slow: true });
  const routes: TaiTurnRoute[] = [];
  const inner = { source: 'qwen-local' as const, label: 'x', model: { requested: 'q', resolved: 'q' }, async respond(_t: string, c: { onRoute?: (r: TaiTurnRoute) => void; memory?: { full: { ids: string[] } } }) { c.onRoute?.({ answeredBy: 'qwen' } as TaiTurnRoute); return (c.memory?.full.ids ?? []).join(','); } };
  const r = withMemory(inner as never, { search: (q => s.search(q)) as never });
  const out = await r.respond(Q.monitors, { turnIndex: 1, currentTurnId: 'a1', onRoute: (x: TaiTurnRoute) => routes.push(x) } as never);
  const m = routes[0]!.memory!;
  assert.equal(m.gaveUpAfterMs, undefined, 'the app did not give up');
  assert.deepEqual([m.basis, m.fallback], ['fts5', 'query-embedding-slow'], 'answered by the word index, and says why');
  assert.ok(out.split(',').includes(ids.monitors), 'the monitors memory rode along');
});

const OWNER = { claim: 'v688.m2.owner_memories_are_his_words', evidence: 'production-behavior' as const };
proves({ ...OWNER, id: 'v688.m2.an_owner_memory_is_packed_as_his_words', sourceRef: 'packer.ts packMemory → ownerWords (OWNER_FRAME), within MEMORY_BUDGETS' }, () => {
  const hit = (id: string, text: string, source: string, tier = 'core'): MemoryHit => ({ memory: { id, text, kind: 'note', source, tier, createdAt: 1, updatedAt: 1, sourceRefs: [] }, score: 0.33, basis: 'embedding' } as unknown as MemoryHit);
  const hits = [hit('m-own', T.monitors, 'owner'), hit('m-learned', 'The owner said: "my studio desk faces the window"', 'tai-learned'), hit('m-n', T.vocals, 'tai-noticed', 'known')];
  for (const rendering of ['compact', 'full'] as const) {
    const p = packMemory(hits, rendering, 'embedding');
    assert.ok(p.text.includes(`- ${OWNER_FRAME}"${T.monitors}"`), `${rendering}: his memory says he told TAI`);
    assert.ok(!p.text.split('\n').includes(`- ${T.monitors}`), `${rendering}: never bare first-person text`);
    assert.ok(p.text.includes('- The owner said: "my studio desk faces the window"') && p.text.includes(`- ${T.vocals}`), `${rendering}: other sources unchanged`);
    assert.ok(p.chars <= MEMORY_BUDGETS[rendering].chars, `${rendering}: the frame is counted in the budget`);
  }
  // An owner note that already names the owner is not framed twice.
  assert.ok(packMemory([hit('m-o2', 'The owner mixes on headphones at night.', 'owner')], 'compact').text.includes('- The owner mixes on headphones at night.'));
});

finishEvidenceSuite('v6.8.8 Gate M2 — recall needs a shared word, typed turns count, recall says when it gave up, Ty’s memories are his words');
