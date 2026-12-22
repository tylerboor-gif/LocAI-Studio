// v6.8.8 M2b — recall's shared-word check uses Apple's NaturalLanguage tagger, not a hand stop list. $0, no model, no
// network beyond loopback. Cause (planner-run on 5a9c4ea7): gateWords was simWords minus SIM_STOP (a hand list), so
// "Can you tell me about the weather?" shared "can" and "about" with unrelated memories; no list can cover English.
// The store's logic runs here with a stand-in tagger: a small part-of-speech table for these test sentences only (test
// data standing in for NLTagger's .lexicalClass/.lemma/.nameType). The real tagger (LanguageModule.swift contentWords)
// is compiled and run by tests/live-session/tai-senses.ts where Swift is (the sandbox Mac). The embedder here makes every text alike (cosine near 1), so the
// shared-word check alone decides what is recalled.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryStore, memoryParts } from '../../scripts/tai-store/memory.mjs';
import { withMemory } from '../../src/utils/tai/memory/withMemory';
import type { TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import type { MemoryHit } from '../../src/utils/tai/contracts';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

// Nouns, names and adjectives in these sentences, with their lemmas (what the tagger would keep). Anything not here is
// a verb, pronoun, determiner, preposition, adverb, particle or number, which the tagger never keeps.
const POS: Record<string, string> = {
  weather: 'weather', monitors: 'monitor', monitor: 'monitor', joke: 'joke', recipe: 'recipe', drums: 'drum', cable: 'cable', drawer: 'drawer',
  desk: 'desk', bigger: 'big', speakers: 'speaker', month: 'month', spare: 'spare', new: 'new', owner: 'owner', boss: 'boss', tai: 'tai', ty: 'ty',
  studio: 'studio', mackie: 'mackie', thump: 'thump', pro: 'pro', xls: 'xl', shelves: 'shelf', synths: 'synth', small: 'small', cast: 'cast',
  iron: 'iron', pan: 'pan', locai: 'locai', shortcut: 'shortcut', test: 'test', apple: 'apple', notes: 'note', ableton: 'ableton', window: 'window',
};
const tag = (t: string) => [...new Set((t.toLowerCase().match(/[a-z']+/g) ?? []).map(w => POS[w]).filter((w): w is string => !!w))];
const calls = { tag: 0 };
type Tagger = (texts: string[]) => Promise<{ words: string[][]; tagger: string }>;
const fakeTagger: Tagger = async (texts) => { calls.tag++; return { words: texts.map(tag), tagger: 'apple-nl/lexical/en' }; };
// Rule 19, v6.8.8.11 s4: every pair is as alike as unrelated sentences measured on Ty's Mac (about 0.5): above the 0.2 a related
// memory needs, under the floor for recall on likeness alone, so the shared-word check still decides. Before, every pair was near 1.
let axis = 0; const axes = new Map<string, number>();
const alike = (t: string) => { if (!axes.has(t)) axes.set(t, axis++ % 250); const v = new Array(251).fill(0); v[0] = 0.7; v[1 + axes.get(t)!] = 0.714; return v; };
function store(contentWords: Tagger | null = fakeTagger, queryWaitMs?: number) {
  const embedder = { embed: async (s: string[]) => ({ vectors: s.map(alike), model: 'apple-nl/sentence/en/test' }), ...(contentWords ? { contentWords } : {}) };
  return createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-m2b-')), embedder, isVerifiedActivity: () => true, ...(queryWaitMs ? { queryWaitMs } : {}) });
}
type Store = ReturnType<typeof store>;
const owner = (s: Store, text: string) => s.put({ text, kind: 'note', source: 'owner' }).memory as { id: string };
const noticed = (s: Store, text: string) => s.put({ text, kind: 'fact', source: 'tai-noticed', category: 'about-you', sourceRefs: ['turn:u1'] }, { by: 'noticer' }).memory as { id: string };
const learned = (s: Store, text: string) => s.put({ text, kind: 'fact', source: 'tai-learned' }, { by: 'tai', turnRef: 'u2' }).memory as { id: string };
type Found = { hits: MemoryHit[]; gate?: string; tagFailed?: string; noContentWords?: boolean };
const find = async (s: Store, text: string) => (await s.search({ text, limit: 12, about: text })) as Found;
const ids = (r: Found) => r.hits.map(h => h.memory.id);

// Each leak sentence and a memory that shares only the words the hand list let through.
const LEAKS: Array<[string, string, string]> = [
  ['Can you tell me about the weather?', 'The owner can tell when a take is about to clip.', 'can, about'],
  ['What do you know about my monitors?', 'The owner wants to know about the warranty first.', 'know, about'],
  ['Is there anything on tonight?', 'There is anything but quiet in the room tonight.', 'there'],
  ['Would you like to hear a joke?', 'The owner would like to hear the mix tonight.', 'would, like'],
  ['Can I get a recipe?', 'The owner can get there early.', 'can, get'],
];

const TAGGER = { claim: 'v688.m2b.the_tagger_decides_related', evidence: 'production-behavior' as const };
await provesAsync({ ...TAGGER, id: 'v688.m2b.the_five_leak_sentences_recall_nothing_unrelated', sourceRef: 'memory.mjs search → tagTurn / turnGate (gate tagger) over stored words (indexWords)' }, async () => {
  const s = store(), words = store(null);
  const leak: Record<string, string> = {}, wordLeak: Record<string, string> = {};
  for (const [, mem] of LEAKS) { leak[mem] = noticed(s, mem).id; wordLeak[mem] = noticed(words, mem).id; }
  await s.idle(); await words.idle();
  for (const [turn, mem, shared] of LEAKS) {
    const r = await find(s, turn);
    assert.equal(r.gate, 'tagger', `${turn}: the tagger ran`);
    assert.ok(!ids(r).includes(leak[mem]!), `${turn}: a memory sharing only "${shared}" is not recalled`);
    // The M2 word rule, which the tagger replaces, let it through (the cause).
    const w = await find(words, turn);
    assert.equal(w.gate, 'words');
    assert.ok(ids(w).includes(wordLeak[mem]!), `${turn}: the word rule recalled it through "${shared}"`);
  }
  // "Is there anything on tonight?" has no noun, name or adjective at all.
  const none = await find(s, 'Is there anything on tonight?');
  assert.deepEqual([none.hits.length, none.noContentWords], [0, true], 'no content words: nothing recalled by similarity');
});

await provesAsync({ ...TAGGER, id: 'v688.m2b.m2s_four_cases_still_hold', sourceRef: 'memory.mjs search (gate tagger), M2 cases from Ty’s turns' }, async () => {
  const s = store();
  const monitors = owner(s, 'My studio monitors are Mackie Thump Pro XLs').id;
  const shelves = noticed(s, 'The owner wants to put three shelves above the studio desk for the small synths.').id;
  const record = s.put({ text: 'Saved “LocAI shortcut test” to Apple Notes on Nov 20, 2026, 4:12 PM.', kind: 'event', source: 'tai-verified', sourceRefs: ['activity:a1'] }, { by: 'verifier' }).memory.id;
  await s.idle();
  const mon = await find(s, 'What monitors do I use in the studio?');
  assert.ok(ids(mon).includes(monitors) && !ids(mon).includes(record), 'the monitors question keeps the monitors memory');
  const desk = await find(s, 'What am I building above my desk?');
  assert.ok(ids(desk).includes(shelves) && !ids(desk).includes(record), '"What am I building above my desk?" keeps the shelves memory');
  assert.deepEqual(ids(await find(s, 'How long should I preheat a cast iron pan?')), [], 'the cast iron question keeps none');
  assert.deepEqual(ids(await find(s, 'thanks')), [], '"thanks" keeps none');
  assert.equal(ids(await find(s, 'Did you add the LocAI shortcut test?'))[0], record, 'the verified record comes back for a question about it');
  // kinds/recent recall is unchanged: no check, no tagging of the turn.
  const ep = s.put({ text: 'Talked through the cable run behind the rack.', kind: 'episode', source: 'tai-noticed', sourceRefs: ['transcript:s-1'], importKey: 'episode:s-1' }, { by: 'noticer' }).memory.id;
  await s.idle();
  const before = calls.tag;
  const eps = await s.search({ text: 'what did we talk about last time?', limit: 4, kinds: ['episode'] }) as Found;
  assert.ok(ids(eps).includes(ep)); assert.equal(eps.gate, undefined); assert.equal(calls.tag, before, 'the turn was not tagged');
});

await provesAsync({ ...TAGGER, id: 'v688.m2b.the_framing_and_names_never_count', sourceRef: 'memory.mjs memoryParts (frame), selfWords (frame words + selfNames setting), indexWords' }, async () => {
  const s = store();
  // Block T's framing: "Ty said: …". Its frame is tagged apart and its words never count.
  const boss = learned(s, 'Ty said: "the studio monitors are Mackie Thump Pro XLs"').id;
  const wants = noticed(s, 'Ty wants three shelves above the desk.').id;
  await s.idle();
  assert.deepEqual(memoryParts({ text: 'Ty said: "the studio monitors are Mackie"', source: 'tai-learned' }), { own: 'the studio monitors are Mackie', frame: 'Ty said' });
  assert.deepEqual(memoryParts({ text: 'Note: buy strings', source: 'owner' }), { own: 'Note: buy strings', frame: '' }, 'only the store’s own framing, on what TAI learned');
  const r = await find(s, 'What did Ty tell you?');
  assert.ok(!ids(r).includes(boss) && !ids(r).includes(wants), '"Ty" recalls neither');
  assert.equal(r.noContentWords, true, 'the frame word is the only noun: no content words');
  assert.ok(ids(await find(s, 'Which monitors did Ty pick?')).includes(boss), 'the memory’s own words still count');
  // Ty's and TAI's names come from the owner's setting, not a list.
  // (Gate T corrective: "Ty" is now a frame word, "Ty said: …", so it never counts from the data; the setting is shown with "TAI".)
  const named = noticed(s, 'TAI keeps a spare cable in the drawer.').id;
  await s.idle();
  assert.ok(ids(await find(s, 'Hey TAI')).includes(named), 'before the setting, "TAI" matches');
  s.setSelfNames(['Ty', 'TAI']);
  const after = await find(s, 'Hey TAI');
  assert.ok(!ids(after).includes(named) && after.noContentWords === true, 'after it, a name alone recalls nothing');
});

await provesAsync({ ...TAGGER, id: 'v688.m2b.words_are_stored_with_the_memory_and_retagged_on_edit', sourceRef: 'memory.mjs indexWords (words table, text_hash), update' }, async () => {
  const s = store();
  const m = owner(s, 'My studio monitors are Mackie Thump Pro XLs').id;
  await s.idle();
  const n = calls.tag;
  assert.ok(ids(await find(s, 'Are my monitors loud?')).includes(m));
  assert.equal(calls.tag - n, 1, 'only the turn was tagged at recall; the memory’s words were stored when it was written');
  s.update(m, { text: 'My studio desk faces the window' });
  await s.idle();
  assert.ok(!ids(await find(s, 'Are my monitors loud?')).includes(m), 'an edited memory is tagged again');
  assert.ok(ids(await find(s, 'Which window is it?')).includes(m));
});

const FALLBACK = { claim: 'v688.m2b.when_it_cannot_tag_the_record_says_so', evidence: 'production-behavior' as const };
await provesAsync({ ...FALLBACK, id: 'v688.m2b.a_failed_or_late_tagger_runs_the_word_rule_and_says_which', sourceRef: 'memory.mjs turnGate (tagFailed error|timeout → gate words)' }, async () => {
  const down = store(async () => { throw new Error('LocAI Senses is not running'); });
  const id1 = owner(down, 'My studio monitors are Mackie Thump Pro XLs').id;
  await down.idle();
  const r1 = await find(down, 'What monitors do I use in the studio?');
  assert.deepEqual([r1.gate, r1.tagFailed], ['words', 'error']); assert.ok(ids(r1).includes(id1), 'the word rule still answers');
  let slow = false;
  const late = store(async (texts) => { if (slow) await new Promise(r => setTimeout(r, 400)); return fakeTagger(texts); }, 60);
  const id2 = owner(late, 'My studio monitors are Mackie Thump Pro XLs').id;
  await late.idle(); slow = true;
  const t = Date.now(), r2 = await find(late, 'What monitors do I use in the studio?');
  assert.ok(Date.now() - t < 300, 'inside the store’s query wait');
  assert.deepEqual([r2.gate, r2.tagFailed], ['words', 'timeout']); assert.ok(ids(r2).includes(id2));
});

await provesAsync({ ...FALLBACK, id: 'v688.m2b.route_memory_names_the_gate_and_no_content_words', sourceRef: 'withMemory respond → gateOf(search result) → route.memory gate / reason' }, async () => {
  const s = store();
  owner(s, 'My studio monitors are Mackie Thump Pro XLs');
  await s.idle();
  const routes: TaiTurnRoute[] = [];
  const inner = { source: 'qwen-local' as const, label: 'x', model: { requested: 'q', resolved: 'q' }, async respond(_t: string, c: { onRoute?: (r: TaiTurnRoute) => void }) { c.onRoute?.({ answeredBy: 'qwen' } as TaiTurnRoute); return 'ok'; } };
  const r = withMemory(inner as never, { search: (q => s.search(q)) as never });
  await r.respond('What monitors do I use in the studio?', { turnIndex: 1, currentTurnId: 'b1', onRoute: (x: TaiTurnRoute) => routes.push(x) } as never);
  assert.equal(routes[0]!.memory!.gate, 'tagger'); assert.ok(routes[0]!.memory!.recalled >= 1);
  await r.respond('Is there anything on tonight?', { turnIndex: 2, currentTurnId: 'b2', onRoute: (x: TaiTurnRoute) => routes.push(x) } as never);
  const m = routes[1]!.memory!;
  assert.deepEqual([m.recalled, m.basis, m.gate, m.reason], [0, 'none', 'tagger', 'no content words']);
});

finishEvidenceSuite('v6.8.8 M2b — the shared-word check reads Apple’s tagger: nouns, names and adjectives; the framing and names never count; the record says which check ran');
