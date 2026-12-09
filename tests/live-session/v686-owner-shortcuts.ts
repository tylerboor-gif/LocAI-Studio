// v6.8.6 Gate D — the owner's shortcuts. Discovery from the "TAI" folder (lane shortcuts are brains, not tools;
// discovered = unapproved; Missing; a rename is a new unapproved shortcut), run by voice/chat through the real run path
// (approval checked again at execution, so an unapproved name is refused even when the UI is bypassed), Ask first,
// ambiguous names, non-text output, a synced iPhone-only failure said plainly and never retried, and the recipe
// fallback chain (Apple Cloud → TAI's local brain). Scripted LocAI Senses transport; $0, no provider.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { withShortcuts, discoverTaiShortcuts, resetOwnerShortcutsForTests, pendingShortcutQuestion } from '../../src/utils/tai/ownerShortcuts';
import { shortcutRequest, matchShortcut } from '../../src/utils/tai/shortcutIntents';
import { loadShortcutPrefs, setShortcutApproval, resetShortcutPrefsForTests, shortcutApproval, setShortcutToolCard } from '../../src/utils/tai/shortcutPrefs';
import { runShortcut, LANE_SHORTCUTS } from '../../src/utils/tai/senses/shortcuts';
import { resetCloudLaneReadinessForTests } from '../../src/utils/tai/brains/cloudLane';
import { CLOUD_PREF_DEFAULTS, type CloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { taiRuntimeVisual, escalationLabel } from '../../src/components/tai/taiModel';
import { newTaiSession, routeChip, type TaiTurnRoute, type TaiAssistantTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { TaiShortcutsPanel } from '../../src/components/TaiShortcutsPanel';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

/* ── scripted LocAI Senses: list and run ── */
let folder: string[] = [], folderMissing = false;
const calls: Array<{ module: string; op: string }> = [];
const ran: Array<{ name: string; input?: string }> = [];
const outputs: Record<string, Record<string, unknown>> = {
  'Morning Brief': { outcome: 'ok', text: 'Good morning. Two sessions today.', outputKind: 'text', outputBytes: 33 },
  'Morning Run': { outcome: 'ok', text: 'Run logged.', outputKind: 'text', outputBytes: 11 },
  'Make QR': { outcome: 'non-text', text: null, outputKind: 'non-text', outputBytes: 2150 },
  'Set Focus (iPhone)': { outcome: 'nonzero-exit', text: null, exitCode: 1, stderr: 'Error: The action “Set Focus” could not run because it is not supported on this Mac.', outputKind: 'empty', outputBytes: 0 },
  'Summarize Clipboard': { outcome: 'ok', text: 'Summary: fixture.', outputKind: 'text', outputBytes: 17 },
};
const ndjson = (lines: unknown[]) => new Response(lines.map(l => JSON.stringify(l)).join('\n') + '\n', { status: 200 });
setNativeTransportForTests((async (_u: string, init?: RequestInit) => {
  const b = JSON.parse(String(init?.body ?? '{}')); calls.push({ module: b.module, op: b.op });
  if (b.op === 'list') return ndjson([{ t: 'result', result: { names: b.args.all ? [...folder, 'Elsewhere'] : folderMissing ? [] : folder, folderMissing, ms: 3 }, receipt: null }]);
  if (b.op === 'run') { ran.push({ name: b.args.name, input: b.args.inputText }); return ndjson([{ t: 'stream', seq: 1, chunk: { type: 'heartbeat', elapsedMs: 1000 } }, { t: 'result', result: { exitCode: 0, ms: 1200, stderr: '', heartbeats: 1, killed: false, ...outputs[b.args.name] }, receipt: null }]); }
  return ndjson([{ t: 'result', result: { cancelled: false }, receipt: null }]);
}) as typeof fetch);

const brainAnswers: string[] = [];
const brain: TaiResponder = { source: 'qwen-local', label: 'qwen', streaming: true, async respond(text, c) { brainAnswers.push(text); const a = `Brain: ${text.slice(0, 60)}`; c.onText?.(a); return a; } };
let prefs: CloudPrefs = { ...CLOUD_PREF_DEFAULTS }, laneMode: 'ok' | 'fail' = 'ok';
const laneRuns: string[] = [];
const lane = { prefs: () => prefs, readinessTtlMs: 0, list: (async () => ({ names: [LANE_SHORTCUTS['apple-cloud']], folderMissing: false, ms: 1 })) as never,
  run: (async (name: string, input: string) => { laneRuns.push(input); if (laneMode === 'fail') { const { ShortcutRunError } = await import('../../src/utils/tai/senses/shortcuts'); throw new ShortcutRunError('empty', 'empty', { name, outcome: 'empty', text: null, exitCode: 0, ms: 1, outputBytes: 0, outputKind: 'empty', stderr: '', heartbeats: 0, killed: false, receipt: null }); }
    return { name, outcome: 'ok', text: '1. Get Clipboard\n2. Summarize\n3. Show Result', exitCode: 0, ms: 9, outputBytes: 40, outputKind: 'text', stderr: '', heartbeats: 0, killed: false, receipt: null }; }) as never };
const tai = withShortcuts(brain, { run: runShortcut, lane });
async function say(text: string, sessionId = 's1') {
  const routes: TaiTurnRoute[] = [], deltas: string[] = []; let merged: TaiTurnRoute = { answeredBy: 'none' };
  const out = await tai.respond(text, { turnIndex: 1, sessionId, onRoute: r => { routes.push(r); merged = { ...merged, ...r }; }, onText: d => deltas.push(d) } as TaiResponderContext);
  return { out, routes, merged };
}
const reset = () => { resetShortcutPrefsForTests(); resetOwnerShortcutsForTests(); resetCloudLaneReadinessForTests(); ran.length = 0; brainAnswers.length = 0; laneRuns.length = 0; prefs = { ...CLOUD_PREF_DEFAULTS }; laneMode = 'ok'; folderMissing = false; };

proves({ claim: ['v686.owner_shortcuts'], id: 'v686.d.phrases', evidence: 'production-behavior', sourceRef: 'shortcutIntents.ts shortcutRequest / matchShortcut' }, () => {
  assert.deepEqual(shortcutRequest('run my Morning Brief shortcut'), { kind: 'run', query: 'Morning Brief', input: null, explicit: true });
  assert.deepEqual(shortcutRequest('Hey TAI, run Morning Brief.'), { kind: 'run', query: 'Morning Brief', input: null, explicit: false });
  assert.deepEqual(shortcutRequest('use Summarize Clipboard on this: the long text'), { kind: 'run', query: 'Summarize Clipboard', input: 'the long text', explicit: true });
  assert.deepEqual(shortcutRequest('check for new shortcuts'), { kind: 'refresh' });
  assert.deepEqual(shortcutRequest('Help me make a shortcut that logs my water'), { kind: 'recipe', goal: 'logs my water' });
  assert.equal(shortcutRequest('what is a shortcut key'), null);
  assert.deepEqual(matchShortcut('morning brief', ['Morning Brief', 'Morning Run']), { match: 'Morning Brief' });
  assert.deepEqual(matchShortcut('morning', ['Morning Brief', 'Morning Run']), { ambiguous: ['Morning Brief', 'Morning Run'] });
  assert.deepEqual(matchShortcut('brief', ['Morning Brief', 'Morning Run']), { match: 'Morning Brief' });
  assert.equal(matchShortcut('a mile', ['Morning Brief']), null);
});

await provesAsync({ claim: ['v686.owner_shortcuts'], id: 'v686.d.discovery_states', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'discoverTaiShortcuts → listTaiShortcuts → recordShortcutListing' }, async () => {
  reset();
  folder = ['TAI Cloud', 'TAI ChatGPT', 'Morning Brief', 'Make QR'];
  let d = await discoverTaiShortcuts();
  assert.deepEqual(d.fresh, ['Morning Brief', 'Make QR'], 'lane shortcuts are brains, not tools');
  assert.ok(loadShortcutPrefs().shortcuts.every(s => s.approval === null && !s.missing), 'discovered = not approved');
  setShortcutApproval('Morning Brief', 'free');
  folder = ['TAI Cloud', 'TAI ChatGPT', 'Morning Brief (new)', 'Make QR'];   // renamed in Shortcuts
  d = await discoverTaiShortcuts();
  assert.deepEqual(d.fresh, ['Morning Brief (new)']); assert.deepEqual(d.missing, ['Morning Brief']);
  assert.equal(shortcutApproval('Morning Brief (new)'), null, 'a rename is a new, unapproved shortcut'); assert.equal(shortcutApproval('Morning Brief'), null, 'Missing never runs');
  folder = ['Morning Brief', 'Make QR'];
  await discoverTaiShortcuts(); assert.equal(shortcutApproval('Morning Brief'), 'free', 'it returns with its approval');
  folderMissing = true; d = await discoverTaiShortcuts(); assert.equal(d.folderMissing, true); assert.equal(loadShortcutPrefs().folderMissing, true);
  folderMissing = false;
  const r = await say('check for new shortcuts'); assert.match(r.out, /in your TAI folder/); assert.deepEqual(ran, []);
});

await provesAsync({ claim: ['v686.shortcut_approval', 'v686.owner_shortcuts'], id: 'v686.d.run_by_chat_free_and_unapproved', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'withShortcuts → runShortcut(owner) → runRefusal → nativeInvoke' }, async () => {
  reset(); folder = ['Morning Brief', 'Summarize Clipboard', 'Make QR', 'Set Focus (iPhone)']; await discoverTaiShortcuts();
  let r = await say('run my Morning Brief shortcut');
  assert.match(r.out, /isn’t approved yet/); assert.deepEqual(ran, [], 'unapproved: nothing runs');
  await assert.rejects(runShortcut('Morning Brief', null, { auth: { kind: 'owner' } }), /not approved/, 'bypassing the UI and the chat path is refused too');
  setShortcutApproval('Summarize Clipboard', 'free', 1_000);
  // v6.8.6.2 (plan §6, PROGRESS R-01): Run freely runs at once for a shortcut whose tool card says what it does; one
  // approved before tool cards has an unknown effect and asks every time (v6862-tool-cards.ts proves that path).
  setShortcutToolCard('Summarize Clipboard', { input: 'text', output: 'text', effect: 'read' });
  // Rewritten in v6.8.8.7 s5 (F8, rule 19): v6.8.6.6 Gate 4b took "Run freely" away (every run asked with its exact input); Ty brought it back
  // (12-08) as his standing consent bounded by the tool card: this shortcut only reads, so it runs at once, without the question.
  // (v6887-s5-run-freely.ts proves what still asks: a send, a delete, no card, an older row, a changed identity.)
  r = await say('use Summarize Clipboard on this: three paragraphs of notes');
  assert.deepEqual(ran, [{ name: 'Summarize Clipboard', input: 'three paragraphs of notes' }], 'it ran at once, with no question'); assert.equal(r.out, 'Summary: fixture.');
  assert.equal(r.merged.cloud?.lane, 'shortcut'); assert.equal(r.merged.cloud?.state, 'answered'); assert.equal(r.merged.cloud?.destination, 'owner-shortcut'); assert.equal(r.merged.cloud?.leftThisMac, null, 'what an owner shortcut does is its own business: unknown, not claimed');
  assert.ok(r.routes.some(x => x.cloud?.state === 'running' && x.cloud.elapsedMs === 1000), 'heartbeats drive the activity treatment');
  assert.match(routeChip(r.merged), /Ran Summarize Clipboard/);
  const s = { ...newTaiSession({ sessionId: 's1', mode: 'qwen-apple', at: 1 }), state: 'responding' as const, activeResponseId: 'r', turns: [{ id: 'a', role: 'assistant', responseId: 'r', source: 'qwen-apple', generatedText: '', heardText: '', heardMs: 0, delivery: 'generated', startedAt: 1, updatedAt: 1, route: r.routes.find(x => x.cloud?.state === 'running' && x.cloud.elapsedMs === 1000) } as TaiAssistantTurnV1] };
  const v = taiRuntimeVisual(s); assert.equal(v.state, 'deliberating'); assert.equal(escalationLabel(v.escalation!), 'Running Summarize Clipboard · 1s');
  ran.length = 0;
  r = await say('run a mile'); assert.deepEqual(ran, []); assert.equal(brainAnswers.at(-1), 'run a mile', 'not about a shortcut: the brain answers');
  r = await say('run my Sing A Song shortcut'); assert.match(r.out, /don’t have an approved shortcut/); assert.deepEqual(ran, []);
});

await provesAsync({ claim: ['v686.shortcut_approval', 'v686.owner_shortcuts'], id: 'v686.d.ask_first_and_ambiguity', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'withShortcuts pending Ask-first question → confirmShortcutRun → runShortcut' }, async () => {
  reset(); folder = ['Morning Brief', 'Morning Run']; await discoverTaiShortcuts();
  setShortcutApproval('Morning Brief', 'ask'); setShortcutApproval('Morning Run', 'free');
  let r = await say('run morning');
  assert.match(r.out, /Which one: Morning Brief, or Morning Run\?/); assert.deepEqual(ran, []);
  r = await say('run my Morning Brief shortcut');
  assert.equal(r.out, 'Run Morning Brief with no input? Say yes, or tap Run.'); assert.deepEqual(ran, []); assert.equal(pendingShortcutQuestion('s1'), 'Morning Brief');
  r = await say('yes', 's2'); assert.deepEqual(ran, [], 'another session cannot confirm');
  r = await say('yes'); assert.deepEqual(ran.map(x => x.name), ['Morning Brief']); assert.equal(r.out, 'Good morning. Two sessions today.');
  r = await say('yes'); assert.equal(ran.length, 1, 'one confirmation, one run');
  await say('run Morning Brief'); r = await say('not now'); assert.match(r.out, /won’t run Morning Brief/); assert.equal(ran.length, 1);
  await say('run Morning Brief'); r = await say('what time is it'); assert.equal(ran.length, 1, 'any other turn drops the question');
  r = await say('yes'); assert.equal(ran.length, 1);
});

await provesAsync({ claim: ['v686.owner_shortcuts', 'v686.synced_shortcuts'], id: 'v686.d.non_text_and_synced_failure', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'withShortcuts describeRun / describeFailure' }, async () => {
  reset(); folder = ['Make QR', 'Set Focus (iPhone)']; await discoverTaiShortcuts();
  setShortcutApproval('Make QR', 'free', 1_000); setShortcutApproval('Set Focus (iPhone)', 'free', 1_000);
  // v6.8.6.2 (PROGRESS R-02): tool cards, so Run freely runs at once (see R-01).
  setShortcutToolCard('Make QR', { input: 'none', output: 'file', effect: 'create' }); setShortcutToolCard('Set Focus (iPhone)', { input: 'none', output: 'nothing', effect: 'create' });
  // v6.8.8.7 s5 (F8): both are creates he lets run freely, so each runs at the first word (no "yes" after it).
  let r = await say('run my Make QR shortcut'); assert.equal(r.out, 'Make QR ran and produced something that isn’t text (2.1 KB).');
  r = await say('run Set Focus');
  assert.match(r.out, /didn’t run on this Mac: “The action “Set Focus” could not run because it is not supported on this Mac\.” It looks like it uses an action that only works on iPhone\./);
  assert.equal(r.merged.cloud?.state, 'failed'); assert.match(r.merged.cloud?.rawError ?? '', /not supported on this Mac/, 'the shortcut’s own error is recorded');
  assert.equal(ran.filter(x => x.name === 'Set Focus (iPhone)').length, 1, 'never retried');
});

await provesAsync({ claim: ['v686.shortcut_recipes'], id: 'v686.d.recipe_fallback_chain', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'withShortcuts recipe → runCloudLane(apple-cloud) → local brain' }, async () => {
  reset();
  let r = await say('help me make a shortcut that summarizes my clipboard');
  assert.equal(laneRuns.length, 1); assert.match(laneRuns[0], /numbered, step-by-step recipe/); assert.match(r.out, /1\. Get Clipboard/); assert.equal(r.merged.recipe, true); assert.equal(r.merged.cloud?.trigger, 'recipe');
  assert.deepEqual(brainAnswers, []);
  reset(); laneMode = 'fail';
  r = await say('help me make a shortcut that summarizes my clipboard');
  assert.equal(laneRuns.length, 1); assert.equal(brainAnswers.length, 1, 'Apple Cloud failed: TAI’s local brain drafts it'); assert.match(brainAnswers[0], /numbered, step-by-step recipe/); assert.equal(r.merged.recipe, true);
  reset(); prefs.appleCloud = false;
  r = await say('help me make a shortcut that summarizes my clipboard');
  assert.equal(laneRuns.length, 0); assert.equal(brainAnswers.length, 1); assert.equal(r.merged.recipe, true);
  assert.deepEqual(ran, [], 'a recipe never runs anything');
});

await provesAsync({ claim: ['v686.owner_shortcuts'], id: 'v686.d.panel', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiShortcutsPanel → Refresh → discoverTaiShortcuts → approval pills → shortcutPrefs; rendering lists nothing' }, async () => {
  reset(); folder = ['TAI Cloud', 'TAI ChatGPT', 'Morning Brief', 'A very long shortcut name that should truncate with its full name reachable'];
  let m!: TestRenderer.ReactTestRenderer;
  try {
    const listed = () => calls.filter(c => c.module === 'shortcuts' && c.op === 'list').length, before = listed();
    await act(async () => { m = TestRenderer.create(React.createElement(TaiShortcutsPanel)); }); await act(async () => { await new Promise(r => setTimeout(r, 20)); });
    assert.equal(listed(), before, 'rendering the rail panel asks LocAI Senses nothing');
    assert.equal(m.root.findByProps({ 'data-tai-shortcuts-folder': 'unknown' }).children.join(''), 'Not checked');
    const refresh = m.root.findAll(n => n.type === 'button' && n.children.join('') === 'Refresh')[0];
    await act(async () => { await refresh.props.onClick(); }); await act(async () => { await new Promise(r => setTimeout(r, 20)); });
    assert.equal(listed(), before + 1);
    const rows = m.root.findAll(n => n.props['data-tai-shortcut'] !== undefined && typeof n.type === 'string');
    assert.deepEqual(rows.map(r => r.props['data-tai-shortcut']), ['Morning Brief', 'A very long shortcut name that should truncate with its full name reachable']);
    assert.deepEqual(m.root.findAll(n => n.props['data-tai-shortcut-brain'] !== undefined && typeof n.type === 'string').map(n => n.props['data-tai-shortcut-brain']), ['apple-cloud', 'macgpt', 'cloud-pro'], 'lanes shown as brains (v6.8.8.7 s2 D1: Cloud Pro is the third)');
    assert.equal(m.root.findByProps({ 'data-tai-shortcuts-folder': 'ready' }).children.join(''), 'TAI folder found');
    assert.equal(rows[0].findAll(n => n.props.className === 'tai-chip' && typeof n.type === 'string')[0].children.join(''), 'Discovered · not approved');
    // v6.8.6.1 Gate D added the reserved "TAI Save to Notes" lane row after the two brains, so the owner's rows start at 3.
    // v6.8.6.2 (PROGRESS R-04) added the reserved verifier "TAI Read Note" after it, so they start at 4.
    const long = m.root.findAll(n => n.props.className === 'tai-shortcut-name' && typeof n.type === 'string')[6];   // v6.8.8.7 s2 (D1): "TAI Cloud Pro" is a third brain row, so the owner's rows start at 5
    assert.equal(long.props.title, 'A very long shortcut name that should truncate with its full name reachable', 'the full name is reachable');
    const ask = rows[0].findAll(n => n.type === 'button' && n.children.join('') === 'Approved · confirm each run')[0];
    await act(async () => ask.props.onClick());
    assert.equal(shortcutApproval('Morning Brief'), 'ask');
    assert.equal(m.root.findByProps({ 'data-tai-shortcut': 'Morning Brief' }).props['data-approval'], 'ask');
  } finally { if (m) await act(async () => m.unmount()); }
});

setNativeTransportForTests(null);
finishEvidenceSuite('v6.8.6 Gate D owner shortcuts — scripted LocAI Senses transport; real Shortcuts behaviour is owner-Mac smoke');
