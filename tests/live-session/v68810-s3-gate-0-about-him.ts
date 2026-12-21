// v6.8.8.10 session 3, Gate 0 (0.1): speaksOfHim reads him only as the subject of the question, never a request he makes.
// Cause (Ty's 12-20 tai-mxwh9j88, "Can you summarize what I just copied?"): any first-person word counted, so a clipboard request was
// handed unrelated memories of him. Real memory/withMemory.ts speaksOfHim over made-up sentences. No store, no model, no clock. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { speaksOfHim } from '../../src/utils/tai/memory/withMemory';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };

proves({ ...C, id: 'v68810.s3.0_1.speaksOfHim_is_true_when_he_is_what_the_question_is_about', sourceRef: 'memory/withMemory.ts speaksOfHim' }, () => {
  for (const yes of ['Who am I?', 'Who am I and what do you remember about me?', 'What do you know about me?', 'Tell me about myself.', "What's my name?", 'Do you remember me?', 'What am I like?', 'What do you know about Ty?', 'Tell me who I am.']) assert.equal(speaksOfHim(yes), true, yes);
});

proves({ ...C, id: 'v68810.s3.0_1.speaksOfHim_is_false_when_he_is_only_the_one_asking_or_acting', sourceRef: 'memory/withMemory.ts speaksOfHim' }, () => {
  for (const no of ['Can you summarize what I just copied?', 'What file do I have selected?', 'What page do I have open?', 'The current Chrome page.', 'What am I holding?', 'Can you help me?', "I'm tired.", 'Is that mine?', "Hey, what's up?", 'Thanks.', '']) assert.equal(speaksOfHim(no), false, no);
});

proves({ ...C, id: 'v68810.s3.0_1.speaksOfHim_takes_the_names_given_and_ignores_the_default_then', sourceRef: 'memory/withMemory.ts speaksOfHim (names)' }, () => {
  assert.equal(speaksOfHim('What do you know about Robin?', ['Robin']), true); assert.equal(speaksOfHim('What do you know about Ty?', ['Robin']), false);
});

finishEvidenceSuite('v68810-s3-gate-0-about-him');
