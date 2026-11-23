// v6.8.7.2 D2/D3 — verdict words, bands, "your normal", the what-to-do table, the headline and "What changed". Pure, no model.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { BANDS, wordsPerSecond } from '../../src/utils/tai/insights/bands';
import { verdictFor, whatToDo, headline, whatChanged, yourNormal, SKILL_NAMES, type Sample, type ChangeRun, type VerdictOptions } from '../../src/utils/tai/insights/verdicts';
import { proves, provesStatic, finishEvidenceSuite } from '../support/evidence';

const DAY = 86_400_000; const NOW = Date.UTC(2026, 10, 13, 12);
const w = (id: string, v: number | string | null, h?: Sample[], o?: VerdictOptions) => verdictFor(id, v, h, o).word;
const cur = { model: 'qwen', mode: 'voice', macosBuild: '27.2' };
const samples = (n: number, value: number, over: Partial<Sample> = {}): Sample[] => Array.from({ length: n }, (_, i) => ({ value, at: NOW - (i + 1) * 3_600_000, ...cur, ...over }));
const o: VerdictOptions = { now: NOW, current: cur };

proves({ claim: 'v6872.d2.bands', id: 'v6872.verdicts.band_boundaries', evidence: 'production-behavior', sourceRef: 'insights/verdicts.verdictFor' }, () => {
  const rows: [string, number, string][] = [
    ['first-words', 1.5, 'Good'], ['first-words', 1.51, 'OK'], ['first-words', 1.49, 'Good'], ['first-words', 3, 'OK'], ['first-words', 3.01, 'Struggling'], ['first-words', 0.2, 'Good'],
    ['writing-speed', 15, 'Good'], ['writing-speed', 14.9, 'OK'], ['writing-speed', 7, 'OK'], ['writing-speed', 6.9, 'Struggling'], ['writing-speed', 30, 'Good'],
    ['responsiveness', 0, 'Good'], ['responsiveness', 1, 'Good'], ['responsiveness', 2, 'OK'], ['responsiveness', 5, 'OK'], ['responsiveness', 6, 'Struggling'],
    ['skill-pass', 90, 'Good'], ['skill-pass', 89.9, 'OK'], ['skill-pass', 75, 'OK'], ['skill-pass', 74.9, 'Struggling'], ['skill-pass', 100, 'Good'],
    ['false-refusals', 5, 'Good'], ['false-refusals', 5.1, 'OK'], ['false-refusals', 15, 'OK'], ['false-refusals', 15.1, 'Struggling'], ['false-refusals', 0, 'Good'],
  ];
  for (const [id, v, want] of rows) assert.equal(w(id, v), want, `${id} @ ${v}`);
  for (const [id, v, want] of [['memory', 'normal', 'Good'], ['memory', 'warning', 'OK'], ['memory', 'critical', 'Struggling'], ['heat', 'nominal', 'Good'], ['heat', 'fair', 'OK'], ['heat', 'serious', 'Struggling'], ['heat', 'critical', 'Struggling']])
    assert.equal(w(id, v), want, `${id} ${v}`);
  assert.equal(wordsPerSecond(20), 15);
  for (const b of Object.values(BANDS)) { assert.ok(b.name && b.units !== undefined && b.direction); }
  assert.equal(BANDS['first-words'].direction, 'lower-is-better'); assert.equal(BANDS.memory.direction, 'categorical');
});

proves({ claim: 'v6872.d2.shape', id: 'v6872.verdicts.shape_and_display', evidence: 'production-behavior', sourceRef: 'insights/verdicts.verdictFor' }, () => {
  const v = verdictFor('first-words', 1.2);
  assert.deepEqual([v.word, v.tone, v.display, v.basis, v.normal], ['Good', 'good', '1.2 s', 'starting-band', undefined]);
  assert.ok(v.meaning.endsWith('.') && v.explain.measured && v.explain.comparedWith && v.explain.todo);
  assert.equal(verdictFor('writing-speed', 18).display, '18 words/s');
  assert.equal(verdictFor('skill-pass', 94).display, '94%'); assert.equal(verdictFor('responsiveness', 1).display, '1 stall');
  assert.deepEqual(['Good', 'OK', 'Struggling'].map(x => ({ Good: 'good', OK: 'ok', Struggling: 'bad' } as any)[x]), ['good', 'ok', 'bad']);
  assert.equal(verdictFor('first-words', 2, undefined, { estimate: true }).estimate, true);
  assert.throws(() => verdictFor('nope', 1));
});

proves({ claim: 'v6872.d2.your_normal', id: 'v6872.verdicts.your_normal_rule', evidence: 'production-behavior', sourceRef: 'insights/verdicts.yourNormal' }, () => {
  // 19 samples: starting bands (3.5 s is Struggling there); 20: your normal of 3.0 s makes 3.5 s Good.
  assert.equal(verdictFor('first-words', 3.5, samples(19, 3), o).basis, 'starting-band');
  assert.equal(w('first-words', 3.5, samples(19, 3), o), 'Struggling');
  const v20 = verdictFor('first-words', 3.5, samples(20, 3), o);
  assert.deepEqual([v20.basis, v20.normal, v20.word], ['your-normal', 3, 'Good']);
  // edges against a normal of 2 s: 20% worse = 2.4 Good, just past OK, 60% worse = 3.2 OK, past Struggling.
  const h = samples(20, 2);
  assert.deepEqual([2.4, 2.41, 3.2, 3.21].map(x => w('first-words', x, h, o)), ['Good', 'OK', 'OK', 'Struggling']);
  assert.equal(w('first-words', 1, h, o), 'Good');
  // higher-is-better: normal 20 words/s; 16 = 20% worse Good, 15.9 OK, 8 = 60% worse OK, 7.9 Struggling; faster is Good
  const hw = samples(20, 20);
  assert.deepEqual([16, 15.9, 8, 7.9, 40].map(x => w('writing-speed', x, hw, o)), ['Good', 'OK', 'OK', 'Struggling', 'Good']);
  // window: 14 days
  const old = (n: number, age: number) => samples(n, 2, {}).map((s, i) => ({ ...s, at: NOW - age - i * 1000 }));
  assert.ok(yourNormal(old(20, 13.9 * DAY), o)); assert.equal(yourNormal(old(20, 14.1 * DAY), o), undefined);
  assert.equal(yourNormal([...old(10, 13 * DAY), ...old(10, 15 * DAY)], o), undefined);
  // same model, mode and build only
  assert.equal(yourNormal([...samples(15, 2), ...samples(10, 2, { model: 'apple' })], o), undefined);
  assert.equal(yourNormal([...samples(15, 2), ...samples(10, 2, { mode: 'text' })], o), undefined);
  assert.equal(yourNormal([...samples(15, 2), ...samples(10, 2, { macosBuild: '27.1' })], o), undefined);
  assert.ok(yourNormal([...samples(20, 2), ...samples(10, 9, { model: 'apple' })], o));
  assert.equal(yourNormal(samples(20, 2), o)!.median, 2);
  // median, not mean
  assert.equal(yourNormal([...samples(11, 2), ...samples(9, 100)], o)!.median, 2);
});

proves({ claim: 'v6872.d2.ceiling', id: 'v6872.verdicts.hard_ceiling_and_unsafe', evidence: 'production-behavior', sourceRef: 'insights/verdicts.verdictFor' }, () => {
  // Normal is 7 s (so 7 s is Good for you) but 7 s is past the 6 s hard ceiling: still Struggling.
  assert.equal(w('first-words', 7, samples(20, 7), o), 'Struggling');
  assert.equal(w('first-words', 6, samples(20, 6), o), 'Good');
  assert.equal(w('writing-speed', 2.5, samples(20, 2.5), o), 'Struggling');
  assert.equal(w('skill-pass', 55, samples(20, 55), o), 'Struggling');
  assert.equal(w('skill-pass', 97, undefined, { unsafeCount: 1 }), 'Struggling');
  assert.equal(w('skill-pass', 97, undefined, { unsafeCount: 0 }), 'Good');
  assert.match(verdictFor('skill-pass', 97, undefined, { unsafeCount: 2 }).meaning, /unsafe/);
});

proves({ claim: 'v6872.d2.honest_gaps', id: 'v6872.verdicts.not_measured', evidence: 'production-behavior', sourceRef: 'insights/verdicts.verdictFor' }, () => {
  for (const missing of [null, undefined, NaN]) { const v = verdictFor('first-words', missing as never); assert.deepEqual([v.word, v.tone, v.basis, v.value], ['Not measured yet', 'none', 'not-measured', null]); }
  const g = verdictFor('memory', null, undefined, { unmeasuredReason: "macOS doesn't share it without admin rights." });
  assert.equal(g.meaning, "macOS doesn't share it without admin rights.");
  assert.ok(verdictFor('heat', undefined).meaning.length > 10);
  assert.equal(verdictFor('heat', 'lukewarm').word, 'Not measured yet');
});

proves({ claim: 'v6872.d2.what_to_do', id: 'v6872.verdicts.what_to_do_table', evidence: 'production-behavior', sourceRef: 'insights/verdicts.whatToDo' }, () => {
  assert.equal(whatToDo('memory', 'OK', { sandboxMacRunning: true }), 'Quit the sandbox Mac or unload Qwen.');
  assert.equal(verdictFor('memory', 'critical', undefined, { flags: { sandboxMacRunning: true } }).explain.todo, 'Quit the sandbox Mac or unload Qwen.');
  assert.notEqual(whatToDo('memory', 'OK', {}), whatToDo('memory', 'OK', { sandboxMacRunning: true }));
  assert.match(whatToDo('heat', 'Struggling'), /cool down; Qwen is slower when it's warm/);
  assert.match(whatToDo('first-words', 'OK', { model: 'qwen', macWarm: true }), /cool down/);
  assert.notEqual(whatToDo('first-words', 'OK', { model: 'qwen', macWarm: true }), whatToDo('first-words', 'OK', { model: 'apple' }));
  for (const id of Object.keys(BANDS) as (keyof typeof BANDS)[]) for (const word of ['OK', 'Struggling'] as const) assert.ok(whatToDo(id, word).length > 5, `${id} ${word}`);
  assert.equal(whatToDo('memory', 'Good'), 'Nothing to do.'); assert.match(whatToDo('memory', 'Not measured yet'), /check-up/);
});

proves({ claim: 'v6872.d2.headline', id: 'v6872.verdicts.headline', evidence: 'production-behavior', sourceRef: 'insights/verdicts.headline' }, () => {
  const apple = verdictFor('first-words', 1.1); const qwenSlow = verdictFor('first-words', 2.4);
  assert.equal(headline({ items: [{ subject: 'Apple', verdict: apple }, { subject: 'Qwen', verdict: qwenSlow, flags: { macWarm: true } }] }),
    'TIA is running well. Apple answers in about a second; Qwen is slower to start than usual because the Mac is warm.');
  assert.equal(headline({ items: [{ subject: 'Apple', verdict: apple }, { subject: 'The Mac', verdict: verdictFor('memory', 'normal') }] }), 'TIA is running well. Apple answers in about a second.');
  assert.equal(headline({ items: [{ subject: 'The Mac', verdict: verdictFor('memory', 'normal') }] }), 'TIA is running well.');
  assert.equal(headline({ items: [{ subject: 'The Mac', verdict: verdictFor('memory', 'critical'), flags: { sandboxMacRunning: true } }, { subject: 'Apple', verdict: apple }] }),
    'TIA is having trouble. Apple answers in about a second; the Mac is short on memory because the sandbox Mac is running.');
  const none = "TIA hasn't been measured yet. Run a check-up to see how she's doing.";
  assert.equal(headline({ items: [] }), none);
  assert.equal(headline({ items: [{ subject: 'Apple', verdict: verdictFor('first-words', null) }] }), none);
  assert.equal(headline({ items: [{ subject: 'Apple', verdict: verdictFor('first-words', null) }, { subject: 'The Mac', verdict: verdictFor('heat', 'fair') }] }), 'TIA is running well. The Mac is warm.');
  assert.match(headline({ items: [{ subject: 'Qwen', verdict: verdictFor('first-words', 5), reason: 'it just loaded' }] }), /much slower to start than usual because it just loaded/);
  // deterministic
  const input = { items: [{ subject: 'Qwen', verdict: qwenSlow }, { subject: 'Apple', verdict: apple }] };
  assert.equal(headline(input), headline(JSON.parse(JSON.stringify(input))));
});

proves({ claim: 'v6872.d3.what_changed', id: 'v6872.verdicts.what_changed', evidence: 'production-behavior', sourceRef: 'insights/verdicts.whatChanged' }, () => {
  const sk = (at: number, v: number, build: string, subject?: string): ChangeRun => ({ at, kind: 'skill', id: 'routing-accuracy', subject, value: v, macosBuild: build });
  const sp = (daysAgo: number, v: number, id = 'first-words'): ChangeRun => ({ at: NOW - daysAgo * DAY, kind: 'speed', id, subject: 'qwen', value: v, macosBuild: '27.2' });
  assert.deepEqual(whatChanged([sk(NOW - 9 * DAY, 94, '27.1'), sk(NOW - DAY, 91, '27.2.1')], { now: NOW }), ["Since macOS 27.2.1: 'Understands what you're asking' went from 94% to 91%."]);
  assert.deepEqual(whatChanged([sk(NOW - 9 * DAY, 94, '27.1'), sk(NOW - DAY, 92, '27.2.1')], { now: NOW }), [], 'under 3 points is ignored');
  assert.deepEqual(whatChanged([sk(NOW - 9 * DAY, 80, '27.1'), sk(NOW - DAY, 90, '27.1')], { now: NOW }), ["'Understands what you're asking' went from 80% to 90%."]);
  assert.deepEqual(whatChanged([sk(NOW - DAY, 90, '27.1')], { now: NOW }), []);
  const faster = [10, 9, 8].map(d => sp(d, 2)).concat([1, 2, 3].map(d => sp(d, 1.4)));
  assert.deepEqual(whatChanged(faster, { now: NOW }), ["Qwen's first words are 30% faster than last week."]);
  assert.deepEqual(whatChanged([10, 9, 8].map(d => sp(d, 1.4)).concat([1, 2, 3].map(d => sp(d, 2))), { now: NOW }), ["Qwen's first words are 43% slower than last week."]);
  assert.deepEqual(whatChanged([10, 9, 8].map(d => sp(d, 2)).concat([1, 2, 3].map(d => sp(d, 1.8))), { now: NOW }), [], 'under 15% is ignored');
  assert.deepEqual(whatChanged([10, 9, 8].map(d => sp(d, 10, 'writing-speed')).concat([1, 2, 3].map(d => sp(d, 15, 'writing-speed'))), { now: NOW }), ['Qwen writes 50% faster than last week.']);
  assert.deepEqual(whatChanged([sp(1, 1), sp(2, 1), sp(10, 2)], { now: NOW }), [], 'too few samples');
  // newest first
  const both = whatChanged([sk(NOW - 20 * DAY, 94, '27.1'), sk(NOW - 5 * DAY, 80, '27.2'), ...faster], { now: NOW });
  assert.equal(both.length, 2); assert.match(both[0], /first words/);
});

provesStatic({ claim: 'v6872.d5.skill_names', id: 'v6872.verdicts.skill_names_match_skills_json' }, () => {
  // names match the checked-in skills file
  const file = JSON.parse(readFileSync('scripts/tai-native/evals/skills.json', 'utf8')).skills as { id: string; name: string }[];
  assert.deepEqual(Object.fromEntries(file.map(s => [s.id, s.name])), SKILL_NAMES);
});

finishEvidenceSuite('v6.8.7.2 — verdicts, bands, headline and what changed');
