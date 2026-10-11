// v6.6.6 §Audio — PRODUCTION-PATH audio delivery to the Gemini worker.
//
// §7 requires proof that the audio bytes are actually present in the real
// outbound Gemini request. So this drives the REAL worker sender and inspects
// the body that `fetch` was called with. Nothing is mocked except the network
// hop; the translation, the merge and the request assembly are production code.
//
// $0: fetch is replaced, so nothing leaves the machine.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { geminiParts, AUDIO_MIME } from '../src/utils/senders';
import {
  workerAcceptsAudio, resolveAudioCompatibility, audioPayloadFor,
  audioContentPart, supportedAudioFormats, formatSupported,
} from '../src/utils/audioWorker';

(globalThis as { window?: unknown }).window = { setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {} };
const realConsoleError = console.error.bind(console);
console.error = (...args: unknown[]) => { if (!String(args[0] ?? '').startsWith('[idb]')) realConsoleError(...args); };

let passed = 0, failed = 0;
const test = async (name: string, run: () => unknown | Promise<unknown>) => {
  try { await run(); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.error(`FAIL ${name}: ${e instanceof Error ? (e.stack ?? e.message).slice(0, 1500) : e}`); }
};
const src = (p: string) => readFileSync(p, 'utf8');

/* A recognisable byte pattern so "the audio reached the wire" is checkable. */
const CLIP_B64 = 'UklGRiQAAABXQVZFZm10IBAAAAABAAEAESUBACJWAQACABAAZGF0YQAAAAA=';

// ── The translation, on the real function ─────────────────────────────────
await test('§2: an OpenAI-compatible input_audio part becomes native inlineData', () => {
  const parts = geminiParts([
    { type: 'text', text: 'Annotate the lead guitar.' },
    audioContentPart(CLIP_B64, 'wav'),
  ]);
  assert.equal(parts.length, 2);
  assert.deepEqual(parts[0], { text: 'Annotate the lead guitar.' });
  assert.deepEqual(parts[1], { inlineData: { mimeType: 'audio/wav', data: CLIP_B64 } },
    'the bytes travel as inlineData on the existing generateContent path');
});

await test('§2: every documented container maps to a real mime type', () => {
  for (const fmt of ['wav', 'mp3', 'aac', 'ogg', 'flac', 'm4a']) {
    const parts = geminiParts([audioContentPart(CLIP_B64, fmt)]);
    const part = parts[0] as { inlineData?: { mimeType: string } };
    assert.ok(part.inlineData, `${fmt} must be carried`);
    assert.match(part.inlineData!.mimeType, /^audio\//, `${fmt} needs an audio mime type`);
  }
  assert.equal(AUDIO_MIME.m4a, 'audio/mp4', 'm4a is an MP4 container');
  assert.equal(formatSupported('WAV'), true, 'case must not decide support');
  assert.ok(supportedAudioFormats().includes('flac'));
});

await test('§2: an unknown format is DROPPED, never sent under a guessed type', () => {
  const parts = geminiParts([
    { type: 'text', text: 'here' },
    audioContentPart(CLIP_B64, 'amr'),
  ]);
  assert.equal(parts.length, 1, 'the unknown part is not carried');
  assert.equal(JSON.stringify(parts).includes(CLIP_B64), false,
    'bytes under the wrong mime type produce a confident answer about nothing');
});

// ── §7 — the REAL outbound request ────────────────────────────────────────
await test('§7: the audio bytes are present in the real outbound Gemini request', async () => {
  let body: Record<string, unknown> | null = null;
  let url = '';
  globalThis.fetch = (async (u: unknown, init?: { body?: unknown }) => {
    url = String(u);
    body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : null;
    return {
      ok: true, status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({ candidates: [{ content: { parts: [{ text: 'I hear a guitar.' }] }, finishReason: 'STOP' }], usageMetadata: {} }),
      text: async () => '{}',
    };
  }) as never;

  const { makeRunRoundtableSpeaker } = await import('../src/utils/senders');
  const run = makeRunRoundtableSpeaker({
    geminiKey: 'test-key', apiKey: '', claudeKey: '', kimiKey: '', openaiKey: '',
    mcpServers: [], pendingToolCalls: { current: [] },
    xaiPriceFor: () => null,
  } as never);

  await run({
    speaker: 'gemini',
    model: 'gemini-3.0-flash',
    system: 'You are a guitar transcriber.',
    messages: [{
      role: 'user',
      content: [
        { type: 'text', text: 'Listen to the supplied audio clip and annotate the lead guitar.' },
        audioContentPart(CLIP_B64, 'wav'),
      ],
    }],
    onChunk: () => {}, onFinishReason: () => {}, onCost: () => {},
  } as never).catch(() => { /* the body we need was captured before any settling */ });

  assert.ok(body, 'the worker path must have issued a request');
  const wire = JSON.stringify(body);
  /* THE ASSERTION THIS FIXTURE EXISTS FOR. */
  assert.ok(wire.includes(CLIP_B64), 'the audio bytes must be present in the outbound request');
  assert.ok(wire.includes('audio/wav'), 'carried under an audio mime type');
  assert.ok(wire.includes('inlineData'), 'as a native inline part');
  assert.ok(wire.includes('annotate the lead guitar'.slice(0, 20))
    || wire.includes('Listen to the supplied'), 'alongside the goal text');
  /* §4 — the existing endpoint, not a new transport. */
  assert.match(url, /generateContent/, 'the existing worker endpoint');
  assert.doesNotMatch(url, /interactions|streamGenerateContent/,
    'no Interactions migration and no streaming path');
});

await test('§8: text-only worker turns are unchanged, and same-role merging still works', async () => {
  let body: Record<string, unknown> | null = null;
  globalThis.fetch = (async (_u: unknown, init?: { body?: unknown }) => {
    body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : null;
    return {
      ok: true, status: 200, headers: { get: () => 'application/json' },
      json: async () => ({ candidates: [{ content: { parts: [{ text: 'ok' }] }, finishReason: 'STOP' }], usageMetadata: {} }),
      text: async () => '{}',
    };
  }) as never;

  const { makeRunRoundtableSpeaker } = await import('../src/utils/senders');
  const run = makeRunRoundtableSpeaker({
    geminiKey: 'k', apiKey: '', claudeKey: '', kimiKey: '', openaiKey: '',
    mcpServers: [], pendingToolCalls: { current: [] }, xaiPriceFor: () => null,
  } as never);

  await run({
    speaker: 'gemini', model: 'gemini-3.0-flash', system: 's',
    messages: [
      { role: 'user', content: 'first' },
      { role: 'user', content: 'second' },
      { role: 'assistant', content: 'reply' },
    ],
    onChunk: () => {}, onFinishReason: () => {}, onCost: () => {},
  } as never).catch(() => {});

  const contents = (body as { contents?: Array<{ role: string; parts: Array<{ text?: string }> }> })?.contents ?? [];
  assert.equal(contents.length, 2, 'consecutive same-role turns still merge — Gemini rejects them otherwise');
  assert.equal(contents[0].role, 'user');
  assert.match(String(contents[0].parts[0].text), /first\n\nsecond/, 'merged text is still concatenated');
  assert.equal(contents[1].role, 'model');
});

await test('§Audio: merging must not discard a clip attached to a merged turn', () => {
  /* The old merge concatenated `parts[0].text`, so anything that was not text
     in a merged turn vanished. Part lists merge now. */
  const senders = src('src/utils/senders.ts');
  assert.match(senders, /parts: Array<Record<string, unknown>>/, 'the worker merge carries structured parts');
  assert.doesNotMatch(senders, /last\.parts\[0\]\.text \+=/, 'the flattening merge must be gone');
});

// ── §3/§5/§10 — capability truth and honest crew cards ────────────────────
await test('§3: audioInput is registered only for exact proven Hub model pairs', () => {
  assert.equal(workerAcceptsAudio({ provider: 'gemini', model: 'gemini-3.8-flash' }), true);
  assert.equal(workerAcceptsAudio({ provider: 'gpt', model: 'gpt-audio-1.5' }), true);
  assert.equal(workerAcceptsAudio({ provider: 'gemini', model: 'gemini-2.5-flash-preview-09-2025' }), false,
    'family similarity is not capability proof');
  for (const p of ['anthropic', 'openai', 'xai', 'deepseek', 'kimi', 'zai', 'alibaba']) {
    assert.equal(workerAcceptsAudio({ provider: p, model: 'whatever' }), false,
      `${p} must not inherit a Gemini capability`);
  }
  assert.equal(workerAcceptsAudio({ provider: 'gemini', model: 'imagen-4' }), false,
    'a non-conversational Gemini model is not an audio worker');
});

await test('§5/§10: compatibility resolves before Run, with a crew-card badge', () => {
  const ok = resolveAudioCompatibility(
    { provider: 'gemini', model: 'gemini-3.8-flash' },
    { format: 'wav', hasRange: true, clipMaterialized: true },
  );
  assert.equal(ok.ok, true);
  assert.equal(ok.badge, 'Gemini gemini-3.8-flash · Audio ✓');

  const deaf = resolveAudioCompatibility(
    { provider: 'anthropic', model: 'claude-sonnet-5' },
    { format: 'wav', hasRange: true, clipMaterialized: true },
  );
  assert.equal(deaf.ok, false);
  assert.match(deaf.badge, /Audio unavailable$/);
  assert.match(deaf.reason, /cannot receive audio/);
  /* §10 — no hidden auto-substitution. */
  assert.match(deaf.reason, /will not substitute a different model/);

  const badFormat = resolveAudioCompatibility(
    { provider: 'gemini', model: 'gemini-3.8-flash' },
    { format: 'amr', hasRange: false, clipMaterialized: false },
  );
  assert.equal(badFormat.readiness, 'format-unsupported');

  /* A job with no audio is unaffected — no badge noise. */
  const plain = resolveAudioCompatibility({ provider: 'anthropic', model: 'claude-sonnet-5' }, null);
  assert.equal(plain.ok, true);
  assert.doesNotMatch(plain.badge, /Audio/);
});

await test('§6: the payload is the materialized clip, never the original file', () => {
  const uncut = audioPayloadFor({ range: { startSeconds: 30, endSeconds: 60 } }, '/original/interview.m4a');
  assert.equal(uncut.ok, false, 'a selected range with no clip is not ready');
  assert.match(uncut.error!, /original file is not a substitute/);

  const cut = audioPayloadFor(
    { range: { startSeconds: 30, endSeconds: 60 }, materialized: { path: '/ws/clip.wav', bytes: 10 } },
    '/original/interview.m4a',
  );
  assert.equal(cut.path, '/ws/clip.wav', 'the clip is the payload');

  /* No range means the whole file was the deliberate choice. */
  assert.equal(audioPayloadFor({}, '/original/interview.m4a').path, '/original/interview.m4a');

  const compat = resolveAudioCompatibility(
    { provider: 'gemini', model: 'gemini-3.8-flash' },
    { format: 'wav', hasRange: true, clipMaterialized: false },
  );
  assert.equal(compat.readiness, 'clip-not-materialized');
  assert.match(compat.reason, /whole file will not be sent in its place/);
});

await test('§4: no Interactions, streaming or provider-state machinery was added', () => {
  const senders = src('src/utils/senders.ts').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(senders, /interactions|previous_interaction_id/i);
  const worker = src('src/utils/audioWorker.ts').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(worker, /fetch\(|streamGenerateContent/, 'the resolver states policy; it does not call anything');
});

// ── Corrective §13.6/§13.7 — actual Hub assembly into the worker sender ────
await test('§13.6: the Hub worker route sends only the materialized clip to Gemini', async () => {
  const { newJob, runHubWorkerTurn } = await import('../src/utils/hub');
  const { makeRunRoundtableSpeaker } = await import('../src/utils/senders');
  let body: Record<string, unknown> | null = null;
  globalThis.fetch = (async (_u: unknown, init?: { body?: unknown }) => {
    body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : null;
    return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({ candidates: [{ content: { parts: [{ text: 'tab' }] }, finishReason: 'STOP' }], usageMetadata: {} }), text: async () => '{}' };
  }) as never;
  const job = newJob('Tab', '', 'Transcribe the attached clip', { audioSource: { name: 'full.wav', mimeType: 'audio/wav', format: 'wav', durationSeconds: 60, originalBytes: 999, originalBase64: 'RlVMTF9BVURJTw==', payloadBase64: CLIP_B64, startSeconds: 10, endSeconds: 20, materialized: true, path: '/inputs/audio/clip.wav', clipSha256: 'c'.repeat(64) } });
  const role = { id: 'r1', name: 'Listener', icon: '♪', kind: 'worker', provider: 'gemini', model: 'gemini-3.8-flash', ceilingUsd: 0, canWrite: false, tools: {}, brief: '' } as const;
  const task = { id: 't1', title: 'Transcribe clip', detail: 'Use only the scoped audio source', roleId: 'r1', status: 'doing', dependsOn: [], createdBy: 'you', order: 0, spendUsd: 0, requiresAudio: true } as const;
  const runTurn = makeRunRoundtableSpeaker({ geminiKey: 'test', apiKey: '', claudeKey: '', kimiKey: '', openaiKey: '', mcpServers: [], pendingToolCalls: { current: [] }, xaiPriceFor: () => null } as never);
  await runHubWorkerTurn({ runTurn, onSpend() {}, getConnections: () => [] }, job, role as never, task as never, 'system', 'make tablature', new AbortController().signal);
  const wire = JSON.stringify(body);
  assert.ok(wire.includes(CLIP_B64), 'selected derived bytes reached Gemini');
  assert.equal(wire.includes('RlVMTF9BVURJTw=='), false, 'full original bytes stayed out');
  assert.ok(wire.includes('inlineData') && wire.includes('make tablature'));
});

await test('§13.7: the Hub worker route keeps GPT-Audio-1.5 on Chat Completions', async () => {
  const { newJob, runHubWorkerTurn } = await import('../src/utils/hub');
  const { makeRunRoundtableSpeaker, roundtableTransportFor } = await import('../src/utils/senders');
  let captured: { messages?: unknown; opts?: Record<string, unknown> } = {};
  const sendCompatible = (async (_key: string, messages: unknown, opts: Record<string, unknown>, onChunk: (s: string) => void, _searching: unknown, onDone: (u: unknown) => void) => {
    captured = { messages, opts }; onChunk('tab'); onDone({ inputTokens: 0, outputTokens: 0, cost: 0 });
  }) as never;
  const deps = { geminiKey: '', apiKey: '', claudeKey: '', kimiKey: '', openaiKey: 'test', mcpServers: [], pendingToolCalls: { current: [] }, xaiPriceFor: () => null, sendCompatible };
  assert.equal(roundtableTransportFor('gpt', deps as never).wire, 'chat-completions');
  const job = newJob('Tab', '', 'Listen', { audioSource: { name: 'full.wav', mimeType: 'audio/wav', format: 'wav', durationSeconds: 30, originalBytes: 999, originalBase64: 'RlVMTF9BVURJTw==', payloadBase64: CLIP_B64, startSeconds: 5, endSeconds: 15, materialized: true, path: '/inputs/audio/clip.wav', clipSha256: 'c'.repeat(64) } });
  const role = { id: 'r1', name: 'Listener', icon: '♪', kind: 'worker', provider: 'gpt', model: 'gpt-audio-1.5', ceilingUsd: 0, canWrite: false, tools: { webSearch: true }, brief: '' } as const;
  const task = { id: 't1', title: 'Listen', detail: 'Scoped clip', roleId: 'r1', status: 'doing', dependsOn: [], createdBy: 'you', order: 0, spendUsd: 0, requiresAudio: true } as const;
  await runHubWorkerTurn({ runTurn: makeRunRoundtableSpeaker(deps as never), onSpend() {}, getConnections: () => [] }, job, role as never, task as never, 'system', 'make tablature', new AbortController().signal);
  const wire = JSON.stringify(captured.messages);
  assert.ok(wire.includes(CLIP_B64) && wire.includes('input_audio'));
  assert.equal(wire.includes('RlVMTF9BVURJTw=='), false);
  assert.equal(captured.opts?.apiBase, '/openai');
  assert.equal(captured.opts?.webSearch, false, 'hosted tools cannot move the audio turn to Responses');
});

await test('§13.6: unsupported workers block before the sender is called', async () => {
  const { newJob, runHubWorkerTurn } = await import('../src/utils/hub');
  const job = newJob('Tab', '', 'Listen', { audioSource: { name: 'clip.wav', mimeType: 'audio/wav', format: 'wav', durationSeconds: 10, originalBytes: 4, originalBase64: CLIP_B64, payloadBase64: CLIP_B64, startSeconds: 0, endSeconds: 10, materialized: true, path: '/inputs/audio/clip.wav' } });
  let called = false;
  const role = { id: 'r1', name: 'Writer', icon: 'W', kind: 'worker', provider: 'anthropic', model: 'claude-sonnet-5', ceilingUsd: 0, canWrite: false, tools: {}, brief: '' } as const;
  const task = { id: 't1', title: 'Listen', detail: '', roleId: 'r1', status: 'doing', dependsOn: [], createdBy: 'you', order: 0, spendUsd: 0, requiresAudio: true } as const;
  await assert.rejects(() => runHubWorkerTurn({ runTurn: async () => { called = true; }, onSpend() {}, getConnections: () => [] }, job, role as never, task as never, 's', 'u', new AbortController().signal), /cannot receive audio/);
  assert.equal(called, false);
});

console.log(`v6.6.6 audio worker delivery: ${passed} passed, ${failed} failed. $0 — fetch stubbed; nothing left the machine.`);
process.exit(failed ? 1 : 0);
