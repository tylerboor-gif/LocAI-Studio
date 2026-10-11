// v6.6.5 CHECKPOINT ONE — capability authority + transport truth.
//
// The v6.6.5 architecture acceptance sentence is:
//   "Provider offers ≠ LocAI implements ≠ UI exposes."
// These contracts hold those three apart and keep them synchronized. $0: no
// provider call, no network call.
import 'fake-indexeddb/auto';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  resolveInteractCapabilities, exposes, exposedCapabilities, imageIntakeVerdict,
  providerStatePolicy, INTERACT_CAPABILITY_IDS,
} from '../src/utils/interactCapabilities';
import { geminiParts } from '../src/utils/senders';
import type { ProviderKey } from '../src/types';

(globalThis as { window?: unknown }).window = { setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {} };
globalThis.fetch = async () => { throw new Error('Network forbidden in v6.6.5 contracts'); };

let passed = 0, failed = 0;
const test = (name: string, run: () => unknown) => {
  try { run(); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.error(`FAIL ${name}: ${e instanceof Error ? (e.stack ?? e.message).slice(0, 1600) : e}`); }
};
const src = (p: string) => readFileSync(p, 'utf8');
const ALL: ProviderKey[] = ['openai', 'xai', 'anthropic', 'gemini', 'deepseek', 'kimi', 'zai', 'alibaba'];

// ── §5 — the three truths never collapse ────────────────────────────────────
test('UI exposure never outruns the transport, for any provider or capability', () => {
  for (const p of ALL) {
    for (const model of ['', 'some-model', 'qwen3-vl-plus', 'deepseek-vl2', 'glm-4v']) {
      const caps = resolveInteractCapabilities(p, model);
      for (const id of INTERACT_CAPABILITY_IDS) {
        const v = caps[id];
        if (v.uiExposes) {
          assert.equal(v.transportImplements, true,
            `${p}/${model} exposes ${id} without implementing it`);
          assert.notEqual(v.providerOffers, false,
            `${p}/${model} exposes ${id} the provider documents as unavailable`);
        }
      }
    }
  }
});

test('providerOffers "unknown" does not suppress a capability we genuinely implement', () => {
  /* Z.ai has no first-party row in the ledger yet, so its offers column is
     `'unknown'`. Claude used to stand here and was promoted to a verified
     `true` in research pass 2 — the point of the test is the UNKNOWN case. */
  /* Kimi's hosted search is the standing UNKNOWN: the provider's own docs call
     the path transitional, so it is neither true nor false. */
  const caps = resolveInteractCapabilities('kimi', 'kimi-k3');
  assert.equal(caps.providerWebSearch.providerOffers, 'unknown', 'the provider itself calls it transitional');
  assert.equal(caps.inputImage.providerOffers, true, 'but K3 vision is verified');
  assert.equal(caps.inputImage.uiExposes, true, 'unknown elsewhere must never render as unsupported');
});

test('every unexposed capability carries a plain-sentence reason, never a bare code', () => {
  for (const p of ALL) {
    const caps = resolveInteractCapabilities(p, 'x');
    for (const id of INTERACT_CAPABILITY_IDS) {
      if (caps[id].uiExposes) continue;
      const why = caps[id].why ?? '';
      assert.ok(why.length > 12, `${p}/${id} has no usable reason`);
      assert.ok(/[a-z]\s[a-z]/i.test(why), `${p}/${id} reason is not a sentence: ${why}`);
    }
  }
});

// ── §8 — paperclip and paste agree ──────────────────────────────────────────
test('image intake verdict is the single answer the paperclip and Cmd+V both use', () => {
  /* v6.6.5 §32 gave Kimi K3 real vision, so the refusal case moved to a
     non-vision Moonshot id — model-specific, never provider-wide. */
  const kimi = resolveInteractCapabilities('kimi', 'moonshot-v1-8k');
  assert.equal(exposes(kimi, 'inputImage'), false);
  const refused = imageIntakeVerdict(kimi);
  assert.equal(refused.accept, false);
  assert.ok((refused.message ?? '').length > 12, 'a refused paste must explain itself');

  const gpt = resolveInteractCapabilities('openai', 'gpt-5.5');
  assert.equal(imageIntakeVerdict(gpt).accept, true);
});

test('Chat.tsx derives BOTH controls from the resolver, not from a catalog flag', () => {
  const chat = src('src/pages/Chat.tsx');
  assert.match(chat, /resolveInteractCapabilities/);
  assert.match(chat, /const imageIntake = imageIntakeVerdict\(interactCaps\)/);
  assert.match(chat, /\{imageIntake\.accept && \(/, 'the paperclip must read the verdict');
  assert.doesNotMatch(chat, /selectedModel\.supportsVision/, 'the old catalog flag must be gone');
  /* The paste handler must consult the verdict before setting an image. */
  const paste = chat.slice(chat.indexOf('onPaste={e =>'), chat.indexOf('onPaste={e =>') + 700);
  assert.match(paste, /imageIntake\.accept/, 'paste must not bypass the verdict');
});

// ── §11 — the Gemini multimodal repair ──────────────────────────────────────
test('geminiParts converts image_url data URIs to inlineData and keeps text as text', () => {
  assert.deepEqual(geminiParts('hello'), [{ text: 'hello' }]);
  const mixed = geminiParts([
    { type: 'text', text: 'what is this?' },
    { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAB' } },
  ]);
  assert.deepEqual(mixed, [
    { text: 'what is this?' },
    { inlineData: { mimeType: 'image/png', data: 'AAAB' } },
  ]);
});

test('an unrecognised part is dropped, never stringified into [object Object]', () => {
  const parts = geminiParts([{ type: 'audio_thing' } as never, { type: 'text', text: 'ok' }]);
  assert.deepEqual(parts, [{ text: 'ok' }]);
  assert.ok(!JSON.stringify(parts).includes('[object Object]'));
});

test('the Gemini Interact sender no longer flattens content to a single text part', () => {
  const senders = src('src/utils/senders.ts');
  assert.match(senders, /parts: geminiParts\(m\.content\)/, 'Interact must use the converter');
  assert.doesNotMatch(senders, /parts: \[\{ text: typeof m\.content === 'string'/,
    'the flattening that discarded every image must be gone');
});

test('Gemini streaming is recorded as unimplemented so no surface promises tokens', () => {
  const caps = resolveInteractCapabilities('gemini', 'gemini-3.6-flash');
  assert.equal(caps.streamingText.transportImplements, false);
  assert.equal(caps.streamingText.uiExposes, false);
  assert.equal(caps.streamingText.providerOffers, true, 'the provider does stream; we do not');
  assert.match(caps.streamingText.why ?? '', /does not implement/);
  assert.equal(caps.inputImage.uiExposes, true, 'but multimodal input is repaired');
});

// ── §10 — hosted tools stay tied to the tool registry ───────────────────────
test('a hosted tool is exposed only where the tool registry admits the exact model', () => {
  /* v6.6.6 reconciliation — Z.ai hosted web search WAS correctly hidden while
     `toolCapabilities` registered no such tool. v6.6.5.x added a real one
     (`web_search`, server execution, search-prime), so exposing it is now the
     correct behaviour and hiding it would be the defect. The rule this test
     exists to protect is unchanged: exposure follows the tool registry for the
     exact model, whatever that registry currently says. */
  const zai = resolveInteractCapabilities('zai', 'glm-4.6');
  assert.equal(zai.providerWebSearch.uiExposes, zai.providerWebSearch.transportImplements,
    'exposure must track the registry, not a hard-coded expectation');
  const unregistered = resolveInteractCapabilities('zai', 'glm-4.6').codeInterpreter;
  assert.equal(unregistered.uiExposes, false, 'a tool the registry does not admit stays hidden');
  assert.match(unregistered.why ?? '', /hosted tool|does not implement/);

  const gem = resolveInteractCapabilities('gemini', 'gemini-3.6-flash');
  assert.equal(gem.providerWebSearch.transportImplements, gem.providerWebSearch.uiExposes);
});

test('DeepSeek is not given OpenAI-style hosted-tool parity it does not have', () => {
  const ds = resolveInteractCapabilities('deepseek', 'deepseek-vl2');
  assert.equal(ds.codeInterpreter.uiExposes, false);
  assert.equal(ds.fileSearch.uiExposes, false);
  assert.equal(ds.imageGeneration.uiExposes, false);
  assert.equal(ds.functionCalling.uiExposes, true, 'function calling is real and stays');
});

test('image input narrows per model where the transport is model-specific', () => {
  assert.equal(exposes(resolveInteractCapabilities('deepseek', 'deepseek-vl2'), 'inputImage'), true);
  assert.equal(exposes(resolveInteractCapabilities('deepseek', 'deepseek-chat'), 'inputImage'), false,
    'a non-vision id must not inherit a sibling\'s capability');
});

test('Qwen and GLM vision are now REAL, and the row says what the wire says', () => {
  /* Superseded from v6.6.5 CP1, where this asserted the opposite. CP1 read
     utils/alibaba.ts and utils/zai.ts, saw images only in their generation
     endpoints, and concluded the Chat transports dropped them. A CP3 wire test
     drove the real senders and found the OpenAI-compatible path carries
     `image_url` parts unchanged. The registry follows the bytes.
     tests/v665-cp3.ts is the authority; this pins the resulting rows. */
  for (const [p, m] of [['alibaba', 'qwen3-vl-plus'], ['zai', 'glm-4.6v']] as const) {
    const v = resolveInteractCapabilities(p, m).inputImage;
    assert.equal(v.transportImplements, true);
    assert.equal(v.uiExposes, true);
    assert.equal(v.providerOffers, true, 'verified in the 2026-09-18 research');
  }
  /* Still model-specific: a text-only id of the same provider stays refused. */
  assert.equal(exposes(resolveInteractCapabilities('alibaba', 'qwen3-max'), 'inputImage'), false);
  assert.equal(exposes(resolveInteractCapabilities('zai', 'glm-4.6'), 'inputImage'), false);
});

// ── §2.3 / owner decision — continuation ids are accelerators, not authority ─
test('local continuity is universal and never replaced by provider state', () => {
  for (const p of ALL) {
    const caps = resolveInteractCapabilities(p, 'm');
    assert.equal(caps.localContinuity.transportImplements, true,
      `${p} must always be reconstructible from LocAI's own record`);
    assert.equal(caps.localContinuity.uiExposes, true);
  }
});

test('a provider continuation id is declared as a hint, with local state canonical', () => {
  const gpt = providerStatePolicy('openai');
  assert.equal(gpt.continuationAvailable, true);
  assert.equal(gpt.continuationUsed, true);
  assert.match(gpt.note, /canonical/i, 'the note must say local state is canonical');

  const gem = providerStatePolicy('gemini');
  assert.equal(gem.continuationUsed, false);
  assert.match(gem.note, /store=true is NOT adopted|not adopted/i,
    "Gemini's default retention must not become LocAI policy by silence");
  assert.equal(gem.providerRetains, 'unknown');
});

test('no provider claims retention we have not verified', () => {
  for (const p of ALL) {
    const s = providerStatePolicy(p);
    assert.notEqual(s.providerRetains, true, `${p} must not assert provider retention unverified`);
    if (s.continuationUsed) assert.equal(s.continuationAvailable, true);
  }
});

// ── §18 — Chat is the default; coding chrome is opt-in ──────────────────────
test('workspace capabilities are eligibility, not ambient Chat chrome', () => {
  const chat = resolveInteractCapabilities('openai', 'gpt-5.5');
  assert.match(chat.containedWorkspace.why ?? '', /Coding mode/);
  const coding = resolveInteractCapabilities('openai', 'gpt-5.5', { codingMode: true });
  assert.equal(coding.containedWorkspace.why, undefined);
  assert.equal(coding.containedWorkspace.uiExposes, true);
});

test('a tool switched off for the conversation says so rather than disappearing silently', () => {
  const on = resolveInteractCapabilities('gemini', 'gemini-3.6-flash');
  assert.equal(on.providerWebSearch.uiExposes, true);
  const off = resolveInteractCapabilities('gemini', 'gemini-3.6-flash', { disabledTools: ['webSearch'] });
  assert.match(off.providerWebSearch.why ?? '', /Switched off/);
});

test('exposedCapabilities is a stable, non-empty summary for the receipts surface', () => {
  for (const p of ALL) {
    const list = exposedCapabilities(resolveInteractCapabilities(p, 'm'));
    assert.ok(list.includes('inputText'), `${p} must at least accept text`);
    assert.ok(list.includes('localContinuity'));
  }
});

console.log(`v6.6.5 capability contracts: ${passed} passed, ${failed} failed. $0 — no provider or network call.`);
process.exit(failed ? 1 : 0);
