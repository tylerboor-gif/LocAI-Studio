// v6.8.8.10 session 2, Gate 0 (0.1): her memories of him are given even when LocAI's own action records ride along. The real
// memory/withMemory.ts (withMemory, aboutHimRecall, the opts.aboutHim seam, recallFor's action records from the real
// capabilities/actionRecords.ts) over a stand-in `search` that says the store found "no content words" and a stand-in memory list.
// Made-up text, no store, no network. $0.
// Proves (Ty's tai-mxw7df8f turn 1: recalled 0, actionRecords 4, 'no content words'): with four open action records recalled and no memory,
// aboutHim is asked, is handed the four records, and the responder gets core memories AND the records; route.memory says aboutHim true,
// recalled = the memories, actionRecords = the records (real aboutHimRecall over an injected list); a recall that holds a real memory
// never asks aboutHim; a greeting with the same records never asks it.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { withMemory, aboutHimRecall, type TurnMemory } from '../../src/utils/tai/memory/withMemory';
import { beginAction, resetActionRecordsForTests } from '../../src/utils/tai/capabilities/actionRecords';
import type { TaiMemory } from '../../src/utils/tai/contracts/memory';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const mem = (id: string, text: string, tier: 'core' | 'known' = 'core'): TaiMemory => ({ id, text, kind: 'fact', source: 'owner', createdAt: 1000, updatedAt: 1000, sourceRefs: [], tier }) as TaiMemory;
const MEMORIES = [mem('m-bass', 'Ty plays upright bass in a jazz trio.'), mem('m-tea', 'Ty drinks black tea in the morning.')];
const list = (async () => MEMORIES) as never;

type Search = NonNullable<Parameters<typeof withMemory>[1]>['search'];
const NO_WORDS = (async () => ({ hits: [], basis: 'keyword', gate: 'tagger', noContentWords: true })) as unknown as Search;
const WITH_HIT = (async () => ({ hits: [{ memory: mem('m-real', 'Ty likes cold brew coffee.'), score: 1 }], basis: 'keyword', gate: 'tagger', noContentWords: true })) as unknown as Search;

/** Four open (outcome unknown) action records of the last day: recallFor packs them with no memory found. */
function seedRecords(n = 4) {
  resetActionRecordsForTests();
  for (let i = 0; i < n; i++) beginAction({ actionId: `s2-${i}`, activityId: `act-s2-${i}`, capabilityId: 'x.y', title: `Made-up action ${i}`, paramsDigest: 'p-0', params: `thing ${i}`, approval: null, attemptedAt: Date.now() - 60_000 * (i + 1), turnId: null } as never);
}

async function turn(text: string, search: Search, aboutHim: NonNullable<Parameters<typeof withMemory>[1]>['aboutHim']) {
  const seen: TaiResponderContext[] = [], routes: Array<Record<string, any>> = [];
  const inner = { source: 'qwen-local', label: 'inner', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { seen.push(c); c.onRoute?.({ answered: true } as never); return 'ok'; } } as unknown as TaiResponder;
  const r = withMemory(inner, { search, aboutHim });
  await r.respond(text, { turnIndex: 1, history: [], currentTurnId: `t-s2-${text.length}`, sessionId: 's2-10', origin: 'typed', onRoute: (x: Record<string, any>) => { routes.push(x); } } as unknown as TaiResponderContext);
  return { seen, routes, memoryRoute: routes.find(x => x.memory)?.memory as Record<string, any> | undefined };
}
const ASK = 'Who am I and what do you remember about me?';

await provesAsync({ ...C, id: 'v68810.s2.0_1.action_records_alone_do_not_skip_her_memories_of_him_and_ride_along_beside_them', sourceRef: 'memory/withMemory.ts withMemory (onlyRecords), aboutHimRecall (records)' }, async () => {
  seedRecords(4);
  const asked: unknown[][] = [];
  const a = await turn(ASK, NO_WORDS, (async (...args: unknown[]) => { asked.push(args); return aboutHimRecall(args[0] as AbortSignal | undefined, args[1] as string | undefined, list, args[3] as never); }) as never);
  assert.equal(asked.length, 1, 'aboutHim asked once although recall held action records');
  const handed = asked[0]![3] as Array<{ id: string }>;
  assert.equal(handed.length, 4, 'handed the four action records the recall packed'); assert.ok(handed.every(r => r.id.startsWith('action:')));
  assert.equal(a.seen.length, 1, 'the inner responder answered once');
  const ids = a.seen[0]!.memory!.full.ids;
  assert.ok(ids.includes('m-bass') && ids.includes('m-tea'), 'her memories of him are in the pack'); assert.equal(ids.filter(i => i.startsWith('action:')).length, 4, 'and so are the action records');
  assert.ok(ids.indexOf('m-bass') > ids.findIndex(i => i.startsWith('action:')), 'records are packed first, as recallFor packs them');
  const m = a.memoryRoute!; assert.equal(m.aboutHim, true); assert.equal(m.recalled, 2, 'recalled counts memories only'); assert.equal(m.actionRecords, 4);
  assert.deepEqual([...m.ids].sort(), ['m-bass', 'm-tea'], 'ids name the memories, not the records'); assert.equal(m.reason, 'no content words'); assert.equal(m.gate, 'tagger');
  assert.equal(a.seen[0]!.recallRan, true);
});

await provesAsync({ ...C, id: 'v68810.s2.0_1.the_stand_in_about_him_gets_the_records_and_its_memory_reaches_the_responder', sourceRef: 'memory/withMemory.ts withMemory (opts.aboutHim)' }, async () => {
  seedRecords(4);
  let args: unknown[] = []; const given = { full: { ids: ['m-x'] }, compact: { ids: ['m-x'] }, ms: 2 } as unknown as TurnMemory;
  const a = await turn(ASK, NO_WORDS, (async (...x: unknown[]) => { args = x; return given; }) as never);
  assert.equal((args[3] as unknown[]).length, 4, 'four records handed over'); assert.equal(a.seen[0]!.memory, given, 'the memory aboutHim gave reaches the responder');
  assert.equal(a.memoryRoute!.aboutHim, true); assert.equal(a.memoryRoute!.recalled, 1); assert.ok(!('actionRecords' in a.memoryRoute!), 'no records in that pack: none counted');
  // No records at all: as in session 1 (records is []).
  resetActionRecordsForTests(); args = [];
  const none = await turn(ASK, NO_WORDS, (async (...x: unknown[]) => { args = x; return given; }) as never);
  assert.deepEqual(args[3], [], 'no recent action records: an empty list'); assert.equal(none.memoryRoute!.aboutHim, true);
});

await provesAsync({ ...C, id: 'v68810.s2.0_1.a_recall_holding_a_real_memory_or_a_greeting_never_asks_for_memories_of_him', sourceRef: 'memory/withMemory.ts withMemory (onlyRecords is false when a memory was recalled)' }, async () => {
  seedRecords(4); let calls = 0; const about = (async () => { calls++; return null; }) as never;
  const real = await turn(ASK, WITH_HIT, about);
  assert.equal(calls, 0, 'a real memory was recalled: aboutHim is not asked'); assert.equal(real.memoryRoute!.recalled, 1); assert.ok(!real.memoryRoute!.aboutHim); assert.ok(real.memoryRoute!.ids.includes('m-real'));
  const hey = await turn("Hey, what's up?", NO_WORDS, about);
  assert.equal(calls, 0, 'a greeting speaks of no one, records or not'); assert.ok(!hey.memoryRoute?.aboutHim);
  resetActionRecordsForTests();
});

await provesAsync({ ...C, id: 'v68810.s2.0_1.about_him_with_no_records_equals_session_ones_pack', sourceRef: 'memory/withMemory.ts aboutHimRecall (records default [])' }, async () => {
  const solo = await aboutHimRecall(undefined, undefined, list);
  assert.deepEqual([...solo!.full.ids].sort(), ['m-bass', 'm-tea']); assert.ok(!('records' in solo!), 'no records: no records key');
});

finishEvidenceSuite('v68810-s2-gate-0-about-him');
