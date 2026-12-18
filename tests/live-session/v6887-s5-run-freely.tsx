// v6.8.8.7 session 5, Gate F8: "Run freely" restored as his standing consent, bounded by the tool card's effect. Real
// shortcutPrefs.ts (setShortcutApproval, shortcutRunsFreely, recordShortcutListing), senses/shortcuts.ts (runRefusal,
// shortcutsForTools), ownerShortcuts.ts (withShortcuts, runOwnedShortcut, askOrRunShortcut), mac/commands.ts runMacCommands,
// turn/deepTools.ts runDeepTool, the real dispatcher, and the mounted TaiShortcutsPanel; the shortcut runner is a stand-in
// that records what it was given (no Mac, no Shortcuts, no network). Made-up shortcut names; the time his choice was given is
// passed in; nothing reads today's date. $0.
// Proves: a read or create shortcut he lets run freely runs without asking, by chat (withShortcuts), by a Mac command
// (runMacCommands) and by the deep brain's tool; a send, a delete, a spend and one with no card still ask, with the exact
// input, and his yes runs them; an older "free" row (no freelyAt) asks; a changed macOS identity asks; any other choice
// withdraws it; runRefusal enforces it at execution (never a run without his confirmation unless it runs freely, and the
// confirmation is still bound to the exact input); shortcutsForTools reports free only then; the panel offers a third
// "Run freely" pill, says the one line, and reads an older one as approved.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { loadShortcutPrefs, recordShortcutListing, resetShortcutPrefsForTests, reloadShortcutPrefsForTests, setShortcutApproval, setShortcutToolCard, setShortcutSwitch, shortcutRunsFreely, shortcutApproval, SHORTCUT_CHANGE_DETECTABLE } from '../../src/utils/tai/shortcutPrefs';
import { runRefusal, confirmShortcutRun, shortcutsForTools } from '../../src/utils/tai/senses/shortcuts';
import { resolveTaiCapabilities, type ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { setDispatchInputsForTests, resetDispatcherForTests, dispatchLog } from '../../src/utils/tai/capabilities/dispatch';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { withShortcuts, resetOwnerShortcutsForTests, askOrRunShortcut, runOwnedShortcut, pendingShortcutQuestion } from '../../src/utils/tai/ownerShortcuts';
import { runMacCommands, resetMacCommandsForTests, type MacCommand } from '../../src/utils/tai/mac/commands';
import { runDeepTool, type DeepToolCall } from '../../src/utils/tai/turn/deepTools';
import { TaiShortcutsPanel, freelyLine } from '../../src/components/TaiShortcutsPanel';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { ShortcutRunResult } from '../../src/utils/tai/senses/shortcuts';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const AT = 1_000;   // the moment his choice was given (made up; nothing reads the clock)
const inputs = (): ResolverInputs => ({ asOf: 1, native: { apps: { senses: { state: 'ready', modules: [{ id: 'shortcuts', version: '1', operations: ['list', 'run'], readiness: 'ready', readinessReason: '', permission: 'not-required' }] } } },
  consent: { capabilities: [] } as never, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS },
  reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': true, 'TAI ChatGPT': true }, navigator: true });
const reset = () => { resetShortcutPrefsForTests(); resetOwnerShortcutsForTests(); resetMacCommandsForTests(); resetDispatcherForTests(); setDispatchInputsForTests(inputs); ran.length = 0; };
const ran: Array<{ name: string; input: string | null; confirmed: boolean }> = [];
const result = (name: string): ShortcutRunResult => ({ name, outcome: 'ok', text: `${name} done.`, exitCode: 0, ms: 5, outputBytes: 10, outputKind: 'text', stderr: '', heartbeats: 0, killed: false, receipt: null });
const runner = (async (name: string, input: string | null, o: { auth?: { confirmation?: string } }) => { ran.push({ name, input, confirmed: !!o?.auth?.confirmation }); return result(name); }) as never;
const brain: TaiResponder = { source: 'qwen-local', label: 'stub', async respond(t) { return `Brain: ${t}`; } };
const tai = () => withShortcuts(brain, { run: runner });
const say = (t: TaiResponder, text: string, sessionId = 's1') => t.respond(text, { turnIndex: 1, sessionId } as TaiResponderContext);
const ctx = (sessionId = 's1') => { const routes: Array<Record<string, any>> = [], said: string[] = []; return { routes, said, c: { turnIndex: 1, currentTurnId: 't-1', sessionId, onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: (x: string) => { said.push(x); } } as unknown as TaiResponderContext }; };
const card = (effect: 'read' | 'create' | 'send' | 'delete' | 'spend') => ({ input: 'text' as const, output: 'text' as const, effect });
/** A shortcut approved as he chose "Run freely" this build (AT), with a card of this effect or none. */
function approved(name: string, effect: 'read' | 'create' | 'send' | 'delete' | 'spend' | null, id?: string) {
  recordShortcutListing([name], false, 1, undefined, id ? { [name]: id } : {}); setShortcutApproval(name, 'free', AT); if (effect) setShortcutToolCard(name, card(effect));
}
/** An older "Run freely": stored by a build before this one, so it carries no freelyAt. */
function older(name: string, effect: 'read' | 'create' | 'send' | null) {
  const KEY = 'locai:tai:shortcuts:v1', had = globalThis.localStorage.getItem(KEY), doc = had ? JSON.parse(had) : { version: 1, listedAt: 1, folderMissing: false, shortcuts: [] };
  doc.shortcuts = [...doc.shortcuts.filter((x: { name: string }) => x.name !== name), { name, approval: 'free', firstSeenAt: 1, lastSeenAt: 1, missing: false, ...(effect ? { card: { ...card(effect), at: 1 } } : {}) }];
  globalThis.localStorage.setItem(KEY, JSON.stringify(doc)); reloadShortcutPrefsForTests();
}

/* ── the prefs ── */
reset();
proves({ ...C, id: 'v6887.s5.f8.run_freely_is_stored_with_when_and_for_which_identity_and_any_other_choice_withdraws_it', sourceRef: 'shortcutPrefs.ts setShortcutApproval (freelyAt, freelyId), shortcutRunsFreely' }, () => {
  assert.equal(SHORTCUT_CHANGE_DETECTABLE, false, 'macOS still cannot say a shortcut was edited: that is why the card says so');
  recordShortcutListing(['Yurt Lights'], false, 1, undefined, { 'Yurt Lights': 'id-A' }); setShortcutToolCard('Yurt Lights', card('create'));
  assert.equal(shortcutRunsFreely('Yurt Lights'), false, 'not approved: no');
  setShortcutApproval('Yurt Lights', 'ask', AT); assert.equal(shortcutRunsFreely('Yurt Lights'), false, 'Ask first: no');
  setShortcutApproval('Yurt Lights', 'free', AT); const row = () => loadShortcutPrefs().shortcuts.find(s => s.name === 'Yurt Lights')!;
  assert.deepEqual([row().approval, row().freelyAt, row().freelyId], ['free', AT, 'id-A'], 'his choice, when, and the macOS identity it had then'); assert.equal(shortcutRunsFreely('Yurt Lights'), true);
  setShortcutApproval('Yurt Lights', 'ask', AT + 1); assert.deepEqual([row().approval, row().freelyAt, row().freelyId], ['ask', undefined, undefined], 'another choice withdraws it'); assert.equal(shortcutRunsFreely('Yurt Lights'), false);
  setShortcutApproval('Yurt Lights', 'free', AT); setShortcutApproval('Yurt Lights', null, AT + 2); assert.deepEqual([row().approval, row().freelyAt], [null, undefined], 'Not approved withdraws it too'); assert.equal(shortcutRunsFreely('Yurt Lights'), false);
  recordShortcutListing(['No Id'], false, 1); setShortcutApproval('No Id', 'free', AT); assert.equal(loadShortcutPrefs().shortcuts.find(s => s.name === 'No Id')!.freelyId, null, 'a listing with no identity stores none');
  setShortcutToolCard('No Id', card('read')); assert.equal(shortcutRunsFreely('No Id'), true, 'and it still runs freely (null is null)'); assert.equal(shortcutRunsFreely('Nothing Here'), false, 'an unknown name: no');
});

proves({ ...C, id: 'v6887.s5.f8.the_tool_cards_effect_bounds_it_and_an_older_row_a_changed_identity_a_missing_or_switched_off_one_ask', sourceRef: 'shortcutPrefs.ts shortcutRunsFreely; senses/shortcuts.ts shortcutsForTools' }, () => {
  reset();
  for (const [effect, want] of [['read', true], ['create', true], ['send', false], ['delete', false], ['spend', false]] as const) { approved(`Fx ${effect}`, effect); assert.equal(shortcutRunsFreely(`Fx ${effect}`), want, `${effect} + Run freely: ${want ? 'runs freely' : 'still asks'}`); }
  approved('No Card', null); assert.equal(shortcutRunsFreely('No Card'), false, 'no tool card: it asks every time');
  older('Old Free', 'read'); assert.equal(shortcutApproval('Old Free'), 'free', 'an older row is still read as approved'); assert.equal(shortcutRunsFreely('Old Free'), false, 'but with no freelyAt it is no standing consent');
  reset(); approved('Moved', 'read', 'id-A'); assert.equal(shortcutRunsFreely('Moved'), true);
  recordShortcutListing(['Moved'], false, 2, undefined, { Moved: 'id-B' }); assert.equal(shortcutApproval('Moved'), null, 'a different id under the same name is a different shortcut: its approval is cleared'); assert.equal(shortcutRunsFreely('Moved'), false);
  globalThis.localStorage.setItem('locai:tai:shortcuts:v1', JSON.stringify({ version: 1, listedAt: 1, folderMissing: false, shortcuts: [{ name: 'Swapped', approval: 'free', freelyAt: AT, freelyId: 'id-A', id: 'id-B', firstSeenAt: 1, lastSeenAt: 1, missing: false, card: { ...card('read'), at: 1 } }] })); reloadShortcutPrefsForTests();
  assert.equal(shortcutRunsFreely('Swapped'), false, 'a row whose identity is not the one he gave it for asks');
  reset(); approved('Gone', 'read'); recordShortcutListing([], false, 5); assert.equal(shortcutRunsFreely('Gone'), false, 'a missing shortcut never runs');
  reset(); approved('Off', 'read'); setShortcutSwitch('Off', false); assert.equal(shortcutRunsFreely('Off'), false, 'switched off: no');
  reset(); approved('Lights', 'create'); approved('Mailer', 'send'); approved('Plain', null); recordShortcutListing(['Lights', 'Mailer', 'Plain', 'Ask One'], false, 3); setShortcutApproval('Ask One', 'ask', AT);
  assert.deepEqual(shortcutsForTools().map(s => [s.name, s.approval]), [['Lights', 'free'], ['Mailer', 'ask'], ['Plain', 'ask'], ['Ask One', 'ask']], 'free only where it truly runs at his word');
});

/* ── runRefusal at execution ── */
proves({ ...C, id: 'v6887.s5.f8.runRefusal_enforces_it_at_execution', sourceRef: 'senses/shortcuts.ts runRefusal (shortcutRunsFreely), confirmShortcutRun' }, () => {
  reset(); approved('Reads', 'read'); approved('Sends', 'send'); approved('Blank', null); older('Older', 'read'); recordShortcutListing(['Reads', 'Sends', 'Blank', 'Older'], false, 2);
  assert.equal(runRefusal('Reads', { kind: 'owner' }, 10), null, 'it runs freely: no confirmation needed');
  for (const name of ['Sends', 'Blank', 'Older']) assert.match(String(runRefusal(name, { kind: 'owner' }, 10)), /confirm this exact run/, `${name}: asks at execution`);
  const token = confirmShortcutRun('Sends', 10, 'hi'); assert.equal(runRefusal('Sends', { kind: 'owner', confirmation: token }, 11, 'hi'), null, 'his confirmation of this exact run still runs it');
  assert.match(String(runRefusal('Sends', { kind: 'owner', confirmation: confirmShortcutRun('Sends', 10, 'hi') }, 11, 'something else')), /not the input you confirmed/, 'the exact input, still');
  assert.match(String(runRefusal('Sends', { kind: 'owner', confirmation: confirmShortcutRun('Reads', 10, 'hi') }, 11, 'hi')), /confirm this exact run/, 'a confirmation is bound to one name');
  assert.equal(runRefusal('Reads', { kind: 'owner', confirmation: confirmShortcutRun('Reads', 10, 'hi') }, 11, 'something else'), 'That is not the input you confirmed; nothing ran. Confirm the run again with this input.', 'one that runs freely, given a confirmation of another input, is not run on it');
  assert.match(String(runRefusal('Reads', { kind: 'model' } as never, 10)), /\S/, 'a model is never the owner: refused even for one he lets run freely');
  assert.match(String(runRefusal('Nope', { kind: 'owner' }, 10)), /not-approved/, 'an unapproved one is refused');
  assert.match(String(runRefusal('TAI Cloud', { kind: 'owner' }, 10)), /brains, not tools/, 'a lane shortcut is never a tool'); setShortcutApproval('Reads', 'ask', AT); assert.match(String(runRefusal('Reads', { kind: 'owner' }, 10)), /confirm this exact run/, 'withdrawn: it asks again at once');
});

/* ── by chat ── */
await provesAsync({ ...C, id: 'v6887.s5.f8.by_chat_a_read_or_create_runs_without_asking_and_any_other_asks_with_the_exact_input', sourceRef: 'ownerShortcuts.ts withShortcuts (shortcutRunsFreely → runOwned), runOwnedShortcut' }, async () => {
  reset(); approved('Read It', 'read'); approved('Make It', 'create'); approved('Send It', 'send'); approved('Delete It', 'delete'); approved('Plain', null); older('Older', 'read'); approved('Make It', 'create'); recordShortcutListing(['Read It', 'Make It', 'Send It', 'Delete It', 'Plain', 'Older'], false, 2);
  const t = tai();
  assert.equal(await say(t, 'run my Read It shortcut'), 'Read It done.'); assert.deepEqual(ran.at(-1), { name: 'Read It', input: null, confirmed: false }, 'ran with no confirmation'); assert.equal(pendingShortcutQuestion('s1'), null);
  assert.equal(await say(t, 'use Make It on this: three notes'), 'Make It done.'); assert.deepEqual(ran.at(-1), { name: 'Make It', input: 'three notes', confirmed: false }, 'the input goes through as he said it');
  assert.equal(ran.length, 2); assert.ok(dispatchLog().filter(e => e.status === 'ran').length >= 2, 'through the governed dispatcher');
  for (const name of ['Send It', 'Delete It', 'Plain', 'Older']) {
    const before = ran.length;
    assert.equal(await say(t, `use ${name} on this: the exact words`), `Run ${name} with “the exact words”? Say yes, or tap Run.`, `${name}: it asks with the exact input`); assert.equal(ran.length, before, 'nothing ran');
    assert.equal(await say(t, 'yes'), `${name} done.`); assert.deepEqual(ran.at(-1), { name, input: 'the exact words', confirmed: true }, 'his yes ran exactly that, once'); assert.equal(await say(t, 'yes'), 'Brain: yes', 'a second yes runs nothing');
  }
  // withdrawn: the very next ask asks again
  setShortcutApproval('Read It', 'ask', AT); const n = ran.length; assert.match(await say(t, 'run my Read It shortcut'), /^Run Read It with no input\? Say yes/); assert.equal(ran.length, n);
});

/* ── by a Mac command, and by the deep brain's tool ── */
await provesAsync({ ...C, id: 'v6887.s5.f8.by_a_mac_command_and_by_the_deep_brains_tool_it_runs_without_asking_and_the_rest_ask', sourceRef: 'ownerShortcuts.ts askOrRunShortcut; mac/commands.ts runMacCommands (step: r.ran); turn/deepTools.ts runDeepTool run_shortcut' }, async () => {
  reset(); approved('Read It', 'read'); approved('Send It', 'send'); approved('Plain', null); older('Older', 'read'); approved('Read It', 'read'); approved('Send It', 'send'); approved('Plain', null); recordShortcutListing(['Read It', 'Send It', 'Plain', 'Older'], false, 2);
  const deps = { askShortcut: ((name: string, input: string | null, c: TaiResponderContext) => askOrRunShortcut(name, input, c, { run: runner })) as never };
  const sc = (name: string, input: string | null = null): MacCommand => ({ kind: 'shortcut', name, input });
  const a = ctx(), line = await runMacCommands([sc('Read It')], a.c, 'owner-intent', deps);
  assert.equal(line, 'Read It done.'); assert.deepEqual(ran, [{ name: 'Read It', input: null, confirmed: false }], 'it ran at once'); assert.deepEqual(a.said, ['Read It done.'], 'said once, in LocAI\'s one marked line'); assert.deepEqual(bare(a.routes.at(-1)!.macCommand), { kind: 'shortcut', outcome: 'done', by: 'command-read' });
  for (const name of ['Send It', 'Plain', 'Older']) { ran.length = 0; const b = ctx(), asked = await runMacCommands([sc(name, 'hi')], b.c, 'owner-intent', deps); assert.equal(asked, `Run ${name} with “hi”? Say yes, or tap Run.`, `${name} asks`); assert.deepEqual(ran, [], 'and runs nothing'); assert.deepEqual(bare(b.routes.at(-1)!.macCommand), { kind: 'shortcut', outcome: 'asked', by: 'command-read' }); assert.equal(pendingShortcutQuestion('s1'), name, 'on its own Ask-first path'); }
  // a name not in his list is asked about as before (never run)
  ran.length = 0; const unknown = await runMacCommands([sc('Nothing Here')], ctx().c, 'owner-intent', deps); assert.deepEqual(ran, []); assert.ok(unknown.length > 0);
  // a free one then another command: both in order, one line
  ran.length = 0; const c = ctx(); const both = await runMacCommands([sc('Read It'), sc('Read It', 'again')], c.c, 'owner-intent', deps); assert.equal(both, 'Read It done. Read It done.'); assert.deepEqual(ran.map(r => r.input), [null, 'again']); assert.deepEqual(bare(c.routes.at(-1)!.macCommand), { kind: 'shortcut', outcome: 'done', by: 'command-read', then: { kind: 'shortcut', outcome: 'done' } });
  // the deep brain's run_shortcut: the same path
  const seat = { respond: async () => 'seat says' } as unknown as TaiResponder, call = (name: string): DeepToolCall => ({ id: 'c1', name: 'run_shortcut', arguments: JSON.stringify({ name }) });
  const mac = ((cmds: readonly MacCommand[], cx: TaiResponderContext, by: never) => runMacCommands(cmds, cx, by, deps)) as never;
  ran.length = 0; const d = ctx(); assert.equal(await runDeepTool({ text: 'Run it.', words: '', calls: [call('Read It')], context: d.c, seat, deps: { mac } }), 'Read It done.'); assert.deepEqual(ran, [{ name: 'Read It', input: null, confirmed: false }]); assert.equal(d.routes.find(r => r.macCommand)!.macCommand.by, 'deep-brain');
  ran.length = 0; const e = ctx(); assert.match(await runDeepTool({ text: 'Run it.', words: '', calls: [call('Send It')], context: e.c, seat, deps: { mac } }), /^Run Send It with no input\? Say yes/); assert.deepEqual(ran, [], 'one that sends asks, by the deep brain too');
  // runOwnedShortcut at module level: no confirmation given and none needed only when it runs freely; otherwise the runner is refused
  ran.length = 0; const f = ctx(); assert.equal(await runOwnedShortcut('Read It', null, f.c, { run: runner }), 'Read It done.'); assert.deepEqual(f.said, ['Read It done.']);
});

/* ── the panel ── */
reset();
await provesAsync({ ...C, id: 'v6887.s5.f8.the_panel_offers_a_third_pill_says_one_line_and_reads_an_older_one_as_approved', sourceRef: 'components/TaiShortcutsPanel.tsx (pills, chosenFreely, freelyLine)', evidence: ['mounted-ui', 'production-behavior'] }, async () => {
  const lineOf = (effect: 'read' | 'send' | null) => freelyLine({ card: effect ? { ...card(effect), at: 1 } : undefined } as never);
  assert.match(lineOf('read'), /^It runs when you ask, without a question\. /); assert.match(lineOf('send'), /^It sends, deletes or spends, so it still asks every time\. /); assert.match(lineOf(null), /^Until you add its tool details, it still asks every time\. /);
  for (const effect of ['read', 'send', null] as const) assert.match(lineOf(effect), /LocAI cannot see edits to a shortcut: if you change what it does, choose again\.$/, 'and it always says LocAI cannot see edits');
  assert.equal(freelyLine({ card: { ...card('create'), at: 1 } } as never).startsWith('It runs when you ask'), true); for (const effect of ['delete', 'spend'] as const) assert.match(freelyLine({ card: { ...card(effect), at: 1 } } as never), /^It sends, deletes or spends/);
  recordShortcutListing(['Fresh One', 'Older One', 'Plain One'], false, 1); setShortcutApproval('Fresh One', 'free', AT); setShortcutToolCard('Fresh One', card('read')); setShortcutApproval('Plain One', 'ask', AT);
  globalThis.localStorage.setItem('locai:tai:shortcuts:v1', JSON.stringify({ ...JSON.parse(globalThis.localStorage.getItem('locai:tai:shortcuts:v1')!), shortcuts: JSON.parse(globalThis.localStorage.getItem('locai:tai:shortcuts:v1')!).shortcuts.map((s: { name: string }) => s.name === 'Older One' ? { ...s, approval: 'free' } : s) })); reloadShortcutPrefsForTests();
  const host = document.createElement('div'); document.body.appendChild(host); const root = createRoot(host);
  await act(async () => root.render(<TaiShortcutsPanel />));
  const row = (n: string) => host.querySelector(`[data-tai-shortcut="${n}"]`)!, pills = (n: string) => Array.from(row(n).querySelectorAll('[data-tai-shortcut-choice]')) as HTMLButtonElement[];
  assert.deepEqual(pills('Fresh One').map(b => b.textContent), ['Not approved', 'Approved · confirm each run', 'Run freely'], 'three pills, Run freely the third'); assert.deepEqual(pills('Fresh One').map(b => b.getAttribute('data-tai-shortcut-choice')), ['none', 'ask', 'free']);
  assert.deepEqual(pills('Fresh One').map(b => b.getAttribute('aria-checked')), ['false', 'false', 'true'], 'his choice from this build is Run freely'); assert.equal(row('Fresh One').querySelector('.tai-chip')!.textContent, 'Runs freely');
  assert.match(row('Fresh One').querySelector('[data-tai-shortcut-freely="Fresh One"]')!.textContent!, /^It runs when you ask, without a question\./, 'the one line under it, bounded by its card');
  assert.deepEqual(pills('Older One').map(b => b.getAttribute('aria-checked')), ['false', 'true', 'false'], 'an older Run freely reads as approved, confirm each run'); assert.equal(row('Older One').querySelector('.tai-chip')!.textContent, 'Approved · confirm each run'); assert.equal(row('Older One').querySelector('[data-tai-shortcut-freely]'), null, 'and says no line');
  assert.equal(row('Plain One').querySelector('[data-tai-shortcut-freely]'), null, 'Approved · confirm each run says no line');
  // choosing Run freely stores his choice (with when and identity); choosing again one that asks withdraws it
  await act(async () => pills('Older One')[2]!.click());
  assert.equal(shortcutApproval('Older One'), 'free'); assert.ok(Number.isFinite(loadShortcutPrefs().shortcuts.find(s => s.name === 'Older One')!.freelyAt), 'the choice carries when he gave it'); assert.ok(row('Older One').querySelector('[data-tai-shortcut-freely="Older One"]'), 'its line appears');
  assert.match(row('Older One').querySelector('[data-tai-shortcut-freely]')!.textContent!, /^Until you add its tool details, it still asks every time\./, 'with no card the line says it still asks');
  await act(async () => pills('Older One')[1]!.click()); assert.equal(shortcutRunsFreely('Older One'), false); assert.equal(row('Older One').querySelector('[data-tai-shortcut-freely]'), null, 'the line goes with the choice');
  assert.deepEqual(pills('Older One').map(b => b.getAttribute('aria-checked')), ['false', 'true', 'false']);
  await act(async () => root.unmount());
});

setDispatchInputsForTests(null);
finishEvidenceSuite('v6887-s5-run-freely');

// v6.8.8.8 s4 (X1): the turn record now also carries `steps`; these older proofs compare the fields they always did.
function bare(m: unknown) { const { steps: _steps, ms: _ms, ...rest } = m as Record<string, unknown>; return rest; }   // v6.8.8.9 s6 (H6): the turn's time (ms) is a number, not a promise
