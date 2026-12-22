// v6.8.8.11 session 4, Gate B2: the Briefing Card, from its text to each brain's request body; and how recall packs a past conversation.
// Real: the launcher memory store (createTaiServices, loopback) behind the real memory client; memory/briefingCard.ts, handoverNote.ts, withHandoverNote.ts,
// withMemory.ts; the real qwenResponder on each transport. Stand-ins: the model launcher, Cloud Pro's shortcut, the paid engine, recall's search where the
// packing needs exact hits. Made-up memories; no model, no Mac, no network beyond loopback. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setMemoryTransportForTests, briefingGet, handoverPut } from '../../src/utils/tai/memory/client';
import { renderBriefing, briefingTopicsLine, BRIEFING_MAX_CHARS, type BriefingCard, type BriefingLine } from '../../src/utils/tai/memory/briefingCard';
import { renderCompactNote, loadHandoverNote, loadBriefing, noteDay, APPLE_NOTE_CHARS, type HandoverNote } from '../../src/utils/tai/memory/handoverNote';
import { withHandoverNote, resetContinuityForTests, type ContinuityDeps } from '../../src/utils/tai/memory/withHandoverNote';
import { withMemory, recallFor, fitHits } from '../../src/utils/tai/memory/withMemory';
import { sayDate } from '../../src/utils/tai/dateWords';
import { BRIEFING_HEADER, HANDOVER_HEADER } from '../../src/utils/tai/persona';
import { createQwenResponder, PCC_IDENTITY } from '../../src/utils/tai/qwenResponder';
import { CLOUD_PRO_IDENTITY } from '../../src/utils/tai/brains/cloudPro';
import { PCC_DEEP_MANIFEST } from '../../src/utils/tai/brains/manifests';
import { releaseKeptLocalWorker } from '../../src/utils/tai/brains/localSeat';
import { saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { resetPaidChoiceForTests, paidModelOf } from '../../src/utils/tai/brains/paidChoice';
import { paidReadiness, setPaidChoice, setPaidKeysForTests, resetPaidBrainForTests } from '../../src/utils/tai/brains/paidBrain';
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
import { setPaidMaySee } from '../../src/utils/tai/brains/paidSight';
import { turnToolsFor, toolRuleFor, RECALL_PAST_TOOL } from '../../src/utils/tai/turn/tools';
import { deepToolList } from '../../src/utils/tai/router/intents';
import { setLearnedForTests } from '../../src/utils/tai/telemetry/client';
import { loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import type { MemoryHit, TaiMemory } from '../../src/utils/tai/contracts';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Body = Record<string, any>;

const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : undefined), platform: 'linux' });
const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
const port = (server.address() as { port: number }).port;
const realFetch = globalThis.fetch;
const toLauncher = ((input: string, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch;
setNativeTransportForTests(toLauncher); setMemoryTransportForTests(toLauncher);
type Store = { put: (m: Record<string, unknown>, o?: Record<string, unknown>) => { memory: { id: string } } };
const store = tai.memory() as unknown as Store;

/* ───────── the text ───────── */
const NOW = new Date(2026, 5, 17, 12, 0).getTime(), DAY = 86_400_000;
const long = (w: string) => `${w} ${'and a good deal more about it '.repeat(12)}end.`;
const EDITED = 'Always call the small room the booth, never the closet, when we speak of it.';
const PINNED = 'My desk faces the window and the monitors stand on their own stands.';
const big = (): BriefingCard => ({ schema: 'locai-tai-briefing/1', rev: 'x', sections: {
  core: [
    { key: 'line:1', text: EDITED, edited: true },
    { key: 'memory:p', text: PINNED, pinned: true, source: 'owner' },
    { key: 'memory:q', text: 'I track vocals on Tuesdays.', source: 'owner', pinnedMemory: true },
    ...Array.from({ length: 30 }, (_, i): BriefingLine => ({ key: `memory:c${i}`, text: long(`Core fact ${i}`), source: 'owner' })),
  ],
  topics: Array.from({ length: 20 }, (_, i): BriefingLine => ({ key: `topic:t${i}`, label: `topic${i}`, notes: 2, chats: 1, text: `#topic${i} (2 notes, 1 chat): ${long('gist')}` })),
  threads: Array.from({ length: 10 }, (_, i): BriefingLine => ({ key: `memory:e${i}`, at: NOW - (i + 3) * DAY, labels: ['studio'], text: long(`Thread ${i}`) })),
} });

proves({ ...C, id: 'v68811.s4.b.a_big_card_renders_within_its_budget_in_whole_lines_with_his_own_word_for_word', sourceRef: 'memory/briefingCard.ts renderBriefing' }, () => {
  const card = big(), out = renderBriefing(card, undefined, NOW);
  assert.equal(BRIEFING_MAX_CHARS, 1000);
  assert.ok(out.length <= BRIEFING_MAX_CHARS && out.length > 500, `${out.length} characters`);
  // every printed line is a whole line of the card: the same card with room for everything holds it exactly
  const whole = new Set(renderBriefing(card, 1_000_000, NOW).split('\n'));
  for (const l of out.split('\n')) assert.ok(whole.has(l), `a part line: ${l}`);
  assert.ok(out.split('\n').includes(`- ${EDITED}`), 'his edited line');
  assert.ok(out.split('\n').includes(`- Ty told you: "${PINNED}"`), 'his pinned line, framed as his, word for word');
  assert.ok(out.includes('- Ty told you: "I track vocals on Tuesdays."'), 'a first-person memory of source owner is his');
  assert.ok(out.includes(`${sayDate(NOW - 3 * DAY, { now: NOW })}: Thread 0`), 'the newest conversation, dated the one way');
  assert.ok(out.includes('(#studio)'), 'with its labels');
});

proves({ ...C, id: 'v68811.s4.b.an_empty_card_renders_as_nothing', sourceRef: 'memory/briefingCard.ts renderBriefing, briefingTopicsLine' }, () => {
  const empty: BriefingCard = { schema: 'locai-tai-briefing/1', rev: '0', sections: { core: [], topics: [], threads: [] } };
  for (const c of [empty, null, undefined]) { assert.equal(renderBriefing(c), ''); assert.equal(briefingTopicsLine(c), ''); }
});

const note: HandoverNote = { schema: 'locai-tai-handover/1', writtenAt: NOW - DAY, by: 'template', sections: {
  about: Array.from({ length: 6 }, (_, i) => ({ text: `About line ${i} holds a plain fact about the studio room and its gear.` })), inProgress: [], lately: [{ text: 'Monday: planned the shelves.', at: NOW - 2 * DAY }] } };

proves({ ...C, id: 'v68811.s4.b.the_compact_note_holds_the_topics_line_inside_apples_bound_and_is_unchanged_without_a_card', sourceRef: 'memory/handoverNote.ts renderCompactNote' }, () => {
  const withCard = renderCompactNote(note, APPLE_NOTE_CHARS, NOW, big());
  assert.ok(withCard.length <= APPLE_NOTE_CHARS, `${withCard.length}`);
  assert.equal(withCard.split('\n')[1], briefingTopicsLine(big())); assert.match(withCard, /Topics you have notes on: #topic0 \(3\)/);
  const head = `(${noteDay(note.writtenAt, NOW)}, by a template; background only. A fresh conversation's first reply may use one fact naturally; never recite it.)`;
  const expected = [head]; let used = head.length;
  for (const l of [...note.sections.about, ...note.sections.lately]) { const line = `- ${l.text}`; if (used + line.length + 1 > APPLE_NOTE_CHARS) break; expected.push(line); used += line.length + 1; }
  assert.equal(renderCompactNote(note, APPLE_NOTE_CHARS, NOW), expected.join('\n'));
  assert.equal(renderCompactNote(note, APPLE_NOTE_CHARS, NOW, null), expected.join('\n'));
});

await provesAsync({ ...C, id: 'v68811.s4.b.the_note_loads_with_a_card_and_no_note_survives_a_failed_card_read_and_reads_nothing_in_a_replay', sourceRef: 'memory/handoverNote.ts loadHandoverNote, loadBriefing' }, async () => {
  const card = big();
  const only = (await loadHandoverNote(async () => null, () => false, async () => card))!;
  assert.equal(only.qwen, ''); assert.equal(only.card, renderBriefing(card)); assert.equal(only.apple, briefingTopicsLine(card)); assert.equal(only.chars, 0);
  const failed = (await loadHandoverNote(async () => note, () => false, async () => { throw new Error('older launcher'); }))!;
  assert.ok(failed.qwen.includes('About line 0')); assert.equal('card' in failed, false); assert.equal(failed.apple, renderCompactNote(note));
  assert.equal(await loadHandoverNote(async () => null, () => false, async () => { throw new Error('no route'); }), null);
  let read = 0; const getCard = async () => { read++; return card; };
  assert.equal(await loadHandoverNote(async () => note, () => true, getCard), null);
  assert.equal(await loadBriefing(getCard, () => true), undefined);
  assert.equal(read, 0, 'the card is not read in a replay');
});

/* ───────── the whole conversation ───────── */
store.put({ text: 'Mixing happens in Logic Pro on the laptop in the back room.', kind: 'fact', source: 'owner', sourceRefs: [], labels: ['mixing', 'studio'] });
store.put({ text: 'Short spoken answers suit best.', kind: 'preference', source: 'owner', sourceRefs: [], labels: ['answers'] });
const threadDeps: ContinuityDeps = { index: (async () => ({ entries: [] })) as never, load: async () => null, summary: async () => null, originOf: () => 'local' };
const turnCtx = (sessionId: string, id: string, o: Body = {}) => ({ turnIndex: 1, origin: 'typed', currentTurnId: id, sessionId, history: [], signal: new AbortController().signal, behaviorText: loadTaiBehavior().text, onText: () => {}, onRoute: () => {}, onReceipt: () => {}, ...o }) as unknown as TaiResponderContext;

await provesAsync({ ...C, id: 'v68811.s4.b.the_card_is_byte_identical_all_conversation_while_the_note_is_fitted_per_turn', sourceRef: 'memory/withHandoverNote.ts withHandoverNote' }, async () => {
  resetContinuityForTests();
  await handoverPut({ ...note, sections: { about: [{ text: 'The kitchen shelves hold the preserving jars.' }, { text: 'The garden needs watering before sunrise.' }], inProgress: [], lately: [] } });
  const seen: TaiResponderContext[] = [];
  const r = withHandoverNote({ respond: async (_t: string, c: TaiResponderContext) => { seen.push(c); return 'ok'; } } as unknown as TaiResponder, { mode: 'qwen-local', deps: threadDeps });
  await r.respond('Where are the kitchen shelves?', turnCtx('s-fit', 'f1'));
  store.put({ text: 'A brand new drum machine arrived for the back room.', kind: 'fact', source: 'owner', sourceRefs: [], labels: ['drums'] });
  await r.respond('What about watering the garden?', turnCtx('s-fit', 'f2'));
  await r.respond('Thanks.', turnCtx('s-fit', 'f3'));
  assert.equal(new Set(seen.map(c => c.briefing)).size, 1); assert.ok(seen[0]!.briefing && !seen[0]!.briefing.includes('drum machine'));
  assert.match(seen[0]!.handoverNote!, /kitchen shelves/); assert.doesNotMatch(seen[0]!.handoverNote!, /garden/);
  assert.match(seen[1]!.handoverNote!, /garden/); assert.doesNotMatch(seen[1]!.handoverNote!, /kitchen/);
  assert.ok(renderBriefing(await briefingGet()).includes('drum machine'), 'the store\'s card did change');
});

/* ───────── at the engine's seam ───────── */
const PROFILE = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<{ key: string; id: string; runtime: string; runtimeVersion: string; contextTokens: number }> }).profiles.find(p => p.key === 'qwen3.5-4b')!;
const IDENTITY = { id: PROFILE.id, runtime: PROFILE.runtime, runtimeVersion: PROFILE.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: PROFILE.contextTokens, fixture: false };
const json = (x: unknown) => Response.json(x);
const frames = (id: string, who: unknown) => new Response([{ type: 'started', identity: who }, { type: 'text', text: 'Done.' }, { type: 'metrics', outputTokens: 2 }, { type: 'completed', metrics: {} }].map(f => JSON.stringify({ ...f, requestId: id })).join('\n') + '\n', { headers: { 'Content-Type': 'application/x-ndjson' } });
function launcher() {
  const primes: Body[] = [], gens: Body[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input), body: Body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path.endsWith('/status')) return json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: IDENTITY }, pccCheck: { available: true } });
    if (path.endsWith('/local/prime')) { primes.push(body); return json({ remembered: false, ms: 1 }); }
    if (path.endsWith('/generate')) { gens.push(body); return frames(body.requestId, path.includes('/pcc/') ? PCC_IDENTITY : IDENTITY); }
    return json({ ok: true });
  }) as typeof fetch;
  return { fetchImpl, primes, gens };
}
const settle = (ms = 5) => new Promise<void>(r => setTimeout(r, ms));
const until = async (f: () => boolean) => { for (let i = 0; i < 600 && !f(); i++) await settle(); assert.ok(f(), 'bounded fixture condition'); };
const TOOLS = turnToolsFor(deepToolList('local'), { extra: [RECALL_PAST_TOOL] }) as readonly unknown[];
const RULE = toolRuleFor('W0', TOOLS as never);
const systemOf = (b: Body) => { assert.equal(b.messages[0].role, 'system'); return String(b.messages[0].content); };

await provesAsync({ ...C, id: 'v68811.s4.b.the_local_seat_with_tools_ends_her_system_message_with_the_card_read_ahead_pinned_and_a_new_card_changes_only_the_end', sourceRef: 'qwenResponder.ts stableStart, prime, loadBriefing; memory/withHandoverNote.ts' }, async () => {
  await releaseKeptLocalWorker(); localStorage.clear(); resetPaidChoiceForTests(); saveDeepBrain('qwen'); resetContinuityForTests();
  const L = launcher();
  const q = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, seatTools: () => TOOLS, seatRule: () => RULE } as never) as unknown as TaiResponder;
  const wrapped = withHandoverNote(q, { mode: 'qwen-local', deps: threadDeps });
  const card = renderBriefing(await briefingGet()), layer = `${BRIEFING_HEADER}\n${card}`;
  assert.ok(card.includes('Logic Pro'));
  await q.prepare!(new AbortController().signal); await until(() => L.primes.length >= 1); await settle(30);
  const warm = systemOf(L.primes[0]!);
  const tools = { turnTools: { tools: TOOLS, rule: RULE, onCall: () => {} } };
  for (const [n, said] of ['Where are the kitchen shelves?', 'What about watering the garden?', 'Thanks.'].entries()) { await wrapped.respond(said, turnCtx('A', `a${n}`, tools)); await settle(20); }
  assert.equal(L.gens.length, 3);
  const system = systemOf(L.gens[0]!);
  assert.ok(system.endsWith(`${RULE}\n\n${layer}`), 'after the tools\' rule, last');
  for (const g of L.gens) assert.equal(systemOf(g), system, 'identical on every turn');
  assert.equal(warm, system, 'the warm read before the first turn');
  assert.equal(L.primes[0]!.pin, true); assert.ok(L.primes.every(p => systemOf(p) === system), 'every prime (the kept start too) carries it');

  store.put({ text: 'A red tape machine now stands by the door.', kind: 'fact', source: 'owner', sourceRefs: [], labels: ['tape'] });
  const before = L.primes.length;
  await wrapped.respond('Hello there.', turnCtx('B', 'b0', tools)); await settle(40);
  const next = systemOf(L.gens[3]!);
  assert.notEqual(next, system); assert.ok(next.includes('red tape machine'));
  assert.equal(next.slice(0, next.indexOf(BRIEFING_HEADER)), system.slice(0, system.indexOf(BRIEFING_HEADER)), 'everything before the card is unchanged');
  assert.ok(L.primes.slice(before).every(p => systemOf(p) === next), 'read ahead again with the new card');
  await q.close!(); await releaseKeptLocalWorker();
});

const CARD = 'About Ty:\n- A made-up card line about the booth.';
const NOTE = '- A made-up note line about the booth.';
const given = { briefing: CARD, handoverNote: NOTE };
const cardBeforeNote = (system: string, what: string) => {
  const at = system.indexOf(`${BRIEFING_HEADER}\n${CARD}`), n = system.indexOf(`${HANDOVER_HEADER}\n${NOTE}`);
  assert.ok(at >= 0, `${what}: the card is in the system message`); assert.ok(n > at, `${what}: before the note`);
};

await provesAsync({ ...C, id: 'v68811.s4.b.without_tools_on_this_mac_and_on_both_private_clouds_the_card_is_in_the_system_message_before_the_note', sourceRef: 'persona.ts renderPersona slow layers; qwenResponder.ts' }, async () => {
  await releaseKeptLocalWorker(); localStorage.clear(); resetPaidChoiceForTests(); saveDeepBrain('qwen');
  const L = launcher(), local = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, loadBriefing: async () => CARD } as never) as unknown as TaiResponder;
  await local.prepare!(new AbortController().signal);
  await local.respond('Hello.', turnCtx('L', 'l1', given));
  cardBeforeNote(systemOf(L.gens[0]!), 'local without tools');
  await local.close!(); await releaseKeptLocalWorker(); saveDeepBrain('pcc');

  const P = launcher(), pcc = createQwenResponder({ fetchImpl: P.fetchImpl, pollMs: 1, transport: 'pcc', brain: PCC_DEEP_MANIFEST } as never) as unknown as TaiResponder;
  await pcc.prepare!(new AbortController().signal);
  await pcc.respond('Hello.', turnCtx('P', 'p1', given));
  cardBeforeNote(systemOf(P.gens[0]!), 'private cloud');

  const sent: Body[] = [];
  const pro = createQwenResponder({ transport: 'cloud-pro', brain: PCC_DEEP_MANIFEST, pollMs: 1, fetchImpl: launcher().fetchImpl,
    cloudPro: { generate: async (b: Body) => { sent.push(b); return frames(b.requestId, CLOUD_PRO_IDENTITY); }, readiness: async () => ({ ready: true }) } } as never) as unknown as TaiResponder;
  await pro.prepare!(new AbortController().signal);
  await pro.respond('Hello.', turnCtx('R', 'r1', given));
  cardBeforeNote(systemOf(sent[0]!), 'Cloud Pro');
});

await provesAsync({ ...C, id: 'v68811.s4.b.the_paid_brain_is_sent_the_card_only_with_memory_on_in_what_it_may_see', sourceRef: 'qwenResponder.ts (paid: briefing with memory)' }, async () => {
  const send = async (memory: boolean) => {
    resetPaidBrainForTests(); localStorage.clear(); setPaidKeysForTests(() => 'made-up-key'); setPaidBrainAllowed(true);
    const m = paidModelOf('gemini-4-hydrogen')!; setPaidChoice({ model: m.id, level: m.defaultLevel, maxOutput: 2048 });
    setPaidMaySee('memory', memory);
    const sent: Body[] = [];
    const q = createQwenResponder({ fetchImpl: (async () => assert.fail('the paid brain asks no launcher')) as never, transport: 'paid', brain: PCC_DEEP_MANIFEST, pollMs: 1,
      paid: { readiness: paidReadiness, generate: async (body: Body) => { sent.push(body); return frames(String(body.requestId), { id: `paid-${m.id}`, fixture: false }); } } } as never) as unknown as TaiResponder;
    await q.prepare!(new AbortController().signal);
    await q.respond('Hello.', turnCtx('D', `d${memory}`, given));
    assert.equal(sent.length, 1); return sent[0]!;
  };
  cardBeforeNote(systemOf(await send(true)), 'paid, memory on');
  const off = JSON.stringify(await send(false));
  assert.ok(!off.includes('Briefing Card') && !off.includes('made-up card line') && !off.includes('made-up note line'), 'nowhere in the body');
  localStorage.clear(); resetPaidBrainForTests(); setPaidKeysForTests(null);
});

/* ───────── recall beside it ───────── */
const mem = (id: string, text: string, o: Partial<TaiMemory> = {}): TaiMemory => ({ id, text, kind: 'fact', source: 'owner', tier: 'known', createdAt: NOW - 40 * DAY, updatedAt: NOW - 40 * DAY, sourceRefs: [], ...o }) as TaiMemory;
const hit = (memory: TaiMemory, o: Partial<MemoryHit> = {}): MemoryHit => ({ memory, score: 0.8, basis: 'embedding', ...o }) as MemoryHit;
const EP = hit(mem('ep1', 'Planned a projector mount on a ceiling arm.', { kind: 'episode', source: 'tai-noticed', createdAt: NOW - 30 * DAY }));
const search = (facts: MemoryHit[], o: Body = {}) => (async (q: { kinds?: string[] }) => (q.kinds ? { basis: 'embedding', model: null, hits: [EP] } : { basis: 'hybrid', model: null, hits: [...facts, EP], ...o })) as never;
const PAST = 'Past conversations with Ty';

await provesAsync({ ...C, id: 'v68811.s4.b.a_conversation_that_rides_alongside_is_packed_after_the_facts_with_its_date_and_adds_no_date_note', sourceRef: 'memory/packer.ts packMemory (alongside); memory/withMemory.ts recallFor' }, async () => {
  const facts = [hit(mem('f1', 'The projector is a short-throw model.')), hit(mem('f2', 'The ceiling is three metres high.'))];
  const m = (await recallFor('Tell me about the projector mount', undefined, search(facts)))!;
  const full = m.full.text;
  assert.ok(full.includes(`- ${sayDate(EP.memory.createdAt)}: ${EP.memory.text}`)); assert.ok(full.includes(PAST));
  assert.ok(full.indexOf('short-throw') < full.indexOf(PAST) && full.indexOf('three metres') < full.indexOf(PAST), 'after the facts');
  assert.equal(m.episodes, undefined);
  const many = Array.from({ length: 12 }, (_, i) => hit(mem(`g${i}`, `Gear note number ${i} about the projector rig.`)));
  const crowded = (await recallFor('Tell me about the projector mount', undefined, search(many)))!;
  assert.equal(crowded.full.ids.filter(id => id.startsWith('g')).length, 12, 'no fact pushed out'); assert.ok(!crowded.full.ids.includes('ep1'));

  const spoken: string[] = [];
  const out = await withMemory({ respond: async () => 'You planned a ceiling arm for the projector mount.' } as unknown as TaiResponder, { search: search(facts) })
    .respond('Tell me about the projector mount', turnCtx(undefined as never, 'w1', { onText: (t: string) => spoken.push(t) }));
  assert.equal(out, 'You planned a ceiling arm for the projector mount.'); assert.deepEqual(spoken, [], 'no date note');

  const past = (await recallFor('What did we decide about the projector last week?', undefined, search(facts)))!;
  assert.ok(past.full.text.indexOf(PAST) >= 0 && past.full.text.indexOf(PAST) < past.full.text.indexOf('short-throw'), 'first, as before');
  assert.equal(past.full.text.split(EP.memory.text).length, 2, 'once');
});

await provesAsync({ ...C, id: 'v68811.s4.b.the_route_carries_basis_and_the_label_and_link_counts_and_no_memory_text', sourceRef: 'memory/withMemory.ts route.memory' }, async () => {
  for (const basis of ['hybrid', 'fts5']) {
    const parent = hit(mem('p', 'The vocal booth has thick curtains.'), { labels: 1, basis: 'fts5' }), child = hit(mem('k', 'Curtains came from a theatre sale.'), { basis: 'link' as never, via: 'p' });
    const routes: Body[] = [];
    await withMemory({ respond: async (_t: string, c: TaiResponderContext) => { c.onRoute?.({ answeredBy: 'qwen' } as never); return 'ok'; } } as unknown as TaiResponder, { search: search([parent, child], { basis, labelsMatched: 1, expanded: 1 }) })
      .respond('How is the booth?', turnCtx(undefined as never, `r-${basis}`, { onRoute: (r: Body) => routes.push(r) }));
    const m = routes.find(r => r.memory)!.memory;
    assert.equal(m.basis, basis); assert.equal(m.labels, 1); assert.equal(m.linked, 1);
    assert.doesNotMatch(JSON.stringify(routes), /curtains|theatre|projector|booth/i);
  }
});

proves({ ...C, id: 'v68811.s4.b.the_learned_floor_keeps_a_named_or_linked_hit_and_a_linked_one_goes_with_its_parent', sourceRef: 'memory/withMemory.ts fitHits' }, () => {
  const low = { memory: { source: 'owner' }, score: 0.1 };
  const r = fitHits([{ ...low, labels: 1 }, { ...low, via: 'x' }, low], 0.5);
  assert.equal(r.kept.length, 2); assert.equal(r.dropped, 1);
});
await provesAsync({ ...C, id: 'v68811.s4.b.a_linked_memory_goes_when_the_memory_it_came_from_goes', sourceRef: 'memory/withMemory.ts recallFor (stays)' }, async () => {
  const parent = hit(mem('p', 'The vocal booth has thick curtains.'), { score: 0.1 }), child = hit(mem('k', 'Curtains came from a theatre sale.'), { score: 0.07, via: 'p' }), other = hit(mem('o', 'The booth door squeaks.'), { score: 0.9 });
  setLearnedForTests({ fit: { minScore: 0.5 } } as never);
  const m = (await recallFor('How is the booth?', undefined, search([parent, child, other])))!;
  setLearnedForTests(null as never);
  assert.ok(m.full.ids.includes('o') && !m.full.ids.includes('p') && !m.full.ids.includes('k'));
});

await releaseKeptLocalWorker(); server.close();
finishEvidenceSuite('v68811-s4-gate-b-card');
