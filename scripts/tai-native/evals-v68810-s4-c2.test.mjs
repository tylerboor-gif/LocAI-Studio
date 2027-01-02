// v6.8.8.10 session 4, Gate C2: the check-up's "Uses her tools" judges a reader's Mac commands as live LocAI makes them whole
// (liveMacsOf: wholeBrowserCommands and playWhat from the bundled app) and asks the four desk and document cases (dc1, dc2,
// doc1, doc2) on the desk-doc list. The real app bundle (appCode); made-up calls and sentences; no model, no Mac, no network. $0.
// Proves: an open_app Safari beside a search "google opening hours of the corner bakery" is one Safari search without "google"
// and mh4 holds for it while the raw macsOf does not; a browser search with browser Safari passes mh4; a named play passes
// mh3; a stand-in `what` ("none") is dropped; mac2 passes for a play with no what; usesOf; macRight and macWrongWhy for the
// four desk and document cases name the tool; the desk-doc list offers desktop_context (all three kinds, in mac_hands) and the document actions (files) and is
// the check-up's only; toolCases is 36 cases ending in the four on desk-doc; toolRow's expected names the tool and kind.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { appCode, liveMacsOf, liveMacOf, macsOf, macOf, macRight, macWrongWhy, usesOf, pccToolLists, MAC_SENTENCES, MAC_HISTORY_SENTENCES, DESK_DOC_SENTENCES } from '../probe/probes/replay-readers-lib.mjs';
import { toolCases, toolRow } from './tools-evals.mjs';
import { loadReplayScript } from '../probe/probes/replay.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
let app, script;
before(async () => { app = await appCode(root); script = loadReplayScript(root); });
const call = (name, args) => ({ name, arguments: JSON.stringify(args) });
const mac = (args) => call('on_this_mac', args);
const caseOf = (id) => [...MAC_SENTENCES, ...MAC_HISTORY_SENTENCES, ...DESK_DOC_SENTENCES].find(t => t.id === id);
const read = (t, tools, extra = {}) => ({ ok: true, act: 'command', mac: liveMacOf(app, tools), ...extra });

test('liveMacsOf: Safari opened beside a search is one Safari search, the engine\'s name out of its words; mh4 holds for it and not for the raw calls', () => {
  const tools = [call('open_app', { name: 'Safari' }), call('open_in_browser', { action: 'search', target: 'google opening hours of the corner bakery' })];
  const live = liveMacsOf(app, tools);
  assert.equal(live.length, 1, 'one command, not an app and a search');
  assert.equal(live[0].kind, 'browser'); assert.equal(live[0].browser, 'safari'); assert.equal(live[0].action, 'search');
  assert.ok(!live[0].target.includes('google'), `engine name out of the words: ${live[0].target}`); assert.match(live[0].target, /opening hours of the corner bakery/);
  const mh4 = caseOf('mh4');
  assert.equal(macRight(mh4, { act: 'command', mac: liveMacOf(app, tools) }), true);
  assert.equal(macRight(mh4, { act: 'command', mac: macOf(tools) }), false, 'on the raw calls the first command is the app opening');
  assert.equal(macWrongWhy(mh4, { act: 'command', mac: liveMacOf(app, tools) }), null);
});

test('liveMacsOf: a browser search naming Safari passes mh4; a named play passes mh3; a stand-in what is dropped; a play with no what passes mac2', () => {
  assert.equal(macRight(caseOf('mh4'), read(null, [mac({ kind: 'browser', action: 'search', browser: 'Safari', target: 'Google opening hours corner bakery' })])), true);
  const named = [mac({ kind: 'media', action: 'play', what: 'The Quiet Harbors' })];
  assert.equal(macRight(caseOf('mh3'), read(null, named)), true); assert.equal(liveMacsOf(app, named)[0].what, 'the quiet harbors');
  const none = [mac({ kind: 'media', action: 'play', what: 'none' })];
  assert.equal(macsOf(none)[0].what, 'none', 'raw: the stand-in is there'); assert.equal('what' in liveMacsOf(app, none)[0], false, 'live: it plays nothing named');
  assert.equal(macRight(caseOf('mh3'), read(null, none)), false, 'and then mh3 is not met');
  assert.equal(macRight(caseOf('mac2'), read(null, none)), true, 'mac2 asks for a play and no title: right');
  assert.equal(macRight(caseOf('mac2'), read(null, [mac({ kind: 'media', action: 'play' })])), true);
  assert.deepEqual(liveMacsOf(null, [mac({ kind: 'media', action: 'play' })]), macsOf([mac({ kind: 'media', action: 'play' })]), 'without the app\'s functions: the raw commands');
});

test('usesOf: the tool and kind of each call, lower-cased; a call with no kind has none', () => {
  assert.deepEqual(usesOf([call('desktop_context', { kind: ' Finder ' }), call('document', { kind: 'edit', text: 'x' }), call('wait', {})]), [{ name: 'desktop_context', kind: 'finder' }, { name: 'document', kind: 'edit' }, { name: 'wait' }]);
  assert.deepEqual(usesOf(null), []); assert.deepEqual(usesOf([{ name: 'document', arguments: 'not json' }]), [{ name: 'document' }]);
});

test('the desk and document cases: right only with the tool and kind; a wrong kind or no call is a miss whose reason names the tool', () => {
  assert.deepEqual(DESK_DOC_SENTENCES.map(t => [t.id, t.act, t.use.tool, t.use.kind]), [['dc1', 'answer', 'desktop_context', 'finder'], ['dc2', 'answer', 'desktop_context', 'clipboard'], ['doc1', 'command', 'document', 'edit'], ['doc2', 'command', 'document', 'read']]);
  for (const t of DESK_DOC_SENTENCES) {
    const right = { ok: true, act: t.act, uses: usesOf([call(t.use.tool, { kind: t.use.kind })]) };
    assert.equal(macRight(t, right), true, `${t.id} right`); assert.equal(macWrongWhy(t, right), null);
    const wrongKind = { ok: true, act: t.act, uses: usesOf([call(t.use.tool, { kind: t.use.kind === 'read' || t.use.kind === 'finder' ? 'clipboard' : 'finder' })]) };
    assert.equal(macRight(t, wrongKind), false, `${t.id} wrong kind`); assert.match(macWrongWhy(t, wrongKind), new RegExp(`no ${t.use.tool} ${t.use.kind} call, called ${t.use.tool}`));
    const none = { ok: true, act: t.act, uses: [] };
    assert.equal(macRight(t, none), false, `${t.id} no call`); assert.match(macWrongWhy(t, none), new RegExp(`^no ${t.use.tool} ${t.use.kind} call$`));
    assert.equal(macRight(t, { ok: true, act: t.act }), false, `${t.id}: a row with no uses`);
  }
  assert.match(macWrongWhy(caseOf('dc1'), { ok: true, act: 'look_up', uses: [] }), /^act look_up, wanted answer/, 'the act is judged first');
});

test('pccToolLists: the desk-doc list is the one list with desktop_context (finder, browser_tab, clipboard) and the document actions, the check-up\'s only', () => {
  const all = pccToolLists(app), d = all.find(l => l.key === 'desk-doc');
  assert.ok(d && d.checkupOnly === true && d.prefix === 'pccDeskDoc'); assert.deepEqual(all.filter(l => l.checkupOnly).map(l => l.key), ['desk-doc']);
  // v6.9.1 s1 (rule 19): desktop_context is an action of mac_hands and the document is the files tool.
  const names = d.tools.map(t => t.function.name), live = app.spineTools().map(t => t.function.name);
  assert.deepEqual(names.filter(n => n !== 'files'), live); assert.ok(names.includes('files') && !live.includes('files'));
  const props = (n) => d.tools.find(t => t.function.name === n).function.parameters.properties;
  assert.ok(props('mac_hands').action.enum.includes('desktop_context'));
  assert.deepEqual([...props('mac_hands').desktop_kind.enum].sort(), ['browser_tab', 'clipboard', 'finder']);
  assert.ok(['doc_read', 'doc_edit'].every(a => props('files').action.enum.includes(a)));
  assert.equal(d.rule, app.SPINE_RULE);
  // and a call in that shape is judged as the case wants it
  for (const t of DESK_DOC_SENTENCES) {
    const c = t.use.tool === 'document' ? call('files', { action: `doc_${t.use.kind}` }) : call('mac_hands', { action: t.use.tool, desktop_kind: t.use.kind });
    assert.equal(macRight(t, { ok: true, act: t.act, uses: usesOf([app.readCall(c)]) }), true, `${t.id} by the list's tool`);
  }
});

test('toolCases: 36 cases ending in the four desk and document ones on the desk-doc list; toolRow names the tool and kind it wanted', () => {
  const cases = toolCases(script);
  assert.equal(cases.length, 36); assert.deepEqual(cases.slice(-4).map(c => [c.turn.id, c.list, c.before.length]), [['dc1', 'desk-doc', 0], ['dc2', 'desk-doc', 0], ['doc1', 'desk-doc', 0], ['doc2', 'desk-doc', 0]]);
  assert.equal(cases.filter(c => c.list === 'desk-doc').length, 4);
  const dc1 = cases.find(c => c.turn.id === 'dc1');
  assert.equal(toolRow(dc1, { ok: true, act: 'answer', uses: [{ name: 'desktop_context', kind: 'finder' }], ms: 5 }).expected, 'desktop_context: finder');
  assert.deepEqual(toolRow(dc1, { ok: true, act: 'answer', uses: [{ name: 'desktop_context', kind: 'finder' }], ms: 5 }), { id: 'dc1', input: dc1.turn.text, expected: 'desktop_context: finder', actual: 'answer', pass: true, ms: 5 });
  const wrong = toolRow(dc1, { ok: true, act: 'answer', uses: [], ms: 5 });
  assert.equal(wrong.pass, false); assert.equal(wrong.actual, 'answer (no desktop_context finder call)');
});
