// v6.8.6.5 Gate 4c/4d — privacy follows the data (Astra R64-04, PLAN01) and a clear cannot be undone by a late batch
// (R64-05). Mocked Shortcuts transport (every byte a cloud lane would send is captured), real reducer, real readers, a
// temporary telemetry store and a fake telemetry transport. Synthetic data only. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { withCloudLanes, runCloudLane, resetCloudLaneReadinessForTests } from '../../src/utils/tai/brains/cloudLane';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { appleCatchUpDetail } from '../../src/utils/tai/brains/appleBrain';
import { BRAIN_MANIFESTS } from '../../src/utils/tai/brains/manifests';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { LANE_SHORTCUTS, type ShortcutRunResult } from '../../src/utils/tai/senses/shortcuts';
import { cloudSafeHistory, effectiveRestrictions, sourceLocalNotice } from '../../src/utils/tai/sourcePolicy';
import { withReaders } from '../../src/utils/tai/senses/readers';
import { newTaiSession, reduceTaiSession, type TaiTurnRoute, type TaiTurnV1, type TaiSessionEvent } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder } from '../../src/utils/tai/responder';
import { clearTelemetry, flushDecisions, queueDecisionRecord, pendingDecisionRecords, setTelemetryTransportForTests } from '../../src/utils/tai/telemetry/client';
import { createTelemetryStore } from '../../scripts/tai-store/telemetry.mjs';
import { recordModelSaw, clearModelSaw, listModelSaw, useMemoryModelSawForTests } from '../../src/utils/knowing/modelSaw';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const SENTINEL = 'HERON-OBSIDIAN-4420';
const sent: string[] = [];
const run = (async (name: string, input: string | null) => { sent.push(String(input)); return { name, outcome: 'ok', text: 'Cloud answer.', exitCode: 0, ms: 5, outputBytes: 13, outputKind: 'text' } as ShortcutRunResult; }) as never;
const list = (async () => ({ names: [LANE_SHORTCUTS['apple-cloud'], LANE_SHORTCUTS.macgpt], folderMissing: false, ms: 1 })) as never;
const deps = () => ({ run, list, prefs: () => ({ ...CLOUD_PREF_DEFAULTS }), readinessTtlMs: 0, bridgeDelayMs: 10_000 }) as never;
const user = (id: string, text: string) => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: 1, updatedAt: 1, revisions: 0 }) as TaiTurnV1;
const qwen: TaiResponder = { source: 'qwen-local', label: 'qwen', streaming: true, async respond(text, c) { const t = `Local about ${SENTINEL}: ${text}`; c.onText?.(t); return t; } };
const apple = { manifest: BRAIN_MANIFESTS['apple-intelligence'], source: 'apple-intelligence', label: 'apple', streaming: true, lastMetrics: null, lastCatchUp: null, readiness: null, offeredToolNames: () => [], async prepare() {}, async prewarm() {}, async close() {},
  async summarize(t: string) { return { summary: `Summary mentioning ${t.includes(SENTINEL) ? SENTINEL : 'nothing'}`, ms: 1 }; }, async respond() { return 'apple'; } } as never;
const routeDeep = async () => ({ decisionId: 'd', answer: 'qwen', tier: 'apple-model', reason: 'test', intent: 'technical', fastLaneOk: false, needsFreshInformation: false, reasoningDepth: 'deep' }) as never;
const reset = () => { sent.length = 0; resetCloudLaneReadinessForTests(); };

/** Build a session the real way: a Mail reader turn, then a local answer that paraphrases it, then the owner's follow-up. */
async function mailSession() {
  const listV = { mode: 'search', accounts: ['icloud'], unread: 1, matched: 1, messages: [{ ref: 'm1', account: 'icloud', from: 'Sam <sam@example.com>', subject: 'Desk', date: new Date().toISOString(), unread: true }] };
  const body = { ref: 'm1', from: 'Sam <sam@example.com>', subject: 'Desk', date: new Date().toISOString(), account: 'icloud', truncated: false, body: `${SENTINEL} is the code. Thanks.` };
  const dispatch = (async (req: { id: string }) => ({ status: 'ran', result: { value: req.id === 'sense.mail.read' ? listV : body } })) as never;
  let ss = newTaiSession({ sessionId: 's', mode: 'qwen-local', at: 1 });
  const step = (e: Record<string, unknown>) => { ss = reduceTaiSession(ss, { epoch: ss.epoch, at: 2, ...e } as TaiSessionEvent); };
  const answer = async (id: string, brain: TaiResponder, text: string) => {
    step({ type: 'user.typed', turnId: `u-${id}`, text });
    const routes: TaiTurnRoute[] = [];
    const said = await brain.respond(text, { turnIndex: 1, history: ss.turns, onRoute: r => routes.push(r) });
    step({ type: 'response.started', responseId: id, source: 'qwen-local' });
    step({ type: 'response.generated', responseId: id, text: said, cumulative: true });
    for (const r of routes) step({ type: 'response.route', responseId: id, route: r });
    if (!routes.length) step({ type: 'response.route', responseId: id, route: { answeredBy: 'qwen' } });
  };
  await answer('r1', withReaders(qwen, { dispatch }), 'summarize the email from Sam');
  await answer('r2', qwen, 'so what should I do about it');
  return ss.turns;
}

await provesAsync({ claim: 'v6865.privacy_follows_data', id: 'v6865.g4c.restrictions_follow_answers_and_lineage', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'readers.withReaders → reducer response.route (restrictedSources + local lineage) → sourcePolicy.effectiveRestrictions' }, async () => {
  const turns = await mailSession();
  const eff = effectiveRestrictions(turns);
  const r1 = turns.find(t => t.role === 'assistant' && t.responseId === 'r1')!, r2 = turns.find(t => t.role === 'assistant' && t.responseId === 'r2')!;
  assert.deepEqual(r1.restrictedSources, ['mail'], 'the host read marks the reply');
  assert.deepEqual(r2.restrictedSources, ['mail'], 'a later LOCAL answer made with it inherits the restriction (paraphrase never upgrades permission)');
  assert.deepEqual(eff.get(r2.id), ['mail']);
  assert.deepEqual(eff.get(turns.find(t => t.role === 'user' && t.text.startsWith('so what'))!.id), [], 'the owner\'s own words are not restricted');
  // Lineage holds even without a recorded route (a local answer after a private read).
  const bare = [user('a', 'x'), { ...turns.find(t => t.id === r1.id)! }, { id: 'z', role: 'assistant', responseId: 'z', source: 'qwen-local', generatedText: `about ${SENTINEL}`, delivery: 'heard' } as unknown as TaiTurnV1];
  assert.deepEqual(effectiveRestrictions(bare).get('z'), ['mail']);
  // Revoking the reader later does not unmark what was already read: restrictions travel with the content.
  assert.deepEqual(cloudSafeHistory(turns).withheld.map(w => w.id).sort(), [r1.id, r2.id].sort());
});

await provesAsync({ claim: 'v6865.privacy_follows_data', id: 'v6865.g4c.mail_sentinel_never_reaches_cloud_including_after_summary', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'cloudLane.runCloudLaneNow → cloudSafeHistory → buildCloudPrompt; mocked Shortcuts transport' }, async () => {
  const turns = await mailSession();
  // A hybrid that has already summarized the conversation (the summary paraphrases the sentinel) and escalates to the cloud.
  const hybrid = createHybridBrain({ qwen, apple, route: routeDeep } as never);
  await hybrid.prepare(new AbortController().signal);
  const long = [...turns, ...Array.from({ length: 12 }, (_, i) => i % 2 ? { id: `pad-a${i}`, role: 'assistant', responseId: `pad-a${i}`, source: 'qwen-local', generatedText: 'p'.repeat(800), delivery: 'heard' } as unknown as TaiTurnV1 : user(`pad-u${i}`, 'q'.repeat(800)))];
  await hybrid.respond('warm up', { turnIndex: 3, history: long } as never); await new Promise(r => setTimeout(r, 10));
  // v6.8.8.2 Gate B (B1), rewritten on Ty's own ruling (11-24): Apple's private cloud may read every private source; MacGPT
  // never may. The withholding below now guards MacGPT; Apple's lane is checked after it.
  for (const phrase of ['Ask ChatGPT about parallel compression']) {
    reset();
    const said: string[] = [];
    const out = await withCloudLanes(hybrid, deps()).respond(phrase, { turnIndex: 4, history: long, onText: d => said.push(d) } as never);
    assert.equal(sent.length, 1, `${phrase}: the cloud lane runs (no whole-conversation block)`);
    assert.ok(!sent[0].includes(SENTINEL), `${phrase}: the sentinel never left the Mac`);
    assert.ok(!sent[0].includes('Summary mentioning'), 'no summary of restricted turns is sent');
    assert.ok(sent[0].includes('so what should I do about it'), 'the owner\'s own follow-up is kept');
    assert.equal(said.join('').split(sourceLocalNotice(['mail'])).length - 1, 1, 'one line says Mail stayed on this Mac');
    assert.match(out, /Mail stays on this Mac/);
  }
  // Automatic escalation and the choke point itself, whatever calls it (recipe, trigger, future caller).
  reset();
  await runCloudLane('macgpt', 'anything', { turnIndex: 2, history: long }, { trigger: 'explicit', deps: deps() });
  assert.equal(sent.length, 1); assert.ok(!sent.some(s => s.includes(SENTINEL)), 'MacGPT: never');
  reset();
  await runCloudLane('apple-cloud', 'anything', { turnIndex: 2, history: long }, { trigger: 'explicit', deps: deps() });
  assert.equal(sent.length, 1); assert.ok(sent[0].includes(SENTINEL), "Apple's private cloud: may read it, by Ty's ruling");
  // The "what the model saw" record names what was withheld and why.
  useMemoryModelSawForTests(true); reset();
  await runCloudLane('macgpt', 'anything', { turnIndex: 2, history: long }, { trigger: 'explicit', deps: deps() });
  await new Promise(r => setTimeout(r, 20));
  const [rec] = await listModelSaw({ surface: 'tai' });
  assert.ok(rec.omitted.some(o => /private source \(mail\): stays on this Mac/.test(o.reason)));
  assert.equal(rec.destination.offDevice, true);
  useMemoryModelSawForTests(false);
});

proves({ claim: 'v6865.privacy_follows_data', id: 'v6865.g4c.reminders_carry_their_restriction_and_interrupted_text_is_not_heard', evidence: 'production-behavior', sourceRef: 'sourcePolicy.cloudSafeHistory (reminders) + appleBrain.deliveredText (heard vs shown)' }, () => {
  const rem = { id: 'rr', role: 'assistant', responseId: 'rr', source: 'qwen-local', generatedText: 'You have “Call the bank” due today.', delivery: 'heard', restrictedSources: ['reminders'] } as unknown as TaiTurnV1;
  const safe = cloudSafeHistory([user('u', 'what is due?'), rem]);
  assert.deepEqual(safe.withheld, [{ id: 'rr', sources: ['reminders'] }]);
  assert.equal(safe.notice, 'Reminders stays on this Mac, so the cloud answer did not see it.');
  assert.equal(cloudSafeHistory([rem], { reminders: true }).withheld.length, 0, 'a source with its own permission may go (none is granted in this build)');
  // Interrupted speech: only what was heard counts as delivered; text shown remotely but not spoken is not claimed as heard.
  const cut = { id: 'c1', role: 'assistant', responseId: 'c1', source: 'qwen-local', generatedText: 'First part. SECRET-UNHEARD tail.', heardText: 'First part.', delivery: 'interrupted' } as unknown as TaiTurnV1;
  const c = appleCatchUpDetail([cut], { ids: new Set(), ownReplyAfter: null }, 'now');
  assert.match(c.text, /First part\. \[interrupted\]/); assert.doesNotMatch(c.text, /SECRET-UNHEARD/);
});

await provesAsync({ claim: 'v6865.privacy_follows_data', id: 'v6865.g4d.clear_all_cannot_be_undone_by_writes_in_flight', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'telemetry/client clear epoch + tai-store/telemetry clearedAt; modelSaw clear epoch' }, async () => {
  // Client: a decision batch in flight across "clear all" fails; it is not restored to the queue.
  let release!: (r: Response) => void; const posted: string[] = [];
  setTelemetryTransportForTests((async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    if (u.endsWith('/decisions')) { posted.push(String(init?.body)); return new Promise<Response>(r => { release = r; }); }
    return Response.json({ cleared: 'all' });
  }) as typeof fetch);
  try {
    queueDecisionRecord({ id: 'd-before', kind: 'route', at: Date.now(), text: SENTINEL });
    const flushing = flushDecisions();
    await new Promise(r => setTimeout(r, 5));
    await clearTelemetry('all');
    release(new Response('{}', { status: 503 }));
    await flushing;
    assert.equal(pendingDecisionRecords(), 0, 'the cleared batch is not put back');
  } finally { setTelemetryTransportForTests(null); }
  // Store: a batch that arrives after the clear but was made before it is refused; a new record is stored.
  const store = createTelemetryStore({ dir: mkdtempSync(join(tmpdir(), 'v6865-telemetry-')) });
  try {
    const before = Date.now() - 1000;
    store.putDecisions([{ id: 'old-1', kind: 'route', at: before - 10, text: 'stored before' }]);
    store.clear('all');
    const late = store.putDecisions([{ id: 'old-2', kind: 'route', at: before, text: SENTINEL }]);
    assert.equal(late.stored, 0); assert.equal(late.refusedAsCleared, 1);
    assert.ok(!JSON.stringify(store.decisions({ limit: 100 })).includes(SENTINEL));
    const fresh = store.putDecisions([{ id: 'new-1', kind: 'route', at: Date.now() + 5, text: 'after' }]);
    assert.equal(fresh.stored, 1);
    const t = store.putTurns([{ turnId: 't-old', sessionId: 's', mode: 'qwen-local', at: before, stages: {} } as never]);
    assert.equal(t.stored, 0, 'turn records too');
  } finally { store.close(); }
  // Retained derivatives: a "what the model saw" record started before a clear is not written after it.
  useMemoryModelSawForTests(true);
  const pending = recordModelSaw({ surface: 'chat', label: 'x', provider: 'p', model: 'm', supplied: [], summaries: [], omitted: [], budget: { basis: 'unknown', inputTokens: null, chars: null }, destination: { offDevice: true, decision: 'allowed', reason: '' }, requestDigest: '', coverage: 'unknown' });
  await clearModelSaw(); await pending;
  assert.equal((await listModelSaw()).length, 0);
  useMemoryModelSawForTests(false);
});

finishEvidenceSuite('v6.8.6.5 Gate 4c/4d — privacy follows the data; clear epoch (mocked transports)');
