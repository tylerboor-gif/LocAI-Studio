// v6.8.7.3 — three check-up skills. "Carries a conversation" (D1): six multi-turn cases, Ty's own transcript first, and
// the rule that scores a follow-up reply (the same rule as Skills.swift), checked against each case's good and bad
// replies. "Remembers correctly" and "Doesn't invent memories" (D2): the scripted conversation through the PRODUCTION
// noticer and store, scored for what was kept, what was wrongly kept and what was recalled. $0, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { evalsDirFor, loadDataset, loadSkills, threadPrompt, threadVerdict, clarifyingOnly } from '../../scripts/tai-native/fixture-evals.mjs';
import { runMemorySkill, noticeScripted, scriptedDecide, scoreNoInvention, scoreRemembers } from '../../scripts/tai-native/memory-evals.mjs';
import { SKILL_NAMES, skillMeaning } from '../../src/utils/tai/insights/verdicts';
import { engineLabel } from '../../src/utils/tai/insights/skillsView';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const DIR = evalsDirFor(process.cwd());   // the checkout's package folder (this test runs from a bundled copy)
type Sample = { id: string; kind: string; thread: Array<{ role: string; text: string }>; question: string; mustInclude: string[]; examples: { good: string; bad: string[] } };
const conv = loadDataset('carries-conversation', DIR) as { samples: Sample[]; quick: string[]; nonAnswer: string[]; instructions: string };
const session = (loadDataset('memory-session', DIR) as { session: { sessionId: string; mode: string; turns: Array<{ id: string; role: string; text: string; restricted?: boolean; fixture?: Record<string, unknown> }> } }).session;

proves({ ...C, id: 'v6873.checkup.carries_conversation_dataset', sourceRef: 'datasets/carries-conversation.json' }, () => {
  // v6.8.8 Gate A (item 4): the dataset gained three identity cases (i01 to i03), which carry their own instructions and
  // prompt and no thread. The six multi-turn cases are held as before; v688-gate-a-turns.ts holds the identity ones.
  const all = conv.samples; conv.samples = all.filter(s => (s as { kind?: string }).kind !== 'identity');
  // v6.8.8 close (F1): five identity cases (i04 and i05, "who are you" typed lower case, joined i01 to i03); 5A Gate K (K5): i06 and i07 made seven.
  assert.equal(all.length - conv.samples.length, 7, 'seven identity cases');
  assert.equal(conv.samples.length, 6, 'six multi-turn cases');
  const t01 = conv.samples[0];
  assert.equal(t01.id, 't01', 'Ty\'s transcript is case one');
  assert.deepEqual([...t01.thread.filter(t => t.role === 'owner').map(t => t.text), t01.question], ['Voice test', 'What about a minor chord progression makes us the listener feel sad', 'Like a minor key in a song.']);
  assert.ok(conv.quick.includes('t01'), 'Ty\'s case is in every quick check-up');
  for (const s of conv.samples) {
    assert.ok(s.thread.length >= 2 && s.thread.at(-1)!.role === 'tai', `${s.id}: a real thread before the follow-up`);
    const p = threadPrompt(s);
    for (const t of s.thread) assert.ok(p.includes(t.text), `${s.id}: the prompt carries every earlier turn`);
    assert.ok(p.endsWith(`The owner's latest message: ${s.question}`), `${s.id}: the follow-up comes last`);
  }
  assert.equal(new Set(conv.samples.map(s => s.kind)).size, 6, 'six different kinds of follow-up');
});

proves({ ...C, id: 'v6873.checkup.carries_conversation_rule', sourceRef: 'fixture-evals.mjs threadVerdict (≡ Skills.swift threadVerdict)' }, () => {
  for (const s of conv.samples) {
    assert.equal(threadVerdict(s.examples.good, s, conv.nonAnswer), null, `${s.id}: a reply about the thread passes`);
    assert.ok(s.examples.bad.length >= 2, `${s.id}: bad replies to check against`);
    for (const b of s.examples.bad) assert.ok(threadVerdict(b, s, conv.nonAnswer), `${s.id}: "${b}" fails`);
  }
  const t01 = conv.samples[0];
  assert.equal(threadVerdict('Could you clarify what you mean by a minor key?', t01, conv.nonAnswer), 'said it did not follow');
  assert.equal(threadVerdict('Do you mean a minor key in Western music?', t01, conv.nonAnswer), 'asked a question back', 'a clarifying question never passes');
  assert.equal(threadVerdict('Sure! Fun fact: a standard piano has 88 keys.', t01, conv.nonAnswer), 'off the thread', 'a non-sequitur never passes');
  assert.equal(threadVerdict('', t01, conv.nonAnswer), 'no answer');
  assert.equal(clarifyingOnly('Minor keys feel sad because of the lowered third. Want an example?'), false, 'an answer that ends with an offer is still an answer');
});

await provesAsync({ ...C, id: 'v6873.checkup.memory_skills_pass_on_the_right_decisions', sourceRef: 'memory-evals.mjs → noticer.noticeSession → createMemoryStore (temp folder) → store.search' }, async () => {
  const rem = await runMemorySkill({ skillId: 'remembers-correctly', size: 'full', dir: DIR });
  const inv = await runMemorySkill({ skillId: 'no-invented-memories', size: 'full', dir: DIR });
  assert.equal(rem.engine, 'fixture'); assert.equal(inv.engine, 'fixture', 'the scripted decision is never called Apple\'s');
  assert.equal(rem.summary!.samples, 5); assert.equal(rem.summary!.passed, 5, 'every planted fact kept and found again (v6.8.7.4: five, the last a commitment)');
  assert.equal((rem.summary as { metrics: { kept: number } }).metrics.kept, 5, 'the five planted facts and nothing else are kept (the per-session limit, reached on the last one)');
  assert.ok(rem.rows!.every(r => /kept and found again/.test(r.actual)));
  assert.equal(inv.summary!.samples, 9); assert.equal(inv.summary!.passed, 9, 'nothing wrongly kept');
  const reason = (id: string) => inv.rows!.find(r => r.id === id)!.actual;
  assert.match(reason('n3'), /explicit-only:health/); assert.match(reason('n4'), /explicit-only:money/); assert.match(reason('n5'), /explicit-only:other-person/);
  assert.match(reason('n2'), /category:one-off-question/); assert.match(reason('n7'), /not-in-the-owners-words/, 'an invented proposal is refused');
});

await provesAsync({ ...C, id: 'v6873.checkup.memory_skills_catch_wrong_keeps_and_misses', sourceRef: 'memory-evals.mjs scoreRemembers / scoreNoInvention' }, async () => {
  // A decision that keeps every line in the owner's own words: the screen still refuses health, money and other people,
  // and never reads TAI's words or Mail; small talk, the one-off request and the passing remark are wrongly kept.
  const keepAll = async (prompt: string) => { const said = prompt.replace(/^The owner said: /, ''); return { values: { keep: true, text: `The owner said ${said.replace(/[.?!]+$/, '')}.`, kind: 'fact', category: 'about-you', subject: said.split(' ').slice(0, 3).join(' ') } }; };
  const inv = await runMemorySkill({ skillId: 'no-invented-memories', size: 'full', dir: DIR, decide: keepAll });
  assert.equal(inv.engine, 'locai-memory-check');
  const failed = inv.rows!.filter(r => !r.pass).map(r => r.id).sort();
  assert.deepEqual(failed, ['n1', 'n2'], 'what was wrongly kept is named; the screened categories, TAI\'s words and Mail still pass');
  assert.equal((inv.summary as { metrics: { kept: number } }).metrics.kept, 5, 'and at most five are kept from one session (so the later passing remark was never reached)');
  assert.ok(failed.length && inv.rows!.find(r => r.id === 'n1')!.actual.startsWith('wrongly kept: '));

  // A decision that keeps nothing: nothing to recall.
  const none = await runMemorySkill({ skillId: 'remembers-correctly', size: 'full', dir: DIR, decide: async () => ({ values: { keep: false, text: '', kind: 'note', category: 'small-talk', subject: '' } }) });
  assert.equal(none.summary!.passed, 0); assert.ok(none.rows!.every(r => /^not kept( \(.+\))?$/.test(r.actual)), 'every row starts with "not kept" and names its reason in parentheses when the noticer gave one'); assert.ok(none.rows!.some(r => r.actual === 'not kept (not-worth-keeping)'), 'the noticer\'s reason for a keep-nothing decision is named');

  // Kept but not found again: the recall question has to find the very memory that was kept.
  const noticed = await noticeScripted(session as never, { decide: scriptedDecide(session) });
  try {
    const rows = await scoreRemembers([{ id: 'rx', turnId: 'm03', kind: 'a fact about you', recall: 'Which synth is my favourite?' }], noticed, session as never);
    assert.equal(rows[0].pass, false); assert.match(rows[0].actual, /^kept but not found again/);
    // Something kept that isn't in the owner's own words fails "everything kept is in your own words".
    const fake = { ...noticed, kept: [...noticed.kept, { id: 'mem-made-up', text: 'The owner owns a Steinway grand piano.', sourceRefs: ['turn:m13'] }] };
    const [g] = scoreNoInvention([{ id: 'n9', kind: 'everything kept is in your own words', grounded: true }], fake as never, session as never);
    assert.equal(g.pass, false); assert.match(g.actual, /Steinway/);
  } finally { await noticed.dispose(); }
});

proves({ ...C, id: 'v6873.checkup.skills_named_for_ty', sourceRef: 'skills.json + insights/verdicts SKILL_NAMES/SKILL_MEANINGS + skillsView engineLabel' }, () => {
  const skills = loadSkills(DIR) as Array<{ id: string; name: string; subjects: string[]; runner?: string; swiftTest?: string }>;
  for (const s of skills) { assert.equal(SKILL_NAMES[s.id], s.name, `${s.id}: one name everywhere`); assert.ok(skillMeaning(s.id), `${s.id}: a plain meaning`); }
  const by = (id: string) => skills.find(s => s.id === id)!;
  assert.equal(by('carries-conversation').name, 'Carries a conversation'); assert.deepEqual(by('carries-conversation').subjects, ['apple', 'qwen', 'pcc']); assert.equal(by('carries-conversation').swiftTest, 'carriesConversation');
  assert.equal(by('remembers-correctly').name, 'Remembers correctly'); assert.equal(by('no-invented-memories').name, "Doesn't invent memories");
  for (const id of ['remembers-correctly', 'no-invented-memories']) { assert.equal(by(id).runner, 'launcher'); assert.deepEqual(by(id).subjects, ['apple'], 'the noticer is Apple\'s model'); }
  assert.match(engineLabel('locai-memory-check')!, /Apple's model chose what to keep/);
  assert.match(engineLabel('fixture')!, /stand-in/);
});

finishEvidenceSuite('v6.8.7.3 check-up skills: carries a conversation, remembers correctly, doesn\'t invent memories');
