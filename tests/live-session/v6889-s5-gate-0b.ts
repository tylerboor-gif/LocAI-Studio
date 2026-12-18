// v6.8.8.9 session 5, Gate 0 (0.3 names, 0.4 measures apart, 0.5 the folder chooser, 0.7 the seat before a turn). Proved at the seams
// (house rules 19, 20, 22): the real telemetry store (scripts/tai-store/telemetry.mjs) over a temp dir with a fixed clock, the real
// turn recorder driven by the real session reducer, the 
// the real deep seat over stand-in responders, the real name functions, and the real folder chooser with a stand-in execFile and the
// real document service handle. The local models' names are read from scripts/local-models.json (nothing here names which profile is
// second except as "the profile that is not the default"). Made-up turns, no Mac, no model, no network. $0.
// Proves:
//   1 (0.4) two local models' turns are two series in insightsSummary (turns, reading and writing speeds each), a turn with no key and
//     a `qwen` block counts under the default profile's key, a private-cloud deep turn is in no local series, and feelsFast splits the
//     same way; localKeyOfRecord (page) agrees with the store's localKeyOf on the same records.
//   2 (0.4) the turn record carries `localModel` for a local seat's turn and none for a private-cloud deep turn.
//   3 (0.4) the check-up's local subject is proved in scripts/tai-native/evals-local-model.test.mjs.
//   4 (0.7) before any turn the deep seat's model and label are the local responder's when a local model is chosen.
//   5 (0.3) the hybrid's card, label, deep-brain names, reasons and `isLocalName` follow the seated model; a stored turn with no key
//     says the default model's name.
//   6 (0.5) chooseFolderWith's three answers and the document service's /tai/docs/choose-folder route.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { EventEmitter } from 'node:events';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTelemetryStore, localKeyOf, LEGACY_LOCAL_KEY as STORE_LEGACY } from '../../scripts/tai-store/telemetry.mjs';
import { chooseFolderWith, createDocService } from '../../scripts/locai-doc-service.mjs';
import { guardRequest, readBoundedJson } from '../../scripts/locai-local-services.mjs';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent, type TaiSessionMode } from '../../src/utils/tai/sessionProtocol';
import { createTurnRecorder } from '../../src/utils/tai/telemetry/turnRecorder';
import type { TaiTurnRecord } from '../../src/utils/tai/telemetry/types';
import { DEEP_BRAIN_KEY, LEGACY_LOCAL_KEY, LOCAL_MODEL_KEY, localKeyOfRecord, nameOf, type LocalModelProfile } from '../../src/utils/tai/localModels';
import { createDeepSeat } from '../../src/utils/tai/brains/deepSeat';
import { MODEL_CARDS, modelCardFor } from '../../src/utils/tai/modelConfig';
import { DEEP_BRAIN_LABEL, deepLabelOf, hybridLabel, isLocalName, reasonInBrainTerms } from '../../src/utils/tai/brains/deepBrainNames';
import { brainOfTurn } from '../../src/utils/tai/conversationBrains';
import type { TaiResponder } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const FILE = JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { default: string; profiles: Array<LocalModelProfile & { name?: string }> };
const A = FILE.profiles.find(p => p.key === FILE.default)!, B = FILE.profiles.find(p => p.key !== FILE.default)!;
assert.ok(A && B, 'the file lists a default profile and another');
const NAME_A = A.name ?? A.label, NAME_B = B.name ?? B.label;
assert.notEqual(NAME_A, NAME_B);
const T = Date.UTC(2026, 10, 13, 15, 0, 0);   // a fixed made-up clock; nothing here reads today's date
const setSeat = (key: string | null) => { globalThis.localStorage.removeItem(LOCAL_MODEL_KEY); if (key == null) globalThis.localStorage.removeItem(DEEP_BRAIN_KEY); else globalThis.localStorage.setItem(DEEP_BRAIN_KEY, key); };

/* ───────────────────────── 0.4: the store's two series ───────────────────────── */
const turn = (id: string, at: number, extra: Record<string, unknown> = {}) => ({ turnId: id, sessionId: 's1', mode: 'qwen-apple', at, answeredBy: 'qwen', fingerprintId: null,
  stages: { transcriptFinal: at, brainFirstToken: at + 900, turnEnd: at + 3000 }, route: null, assists: [], apple: null,
  qwen: { ttftMs: 900, tokensPerSecond: 20, promptTokens: 300, cachedPromptTokens: 100, promptReadMs: 1000, outputTokens: 40, contextTokens: 1000 },
  outcome: { reaskedWithin30s: false, ownerCorrection: false, ownerRating: null, cancelledByBargeIn: false, delivery: 'heard', endedBy: null }, resources: null, text: { prompt: 'p', response: 'r' }, ...extra });
const storeWith = () => {
  const tel = createTelemetryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-s5-0b-')), now: () => T });
  tel.putTurns([
    turn('a1', T - 1000, { localModel: 'made-up-a' }),
    turn('a2', T - 2000, { localModel: 'made-up-a', qwen: { ttftMs: 900, tokensPerSecond: 30, promptTokens: 500, cachedPromptTokens: 100, promptReadMs: 2000, outputTokens: 40, contextTokens: 1000 } }),
    turn('b1', T - 3000, { localModel: 'made-up-b', qwen: { ttftMs: 900, tokensPerSecond: 10, promptTokens: 1100, cachedPromptTokens: 100, promptReadMs: 1000, outputTokens: 40, contextTokens: 1000 } }),
    turn('old1', T - 4000),                                     // an old record: answered by qwen, a qwen block, no key and no route
    turn('pcc1', T - 5000, { route: { deepBrain: 'pcc', intent: 'general' } }),   // the private cloud in the deep seat: no local series
  ]);
  return tel;
};
const values = (xs: Array<{ value: number }>) => xs.map(p => p.value).sort((x, y) => x - y);

proves({ ...C, id: 'v6889.s5.0_4.two_local_models_turns_are_two_series_in_the_summary_and_a_keyless_old_record_counts_under_the_default_key', sourceRef: 'scripts/tai-store/telemetry.mjs insightsSummary (localModels), localKeyOf' }, () => {
  assert.equal(STORE_LEGACY, LEGACY_LOCAL_KEY, 'the store and the page agree on the key an old record counts under'); assert.equal(STORE_LEGACY, FILE.default, 'and it is the default profile\'s key');
  const s = storeWith().insightsSummary({ range: '7d' });
  assert.deepEqual(Object.keys(s.localModels).sort(), ['made-up-a', 'made-up-b', STORE_LEGACY].sort(), 'one series per local model; the private-cloud turn is in none');
  assert.equal(s.localModels['made-up-a'].turns, 2); assert.equal(s.localModels['made-up-b'].turns, 1); assert.equal(s.localModels[STORE_LEGACY].turns, 1, 'the keyless record is the default model\'s');
  assert.deepEqual(values(s.localModels['made-up-a'].writingTokensPerSecond), [20, 30]); assert.deepEqual(values(s.localModels['made-up-b'].writingTokensPerSecond), [10]);
  assert.deepEqual(values(s.localModels['made-up-a'].readingTokensPerSecond), [200, 200], '(300-100)/1 s and (500-100)/2 s'); assert.deepEqual(values(s.localModels['made-up-b'].readingTokensPerSecond), [1000], '(1100-100)/1 s');
  assert.equal(s.localModels['made-up-b'].readingTokensPerSecond.every((p: { model: string }) => p.model === 'qwen'), true, 'each point keeps the record\'s own model field');
  assert.equal(s.models.qwen.turns, 5 - 0, 'models.qwen stays the deep seat as a whole for older readers (every record the seat answered)');
});

proves({ ...C, id: 'v6889.s5.0_4.the_latency_summary_splits_the_same_way_and_the_page_side_key_agrees_with_the_stores', sourceRef: 'scripts/tai-store/telemetry.mjs feelsFast (localModels); localModels.ts localKeyOfRecord' }, () => {
  const tel = storeWith();
  const f = tel.feelsFast({ days: 7 });
  assert.equal(f.qwen.turns, 5, 'the seat as a whole is kept (old readers)');
  assert.deepEqual(Object.keys(f.localModels).sort(), ['made-up-a', 'made-up-b', STORE_LEGACY].sort());
  assert.equal(f.localModels['made-up-a'].turns, 2); assert.equal(f.localModels['made-up-b'].turns, 1); assert.equal(f.localModels[STORE_LEGACY].turns, 1);
  assert.equal(f.localModels['made-up-a'].promptRead.medianMs, 1500, 'the median of 1000 ms and 2000 ms'); assert.equal(f.localModels['made-up-b'].promptRead.medianMs, 1000);
  assert.equal(f.localModels['made-up-a'].medianCachedTokens, 100);
  // the page's key and the store's key read the same records the same way
  const records = [turn('x1', 1, { localModel: 'made-up-a' }), turn('x2', 2), turn('x3', 3, { route: { deepBrain: 'pcc' } }), turn('x4', 4, { route: { deepBrain: 'qwen' } }), turn('x5', 5, { answeredBy: 'apple', qwen: null }),
    turn('x6', 6, { answeredBy: 'apple-then-qwen' }), turn('x7', 7, { mode: 'apple-intelligence' }), turn('x8', 8, { qwen: null })];
  for (const r of records) assert.equal(localKeyOfRecord(r as never), localKeyOf(r), `${(r as { turnId: string }).turnId}: the page and the store agree`);
  assert.deepEqual(records.slice(0, 8).map(r => localKeyOf(r)), ['made-up-a', STORE_LEGACY, null, STORE_LEGACY, null, STORE_LEGACY, null, null]);
});

/* ───────────────────────── 0.4: the turn record ───────────────────────── */
function recordFor(route: Record<string, unknown>): TaiTurnRecord {
  const records: TaiTurnRecord[] = []; let t = 1000;
  const recorder = createTurnRecorder({ queue: r => { const i = records.findIndex(x => x.turnId === r.turnId); if (i >= 0) records[i] = r; else records.push(r); }, fingerprintId: () => 'fp', now: () => t });
  let s = newTaiSession({ sessionId: 's-r', mode: 'qwen-apple' as TaiSessionMode, at: 0 });
  for (const e of [{ type: 'session.connected' }, { type: 'user.final', turnId: 'u1', text: 'Tell me about the made-up lighthouse.', source: 'apple-transcribed' }, { type: 'response.started', responseId: 'r1', source: 'qwen-apple' },
    { type: 'response.route', responseId: 'r1', route }, { type: 'response.generated', responseId: 'r1', text: 'It was built of white stone.', cumulative: false }, { type: 'response.completed', responseId: 'r1', audible: true },
    { type: 'playback.started', responseId: 'r1' }, { type: 'playback.ended', responseId: 'r1', heardText: 'It was built of white stone.', heardMs: 300, completed: true }]) {
    t += 10; const ev = { epoch: s.epoch, at: t, ...e } as TaiSessionEvent; s = reduceTaiSession(s, ev); recorder.observe(ev, s);
  }
  return records.find(r => r.turnId === 'r1')!;
}
proves({ ...C, id: 'v6889.s5.0_4.a_hybrid_turn_the_local_seat_answered_records_its_local_model_and_a_private_cloud_deep_turn_records_none', sourceRef: 'telemetry/turnRecorder.ts localModelOf → finalize' }, () => {
  const local = recordFor({ answeredBy: 'qwen', tier: 'qwen', intent: 'general', deepBrain: 'qwen', localModel: B.key });
  assert.equal(local.answeredBy, 'qwen'); assert.equal((local as unknown as { localModel?: string }).localModel, B.key, 'the key is on the record');
  assert.equal(localKeyOfRecord(local as never), B.key); assert.equal(localKeyOf(local), B.key, 'both readers say the same');
  const pcc = recordFor({ answeredBy: 'qwen', tier: 'qwen', intent: 'general', deepBrain: 'pcc' });
  assert.equal('localModel' in pcc, false, 'a private-cloud deep turn is no local model\'s'); assert.equal(localKeyOf(pcc), null);
  const apple = recordFor({ answeredBy: 'apple', tier: 'apple-model', intent: 'math' });
  assert.equal('localModel' in apple, false, 'an Apple turn carries none');
});

const H = { host: '127.0.0.1:5173', 'x-locai-client': 'locai-app' };
/* 0.4: the check-up's local subject is proved in scripts/tai-native/evals-local-model.test.mjs (the service reads its skills from files, which this suite's evidence rules count as static). */

/* ───────────────────────── 0.7: the seat before any turn ───────────────────────── */
function responder(label: string, requested: string): TaiResponder {
  return { source: 'qwen-local', label, streaming: true, model: { requested, resolved: requested }, prepare: async () => {}, availability: async () => ({ available: true, state: 'ready' }), respond: async () => 'ok' } as unknown as TaiResponder;
}
proves({ ...C, id: 'v6889.s5.0_7.before_any_turn_a_deep_seat_set_to_a_local_model_reports_the_local_responders_model_and_label_not_the_private_clouds', sourceRef: 'brains/deepSeat.ts createDeepSeat label/model getters (seatNow)' }, () => {
  const pcc = responder('Private cloud made-up', 'made-up-pcc-model'), qwen = responder('Local made-up', 'made-up-local-model');
  for (const key of [B.key, A.key, 'qwen']) {
    setSeat(key);
    const seat = createDeepSeat({ pcc, qwen, setting: () => 'qwen', cloudAllowed: () => true, limit: async () => null, preference: () => 'automatic' } as never);
    assert.equal(seat.lastBrain, null, 'no turn yet');
    assert.equal(seat.label, 'Local made-up', `${key}: the label is the local responder's`); assert.equal(seat.model.requested, 'made-up-local-model', `${key}: so is the model`);
  }
  setSeat('pcc');
  const priv = createDeepSeat({ pcc, qwen, setting: () => 'pcc', cloudAllowed: () => true, limit: async () => null, preference: () => 'automatic' } as never);
  assert.equal(priv.label, 'Private cloud made-up'); assert.equal(priv.model.requested, 'made-up-pcc-model', 'with the private cloud holding the seat, it is still the private cloud\'s');
  setSeat(null);
});

/* ───────────────────────── 0.3: names ───────────────────────── */
proves({ ...C, id: 'v6889.s5.0_3.with_the_second_model_seated_the_hybrids_card_label_and_reasons_say_its_name_and_never_the_first', sourceRef: 'modelConfig.ts modelCardFor; brains/deepBrainNames.ts hybridLabel, DEEP_BRAIN_LABEL, deepLabelOf, reasonInBrainTerms, isLocalName' }, () => {
  const card = MODEL_CARDS.find(c => c.id === 'qwen-apple')!; assert.ok(card);
  setSeat(B.key);
  try {
    const c = modelCardFor(card, 'qwen');
    assert.equal(c.title, `${NAME_B} + Apple`); assert.ok(c.model.includes(`${NAME_B} answers the rest`), c.model); assert.ok(!c.model.includes(NAME_A), c.model);
    assert.ok(!JSON.stringify(c).includes(NAME_A), `no "${NAME_A}" anywhere on the card: ${JSON.stringify(c)}`);
    assert.equal(hybridLabel('qwen'), `${NAME_B} + Apple Intelligence`); assert.equal(DEEP_BRAIN_LABEL.qwen, NAME_B);
    assert.equal(deepLabelOf({ deepBrain: 'qwen', localModel: B.key }), NAME_B, 'a stored turn names the model that answered it');
    assert.equal(deepLabelOf({ deepBrain: 'qwen' }), NAME_A, 'an old record with no key is the default model\'s (only it existed)');
    assert.equal(deepLabelOf({ deepBrain: 'qwen', localModel: A.key }), NAME_A, 'and a record naming the default says so even while the other is seated');
    assert.equal(reasonInBrainTerms(`${NAME_A} answers.`, { deepBrain: 'qwen', localModel: B.key }), `${NAME_B} answers.`);
    assert.equal(reasonInBrainTerms(`${NAME_A} answers.`, { deepBrain: 'qwen' }), `${NAME_A} answers.`, 'no key: left as the default model\'s words');
    assert.equal(isLocalName(NAME_B), true); assert.equal(isLocalName(NAME_A), true); assert.equal(isLocalName('Private cloud'), false); assert.equal(isLocalName(null), false);
    assert.equal(brainOfTurn({ role: 'assistant', route: { answeredBy: 'qwen', deepBrain: 'qwen', localModel: B.key } } as never), NAME_B, 'a conversation\'s brain label names the model');
    assert.equal(brainOfTurn({ role: 'assistant', source: 'qwen-local', route: { answeredBy: 'qwen', localModel: B.key } } as never), NAME_B, 'a local-only session\'s too');
    setSeat(A.key);
    assert.equal(modelCardFor(card, 'qwen').title, `${NAME_A} + Apple`); assert.equal(hybridLabel('qwen'), `${NAME_A} + Apple Intelligence`);
    assert.equal(modelCardFor(card, 'pcc').title, 'Apple + Private Cloud', 'the private-cloud card is unchanged');
    assert.ok(!modelCardFor(card, 'pcc').note.includes(NAME_A), 'and no longer names the default model in its note');
  } finally { setSeat(null); }
});

/* ───────────────────────── 0.5: the folder chooser ───────────────────────── */
type Exec = (cmd: string, args: string[], opts: unknown, cb: (err: Error | null, out?: string, errText?: string) => void) => void;
await provesAsync({ ...C, id: 'v6889.s5.0_5.chooseFolderWith_returns_the_posix_path_cancelled_on_minus_128_and_424_off_a_mac', sourceRef: 'scripts/locai-doc-service.mjs chooseFolderWith' }, async () => {
  const seen: string[][] = [];
  const ok: Exec = (cmd, args, _o, cb) => { seen.push([cmd, ...args]); cb(null, '/Users/made-up/Documents/Letters/\n', ''); };
  const good = await chooseFolderWith({ platform: 'darwin', execFile: ok as never, prompt: 'Pick a made-up folder' });
  assert.deepEqual(good, { status: 200, body: { ok: true, path: '/Users/made-up/Documents/Letters' } }, 'the POSIX path, trailing slash removed');
  assert.equal(seen[0]![0], 'osascript'); assert.ok(seen[0]!.join(' ').includes('Pick a made-up folder'), 'the prompt is shown');
  const cancel: Exec = (_c, _a, _o, cb) => cb(Object.assign(new Error('failed'), { code: 1 }), '', '0:42: execution error: User canceled. (-128)');
  assert.deepEqual(await chooseFolderWith({ platform: 'darwin', execFile: cancel as never }), { status: 200, body: { ok: true, cancelled: true } });
  const broken: Exec = (_c, _a, _o, cb) => cb(new Error('osascript crashed'), '', 'something else');
  const b = await chooseFolderWith({ platform: 'darwin', execFile: broken as never }); assert.equal(b.status, 500); assert.equal(b.body.code, 'CHOOSER_FAILED');
  let ran = false; const linux = await chooseFolderWith({ platform: 'linux', execFile: ((..._a: unknown[]) => { ran = true; }) as never });
  assert.equal(linux.status, 424); assert.equal(linux.body.ok, false); assert.equal(ran, false, 'nothing runs off a Mac');
});
await provesAsync({ ...C, id: 'v6889.s5.0_5.the_documents_choose_folder_route_answers_with_the_choosers_answer', sourceRef: 'scripts/locai-doc-service.mjs handle (/tai/docs/choose-folder)' }, async () => {
  const asked: Array<{ prompt?: string }> = []; let next: { status: number; body: Record<string, unknown> } = { status: 200, body: { ok: true, path: '/Users/made-up/Docs' } };
  const svc = createDocService({ selfRoot: process.cwd(), workDir: mkdtempSync(join(tmpdir(), 'locai-s5-0b-docs-')), chooseFolder: (async (o: { prompt?: string }) => { asked.push(o); return next; }) as never });
  const post = async (body: unknown, headers: Record<string, string> = H) => {
    const req = Object.assign(new EventEmitter(), { method: 'POST', headers }); let out: { code: number; body: any } | undefined;
    const done = svc.handle(new URL('http://127.0.0.1/tai/docs/choose-folder'), req as never, (code: number, b: unknown) => { out = { code, body: b }; }, {} as never, { guardRequest, readBoundedJson } as never);
    req.emit('data', Buffer.from(JSON.stringify(body))); req.emit('end'); assert.equal(await done, true); return out!;
  };
  assert.deepEqual(await post({ prompt: 'Where should the copy go?' }), { code: 200, body: { ok: true, path: '/Users/made-up/Docs' } }); assert.equal(asked[0]!.prompt, 'Where should the copy go?');
  next = { status: 200, body: { ok: true, cancelled: true } }; assert.deepEqual(await post({}), { code: 200, body: { ok: true, cancelled: true } });
  next = { status: 424, body: { ok: false, code: 'NOT_A_MAC' } }; assert.equal((await post({})).code, 424);
  const refused = await post({}, { host: '127.0.0.1:5173' }); assert.equal(refused.code, 403, 'the same client-header guard as every other docs route'); assert.equal(asked.length, 3, 'a refused request never opens the chooser');
});

finishEvidenceSuite('v6.8.8.9 s5 Gate 0 (names, measures apart, folder chooser, the seat before a turn)');
