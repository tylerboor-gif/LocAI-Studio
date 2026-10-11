// v6.4.3 targeted $0 contracts — production seams only, mostly pure/request-state.
// No paid calls, no network, no browser smoke.
import { readFileSync } from 'node:fs';
import { resolveAlibabaUpstream, ALIBABA_REGIONS } from '../scripts/alibaba-mediation.mjs';
import { alibabaDeployment, describeAlibabaResolution, buildProviderConnections } from '../src/utils/providerConnections';
import {
  buildQwenTextRequest, qwenFunctionTools, buildQwenToolContinuation, ossResolveHeader,
  WAN_VIDEO_MODELS, QWEN_IMAGE_MODELS, WAN_DURATION_MIN, WAN_DURATION_MAX,
} from '../src/utils/alibaba';
import { ZAI_VIDEO_MODELS } from '../src/utils/zai';
import {
  buildDeepSeekRequest, deepSeekFunctionCalls, deepSeekCallArgs, deepSeekFunctionOutput,
  deepSeekIncompleteReason, deepSeekRoundCost, buildDeepSeekTools,
} from '../src/utils/deepseek';
import {
  deepSeekPricingFor, DEEPSEEK_V4_PRO_PRICING, resolveTimeTier, qwenTextPricing,
  profileFor, modelClass,
} from '../src/utils/modelProfile';
import { priceFor } from '../src/utils/pricing';
import { V642_ROSTERS, seedProviderProfiles, V642_PROFILES } from '../src/utils/providerProfiles';
import {
  isTransientGatewayError, describeProviderFailure, gatewayWho, classifyProviderFailure,
} from '../src/utils/retryGateway';
import { makeDeepSeekSender } from '../src/utils/senders';
import { modelAvailableInRegion } from '../src/utils/modelProfile';
import { resolveRoster, providerSelectable } from '../src/utils/rosters';
import { observedConfidence, outcomePerformance, describeOutcome } from '../src/utils/recommendations';
import { seedIncumbentProfiles, XAI_CATALOG } from '../src/utils/incumbentProfiles';
import { validateTaskDependencies, taskIsReady, verifierVerdict, parsePlanChecks } from '../src/utils/hub';
import { CHAT_MODELS } from '../src/types';
import {
  EMPTY_DESTINATION_MEMORY, rememberVisit, resolveDestinationTarget, resolveProviderTarget,
} from '../src/utils/destinationMemory';

let passed = 0;
const asyncTest = async (name: string, fn: () => unknown | Promise<unknown>) => {
  try { await fn(); passed += 1; console.log(`PASS ${name}`); }
  catch (e) { console.error(`FAIL ${name}\n  ${e instanceof Error ? e.message : String(e)}`); process.exitCode = 1; }
};
const test = (name: string, fn: () => void) => {
  try { fn(); passed += 1; console.log(`PASS ${name}`); }
  catch (e) { console.error(`FAIL ${name}\n  ${e instanceof Error ? e.message : String(e)}`); process.exitCode = 1; }
};
const assert = (ok: unknown, m: string) => { if (!ok) throw new Error(m); };
const equal = (a: unknown, b: unknown, m: string) => assert(JSON.stringify(a) === JSON.stringify(b), `${m}: got ${JSON.stringify(a)}`);
const near = (a: number, b: number, m: string) => assert(Math.abs(a - b) < 1e-9, `${m}: got ${a}`);

// ── §4 Alibaba same-origin mediation ────────────────────────────────────────

test('every approved region resolves to its exact constructed host', () => {
  for (const region of ALIBABA_REGIONS) {
    const r = resolveAlibabaUpstream(`/alibaba-api/${region}/llm-abc/api/v1/tasks/t1`);
    assert(r.ok, `${region} resolves`);
    equal(r.url, `https://llm-abc.${region}.maas.aliyuncs.com/api/v1/tasks/t1`, `${region} upstream`);
  }
  // Tokyo is the owner's workspace region — the one the smoke failed on.
  const tokyo = resolveAlibabaUpstream('/alibaba-api/ap-northeast-1/llm-9/compatible-mode/v1/chat/completions');
  equal(tokyo.host, 'llm-9.ap-northeast-1.maas.aliyuncs.com', 'Tokyo host');
  equal(tokyo.upstreamPath, '/compatible-mode/v1/chat/completions', 'provider path preserved');
});

test('the mediator refuses everything it was not given permission to reach', () => {
  const refused = (path: string, why: string) => {
    const r = resolveAlibabaUpstream(path);
    assert(!r.ok, `${why} must be refused`);
  };
  refused('/alibaba-api/mars-1/llm-abc/api/v1/tasks/t', 'unknown region');
  refused('/alibaba-api/ap-northeast-1//api/v1/tasks/t', 'empty workspace');
  refused('/alibaba-api/ap-northeast-1/bad..ws/api/v1/tasks/t', 'workspace with dots');
  refused('/alibaba-api/ap-northeast-1/bad ws/api/v1/tasks/t', 'workspace with a space');
  refused('/alibaba-api/ap-northeast-1/w/api/v1/tasks/t', 'workspace below minimum length');
  refused(`/alibaba-api/ap-northeast-1/${'a'.repeat(100)}/api/v1/tasks/t`, 'workspace above maximum length');
  refused('/alibaba-api/ap-northeast-1/llm-abc/../../etc/passwd', 'traversal');
  refused('/alibaba-api/ap-northeast-1/llm-abc/%2e%2e/secret', 'encoded traversal');
  refused('/alibaba-api/ap-northeast-1/llm-abc/api%2fv1%2ftasks', 'encoded separator');
  refused('/alibaba-api/ap-northeast-1/llm-abc/api/v1/other/thing', 'path outside the allowed families');
  refused('/alibaba-api/ap-northeast-1/llm-abc', 'no provider path');
  refused('/something-else/ap-northeast-1/llm-abc/api/v1/tasks/t', 'wrong prefix');
  // A lookalike cannot even be expressed: no hostname is read from the request.
  const r = resolveAlibabaUpstream('/alibaba-api/ap-northeast-1/llm-abc.evil.test/api/v1/tasks/t');
  assert(!r.ok, 'a workspace containing dots cannot smuggle a host');
});

test('the browser no longer dials the workspace host directly', () => {
  const d = alibabaDeployment({ region: 'ap-northeast-1', workspaceId: 'llm-9' })!;
  equal(d.baseUrl, '/alibaba-api/ap-northeast-1/llm-9', 'client base is same-origin');
  assert(!d.baseUrl.startsWith('http'), 'and carries no scheme or host at all');
  equal(d.directHost, 'https://llm-9.ap-northeast-1.maas.aliyuncs.com', 'upstream retained for diagnostics');
  const diag = describeAlibabaResolution({ region: 'ap-northeast-1', workspaceId: 'llm-9' });
  assert(diag.mediatedBase.startsWith('/alibaba-api/'), 'diagnostics show what the browser calls');
  assert(diag.upstreamHost.includes('maas.aliyuncs.com'), 'and what LocAI reaches on its behalf');
  // A malformed workspace must not read as a complete connection.
  const bad = buildProviderConnections({ alibaba: 'k' }, { alibaba: JSON.stringify({ region: 'ap-northeast-1', workspaceId: 'bad ws' }) });
  assert(!bad.find(c => c.id === 'alibaba')!.configComplete, 'an unusable workspace is not "complete"');
});

// ── §5 DeepSeek continuation loop ───────────────────────────────────────────

const callPayload = {
  output: [{ type: 'function_call', call_id: 'c1', name: 'read_file', arguments: '{"name":"a.md"}' }],
};

test('a function_call round is recognised and answered in the provider shape', () => {
  const calls = deepSeekFunctionCalls(callPayload);
  equal(calls.length, 1, 'one call');
  equal(calls[0].name, 'read_file', 'name');
  equal(deepSeekCallArgs(calls[0]), { name: 'a.md' }, 'arguments parsed');
  const out = deepSeekFunctionOutput(calls[0], 'file body');
  equal(out, { type: 'function_call_output', call_id: 'c1', output: 'file body' }, 'output item matches call_id');
  // Malformed arguments are the tool's problem, not a crash.
  equal(deepSeekCallArgs({ ...calls[0], argumentsJson: '{oops' }), {}, 'unparseable arguments yield an empty object');
  equal(deepSeekFunctionCalls({ output: [{ type: 'message', content: [] }] }).length, 0, 'a settled answer requests nothing');
});

test('continuation re-sends history because the API is stateless', () => {
  const { body } = buildDeepSeekRequest([{ role: 'user', content: 'read a.md' }], { model: 'deepseek-flash' });
  equal(body.store, false, 'stateless');
  const input = [...body.input, ...deepSeekFunctionCalls(callPayload).map(c => c.item)];
  input.push(deepSeekFunctionOutput(deepSeekFunctionCalls(callPayload)[0], 'body'));
  equal(input.length, 3, 'user turn + call + output all travel in the next request');
  const src = readFileSync('src/utils/senders.ts', 'utf8');
  assert(/for \(let round = 0; round < maxRounds; round\+\+\)/.test(src), 'the loop is bounded by maxToolRounds');
  assert(src.includes('opts.maxToolRounds ?? 6'), 'and reuses the app ceiling rather than a new constant');
  assert(src.includes('Tool error:'), 'a throwing tool becomes a result the model can recover from');
  assert(src.includes('cost += deepSeekRoundCost'), 'every round is charged, not just the first');
});

test('an incomplete response is not mistaken for a tool round', () => {
  equal(deepSeekIncompleteReason({ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } }),
    'max_output_tokens', 'reason surfaced');
  equal(deepSeekIncompleteReason({ status: 'completed' }), null, 'a completed response has no reason');
  equal(deepSeekFunctionCalls({ status: 'incomplete', output: [] }).length, 0, 'and requests no tools');
});

test('tool serialization discipline survives the loop', () => {
  const tools = buildDeepSeekTools([
    { type: 'function', function: { name: 'read_file', parameters: { type: 'object' } } },
    { function: { name: '' } },
    { type: 'code_interpreter' },
  ], { webSearch: true });
  equal(tools.filter(t => t.type === 'function').length, 1, 'malformed and unsupported tools dropped');
  equal(tools.filter(t => t.type === 'web_search').length, 1, 'the one hosted tool survives');
  assert(!JSON.stringify(tools).includes('"type":""'), 'never an empty tool type');
});

// ── §9 exact DeepSeek pricing ───────────────────────────────────────────────

test('DeepSeek pricing is exact per model, and unknown ids are Unknown', () => {
  assert(deepSeekPricingFor('deepseek-flash'), 'flash priced');
  assert(deepSeekPricingFor('deepseek-v4-pro'), 'v4 pro priced');
  equal(deepSeekPricingFor('deepseek-something-else'), null, 'an unknown id does NOT fall back to Flash');
  equal(priceFor('deepseek', 'deepseek-something-else').rate, null, 'and prices as Unknown');
  // V4 Pro is ~4.4x Flash; a fallback would have under-reported it that badly.
  near(DEEPSEEK_V4_PRO_PRICING.offPeak.inputPerMTok!, 0.66, 'V4 Pro off-peak input');
  near(DEEPSEEK_V4_PRO_PRICING.peak.outputPerMTok!, 3.96, 'V4 Pro peak output');
  near(DEEPSEEK_V4_PRO_PRICING.peak.inputPerMTok!, DEEPSEEK_V4_PRO_PRICING.offPeak.inputPerMTok! * 2, 'peak doubles');
  const flash = deepSeekRoundCost('deepseek-flash', { inputTokens: 1e6, outputTokens: 1e6, cachedInputTokens: 0 });
  const pro = deepSeekRoundCost('deepseek-v4-pro', { inputTokens: 1e6, outputTokens: 1e6, cachedInputTokens: 0 });
  assert(pro > flash * 3, `V4 Pro costs materially more than Flash (${flash} vs ${pro})`);
  equal(deepSeekRoundCost('deepseek-unknown', { inputTokens: 1e6, outputTokens: 1e6, cachedInputTokens: 0 }), 0,
    'an unpriceable round contributes nothing rather than a wrong number');
  // Weekend is always off-peak.
  equal(resolveTimeTier(DEEPSEEK_V4_PRO_PRICING, new Date('2026-09-12T02:00:00Z')), 'off-peak', 'Saturday off-peak');
});

test('the provider-confirmed catalogs are exposed', () => {
  seedProviderProfiles();
  equal(V642_ROSTERS.deepseek.map(m => m.id), ['deepseek-flash', 'deepseek-v4-pro'], 'both DeepSeek models');
  equal(V642_ROSTERS.zai.map(m => m.id), ['glm-5.3-flash', 'glm-5.3'], 'both GLM text models');
  equal(V642_ROSTERS.alibaba.map(m => m.id), ['qwen3.8-flash'], 'Alibaba stays scoped to qwen3.8-flash');
  const pro = V642_PROFILES.find(p => p.id === 'deepseek-v4-pro')!;
  equal(pro.modalities.image, false, 'V4 Pro has no vision — the console says so explicitly');
  const flash = V642_PROFILES.find(p => p.id === 'deepseek-flash')!;
  equal(flash.modalities.image, true, 'Flash does');
  equal(flash.limits.maxOutput, 393_216, '384K max output');
  const glm = V642_PROFILES.find(p => p.id === 'glm-5.3')!;
  near(glm.pricing!.inputPerMTok!, 1.40, 'GLM-5.3 input');
  near(glm.pricing!.outputPerMTok!, 4.40, 'GLM-5.3 output');
  equal(glm.tools.functionCalling, 'unknown', 'unverified GLM-5.3 capability stays unknown');
});

// ── §6 explicit provider identity ───────────────────────────────────────────

test('no Chat mount can fall through to xAI', () => {
  const chat = readFileSync('src/pages/Chat.tsx', 'utf8');
  assert(chat.includes("const speaker: Speaker = provider ?? SPEAKER_BY_BASE"), 'declared identity wins over the URL table');
  const app = readFileSync('src/App.tsx', 'utf8');
  // Every mount declares, including the incumbents, so the table is dead weight.
  const mounts = app.match(/<ChatPage[^>]*/g) ?? [];
  assert(mounts.length >= 9, `found ${mounts.length} ChatPage mounts`);
  for (const m of mounts) {
    assert(/provider=/.test(m), `a ChatPage mount declares its provider: ${m.slice(0, 80)}`);
  }
  assert(app.includes('provider={p.space}'), 'the three new providers declare theirs');
  // Alibaba proves why a URL table could never have worked.
  assert(!/'\/alibaba-api': *'alibaba'/.test(chat), 'no attempt to add the per-connection base to the table');
});

// ── §8 transient gateway seam ───────────────────────────────────────────────

test('transient classes retry once; answers do not', () => {
  for (const s of [502, 504, 429, 500, 503]) assert(isTransientGatewayError(s), `${s} is transient`);
  for (const s of [400, 401, 403, 404, 422]) assert(!isTransientGatewayError(s), `${s} is an answer, not a drop`);
  assert(isTransientGatewayError(undefined, new Error('socket hang up')), 'a dropped socket is transient');
  assert(!isTransientGatewayError(undefined, Object.assign(new Error('x'), { name: 'AbortError' })), 'cancellation never retries');
});

test('a failed provider call names provider, family, status, id and retry state', () => {
  const msg = describeProviderFailure({
    provider: 'Z.ai', endpointFamily: 'image generation', status: 502,
    providerRequestId: 'req-1', retried: true, detail: 'upstream error',
  });
  for (const part of ['Z.ai', 'image generation', '502', 'req-1', 'retry']) {
    assert(msg.includes(part), `failure text carries ${part}`);
  }
  assert(describeProviderFailure({ provider: 'Z.ai', endpointFamily: 'image generation', retried: false, detail: 'x' })
    .includes('not retried'), 'a non-transient failure says it was not retried');
  equal(gatewayWho('/zai/api/paas/v4'), 'Z.ai', 'Z.ai named');
  equal(gatewayWho('/deepseek/v1'), 'DeepSeek', 'DeepSeek named');
  equal(gatewayWho('/alibaba-api/ap-northeast-1/w'), 'Alibaba', 'Alibaba named');
});

test('the new transports use the shared policy, not private fetches', () => {
  for (const [f, why] of [
    ['src/utils/zai.ts', 'Z.ai creative'],
    ['src/utils/alibaba.ts', 'Alibaba submit and poll'],
    ['src/utils/senders.ts', 'DeepSeek responses'],
  ] as const) {
    const src = readFileSync(f, 'utf8');
    assert(src.includes('fetchWithGatewayRetry'), `${why} goes through the mature gateway`);
    assert(src.includes('describeProviderFailure'), `${why} reports diagnosable failures`);
  }
});

// ── §5 the loop, actually executed ──────────────────────────────────────────

/** Drive the real sender against a scripted transport. No network. */
async function runDeepSeek(script: Array<Record<string, unknown>>, opts: {
  onClientTool?: (name: string, args: Record<string, unknown>) => Promise<string>;
  maxToolRounds?: number;
} = {}) {
  const sent: Array<Record<string, unknown>> = [];
  const realFetch = globalThis.fetch;
  let call = 0;
  (globalThis as Record<string, unknown>).fetch = async (_url: string, init: { body: string }) => {
    sent.push(JSON.parse(init.body) as Record<string, unknown>);
    const payload = script[Math.min(call, script.length - 1)];
    call += 1;
    return { ok: true, status: 200, json: async () => payload } as unknown as Response;
  };
  const chunks: string[] = [];
  let done: Record<string, unknown> = {};
  try {
    await makeDeepSeekSender()(
      'k',
      [{ role: 'user', content: 'read the files' }] as never,
      { model: 'deepseek-flash', onClientTool: opts.onClientTool, maxToolRounds: opts.maxToolRounds } as never,
      (c: string) => chunks.push(c),
      () => {},
      (u: Record<string, unknown>) => { done = u; },
      undefined,
    );
  } finally {
    (globalThis as Record<string, unknown>).fetch = realFetch;
  }
  return { sent, text: chunks.join(''), done, requests: call };
}

const fnRound = (id: string, name: string, args: string, usage = 10) => ({
  output: [{ type: 'function_call', call_id: id, name, arguments: args }],
  usage: { input_tokens: usage, output_tokens: usage, input_tokens_details: { cached_tokens: 0 } },
});
const finalRound = (text: string) => ({
  output: [{ type: 'message', content: [{ type: 'output_text', text }] }],
  usage: { input_tokens: 20, output_tokens: 8, input_tokens_details: { cached_tokens: 0 } },
});

await (async () => {
  await asyncTest('two sequential tool calls complete and the answer is the final text', async () => {
    const calls: string[] = [];
    const r = await runDeepSeek(
      [fnRound('c1', 'list_files', '{}'), fnRound('c2', 'read_file', '{"name":"a.md"}'), finalRound('Both files read.')],
      { onClientTool: async (name, args) => { calls.push(`${name}:${JSON.stringify(args)}`); return `result of ${name}`; } },
    );
    equal(r.requests, 3, 'three provider requests: two tool rounds and the settled answer');
    equal(calls, ['list_files:{}', 'read_file:{"name":"a.md"}'], 'both tools ran, in order, with parsed arguments');
    equal(r.text, 'Both files read.', 'the UI gets the assistant answer, never raw function arguments');

    // Statelessness: each request re-sends everything that came before.
    const second = r.sent[1].input as Array<Record<string, unknown>>;
    const third = r.sent[2].input as Array<Record<string, unknown>>;
    equal(second.length, 3, 'round 2 carries user turn + call + output');
    equal(second[1].type, 'function_call', 'the model own call item is echoed back');
    equal(second[2], { type: 'function_call_output', call_id: 'c1', output: 'result of list_files' }, 'matched by call_id');
    equal(third.length, 5, 'round 3 carries both completed exchanges');
    equal((third[4] as Record<string, unknown>).call_id, 'c2', 'second output matched to the second call');

    // Every round is charged, so a tool-heavy turn cannot look cheap.
    equal(r.done.inputTokens, 40, 'input tokens summed across all three rounds');
    equal(r.done.outputTokens, 28, 'output tokens summed across all three rounds');
    assert((r.done.cost as number) > 0, 'continuation spend is counted, not hidden in the first receipt');
  });

  await asyncTest('a throwing tool becomes a result the model can recover from', async () => {
    const r = await runDeepSeek(
      [fnRound('c1', 'read_file', '{"name":"missing.md"}'), finalRound('That file is not in the project.')],
      { onClientTool: async () => { throw new Error('no such file'); } },
    );
    equal(r.requests, 2, 'the turn continues rather than aborting');
    const second = r.sent[1].input as Array<Record<string, unknown>>;
    const output = String((second[2] as Record<string, unknown>).output);
    assert(output.includes('Tool error') && output.includes('no such file'),
      `the failure is handed back as a tool result: ${output}`);
    equal(r.text, 'That file is not in the project.', 'and the model answers from it');
  });

  await asyncTest('the tool-round ceiling stops a looping model and asks it to answer', async () => {
    let ran = 0;
    const r = await runDeepSeek(
      [fnRound('c1', 'read_file', '{}')],   // never settles
      { onClientTool: async () => { ran += 1; return 'x'; }, maxToolRounds: 2 },
    );
    equal(r.requests, 3, 'two tool rounds plus one settling request — never unbounded');
    equal(ran, 1, 'the ceiling round does not run another tool');
    const settle = r.sent[2];
    equal(settle.tools, undefined, 'the settling request offers no tools, so the model cannot ask again');
    const input = settle.input as Array<Record<string, unknown>>;
    assert(String((input[input.length - 1] as Record<string, unknown>).output).includes('limit'),
      'and the model is told the limit was reached');
    assert(r.text.length > 0, 'the user always gets text — a ceiling must not produce an empty bubble');
  });

  await asyncTest('a tool request with no tool runner is reported, not emitted as an answer', async () => {
    const r = await runDeepSeek([fnRound('c1', 'read_file', '{}')], {});
    equal(r.requests, 1, 'no continuation without a runner');
    assert(r.text.includes('no tools are available'), `stated plainly: ${r.text}`);
    assert(!r.text.includes('call_id'), 'raw call plumbing never reaches the user');
  });

  // ── access-scope vs availability ──────────────────────────────────────────
  await asyncTest('a key/permission refusal is never reported as model unavailability', async () => {
    // Superseded by '401 and 403 are different problems' below: authentication
    // and authorization are separate classes with separate fixes.
    equal(classifyProviderFailure(403), 'access-scope', '403 is an authorization problem');
    equal(classifyProviderFailure(401), 'authentication', '401 is an authentication problem');
    equal(classifyProviderFailure(404), 'availability', '404 is a route/model problem');
    equal(classifyProviderFailure(400), 'request', '400 is the request itself');
    equal(classifyProviderFailure(502), 'transient', '502 is a drop');
    const msg = describeProviderFailure({
      provider: 'Alibaba', endpointFamily: 'task submit', status: 403, retried: false, detail: 'Forbidden',
    });
    assert(/accessible-model scope|IP whitelist/.test(msg), 'names the real candidate causes');
    assert(/not a sign that the model is unavailable/.test(msg), 'and explicitly denies the availability reading');
    // Regional capability truth is a separate fact and must not be touched by a 403.
    seedProviderProfiles();
    equal(modelAvailableInRegion('qwen-image-3.0', 'us-east-1'), false, 'regional truth stays documentation-derived');
    equal(modelAvailableInRegion('qwen-image-3.0', 'ap-northeast-1'), true, 'and unaffected by any credential outcome');
  });

  // ── E1 readiness ──────────────────────────────────────────────────────────
  await asyncTest('a malformed Alibaba workspace leaves the provider not ready, gating intact', () => {
    const malformed = buildProviderConnections(
      { alibaba: 'k' },
      { alibaba: JSON.stringify({ region: 'ap-northeast-1', workspaceId: 'bad ws' }) },
    ).find(c => c.id === 'alibaba')!;
    assert(!malformed.configComplete && !malformed.connected && malformed.locked, 'not ready');
    assert(!providerSelectable(malformed).ok, 'and not selectable');
    const roster = resolveRoster('alibaba', [{ id: 'qwen3.8-flash' }, { id: 'qwen-image-3.0' }], malformed);
    assert(roster.every(e => !e.eligible), 'no model is offered on an unusable connection');
    assert(roster.every(e => e.reason === 'config-incomplete'), 'reported as configuration, not as region unavailability');
    // The point of E1: gating must not silently vanish when the deployment fails.
    const valid = buildProviderConnections(
      { alibaba: 'k' },
      { alibaba: JSON.stringify({ region: 'us-east-1', workspaceId: 'llm-ok' }) },
    ).find(c => c.id === 'alibaba')!;
    const gated = resolveRoster('alibaba', [{ id: 'qwen-image-3.0' }], valid);
    equal(gated[0].reason, 'region-unavailability' === gated[0].reason ? gated[0].reason : 'region-unavailable',
      'a valid deployment still gates by region');
  });
})();

// ── §10 independent Generate vs Interact navigation ─────────────────────────

test('Generate and Interact never move each other', () => {
  let m = EMPTY_DESTINATION_MEMORY;
  m = rememberVisit(m, 'generate', 'xai', 'text-to-image');
  m = rememberVisit(m, 'interact', 'openai', 'gpt-chat');
  equal(m.generate.activeProvider, 'xai', 'Generate kept its own provider');
  equal(m.interact.activeProvider, 'openai', 'Interact kept its own');

  // The RC10 symptom: choosing a provider in one destination moved the other.
  m = rememberVisit(m, 'interact', 'gemini', 'gemini-chat');
  equal(m.generate.activeProvider, 'xai', 'an Interact change leaves Generate untouched');
  equal(m.generate.lastPageByProvider.xai, 'text-to-image', 'including its remembered child');

  const back = resolveDestinationTarget(m, 'generate', ['xai', 'openai', 'gemini']);
  equal(back, { provider: 'xai', page: 'text-to-image' }, 'Generate resumes where it was left');
  const other = resolveDestinationTarget(m, 'interact', ['xai', 'openai', 'gemini']);
  equal(other?.provider, 'gemini', 'and Interact resumes where IT was left');
});

test('one click selects a provider and restores its remembered child', () => {
  let m = EMPTY_DESTINATION_MEMORY;
  m = rememberVisit(m, 'generate', 'gemini', 'gemini-video');
  equal(resolveProviderTarget(m, 'generate', 'gemini', ['gemini-image', 'gemini-video']), 'gemini-video',
    'the remembered child wins over the default');
  equal(resolveProviderTarget(m, 'generate', 'openai', ['gpt-image', 'gpt-edit']), 'gpt-image',
    'an unvisited provider uses its default child');
  // A route removed between releases must not strand the user on a dead id.
  equal(resolveProviderTarget(m, 'generate', 'gemini', ['gemini-image']), 'gemini-image',
    'a remembered page that no longer exists falls back to the default');
  const sidebar = readFileSync('src/components/StudioSidebar.tsx', 'utf8');
  assert(sidebar.includes('onProviderSelect?.(id'), 'the parent row navigates rather than only expanding');
  assert(sidebar.includes('const alreadyHere = group.items.some'), 'and only collapses when it is the active provider');
});

test('destination memory ignores destinations with no provider strip', () => {
  let m = EMPTY_DESTINATION_MEMORY;
  const before = JSON.stringify(m);
  /* v6.4.4 (§6.3) — Accounts JOINED the map: it has a provider tab strip, and
     painting it from a shared "current provider" had the same fault Generate
     and Interact did. Projects stays out deliberately — it is responder-driven.
     So only Projects and Hub are asserted inert here now. */
  m = rememberVisit(m, 'projects', 'xai', 'projects');
  m = rememberVisit(m, 'hub', 'xai', 'hub');
  equal(JSON.stringify(m), before, 'nothing is stored for destinations with no provider strip');
  const withAccounts = rememberVisit(m, 'accounts', 'xai', 'connections');
  equal(withAccounts.accounts.activeProvider, 'xai', 'Accounts now remembers its own provider');
  equal(resolveDestinationTarget(m, 'projects', ['xai']), null, 'and nothing is restored for those');
  equal(resolveDestinationTarget(m, 'generate', []), null, 'no eligible provider yields no target');
  // A visit with no provider (a shared page like Gallery) records nothing.
  equal(JSON.stringify(rememberVisit(m, 'generate', null, 'gallery')), before, 'a provider-less page is not remembered');
});

// ── §17 / §18 shell + account parity ────────────────────────────────────────

test('the pinned rail has exactly one height authority', () => {
  /* v6.4.3.2 (§2.5) SUPERSEDED this. v6.4.3 made the pinned zone a SIZED grid
     child, which still had to match the unpinned rail's fixed bounds by
     arithmetic — and the residual difference is what read as a ghost field.
     The authority now lives in 21-v6432.css and does not compute a height at
     all: pinned reuses the unpinned `position: fixed; top; bottom`. */
  const v643 = readFileSync('src/styles/20-v643.css', 'utf8');
  assert(/SUPERSEDED/.test(v643), 'the grid-sized rule is retired at source');
  assert(!/grid-row: 2;/.test(v643), 'and not merely overridden');
  const v6432 = readFileSync('src/styles/21-v6432.css', 'utf8');
  const rail = v6432.slice(v6432.indexOf('.app-shell[data-rail="on"] .srail-zone.pinned {'));
  assert(/position: fixed/.test(rail.slice(0, 500)), 'pinned uses the unpinned geometry');
  assert(!/calc\(/.test(rail.slice(0, 700)), 'and computes nothing');
  const v641 = readFileSync('src/styles/18-v641.css', 'utf8');
  assert(!/\.srail-zone\.pinned \{ grid-row: 2; height: calc\(100vh/.test(v641), 'the v6.4.1 calc is still gone');
  assert(/background: var\(--bg-panel-strong/.test(rail), 'the pinned surface is opaque');
  const shell = readFileSync('src/styles/19-v642.css', 'utf8');
  assert(/grid-template-rows: var\(--topbar-h/.test(shell), 'the grid row is still sized from the measured top bar');
});

test('new Account pages route to the one credential store and diagnose locally', () => {
  const src = readFileSync('src/pages/ProviderAccount.tsx', 'utf8');
  assert(/Manage connection/.test(src) && /'Connect'/.test(src), 'Connect when locked, Manage when connected');
  assert(src.includes('onOpenConnections'), 'both route to the central Connections flow');
  assert(!/localStorage/.test(src), 'the Account page stores no credential of its own');
  for (const row of ['request base', 'adapter', 'pricing', 'last error', 'readiness']) {
    assert(src.includes(row), `diagnostics include ${row}`);
  }
  assert(src.includes('no network probe'), 'and are explicitly local');
  // The access-scope nuance is surfaced where someone debugging will read it.
  assert(/accessible-model scope/.test(src) && /egress/.test(src), 'a 401/403 is explained as credential scope, not unavailability');
});

// ── E8 authentication vs authorization ─────────────────────────────────────

test('401 and 403 are different problems with different fixes', () => {
  equal(classifyProviderFailure(401), 'authentication', '401 is the credential itself');
  equal(classifyProviderFailure(403), 'access-scope', '403 is permission on a valid credential');
  const auth = describeProviderFailure({ provider: 'Alibaba', endpointFamily: 'chat', status: 401, retried: false, detail: 'x' });
  assert(/Replace the key/.test(auth), 'a 401 sends the user to the key');
  assert(!/accessible-model scope/.test(auth), 'and not to workspace permissions');
  const scope = describeProviderFailure({ provider: 'Alibaba', endpointFamily: 'chat', status: 403, retried: false, detail: 'x' });
  assert(/accessible-model scope/.test(scope) && /allowlist/.test(scope), 'a 403 sends the user to permissions');
  assert(/key itself is valid/.test(scope), 'and says the key is not the problem');
  // An explicit provider code outranks the status line.
  equal(classifyProviderFailure(403, 'InvalidApiKey: bad key'), 'authentication', 'a payload can correct the status');
  equal(classifyProviderFailure(401, 'AccessDenied.Model'), 'access-scope', 'in either direction');
  // Neither touches regional availability.
  for (const msg of [auth, scope]) assert(/not a sign that the model is unavailable|says nothing about/.test(msg), 'availability untouched');
  equal(modelAvailableInRegion('qwen-image-3.0', 'us-east-1'), false, 'regional truth unchanged by credential outcomes');
});

// ── E7 ceiling is visible, priced and counted ──────────────────────────────

await (async () => {
  await asyncTest('the terminal request is a real call: counted, priced and traced', async () => {
    let ran = 0;
    const r = await runDeepSeek([fnRound('c1', 'read_file', '{}')],
      { onClientTool: async () => { ran += 1; return 'x'; }, maxToolRounds: 6 });
    // Six tool-capable rounds plus one forced answer is SEVEN provider calls.
    equal(r.requests, 7, 'six tool rounds + one terminal response = seven calls, not six');
    equal(ran, 5, 'the sixth round does not run another tool; it prepares the terminal request');
    equal((r.done as Record<string, unknown>).providerCalls, 7, 'the receipt reports every provider call');
    equal((r.done as Record<string, unknown>).ceilingHit, true, 'and that the turn ended at the tool ceiling');
    equal((r.done as Record<string, unknown>).continuations, 6, 'continuations counted separately from the first call');
    assert((r.done.cost as number) > 0, 'the terminal request is priced like any other round');
    const src = readFileSync('src/utils/senders.ts', 'utf8');
    assert(src.includes('DeepSeek terminal response (tool ceiling)'), 'and traced under its own work-log entry');
    assert(/settleBody[\s\S]{0,400}signal,/.test(src), 'the terminal request shares the turn cancellation signal');
  });
})();

// ── Alibaba serializer constraints ─────────────────────────────────────────

test('thinking mode is never serialized on a non-streaming transport', () => {
  const nonStreaming = buildQwenTextRequest(
    { model: 'qwen3.8-flash', messages: [{ role: 'user', content: 'hi' }], enable_thinking: true },
    { streaming: false },
  );
  equal(nonStreaming.enable_thinking, undefined, 'omitted entirely, not sent as false');
  const streaming = buildQwenTextRequest(
    { model: 'qwen3.8-flash', messages: [{ role: 'user', content: 'hi' }], enable_thinking: true },
    { streaming: true },
  );
  equal(streaming.enable_thinking, true, 'permitted once the transport actually streams');
  // Default (no options) is the conservative one.
  equal(buildQwenTextRequest({ model: 'qwen3.8-flash', messages: [], enable_thinking: true }).enable_thinking,
    undefined, 'the default assumes non-streaming');
});

test('tool_choice is constrained and the reserved name is refused', () => {
  const msgs = [{ role: 'user' as const, content: 'hi' }];
  equal(buildQwenTextRequest({ model: 'q', messages: msgs, tool_choice: 'auto' }).tool_choice, 'auto', 'auto allowed');
  equal(buildQwenTextRequest({ model: 'q', messages: msgs, tool_choice: 'none' }).tool_choice, 'none', 'none allowed');
  equal(buildQwenTextRequest({ model: 'q', messages: msgs, tool_choice: 'required' }).tool_choice, 'auto',
    'an unsupported value falls back to auto rather than erroring the turn');
  equal(buildQwenTextRequest({ model: 'q', messages: msgs }).tool_choice, undefined, 'absent stays absent');
  const tools = qwenFunctionTools([
    { type: 'function', function: { name: 'search' } },
    { type: 'function', function: { name: 'Search' } },
    { type: 'function', function: { name: 'read_file' } },
  ]);
  equal(tools.map(t => (t.function as Record<string, unknown>).name), ['read_file'],
    'a function tool named `search` is dropped in any casing');
});

test('multimodal content only reaches models whose profile supports it', () => {
  const multimodal = [{ role: 'user' as const, content: [{ type: 'text', text: 'describe' }, { type: 'image_url', image_url: { url: 'u' } }] }];
  const flattened = buildQwenTextRequest({ model: 'q', messages: multimodal }, { supportsMultimodal: false });
  equal(typeof flattened.messages[0].content, 'string', 'flattened to text for a text-only model');
  equal(flattened.messages[0].content, 'describe', 'keeping the text parts');
  const kept = buildQwenTextRequest({ model: 'q', messages: multimodal }, { supportsMultimodal: true });
  assert(Array.isArray(kept.messages[0].content), 'preserved for a capable model');
});

test('tool continuation preserves tool_calls and one response per id, in order', () => {
  const assistant = {
    role: 'assistant' as const, content: '',
    tool_calls: [{ id: 'call_a', type: 'function' }, { id: 'call_b', type: 'function' }],
  };
  const ok = buildQwenToolContinuation(assistant, [
    { toolCallId: 'call_b', content: 'B' },
    { toolCallId: 'call_a', content: 'A' },
  ]);
  equal(ok.error, undefined, 'complete set accepted');
  equal(ok.messages[0], assistant, 'the assistant tool_calls message is preserved');
  equal(ok.messages.map(m => m.tool_call_id), [undefined, 'call_a', 'call_b'],
    'responses are emitted in tool_calls order regardless of the order supplied');
  equal(ok.messages.map(m => m.content), ['', 'A', 'B'], 'each id gets its own result');
  assert(buildQwenToolContinuation(assistant, [{ toolCallId: 'call_a', content: 'A' }]).error, 'a missing response is refused');
  assert(buildQwenToolContinuation(assistant, [
    { toolCallId: 'call_a', content: 'A' }, { toolCallId: 'call_a', content: 'A2' },
  ]).error, 'a duplicate response is refused');
  assert(buildQwenToolContinuation(assistant, [
    { toolCallId: 'call_a', content: 'A' }, { toolCallId: 'call_zzz', content: 'Z' },
  ]).error, 'an unmatched id is refused');
});

test('temporary provider URLs carry the OSS resolve header only when used', () => {
  equal(ossResolveHeader(true), { 'X-DashScope-OssResourceResolve': 'enable' }, 'set when a provider URL is input');
  equal(ossResolveHeader(false), {}, 'and absent otherwise');
});

test('Tokyo pricing is the provider-console-confirmed standard tier', () => {
  near(qwenTextPricing('ap-northeast-1').inputPerMTok!, 0.113, 'Tokyo input');
  near(qwenTextPricing('ap-northeast-1').outputPerMTok!, 0.382, 'Tokyo output');
  near(qwenTextPricing('ap-southeast-1').inputPerMTok!, 0.15, 'Singapore remains the premium tier');
  seedProviderProfiles();
  const qwen = V642_PROFILES.find(p => p.id === 'qwen3.8-flash')!;
  equal(qwen.limits.contextWindow, 1_000_000, '1M context');
  equal(qwen.limits.maxOutput, 131_072, '128K max output');
  assert((qwen.notes ?? []).some(n => /console-confirmed/.test(n)), 'recorded as console-confirmed');
  // Tokyo uses the workspace host; the legacy DashScope domain is not supported there.
  const t = resolveAlibabaUpstream('/alibaba-api/ap-northeast-1/llm-1/compatible-mode/v1/chat/completions');
  assert(t.ok && t.host === 'llm-1.ap-northeast-1.maas.aliyuncs.com', 'Tokyo resolves to the workspace host');
});

// ── §12 landing IA ──────────────────────────────────────────────────────────

test('the landing offers the current destinations, not one door per provider', () => {
  const src = readFileSync('src/components/WelcomeLauncher.tsx', 'utf8');
  for (const d of ['generate', 'interact', 'projects', 'compare', 'hub', 'accounts']) {
    assert(new RegExp(`id: '${d}'`).test(src), `${d} has a door`);
  }
  // The per-provider door row is gone; the local backend stays as secondary.
  assert(!/const doors: SpaceId\[\] = \['xai'/.test(src), 'the ten-provider door row is retired');
  assert(/kind: 'space', id: localId/.test(src), 'the local backend remains a door');
  // Routing goes through the app switcher rather than a second opinion.
  assert(src.includes('onOpenDestination(door.id)'), 'destinations route through the app switcher');
  const app = readFileSync('src/App.tsx', 'utf8');
  assert(/onOpenDestination=\{\(id\) => \{ setStudioWelcome\(false\); switchGlobalDestination\(id\); \}\}/.test(app),
    'and land via the same function the top bar uses, so remembered provider/page apply');
});

// ── §16 creative-page parity ────────────────────────────────────────────────

test('creative pages take their models from the registry, not hard-coded ids', () => {
  for (const [f, ids] of [
    ['src/pages/ProviderImage.tsx', ['QWEN_IMAGE_MODELS']],
    ['src/pages/ProviderVideo.tsx', ['WAN_VIDEO_MODELS', 'ZAI_VIDEO_MODELS']],
  ] as const) {
    const src = readFileSync(f, 'utf8');
    for (const id of ids) assert(src.includes(id), `${f} reads ${id} from the registry`);
    assert(src.includes('resolveRoster('), `${f} resolves eligibility through the one seam`);
    assert(src.includes('rosterLabel('), `${f} shows lifecycle in the option label`);
  }
  // Both Wan models are now reachable, not just Prime.
  equal(WAN_VIDEO_MODELS.map(m => m.id), ['wan3.0-video-prime', 'wan3.0-video'], 'both Wan models exist in the registry');
  equal(QWEN_IMAGE_MODELS.map(m => m.id), ['qwen-image-3.0', 'qwen-image-3.0-pro'], 'both Qwen Image models');
  equal(ZAI_VIDEO_MODELS.map(m => m.id), ['cogvideox-3'], 'Z.ai video is a single honest identity');
});

test('Wan uses the shared duration control over its own range, not xAI rules', () => {
  const src = readFileSync('src/pages/ProviderVideo.tsx', 'utf8');
  assert(src.includes('<DurationControl'), 'the shared control, not a hand-built slider');
  assert(/min=\{WAN_DURATION_MIN\}[\s\S]{0,80}max=\{WAN_DURATION_MAX\}/.test(src), 'over the provider range');
  equal([WAN_DURATION_MIN, WAN_DURATION_MAX], [2, 30], 'which is 2–30s, not xAI 1–15');
  assert(src.includes('smartDuration'), 'Smart Duration is still offered alongside it');
  // CogVideoX keeps its provider-native enum rather than inheriting a slider.
  assert(/value=\{String\(zaiDuration\)\}/.test(src), 'CogVideoX keeps a 5/10 choice');
  assert(!/DurationControl[\s\S]{0,200}zaiDuration/.test(src), 'and is not given a slider it cannot honour');
});

test('source wells are progressive and the duplicate notice is gone', () => {
  const img = readFileSync('src/pages/ProviderImage.tsx', 'utf8');
  assert(/progressiveSourceCount\(refs, QWEN_IMAGE_MAX_REFS\)/.test(img),
    'only the next useful slot is rendered');
  assert(!/Array\.from\(\{ length: QWEN_IMAGE_MAX_REFS \}/.test(img), 'three empty wells are no longer rendered up front');
  assert(img.includes('Remove one to add another'), 'capacity is surfaced before submit, never silently truncated');
  const vid = readFileSync('src/pages/ProviderVideo.tsx', 'utf8');
  assert(vid.includes('headerAside'), 'lifecycle is a compact pill beside the header');
  assert(!/notice=\{blocked \|\| \(isWan \?/.test(vid), 'the duplicate full-width preview notice is gone');
  assert(/cloud-lifecycle-note/.test(readFileSync('src/styles/20-v643.css', 'utf8')), 'with one compact treatment');
});

// ── §13 / §14 incumbent composer parity ─────────────────────────────────────

test('equivalent composer controls share one geometry definition', () => {
  const shell = readFileSync('src/components/CloudStudio.tsx', 'utf8');
  const chip = readFileSync('src/components/Chip.tsx', 'utf8');
  // cloudPill's values are copied from Chip so the language has one definition.
  // Chip expresses size conditionally (`small ? 10 : 11`), so the assertion
  // matches its real expressions rather than a literal it never contains.
  for (const v of ['fontSize: 11', "fontWeight: 500", "padding: '5px 12px'", 'borderRadius: 999']) {
    assert(shell.includes(v), `cloudPill carries ${v}`);
  }
  assert(/fontSize: small \? 10 : 11/.test(chip), 'Chip default size is 11');
  assert(/fontWeight: 500/.test(chip), 'Chip weight is 500');
  assert(/padding: small \? '3px 8px' : '5px 12px'/.test(chip), 'Chip default padding is 5px 12px');
  assert(!/fontSize: 12, padding: '6px 10px'/.test(shell), 'the divergent 12px/6px-10px pill is gone');
  // Count fields and their labels share it rather than inventing a third shape.
  assert(shell.includes('export const cloudCount') && shell.includes('...cloudPill'), 'count fields extend the same pill');
  assert(shell.includes('export const cloudLabel'), 'and their labels match its density');
  const gpt = readFileSync('src/pages/GptImage.tsx', 'utf8');
  assert(!/style=\{\{ width: 48 \}\}/.test(gpt), 'the raw 48px Outputs input is gone');
  assert(/style=\{cloudCount\}/.test(gpt), 'and uses the shared count field');
  // Focus/hover cannot live in an inline style, so they live on the same rows.
  const css = readFileSync('src/styles/20-v643.css', 'utf8');
  assert(/\.floating-command-bar select:focus-visible/.test(css), 'shared focus behaviour for composer selects');
  assert(!/\.cloud-studio select/.test(css), 'and is scoped to the real composer row, not a guessed class');
});

test('GPT Image Edit sources are grouped around the source stage', () => {
  const src = readFileSync('src/pages/GptImage.tsx', 'utf8');
  const stage = src.indexOf('gpt-source-stage');
  const extras = src.indexOf('gpt-source-extras');
  const mask = src.indexOf('Optional mask');
  assert(stage > 0 && extras > stage, 'the primary source stage precedes the optional extras');
  assert(mask > extras, 'and the mask follows both');
  // The collection picker sits with the well it fills.
  const stageBlock = src.slice(stage, extras);
  assert(stageBlock.includes('Source image') && stageBlock.includes('Source from collection'),
    'primary source and its collection picker are one unit');
  // Provider contract untouched: same limits, same handlers, same capabilities.
  assert(src.includes('min={1} max={10}'), 'output limits unchanged');
  assert(src.includes('accept="image/*" multiple'), 'additional-source input unchanged');
  assert(src.includes('is not pixel-exact inpainting'), 'the guidance note is preserved');
});

// ── §19 real outcomes ──────────────────────────────────────────────────────

test('outcomes are emitted at task boundaries only, never for a chat turn', () => {
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  assert(hub.includes('export function emitTaskOutcome'), 'the emitter exists');
  assert(/emitTaskOutcome\(jobId, taskId, 'succeeded', \{[\s\S]{0,100}userAccepted: true/.test(hub),
    'explicit human acceptance is the strongest signal and sets userAccepted');
  assert(/emitTaskOutcome\(jobId, task\.id, \/abort\/i\.test\(msg\) \? 'abandoned' : 'failed'/.test(hub),
    'a cancelled task is abandoned, not failed');
  // v6.4.3.1 closes the same production seam for ordinary workers.
  assert(/if \(task\.checks\?\.length\)/.test(hub), 'declared checks are role-independent');
  assert(/await verifyAndSettleTask\(jobId, task\.id/.test(hub), 'verifying first where declared');
  assert(hub.includes('taskExecutionIds'), 'the outcome links every execution the task consumed');
  // A worker result awaiting review has no outcome yet: nobody has judged it.
  const settle = hub.slice(hub.indexOf("status: role.kind === 'lead' ? 'done' : 'review'"));
  assert(!/emitTaskOutcome\(jobId, task\.id, 'succeeded'\)/.test(settle.slice(0, 300)),
    'a review-gated result is not counted as a success on arrival');
  // Direct Chat must emit nothing.
  for (const f of ['src/pages/Chat.tsx', 'src/utils/senders.ts']) {
    assert(!readFileSync(f, 'utf8').includes('recordOutcome('), `${f} emits no task outcome`);
  }
});

// ── §20 scoring ────────────────────────────────────────────────────────────

test('call volume is confidence, never a quality bonus', () => {
  // The RC6 shape: executions alone used to add up to 20 points.
  const src = readFileSync('src/utils/recommendations.ts', 'utf8');
  assert(!/evidence\.executions \* 2/.test(src), 'the raw call-count bonus is gone');
  assert(/sample size, not a quality signal/.test(src), 'and is described as sample size');
  // Confidence rises with TASKS and saturates.
  equal(observedConfidence(0), 0, 'no tasks, no confidence');
  near(observedConfidence(5), 0.5, 'half sample');
  equal(observedConfidence(10), 1, 'saturates at ten');
  equal(observedConfidence(500), 1, 'and does not keep climbing');
  // Performance only from real outcome fields; absent fields are skipped.
  equal(outcomePerformance({}), null, 'no usable outcome yields null, not zero');
  near(outcomePerformance({ completionRate: 1 })!, 1, 'a single field is usable on its own');
  const mixed = outcomePerformance({ completionRate: 1, verifierPassRate: 0 })!;
  assert(mixed > 0 && mixed < 1, 'fields combine rather than one overriding');
  // "Nobody checked" is not "it failed".
  assert(outcomePerformance({ completionRate: 1, userAcceptanceRate: null })! === 1,
    'an unrated task does not drag the figure down');
  assert(/low sample — treat as provisional/.test(describeOutcome({ tasks: 1, completionRate: 1 }, 0.1)),
    'a one-task sample is labelled provisional');
  assert(/settled sample/.test(describeOutcome({ tasks: 10, completionRate: 1 }, 1)), 'a full sample is labelled settled');
});

// ── §21 composed incumbent profiles ────────────────────────────────────────

test('incumbent profiles are composed from existing registries, not retyped', () => {
  const seeded = seedIncumbentProfiles([XAI_CATALOG]);
  assert(seeded >= 1, `seeded ${seeded} xAI models from the catalog`);
  const grok = profileFor('xai', CHAT_MODELS[0].id)!;
  assert(grok, 'a catalog model now has a profile');
  equal(grok.label, CHAT_MODELS[0].label, 'label from the catalog');
  equal(grok.modalities.image, CHAT_MODELS[0].supportsVision === true, 'vision from the catalog');
  near(grok.pricing!.inputPerMTok!, CHAT_MODELS[0].inputPricePerM, 'price from the catalog, not retyped');
  assert((grok.notes ?? []).some(n => /composed from/.test(n)), 'and says where it came from');
  // Unknown still means unknown: context limits are not in these catalogs.
  equal(grok.limits.contextWindow, undefined, 'a fact the registries lack stays absent');
  equal(grok.modalities.video, 'unknown', 'rather than being defaulted to false');
});

// ── §22 crew vs creative ───────────────────────────────────────────────────

test('creative services are not offered as crew roles', () => {
  seedProviderProfiles();
  const wan = profileFor('alibaba', 'wan3.0-video-prime')!;
  const qwen = profileFor('alibaba', 'qwen3.8-flash')!;
  equal(modelClass(wan), 'creative', 'a video generator is a creative service');
  equal(modelClass(qwen), 'crew', 'a text model is crew');
  equal(modelClass(profileFor('zai', 'glm-image')!), 'creative', 'an image generator is creative');
  // A Hub role picker asks for crew and therefore refuses the generator.
  const conn = buildProviderConnections({ alibaba: 'k' },
    { alibaba: JSON.stringify({ region: 'ap-northeast-1', workspaceId: 'llm-1' }) }).find(c => c.id === 'alibaba');
  const crew = resolveRoster('alibaba', [{ id: 'qwen3.8-flash' }, { id: 'wan3.0-video-prime' }], conn, { modelClass: 'crew' });
  assert(crew.find(e => e.id === 'qwen3.8-flash')!.eligible, 'the text model can take a role');
  const gen = crew.find(e => e.id === 'wan3.0-video-prime')!;
  assert(!gen.eligible && /creative service/.test(gen.detail ?? ''), 'the generator is refused, with the reason');
  // And the Hub actually asks for it.
  assert(readFileSync('src/components/HubWorkspace.tsx', 'utf8').includes("modelClass: 'crew'"),
    'the Hub role picker requests crew models');
});

// ── §19 confirmation: no synthesized quality signals ───────────────────────

test('a settled task records completion, never a quality signal it did not earn', () => {
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  // The earlier draft forced `firstPass: true` on the Lead path.
  assert(!/emitTaskOutcome\(jobId, task\.id, 'succeeded', \{ firstPass: true \}\)/.test(hub),
    'the forced first-pass flag is gone');
  assert(/firstPass: \(task\.attempts \?\? 1\) <= 1 && status === 'succeeded'/.test(hub),
    'first-pass is derived from attempts, and a caller cannot assert it');
  assert(!/firstPass\?: boolean/.test(hub), 'callers may no longer pass firstPass at all');
  // Acceptance and verification come only from their own real events.
  assert(/userAccepted: true/.test(hub) && hub.indexOf('userAccepted: true') > hub.indexOf('export function acceptTask'),
    'userAccepted is set only where a human accepted');
  assert(/export function emitVerifiedOutcome/.test(hub), 'verification has its own emitter');
  const plain = hub.slice(hub.indexOf('export function emitTaskOutcome'), hub.indexOf('/** The review gate'));
  assert(!/verifier: 'passed'/.test(plain), 'a plain completion never claims verification');
});

// ── §27 dependency validation ──────────────────────────────────────────────

test('malformed plans fail explicitly instead of becoming permanently blocked', () => {
  const self = validateTaskDependencies([{ id: 'a', title: 'A', dependsOn: ['a'] }]);
  equal(self.map(f => f.kind), ['self'], 'a self-dependency is reported');
  assert(/could never start/.test(self[0].detail), 'and explained in those terms');

  const cycle = validateTaskDependencies([
    { id: 'a', title: 'A', dependsOn: ['b'] },
    { id: 'b', title: 'B', dependsOn: ['a'] },
  ]);
  assert(cycle.some(f => f.kind === 'cycle'), 'a two-task cycle is reported');
  assert(/loop/.test(cycle.find(f => f.kind === 'cycle')!.detail), 'and named as a loop');

  const deep = validateTaskDependencies([
    { id: 'a', dependsOn: ['b'] }, { id: 'b', dependsOn: ['c'] }, { id: 'c', dependsOn: ['a'] },
  ]);
  assert(deep.some(f => f.kind === 'cycle'), 'a three-task cycle is reported');

  const missing = validateTaskDependencies([{ id: 'a', title: 'A', dependsOn: ['ghost'] }]);
  equal(missing.map(f => f.kind), ['missing'], 'a dependency outside the plan is reported');

  // A valid plan is silent, including a diamond, which is not a cycle.
  equal(validateTaskDependencies([
    { id: 'a', dependsOn: [] }, { id: 'b', dependsOn: ['a'] },
    { id: 'c', dependsOn: ['a'] }, { id: 'd', dependsOn: ['b', 'c'] },
  ]), [], 'a diamond dependency is valid');

  // Readiness derives from settled dependencies.
  const settled = (t: { status: string }) => t.status === 'done';
  const all = [{ id: 'a', status: 'done' }, { id: 'b', status: 'todo' }];
  assert(taskIsReady({ id: 'b', status: 'todo', dependsOn: ['a'] }, all, settled), 'ready once its dependency settled');
  assert(!taskIsReady({ id: 'b', status: 'todo', dependsOn: ['c'] },
    [...all, { id: 'c', status: 'todo' }], settled), 'blocked while it has not');
  assert(!taskIsReady({ id: 'b', status: 'doing', dependsOn: [] }, all, settled), 'a running task is not re-run');
});

// ── §28 verification → outcome ─────────────────────────────────────────────

test('verification verdicts come from deterministic checks, not model claims', () => {
  equal(verifierVerdict([]), 'skipped', 'no checks means skipped, not passed');
  equal(verifierVerdict([{ kind: 'script', passed: true, detail: 'typecheck exited 0' }]), 'passed', 'all pass');
  equal(verifierVerdict([
    { kind: 'script', passed: true, detail: 'x' },
    { kind: 'artifact', passed: false, detail: 'missing' },
  ]), 'failed', 'any failure fails the verdict');
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  assert(/Model text saying|"The model said it was done" is not verification/.test(hub),
    'and the distinction is stated where someone will read it');
  assert(!/replan/i.test(hub.slice(hub.indexOf('emitVerifiedOutcome'))), 'a failed check does not trigger replanning');
});

// ── §28 verification linkage ────────────────────────────────────────────────

test('only checks the runner can actually execute become verification', () => {
  equal(parsePlanChecks(undefined), [], 'no verify field means no checks');
  equal(parsePlanChecks([{ script: 'typecheck' }]), [{ kind: 'script', script: 'typecheck' }], 'an allowlisted script');
  equal(parsePlanChecks([{ artifact: 'dist/out.js' }]), [{ kind: 'artifact', path: 'dist/out.js' }], 'an artifact path');
  // A plan cannot smuggle a command in by naming it here.
  equal(parsePlanChecks([{ script: 'dev' }]), [], 'a daemon script is dropped');
  equal(parsePlanChecks([{ script: 'rm -rf /' }]), [], 'a shell string is dropped');
  equal(parsePlanChecks([{ artifact: '../../etc/passwd' }]), [], 'a traversing artifact path is dropped');
  equal(parsePlanChecks([{ note: 'looks good to me' }]), [], 'a prose claim is not a check');
  equal(parsePlanChecks('typecheck'), [], 'a non-array is ignored');
  assert(parsePlanChecks(Array.from({ length: 10 }, () => ({ script: 'typecheck' }))).length <= 4, 'bounded');
});

test('a task with no declared verification makes no verification claim', () => {
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  assert(/export async function runTaskChecks/.test(hub), 'checks run through one function');
  // v6.6.1 - "declared" includes the contract an interactive-web producer
  // always carries (effectiveChecks); anything else still runs nothing.
  assert(/if \(!job \|\| !task \|\| !effectiveChecks\(job, task\)\.length\) return \[\]/.test(hub), 'no checks means nothing runs');
  assert(/if \(!jobNow \|\| !task \|\| !effectiveChecks\(jobNow, task\)\.length\) return false/.test(hub), 'and nothing is claimed');
  assert(/if \(checks\.length\) \{\s*verified = await verifyAndSettleTask/.test(hub), 'the runner asks only when checks apply');
  assert(/if \(!verified && \(role\.kind === 'lead' \|\| !gate\)\) emitTaskOutcome\(jobId, task\.id, 'succeeded'\)/.test(hub),
    'an unchecked settled task records plain completion (no verifier, no acceptance); a gated result remains unjudged');
  // Script checks go through the guarded runner, never a direct spawn.
  assert(hub.includes('runWorkspaceScript(jobId, check.script, signal)'), 'script checks use the safe runner');
  assert(!/spawn\(/.test(hub), 'hub.ts spawns nothing itself');
  assert(hub.includes('workspaceFileExists'), 'artifact checks use contained lookup');
});

// ── §27 repair visibility ──────────────────────────────────────────────────

test('an automatically repaired plan is persisted and shown before approval', () => {
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  assert(/planRepairs\?: PlanRepair\[\]/.test(hub), 'repairs are persisted on the job');
  assert(/planRepairs: repairs\.length \? repairs : undefined/.test(hub), 'and written with the plan');
  assert(/removedDependencyTitle/.test(hub), 'naming what was removed, not just that something was');
  const ui = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  assert(/job\.planRepairs \?\? \[\]/.test(ui), 'the board renders them');
  assert(/corrected \{job\.planRepairs!\.length\} dependenc/.test(ui), 'with a count');
  assert(/The plan below is the corrected one/.test(ui), 'and states that approval applies to the corrected graph');
  // It must appear with the other pre-approval banners, not after execution.
  assert(ui.indexOf('planRepairs') < ui.indexOf('blockedTasks.length > 0'), 'rendered among the board banners');
});

console.log(`v6.4.3 contracts: ${passed}/${passed + (process.exitCode ? 1 : 0)} reported ($0).`);
