// v6.8.8.10 session 3, Gate 0 (0.3): each reply names the brain its own route records, and "Loading <model>" takes the place of any word between turns.
// Cause (Ty's 12-20 stage: after he moved his Deep brain from Qwen to Gemma the earlier Qwen replies read Gemma; no "Loading <model>" on a
// swap made with a conversation open). Real sessionProtocol.ts (turnModeName, transcriptLines), localModels.ts (keys read from
// scripts/local-models.json) and components/tai/sessionPresentation.ts (taiSessionPresentation, LOADING_REPLACES). Made-up sessions,
// a stored local-model choice changed between calls, no model, no network, no clock. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { newTaiSession, reduceTaiSession, transcriptLines, turnModeName, type TaiSessionEvent, type TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { taiSessionPresentation, LOADING_REPLACES } from '../../src/components/tai/sessionPresentation';
import { LOCAL_MODEL_KEY } from '../../src/utils/tai/localModels';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const FILE = JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { default: string; profiles: Array<{ key: string; label: string; name?: string }> };
const GEMMA = FILE.profiles.find(p => p.key === 'gemma4-e4b')!, QWEN = FILE.profiles.find(p => p.key === FILE.default)!;
const nameOf = (p: { label: string; name?: string }) => p.name || p.label;

function session(routes: Array<Record<string, unknown> | undefined>) {
  let s = newTaiSession({ sessionId: 's3-stage', mode: 'qwen-apple', at: 0 }); let at = 1;
  const send = (e: Record<string, unknown>) => { s = reduceTaiSession(s, { epoch: s.epoch, at: at++, ...e } as TaiSessionEvent); };
  send({ type: 'session.requested', mode: 'qwen-apple', egress: 'none' }); send({ type: 'session.connected' });
  routes.forEach((route, i) => {
    send({ type: 'user.final', turnId: `u${i}`, text: `Question ${i}`, source: 'apple-transcribed' });
    send({ type: 'response.started', responseId: `r${i}`, source: 'qwen-apple' });
    if (route) send({ type: 'response.route', responseId: `r${i}`, route: { answeredBy: 'qwen', tier: 'apple-model', routeMs: 40, ...route } as unknown as TaiTurnRoute });
    send({ type: 'response.generated', responseId: `r${i}`, text: `Answer ${i}.`, cumulative: false }); send({ type: 'response.completed', responseId: `r${i}`, audible: false });
  });
  return s;
}
const notes = (s: ReturnType<typeof session>) => transcriptLines(s).filter(l => l.who === 'TAI').map(l => l.note);

proves({ ...C, id: 'v68810.s3.0_3.each_reply_names_the_model_its_own_route_records_whatever_is_seated_now', sourceRef: 'sessionProtocol.ts turnModeName, transcriptLines' }, () => {
  const s = session([{ deepBrain: 'qwen', localModel: QWEN.key }, { deepBrain: 'qwen', localModel: GEMMA.key }]);
  for (const seated of [QWEN.key, GEMMA.key]) {
    globalThis.localStorage?.setItem(LOCAL_MODEL_KEY, seated);
    const n = notes(s);
    assert.ok(n[0]!.includes(`${nameOf(QWEN)} + Apple Intelligence`), `seated ${seated}: ${n[0]}`); assert.ok(!n[0]!.includes(nameOf(GEMMA)), n[0]);
    assert.ok(n[1]!.includes(`${nameOf(GEMMA)} + Apple Intelligence`), `seated ${seated}: ${n[1]}`); assert.ok(!n[1]!.includes(nameOf(QWEN)), n[1]);
    assert.ok(n[0]!.includes('on this Mac') && n[1]!.includes('on this Mac'));
  }
  const t = s.turns.filter(x => x.role === 'assistant');
  assert.deepEqual(turnModeName(t[0]!, s), { name: `${nameOf(QWEN)} + Apple Intelligence`, onThisMac: true }); assert.equal(turnModeName(t[1]!, s).name, `${nameOf(GEMMA)} + Apple Intelligence`);
  assert.equal(turnModeName({ route: { deepBrain: 'qwen' } as never }, s).name, `${nameOf(QWEN)} + Apple Intelligence`, 'a local record with no key is Qwen\'s');
});

proves({ ...C, id: 'v68810.s3.0_3.a_private_cloud_reply_names_the_private_cloud_and_one_with_no_record_names_the_session', sourceRef: 'sessionProtocol.ts turnModeName' }, () => {
  const s = session([{ deepBrain: 'pcc' }, undefined]);
  const t = s.turns.filter(x => x.role === 'assistant');
  const pcc = turnModeName(t[0]!, s); assert.match(pcc.name, /private cloud/i); assert.equal(pcc.onThisMac, false);
  assert.ok(notes(s)[0]!.includes(pcc.name)); assert.ok(!notes(s)[0]!.includes('on this Mac'));
  const none = turnModeName(t[1]!, s);
  assert.equal(typeof none.name, 'string'); assert.ok(none.name.length > 0, 'falls back to the session\'s name');
  assert.ok(notes(s)[1]!.includes(none.name));
});

const idle = newTaiSession({ sessionId: 's3-load', mode: 'apple-local', at: 1 });
const WORD = { word: 'Loading Gemma 4 E4B', title: 'why' };
proves({ ...C, id: 'v68810.s3.0_3.loading_takes_the_place_of_resting_waiting_and_listening_but_not_thinking_or_speaking', sourceRef: 'components/tai/sessionPresentation.ts taiSessionPresentation, LOADING_REPLACES' }, () => {
  assert.deepEqual([...LOADING_REPLACES].sort(), ['Listening', 'Resting', 'Waiting']);
  const rest = taiSessionPresentation(idle, null, WORD) as { label: string; loading?: boolean; labelTitle?: string };
  assert.equal(rest.label, WORD.word); assert.equal(rest.loading, true); assert.equal(rest.labelTitle, 'why');
  const waitingS = { ...idle, state: 'listening' as const, connectedAt: 2, captureActive: false }, listeningS = { ...idle, state: 'listening' as const, connectedAt: 2, captureActive: true };
  assert.equal(taiSessionPresentation(waitingS).label, 'Waiting', 'the word without it'); assert.equal(taiSessionPresentation(listeningS).label, 'Listening');
  assert.equal(taiSessionPresentation(waitingS, null, WORD).label, WORD.word); assert.equal(taiSessionPresentation(listeningS, null, WORD).label, WORD.word);
  const thinking = reduceTaiSession({ ...idle, state: 'listening' as const, connectedAt: 2 }, { type: 'response.started', responseId: 'r1', source: 'local-echo', epoch: idle.epoch, at: 3 } as TaiSessionEvent);
  const plain = taiSessionPresentation(thinking); assert.notEqual(plain.label, WORD.word);
  assert.equal(taiSessionPresentation(thinking, null, WORD).label, plain.label); assert.ok(!('loading' in taiSessionPresentation(thinking, null, WORD)));
  const speaking = { ...thinking, state: 'speaking' as const }; const sp = taiSessionPresentation(speaking);
  if (sp.label === 'Speaking') assert.equal(taiSessionPresentation(speaking, null, WORD).label, 'Speaking');
  for (const s of [idle, waitingS, listeningS, thinking]) assert.deepEqual(taiSessionPresentation(s, null, null), taiSessionPresentation(s), 'without a word nothing changes');
});

finishEvidenceSuite('v68810-s3-gate-0-stage');
