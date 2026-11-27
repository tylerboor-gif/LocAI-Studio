// v6.8.8.2 Gate C (C4): a proposal may carry a name or number only when Ty said it. $0; no model.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inventedSpecifics, judgeProposal } from './noticer.mjs';

test('an invented brand and model number are found', () => {
  const found = inventedSpecifics('Ty might look at some new Genelec 8040 speakers.', 'I might look at some new speakers at some point.');
  assert.ok(found.includes('genelec')); assert.ok(found.includes('8040'));
});

test('a name Ty said is not invented, and neither are numbers he said', () => {
  assert.deepEqual(inventedSpecifics('Ty is looking at Genelec speakers.', 'I am looking at Genelec speakers.'), []);
  assert.deepEqual(inventedSpecifics('Ty is looking at Genelec 8040 speakers.', 'I am looking at the genelec 8040 speakers.'), []);
  assert.deepEqual(inventedSpecifics('Ty has 3 monitors and 2 desks.', 'I have 3 monitors and 2 desks.'), []);
});

test('a capital at a sentence start is not a specific', () => {
  assert.deepEqual(inventedSpecifics('Speakers matter to Ty.', 'I care about speakers.'), []);
  assert.deepEqual(inventedSpecifics('Ty likes speakers. Studio monitors are best.', 'I like speakers and studio monitors.'), []);
});

test('judgeProposal refuses an invented specific and keeps the same proposal without it', () => {
  const turn = { id: 'm13', text: 'I might look at some new speakers at some point.' };
  const base = { keep: true, category: 'about-you', kind: 'fact' };
  assert.deepEqual(judgeProposal(turn, { ...base, text: 'Ty might look at some new Genelec speakers.' }), { refuse: 'invented-specific' });
  const kept = judgeProposal(turn, { ...base, text: 'Ty might look at some new speakers.' });
  assert.ok(kept.keep, JSON.stringify(kept)); assert.equal(kept.keep.turnId, 'm13');
});

test("a contraction or possessive of a word Ty said is not invented (check-up n1: \"I'm\" split at the apostrophe)", () => {
  assert.deepEqual(inventedSpecifics("The owner said Ty said: Hi TAI, I'm doing alright today.", "Hi TAI, I'm doing alright today."), []);
  assert.deepEqual(inventedSpecifics("Ty's drummer liked Harbour's second chorus.", 'My drummer liked the second chorus of Harbour.'), []);
  assert.deepEqual(inventedSpecifics("Ty's Genelec's tweeter blew.", 'My tweeter blew.'), ["genelec's"], 'a name he never said is still invented');
});
