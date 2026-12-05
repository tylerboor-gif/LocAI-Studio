// v6.8.8.5 session 4, Gate D (D3): Antigravity offered to any Gemini seat, with honest labels and a one-time live account check.
//   - offered to gemini-4-neon and gemini-3.8-flash seats (the agent, not the seat's model, does the work), never to an OpenAI seat;
//   - the choice says the cost is not capped and approval is asked; it names what the environment lacks (read from the registry);
//   - a first run without unknown-cost approval is refused (UnknownPricingBudgetError) before any request; an approved run sends the
//     agent id and no model;
//   - the account check: 200 is "listed" and cached per key fingerprint (no second request), another status is cached with its code,
//     a network failure is not cached; executionReadiness says what it found;
//   - buildLanes lists Antigravity switched off with its reason; it is never one of REMOTE_LANE_ENVIRONMENTS and choosing it does nothing.
// Real executionEnvironment / executionReadiness / providerExecution / antigravityAccountCheck / hubBuild; fetch is a stand-in. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import {
  executionEnvironments, executionEnvironmentSpec, environmentChoiceLabel, environmentChoiceDetail, environmentGaps, registeredExecutionEnvironments,
} from '../../src/utils/executionEnvironment';
import { executionReadiness } from '../../src/utils/executionReadiness';
import { runProviderExecution } from '../../src/utils/providerExecution';
import { UnknownPricingBudgetError } from '../../src/utils/inferenceBroker';
import {
  ANTIGRAVITY_AGENT, checkAntigravityAccount, antigravityAccountCheck, antigravityCheckLine, keyFingerprint,
} from '../../src/utils/antigravityAccountCheck';
import { REMOTE_LANE_ENVIRONMENTS, isRemoteLaneEnvironment } from '../../src/utils/remoteCodeJob';
import { buildLanes, chooseLane, openSheet, isSheetLaneId } from '../../src/utils/hubBuild';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const claim = undefined as never;
const ID = (s: string) => `v6885.s4.gated.${s}`;
const origFetch = globalThis.fetch;
const CHECK_KEY = 'locai.execution.antigravityCheck.v1';
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
const AG = 'gemini-antigravity';
const NOW = Date.UTC(2026, 10, 13, 12, 0, 0);   // a fixed date; nothing here reads today's

proves({ claim, id: ID('g.antigravity_is_offered_to_any_gemini_seat_and_not_to_an_openai_seat'), evidence: 'production-behavior', sourceRef: 'executionEnvironment.executionEnvironments (managed agent: provider === gemini)' }, () => {
  for (const model of ['gemini-4-neon', 'gemini-3.8-flash', 'gemini-4-hydrogen']) for (const surface of ['hub', 'projects', 'roundtable']) {
    assert.ok(executionEnvironments('gemini', model, surface).some(s => s.id === AG), `${model} on ${surface} is offered Antigravity`);
  }
  assert.ok(!executionEnvironments('gemini', 'gemini-4-neon', 'interact').some(s => s.id === AG), 'Interact does not become an autonomous workspace');
  assert.ok(!executionEnvironments('openai', 'gpt-6-sol', 'hub').some(s => s.id === AG), 'not to an OpenAI seat');
  assert.ok(!executionEnvironments('anthropic', 'claude-sonnet-5', 'hub').some(s => s.id === AG), 'nor an Anthropic seat');
  assert.equal(executionEnvironmentSpec(AG)!.provider, 'gemini');
});

proves({ claim, id: ID('g.the_choice_says_the_cost_is_not_capped_approval_is_asked_and_what_it_lacks'), evidence: 'production-behavior', sourceRef: 'executionEnvironment.environmentChoiceLabel / environmentChoiceDetail / environmentGaps / costNote' }, () => {
  const spec = executionEnvironmentSpec(AG)!;
  assert.equal(spec.billing.hardBound, false);
  assert.equal(environmentChoiceLabel(spec), 'Antigravity · preview · cost not capped — asks for your approval of unknown cost before its first run');
  assert.match(environmentChoiceLabel(spec), /cost not capped/); assert.match(environmentChoiceLabel(spec), /approval of unknown cost before its first run/);
  assert.deepEqual(environmentGaps(spec), ['no network allowlist LocAI sets', 'no binary file input']);
  assert.match(environmentChoiceDetail(spec), /^Antigravity · preview has no network allowlist LocAI sets and no binary file input\. /);
  // the other environments carry no cost note and are labelled by their name only
  for (const s of registeredExecutionEnvironments().filter(s => s.id !== AG)) assert.equal(environmentChoiceLabel(s), s.label, `${s.id}: unchanged`);
  assert.deepEqual(environmentGaps(executionEnvironmentSpec('openai-shell')!), [], 'Hosted Shell lacks neither (an allowlist is set, binary files go in)');
  assert.equal(environmentChoiceDetail(executionEnvironmentSpec('openai-shell')!), '');
});

await provesAsync({ claim, id: ID('g.a_first_run_without_unknown_cost_approval_is_refused_before_any_request'), evidence: ['production-behavior', 'wire-request'], sourceRef: 'providerExecution.runProviderExecution (reservation unknown + allowUnknownCost false → UnknownPricingBudgetError); ANTIGRAVITY_AGENT on the wire' }, async () => {
  let calls = 0; const wires: Array<Record<string, unknown> | undefined> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls++; const url = String(input), body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    if (init?.method === 'DELETE') return json({ deleted: true });
    if (url.endsWith('/interactions')) { wires.push(body); return json({ id: 'ag_i', environment_id: 'ag_e', status: 'completed', usage: { total_input_tokens: 20, total_output_tokens: 4 }, outputs: [{ type: 'text', text: 'Done' }] }); }
    if (url.endsWith('/ag_e')) return json({ id: 'ag_e', status: 'active' });
    if (url.endsWith('/ag_i')) return json({ id: 'ag_i', status: 'completed' });
    if (url.includes('/files?recursive')) return json({ files: [{ type: 'FILE', path: '/workspace/output.txt', mime_type: 'text/plain' }] });
    if (url.includes('alt=media')) return new Response('Exact text output');
    throw new Error(`Unexpected Antigravity fixture wire ${url}`);
  }) as typeof fetch;
  try {
    const base = { provider: 'gemini' as const, model: 'gemini-4-neon', key: 'fixture-key', surface: 'hub' as const, scopeId: 'gate-d', actionId: 'gate-d-1', prompt: 'Produce output.txt', system: '', files: [] as never[], signal: new AbortController().signal, importFiles: async () => {} };
    // a Gemini 4 Neon seat, no approval of unknown cost: refused before anything is sent
    await assert.rejects(() => runProviderExecution({ ...base, config: { environmentId: AG }, budget: { id: 'strict-agent', ceilingUsd: 0.1 } }), UnknownPricingBudgetError);
    assert.equal(calls, 0, 'nothing was sent');
    await assert.rejects(() => runProviderExecution({ ...base, model: 'gemini-3.8-flash', actionId: 'gate-d-2', config: { environmentId: AG }, budget: { id: 'strict-agent-2', ceilingUsd: 0.1 } }), UnknownPricingBudgetError);
    assert.equal(calls, 0, 'the same for a gemini-3.8-flash seat');
    // approved: it runs, and the wire names the agent, not the seat's model
    await runProviderExecution({ ...base, scopeId: 'gate-d-ok', actionId: 'gate-d-ok', config: { environmentId: AG, allowUnknownCost: true }, requiredOutputs: ['output.txt'] });
    assert.ok(wires.length >= 1); assert.equal(wires[0]!.agent, ANTIGRAVITY_AGENT); assert.equal(ANTIGRAVITY_AGENT, 'antigravity-preview-09-2026');
    assert.equal(wires[0]!.model, undefined, 'the seat\'s model is not sent: the agent does the work');
  } finally { globalThis.fetch = origFetch; }
});

await provesAsync({ claim, id: ID('g.account_check_200_is_listed_cached_per_key_other_status_cached_network_failure_not'), evidence: ['production-behavior', 'wire-request'], sourceRef: 'antigravityAccountCheck.checkAntigravityAccount / antigravityAccountCheck / antigravityCheckLine; executionReadiness detail' }, async () => {
  localStorage.removeItem(CHECK_KEY); localStorage.removeItem('grok-studio-gemini-key');
  const seen: Array<{ url: string; method?: string; key: string | null }> = [];
  const fetchOf = (answer: (n: number) => Response | Error) => ((async (url: RequestInfo | URL, init?: RequestInit) => {
    seen.push({ url: String(url), method: init?.method, key: new Headers(init?.headers).get('x-goog-api-key') });
    const a = answer(seen.length); if (a instanceof Error) throw a; return a;
  }) as typeof fetch);
  // before any check, the choice says so
  assert.equal(antigravityAccountCheck('key-one'), undefined);
  assert.equal(antigravityCheckLine(undefined), 'Not checked against your account yet.');
  // 200 → listed, request is the agent's model record with the key header
  const one = await checkAntigravityAccount('key-one', { now: () => NOW, fetchImpl: fetchOf(() => json({ name: 'models/antigravity-preview-09-2026' })) });
  assert.deepEqual(one, { fingerprint: keyFingerprint('key-one'), at: NOW, listed: true, status: 200 });
  assert.deepEqual(seen, [{ url: '/gemini/v1beta/models/antigravity-preview-09-2026', method: 'GET', key: 'key-one' }]);
  assert.deepEqual(antigravityAccountCheck('key-one'), one, 'cached per key fingerprint');
  assert.ok(!localStorage.getItem(CHECK_KEY)!.includes('key-one'), 'the key itself is never stored');
  // a second call for the same key makes no request
  assert.deepEqual(await checkAntigravityAccount('key-one', { now: () => NOW + 1, fetchImpl: fetchOf(() => new Error('must not be called')) }), one);
  assert.equal(seen.length, 1, 'no second fetch');
  // another key has its own entry; 403 is cached with its code and read as not listed
  const two = await checkAntigravityAccount('key-two', { now: () => NOW, fetchImpl: fetchOf(() => json({ error: 'denied' }, 403)) });
  assert.deepEqual(two, { fingerprint: keyFingerprint('key-two'), at: NOW, listed: false, status: 403 });
  assert.notEqual(keyFingerprint('key-one'), keyFingerprint('key-two'));
  assert.equal(seen.length, 2);
  assert.deepEqual(await checkAntigravityAccount('key-two', { fetchImpl: fetchOf(() => new Error('must not be called')) }), two); assert.equal(seen.length, 2, '403 is cached: not asked again');
  assert.equal(antigravityAccountCheck('key-one')!.listed, true, 'the first key\'s entry is untouched');
  // a network failure: undefined, nothing cached, so the next call asks again
  assert.equal(await checkAntigravityAccount('key-three', { fetchImpl: fetchOf(() => new TypeError('Failed to fetch')) }), undefined);
  assert.equal(antigravityAccountCheck('key-three'), undefined, 'not cached');
  const three = await checkAntigravityAccount('key-three', { now: () => NOW, fetchImpl: fetchOf(() => json({}, 404)) });
  assert.deepEqual(three, { fingerprint: keyFingerprint('key-three'), at: NOW, listed: false, status: 404 }); assert.equal(seen.length, 4, 'asked again after the failure');
  assert.equal(await checkAntigravityAccount('', { fetchImpl: fetchOf(() => new Error('no key, no request')) }), undefined);
  // force re-asks
  await checkAntigravityAccount('key-one', { force: true, now: () => NOW + 5, fetchImpl: fetchOf(() => json({}, 200)) }); assert.equal(seen.length, 5);
  // what the choice and the readiness say
  assert.match(antigravityCheckLine(one), /^Checked against your account on .*2026: Google lists the Antigravity agent for this key\.$/);
  assert.match(antigravityCheckLine(two), /: Google did not confirm the Antigravity agent for this key \(HTTP 403\), so its first run may be refused\.$/);
  localStorage.setItem('grok-studio-gemini-key', 'key-one');
  assert.match(executionReadiness('gemini', 'gemini-4-neon', { environmentId: AG }).detail, /^Antigravity preview uses provider-managed networking\. Checked against your account on .*: Google lists the Antigravity agent for this key\.$/);
  localStorage.setItem('grok-studio-gemini-key', 'key-two');
  assert.match(executionReadiness('gemini', 'gemini-4-neon', { environmentId: AG }).detail, /\(HTTP 403\)/);
  localStorage.setItem('grok-studio-gemini-key', 'never-checked');
  assert.match(executionReadiness('gemini', 'gemini-4-neon', { environmentId: AG }).detail, /Not checked against your account yet\./);
  assert.equal(executionReadiness('gemini', 'gemini-4-neon', { environmentId: AG }).state, 'unknown', 'nothing is blocked on the check');
  assert.match(environmentChoiceDetail(executionEnvironmentSpec(AG)!), /Not checked against your account yet\.$/);
  localStorage.removeItem(CHECK_KEY); localStorage.removeItem('grok-studio-gemini-key');
});

proves({ claim, id: ID('g.the_build_sheet_lists_antigravity_switched_off_with_its_reason_and_it_is_never_a_lane'), evidence: 'production-behavior', sourceRef: 'hubBuild.buildLanes (notLanes) / chooseLane / isSheetLaneId; remoteCodeJob.REMOTE_LANE_ENVIRONMENTS' }, () => {
  assert.ok(!(REMOTE_LANE_ENVIRONMENTS as readonly string[]).includes(AG), 'never one of the remote lanes');
  assert.equal(isRemoteLaneEnvironment(AG), false); assert.equal(isSheetLaneId(AG), false); assert.equal(isSheetLaneId('openai-shell'), true); assert.equal(isSheetLaneId('ci-mac'), true);
  const lanes = buildLanes({ connections: [{ id: 'gemini', connected: true, credentialPresent: true, configComplete: true }, { id: 'openai', connected: true }, { id: 'anthropic', connected: true }], catalogs: { gpt: [{ id: 'gpt-6-sol' }], claude: [{ id: 'claude-sonnet-5' }] } });
  const ag = lanes.find(l => l.id === AG)!;
  assert.ok(ag, 'listed, not left out without a word'); assert.equal(ag.enabled, false, 'switched off even with Gemini connected'); assert.equal(ag.label, 'Antigravity · preview'); assert.equal(ag.writer, undefined);
  assert.equal(ag.reason, "Antigravity · preview can be a seat's environment but not a remote lane: it has no network allowlist LocAI sets and no binary file input.");
  assert.deepEqual(lanes.map(l => l.id).slice(-1), [AG], 'after the lanes it could never be');
  // choosing it does nothing
  const sheet = openSheet({ environmentId: 'ci-mac', writer: { provider: 'gpt', model: 'gpt-6-sol' }, pack: { count: 1, cap: 2000, bytes: 1, omit: [], add: [] }, checks: [], allowedPaths: ['src/'], dependencyChanges: false, spendLimitUsd: 2, hours: 8, target: 'main' } as never);
  assert.equal(chooseLane(sheet, { ...ag, enabled: true, writer: { provider: 'gemini', model: 'gemini-4-neon' } }), sheet, 'even a forced-enabled Antigravity choice does not become the sheet\'s lane');
});

finishEvidenceSuite('v6.8.8.5 session 4 Gate D — Antigravity: offered to Gemini seats, honest labels, one-time account check, never a lane');
