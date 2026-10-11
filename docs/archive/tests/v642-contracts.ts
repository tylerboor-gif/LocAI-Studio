// v6.4.2 targeted $0 contracts. Request-shape, pricing and pure-function
// fixtures for the new production paths only — no network, no rendered-component
// suite (§Phase 13: do not recreate a large new suite).
import { readFileSync } from 'node:fs';
import {
  buildProviderConnections, parseConfigValues, alibabaDeployment, describeAlibabaResolution,
  PROVIDER_CONNECTIONS, ALIBABA_REGIONS,
} from '../src/utils/providerConnections';
import {
  alibabaContext, buildQwenTextRequest, buildQwenImageSubmit, buildWanSubmit, validateWanMedia,
  dashScopeSize, extractQwenImageUrls, extractWanVideoUrl, wanBilledSeconds, extractTaskId,
  WAN_DURATION_SMART,
} from '../src/utils/alibaba';
import {
  qwenTextPricing, modelAvailableInRegion, resolveTimeTier, tierFor, tokenCost, videoCost,
  DEEPSEEK_FLASH_PRICING, registerProfile, profileFor, satisfies,
  capabilityState, capabilityLabel, capabilitySatisfies, adapterStreams, adapterCancellable,
} from '../src/utils/modelProfile';
import { seedProviderProfiles, QWEN3_8_FLASH, V642_PROFILES } from '../src/utils/providerProfiles';
import { providerBelongsIn, providerSurfacesFor } from '../src/utils/providerSurfaces';
import { providerForSpace, spaceForProvider, destinationFor } from '../src/globalNavigation';
import { navFor } from '../src/nav';
import { SPACE_ORDER } from '../src/spaces';
import { generationFilename } from '../src/utils/download';
import { aggregateLessons } from '../src/utils/telemetry';
import { readEnrichmentSettings, canEnrich, parseEnrichment, ENRICHMENT_DEFAULT } from '../src/utils/enrichment';
import { SPEAKER_META, SEAT_DEFAULTS } from '../src/utils/roundtable';
import { PROVIDER_TINT } from '../src/providerTints';
import { providerName } from '../src/utils/providerNames';
import { priceFor, setAlibabaPriceRegion } from '../src/utils/pricing';
import { rateFor } from '../src/utils/hubCost';
import { TOOL_CAPABILITIES } from '../src/utils/toolCapabilities';
import { MCP_SUPPORT } from '../src/utils/mcp';
import { STRUCTURED_SUPPORT } from '../src/utils/structuredOutput';
import { V642_ROSTERS, V642_CREATIVE_ROSTERS } from '../src/utils/providerProfiles';
import { validateZaiVideo } from '../src/utils/zai';
import {
  buildDeepSeekRequest, buildDeepSeekTools, deepSeekOutputText, deepSeekUsage,
  DEEPSEEK_INPUT_TYPES, DEEPSEEK_FUNCTION_NAME,
} from '../src/utils/deepseek';
import { mediatedAssetUrl, MEDIATED_ASSET_ORIGINS } from '../src/utils/remoteAsset';
import { resolveRoster, eligibleIds, rosterLabel, providerSelectable } from '../src/utils/rosters';
import { newProviderTransport } from '../src/utils/newProviderChat';
import { chatCompletionsEndpoint, serializeClientToolsForChat, sendChatMessage } from '../src/utils/api';
import { makeRunRoundtableSpeaker, roundtableTransportFor } from '../src/utils/senders';
import { recommendModels, selectRecommendation } from '../src/utils/recommendations';

let passed = 0;
const test = (name: string, fn: () => void) => {
  try { fn(); passed += 1; console.log(`PASS ${name}`); }
  catch (e) { console.error(`FAIL ${name}\n  ${e instanceof Error ? e.message : String(e)}`); process.exitCode = 1; }
};
const pendingTests: Promise<void>[] = [];
const testAsync = (name: string, fn: () => Promise<void>) => {
  pendingTests.push(fn().then(() => { passed += 1; console.log(`PASS ${name}`); }).catch(e => {
    console.error(`FAIL ${name}\n  ${e instanceof Error ? e.message : String(e)}`); process.exitCode = 1;
  }));
};
const assert = (ok: unknown, message: string) => { if (!ok) throw new Error(message); };
const equal = (a: unknown, b: unknown, message: string) => assert(JSON.stringify(a) === JSON.stringify(b), `${message}: got ${JSON.stringify(a)}`);
const near = (a: number, b: number, message: string) => assert(Math.abs(a - b) < 1e-9, `${message}: got ${a}, expected ${b}`);

const CTX = alibabaContext({ apiKey: 'sk-test', config: { region: 'ap-southeast-1', workspaceId: 'llm-abc' } });
assert(CTX.ok, 'fixture context should resolve');
const ctx = (CTX as { ok: true; ctx: Parameters<typeof buildQwenImageSubmit>[0] }).ctx;

// ── §11/§12 connection + deployment ──────────────────────────────────────────

test('Alibaba needs region and workspace before it counts as connected', () => {
  const partial = buildProviderConnections({ alibaba: 'sk-x' }, { alibaba: JSON.stringify({ region: 'us-east-1' }) });
  const a = partial.find(c => c.id === 'alibaba')!;
  assert(a.credentialPresent, 'key is present');
  assert(!a.configComplete, 'workspace is missing');
  assert(!a.connected && a.locked, 'a half-configured provider must not report connected');
  const full = buildProviderConnections({ alibaba: 'sk-x' }, { alibaba: JSON.stringify({ region: 'us-east-1', workspaceId: 'llm-1' }) });
  assert(full.find(c => c.id === 'alibaba')!.connected, 'complete config connects');
});

test('key-only providers are unaffected by the config schema', () => {
  const states = buildProviderConnections({ xai: 'xai-test', deepseek: 'ds-test' });
  equal(states.map(x => x.id), ['xai', 'openai', 'gemini', 'anthropic', 'kimi', 'deepseek', 'zai', 'alibaba'], 'provider order');
  assert(states.find(x => x.id === 'xai')?.connected, 'xAI connects on key alone');
  assert(states.find(x => x.id === 'deepseek')?.connected, 'DeepSeek connects on key alone');
  assert(states.find(x => x.id === 'openai')?.locked, 'OpenAI stays locked');
});

test('v6.4.1 legacy single-value config still loads', () => {
  const d = PROVIDER_CONNECTIONS.find(x => x.id === 'alibaba')!;
  equal(parseConfigValues(d, 'International'), { region: 'International' }, 'legacy value preserved, not dropped');
  equal(parseConfigValues(d, ''), {}, 'empty config');
  equal(parseConfigValues(d, '{"region":"cn-beijing","workspaceId":"w1"}'), { region: 'cn-beijing', workspaceId: 'w1' }, 'json config');
});

test('endpoint derives from declared values only, and rejects a legacy pseudo-region', () => {
  // v6.4.3 (§4) — the browser calls LocAI's own origin; the workspace host is
  // reconstructed server-side and retained here only for diagnostics.
  equal(alibabaDeployment({ region: 'ap-northeast-1', workspaceId: 'llm-9' })?.baseUrl,
    '/alibaba-api/ap-northeast-1/llm-9', 'same-origin mediated base');
  equal(alibabaDeployment({ region: 'ap-northeast-1', workspaceId: 'llm-9' })?.directHost,
    'https://llm-9.ap-northeast-1.maas.aliyuncs.com', 'upstream host retained for diagnostics');
  assert(alibabaDeployment({ region: 'International', workspaceId: 'llm-9' }) === null, 'legacy pseudo-region is not a region');
  assert(alibabaDeployment({ region: 'ap-northeast-1', workspaceId: '' }) === null, 'no workspace, no endpoint');
  const r = describeAlibabaResolution({ region: 'us-east-1', workspaceId: '' });
  assert(r.mediatedBase.includes('cannot derive'), 'diagnostics explain what is missing');
  assert(r.regionScope === 'Global', 'diagnostics report the resolved scope');
  equal(ALIBABA_REGIONS.length, 6, 'six real regions');
});

test('missing credentials produce a diagnostic, never a silent call', () => {
  const bad = alibabaContext({ apiKey: '', config: { region: 'us-east-1', workspaceId: 'w' } });
  assert(!bad.ok, 'no key must not resolve');
  const noWorkspace = alibabaContext({ apiKey: 'k', config: { region: 'us-east-1' } });
  assert(!noWorkspace.ok && 'resolved' in noWorkspace && noWorkspace.resolved.workspace === '(not set)', 'reports what is unset');
});

// ── §18 Qwen text ────────────────────────────────────────────────────────────

test('Qwen text request drops malformed tools and never emits an empty type', () => {
  const req = buildQwenTextRequest({
    model: 'qwen3.8-flash',
    messages: [{ role: 'user', content: 'hi' }],
    tools: [
      { type: 'function', function: { name: 'read_file', parameters: { type: 'object' } } },
      { function: { name: '', parameters: {} } },
      { function: { name: 'bad name!', parameters: {} } },
    ],
  });
  equal(req.tools?.length, 1, 'only the valid tool survives');
  equal(req.tools?.[0].type, 'function', 'type is always function');
  assert(!JSON.stringify(req).includes('"type":""'), 'no empty tool type is ever serialized');
  assert(req.stream === undefined, 'absent options stay absent rather than defaulting');
});

test('Qwen live compatible path applies the same tool guard and exact endpoint', () => {
  const tools = serializeClientToolsForChat('alibaba', [
    { name: 'read_file', description: 'read', parameters: { type: 'object' } },
    { name: '', description: 'bad', parameters: {} },
    { name: 'bad name!', description: 'bad', parameters: {} },
  ]);
  equal(tools.length, 1, 'only the valid production tool survives');
  equal(tools[0].type, 'function', 'production tool type is function');
  equal(chatCompletionsEndpoint('https://w.ap-northeast-1.maas.aliyuncs.com/compatible-mode'),
    'https://w.ap-northeast-1.maas.aliyuncs.com/compatible-mode/v1/chat/completions', 'Qwen version appears once');
  equal(chatCompletionsEndpoint('/zai/api/paas/v4'), '/zai/api/paas/v4/chat/completions', 'Z.ai uses its native v4 path');
});

testAsync('Roundtable and Hub dispatch every new provider to its own production transport', async () => {
  const calls: Array<{ transport: string; key: string; base?: string }> = [];
  const fakeCompatible = (async (...args: Parameters<typeof sendChatMessage>) => {
    calls.push({ transport: 'compatible', key: args[0], base: args[2].apiBase });
    args[5]({ inputTokens: 1, outputTokens: 1, cost: 0 });
  }) as typeof sendChatMessage;
  const fakeDeepSeek = (async (...args: Parameters<typeof sendChatMessage>) => {
    calls.push({ transport: 'deepseek-responses', key: args[0] });
    args[5]({ inputTokens: 1, outputTokens: 1, cost: 0 });
  }) as typeof sendChatMessage;
  const deps = {
    apiKey: 'x', openaiKey: 'o', geminiKey: 'g', kimiKey: 'k', claudeKey: 'c',
    deepseekKey: 'ds-own', zaiKey: 'zai-own', alibabaKey: 'qwen-own',
    alibabaApiBase: 'https://workspace.ap-northeast-1.maas.aliyuncs.com/compatible-mode',
    mcpServers: [], pendingToolCalls: { current: [] }, xaiPriceFor: () => null,
    sendCompatible: fakeCompatible, sendDeepSeek: fakeDeepSeek,
  };
  const run = makeRunRoundtableSpeaker(deps);
  const baseArgs = {
    model: '', system: '', messages: [{ role: 'user' as const, content: 'hi' }],
    onChunk: () => {}, onCost: () => {}, signal: new AbortController().signal,
  };
  await run({ ...baseArgs, speaker: 'deepseek', model: 'deepseek-flash' });
  await run({ ...baseArgs, speaker: 'zai', model: 'glm-5.3-flash' });
  await run({ ...baseArgs, speaker: 'alibaba', model: 'qwen3.8-flash' });
  equal(calls, [
    { transport: 'deepseek-responses', key: 'ds-own' },
    { transport: 'compatible', key: 'zai-own', base: '/zai/api/paas/v4' },
    { transport: 'compatible', key: 'qwen-own', base: 'https://workspace.ap-northeast-1.maas.aliyuncs.com/compatible-mode' },
  ], 'new-provider dispatch');
  equal(roundtableTransportFor('deepseek', deps).provider, 'deepseek', 'DeepSeek route identity');
  equal(roundtableTransportFor('zai', deps).provider, 'zai', 'Z.ai route identity');
  equal(roundtableTransportFor('alibaba', deps).provider, 'alibaba', 'Alibaba route identity');
});

// ── §19 Qwen Image ───────────────────────────────────────────────────────────

test('Qwen Image submits synchronously on the multimodal path with asterisk sizes', () => {
  const plan = buildQwenImageSubmit(ctx, { model: 'qwen-image-3.0', prompt: 'a fox', size: '1024x1024', n: 3 });
  /* v6.4.3.2 (§2.1) — the MULTIMODAL endpoint, because that is the protocol
     this request body belongs to. v6.4.3 sent this body to the async
     image-generation URL and then parsed for that endpoint's response shape,
     which is why a successful generation reported "no image URL". */
  assert(plan.url.endsWith('/api/v1/services/aigc/multimodal-generation/generation'), `multimodal path: ${plan.url}`);
  /* v6.4.4 (§3.3) — SUPERSEDED. Qwen Image is a SYNCHRONOUS multimodal
     contract; the async header is what the owner's live 403 rejected
     ("current user api does not support asynchronous calls"). Its absence is
     now the contract, asserted positively in the v6.4.4 suite. */
  assert(!('X-DashScope-Async' in plan.headers), 'no async header on the synchronous Qwen contract');
  assert(plan.url.startsWith('/alibaba-api/ap-southeast-1/llm-abc'), 'submits through the mediated same-origin base');
  const params = plan.body.parameters as Record<string, unknown>;
  equal(params.size, '1024*1024', 'DashScope uses the asterisk encoding');
  /* v6.4.5 owner smoke superseded the earlier omission: the proven synchronous
     multimodal contract accepts 1–6 outputs and serializes `n`. */
  equal(params.n, 3, 'owner-proven output count');
  equal(dashScopeSize('2048X2048'), '2048*2048', 'normalises either case');
});

test('Qwen Image refuses more than 3 references instead of truncating', () => {
  let refused = false;
  try { buildQwenImageSubmit(ctx, { model: 'qwen-image-3.0', prompt: 'p', n: 99, images: ['a', 'b', 'c', 'd', 'e'] }); } catch { refused = true; }
  assert(refused, 'over-capacity composition must fail before the provider call');
});

test('image results extract from results[]', () => {
  equal(extractQwenImageUrls({ taskId: 't', status: 'SUCCEEDED', output: { results: [{ url: 'u1' }, { url: 'u2' }] } }), ['u1', 'u2'], 'urls');
  equal(extractTaskId({ output: { task_id: 'task-1' } }), 'task-1', 'task id');
});

// ── §20 Wan combination rules ────────────────────────────────────────────────

test('Wan rejects the documented impossible combinations before calling', () => {
  assert(validateWanMedia([{ type: 'first_frame', url: 'a' }, { type: 'reference_image', url: 'b' }]) !== null, 'frame + reference is mutually exclusive');
  assert(validateWanMedia([{ type: 'file', url: 'a' }, { type: 'link', url: 'b' }]) !== null, 'file + link is mutually exclusive');
  assert(validateWanMedia(Array.from({ length: 11 }, () => ({ type: 'reference_image' as const, url: 'x' }))) !== null, 'reference_image caps at 10');
  assert(validateWanMedia([], '') !== null, 'neither prompt nor media is not a request');
});

test('Wan accepts the documented valid combinations', () => {
  assert(validateWanMedia([], 'a prompt') === null, 'text-to-video needs no media');
  assert(validateWanMedia([{ type: 'first_frame', url: 'a' }, { type: 'last_frame', url: 'b' }]) === null, 'first + last is valid');
  assert(validateWanMedia([{ type: 'reference_image', url: 'a' }, { type: 'reference_video', url: 'b' }, { type: 'reference_audio', url: 'c' }]) === null, 'references combine');
  assert(validateWanMedia([{ type: 'file', url: 'a' }, { type: 'reference_image', url: 'b' }]) === null, 'file combines with references');
});

test('Wan submit clamps duration, preserves smart duration, and refuses invalid media', () => {
  const plan = buildWanSubmit(ctx, { model: 'wan3.0-video-prime', prompt: 'p', duration: 99 });
  assert(!('error' in plan), 'valid request');
  equal(((plan as { body: Record<string, unknown> }).body.parameters as Record<string, unknown>).duration, 30, 'clamped to 30s');
  const smart = buildWanSubmit(ctx, { model: 'wan3.0-video-prime', prompt: 'p', duration: WAN_DURATION_SMART });
  equal(((smart as { body: Record<string, unknown> }).body.parameters as Record<string, unknown>).duration, -1, 'smart duration is preserved, not clamped');
  const bad = buildWanSubmit(ctx, { model: 'wan3.0-video-prime', prompt: 'p', media: [{ type: 'first_frame', url: 'a' }, { type: 'link', url: 'b' }] });
  assert('error' in bad, 'invalid combination is refused locally, not sent');
  const ok = buildWanSubmit(ctx, { model: 'wan3.0-video-prime', prompt: 'p' }) as { url: string; headers: Record<string, string> };
  assert(ok.url.endsWith('/api/v1/services/aigc/video-generation/video-synthesis'), 'video path');
  equal(ok.headers['X-DashScope-Async'], 'enable', 'HTTP video is async-only');
});

test('video output and billed seconds extract from the task', () => {
  const task = { taskId: 't', status: 'SUCCEEDED' as const, output: { video_url: 'v' }, usage: { output_video_duration: 7 } };
  equal(extractWanVideoUrl(task), 'v', 'video url');
  equal(wanBilledSeconds(task), 7, 'billed seconds come from usage, not the request');
  equal(wanBilledSeconds({ taskId: 't', status: 'SUCCEEDED' }), null, 'absent usage is null, not zero');
});

// ── §14/§21 region-aware pricing and availability ───────────────────────────

test('Qwen price resolves from region; Singapore is the expensive one', () => {
  near(qwenTextPricing('ap-southeast-1').inputPerMTok!, 0.15, 'Singapore input');
  near(qwenTextPricing('ap-southeast-1').outputPerMTok!, 0.47, 'Singapore output');
  near(qwenTextPricing('us-east-1').inputPerMTok!, 0.113, 'standard input');
  near(qwenTextPricing('ap-northeast-1').outputPerMTok!, 0.382, 'standard output');
  assert(qwenTextPricing('ap-southeast-1').inputPerMTok! > qwenTextPricing('us-east-1').inputPerMTok!, 'Singapore costs more');
});

test('model availability is per model per region, not per provider', () => {
  equal(modelAvailableInRegion('qwen-image-3.0', 'us-east-1'), false, 'Qwen Image is not offered in Virginia');
  equal(modelAvailableInRegion('qwen-image-3.0', 'ap-northeast-1'), true, 'Qwen Image is offered in Tokyo');
  equal(modelAvailableInRegion('wan3.0-video-prime', 'us-east-1'), true, 'Wan video is offered in Virginia');
  equal(modelAvailableInRegion('unknown-model', 'us-east-1'), 'unknown', 'an uncharacterised model is unknown, not false');
});

test('profile lookup resolves regional pricing', () => {
  seedProviderProfiles();
  const sg = profileFor('alibaba', 'qwen3.8-flash', 'ap-southeast-1')!;
  const us = profileFor('alibaba', 'qwen3.8-flash', 'us-east-1')!;
  near(sg.pricing!.inputPerMTok!, 0.15, 'Singapore profile price');
  near(us.pricing!.inputPerMTok!, 0.113, 'Virginia profile price');
  equal(us.deployment?.region, 'us-east-1', 'deployment recorded on the profile');
});

// ── §24 DeepSeek time tiers ──────────────────────────────────────────────────

test('DeepSeek peak is exactly double off-peak, on the documented windows', () => {
  // Tuesday 2026-09-08, 02:00 UTC — inside 01:00-04:00 on a weekday.
  equal(resolveTimeTier(DEEPSEEK_FLASH_PRICING, new Date('2026-09-08T02:00:00Z')), 'peak', 'weekday peak window');
  equal(resolveTimeTier(DEEPSEEK_FLASH_PRICING, new Date('2026-09-08T05:00:00Z')), 'off-peak', 'weekday gap between windows');
  equal(resolveTimeTier(DEEPSEEK_FLASH_PRICING, new Date('2026-09-08T07:00:00Z')), 'peak', 'second weekday window');
  equal(resolveTimeTier(DEEPSEEK_FLASH_PRICING, new Date('2026-09-12T02:00:00Z')), 'off-peak', 'Saturday is always off-peak');
  equal(resolveTimeTier(DEEPSEEK_FLASH_PRICING, new Date('2026-09-13T07:00:00Z')), 'off-peak', 'Sunday is always off-peak');
  const peak = tierFor(DEEPSEEK_FLASH_PRICING, new Date('2026-09-08T02:00:00Z'));
  const off = tierFor(DEEPSEEK_FLASH_PRICING, new Date('2026-09-12T02:00:00Z'));
  near(peak.inputPerMTok!, off.inputPerMTok! * 2, 'input doubles at peak');
  near(peak.outputPerMTok!, off.outputPerMTok! * 2, 'output doubles at peak');
});

test('unpriced work is Unknown, never $0', () => {
  const known = tokenCost({ basis: 'tokens', inputPerMTok: 0.15, outputPerMTok: 0.6 }, 1_000_000, 1_000_000);
  near(known.usd!, 0.75, 'measured cost');
  equal(known.classification, 'measured', 'classified measured');
  const unknown = tokenCost(undefined, 1000, 1000);
  equal(unknown.usd, null, 'no rate yields null, not zero');
  equal(unknown.classification, 'unknown', 'classified unknown');
  equal(videoCost({ basis: 'video-seconds' }, 10).usd, null, 'no per-second rate yields null');
  const cached = tokenCost({ basis: 'tokens', inputPerMTok: 0.15, outputPerMTok: 0.6, cachedInputPerMTok: 0.003 }, 1_000_000, 0, 1_000_000);
  near(cached.usd!, 0.003, 'a full cache hit bills the cached rate, not the miss rate');
});

// ── §13 profile rules ────────────────────────────────────────────────────────

test('unknown stays unknown and is not eligible', () => {
  seedProviderProfiles();
  equal(QWEN3_8_FLASH.tools.hostedWebSearch, 'unknown', 'contested capability is unknown, not guessed');
  assert(!satisfies(QWEN3_8_FLASH, { tool: 'hostedWebSearch' }), 'unknown never satisfies a hard requirement');
  assert(satisfies(QWEN3_8_FLASH, { tool: 'functionCalling' }), 'a verified capability does satisfy');
  const img = profileFor('alibaba', 'qwen-image-3.0')!;
  assert(!satisfies(img, { creative: 'text-to-image', region: 'us-east-1' }), 'region gates creative eligibility');
  assert(satisfies(img, { creative: 'text-to-image', region: 'ap-northeast-1' }), 'available region is eligible');
  registerProfile({ ...QWEN3_8_FLASH, id: 'tmp-probe' });
  assert(profileFor('alibaba', 'tmp-probe') !== null, 'registry round-trips');
});

test('Wan 3.0 is recorded as preview and every profile declares a lifecycle', () => {
  assert(V642_PROFILES.every(p => !!p.lifecycle), 'lifecycle declared');
  equal(V642_PROFILES.find(p => p.id === 'wan3.0-video-prime')!.lifecycle, 'preview', 'Wan 3.0 is preview');
  const glmImage = V642_PROFILES.find(p => p.id === 'glm-image')!;
  equal(glmImage.creative, ['text-to-image'], 'GLM-Image is T2I only — no edit path');
  const cog = V642_PROFILES.find(p => p.id === 'cogvideox-3')!;
  assert(!(cog.creative ?? []).includes('reference-to-video'), 'Z.ai exposes no reference-to-video');
});

// ── §4 capability-driven visibility ──────────────────────────────────────────

test('Generate lists only providers with creative workflows', () => {
  assert(!providerBelongsIn('deepseek', 'generate'), 'DeepSeek is text-only and must not appear in Generate');
  assert(!providerBelongsIn('anthropic', 'generate'), 'Anthropic has no creative surfaces');
  assert(!providerBelongsIn('kimi', 'generate'), 'Kimi has no creative surfaces');
  assert(providerBelongsIn('deepseek', 'interact'), 'DeepSeek belongs in Interact');
  assert(providerBelongsIn('zai', 'generate') && providerBelongsIn('alibaba', 'generate'), 'Z.ai and Alibaba have creative surfaces');
  assert(providerBelongsIn('anthropic', 'accounts'), 'Accounts shows every configurable provider');
});

test('a locked provider offers no children even once its routes exist', () => {
  const rows = providerSurfacesFor('interact', { xai: true });
  const locked = rows.find(r => r.id === 'deepseek')!;
  assert(locked.locked, 'an unconnected provider is locked');
  assert(locked.hasPages, 'DeepSeek now has real Interact routes');
  // The nav must still expose NO children for it: a locked parent is the
  // connection affordance, and a child that routes into a keyless space is the
  // v6.4.1 defect this replaced.
  const sidebar = readFileSync('src/components/StudioSidebar.tsx', 'utf8');
  assert(sidebar.includes('items: s.locked || !s.hasPages ? [] : s.items'), 'locked or unbacked providers expose no children');
  const xai = rows.find(r => r.id === 'xai')!;
  assert(xai.items.length > 0 && !xai.locked, 'a connected provider with routes exposes them');
  const connected = providerSurfacesFor('interact', { deepseek: true }).find(r => r.id === 'deepseek')!;
  assert(!connected.locked && connected.items.length === 2, 'connected DeepSeek exposes Chat and Code');
});

test('new provider spaces are routed consistently across the navigation model', () => {
  for (const s of ['deepseek', 'zai', 'alibaba'] as const) {
    equal(providerForSpace(s), s, `${s} space maps to its provider`);
    equal(spaceForProvider(s), s, `${s} provider maps to its space`);
    equal(destinationFor(`${s}-chat`, s), 'interact', `${s} chat is an Interact page`);
    equal(destinationFor(`${s}-account`, s), 'accounts', `${s} account is an Accounts page`);
    assert(navFor(s).some(g => g.label === 'Interact'), `${s} has an Interact group`);
    assert(SPACE_ORDER.includes(s), `${s} is in the space order`);
  }
  // §22 — DeepSeek must never present a creative branch.
  assert(!navFor('deepseek').some(g => g.label === 'Generate'), 'DeepSeek has no Generate group at all');
  assert(navFor('zai').some(g => g.label === 'Generate'), 'Z.ai has a Generate group');
  assert(navFor('alibaba').some(g => g.label === 'Generate'), 'Alibaba has a Generate group');
  equal(destinationFor('alibaba-image', 'alibaba'), 'generate', 'Qwen Image is a Generate page');
  equal(destinationFor('zai-video', 'zai'), 'generate', 'CogVideoX is a Generate page');
  // Every nav route must be classified; an unclassified page falls to Accounts.
  for (const s of ['deepseek', 'zai', 'alibaba'] as const) {
    for (const g of navFor(s)) {
      for (const i of g.items) {
        if (i.page === 'gallery' || i.page === 'releases') continue;
        const d = destinationFor(i.page, s);
        assert(d === 'interact' || d === 'generate' || d === 'accounts', `${i.page} is classified (got ${d})`);
      }
    }
  }
});

// ── §9 filename vs dedupe identity ───────────────────────────────────────────

test('the human filename is readable and carries no extension', () => {
  /* v6.5.1 SUPERSEDES the v6.4.2 prompt-slug filename contract.
     v6.4.2 asserted `grok-image-a-red-fox-in-the` plus an ISO-like timestamp.
     Prompt belongs in embedMetadata (PNG iTXt / JPEG COM), not Downloads names.
     Format is now {provider-mode}-{MMDDYYYY}{HHMMSSmmm}. */
  const name = generationFilename('grok-image', { prompt: 'A red fox in the snow!', at: Date.parse('2026-09-11T14:23:00') });
  assert(!/red-fox/.test(name), `prompt must not appear in the filename: ${name}`);
  assert(/^grok-image-\d{8}\d{6,9}/.test(name), `opaque date-id filename: ${name}`);
  assert(!/\.(png|jpg|webp)$/.test(name), 'extension is applied from sniffed bytes, not guessed here');
  assert(generationFilename('x', { prompt: 'p', index: 1, total: 4 }).endsWith('-2of4'), 'result-set sequence');
  assert(!generationFilename('x', { prompt: 'p' }).includes('undefined'), 'no undefined leaks into a filename');
  const src = readFileSync('src/components/ResultStage.tsx', 'utf8');
  assert(src.includes('claimAutoDownload(`result:${resultId}`)'), 'the dedupe claim still keys on the immutable id');
  assert(src.includes('generationFilename('), 'and the filename is a separate concern');
});

// ── §15 telemetry layering ───────────────────────────────────────────────────

test('an ordinary call is an execution, not a task success', () => {
  // No outcomes recorded: completion must be null (unknown), never 0 or 1.
  const rows = aggregateLessons('model');
  for (const r of rows) {
    if (r.tasks === 0) assert(r.completionRate === null, 'no outcomes means no completion rate, not 0%');
  }
  assert(Array.isArray(rows), 'aggregation returns rows');
});

test('recommendations are deterministic, gated, explained and user-overridable', () => {
  seedProviderProfiles();
  const connections = buildProviderConnections({ deepseek: 'ds', zai: 'z' });
  const catalogs = {
    deepseek: [{ id: 'deepseek-flash', label: 'DeepSeek V4.1 Flash' }],
    zai: [{ id: 'glm-5.3-flash', label: 'GLM-5.3-Flash' }],
  };
  const need = { taskClass: 'implementation coding', modality: 'text' as const };
  const first = recommendModels(catalogs, connections, need, { 'zai::glm-5.3-flash': { pinned: true } });
  const second = recommendModels(catalogs, connections, need, { 'zai::glm-5.3-flash': { pinned: true } });
  equal(first.map(x => [x.id, x.score, x.reasons]), second.map(x => [x.id, x.score, x.reasons]), 'same evidence yields the same ranking');
  assert(first.every(x => x.eligible && x.reasons.length > 0), 'survivors carry visible reasons');
  equal(first[0].provider, 'zai', 'an explicit user preference affects ranking');
  const chosen = selectRecommendation(first, first[1].id);
  assert(chosen.userOverrode && chosen.candidate?.id === first[1].id, 'a different user choice is preserved as an override');
});

// ── §16 enrichment defaults ──────────────────────────────────────────────────

test('enrichment is off by default and never silently falls back', () => {
  equal(ENRICHMENT_DEFAULT.enabled, false, 'default OFF');
  assert(!canEnrich(ENRICHMENT_DEFAULT, true), 'disabled means disabled even when a local model exists');
  assert(!canEnrich({ enabled: true, source: { kind: 'local', model: 'llama' } }, false), 'an unavailable local model does not fall back to cloud');
  assert(canEnrich({ enabled: true, source: { kind: 'local', model: 'llama' } }, true), 'available local model may enrich');
  const parsed = parseEnrichment('```json\n{"taskClass":"refactor","failureClass":""}\n```', 'ollama');
  equal(parsed.fields.taskClass, 'refactor', 'parses fenced json');
  assert(!('failureClass' in parsed.fields), 'empty strings are not stored as findings');
  equal(parsed.derivedFields, ['taskClass'], 'every produced field is marked model-derived');
  equal(parseEnrichment('not json', 'x').derivedFields, [], 'unparseable output yields nothing, not guesses');
});


// ── §18/§23/§26 provider integration (union extension) ──────────────────────

test('the new providers are first-class across every multi-provider registry', () => {
  for (const s of ['deepseek', 'zai', 'alibaba'] as const) {
    assert(SPEAKER_META[s]?.label, `${s} has speaker meta`);
    /* v6.5.1 SUPERSEDES the universal 2048 seat default. Output caps come from
       the exact model contract; seats still share a temperature default. */
    assert(typeof SEAT_DEFAULTS[s]?.temperature === 'number', `${s} has a temperature default`);
    assert(!('maxTokens' in SEAT_DEFAULTS[s]), `${s} does not own a hidden output cap`);
    assert(!!PROVIDER_TINT[s], `${s} has a registered tint`);
    assert(providerName(s) !== 'A model', `${s} resolves to a real display name, not a placeholder`);
  }
  // No seat may inherit another provider's effort setting by falling through.
  assert(SEAT_DEFAULTS.zai.effort === undefined, 'GLM has thinking permanently on and exposes no effort switch');
});

test('pricing resolves the new providers and never invents a rate', () => {
  const ds = priceFor('deepseek', 'deepseek-flash');
  assert(ds.rate !== null, 'DeepSeek priced');
  assert(/peak/.test(ds.note ?? ''), 'the tier is named in the note, since the same model quotes two prices');
  assert(priceFor('deepseek', 'not-a-deepseek-model').rate === null, 'an unknown model is null, not a guess');
  setAlibabaPriceRegion('us-east-1');
  near(priceFor('alibaba', 'qwen3.8-flash').rate![0], 0.113, 'Alibaba priced from the connected region');
  setAlibabaPriceRegion(null);
  const noRegion = priceFor('alibaba', 'qwen3.8-flash');
  near(noRegion.rate![0], 0.15, 'with no region resolved it quotes the most expensive, not the cheapest');
  assert(/most expensive/.test(noRegion.note ?? ''), 'and says so');
  assert(priceFor('zai', 'glm-5.3-flash').rate !== null, 'GLM priced from its profile');
  assert(priceFor('zai', 'glm-image').rate === null, 'an image model has no per-token rate');
});

test('hosted tool claims are evidenced, never assumed from compatibility', () => {
  equal(TOOL_CAPABILITIES.deepseek.map(t => t.id), ['webSearch'], 'DeepSeek offers only its documented hosted tool');
  equal(TOOL_CAPABILITIES.zai, [], 'Z.ai hosted tools unconfirmed, so none offered');
  equal(TOOL_CAPABILITIES.alibaba, [], 'Alibaba hosted tools contested, so none offered');
  equal(MCP_SUPPORT.deepseek, false, 'no evidence of remote MCP');
  equal(MCP_SUPPORT.zai, false, 'no evidence of remote MCP');
  equal(MCP_SUPPORT.alibaba, false, 'no evidence of remote MCP');
  equal(STRUCTURED_SUPPORT.deepseek, false, 'not claimed from OpenAI compatibility alone');
  equal(STRUCTURED_SUPPORT.alibaba, true, 'documented by Alibaba');
  equal(STRUCTURED_SUPPORT.zai, true, 'documented by Z.ai');
});

test('rosters come from profiles, so a roster cannot list an uncharacterised model', () => {
  seedProviderProfiles();
  // v6.4.3 (§7) — V4 Pro is a live provider model as of 2026-09-12.
  equal(V642_ROSTERS.deepseek.map(m => m.id), ['deepseek-flash', 'deepseek-v4-pro'], 'DeepSeek text roster');
  equal(V642_ROSTERS.zai.map(m => m.id), ['glm-5.3-flash', 'glm-5.3'], 'GLM text roster excludes image and video models');
  equal(V642_ROSTERS.alibaba.map(m => m.id), ['qwen3.8-flash'], 'Qwen text roster excludes creative models');
  equal(V642_CREATIVE_ROSTERS.zaiImage.map(m => m.id), ['glm-image'], 'Z.ai image roster');
  equal(V642_CREATIVE_ROSTERS.zaiVideo.map(m => m.id), ['cogvideox-3'], 'Z.ai video roster');
  equal(V642_CREATIVE_ROSTERS.alibabaVideo.map(m => m.id), ['wan3.0-video-prime'], 'Wan video roster');
  const every = [...V642_ROSTERS.deepseek, ...V642_ROSTERS.zai, ...V642_ROSTERS.alibaba, ...V642_CREATIVE_ROSTERS.alibabaImage];
  for (const m of every) assert(V642_PROFILES.some(p => p.id === m.id), `${m.id} has a profile behind it`);
});


// ── clarifications: pricing provenance, tri-state capability, single ledger row ──

test('an unresolved Alibaba region is an ESTIMATE, never resolved pricing', () => {
  setAlibabaPriceRegion(null);
  const fallback = priceFor('alibaba', 'qwen3.8-flash');
  assert(fallback.how !== 'exact', 'a region-less quote must not claim to be exact');
  equal(fallback.how, 'family', 'it reads as assumed to every estimator');
  assert(/Estimated/.test(fallback.note ?? ''), 'and is labelled Estimated');
  assert(/Singapore/.test(fallback.note ?? '') && /upper bound/.test(fallback.note ?? ''), 'named as the Singapore upper bound');
  assert(rateFor('alibaba', 'qwen3.8-flash').assumed, 'hubCost marks the fallback as assumed');

  setAlibabaPriceRegion('ap-northeast-1');
  const resolved = priceFor('alibaba', 'qwen3.8-flash');
  equal(resolved.how, 'exact', 'a connected region is settlement-grade');
  near(resolved.rate![0], 0.113, 'and prices from that region');
  assert(/ap-northeast-1/.test(resolved.note ?? ''), 'the region is named');
  assert(!rateFor('alibaba', 'qwen3.8-flash').assumed, 'no longer assumed once resolved');
  setAlibabaPriceRegion(null);
});

test('a boolean tool gate never overwrites an unresolved profile capability', () => {
  seedProviderProfiles();
  // Alibaba hosted web search is contested (D13): profile says unknown, and the
  // empty tool registry must not turn that into "unsupported".
  const qwen = capabilityState('alibaba', 'qwen3.8-flash', 'hostedWebSearch', TOOL_CAPABILITIES.alibaba.length > 0);
  equal(qwen.state, 'unknown', 'contested capability stays unknown');
  equal(qwen.source, 'profile', 'the profile wins over the gate');
  equal(capabilityLabel(qwen), 'Not yet verified', 'and is never shown as unsupported');
  assert(!capabilitySatisfies(qwen), 'unknown still fails a hard requirement');

  // Proven unsupported may be false.
  const glmImageTools = capabilityState('zai', 'glm-image', 'functionCalling', false);
  equal(glmImageTools.state, false, 'an image model genuinely has no function calling');
  assert(glmImageTools.state === false && glmImageTools.proven, 'and the profile proves it');
  equal(capabilityLabel(glmImageTools), 'Not supported', 'so it reads as unsupported');

  // A verified capability satisfies.
  const ds = capabilityState('deepseek', 'deepseek-flash', 'hostedWebSearch', true);
  assert(capabilitySatisfies(ds), 'DeepSeek web search is documented and satisfies');

  // DeepSeek structured output: gate is off, capability is unresolved.
  equal(STRUCTURED_SUPPORT.deepseek, false, 'the operational control is off');
  equal(capabilityState('deepseek', 'deepseek-flash', 'structuredOutput', STRUCTURED_SUPPORT.deepseek).state,
    'unknown', 'but the capability is unresolved, not disproven');

  // No profile at all: a bare gate cannot prove anything.
  const bare = capabilityState('alibaba', 'no-such-model', 'functionCalling', false);
  assert(bare.state === false && !bare.proven, 'a gate-only false is explicitly unproven');
  equal(capabilityLabel(bare), 'Not offered here', 'worded as not offered, not as unsupported');
  equal(capabilityState('alibaba', 'no-such-model', 'functionCalling').state, 'unknown', 'no profile and no gate is unknown');
});

test('Hub spend is recorded exactly once, in the canonical ledger', () => {
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  const app = readFileSync('src/App.tsx', 'utf8');
  // The one canonical row, with full correlation.
  const rows = hub.match(/recordLedger\(\{ space: 'hub'/g) ?? [];
  equal(rows.length, 1, 'exactly one Hub ledger write');
  assert(/jobId: job\.id, roleId: role\.id, taskId: task\?\.id, projectId: job\.projectId/.test(hub), 'and it carries full correlation');
  // The accumulator hook must not write a second row for any provider.
  const start = app.indexOf('onSpend: (provider: Speaker');
  const onSpendBlock = app.slice(start, app.indexOf('}), [runRoundtableSpeaker', start));
  assert(onSpendBlock.length > 0, 'located the accumulator hook');
  // Strip comments before asserting: prose explaining why a call is absent is
  // not a call, and a substring test that cannot tell them apart is not a test.
  const code = onSpendBlock.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert(!code.includes('recordLedger'), 'the lifetime-accumulator hook must never write a ledger row');
  assert(onSpendBlock.includes('{ ledger: false }'), 'incumbents still suppress a duplicate ledger write');
});


// ── Phase 4d: every declared route is mounted ───────────────────────────────

test('no route in nav.ts navigates nowhere', () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  const union = app.slice(app.indexOf('type Page ='), app.indexOf('const PAGE_TITLES'));
  for (const s of ['deepseek', 'zai', 'alibaba'] as const) {
    for (const g of navFor(s)) {
      for (const i of g.items) {
        if (i.page === 'gallery' || i.page === 'releases') continue;
        assert(union.includes(`'${i.page}'`), `${i.page} is in App's Page union`);
        // A union entry with no mount is the Phase 4c gap this closes.
        assert(app.includes(`page === '${i.page}'`) || app.includes('page === `${id}-'), `${i.page} is mounted`);
      }
    }
  }
});

test('provider asset URLs are archived, never stored as links', () => {
  for (const f of ['src/pages/ProviderImage.tsx', 'src/pages/ProviderVideo.tsx']) {
    const src = readFileSync(f, 'utf8');
    assert(src.includes('archiveRemoteAsset('), `${f} archives the provider URL on receipt`);
  }
  const archiver = readFileSync('src/utils/remoteAsset.ts', 'utf8');
  assert(archiver.includes('readAsDataURL'), 'the archiver converts to bytes');
});

test('creative spend for unpriced models is recorded Unknown, not zero', () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  const imageMount = app.slice(app.indexOf('<ProviderImagePage'), app.indexOf('<ProviderVideoPage'));
  assert(imageMount.includes("spendClassification: 'unknown'"), 'image spend is classified unknown');
  assert(imageMount.includes("pricingBasis: 'image-tier'"), 'and records the real metering basis');
  const videoMount = app.slice(app.indexOf('<ProviderVideoPage'));
  assert(videoMount.includes("spendClassification: 'unknown'"), 'video spend is classified unknown');
  assert(videoMount.includes("pricingBasis: 'video-seconds'"), 'video meters per second, not per token');
});

test('Z.ai video refuses its documented impossible combination locally', () => {
  assert(validateZaiVideo({ prompt: 'x', imageUrls: ['a', 'b'], quality: 'quality' }) !== null,
    'first/last frame at quality is refused before the call');
  assert(validateZaiVideo({ prompt: 'x', imageUrls: ['a', 'b'], quality: 'speed' }) === null,
    'and accepted at speed');
  assert(validateZaiVideo({ prompt: 'x', duration: 7 as 5 }) !== null, 'only 5 or 10 seconds');
  assert(validateZaiVideo({ prompt: '' }) !== null, 'neither prompt nor image is not a request');
  assert(validateZaiVideo({ prompt: 'x'.repeat(600) }) !== null, 'prompt length is enforced');
});


// ── §23 DeepSeek Responses transport ────────────────────────────────────────

test('DeepSeek serializes to the documented stateless Responses contract', () => {
  const { body } = buildDeepSeekRequest(
    [
      { role: 'system', content: 'be brief' },
      { role: 'user', content: 'hello' },
      { role: 'assistant', content: 'hi' },
    ],
    { model: 'deepseek-flash', maxTokens: 4096, temperature: 0.5 },
  );
  equal(body.store, false, 'stateless: store is explicitly false, never left to a default');
  equal(body.instructions, 'be brief', 'a system prompt travels in instructions');
  assert(!body.input.some(i => i.role === 'system'), 'and not as a system input item');
  equal(body.input.map(i => i.role), ['user', 'assistant'], 'conversation order preserved');
  equal(body.input.every(i => DEEPSEEK_INPUT_TYPES.has(i.type)), true, 'every item is an accepted type');
  equal(body.input[0].content[0].type, 'input_text', 'user text is input_text');
  equal(body.input[1].content[0].type, 'output_text', 'assistant text is output_text');
  equal(body.max_output_tokens, 4096, 'max_output_tokens, not max_tokens');
});

test('DeepSeek rejects images only where the API rejects them', () => {
  const img = { type: 'image_url', image_url: { url: 'data:image/png;base64,AAA' } };
  const ok = buildDeepSeekRequest([{ role: 'user', content: [{ type: 'text', text: 'look' }, img] }], { model: 'deepseek-flash' });
  equal(ok.droppedImages, 0, 'an image in a user message is kept');
  assert(ok.body.input[0].content.some(p => p.type === 'input_image'), 'and serialized as input_image');
  // system/assistant images are a 400 at the provider, so they are dropped here
  // and REPORTED — a silently missing attachment reads as the model ignoring it.
  const bad = buildDeepSeekRequest([{ role: 'assistant', content: [img] }], { model: 'deepseek-flash' });
  equal(bad.droppedImages, 1, 'an image in an assistant message is dropped');
  const sender = readFileSync('src/utils/senders.ts', 'utf8');
  assert(sender.includes('droppedImages > 0'), 'and the sender tells the user rather than swallowing it');
});

test('DeepSeek tool serialization reuses the empty-tool guard and adds its own rules', () => {
  const tools = buildDeepSeekTools([
    { type: 'function', function: { name: 'read_file', parameters: { type: 'object' } } },
    { function: { name: '' } },
    { function: { name: 'bad name!' } },
    { function: { name: 'read_file', parameters: { type: 'object' } } },
    { type: 'code_interpreter' },
    { type: 'computer' },
  ]);
  equal(tools.length, 1, 'malformed, misnamed, duplicate and unsupported tools are all dropped');
  equal(tools[0].name, 'read_file', 'the valid function survives');
  equal(tools[0].type, 'function', 'type is always function');
  assert(!JSON.stringify(tools).includes('"type":""'), 'no empty tool type is ever emitted');
  // Hosted web_search is the ONE built-in the API accepts.
  const withSearch = buildDeepSeekTools([], { webSearch: true });
  equal(withSearch.map(t => t.type), ['web_search'], 'hosted web search is passed through when asked for');
  equal(buildDeepSeekTools([], { webSearch: false }).length, 0, 'and absent otherwise');
  assert(DEEPSEEK_FUNCTION_NAME.test('a'.repeat(128)), '128 chars allowed');
  assert(!DEEPSEEK_FUNCTION_NAME.test('a'.repeat(129)), '129 rejected');
});

test('DeepSeek usage and output parse from the Responses payload', () => {
  const payload = {
    output: [{ type: 'message', content: [{ type: 'output_text', text: 'answer' }] }],
    usage: { input_tokens: 100, output_tokens: 20, input_tokens_details: { cached_tokens: 60 }, output_tokens_details: { reasoning_tokens: 5 } },
  };
  equal(deepSeekOutputText(payload), 'answer', 'text from output items');
  equal(deepSeekOutputText({ output_text: 'direct' }), 'direct', 'or from output_text when present');
  const u = deepSeekUsage(payload);
  equal([u.inputTokens, u.outputTokens, u.cachedInputTokens, u.reasoningTokens], [100, 20, 60, 5], 'usage fields');
  equal(deepSeekUsage({}).inputTokens, 0, 'absent usage is zero, and the sender marks it missing');
});

test('DeepSeek Chat and Code run on the Responses path, not the shared dialect', () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  assert(app.includes('makeDeepSeekSender()'), 'the sender is constructed');
  assert(/space: 'deepseek' as const[^}]*sendFn: deepseekSender/.test(app), 'DeepSeek tabs use it');
  assert(/space: 'zai' as const[^}]*sendFn: undefined/.test(app), 'Z.ai stays on the shared dialect it actually speaks');
  const sender = readFileSync('src/utils/senders.ts', 'utf8');
  assert(sender.includes("priceFor('deepseek'"), 'pricing keeps provider identity, including the peak/off-peak tier');
  assert(sender.includes("provider: 'deepseek'"), 'and the work log names DeepSeek');
});

// ── §28 archiving must not depend on third-party CORS ───────────────────────

test('provider CDN downloads go through this app own origin', () => {
  // Same mechanism the app already uses for xAI's CDN, not a second one.
  equal(mediatedAssetUrl('https://vidgen.x.ai/clip.mp4').url, '/xai-cdn/clip.mp4', 'existing xAI path preserved');
  /* v6.4.3.2 (§2.2) — GENERATED results are no longer authorized by hostname.
     The Alibaba and Z.ai result origins are deliberately gone: they named
     Singapore/Beijing while the owner is on Tokyo, and `aigc-files.bigmodel.cn`
     while Z.ai returns `mlfile.z.ai`. Provenance replaced them. */
  assert(!mediatedAssetUrl('https://dashscope-result-sgp.oss-ap-southeast-1.aliyuncs.com/a.png').mediated, 'Alibaba OSS is no longer statically trusted');
  assert(!mediatedAssetUrl('https://aigc-files.bigmodel.cn/v.mp4').mediated, 'nor is the Z.ai asset host');
  assert(!mediatedAssetUrl('https://example.com/x.png').mediated, 'an unknown host is not claimed as mediated');
  const vite = readFileSync('vite.config.ts', 'utf8');
  for (const p of ['/xai-cdn']) {
    assert(vite.includes(`'${p}'`), `${p} has a proxy entry backing the rewrite`);
  }
  // An unmediated failure must name the real cause, not "file not found".
  const src = readFileSync('src/utils/remoteAsset.ts', 'utf8');
  assert(src.includes('asset proxy\n        + \'allowlist') || src.includes('asset proxy'), 'an unproxied CORS failure is reported as what it is');
});

test('the asset proxy is an allowlist, not a URL fetcher', () => {
  // Parsed origins, not prefixes: a lookalike host must never be proxied.
  assert(!mediatedAssetUrl('https://vidgen.x.ai.evil.test/clip.mp4').mediated, 'a suffix lookalike is refused');
  assert(!mediatedAssetUrl('https://evil.test/?x=https://vidgen.x.ai').mediated, 'a query-string lookalike is refused');
  assert(!mediatedAssetUrl('http://vidgen.x.ai/clip.mp4').mediated, 'plain http is refused');
  assert(!mediatedAssetUrl('https://user:pw@vidgen.x.ai/clip.mp4').mediated, 'embedded credentials are refused');
  assert(!mediatedAssetUrl('not a url').mediated, 'an unparseable url is refused');
  // The rewrite carries path and query only; the origin comes from the entry.
  equal(mediatedAssetUrl('https://vidgen.x.ai/v.mp4?sig=abc').url, '/xai-cdn/v.mp4?sig=abc', 'path and query preserved');
  // Only static product infrastructure remains; generated results go through
  // the provenance authority instead.
  equal(MEDIATED_ASSET_ORIGINS.length, 2, 'the static allowlist is now only xAI infrastructure');
  assert(MEDIATED_ASSET_ORIGINS.every(o => o.startsWith('https://')), 'every entry is https');
  // A redirect off the allowlist must be refused, not followed into a fetch.
  const src = readFileSync('src/utils/remoteAsset.ts', 'utf8');
  assert(src.includes('res.url') && src.includes('isMediatedHost(landed)'), 'the final redirected url is re-checked against the same policy');
  // Exact-origin equality, not prefix or suffix matching — the behavioural
  // assertions above already prove it; this pins the mechanism.
  assert(src.includes('parsed.origin === origin'), 'origins are compared by equality, never by prefix or wildcard');
  assert(!src.includes('endsWith('), 'no suffix matching on hosts');
});

test('a one-shot adapter is described as one-shot, not as streaming', () => {
  seedProviderProfiles();
  const ds = profileFor('deepseek', 'deepseek-flash')!;
  // The PROVIDER streams — that fact stays true and is not falsified.
  equal(ds.tools.streaming, true, 'provider capability is recorded honestly');
  // THIS APP's adapter does not, and that is what the UI must read.
  equal(adapterStreams(ds), false, 'adapterStreams reports the adapter, not the provider');
  assert(adapterCancellable(ds), 'a one-shot request is still cancellable');
  assert(!!ds.adapter?.note, 'and carries a note the UI can show');
  const t = newProviderTransport('deepseek', 'deepseek-flash');
  equal(t.streams, false, 'the mount is told not to promise streaming');
  assert(!!t.transportNote, 'with wording to display');
  // Providers on the shared transport keep streaming.
  equal(newProviderTransport('zai', 'glm-5.3-flash').streams, true, 'Z.ai streams on the shared dialect');
  const chat = readFileSync('src/pages/Chat.tsx', 'utf8');
  assert(chat.includes("'Waiting for the complete reply…'"), 'the waiting label stops implying incremental output');
  assert(chat.includes('streams = true'), 'and every existing mount is unaffected by default');
});

test('every picker consumes the one eligibility seam', () => {
  // Not three local reimplementations of the same rule — that is the defect
  // utils/providerNames.ts exists to document.
  for (const f of ['src/components/HubWorkspace.tsx', 'src/components/RoundtableWorkspace.tsx', 'src/components/ProjectWorkspace.tsx']) {
    const src = readFileSync(f, 'utf8');
    assert(/resolveRoster|providerSelectable/.test(src), `${f} asks the resolver`);
  }
  const app = readFileSync('src/App.tsx', 'utf8');
  assert(app.includes('resolveRoster(p.space, V642_ROSTERS[p.space], connection)'), 'the new chat catalogs go through it too');
  // And the disabled state carries the reason rather than hiding the entry.
  const hub = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  assert(hub.includes('disabled={!m.eligible') && hub.includes('title={m.detail}'), 'Hub disables with a reason');
  const rt = readFileSync('src/components/RoundtableWorkspace.tsx', 'utf8');
  assert(rt.includes('disabled={!m.eligible') && rt.includes('title={m.detail}'), 'Roundtable disables with a reason');
});


// ── §29/§30 availability-driven rosters ─────────────────────────────────────

const conn = (over: Record<string, unknown> = {}) => ({
  id: 'alibaba', name: 'Alibaba', accent: '#f60', placeholder: '', models: '', capabilities: [],
  credentialPresent: true, connected: true, locked: false, configComplete: true,
  configValues: { region: 'ap-northeast-1', workspaceId: 'llm-1' }, configSummary: '',
  configFields: [{ id: 'region', label: 'Region', kind: 'select' as const, required: true },
    { id: 'workspaceId', label: 'Workspace ID', kind: 'text' as const, required: true }],
  ...over,
}) as unknown as Parameters<typeof resolveRoster>[2];

test('a roster never offers a model the app cannot call', () => {
  const models = [{ id: 'qwen3.8-flash' }, { id: 'qwen-image-3.0' }];
  // No key at all.
  const unconnected = resolveRoster('alibaba', models, conn({ credentialPresent: false, connected: false }));
  assert(unconnected.every(e => !e.eligible && e.reason === 'not-connected'), 'nothing is selectable without a key');
  // Key but no workspace — the Alibaba-specific trap.
  const partial = resolveRoster('alibaba', models, conn({ configComplete: false, configValues: { region: 'us-east-1' } }));
  assert(partial.every(e => e.reason === 'config-incomplete'), 'a half-configured provider offers nothing');
  assert(/Workspace ID/.test(partial[0].detail ?? ''), 'and names the missing field');
  // Region governs availability, not only price.
  const virginia = resolveRoster('alibaba', models, conn({ configValues: { region: 'us-east-1', workspaceId: 'ws-1' } }));
  const image = virginia.find(e => e.id === 'qwen-image-3.0')!;
  equal(image.reason, 'region-unavailable', 'Qwen Image is withheld in Virginia');
  assert(/us-east-1/.test(image.detail ?? ''), 'and says which region');
  assert(virginia.find(e => e.id === 'qwen3.8-flash')!.eligible, 'while Qwen text stays eligible there');
});

test('ineligible models are disabled with a reason, not hidden', () => {
  const roster = resolveRoster('alibaba', [{ id: 'qwen-image-3.0' }], conn({ configValues: { region: 'us-east-1', workspaceId: 'ws-1' } }));
  equal(roster.length, 1, 'the entry is still returned (C5.6)');
  assert(!roster[0].eligible && !!roster[0].detail, 'carrying its reason');
  // A caller that wants only the usable ids can still ask.
  equal(eligibleIds(roster), [], 'eligibleIds filters');
  const hidden = resolveRoster('alibaba', [{ id: 'qwen-image-3.0' }], conn({ configValues: { region: 'us-east-1', workspaceId: 'ws-1' } }), { includeIneligible: false });
  equal(hidden.length, 0, 'hiding is opt-in, never the default');
});

test('an unverified capability cannot make a model eligible (D13 rule)', () => {
  // Qwen hosted web search is `unknown`, so a search task must not select it.
  const search = resolveRoster('alibaba', [{ id: 'qwen3.8-flash' }], conn(), { requiredTools: ['hostedWebSearch'] });
  assert(!search[0].eligible && search[0].reason === 'capability', 'unknown fails a hard requirement');
  assert(/not verified/.test(search[0].detail ?? ''), 'and is worded as unverified, not unsupported');
  // A verified capability does qualify.
  const tools = resolveRoster('alibaba', [{ id: 'qwen3.8-flash' }], conn(), { requiredTools: ['functionCalling'] });
  assert(tools[0].eligible, 'function calling is documented and qualifies');
});

test('creative requirements and lifecycle are respected', () => {
  const wan = resolveRoster('alibaba', [{ id: 'wan3.0-video-prime' }], conn(), { requiredCreative: 'text-to-video' });
  assert(wan[0].eligible, 'Wan backs text-to-video');
  equal(wan[0].lifecycle, 'preview', 'and its preview status travels with it');
  assert(rosterLabel(wan[0]).endsWith('· preview'), 'the picker label carries the marker, not just a tooltip');
  const notAnEditor = resolveRoster('zai', [{ id: 'glm-image' }], conn({ id: 'zai', configFields: [], configValues: {} }), { requiredCreative: 'image-to-image' });
  assert(!notAnEditor[0].eligible, 'GLM-Image has no edit path, so it is not offered for one');
  const unknownModel = resolveRoster('alibaba', [{ id: 'not-a-model' }], conn());
  equal(unknownModel[0].reason, 'no-profile', 'a model with no facts behind it is not offered');
});

test('eligible models sort before ineligible, GA before preview', () => {
  const roster = resolveRoster('alibaba',
    [{ id: 'wan3.0-video-prime' }, { id: 'not-a-model' }, { id: 'qwen3.8-flash' }], conn());
  equal(roster[roster.length - 1].id, 'not-a-model', 'ineligible sinks to the bottom');
  const eligible = roster.filter(e => e.eligible).map(e => e.id);
  equal(eligible, ['qwen3.8-flash', 'wan3.0-video-prime'], 'GA before preview among eligible');
  assert(!providerSelectable(conn({ credentialPresent: false })).ok, 'provider-level gate agrees');
  assert(providerSelectable(conn()).ok, 'and passes when complete');
});

await Promise.all(pendingTests);
console.log(`v6.4.2 contracts: ${passed}/${passed + (process.exitCode ? 1 : 0)} reported ($0).`);
