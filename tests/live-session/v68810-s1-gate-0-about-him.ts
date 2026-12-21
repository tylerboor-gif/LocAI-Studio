// v6.8.8.10 session 1, Gate 0 (0.2): a turn that names no topic and speaks of him is given her memories of him. The real
// memory/withMemory.ts (withMemory, speaksOfHim, the opts.aboutHim seam, gateOf) over a stand-in `search` that says the store's shared-word
// check found "no content words" and a stand-in `aboutHim` that returns a packed memory. Made-up text, no store, no network, no clock. $0.
// Proves: speaksOfHim reads a first-person word of his or his name and nothing else; "Who am I and what do you remember about me?" reaches the
// inner responder with memory from aboutHim and route.memory says aboutHim: true with recalled > 0; the same search result for "Hey, what's
// up?" calls aboutHim never and records recalled 0; "Thanks." recalls nothing at all; a turn with content words that recalled 0 without
// the reason does not call aboutHim.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { withMemory, speaksOfHim, type TurnMemory } from '../../src/utils/tai/memory/withMemory';
import { packMemory } from '../../src/utils/tai/memory/packer';
import type { TaiMemory } from '../../src/utils/tai/contracts/memory';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const mem = (id: string, text: string): TaiMemory => ({ id, text, kind: 'fact', source: 'owner', createdAt: 1000, updatedAt: 1000, sourceRefs: [], tier: 'core' }) as TaiMemory;
const hits = [{ memory: mem('m-bass', 'Ty plays upright bass in a jazz trio.'), score: 1 }, { memory: mem('m-tea', 'Ty drinks black tea in the morning.'), score: 1 }] as never[];
const packed = (): TurnMemory => ({ full: packMemory(hits, 'full', 'keyword'), compact: packMemory(hits, 'compact', 'keyword'), ms: 3 });

type Search = Parameters<typeof withMemory>[1] extends infer O ? NonNullable<O extends { search?: infer S } ? S : never> : never;
const NO_WORDS = (async () => ({ hits: [], basis: 'keyword', gate: 'tagger', noContentWords: true })) as unknown as Search;
const WORDS_NONE = (async () => ({ hits: [], basis: 'keyword', gate: 'tagger' })) as unknown as Search;

async function turn(text: string, search: Search, aboutHim: (() => Promise<TurnMemory | null>) | null) {
  const seen: TaiResponderContext[] = [], routes: Array<Record<string, any>> = []; let about = 0;
  const inner = { source: 'qwen-local', label: 'inner', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { seen.push(c); c.onRoute?.({ answered: true } as never); return 'ok'; } } as unknown as TaiResponder;
  const r = withMemory(inner, { search, ...(aboutHim ? { aboutHim: (async () => { about++; return aboutHim(); }) as never } : {}) });
  await r.respond(text, { turnIndex: 1, history: [], currentTurnId: `t-${Math.abs(text.length * 31)}`, sessionId: 's10', origin: 'typed', onRoute: (x: Record<string, any>) => { routes.push(x); } } as unknown as TaiResponderContext);
  return { seen, routes, about: () => about, memoryRoute: routes.find(x => x.memory)?.memory as Record<string, any> | undefined };
}

proves({ ...C, id: 'v68810.s1.0_2.speaksOfHim_reads_a_first_person_word_of_his_or_his_name_and_nothing_else', sourceRef: 'memory/withMemory.ts speaksOfHim' }, () => {
  for (const yes of ['Who am I?', "What's my name?", 'What do you know about Ty?', 'Tell me about myself.', "Who am I and what do you remember about me?"]) assert.equal(speaksOfHim(yes), true, yes);
  for (const no of ['Hey, what\'s up?', 'How are you?', 'Thanks.', 'Who are you?', 'What is it?', 'Tell a story.', '', "I'm tired.", 'Is that mine?']) assert.equal(speaksOfHim(no), false, no);   // v6.8.8.10 s3 (0.1): he is read only as the subject of the question
  assert.equal(speaksOfHim('What do you know about Robin?', ['Robin']), true, 'a name given is his name'); assert.equal(speaksOfHim('What do you know about Ty?', ['Robin']), false);
});

await provesAsync({ ...C, id: 'v68810.s1.0_2.a_no_content_words_turn_that_speaks_of_him_is_given_her_memories_of_him_and_the_record_says_so', sourceRef: 'memory/withMemory.ts withMemory (opts.aboutHim)' }, async () => {
  const p = packed(), t = await turn('Who am I and what do you remember about me?', NO_WORDS, async () => p);
  assert.equal(t.about(), 1, 'aboutHim asked once'); assert.equal(t.seen.length, 1, 'the inner responder answered once');
  assert.equal(t.seen[0]!.memory, p, 'the context carries the memory aboutHim gave'); assert.equal(t.seen[0]!.recallRan, true);
  const m = t.memoryRoute!; assert.ok(m, 'route.memory is there'); assert.equal(m.aboutHim, true); assert.ok(m.recalled > 0, 'recalled > 0'); assert.deepEqual([...m.ids].sort(), ['m-bass', 'm-tea']); assert.equal(m.reason, 'no content words'); assert.equal(m.gate, 'tagger');
  const none = await turn('Who am I and what do you remember about me?', NO_WORDS, async () => null);
  assert.equal(none.about(), 1); assert.equal(none.seen[0]!.memory ?? null, null, 'nothing known of him: no memory'); assert.equal(none.memoryRoute!.recalled, 0); assert.ok(!none.memoryRoute!.aboutHim);
});

await provesAsync({ ...C, id: 'v68810.s1.0_2.a_greeting_a_simple_turn_and_a_turn_with_content_words_never_ask_for_memories_of_him', sourceRef: 'memory/withMemory.ts withMemory' }, async () => {
  const hey = await turn("Hey, what's up?", NO_WORDS, async () => packed());
  assert.equal(hey.about(), 0, 'a greeting speaks of no one'); assert.equal(hey.seen[0]!.memory ?? null, null); if (hey.memoryRoute) { assert.equal(hey.memoryRoute.recalled, 0); assert.ok(!hey.memoryRoute.aboutHim); }
  const how = await turn('Does it ever rain in March?', NO_WORDS, async () => packed());
  assert.equal(how.about(), 0, 'no first-person word, no name'); assert.equal(how.memoryRoute!.recalled, 0);
  const thanks = await turn('Thanks.', NO_WORDS, async () => packed());
  assert.equal(thanks.about(), 0); assert.equal(thanks.seen[0]!.memory ?? null, null, 'a simple turn recalls nothing'); assert.ok(!thanks.routes.some(r => r.memory), 'and records no recall');
  const words = await turn('What do I use to tune my upright bass?', WORDS_NONE, async () => packed());
  assert.equal(words.about(), 0, 'content words found, nothing recalled, no reason given: aboutHim is not asked'); assert.equal(words.memoryRoute!.recalled, 0);
});

finishEvidenceSuite('v68810-s1-gate-0-about-him');
