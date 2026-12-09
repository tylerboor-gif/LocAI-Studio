// v6.8.6.2 Gate C — shortcut tool cards. The owner's three answers (and optional description / verify-with) are stored
// with the approval by exact name, become the shortcut's TaiCapability and set its policy: read runs once approved, create
// follows Ask first / Run freely, send and delete ask every time, spend is listed but refused. A shortcut approved before
// tool cards keeps working by owner request, asks every time (unknown effect = send) and is never model-callable. A "file"
// input is a path inside a folder the owner chose. The mounted Shortcuts panel asks the questions. Fixtures; $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { loadShortcutPrefs, recordShortcutListing, resetShortcutPrefsForTests, reloadShortcutPrefsForTests, setShortcutApproval, setShortcutToolCard, shortcutToolCard } from '../../src/utils/tai/shortcutPrefs';
import { resolveTaiCapabilities, type ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { setDispatchInputsForTests, resetDispatcherForTests, dispatchLog } from '../../src/utils/tai/capabilities/dispatch';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { withShortcuts, resetOwnerShortcutsForTests, fileInputProblem } from '../../src/utils/tai/ownerShortcuts';
import { TaiShortcutsPanel } from '../../src/components/TaiShortcutsPanel';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { ShortcutRunResult } from '../../src/utils/tai/senses/shortcuts';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: ['v6862.tool_cards'] };
const inputs = (): ResolverInputs => ({ asOf: 1, native: { apps: { senses: { state: 'ready', modules: [{ id: 'shortcuts', version: '1', operations: ['list', 'run'], readiness: 'ready', readinessReason: '', permission: 'not-required' }] } } },
  consent: { capabilities: [{ id: 'spotlight', kind: 'standing', armed: true, scopes: ['/Users/o/Documents'] }] as never[] }, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS },
  reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': true, 'TAI ChatGPT': true }, navigator: true });
const cap = (name: string) => resolveTaiCapabilities(inputs()).entries.find(e => e.id === `shortcut:${name}`);
const reset = () => { resetShortcutPrefsForTests(); resetOwnerShortcutsForTests(); resetDispatcherForTests(); setDispatchInputsForTests(inputs); };
const ran: Array<{ name: string; input: string | null }> = [];
const result = (name: string): ShortcutRunResult => ({ name, outcome: 'ok', text: `${name} done.`, exitCode: 0, ms: 5, outputBytes: 10, outputKind: 'text', stderr: '', heartbeats: 0, killed: false, receipt: null });
const brain: TaiResponder = { source: 'qwen-local', label: 'stub', async respond(t) { return `Brain: ${t}`; } };
const consent = (async () => ({ capabilities: [{ id: 'spotlight', kind: 'standing', armed: true, scopes: ['/Users/o/Documents'] }], log: [] })) as never;
const tai = withShortcuts(brain, { run: (async (name: string, input: string | null) => { ran.push({ name, input }); return result(name); }) as never, consent });
const say = (text: string) => tai.respond(text, { turnIndex: 1, sessionId: 's1' } as TaiResponderContext);

reset();
proves({ ...C, id: 'v6862.c.card_persistence_and_rename', evidence: 'production-behavior', sourceRef: 'shortcutPrefs.ts setShortcutToolCard / validToolCard (same store, exact name)' }, () => {
  recordShortcutListing(['Summarize Clipboard'], false, 1); setShortcutApproval('Summarize Clipboard', 'free');
  assert.equal(setShortcutToolCard('Summarize Clipboard', { input: 'text', output: 'text', effect: 'read', description: '  Summarizes text you give it.  ' }, 5), true);
  reloadShortcutPrefsForTests();
  assert.deepEqual(shortcutToolCard('Summarize Clipboard'), { input: 'text', output: 'text', effect: 'read', description: 'Summarizes text you give it.', at: 5 }, 'kept in storage with the approval');
  recordShortcutListing(['Summarize Clipboard', 'Other'], false, 6); assert.ok(shortcutToolCard('Summarize Clipboard'), 'a folder listing keeps the card');
  recordShortcutListing(['Summarize Clipboard (2)'], false, 7);
  assert.equal(shortcutToolCard('Summarize Clipboard (2)'), null, 'a rename is new: no card'); assert.equal(loadShortcutPrefs().shortcuts.find(s => s.name === 'Summarize Clipboard (2)')!.approval, null, 'and unapproved');
  assert.equal(setShortcutToolCard('TAI Save to Notes', { input: 'text', output: 'nothing', effect: 'create' }), false, 'a reserved shortcut is never listed, so it never gets a card');
  assert.equal(setShortcutToolCard('Summarize Clipboard', { input: 'text', output: 'text', effect: 'teleport' as never }), false, 'an invalid card is refused');
  globalThis.localStorage.setItem('locai:tai:shortcuts:v1', JSON.stringify({ version: 1, listedAt: 1, folderMissing: false, shortcuts: [{ name: 'X', approval: 'free', firstSeenAt: 1, lastSeenAt: 1, missing: false, card: { input: 'text', output: 'text', effect: 'buy', at: 1 } }] }));
  reloadShortcutPrefsForTests(); assert.equal(shortcutToolCard('X'), null, 'a tampered card in storage is dropped, never trusted');
});

reset();
proves({ ...C, id: 'v6862.c.policy_mapping', evidence: 'production-behavior', sourceRef: 'capabilities/resolve.ts fromShortcut → policy.ts' }, () => {
  const names = ['R', 'Ra', 'Cf', 'Ca', 'S', 'D', 'P', 'L', 'Rf'];
  recordShortcutListing(names, false, 1);
  for (const n of names) setShortcutApproval(n, n.endsWith('a') ? 'ask' : 'free');
  setShortcutToolCard('R', { input: 'text', output: 'text', effect: 'read', description: 'Looks up a word.' });
  setShortcutToolCard('Ra', { input: 'none', output: 'text', effect: 'read' });
  setShortcutToolCard('Cf', { input: 'text', output: 'nothing', effect: 'create' });
  setShortcutToolCard('Ca', { input: 'text', output: 'nothing', effect: 'create' });
  setShortcutToolCard('S', { input: 'text', output: 'nothing', effect: 'send' });
  setShortcutToolCard('D', { input: 'none', output: 'nothing', effect: 'delete' });
  setShortcutToolCard('P', { input: 'none', output: 'nothing', effect: 'spend' });
  setShortcutToolCard('Rf', { input: 'file', output: 'text', effect: 'read', inputFileType: 'PDF' });
  const want: Record<string, [string, boolean]> = { R: ['auto', true], Ra: ['ask', false], Cf: ['free', false], Ca: ['ask', false], S: ['always-ask', false], D: ['always-ask', false], P: ['refused', false], L: ['always-ask', false], Rf: ['auto', false] };
  for (const [n, [policy, callable]] of Object.entries(want)) {
    const c = cap(n)!; assert.equal(c.approval.policy, policy, `${n} policy`); assert.equal(c.modelCallable && c.approval.policy === 'auto', callable, `${n} model-callable`);
  }
  assert.equal(cap('R')!.description, 'Looks up a word.', 'the one line is the model-facing description');
  assert.equal(cap('L')!.effect, 'unknown'); assert.equal(cap('L')!.provenance.version, 'no card');
  assert.deepEqual(cap('Rf')!.inputs, { type: 'file', mime: 'PDF' });
  assert.equal(cap('P')!.cost.basis, 'billed'); assert.match(cap('P')!.approval.source, /later build/);
});

reset();
await provesAsync({ ...C, id: 'v6862.c.unknown_as_send_and_legacy_unchanged', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'withShortcuts → dispatcher (shortcut with no tool card)' }, async () => {
  ran.length = 0;
  // Rewritten in v6.8.8.7 s5 (F8, rule 19): "Run freely" is his standing consent again from this build on (freelyAt); this row is an OLDER one
  // (stored by a build before it, so no freelyAt), which reads as approved and still asks. What a fresh choice does is at the end.
  recordShortcutListing(['Morning Brief'], false, 1); setShortcutApproval('Morning Brief', 'free');
  globalThis.localStorage.setItem('locai:tai:shortcuts:v1', JSON.stringify({ version: 1, listedAt: 1, folderMissing: false, shortcuts: [{ name: 'Morning Brief', approval: 'free', firstSeenAt: 1, lastSeenAt: 1, missing: false }] })); reloadShortcutPrefsForTests();
  assert.equal(await say('run my Morning Brief shortcut'), 'Run Morning Brief with no input? Say yes, or tap Run.', 'it asks, as an older Run freely does (v6.8.6.6 Gate 4b: no standing consent without his choice from this build on)');
  assert.deepEqual(ran, []);
  assert.equal(await say('yes'), 'Morning Brief done.'); assert.equal(ran.length, 1, 'the owner’s yes runs it once');
  assert.equal(await say('run Morning Brief'), 'Run Morning Brief with no input? Say yes, or tap Run.', 'and asks again next time');
  assert.equal(await say('no'), 'Okay, I won’t run Morning Brief.'); assert.equal(ran.length, 1);
  setShortcutToolCard('Morning Brief', { input: 'none', output: 'text', effect: 'read' });
  // Even with a read card, an older Run freely asks: it carries no choice of his from this build on.
  assert.equal(await say('run Morning Brief'), 'Run Morning Brief with no input? Say yes, or tap Run.', 'no standing consent for an older row'); assert.equal(await say('yes'), 'Morning Brief done.'); assert.equal(ran.length, 2);
  assert.ok(dispatchLog().filter(e => e.id === 'shortcut:Morning Brief' && e.status === 'ran').length === 2, 'every run went through the dispatcher');
  // his fresh choice of Run freely, with the read card: it runs at his word, through the dispatcher, with no question; with no card it asks again
  setShortcutApproval('Morning Brief', 'free', 1_000);
  assert.equal(await say('run Morning Brief'), 'Morning Brief done.', 'a fresh Run freely and a read card: no question'); assert.equal(ran.length, 3);
  assert.ok(dispatchLog().filter(e => e.id === 'shortcut:Morning Brief' && e.status === 'ran').length === 3, 'still through the dispatcher');
  setShortcutToolCard('Morning Brief', null); assert.equal(await say('run Morning Brief'), 'Run Morning Brief with no input? Say yes, or tap Run.', 'no tool card: it asks every time, Run freely or not'); assert.equal(await say('no'), 'Okay, I won’t run Morning Brief.'); assert.equal(ran.length, 3);
});

reset();
await provesAsync({ ...C, id: 'v6862.c.spend_listed_but_refused', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'withShortcuts → dispatcher (spend)' }, async () => {
  ran.length = 0;
  recordShortcutListing(['Buy Coffee'], false, 1); setShortcutApproval('Buy Coffee', 'free'); setShortcutToolCard('Buy Coffee', { input: 'none', output: 'nothing', effect: 'spend' });
  assert.match(await say('run Buy Coffee'), /Spending arrives in a later build/, 'refused at once: no question that could only end in a refusal');
  assert.deepEqual(ran, [], 'nothing ran');
  assert.ok(cap('Buy Coffee'), 'still listed');
});

reset();
await provesAsync({ ...C, id: 'v6862.c.file_input_bounds', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'ownerShortcuts.ts fileInputProblem (owner-chosen folders)' }, async () => {
  ran.length = 0;
  assert.equal(await fileInputProblem('/Users/o/Documents/a.pdf', consent), null);
  assert.match((await fileInputProblem('/Users/o/Desktop/a.pdf', consent))!, /not in a folder you chose/);
  assert.match((await fileInputProblem('/Users/o/Documents/../.ssh/id', consent))!, /full path/);
  assert.match((await fileInputProblem('report.pdf', consent))!, /full path/);
  recordShortcutListing(['Read PDF'], false, 1); setShortcutApproval('Read PDF', 'free'); setShortcutToolCard('Read PDF', { input: 'file', output: 'text', effect: 'read' });
  assert.match(await say('use Read PDF on this: /etc/passwd'), /not in a folder you chose/); assert.deepEqual(ran, []);
  // v6.8.8.7 s5 (F8): a read he lets run freely takes a path in his folders at his word (a path outside them was refused above, before any run).
  assert.equal(await say('use Read PDF on this: /Users/o/Documents/a.pdf'), 'Read PDF done.'); assert.deepEqual(ran, [{ name: 'Read PDF', input: '/Users/o/Documents/a.pdf' }]);
  ran.length = 0; setShortcutApproval('Read PDF', 'ask');
  assert.equal(await say('use Read PDF on this: /Users/o/Documents/a.pdf'), 'Run Read PDF with “/Users/o/Documents/a.pdf”? Say yes, or tap Run.', 'on Approved · confirm each run it asks with the exact path'); assert.equal(await say('yes'), 'Read PDF done.'); assert.deepEqual(ran, [{ name: 'Read PDF', input: '/Users/o/Documents/a.pdf' }]);
});

reset();
await provesAsync({ ...C, id: 'v6862.c.panel_questions', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiShortcutsPanel → TaiToolCardEditor → setShortcutToolCard' }, async () => {
  recordShortcutListing(['Old One', 'New One'], false, 1); setShortcutApproval('Old One', 'free');
  const host = document.createElement('div'); document.body.appendChild(host); const root = createRoot(host);
  await act(async () => root.render(<TaiShortcutsPanel />));
  assert.ok(host.querySelector('[data-tai-add-tool-details="Old One"]'), 'a shortcut approved before tool cards shows Add tool details');
  assert.ok(host.querySelector('[data-tai-shortcut-lane="read-note"]'), 'the reserved verifier is listed as reserved');
  // Gate S R1 (UX-02, NOTES-01; PROGRESS R-08, additive): unchecked is "Not checked", never shown as installed; a listing
  // without "TAI Save to Notes" says Missing and offers the recipe (LocAI never builds it); a present one says Installed.
  const reserved = (k: string) => host.querySelector(`[data-tai-shortcut-reserved="${k}"]`)!;
  assert.equal(reserved('notes').getAttribute('data-present'), 'unknown'); assert.match(reserved('notes').textContent!, /Not checked/);
  await act(async () => { recordShortcutListing(['Old One', 'New One'], false, 2, { 'TAI Save to Notes': false, 'TAI Read Note': true, 'TAI Cloud': true, 'TAI ChatGPT': false }); });
  assert.match(reserved('notes').textContent!, /Missing/); assert.ok(reserved('notes').querySelector('[data-tai-shortcut-recipe="notes"]'), 'the recipe is where the minutes card says it is');
  assert.match(reserved('read-note').textContent!, /Installed/); assert.equal(reserved('read-note').querySelector('[data-tai-shortcut-recipe]'), null);
  assert.match(reserved('macgpt').textContent!, /Missing/);
  const row = () => host.querySelector('[data-tai-shortcut="New One"]')!;
  await act(async () => (Array.from(row().querySelectorAll('button')).find(b => b.textContent === 'Approved · confirm each run') as HTMLButtonElement).click());
  assert.ok(row().querySelector('[data-tai-toolcard="New One"]'), 'approving asks the three questions in the row');
  assert.deepEqual(Array.from(row().querySelectorAll('[data-tai-toolcard-q]')).map(q => q.getAttribute('data-tai-toolcard-q')), ['input', 'output', 'effect']);
  const pick = async (q: string, label: string) => act(async () => (Array.from(row().querySelectorAll(`[data-tai-toolcard-q="${q}"] button`)).find(b => b.textContent === label) as HTMLButtonElement).click());
  await pick('input', 'Text'); await pick('output', 'Nothing'); await pick('effect', 'Spends money');
  assert.match(row().querySelector('[data-tai-toolcard-spend]')!.textContent!, /cannot run in this build/, 'the card says spend cannot run, inside the card');
  await pick('effect', 'Sends something to someone');
  await act(async () => (Array.from(row().querySelectorAll('button')).find(b => b.textContent === 'Save tool details') as HTMLButtonElement).click());
  assert.deepEqual({ ...shortcutToolCard('New One'), at: 0 }, { input: 'text', output: 'nothing', effect: 'send', at: 0 });
  assert.equal(row().querySelector('[data-tai-toolcard-effect]')!.textContent, 'Sends');
  assert.equal(host.querySelectorAll('.tai-pill-primary').length, 0, 'no primary left once the card is saved (one at most while editing)');
  await act(async () => root.unmount());
});

setDispatchInputsForTests(null);
finishEvidenceSuite('v6.8.6.2 Gate C — shortcut tool cards · fixtures and mounted panel · $0');
