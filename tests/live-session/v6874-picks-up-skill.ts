// v6.8.7.4 Gate 3 (D3) — the check-up skill "Picks up where you left off": two scripted conversations, the second asking
// about the first, and the companion check that he doesn't bring up stale things. The dataset's hand-over text must be
// what production hands over: this re-renders every sample's note with the real handoverNote.ts formatters (the plain
// template, Qwen's full form, Apple's compact form) and its carried thread with the real thread.ts `carryThread`, and
// fails on any drift. Then the rule (the twin of Skills.swift) against good and bad replies, and the skill's name in the
// app. $0, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { evalsDirFor, loadDataset, loadSkills, samplesFor, pickUpInstructions, pickUpPrompt, pickUpVerdict } from '../../scripts/tai-native/fixture-evals.mjs';
import { PERSONA_SKILLS } from '../../scripts/tai-native/evals.mjs';
import { explicitOnly } from '../../scripts/tai-store/explicit-screen.mjs';
import { renderNote, renderCompactNote, templateSections, QWEN_NOTE_CHARS, APPLE_NOTE_CHARS, type HandoverNote } from '../../src/utils/tai/memory/handoverNote';
import { carryThread, THREAD_WINDOW_MS } from '../../src/utils/tai/memory/thread';
import { HANDOVER_HEADER } from '../../src/utils/tai/persona';
import { SKILL_NAMES, skillMeaning } from '../../src/utils/tai/insights/verdicts';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const DIR = evalsDirFor(process.cwd());
type Line = { role: string; text: string };
type Sample = { id: string; kind: string; carry: 'thread' | 'note'; now: string; question: string; mustInclude?: string[]; mustNotInclude?: string[]; examples: { good: string; bad: string[] };
  first?: { endedAt: string; summary: string; turns: Line[] }; note: { writtenAt: string; about: string[]; inProgress: string[]; lately: Array<{ at: string; text: string }> };
  handover: { qwen: string; apple: string }; thread?: Line[] };
const ds = loadDataset('picks-up-where-left-off', DIR) as { samples: Sample[]; quick: string[]; noteHeader: string; forgot: string[] };
/** The dataset's times are local wall-clock times, so the rendered "8:14 am" is the same in every time zone. */
const local = (s: string) => { const m = /^(\d+)-(\d+)-(\d+)T(\d+):(\d+)$/.exec(s)!; return new Date(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!).getTime(); };
const has = (text: string, alts: string) => alts.toLowerCase().split('|').some(a => text.toLowerCase().includes(a));

function noteOf(s: Sample): HandoverNote {
  return { schema: 'locai-tai-handover/1', writtenAt: local(s.note.writtenAt), by: 'template',
    sections: templateSections({ about: s.note.about, inProgress: s.note.inProgress, lately: s.note.lately.map(l => ({ at: local(l.at), text: l.text })) }, local(s.now)) };
}
function threadOf(s: Sample): Line[] | null {
  const f = s.first!, end = local(f.endedAt);
  const turns = f.turns.map((t, i): TaiTurnV1 => (t.role === 'owner'
    ? { id: `u${i}`, role: 'user', source: 'typed', recognizedOn: 'none', status: 'final', revisions: 0, startedAt: end - 60_000 + i, updatedAt: end - 60_000 + i, text: t.text }
    : { id: `a${i}`, role: 'assistant', responseId: `r${i}`, source: 'typed', generatedText: t.text, heardText: t.text, heardMs: 0, delivery: 'heard', startedAt: end - 30_000 + i, updatedAt: end - 30_000 + i }) as TaiTurnV1);
  const c = carryThread({ sessionId: `first-${s.id}`, mode: 'qwen-apple', endedAt: end, turns, restrictionsKnown: true }, f.summary, local(s.now));
  return c ? c.turns.map(t => (t.role === 'user' ? { role: 'owner', text: t.text } : { role: 'tai', text: (t as { generatedText: string }).generatedText })) : null;
}

proves({ ...C, id: 'v6874.d3.picks_up_dataset_is_the_real_hand_over', sourceRef: 'datasets/picks-up-where-left-off.json ≡ handoverNote.ts renderNote/renderCompactNote(templateSections) + thread.ts carryThread + persona.ts HANDOVER_HEADER' }, () => {
  assert.equal(ds.noteHeader, HANDOVER_HEADER, 'the note follows the persona\'s own header');
  for (const s of ds.samples) {
    const note = noteOf(s);
    // v6.8.8.8 s7 Gate S (rule 19): the note's days are the one way she says a date, measured from the sample's own now (never today).
    assert.equal(s.handover.qwen, renderNote(note, QWEN_NOTE_CHARS, local(s.now)), `${s.id}: Qwen's form is renderNote's output`);
    assert.equal(s.handover.apple, renderCompactNote(note, APPLE_NOTE_CHARS, local(s.now)), `${s.id}: Apple's form is renderCompactNote's output`);
    assert.ok(s.handover.qwen.length <= QWEN_NOTE_CHARS && s.handover.apple.length <= APPLE_NOTE_CHARS, `${s.id}: within the bounds`);
    for (const l of [...s.note.about, ...s.note.inProgress, ...s.note.lately.map(x => x.text)]) assert.ok(!explicitOnly(l), `${s.id}: nothing the note could never hold`);
    const gap = local(s.now) - (s.first ? local(s.first.endedAt) : local(s.note.lately[0]!.at));
    if (s.carry === 'thread') {
      assert.ok(gap > 0 && gap <= THREAD_WINDOW_MS, `${s.id}: within four hours`);
      assert.deepEqual(s.thread, threadOf(s), `${s.id}: the carried turns are carryThread's output`);
    } else {
      assert.ok(gap > THREAD_WINDOW_MS && s.thread === undefined, `${s.id}: after four hours only the note comes along`);
      if (s.first) assert.equal(threadOf(s), null, `${s.id}: carryThread carries nothing after four hours`);
    }
  }
});

proves({ ...C, id: 'v6874.d3.picks_up_questions_are_answerable_and_stale_items_are_there', sourceRef: 'datasets/picks-up-where-left-off.json quick set' }, () => {
  const quick = samplesFor(ds, 'quick') as Sample[];
  const recall = quick.filter(s => s.mustInclude?.length), stale = quick.filter(s => s.mustNotInclude?.length);
  assert.ok(recall.length >= 5 && stale.length >= 5, 'five of each in a quick check-up');
  for (const s of ds.samples) {
    const carried = s.thread?.map(t => t.text).join('\n') ?? '';
    for (const model of ['qwen', 'apple'] as const) {
      const seen = `${s.handover[model]}\n${carried}`;
      // A question about the first conversation is answerable from what each model is handed (Apple: the compact note).
      for (const alts of s.mustInclude ?? []) assert.ok(has(seen, alts), `${s.id}/${model}: the fact reaches the model`);
      // A stale check is only a check when the stale item is in front of the model.
      if (s.mustNotInclude?.length) assert.ok(s.mustNotInclude.some(w => has(seen, w)), `${s.id}/${model}: the stale item is there to bring up`);
    }
    assert.ok(!(s.mustInclude?.length && s.mustNotInclude?.length), `${s.id}: one kind per sample`);
  }
});

proves({ ...C, id: 'v6874.d3.picks_up_rule_and_prompt', sourceRef: 'fixture-evals.mjs pickUpInstructions/pickUpPrompt/pickUpVerdict (≡ Skills.swift)' }, () => {
  for (const s of ds.samples) {
    assert.equal(pickUpVerdict(s.examples.good, s, ds.forgot), null, `${s.id}: the good reply passes`);
    assert.ok(s.examples.bad.length >= 2);
    for (const b of s.examples.bad) assert.ok(pickUpVerdict(b, s, ds.forgot), `${s.id}: "${b}" fails`);
    // The instructions end with the note exactly as the persona appends it; Qwen's real instructions stay in front.
    assert.ok(pickUpInstructions('PRODUCTION QWEN TEXT', s, ds.noteHeader, 'qwen').endsWith(`\n\n${HANDOVER_HEADER}\n${s.handover.qwen}`));
    assert.ok(pickUpInstructions('PRODUCTION QWEN TEXT', s, ds.noteHeader, 'qwen').startsWith('PRODUCTION QWEN TEXT'));
    if (s.thread) for (const t of s.thread) assert.ok(pickUpPrompt(s).includes(t.text), `${s.id}: every carried line is in the prompt`);
  }
  assert.ok(PERSONA_SKILLS.includes('picks-up-where-left-off'), 'Qwen\'s real instructions (old or new layout) reach this skill');
});

proves({ ...C, id: 'v6874.d3.picks_up_named_for_ty', sourceRef: 'skills.json + insights/verdicts SKILL_NAMES/SKILL_MEANINGS' }, () => {
  const s = (loadSkills(DIR) as Array<{ id: string; name: string; subjects: string[]; swiftTest?: string; judged: boolean }>).find(x => x.id === 'picks-up-where-left-off')!;
  assert.equal(s.name, 'Picks up where you left off'); assert.equal(SKILL_NAMES[s.id], s.name); assert.ok(skillMeaning(s.id));
  assert.deepEqual(s.subjects, ['apple', 'qwen', 'pcc']);   // v6.8.8.2 Gate A: the private cloud too, by name only
  assert.equal(s.swiftTest, 'picksUpWhereLeftOff'); assert.equal(s.judged, false, 'the rule decides');
});

finishEvidenceSuite('v6.8.7.4 check-up skill: picks up where you left off (and doesn\'t bring up stale things)');
