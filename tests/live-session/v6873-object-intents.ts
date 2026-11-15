// v6.8.7.3 D8 — what Ty says about kept objects, and that it never clashes with memory. "Remember…" is always a memory;
// "keep"/"save" always mean the object; bare "save"/"keep" only while a replica is expanded; recall and forget. The
// memory side (the noticer's screen, the explicit learner, the correction reader) skips every object phrase, and the
// noticer's mirror of the rule agrees with the phrase module on every phrase here.
import '../support/setup';
import assert from 'node:assert/strict';
import { objectIntentOf, isObjectPhrase, isRememberPhrase, stageNameFor } from '../../src/utils/tai/objects/objectIntents';
import { candidateTurns, isObjectPhraseForMemory } from '../../scripts/tai-store/noticer.mjs';
import { learnFromOwnerText } from '../../src/utils/tai/memory/learner';
import { correctionOf } from '../../src/utils/tai/memory/usage';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const stage = { replicaExpanded: true, stageNames: ['Brass capo', 'Tortoise pick'] };

proves({ ...C, id: 'v6873.d8.keep_and_save', sourceRef: 'objectIntents.objectIntentOf (keep)' }, () => {
  for (const s of ['keep this object', 'Save this object.', 'TAI, keep this object', 'hey tai, please save this object', 'keep the object', 'OK TAI, save this object please'])
    assert.deepEqual(objectIntentOf(s), { kind: 'keep', target: 'this' }, s);
  assert.deepEqual(objectIntentOf('keep the brass capo', stage), { kind: 'keep', target: 'named', name: 'Brass capo' });
  assert.deepEqual(objectIntentOf('Save capo', stage), { kind: 'keep', target: 'named', name: 'Brass capo' });
  assert.deepEqual(objectIntentOf('keep my tortoise pick!', { stageNames: stage.stageNames }), { kind: 'keep', target: 'named', name: 'Tortoise pick' }, 'a named keep needs no expanded replica');
  assert.equal(objectIntentOf('keep the harmonica', stage), null, 'a name nothing on the stage has');
  assert.equal(objectIntentOf('keep the brass capo'), null, 'no names on the stage: not an object');
  assert.equal(stageNameFor('capo', ['Capo', 'Brass capo']), 'Capo', 'the closest name wins');
});

proves({ ...C, id: 'v6873.d8.bare_save_only_while_expanded', sourceRef: 'objectIntents.objectIntentOf (replicaExpanded)' }, () => {
  for (const s of ['save', 'Keep.', 'keep it', 'save this', 'TAI, keep that one']) {
    assert.deepEqual(objectIntentOf(s, { replicaExpanded: true }), { kind: 'keep', target: 'this' }, s);
    assert.equal(objectIntentOf(s, { replicaExpanded: false }), null, `${s} with nothing expanded`);
    assert.equal(objectIntentOf(s), null);
  }
  for (const s of ['keep going', 'keep in mind I record on Tuesdays', 'save me a seat', 'keep track of the time', 'keep it simple'])
    assert.equal(objectIntentOf(s, stage), null, `${s} is not about an object`);
});

proves({ ...C, id: 'v6873.d8.remember_is_always_a_memory', sourceRef: 'objectIntents REMEMBER first; learner.learnFromOwnerText' }, () => {
  for (const s of ['remember this object', 'Remember to keep this object', "TAI, don't forget to save the brass capo", 'remember that I keep my capo in the gig bag', 'note that I saved the pick']) {
    assert.equal(objectIntentOf(s, stage), null, s); assert.equal(isObjectPhrase(s), false, s); assert.equal(isRememberPhrase(s), true, s);
  }
  assert.ok(learnFromOwnerText('Remember that I keep my capo in the gig bag'), 'the learner still takes "remember…"');
});

proves({ ...C, id: 'v6873.d8.recall_and_forget', sourceRef: 'objectIntents.objectIntentOf (recall, forget)' }, () => {
  assert.deepEqual(objectIntentOf('show me my capo'), { kind: 'recall', query: 'capo', explicit: false });
  assert.deepEqual(objectIntentOf('Bring back my brass capo.'), { kind: 'recall', query: 'brass capo', explicit: true });
  assert.deepEqual(objectIntentOf('show me the pick I kept'), { kind: 'recall', query: 'pick', explicit: true });
  assert.deepEqual(objectIntentOf('TAI, show me the slide that I saved'), { kind: 'recall', query: 'slide', explicit: true });
  assert.equal(objectIntentOf('show me my calendar')?.kind, 'recall', 'found by the words; the caller confirms with a find');
  assert.equal((objectIntentOf('show me my calendar') as { explicit: boolean }).explicit, false, '…so "show me my calendar" stays Show Me unless a kept object matches');
  for (const s of ['forget this object', 'Delete this object.', 'TAI, forget that object', 'remove this object'])
    assert.deepEqual(objectIntentOf(s), { kind: 'forget', target: 'this' }, s);
  assert.equal(objectIntentOf('forget it'), null, '"forget it" is a memory correction, not an object');
});

const OBJECT_PHRASES = ['keep this object', 'save this object', 'save', 'keep', 'keep it', 'keep the brass capo', 'save my tortoise pick for later', 'Keep my capo, I use it every gig', 'save my new capo please, I just bought it',
  'show me my capo', 'bring back my brass capo', 'show me the pick I kept', 'forget this object', 'delete this object', 'TAI, keep this object'];
const NOT_OBJECT_PHRASES = ['remember that I keep my capo in the gig bag', 'Keep in mind I record on Tuesdays', 'I keep spare strings in the top drawer', 'I saved up for a new amp last year', 'keep going', 'I decided to track drums at 96 kHz'];

proves({ ...C, id: 'v6873.d8.memory_side_skips_object_phrases', sourceRef: 'noticer.mjs OBJECT_PHRASE (mirror) ; learner ; usage.correctionOf' }, () => {
  for (const s of OBJECT_PHRASES) {
    assert.equal(isObjectPhrase(s), true, `phrase module: ${s}`);
    assert.equal(isObjectPhraseForMemory(s), true, `noticer mirror: ${s}`);
    assert.equal(learnFromOwnerText(s), null, `learner: ${s}`);
    assert.equal(correctionOf(s), null, `correction reader: ${s}`);
  }
  for (const s of NOT_OBJECT_PHRASES) { assert.equal(isObjectPhrase(s), false, `phrase module: ${s}`); assert.equal(isObjectPhraseForMemory(s), false, `noticer mirror: ${s}`); }
  // The noticer never shows the model an object phrase, even a long first-person one; it still reads the owner's facts.
  const turns = [...OBJECT_PHRASES, ...NOT_OBJECT_PHRASES].map((text, i) => ({ id: `u${i}`, role: 'user', text }));
  const read = candidateTurns({ sessionId: 's', turns }).map((t: { text: string }) => t.text);
  assert.ok(!read.some((t: string) => OBJECT_PHRASES.includes(t)), JSON.stringify(read));
  assert.deepEqual(read, ['Keep in mind I record on Tuesdays', 'I keep spare strings in the top drawer', 'I saved up for a new amp last year', 'I decided to track drums at 96 kHz']);
});

finishEvidenceSuite('v6.8.7.3 D8 — keep, save, recall and forget an object by voice; "remember…" is always a memory; the memory side skips object phrases');
