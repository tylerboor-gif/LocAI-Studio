// v6.8.8.7 session 5, Gate U5, mounted and pure: the paid card starts at the lowest level the record allows, for a spoken answer.
// The real brains/paidChoice.ts (spokenLevel, paidDraft, draftFor, setPaidChoice, selectPaidCard) and the real
// TaiPaidCloudSettings on the real paid state; keys are made up (setPaidKeysForTests); no model, no provider call, no network. $0.
// Proves: spokenLevel is the lowest of the record's levels in the order none, minimal, low, medium, high, xhigh, max whatever order
// the record lists them in (an unknown level sorts last; a record with none falls back to its default); every record in the
// line-up starts at its lowest ('low' for all of them, not their defaults); Hydrogen was 'high' and Sonnet 5.5 was 'high' and both
// are now 'low' (Claude's pill picks Sonnet 5.6 since v6.8.8.13 s2, whose record says 'medium': low too); paidDraft starts there and returns his last choice once he made one (setPaidChoice 'high' sticks, through the
// card being deselected and chosen again); a provider pill and a model pill on the card start there too; the card's level row
// says "for a spoken answer" at the start and "its default" when he picks the record's default; the note (data-tai-paid-level-note)
// says it starts at the lowest level, names the record's default, and says his choice holds for this run, in Gemini's words
// (thinking) and Claude's (effort).
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiPaidCloudSettings } from '../../src/components/TaiPaidCloudSettings';
import { spokenLevel, paidDraft, draftFor, paidModels, paidModelOf, paidChoice, setPaidChoice, selectPaidCard, setPaidKeysForTests, resetPaidBrainForTests, PAID_DEFAULT_MODEL } from '../../src/utils/tai/brains/paidBrain';
import { saveCloudPrefs, CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const ID = (s: string) => `v6887.s5.u5.${s}`;
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node, innerWidth: 1440, innerHeight: 900 });
const KEYS = { gemini: 'made-up-gemini-key', anthropic: 'made-up-claude-key' };
const keys = () => setPaidKeysForTests(p => KEYS[p]);
const fresh = () => { resetPaidBrainForTests(); localStorage.clear(); saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS }); };
const mount = async (el: React.ReactElement) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(el)); await settle();
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const q = (h: ParentNode, sel: string) => h.querySelector(sel) as HTMLElement;
const click = async (el: Element | null | undefined) => { assert.ok(el); await act(async () => { (el as HTMLElement).click(); }); await settle(30); };

proves({ ...C, id: ID('spokenLevel_is_the_lowest_level_in_the_records_order'), sourceRef: 'brains/paidChoice.ts spokenLevel' }, () => {
  assert.equal(spokenLevel({ levels: ['high', 'medium', 'low'], defaultLevel: 'high' }), 'low', 'whatever order the record lists them in');
  assert.equal(spokenLevel({ levels: ['max', 'xhigh', 'high'], defaultLevel: 'max' }), 'high');
  assert.equal(spokenLevel({ levels: ['xhigh', 'medium'], defaultLevel: 'xhigh' }), 'medium');
  assert.equal(spokenLevel({ levels: ['low', 'high', 'xhigh'], defaultLevel: 'low' }), 'low', 'a record whose default is its lowest stays there');
  assert.equal(spokenLevel({ levels: ['medium', 'none', 'low'], defaultLevel: 'medium' }), 'none', 'none is below low');
  assert.equal(spokenLevel({ levels: ['low', 'minimal'], defaultLevel: 'low' }), 'minimal');
  assert.equal(spokenLevel({ levels: ['high', 'ultra'], defaultLevel: 'high' }), 'high', 'a level the order does not know sorts last');
  assert.equal(spokenLevel({ levels: [], defaultLevel: 'medium' }), 'medium', 'no levels: the record\'s default');
  const given = ['high', 'low']; spokenLevel({ levels: given, defaultLevel: 'high' }); assert.deepEqual(given, ['high', 'low'], 'the record is not reordered');
});

proves({ ...C, id: ID('every_model_in_the_lineup_starts_at_its_lowest_level_hydrogen_and_sonnet_were_high_and_are_low'), sourceRef: 'brains/paidChoice.ts paidDraft, draftFor, PAID_DEFAULT_OF' }, () => {
  fresh();
  for (const m of paidModels()) { assert.ok(m.levels.includes(spokenLevel(m)), `${m.id}: a level its record allows`); assert.equal(spokenLevel(m), 'low', `${m.id}: the lowest the record allows`); }
  const h = paidModelOf('gemini-4-hydrogen')!, s = paidModelOf('claude-sonnet-5-5')!;
  assert.equal(h.defaultLevel, 'high', 'Hydrogen\'s record default is still high'); assert.equal(s.defaultLevel, 'high', 'and Sonnet 5.5\'s');
  assert.equal(paidDraft().model, PAID_DEFAULT_MODEL); assert.equal(paidDraft().level, 'low', 'Hydrogen: low (was high)');
  assert.equal(draftFor('gemini').level, 'low'); assert.equal(spokenLevel(s), 'low', 'Sonnet 5.5: low (was high)');
  // v6.8.8.13 s2 (Ty's ruling, rule 19): Claude's default is Sonnet 5.6; its record says medium, and it starts low as well
  assert.equal(draftFor('anthropic').model, 'claude-sonnet-5-6'); assert.equal(paidModelOf('claude-sonnet-5-6')!.defaultLevel, 'medium'); assert.equal(draftFor('anthropic').level, 'low', 'Sonnet 5.6: low');
  assert.deepEqual(paidDraft().tools, [], 'nothing else changed: no tool on');
  // his choice this run still wins
  setPaidChoice({ model: h.id, level: 'high', maxOutput: 2048 });
  assert.equal(paidChoice()!.level, 'high', 'high sticks when he chose it'); assert.equal(paidDraft().level, 'high', 'and the draft returns his last, not the start');
  selectPaidCard(false); assert.equal(paidDraft().level, 'high', 'deselected: still his last this run'); selectPaidCard(true); assert.equal(paidChoice()!.level, 'high', 'chosen again: his level, not the start');
  fresh(); assert.equal(paidDraft().level, 'low', 'a new run starts low again');
});

await provesAsync({ ...C, id: ID('the_card_starts_low_says_why_and_his_pick_holds'), sourceRef: 'TaiPaidCloudSettings.tsx pickModel, the level row and data-tai-paid-level-note' }, async () => {
  fresh(); keys(); selectPaidCard(true);
  // v6.8.8.11 Gate Z.0 (rule 19): the note is one short line, the same for both providers.
  const m = await mount(<TaiPaidCloudSettings />);
  const level = () => q(m.host, '[data-tai-paid-level]'), note = () => q(m.host, '[data-tai-paid-level-note]'), on = () => [...m.host.querySelectorAll('[data-tai-paid-level] [role="radio"][aria-checked="true"]')].map(b => b.textContent);
  try {
    assert.equal(paidChoice()!.model, 'gemini-4-hydrogen'); assert.equal(paidChoice()!.level, 'low', 'selected: low'); assert.deepEqual(on(), ['Low']);
    assert.match(level().querySelector('.taui-control-head')!.textContent!, /Low \(for a spoken answer\)/, 'the head says what the start is for');
    assert.match(note().textContent!, /^Starts at low, the quickest for a spoken answer; high is its own default\.$/, `Gemini's words (${note().textContent})`);
    // he picks the record's default: it holds, and the head says so
    await click([...level().querySelectorAll('[role="radio"]')].find(b => b.textContent === 'High'));
    assert.equal(paidChoice()!.level, 'high'); assert.match(level().querySelector('.taui-control-head')!.textContent!, /High \(its default\)/); assert.match(note().textContent!, /Starts at low/, 'the note stays: it says where it starts, not where it is');
    // another Gemini model: low again
    await click(q(m.host, '[data-tai-paid-model="gemini-4-carbon"]')); assert.equal(paidChoice()!.model, 'gemini-4-carbon'); assert.equal(paidChoice()!.level, 'low', 'a model pill starts at its lowest');
    assert.match(note().textContent!, /^Starts at low.*medium is its own default/, 'the note names that record\'s default (Carbon: medium)');
    // Claude: Sonnet 5.6 at low (v6.8.8.13 s2; was 5.5, whose own default is high), in Claude's words
    await click([...m.host.querySelectorAll('[data-tai-paid-provider] [data-segment]')].find(s => s.getAttribute('data-segment') === 'anthropic'));
    assert.equal(paidChoice()!.model, 'claude-sonnet-5-6'); assert.equal(paidChoice()!.level, 'low', 'Sonnet 5.6: low');
    assert.match(note().textContent!, /^Starts at low, the quickest for a spoken answer; medium is its own default\.$/, `Claude's words (${note().textContent})`);
    await click([...level().querySelectorAll('[role="radio"]')].find(b => b.textContent === 'Max')); assert.equal(paidChoice()!.level, 'max', 'his pick holds');
    await click(q(m.host, '[data-tai-paid-model="claude-opus-5-6"]')); assert.equal(paidChoice()!.level, 'low', 'a model pill starts low again (a new model, a new start)');
    assert.match(note().textContent!, /medium is its own default/);
  } finally { await m.unmount(); fresh(); }
});

finishEvidenceSuite('v6887-s5-spoken-level');
