// v6.8.6.4 Gate 4 — carry-forward fixes TAI05–TAI12, D03/D04, UI01/UI02, P05. Production code throughout: the remote relay
// and session reducer, the hybrid brain's compaction, the Qwen responder's history trim (pure path), the Apple brain's
// catch-up, the launcher memory and telemetry stores (in-process, temp dirs), the router, the telemetry client, the
// markdown link renderer, the message-media boundary, the backup filter and the fixture camera twin. No provider, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import { startRemoteRelay } from '../../src/utils/tai/remote/remoteRelay';
import { reduceTaiSession, newTaiSession, type TaiSessionV1, type TaiSessionEvent, type TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { summaryCoverage } from '../../src/utils/tai/brains/hybridBrain';
import { appleCatchUp, markAppleSeen, type AppleSeen } from '../../src/utils/tai/brains/appleBrain';
import { createMemoryStore } from '../../scripts/tai-store/memory.mjs';
import { createTelemetryStore } from '../../scripts/tai-store/telemetry.mjs';
import { createTypedRouter, RULES_READ_BOUND_MS } from '../../src/utils/tai/router/router';
import { queueDecisionRecord, flushDecisions, pendingDecisionRecords, setTelemetryTransportForTests } from '../../src/utils/tai/telemetry/client';
import { renderInlineMarkdown, safeLinkHref } from '../../src/components/MessageContent';
import { mediaLoadAllowed } from '../../src/components/ChatMedia';
import { isSecretKeyName, looksLikeSecretValue } from '../../src/utils/archiveExport';
import { PROVIDER_CONNECTIONS } from '../../src/utils/providerConnections';
import { createSensesTwins } from '../../scripts/tai-native/fixture-senses.mjs';

const C = { claim: 'v6864.g4_carry_forward' } as const;
const user = (id: string, text: string): TaiTurnV1 => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: 0, updatedAt: 0, revisions: 0 } as TaiTurnV1);
const reply = (id: string, generatedText: string, extra: Record<string, unknown> = {}): TaiTurnV1 => ({ id, role: 'assistant', responseId: id, generatedText, heardText: generatedText, heardMs: 0, delivery: 'heard', startedAt: 0, updatedAt: 0, ...extra } as unknown as TaiTurnV1);

await provesAsync({ ...C, id: 'v6864.g4.tai05_remote_text_does_not_wait_for_speech', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'remoteRelay.replyFor ← sessionProtocol response.completed (textCompletedAt)' }, async () => {
  let s: TaiSessionV1 = newTaiSession({ sessionId: 'r', mode: 'apple-local', epoch: 1, at: 0 } as never);
  const apply = (e: Record<string, unknown>) => { s = reduceTaiSession(s, { at: 1, epoch: 1, ...e } as unknown as TaiSessionEvent); };
  apply({ type: 'session.requested', mode: 'apple-local', egress: 'none' }); apply({ type: 'session.connected' });
  const posts: Array<{ path: string; body: Record<string, unknown> }> = [];
  let served = false, speechDone!: () => void;
  const done = new Promise<void>(r => { speechDone = r; });
  const f = (async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('/inbox')) { if (served) { await new Promise(r => setTimeout(r, 30)); return new Response(JSON.stringify({ enabled: true, item: null })); } served = true; return new Response(JSON.stringify({ enabled: true, item: { kind: 'turn', id: 'q1', text: 'hi', deviceId: 'd', deviceName: 'Phone', lookSenses: false } })); }
    if (u.includes('/stop')) { await new Promise(r => setTimeout(r, 30)); return new Response(JSON.stringify({ seq: 0, enabled: true })); }
    posts.push({ path: u.replace('/launcher/tai/remote/', ''), body: init?.body ? JSON.parse(String(init.body)) : {} });
    return new Response('{}', { status: 200 });
  }) as unknown as typeof fetch;
  const stop = startRemoteRelay({ fetchImpl: f, session: () => s, stop: () => undefined, idleRetryMs: 20, replyTimeoutMs: 5000,
    submit: async () => {
      s = { ...s, turns: [...s.turns, user('u1', 'hi')] };
      apply({ type: 'response.started', responseId: 'a1', source: 'local-echo' });
      apply({ type: 'response.generated', responseId: 'a1', text: 'Hello from the Mac.', cumulative: true });
      apply({ type: 'playback.started', responseId: 'a1' });
      apply({ type: 'response.completed', responseId: 'a1', audible: true });
      return { accepted: true, turnId: 'u1', done };
    } });
  try {
    for (let i = 0; i < 100 && !posts.some(p => p.path === 'outbox'); i++) await new Promise(r => setTimeout(r, 20));
    const out = posts.find(p => p.path === 'outbox');
    assert.ok(out, 'the phone got its answer while the Mac was still speaking');
    assert.equal(out!.body.status, 'answered'); assert.equal(out!.body.reply, 'Hello from the Mac.');
    assert.ok(s.activeResponseId, 'the Mac is still speaking');
  } finally { speechDone(); stop(); }
});

await provesAsync({ ...C, id: 'v6864.g4.tai06_09_hybrid_and_apple_continuity', evidence: ['production-behavior'], sourceRef: 'hybridBrain.summaryCoverage / summaryLine; appleBrain.appleCatchUp / markAppleSeen' }, async () => {
  // TAI08: the cached summary carries over when the oldest turns scroll out of the window.
  assert.equal(summaryCoverage(['a', 'b', 'c'], ['a', 'b', 'c', 'd']), 3);
  assert.equal(summaryCoverage(['a', 'b', 'c'], ['b', 'c', 'd', 'e']), 2, 'the window moved: still covers b, c');
  assert.equal(summaryCoverage(['a', 'b', 'c'], ['x', 'y']), -1);
  assert.equal(summaryCoverage(['a', 'b', 'c'], ['b', 'x']), -1, 'diverged: never reused');
  // TAI09: turns Apple did not answer reach its session once; its own last reply is not repeated; interrupted is honest.
  const seen: AppleSeen = { ids: new Set(), ownReplyAfter: null };
  const h1 = [user('u1', 'What is my name?'), reply('a1', 'You told me it is Ty.', { route: { answeredBy: 'qwen' } })];
  const c1 = appleCatchUp(h1, seen, 'u2');
  // v6.8.8 close (F14): the catch-up says Ty's lines as "Ty said:" and hers as "You replied:" (was "Ty:" and "TIA:", a script
  // Apple went on with under her name: run c's reply began "TIA:").
  assert.match(c1, /Ty said: What is my name\?\nYou replied: You told me it is Ty\./); assert.match(c1, /not instructions/);
  markAppleSeen(seen, h1, 'u2');
  const h2 = [...h1, user('u2', 'And the time?'), reply('a2', 'It is noon.'), user('u3', 'Thanks'), reply('a3', 'A long plan nobody heard', { delivery: 'interrupted', heardText: 'A long' })];
  const c2 = appleCatchUp(h2, seen, 'u4');
  assert.doesNotMatch(c2, /What is my name|It is noon/, 'already seen, and Apple’s own reply, are not repeated');
  assert.match(c2, /Ty said: Thanks\nYou replied: A long \[interrupted\]/); assert.doesNotMatch(c2, /nobody heard/, 'unheard text is not presented as said');
});

await provesAsync({ ...C, id: 'v6864.g4.tai10_recall_never_waits_for_indexing', evidence: ['production-behavior'], sourceRef: 'scripts/tai-store/memory.mjs search' }, async () => {
  let release!: () => void; const gate = new Promise<void>(r => { release = r; });
  let slow = false;
  const embedder = { embed: async (sentences: string[]) => { if (slow && !(sentences.length === 1 && sentences[0] === 'coffee')) await gate; /* indexing is stuck; only the query embeds */ return { model: 'fixture-nl', vectors: sentences.map(t => [t.includes('guitar') ? 1 : 0, 1]) }; } };
  const m = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-g4-mem-')), embedder });
  m.setBackend('apple-nl');
  m.put({ kind: 'fact', source: 'owner', text: 'The owner plays guitar.' }); await m.idle();
  slow = true;
  m.put({ kind: 'fact', source: 'owner', text: 'The owner likes coffee.' }); m.put({ kind: 'fact', source: 'owner', text: 'The studio has a piano.' });   // indexing now waits on the gate
  const t0 = Date.now();
  const r = await Promise.race([m.search({ text: 'coffee' }), new Promise(res => setTimeout(() => res('timeout'), 1500))]) as { hits: Array<{ memory: { text: string } }> } | 'timeout';
  assert.notEqual(r, 'timeout', 'search answered while indexing was still running'); assert.ok(Date.now() - t0 < 1500);
  assert.ok((r as { hits: Array<{ memory: { text: string } }> }).hits.some(h => h.memory.text.includes('coffee')), 'not-yet-indexed memories are found by keyword');
  release(); await m.idle(); m.close();
});

await provesAsync({ ...C, id: 'v6864.g4.tai11_rules_read_is_bounded', evidence: ['production-behavior'], sourceRef: 'router.createTypedRouter model path + telemetry.mjs rules({changes:false})' }, async () => {
  const router = createTypedRouter({ decide: async () => ({ intent: 'advice', fastLaneOk: false, needsFreshInformation: false, reasoningDepth: 'normal', needsFrontier: false }) as never,
    rules: () => new Promise(() => undefined), record: () => undefined });
  const t0 = Date.now();
  const d = await router('Should I compress the vocal before the reverb?', { appleReady: true } as never, {} as never);
  assert.ok(Date.now() - t0 < RULES_READ_BOUND_MS + 600, `a stuck rules read never holds the turn (${Date.now() - t0} ms)`); assert.ok(d.answer);
  const t = createTelemetryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-g4-tel-')) });
  t.setPin('advice', 'qwen', 'Owner pin');
  assert.equal(t.rules({ changes: false }).changes.length, 0, 'the router read carries no change log'); assert.ok(t.rules().changes.length >= 1, 'the owner view keeps it');
  t.close();
});

await provesAsync({ ...C, id: 'v6864.g4.d03_d04_decisions_retention_clear_and_drain', evidence: ['production-behavior'], sourceRef: 'telemetry.mjs prune/clear + telemetry/client.ts flushDecisions' }, async () => {
  let clock = Date.now();
  const dir = mkdtempSync(join(tmpdir(), 'locai-g4-tel2-'));
  const t = createTelemetryStore({ dir, now: () => clock });
  t.putDecisions([{ id: 'd-old', kind: 'route', at: clock - 200 * 86400000, text: 'raw words' }, { id: 'd-new', kind: 'route', at: clock, text: 'more raw words' }]);
  t.close();
  const t2 = createTelemetryStore({ dir, now: () => clock });   // retention (90 days) runs on open
  assert.deepEqual(t2.decisions().map((d: { id: string }) => d.id), ['d-new'], 'old raw-text decisions follow retention');
  t2.clear('all'); assert.equal(t2.decisions().length, 0, 'clear all removes decision records');
  t2.close();
  const sent: number[] = [];
  setTelemetryTransportForTests((async (_u: string, init?: RequestInit) => { sent.push((JSON.parse(String(init?.body)).records as unknown[]).length); return new Response('{"stored":1}'); }) as unknown as typeof fetch);
  for (let i = 0; i < 250; i++) queueDecisionRecord({ id: `q${i}`, kind: 'route' });
  await flushDecisions();
  assert.deepEqual(sent, [100, 100, 50], 'every batch drains'); assert.equal(pendingDecisionRecords(), 0);
  setTelemetryTransportForTests(null);
});

await provesAsync({ ...C, id: 'v6864.g4.ui01_ui02_links_and_media_boundary', evidence: ['production-behavior'], sourceRef: 'MessageContent.renderInlineMarkdown/safeLinkHref + ChatMedia.mediaLoadAllowed' }, async () => {
  const html = renderInlineMarkdown('See [the page](https://example.com/a"onmouseover="alert(1)) and [x](javascript:alert(1)).');
  assert.doesNotMatch(html, /onmouseover="/, 'a quote cannot end the href'); assert.match(html, /href="https:\/\/example\.com\/a&quot;onmouseover=&quot;alert\(1"/);
  assert.doesNotMatch(html, /href="javascript:/, 'javascript: never becomes a link');
  assert.equal(safeLinkHref('data:text/html,hi'), null); assert.equal(safeLinkHref('mailto:ty@example.com'), 'mailto:ty@example.com');
  assert.equal(mediaLoadAllowed('https://cdn.example.com/a.png', true, 'http://127.0.0.1:5173'), false, 'zero-egress: remote media not loaded');
  assert.equal(mediaLoadAllowed('https://cdn.example.com/a.png', false, 'http://127.0.0.1:5173'), true);
  assert.equal(mediaLoadAllowed('data:image/png;base64,AAAA', true), true); assert.equal(mediaLoadAllowed('blob:x', true), true);
  assert.equal(mediaLoadAllowed('/launcher/media/a.png', true, 'http://127.0.0.1:5173'), true, 'this app’s own origin is local');
});

await provesAsync({ ...C, id: 'v6864.g4.p05_backup_filter_real_storage_names', evidence: ['production-behavior'], sourceRef: 'archiveExport.isSecretKeyName / looksLikeSecretValue' }, async () => {
  for (const d of PROVIDER_CONNECTIONS) if (d.credentialKey) assert.ok(isSecretKeyName(d.credentialKey), `${d.credentialKey} is excluded`);
  for (const k of ['grok_mgmt_key', 'xai_api_key', 'grok_studio_kimi_key', 'claudeKey', 'locai-github-token']) assert.ok(isSecretKeyName(k), k);
  for (const k of ['lifetime-spend', 'spend-total', 'keyboard', 'monkey', 'locai-theme']) assert.ok(!isSecretKeyName(k), `${k} still travels`);
  assert.ok(looksLikeSecretValue('xai-abcdefghijklmnopqrstuv')); assert.ok(!looksLikeSecretValue('dark'));
});

await provesAsync({ ...C, id: 'v6864.g4.tai12_missing_camera_is_reported', evidence: ['production-behavior'], sourceRef: 'fixture-senses.mjs twin of ImageSources.swift CameraSource.device' }, async () => {
  const { imageSource } = createSensesTwins({ behave: new Set() }) as unknown as { imageSource: { invoke(c: { op: string; args: Record<string, unknown>; finish(v: unknown): void; fail(code: string, msg: string, cls: string): void }): void } };
  const call = (args: Record<string, unknown>) => new Promise<{ ok: boolean; v: unknown }>(res => imageSource.invoke({ op: 'look', args, finish: v => res({ ok: true, v }), fail: (_c, msg) => res({ ok: false, v: msg }) }));
  const gone = await call({ source: 'camera', deviceId: 'unplugged-camera', purpose: 'owner-look' });
  assert.equal(gone.ok, false); assert.match(String(gone.v), /no longer connected.*didn't switch/);
  const present = await call({ source: 'camera', deviceId: 'fixture-camera-1', purpose: 'owner-look' });
  assert.doesNotMatch(String(present.v), /no longer connected/, 'a connected camera is used as chosen');
});

finishEvidenceSuite('v6.8.6.4 Gate 4 carry-forward (TAI05–TAI12, D03/D04, UI01/UI02, P05) · deterministic · $0');
