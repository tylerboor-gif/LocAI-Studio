// v6.8.8.3 corrective G3 (item 2): the noticer stores one distilled sentence about Ty, never a raw quote of his turn.
// Ty's conversation tai-mx0jyg7v-a5np06 kept "Ty said: like work assistance and things like, you know, working on my computer…".
// $0; no model (a scripted decision); no store file (a recording stand-in for memory.mjs put).
import test from 'node:test';
import assert from 'node:assert/strict';
import { judgeProposal, noticeSession, NOTICE_INSTRUCTIONS, NOTICE_SCHEMA } from './noticer.mjs';

const SAID = 'I work pretty fast and chaotically, like work assistance and things like, you know, working on my computer';
const base = { keep: true, category: 'about-you', kind: 'fact', subject: 'working style' };
const turn = { id: 'u5', text: SAID };

test('the distilled sentence is kept verbatim', () => {
  const text = 'Ty works fast and chaotically and wants help with his computer.';
  const r = judgeProposal(turn, { ...base, text });
  assert.ok(r.keep, JSON.stringify(r)); assert.equal(r.keep.text, text); assert.equal(r.keep.turnId, 'u5');
});

test('a proposal that does not open with Ty is refused not-distilled, never stored as his turn', () => {
  for (const text of ['Works fast and chaotically and wants help with his computer.', 'He works fast and chaotically on his computer.', SAID]) {
    assert.deepEqual(judgeProposal(turn, { ...base, text }), { refuse: 'not-distilled' }, text);
  }
});

test('"Ty said …" and any quote marks are refused not-distilled', () => {
  for (const text of [`Ty said: ${SAID}`, 'Ty said he works fast and chaotically on his computer.', 'Ty works "fast and chaotically" on his computer.', 'Ty works “fast and chaotically” on his computer.'])
    assert.deepEqual(judgeProposal(turn, { ...base, text }), { refuse: 'not-distilled' }, text);
});

test('under two content words is a fragment', () => {
  assert.deepEqual(judgeProposal(turn, { ...base, text: 'Ty works.' }), { refuse: 'fragment' });
  assert.deepEqual(judgeProposal(turn, { ...base, text: 'Ty is working.' }), { refuse: 'fragment' });
});

test('the protected checks are unchanged: explicit-only, grounding, invented specifics, not-worth-keeping', () => {
  assert.equal(judgeProposal({ id: 'h', text: 'My doctor changed my medication dose this week.' }, { ...base, text: 'Ty had a medication dose change this week.' }).refuse, 'explicit-only:health');
  assert.deepEqual(judgeProposal(turn, { ...base, text: 'Ty plays bass guitar in a jazz quartet every weekend.' }), { refuse: 'not-in-the-owners-words' });
  assert.deepEqual(judgeProposal({ id: 'm13', text: 'I might look at some new speakers at some point.' }, { ...base, text: 'Ty might look at some new Genelec speakers.' }), { refuse: 'invented-specific' });
  assert.deepEqual(judgeProposal(turn, { ...base, keep: false, text: '' }), { refuse: 'not-worth-keeping' });
});

test('the instructions and the schema ask for a sentence starting with Ty, not a quote, with no worked example (v6.8.8.6 D7)', () => {
  assert.match(NOTICE_INSTRUCTIONS, /starts with "Ty"/); assert.match(NOTICE_INSTRUCTIONS, /without quoting him/i);
  assert.match(NOTICE_INSTRUCTIONS, /stop mid-thought, set keep to false/);
  assert.ok(!/for example/i.test(NOTICE_INSTRUCTIONS) && !NOTICE_INSTRUCTIONS.includes('chaotically'), 'a worked example taught the model to keep passing remarks');
  for (const k of ['fact', 'preference', 'project', 'decision', 'commitment', 'date']) assert.ok(NOTICE_INSTRUCTIONS.includes(k), `names ${k}`);
  assert.match(NOTICE_SCHEMA.fields.find(f => f.name === 'text').description, /starting with "Ty".*not a quote, no filler/);
});

test('noticeSession stores only distilled sentences; a refused proposal stores nothing; no stored text starts "Ty said"', async () => {
  const puts = [];
  const store = { put: (m) => { puts.push(m); return { memory: { id: `mem-${puts.length}` } }; } };
  const proposals = new Map([
    [SAID, { keep: true, text: 'Ty works fast and chaotically and wants help with his computer.', kind: 'fact', category: 'about-you', subject: 'working style' }],
    ['I prefer the cobalt lantern colour theme for the dashboard.', { keep: true, text: 'Ty said: I prefer the cobalt lantern colour theme for the dashboard.', kind: 'preference', category: 'preference', subject: 'theme' }],
    ['I keep the spare cables in the cobalt drawer.', { keep: true, text: 'Ty cables.', kind: 'fact', category: 'about-you', subject: 'cables' }],
    ['I decided to label every cable with a cobalt tag.', { keep: true, text: 'I decided to label every cable with a cobalt tag.', kind: 'decision', category: 'decision', subject: 'tags' }],
  ]);
  const decide = async (prompt) => ({ values: proposals.get(prompt.replace(/^Ty said: /, '')) });
  const turns = [...proposals.keys()].flatMap((text, i) => [{ id: `u${i}`, role: 'user', text }, { id: `a${i}`, role: 'assistant', text: 'Okay, noted.' }]);
  const report = await noticeSession({ sessionId: 's1', mode: 'qwen-apple', startedAt: 1, turns }, { decide, store });
  assert.equal(puts.length, 1, JSON.stringify(report));
  assert.equal(puts[0].text, 'Ty works fast and chaotically and wants help with his computer.');
  assert.ok(puts.every(p => !/^ty said/i.test(p.text)), 'no stored text starts "Ty said"');
  assert.deepEqual(report.refused.map(r => r.reason).sort(), ['fragment', 'not-distilled', 'not-distilled']);
});
