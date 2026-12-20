// v6.8.8.9 session 1, Gate 0.4: the probe commands in RESUME.md are real.   node --test scripts/probe/resume-commands.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { probeCommandsIn, probeCommandProblems, resumeProbeProblems } from './resume-commands.mjs';

const list = { stages: { a: ['one', 'two'], b: ['three'] } };

test('probeCommandsIn reads the stage, repeated --only and comma lists, and skips other npm scripts', () => {
  const got = probeCommandsIn('Run `npm run probe -- --stage a --only one --only two,three` then `npm run probe:verify`.');
  assert.equal(got.length, 1);
  assert.equal(got[0].stage, 'a');
  assert.deepEqual(got[0].only, ['one', 'two', 'three']);
  assert.equal(probeCommandsIn('npm run probe --stage b')[0].stage, 'b');
});

test('probeCommandProblems flags a missing stage, an unknown stage and a step outside its stage', () => {
  assert.equal(probeCommandProblems('`npm run probe -- --only one`', list).length, 1);
  assert.equal(probeCommandProblems('`npm run probe -- --stage zzz`', list).length, 1);
  assert.equal(probeCommandProblems('`npm run probe -- --stage a --only three`', list).length, 1);
  assert.deepEqual(probeCommandProblems('`npm run probe -- --stage a --only one,two`\n`npm run probe -- --stage b`', list), []);
});

test("the real RESUME.md names only stages and steps the real probe list holds", () => {
  assert.deepEqual(resumeProbeProblems('.'), []);
});
