// v6.8.8.11 session 3, Gate C: the deep-first audit. Deep brain first applies when the brain a turn comes to, or the one it hands a turn on to,
// can use her tools now; nothing else decides it.
// Real here: host.ts deepFirstReadyOf and paidAnswersOf (the whole matrix); createTaiController's own deepFirstReady closure, reached by a typed
// turn in a 'qwen-apple' conversation; createHybridBrain, createDeepSeat, the real createQwenResponder for the model on this Mac and for Cloud
// Pro, the host's own tool list (teacher/seat.ts toolsFor), senses/deskSense.ts DeskSense, createQwenConductor, brains/pccAccount.ts.
// Stand-ins: LocAI Voice (support/launcherSpeechStandIn), the launcher's local, private-cloud and account routes, the "TAI Cloud Pro"
// shortcut, Apple, the router, the Hub. Apple's helper routes are absent in the host conversations (404), so Apple on device is never ready
// there. Made-up words. No network, no model, no date. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { speechStandIn } from '../support/launcherSpeechStandIn';
// v6.9.1 s1 (rule 19): her tools go by the one list (web {search}, files {doc_…}), so they are asked for by operation.
import { offersOperation } from '../../src/utils/tai/turn/spine';
import { createTaiController, deepFirstReadyOf, paidAnswersOf } from '../../src/utils/tai/host';
import { teacherSeat } from '../../src/utils/tai/teacher/seat';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createDeepSeat, saveDeepBrain, CLOUD_PRO_BRIDGE_LINE, CLOUD_PRO_HANDOFF_TOKEN } from '../../src/utils/tai/brains/deepSeat';
import { saveDeepFallback, type DeepFallback } from '../../src/utils/tai/brains/deepChoice';
import { createQwenResponder, PCC_IDENTITY } from '../../src/utils/tai/qwenResponder';
import { createQwenConductor } from '../../src/utils/tai/qwenConductor';
import { CLOUD_PRO_IDENTITY } from '../../src/utils/tai/brains/cloudPro';
import { setQwenTools } from '../../src/utils/tai/brains/localSeat';
import { taiPrefGet, taiPrefSet } from '../../src/utils/tai/prefsStore';
import { setPaidChoice, resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { paidReadiness, setPaidKeysForTests, resetPaidBrainForTests, paidModelOf, PAID_DEFAULT_MODEL } from '../../src/utils/tai/brains/paidBrain';
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
import { readPccAccount, setPccAccountTransportForTests, invalidatePccAccount, PCC_ACCOUNT_TTL_MS } from '../../src/utils/tai/brains/pccAccount';
import { setCapabilitySwitch, setShortcutSwitch, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import { GOVERNOR_ADVICE_ID, governorAdviceOn } from '../../src/utils/tai/capabilities/governorAdvice';
import { DESKTOP_CAPABILITY_IDS } from '../../src/utils/tai/senses/desktopBridge';
import { DeskSense, setDeskSeeAllowed } from '../../src/utils/tai/senses/deskSense';
import { fileSearchRequest, aboutOpenDocument } from '../../src/utils/tai/senses/spotlight';
import { getPendingApprovals } from '../../src/utils/toolApproval';
import type { HubFact } from '../../src/utils/tai/controls/seam';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };

/* ───────── the launcher, as far as these turns ask it ───────── */
type Body = { requestId: string; messages: Array<{ role: string; content: string }>; tools?: Array<{ function: { name: string } }> };
const LOCAL_ID = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', configSha256: 'a'.repeat(64), contextTokens: 16384, fixture: false };
const voice = speechStandIn();
const launch = { asked: [] as string[], local: [] as Body[], pcc: [] as Body[], account: null as unknown };
const ndjson = (requestId: string, identity: unknown, text = 'Fine.') => new Response([{ type: 'started', identity }, { type: 'text', text }, { type: 'completed' }].map(p => JSON.stringify({ requestId, ...p })).join('\n') + '\n', { status: 200 });
const launcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const path = String(input).replace(/^\/launcher/, '');
  const spoken = voice.handle(path, init); if (spoken) return spoken;
  launch.asked.push(path);
  if (path === '/tai/local/status') return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: LOCAL_ID } });
  if (path === '/tai/local/generate') { const b = JSON.parse(String(init!.body)) as Body; launch.local.push(b); return ndjson(b.requestId, LOCAL_ID); }
  if (path.startsWith('/tai/local/')) return Response.json({ ok: true, remembered: true });
  if (path === '/tai/pcc/status') return Response.json({ state: 'ready', pccCheck: { available: true } });
  if (path === '/tai/pcc/account') return launch.account ? Response.json(launch.account) : new Response('{}', { status: 404 });
  if (path === '/tai/pcc/generate') { const b = JSON.parse(String(init!.body)) as Body;
    // a closed Terminal window is met when the private cloud is tried: its route refuses, as the service does
    if ((launch.account as { down?: unknown } | null)?.down) return new Response(JSON.stringify({ error: 'fm serve: not available in this context', code: 'not-in-this-context' }), { status: 503 });
    launch.pcc.push(b); return ndjson(b.requestId, PCC_IDENTITY); }
  return new Response('{}', { status: 404 });
}) as typeof fetch;
globalThis.fetch = launcher;

const WELL = { routes: { pcc: {}, 'cloud-pro': {} } };
const LIMITED = { routes: { pcc: { limited: { since: 1, lastAt: 1, until: 4_102_444_800_000, refusals: 1 } }, 'cloud-pro': {} } };
const DOWN = { routes: { pcc: {}, 'cloud-pro': {} }, down: { why: 'not-in-this-context', at: 1, reopening: true, line: 'Its window is reopening.' } };
const fresh = () => { localStorage.clear(); resetPaidBrainForTests(); resetPaidChoiceForTests(); resetShortcutPrefsForTests(); setPaidKeysForTests(null); saveDeepBrain('pcc'); invalidatePccAccount(); launch.asked.length = 0; launch.local.length = 0; launch.pcc.length = 0; launch.account = WELL; };
const namesOf = (b: Body) => (b.tools ?? []).map(t => t.function.name);

/* ───────── the whole matrix ───────── */
const PAID = { 'not-chosen': { chosen: false, r: { ready: false, why: 'not-chosen' } }, ready: { chosen: true, r: { ready: true } }, 'no-key': { chosen: true, r: { ready: false, why: 'no-key' } }, 'switch-off': { chosen: true, r: { ready: false, why: 'switch-off' } } } as const;
const ACCOUNT = { well: WELL, limited: LIMITED, down: DOWN, unread: null } as const;
/** What the chart can do with her tools for a turn, in the order he set it. */
function toolsReachable(s: { blocked: boolean; paid: keyof typeof PAID; setting: 'pcc' | 'qwen'; account: keyof typeof ACCOUNT; tools: boolean; ready: boolean; localFirst: boolean; understudy: boolean }): boolean {
  const onThisMac = s.tools && s.ready;
  if (s.localFirst) return onThisMac;                             // "Qwen first": the turn is hers, whatever else is chosen
  if (s.paid === 'ready' && !s.blocked) return true;              // the paid brain has her tools
  if (s.setting === 'qwen') return onThisMac;                     // the next brain is the model on this Mac
  if (!s.blocked && s.account === 'well') return true;            // the private cloud has them
  return s.understudy && onThisMac;                               // it cannot answer: only a model on this Mac next in line has them
}

proves({ ...C, id: 'v68811.s3.c.the_rule_over_every_combination_is_whether_the_brain_a_turn_reaches_can_use_her_tools', sourceRef: 'host.ts deepFirstReadyOf, paidAnswersOf' }, () => {
  const B = [false, true] as const; let rows = 0, yes = 0; const wrong: string[] = [];
  for (const blocked of B) for (const paid of Object.keys(PAID) as Array<keyof typeof PAID>) for (const setting of ['pcc', 'qwen'] as const) for (const account of Object.keys(ACCOUNT) as Array<keyof typeof ACCOUNT>)
    for (const tools of B) for (const ready of B) for (const localFirst of B) for (const understudy of B) {
      const s = { blocked, paid, setting, account, tools, ready, localFirst, understudy }, p = PAID[paid];
      const got = deepFirstReadyOf({ blocked, paidChosen: paidAnswersOf(p.chosen, p.r), paidReady: p.r.ready, deepSetting: setting, account: ACCOUNT[account] as never, localTools: tools, localReady: ready, localFirst, localUnderstudy: understudy });
      rows++; if (got) yes++;
      if (got !== toolsReachable(s)) wrong.push(`${JSON.stringify(s)} -> ${got}`);
    }
  assert.equal(rows, 2 * 4 * 2 * 4 * 2 * 2 * 2 * 2); assert.deepEqual(wrong.slice(0, 5), [], `${wrong.length} rows differ`); assert.ok(yes > 0 && yes < rows);
});

proves({ ...C, id: 'v68811.s3.c.a_paid_card_is_judged_as_the_one_that_answers_only_when_it_can', sourceRef: 'host.ts paidAnswersOf' }, () => {
  assert.deepEqual(Object.values(PAID).map(p => paidAnswersOf(p.chosen, p.r)), [false, true, false, false]);
  assert.equal(paidAnswersOf(false, { ready: true }), false);
});

/* ───────── the host's own closure, through a typed turn ───────── */
/** One typed turn in a real 'qwen-apple' conversation: what the turn's record says it did. */
async function hostTurn(setup: () => void) {
  fresh(); setup();
  const c = createTaiController({});
  try {
    await c.start('qwen-apple', { capture: false });
    const out = await c.submitTyped('Why is my made-up mix muddy in the low mids?');
    assert.equal(out.outcome, 'accepted', JSON.stringify(out)); if (out.outcome === 'accepted') await out.done;
    const her = [...c.getSnapshot().turns].reverse().find(t => t.role === 'assistant') as { route?: Record<string, any> } | undefined;
    assert.ok(her?.route, `a reply with a route: ${JSON.stringify(c.getSnapshot().error)}`);
    return { deepFirst: her.route.turnArrangement === 'deep-first', route: her.route, local: [...launch.local], pcc: [...launch.pcc], asked: [...launch.asked] };
  } finally { await c.stop(); }
}
const choosePaidCard = (key: boolean) => { setPaidBrainAllowed(true); setPaidKeysForTests(() => (key ? 'made-up-key' : '')); const m = paidModelOf(PAID_DEFAULT_MODEL)!; setPaidChoice({ model: m.id, level: m.defaultLevel, maxOutput: 2048 }); };
const understudyRow = (tools: boolean, account: unknown) => () => { launch.account = account; saveDeepFallback('cloud-pro-qwen'); if (tools) setQwenTools(true); };

await provesAsync({ ...C, id: 'v68811.s3.c.the_hosts_closure_goes_deep_first_with_the_private_cloud_well_and_with_the_local_model_next_in_line', sourceRef: 'host.ts createTaiController deepFirstReady; hybridBrain.ts respond (deep-first)' }, async () => {
  const well = await hostTurn(() => {});
  assert.equal(well.deepFirst, true); assert.equal(well.pcc.length, 1); assert.ok(offersOperation(well.pcc[0]!.tools, 'look_up'), namesOf(well.pcc[0]!).join());
  for (const [name, account] of [['limited', LIMITED], ['window closed', DOWN]] as const) {
    const next = await hostTurn(understudyRow(true, account));
    assert.equal(next.deepFirst, true, `${name}, the local model next with her tools`); assert.ok(next.local.length >= 1); assert.ok(offersOperation(next.local.at(-1)!.tools, 'look_up'), `${name}: with her tools`);
    const off = await hostTurn(understudyRow(false, account));
    assert.equal(off.deepFirst, false, `${name}, her tools off`);
    const asks = await hostTurn(() => { launch.account = account; saveDeepFallback('cloud-pro-ask'); setQwenTools(true); });
    assert.equal(asks.deepFirst, false, `${name}, the chart ends at asking him`);
  }
});

await provesAsync({ ...C, id: 'v68811.s3.c.the_hosts_closure_judges_the_next_brain_for_a_paid_card_with_no_key', sourceRef: 'host.ts createTaiController deepFirstReady (paidAnswersOf)' }, async () => {
  const noKey = await hostTurn(() => choosePaidCard(false));
  assert.equal(noKey.deepFirst, true, 'no key: the private cloud is next'); assert.equal(noKey.pcc.length, 1);
  const noKeyLimited = await hostTurn(() => { choosePaidCard(false); launch.account = LIMITED; });
  assert.equal(noKeyLimited.deepFirst, false, 'and is judged as it is');
});

// v6.8.8.11 s5 (Gate B, rule 19): the Local brain switch is gone, so the host's policy is Automatic whatever an older build saved.
await provesAsync({ ...C, id: 'v68811.s5.gb.a_saved_apple_first_or_qwen_first_never_changes_the_policy_the_host_builds', sourceRef: 'host.ts createTaiController localBrain, deepFirstReady (localFirst); utils/tai/localBrain.ts' }, async () => {
  for (const saved of ['apple-first', 'qwen-first'] as const) {
    const t = await hostTurn(() => { taiPrefSet('locai:tai:local-brain:v1', saved); setQwenTools(true); });
    assert.equal(t.deepFirst, true, `${saved}: deep brain first, as with nothing saved`); assert.equal(t.pcc.length, 1, `${saved}: the private cloud answers`); assert.equal(t.local.length, 0, `${saved}: not the local model`);
    assert.doesNotMatch(JSON.stringify(t.route), /your setting/, saved);
    assert.equal(taiPrefGet('locai:tai:local-brain:v1'), saved, 'the saved value is left in place');
  }
});

await provesAsync({ ...C, id: 'v68811.s3.c.the_desktop_governor_shortcut_and_web_switches_never_change_the_path', sourceRef: 'host.ts createTaiController deepFirstReady' }, async () => {
  const ids = [...DESKTOP_CAPABILITY_IDS, GOVERNOR_ADVICE_ID, 'web.search', 'web.fetch', 'browser.open', 'mac.browser.open'];
  for (const on of [true, false]) {
    const flip = () => { for (const id of ids) setCapabilitySwitch(id, on); setShortcutSwitch('Made-up scene', on); assert.equal(governorAdviceOn(), on); };
    assert.equal((await hostTurn(flip)).deepFirst, true, `switches ${on}: the private cloud`);
    assert.equal((await hostTurn(() => { flip(); saveDeepBrain('qwen'); setQwenTools(true); })).deepFirst, true, `switches ${on}: the local model with her tools`);
    assert.equal((await hostTurn(() => { flip(); saveDeepBrain('qwen'); })).deepFirst, false, `switches ${on}: her tools off`);
  }
});

/* ───────── the hybrid brain and the deep seat ───────── */
interface Rig { seat?: DeepFallback; preference?: 'qwen-first'; limited?: boolean; apple?: 'down'; desk?: DeskSense; hub?: HubFact; ready?: () => boolean; proSays?: string }
async function hybrid(o: Rig = {}) {
  const seen = { decide: 0, apple: 0, read: 0, pccStub: 0, pro: [] as Body[], local: launch.local };
  const qwen = createQwenResponder({ fetchImpl: launcher, pollMs: 1 });
  const cloudPro = createQwenResponder({ fetchImpl: launcher, transport: 'cloud-pro', pollMs: 1, cloudPro: { readiness: async () => ({ ready: true }) as never,
    generate: async body => { seen.pro.push(body as Body); return ndjson(body.requestId, CLOUD_PRO_IDENTITY, o.proSays ?? 'Cloud Pro answers.'); } } });
  const pccFake = createQwenResponder({ fetchImpl: launcher, transport: 'pcc', pollMs: 1 });
  createTaiController({});   // the host's own tool list, handed out through teacher/seat.ts
  const seat = createDeepSeat({ pcc: pccFake, qwen, cloudPro, preference: () => o.preference ?? 'automatic', fallback: () => o.seat ?? 'cloud-pro-ask', limit: async () => (o.limited ? 4_102_444_800_000 : null), cloudAllowed: () => true, offer: () => {},
    toolList: (c, brain) => teacherSeat()!.toolsFor(c, brain), idleStopMs: 3_600_000 });
  const apple = { prepare: async () => { if (o.apple === 'down') throw new Error('Apple Intelligence is off.'); }, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => ['spotlight_search'], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {},
    respond: async (_t: string, c: TaiResponderContext) => { seen.apple++; c.onText?.('Apple answers.'); return 'Apple answers.'; } };
  const hub = o.hub ? { fact: () => o.hub!, mine: () => true, run: async () => 'The Hub has it.' } : undefined;
  const brain = createHybridBrain({ qwen: seat as never, apple: apple as never, ...(o.desk ? { desk: o.desk } : {}), ...(hub ? { hub: hub as never } : {}),
    route: async () => { seen.decide++; return { decisionId: 'd', answer: 'qwen', tier: 'apple-model', reason: 'test' }; },
    localBrain: () => ({ preference: 'automatic', windowBasis: 'runtime-reported' }) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0,
    commandFirst: (async () => { seen.read++; return null; }) as never, deepFirstReady: async () => (o.ready ?? (() => true))() } as never) as unknown as TaiResponder & { prepare(s: AbortSignal): Promise<void>; close(): Promise<void> };
  await brain.prepare(new AbortController().signal);
  let n = 0;
  return { seen, seat,
    async turn(text: string, extra: Record<string, unknown> = {}) {
      n++; const routes: Array<Record<string, any>> = [], said: string[] = [];
      const out = await brain.respond(text, { turnIndex: n, history: [], currentTurnId: `t-${n}`, sessionId: 'audit', origin: 'typed', signal: new AbortController().signal,
        onRoute: (r: Record<string, unknown>) => { routes.push(r); }, onText: (t: string) => said.push(t), onReceipt: () => {}, ...extra } as unknown as TaiResponderContext);
      return { out, routes, deepFirst: routes.some(r => r.turnArrangement === 'deep-first') };
    },
    close: () => brain.close() };
}
const ASK = 'Why is my made-up mix muddy in the low mids?';
const bridged = (b: Body) => JSON.stringify(b.messages).includes(CLOUD_PRO_BRIDGE_LINE);
const last = (bodies: Body[]) => bodies.at(-1)!;

await provesAsync({ ...C, id: 'v68811.s3.c.hub_jobs_on_or_off_leave_a_plain_turn_deep_first', sourceRef: 'hybridBrain.ts hubOwnsDeepTurn' }, async () => {
  for (const jobs of [false, true]) for (const seatChoice of ['pcc', 'qwen'] as const) {
    fresh(); saveDeepBrain(seatChoice); setQwenTools(true);
    const h = await hybrid({ hub: { fact: 'Ty also has the Hub.', jobs, listed: [], inPlay: true } });
    assert.equal((await h.turn(ASK)).deepFirst, true, `${seatChoice}, jobs ${jobs}`); assert.equal(h.seen.decide, 0);
    await h.close();
  }
});

await provesAsync({ ...C, id: 'v68811.s3.c.the_desk_takes_the_on_device_decision_only_while_the_desk_lab_runs', sourceRef: 'hybridBrain.ts respond (deskFact); senses/deskSense.ts fact' }, async () => {
  for (const running of [false, true]) {
    fresh(); setDeskSeeAllowed(true);
    const desk = new DeskSense(() => 1, () => true); if (running) desk.setLive(true, async () => false); else desk.setLive(false);
    const h = await hybrid({ desk }); const t = await h.turn(ASK);
    assert.equal(t.deepFirst, !running, `running ${running}`); assert.equal(h.seen.decide > 0, running);
    await h.close();
  }
});

await provesAsync({ ...C, evidence: 'provider-request-shape', id: 'v68811.s3.c.qwen_first_with_the_private_cloud_in_the_seat_answers_with_her_tools', sourceRef: 'deepSeat.ts askQwen (localTools)' }, async () => {
  fresh(); setQwenTools(true);
  const h = await hybrid({ preference: 'qwen-first' }); const t = await h.turn(ASK);
  assert.equal(t.deepFirst, true); assert.equal(h.seen.local.length, 1); assert.ok(offersOperation(last(h.seen.local).tools, 'look_up'), namesOf(last(h.seen.local)).join());
  assert.equal(h.seen.pro.length + launch.pcc.length, 0);
  await h.close();
});

for (const [name, rigged] of [['at its limit', { limited: true }], ['with its window closed', { window: true }]] as const) {
  await provesAsync({ ...C, evidence: 'provider-request-shape', id: `v68811.s3.c.with_the_private_cloud_${name.replace(/ /g, '_')}_cloud_pro_is_asked_with_the_bridge_line_and_hands_her_what_needs_a_tool`, sourceRef: 'deepSeat.ts whenPccCannot (toolsNext, cloudProFirst, askQwen)' }, async () => {
    fresh(); setQwenTools(true);
    const closed = 'window' in rigged;
    if (closed) launch.account = DOWN;
    const run = async (proSays?: string) => { launch.local.length = 0; return hybrid({ seat: 'cloud-pro-qwen', limited: !closed, proSays }); };
    {
      const plain = await run(); const a = await plain.turn(ASK);
      assert.equal(a.deepFirst, true); assert.equal(plain.seen.pro.length, 1); assert.ok(bridged(last(plain.seen.pro)), 'the hand-off line is in Cloud Pro\'s request');
      assert.ok(a.out.endsWith('Cloud Pro answers.'), a.out); assert.equal(plain.seen.local.length, 0); await plain.close();

      const hands = await run(CLOUD_PRO_HANDOFF_TOKEN); const b = await hands.turn(ASK);
      assert.equal(hands.seen.pro.length, 1); assert.equal(hands.seen.local.length, 1, 'the same turn goes to the model on this Mac'); assert.ok(offersOperation(last(hands.seen.local).tools, 'look_up'), 'with her tools');
      assert.ok(!b.out.includes(CLOUD_PRO_HANDOFF_TOKEN), 'the token is never said');
      assert.ok(b.routes.some(r => r.cloudProTurn?.by === 'understudy' && r.cloudProTurn.handOff === true && r.cloudProTurn.tool === true), JSON.stringify(b.routes.map(r => r.cloudProTurn).filter(Boolean)));
      await hands.close();

      for (const known of [{ tried: 'LocAI tried made-up and found no match.' }, { actExpected: 'in_app' }]) {
        const h = await run(); launch.local.length = 0;
        await h.seat.respond(ASK, { turnIndex: 1, currentTurnId: `k-${JSON.stringify(known)}`, sessionId: 'audit', origin: 'typed', signal: new AbortController().signal, onText: () => {}, onRoute: () => {}, ...known } as unknown as TaiResponderContext);
        assert.equal(h.seen.pro.length, 0, `${Object.keys(known)[0]}: Cloud Pro is not asked`); assert.ok(h.seen.local.length >= 1); assert.ok(offersOperation(h.seen.local[0]!.tools, 'look_up'));
        await h.close();
      }

      setQwenTools(false);
      const off = await run(); const c = await off.turn(ASK);
      assert.equal(off.seen.pro.length, 1); assert.ok(!bridged(last(off.seen.pro)), 'her tools off: no hand-off line'); assert.ok(c.out.endsWith('Cloud Pro answers.')); await off.close();
      assert.equal(deepFirstReadyOf({ blocked: false, paidChosen: false, paidReady: false, deepSetting: 'pcc', account: (closed ? DOWN : LIMITED) as never, localTools: false, localReady: true, localUnderstudy: true }), false, 'and the path is split');
    }
  });
}

await provesAsync({ ...C, id: 'v68811.s3.c.apple_not_ready_still_goes_deep_first_and_no_command_read_is_asked', sourceRef: 'hybridBrain.ts respond (unowned; appleReady)' }, async () => {
  for (const apple of [undefined, 'down'] as const) {
    fresh();
    const h = await hybrid(apple ? { apple } : {}); const t = await h.turn(ASK);
    assert.equal(t.deepFirst, true, apple ?? 'ready'); assert.equal(h.seen.read, apple ? 0 : 1, 'the command read is Apple\'s'); assert.equal(h.seen.apple, 0); assert.equal(launch.pcc.length, 1);
    await h.close();
  }
});

/* ───────── words about the open document ───────── */
const DOC = { inPlay: { path: '/tmp/made-up.docx', name: 'made-up.docx', source: 'attached' }, page: null, why: 'made-up' };
const TYPO = 'Find the typo in this document.', BUDGET = 'Find the file called Budget.';

proves({ ...C, id: 'v68811.s3.c.words_about_the_open_file_are_told_from_words_that_look_for_one', sourceRef: 'senses/spotlight.ts aboutOpenDocument, fileSearchRequest' }, () => {
  assert.equal(aboutOpenDocument(TYPO), true); assert.ok(fileSearchRequest(TYPO), 'by the words alone it reads as a search: the document in play decides');
  for (const t of [BUDGET, 'Find the document called Budget.', 'Where is my tax spreadsheet?']) assert.equal(aboutOpenDocument(t), false, t);
  assert.ok(fileSearchRequest(BUDGET));
});

await provesAsync({ ...C, evidence: 'provider-request-shape', id: 'v68811.s3.c.with_a_document_in_play_a_typo_question_goes_to_the_deep_seat_with_the_document_tool_and_a_named_file_is_still_searched', sourceRef: 'hybridBrain.ts respond (inOpenDocument); host.ts toolsFor' }, async () => {
  fresh();
  const h = await hybrid(); const a = await h.turn(TYPO, { document: DOC });
  assert.equal(a.deepFirst, true); assert.equal(launch.pcc.length, 1); assert.ok(offersOperation(last(launch.pcc).tools, 'document'), namesOf(last(launch.pcc)).join());
  assert.equal(h.seen.apple, 0); assert.deepEqual(getPendingApprovals(), []); assert.ok(!a.routes.some(r => r.intent === 'file-search'));
  const b = await h.turn(BUDGET, { document: DOC });
  assert.equal(b.deepFirst, false); assert.ok(b.routes.some(r => r.intent === 'file-search') && launch.pcc.length === 1, JSON.stringify(b.routes));
  await h.close();
});

await provesAsync({ ...C, id: 'v68811.s3.c.the_local_models_own_file_search_leaves_words_about_the_open_document_alone', sourceRef: 'qwenConductor.ts respond (files)' }, async () => {
  fresh();
  const q = createQwenConductor({ getEvidenceContext: () => ({}) as never, fetchImpl: launcher });
  await q.prepare!(new AbortController().signal);
  const ask = async (text: string, extra: Record<string, unknown>) => { const evidence: string[] = [];
    await q.respond(text, { turnIndex: 1, currentTurnId: 'q', sessionId: 'audit', signal: new AbortController().signal, history: [], onText: () => {}, onRoute: () => {}, onReceipt: () => {}, onEvidence: (r: string[]) => evidence.push(...r), ...extra } as unknown as TaiResponderContext);
    return { evidence: evidence.join(), body: last(launch.local) }; };
  const about = await ask(TYPO, { document: DOC });
  assert.ok(!about.evidence.includes('Spotlight'), about.evidence); assert.ok(!JSON.stringify(about.body).includes('File search is off')); assert.deepEqual(getPendingApprovals(), []);
  const named = await ask(BUDGET, { document: DOC }); assert.match(named.evidence, /Spotlight/);
  const bare = await ask(TYPO, {}); assert.match(bare.evidence, /Spotlight/, 'with nothing open the same words are a search, as before');
  await q.close!();
});

/* ───────── the account's kept reading ───────── */
await provesAsync({ ...C, id: 'v68811.s3.c.a_reading_that_says_the_window_is_down_is_read_again_at_once_and_a_well_one_is_kept_for_its_time', sourceRef: 'brains/pccAccount.ts readPccAccount' }, async () => {
  let calls = 0, answer: unknown = DOWN;
  setPccAccountTransportForTests((async () => { calls++; return Response.json(answer); }) as typeof fetch);
  try {
    let now = 1_000; const read = () => readPccAccount({ now: () => now });
    assert.ok((await read())!.down); answer = WELL; now += 1;
    assert.ok(!(await read())!.down, 'a moment later: read again'); assert.equal(calls, 2);
    answer = DOWN; now += PCC_ACCOUNT_TTL_MS - 2;
    assert.ok(!(await read())!.down, 'a well reading is kept'); assert.equal(calls, 2);
    now += 2; assert.ok((await read())!.down, 'and read again past its time'); assert.equal(calls, 3);
  } finally { setPccAccountTransportForTests(null); invalidatePccAccount(); }
});

fresh();
finishEvidenceSuite('v68811-s3-deep-first-audit');
