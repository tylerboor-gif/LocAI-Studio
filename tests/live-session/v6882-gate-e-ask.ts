// v6.8.8.2 Gate E (E2–E4), the "ask" side: router v6 (`save`), "what's waiting?" (the popover opens, her line comes from the
// label, never a claim she did not open it), "Save this" (the typed read, the document, the governed dispatch to a Project,
// Notes or the folder; she says "Saved" only when the dispatcher ran it), and the conversation as Markdown.
// Real modules (the dispatcher included); the models, native layer and file writes are stand-ins. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { ROUTER_VERSION, REQUESTS } from '../../src/utils/tai/router/intents';
import type { TurnRouter } from '../../src/utils/tai/router/router';
import { createHybridBrain, type RouteDecision } from '../../src/utils/tai/brains/hybridBrain';
import { waitingLine, setWaitingLabel, registerWaitingOpener, openWaiting, __resetWaitingForTests } from '../../src/utils/tai/delivery/waiting';
import { saveThis, conversationMarkdown, type SaveAsk, type SaveDeps } from '../../src/utils/tai/save/saveThis';
import { dispatchCapability, resetDispatcherForTests, setDispatchInputsForTests, registerCapabilityExecutor } from '../../src/utils/tai/capabilities/dispatch';
import { loadShortcutPrefs } from '../../src/utils/tai/shortcutPrefs';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnRoute, TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6882.gate_e_ask' as never, evidence: 'production-behavior' as const };

/* ── router v6 ── */
proves({ ...C, id: 'v6882.e.router6_requests_include_save', sourceRef: 'router/intents.ts REQUESTS, ROUTER_VERSION' }, () => {
  assert.equal(ROUTER_VERSION, 10);   // v6.8.8.3 G4 (8); 6B C1: the fresh field's wording (9); 6C K1: trained again (10)
  assert.ok((REQUESTS as readonly string[]).includes('save'));
  assert.ok((REQUESTS as readonly string[]).includes('waiting'), 'waiting is still a request');
});

/* ── E2: her line ── */
proves({ ...C, id: 'v6882.e2.waiting_line_from_the_label_and_whether_it_opened', sourceRef: 'delivery/waiting.ts waitingLine' }, () => {
  assert.equal(waitingLine(null, false), 'Nothing is waiting for you right now.');
  assert.equal(waitingLine(null, true), 'Nothing is waiting for you right now.', 'no label: no claim of opening anything');
  const opened = waitingLine('2 things', true), shown = waitingLine('2 things', false);
  assert.match(opened, /2 things/); assert.match(opened, /opened it/);
  assert.match(shown, /2 things/); assert.doesNotMatch(shown, /opened/i, 'not opened: she does not say she opened it');
});

/* ── hybrid stand-ins (as v6882-after-b.ts) ── */
const apple = (say = 'Apple answered.') => ({ prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [] as string[], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => null, discardReply: () => {},
  respond: async (_t: string, c: TaiResponderContext) => { c.onText?.(say); return say; } });
const deepSeat = (seen: TaiResponderContext[]) => ({ source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {},
  respond: async (_t: string, c: TaiResponderContext) => { seen.push(c); c.onText?.('Deep answer.'); return 'Deep answer.'; } });
const hybridWith = (route: TurnRouter, seen: TaiResponderContext[], save?: ((...a: never[]) => Promise<string>) | null) => createHybridBrain({ qwen: deepSeat(seen) as never, apple: apple() as never, route, hub: null,
  localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, ...(save !== undefined ? { save: save as never } : {}) });
const decision = (extra: Partial<RouteDecision>): RouteDecision => ({ decisionId: 'd1', answer: 'apple', tier: 'apple-model', reason: 'test', intent: 'small-talk', ...extra } as RouteDecision);
async function ask(brain: TaiResponder, text: string, extra: Partial<TaiResponderContext> = {}) {
  await brain.prepare!(new AbortController().signal);
  const routes: TaiTurnRoute[] = [], texts: string[] = [];
  const out = await brain.respond(text, { turnIndex: 1, history: [], currentTurnId: 'u1', sessionId: 's', onRoute: (r: TaiTurnRoute) => routes.push(r), onText: (t: string) => texts.push(t), ...extra } as never);
  return { out, texts, route: Object.assign({}, ...routes) as Record<string, unknown> };
}

await provesAsync({ ...C, id: 'v6882.e2.waiting_opens_the_popover_and_says_the_label', sourceRef: 'hybridBrain.ts request waiting → openWaiting / waitingLine (host status)' }, async () => {
  __resetWaitingForTests();
  let opens = 0; setWaitingLabel('2 things'); const off = registerWaitingOpener(() => { opens++; return true; });
  const seen: TaiResponderContext[] = [];
  const r = await ask(hybridWith(async () => decision({ request: 'waiting' }), seen), "What's waiting for me?");
  assert.equal(opens, 1, 'the popover opened once');
  assert.equal(r.out, waitingLine('2 things', true)); assert.deepEqual(r.texts, [waitingLine('2 things', true)]);
  assert.equal(r.route.answeredBy, 'none'); assert.deepEqual(r.route.host, { kind: 'status', whole: true });
  assert.equal(seen.length, 0, 'no model answered');
  // Nothing on screen can open it: she says where it is and does not claim to have opened it.
  off(); const none = await ask(hybridWith(async () => decision({ request: 'waiting' }), seen), "What's waiting for me?");
  assert.equal(none.out, waitingLine('2 things', false)); assert.doesNotMatch(none.out, /opened/i);
  // A rules-tier decision with request waiting does nothing of the kind.
  const o2 = registerWaitingOpener(() => { opens++; return true; });
  const rules = await ask(hybridWith(async () => decision({ request: 'waiting', tier: 'rules' }), seen), "What's waiting for me?");
  assert.equal(opens, 1, 'a rules-tier decision opens nothing'); assert.notEqual(rules.out, waitingLine('2 things', true)); o2();
  __resetWaitingForTests();
});
await provesAsync({ ...C, id: 'v6882.e2.waiting_with_no_label_says_nothing_is_waiting_and_claims_no_open', sourceRef: 'hybridBrain.ts request waiting; delivery/waiting.ts' }, async () => {
  __resetWaitingForTests();
  let opens = 0; const off = registerWaitingOpener(() => { opens++; return false; });   // the popover has nothing to show
  const r = await ask(hybridWith(async () => decision({ request: 'waiting' }), []), "What's waiting for me?");
  assert.equal(r.out, 'Nothing is waiting for you right now.'); assert.doesNotMatch(r.out, /opened/i);
  assert.equal(r.route.answeredBy, 'none'); assert.equal(openWaiting(), false);
  off(); __resetWaitingForTests(); void opens;
});

/* ── E3: the hybrid calls the save flow ── */
await provesAsync({ ...C, id: 'v6882.e3.request_save_calls_the_save_flow_and_returns_its_line_only_for_apples_decision', sourceRef: 'hybridBrain.ts request save → opts.save ?? saveThis' }, async () => {
  const calls: string[] = [];
  const stub = async (text: string, _c: TaiResponderContext, deps: SaveDeps) => { calls.push(text); assert.equal(typeof deps.write, 'function', 'the deep seat writer is handed over'); return 'Saved “Plan.md” in your TIA project.'; };
  const seen: TaiResponderContext[] = [];
  const r = await ask(hybridWith(async () => decision({ request: 'save' }), seen, stub), 'Save this to my notes project.');
  assert.deepEqual(calls, ['Save this to my notes project.']); assert.equal(r.out, 'Saved “Plan.md” in your TIA project.');
  assert.equal(seen.length, 0, 'no model answered the turn');   // (her route line comes from saveThis itself, below)
  const rules = await ask(hybridWith(async () => decision({ request: 'save', tier: 'rules' }), seen, stub), 'Save this to my notes project.');
  assert.equal(calls.length, 1, 'a rules-tier decision never saves'); assert.notEqual(rules.out, 'Saved “Plan.md” in your TIA project.');
  const off = await ask(hybridWith(async () => decision({ request: 'save' }), seen, null), 'Save this to my notes project.');
  assert.equal(calls.length, 1, 'save: null turns the flow off'); assert.notEqual(off.out, 'Saved “Plan.md” in your TIA project.');
});

/* ── saveThis with injected deps, through the real dispatcher ── */
type Native = Array<{ id: string; kind: 'standing'; armed: boolean; scopes?: string[] }>;
const mod = (id: string, operations: string[]) => ({ id, version: '1', operations, readiness: 'ready', readinessReason: '', permission: 'not-required' });
const inputs = (): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [mod('shortcuts', ['list', 'run'])] } } },
  consent: { capabilities: [{ id: 'save-folder', kind: 'standing', armed: true, scopes: ['/Users/o/Saves'] }] as Native as never[] },
  shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': true, 'TAI ChatGPT': true }, navigator: true });
const fresh = () => { resetDispatcherForTests(); setDispatchInputsForTests(inputs); };
const history = [
  { id: 'u1', role: 'user', text: 'Plan the studio move.', status: 'final' },
  { id: 'a1', role: 'assistant', text: 'Pack the mics first.', generatedText: 'Pack the mics first.', heardText: 'Pack the mics first.', delivery: 'heard' },
  { id: 'u2', role: 'user', text: 'And the cables?', status: 'final' },
  { id: 'a2', role: 'assistant', text: 'Cables go in the blue box and then', generatedText: 'Cables go in the blue box and then the', heardText: 'Cables go in the blue box', delivery: 'interrupted' },
] as unknown as TaiTurnV1[];
const ctx = (extra: Partial<TaiResponderContext> = {}) => { const routes: TaiTurnRoute[] = [], texts: string[] = [];
  return { routes, texts, context: { turnIndex: 3, history, currentTurnId: 'u3', sessionId: 's', onRoute: (r: TaiTurnRoute) => routes.push(r), onText: (t: string) => texts.push(t), ...extra } as unknown as TaiResponderContext }; };
const reads = (a: Partial<SaveAsk>) => async (): Promise<SaveAsk> => ({ what: 'conversation', where: 'project', project: '', ...a });

proves({ ...C, id: 'v6882.e3.conversation_markdown_keeps_what_was_delivered_and_marks_an_interrupted_reply', sourceRef: 'save/saveThis.ts conversationMarkdown' }, () => {
  const md = conversationMarkdown([...history, { id: 'sense-1', role: 'assistant', text: 'internal', generatedText: 'internal', delivery: 'heard' }, { id: 'assist-summary', role: 'assistant', text: 'sum', generatedText: 'sum', delivery: 'heard' }] as unknown as TaiTurnV1[], 'Chat');
  assert.ok(md.startsWith('# Chat\n'));
  assert.match(md, /\*\*Ty:\*\* Plan the studio move\./); assert.match(md, /\*\*TIA:\*\* Pack the mics first\./); assert.match(md, /\*\*Ty:\*\* And the cables\?/);
  assert.match(md, /\*\*TIA:\*\* Cables go in the blue box \[interrupted\]/, 'only what she got to say, and it says so');
  assert.doesNotMatch(md, /and then/, 'the unspoken tail is not kept');
  assert.doesNotMatch(md, /internal|sum\b/, 'sense and summary turns are left out');
});

await provesAsync({ ...C, id: 'v6882.e3.a_conversation_to_a_project_says_the_project_name_after_the_dispatcher_ran', sourceRef: 'save/saveThis.ts → dispatchCapability(minutes.project-save)' }, async () => {
  fresh(); const saved: Array<{ project: string; file: string; text: string }> = [];
  const { context, routes, texts } = ctx();
  const line = await saveThis('Save this conversation to my Studio project.', context, { read: reads({ project: 'Studio' }), write: async () => { throw new Error('a conversation needs no write-up'); },
    toProject: async (project, file, text) => { saved.push({ project, file, text }); return { projectName: 'Studio', fileId: 'f1' }; } });
  assert.equal(saved.length, 1); assert.equal(saved[0]!.project, 'Studio'); assert.match(saved[0]!.file, /\.md$/); assert.match(saved[0]!.text, /Pack the mics first/);
  assert.match(line, /^Saved/); assert.match(line, /Studio/); assert.deepEqual(texts, [line]);
  assert.equal(routes[0]!.answeredBy, 'none'); assert.deepEqual((routes[0] as { host?: unknown }).host, { kind: 'status', whole: true });
});
await provesAsync({ ...C, id: 'v6882.e3.a_write_up_uses_the_deep_seat_and_names_the_document_by_its_title', sourceRef: 'save/saveThis.ts deps.write, documentTitle, fileNameFor' }, async () => {
  fresh(); const prompts: string[] = []; let file = '';
  const line = await saveThis('Save a write-up of what we decided.', ctx().context, { read: reads({ what: 'write-up' }), write: async p => { prompts.push(p); return '# Studio move plan\n- Mics first\n- Cables in the blue box\n'; },
    toProject: async (_p, f) => { file = f; return { projectName: 'TIA', fileId: 'f2' }; } });
  assert.equal(prompts.length, 1); assert.match(prompts[0]!, /Markdown/);
  assert.equal(file, 'Studio move plan.md'); assert.match(line, /Studio move plan\.md/); assert.match(line, /^Saved/);
});
await provesAsync({ ...C, id: 'v6882.e3.an_empty_write_up_saves_nothing_and_says_so', sourceRef: 'save/saveThis.ts (the deep seat wrote nothing)' }, async () => {
  fresh(); let wrote = 0;
  for (const write of [async () => '   ', async () => { throw new Error('model down'); }]) {
    const { context, routes } = ctx();
    const line = await saveThis('Save a write-up.', context, { read: reads({ what: 'write-up' }), write, toProject: async () => { wrote++; return { projectName: 'TIA', fileId: 'x' }; }, toFolder: async () => { wrote++; return { path: '', name: '', folder: '' }; } });
    assert.match(line, /nothing was saved/i); assert.doesNotMatch(line, /^Saved/); assert.equal(routes[0]!.answeredBy, 'none');
  }
  assert.equal(wrote, 0, 'no save was attempted');
  const { context } = ctx({ history: [] }); // an empty conversation
  const empty = await saveThis('Save this.', context, { read: reads({}), write: async () => '', toProject: async () => { wrote++; return { projectName: 'TIA', fileId: 'x' }; } });
  assert.match(empty, /nothing in this conversation/i); assert.equal(wrote, 0);
});
await provesAsync({ ...C, id: 'v6882.e3.notes_and_folder_go_through_their_own_capabilities', sourceRef: 'save/saveThis.ts → minutes.notes-send, files.save-folder' }, async () => {
  fresh(); let notes: { title: string; body: string } | null = null, folder: { name: string; text: string } | null = null;
  const n = await saveThis('Save this to Apple Notes.', ctx().context, { read: reads({ where: 'apple-notes' }), write: async () => '', toNotes: async (title, body) => { notes = { title, body }; return { outcome: 'sent' }; } });
  assert.ok(notes); assert.match(n, /^Saved/); assert.match(n, /Apple Notes/);
  const f = await saveThis('Save this to my folder.', ctx().context, { read: reads({ where: 'folder' }), write: async () => '', toFolder: async (name, text) => { folder = { name, text }; return { path: `/Users/o/Saves/${name}`, name, folder: '/Users/o/Saves' }; } });
  assert.ok(folder); assert.match((folder as { name: string }).name, /\.md$/); assert.match(f, /^Saved/); assert.match(f, /\/Users\/o\/Saves/);
});
await provesAsync({ ...C, id: 'v6882.e3.a_dispatcher_refusal_or_throw_never_says_saved', sourceRef: 'save/saveThis.ts dispatch status ≠ ran → no "Saved"' }, async () => {
  // The turn was cancelled: the dispatcher answers "cancelled" before the writer runs, and she does not say Saved.
  fresh(); const ac = new AbortController(); ac.abort();
  let ran = 0;
  const refused = await saveThis('Save this to my folder.', ctx({ signal: ac.signal }).context, { read: reads({ where: 'folder' }), write: async () => '', toFolder: async () => { ran++; return { path: '/x/a.md', name: 'a.md', folder: '/x' }; } });
  assert.equal(ran, 0, 'the writer never ran'); assert.doesNotMatch(refused, /Saved/); assert.match(refused, /didn't save/i);
  // The write itself throws: nothing is claimed.
  fresh();
  const notesThrew = await saveThis('Save this to Apple Notes.', ctx().context, { read: reads({ where: 'apple-notes' }), write: async () => '', toNotes: async () => { throw new Error('shortcut missing'); } });
  assert.doesNotMatch(notesThrew, /Saved/); assert.match(notesThrew, /didn't save/i);
  const threw = await saveThis('Save this to my folder.', ctx().context, { read: reads({ where: 'folder' }), write: async () => '', toFolder: async () => { throw new Error('The folder you chose is not there any more.'); } });
  assert.doesNotMatch(threw, /Saved/); assert.match(threw, /didn't save/i);
  const projThrew = await saveThis('Save this.', ctx().context, { read: reads({}), write: async () => '', toProject: async () => { throw new Error('no such project'); } });
  assert.doesNotMatch(projThrew, /Saved/); assert.match(projThrew, /didn't save/i);
  // The read of the ask failing falls back to this conversation in the default Project, never to a claim.
  fresh(); let project = '';
  const fb = await saveThis('Save this.', ctx().context, { read: async () => { throw new Error('apple down'); }, write: async () => '', toProject: async p => { project = p; return { projectName: p, fileId: 'f' }; } });
  assert.equal(project, 'TIA'); assert.match(fb, /^Saved/);
  setDispatchInputsForTests(null); void dispatchCapability; void registerCapabilityExecutor;
});

finishEvidenceSuite('v6.8.8.2 Gate E (E2–E4) ask side: router v6 save, what is waiting, Save this');
