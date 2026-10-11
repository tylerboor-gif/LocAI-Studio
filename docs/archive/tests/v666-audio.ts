// v6.6.6 §25–§32 — Audio Clip Source.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  DEFAULT_CLIP_POLICY, unboundedPolicy, wholeFile, validateRange, nudgeRange,
  clearRange, rangeOf, clipLength, describeSelection, clipProvenance,
  formatTimecode, materializationRequirement, planMaterialization,
  type AudioSourceFile,
} from '../src/utils/audioClip';

let passed = 0, failed = 0;
const test = (name: string, run: () => unknown) => {
  try { run(); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.error(`FAIL ${name}: ${e instanceof Error ? (e.stack ?? e.message).slice(0, 1200) : e}`); }
};
const src = (p: string) => readFileSync(p, 'utf8');
const file = (over: Partial<AudioSourceFile> = {}): AudioSourceFile => ({
  id: 'f1', name: 'interview.m4a', durationSeconds: 7200, bytes: 90_000_000,
  mimeType: 'audio/mp4', origin: 'Project · Research', ...over,
});

test('§29: the whole file is the canonical default', () => {
  const s = wholeFile(file());
  assert.equal(s.range, undefined, 'no range means the whole file, not an empty clip');
  assert.deepEqual(rangeOf(s), { startSeconds: 0, endSeconds: 7200 });
  assert.equal(clipLength(s), 7200);
  assert.match(describeSelection(s), /whole file \(120:00\)/);
});

test('§29: selecting a range never modifies the source, and clearing restores it', () => {
  const original = file();
  const selected = { file: original, range: { startSeconds: 30, endSeconds: 120 } };
  /* The source object is untouched — a clip is a selection over it. */
  assert.equal(selected.file.durationSeconds, 7200);
  assert.equal(selected.file, original, 'the same file record, not a rewritten copy');
  const cleared = clearRange(selected);
  assert.equal(cleared.range, undefined);
  assert.equal(cleared.file.durationSeconds, 7200, 'clearing returns the whole original');
  const prov = clipProvenance(selected).join('\n');
  assert.match(prov, /Original length: 120:00 — unchanged/);
  assert.match(prov, /The original file is not modified/);
});

test('§28: bounds are POLICY, not baked into the range type', () => {
  const f = file({ durationSeconds: 600 });
  const short = { startSeconds: 0, endSeconds: 10 };
  /* The default first-pass policy refuses 10 seconds… */
  assert.equal(validateRange(short, f, DEFAULT_CLIP_POLICY).ok, false);
  /* …and a surface with a different policy accepts the identical range, with
     no change to the model. */
  assert.equal(validateRange(short, f, unboundedPolicy(f.durationSeconds)).ok, true);
  assert.equal(DEFAULT_CLIP_POLICY.minSeconds, 30, 'the plan guidance is a value…');
  assert.equal(DEFAULT_CLIP_POLICY.maxSeconds, 180, '…and so is the ceiling');
  const model = src('src/utils/audioClip.ts');
  assert.doesNotMatch(model.replace(/\/\*[\s\S]*?\*\//g, ''), /interface ClipRange \{[^}]*30/,
    'no duration constant may live in the range type');
});

test('§28: a too-short and a too-long selection fail differently, with corrections', () => {
  const f = file({ durationSeconds: 600 });
  const tooShort = validateRange({ startSeconds: 100, endSeconds: 110 }, f);
  assert.equal(tooShort.ok, false);
  assert.match(tooShort.problem!, /at least 0:30/);
  assert.equal(tooShort.corrected!.endSeconds, 130, 'the correction is offered, not applied');

  const tooLong = validateRange({ startSeconds: 0, endSeconds: 400 }, f);
  assert.equal(tooLong.ok, false);
  assert.match(tooLong.problem!, /at most 3:00/);
  assert.equal(tooLong.corrected!.endSeconds, 180);

  const inverted = validateRange({ startSeconds: 200, endSeconds: 100 }, f);
  assert.equal(inverted.ok, false);
  assert.match(inverted.problem!, /ends before it starts/);
});

test('§28: a file shorter than the minimum is accepted whole, not blamed', () => {
  /* Refusing a 12-second file for being under a 30-second floor would be
     blaming the owner for the source. The whole file is the answer. */
  const tiny = file({ durationSeconds: 12 });
  const v = validateRange({ startSeconds: 0, endSeconds: 12 }, tiny);
  assert.equal(v.ok, true);
  assert.deepEqual(v.corrected, { startSeconds: 0, endSeconds: 12 });
});

test('§27: edges nudge by keyboard, clamp to the file, and never cross', () => {
  const f = file({ durationSeconds: 300 });
  const r = { startSeconds: 60, endSeconds: 150 };
  assert.deepEqual(nudgeRange(r, 'start', 5, f), { startSeconds: 65, endSeconds: 150 });
  assert.deepEqual(nudgeRange(r, 'end', -10, f), { startSeconds: 60, endSeconds: 140 });
  /* Clamped to the file at both ends. */
  assert.equal(nudgeRange(r, 'start', -999, f).startSeconds, 0);
  assert.equal(nudgeRange(r, 'end', 999, f).endSeconds, 300);
  /* Edges may not cross. */
  assert.ok(nudgeRange(r, 'start', 999, f).startSeconds < 150);
  assert.ok(nudgeRange(r, 'end', -999, f).endSeconds > 60);
});

test('§32: the summary names the file AND the range', () => {
  const s = { file: file(), range: { startSeconds: 30, endSeconds: 120 } };
  const summary = describeSelection(s);
  assert.match(summary, /interview\.m4a/);
  assert.match(summary, /0:30–2:00/);
  assert.match(summary, /1:30 of 120:00/, 'the owner sees a 2-hour file going in as 90 seconds');
  assert.equal(formatTimecode(0), '0:00');
  assert.equal(formatTimecode(65), '1:05');
  assert.equal(formatTimecode(3600), '60:00');
});

test('§30/§6: materialization goes through Controlled Dependency Access', () => {
  const need = materializationRequirement(false);
  assert.equal(need.available, false);
  assert.equal(need.requires!.name, 'ffmpeg-static');
  assert.equal(need.requires!.registry, 'registry.npmjs.org', 'an approved registry, by name');
  assert.match(need.requires!.reason, /contained clip/);
  assert.equal(materializationRequirement(true, 'ffmpeg').available, true);
});

test('§30: an unavailable tool REFUSES rather than silently widening scope', () => {
  const selection = { file: file(), range: { startSeconds: 30, endSeconds: 120 } };
  const blocked = planMaterialization(selection, materializationRequirement(false));
  assert.equal(blocked.ok, false);
  assert.match(blocked.blocked!, /cannot be cut yet/);
  assert.match(blocked.blocked!, /Approve Controlled Dependency Access/);
  /* The dangerous fallback, named and refused: sending two hours where the
     owner asked for ninety seconds changes cost and content silently. */
  assert.match(blocked.blocked!, /whole file will not be sent instead/);
  assert.equal(blocked.selection.range!.endSeconds, 120, 'the selection is unchanged');

  const ok = planMaterialization(selection, materializationRequirement(true, 'ffmpeg'));
  assert.equal(ok.ok, true);
  /* A whole-file selection needs no tool at all. */
  assert.equal(planMaterialization(wholeFile(file()), materializationRequirement(false)).ok, true);
});

console.log(`v6.6.6 audio clip: ${passed} passed, ${failed} failed. $0 — no provider, no network.`);
process.exit(failed ? 1 : 0);
