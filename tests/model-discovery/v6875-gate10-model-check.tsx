// v6.8.7.5 Gate 10 items 1 and 2 — new models, checked everywhere; the pill stays.
// Item 1: every keyed provider's model list is read shortly after launch and every four hours, whichever space is open,
// through the same list calls and recordRawCatalog. Item 2: the top-bar pill is always there; quiet with no count when
// nothing is new, and it says when the lists were last read. Fixtures only: no provider, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { NewModelsIndicator } from '../../src/components/NewModelsIndicator';
import { fetchOpenAIModels, catalogReadout } from '../../src/utils/openai';
import { recordRawCatalog, pendingDiscoveries, acknowledgeDiscoveries, __resetDiscoveriesForTests } from '../../src/utils/modelDiscovery';
import {
  startModelChecks, runModelCheck, modelCheckState, lastModelCheckAt, failedModelChecks,
  MODEL_CHECK_INTERVAL_MS, MODEL_CHECK_FRESH_MS, MODEL_CHECK_LAUNCH_DELAY_MS, type ModelCheckJobs,
} from '../../src/utils/modelCheck';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

type N = TestRenderer.ReactTestInstance;
const textOf = (n: N): string => n.children.map(c => (typeof c === 'string' ? c : textOf(c))).join('');
const reset = () => { __resetDiscoveriesForTests(); try { localStorage.removeItem('locai.modelCheck.v1'); localStorage.removeItem('locai.discovery.ackAt.v1'); } catch { /* none */ } };
const flush = () => new Promise(res => setTimeout(res, 0));

await provesAsync({ claim: undefined as never, id: 'v6875.gate10.models_checked_at_launch_and_every_four_hours', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'modelCheck.startModelChecks → job (openai.fetchOpenAIModels) → modelDiscovery.recordRawCatalog → noteCatalogChecked' }, async () => {
  reset();
  assert.equal(MODEL_CHECK_INTERVAL_MS, 4 * 60 * 60 * 1000, 'the stated interval: every four hours');
  // Substituted timers: the scheduler is driven by hand, so "launch" and "four hours later" are explicit.
  const timeouts: Array<() => void> = [], intervals: Array<{ fn: () => void; ms: number }> = [];
  const timers = { setTimeout: ((fn: () => void, ms: number) => { assert.equal(ms, MODEL_CHECK_LAUNCH_DELAY_MS); timeouts.push(fn); return 1; }) as unknown as typeof setTimeout, clearTimeout: (() => {}) as typeof clearTimeout,
    setInterval: ((fn: () => void, ms: number) => { intervals.push({ fn, ms }); return 2; }) as unknown as typeof setInterval, clearInterval: (() => {}) as typeof clearInterval };
  // OpenAI through its real list call (the one that used to run only on entering GPT or Compare); a substituted transport.
  let listed = ['gpt-5.5'], openaiCalls = 0;
  const oldFetch = globalThis.fetch;
  globalThis.fetch = (async (url: RequestInfo | URL) => { assert.equal(String(url), '/openai/v1/models'); openaiCalls++; return new Response(JSON.stringify({ data: listed.map(id => ({ id })) }), { status: 200 }); }) as typeof fetch;
  let kimiCalls = 0;
  const jobs: ModelCheckJobs = {
    openai: async () => { await fetchOpenAIModels('fixture-key'); return catalogReadout().error; },
    kimi: async () => { kimiCalls++; return 'HTTP 401'; },   // a failed read is recorded, never hidden
  };
  try {
    const stop = startModelChecks(() => jobs, { timers });
    assert.equal(intervals[0].ms, MODEL_CHECK_INTERVAL_MS);
    assert.equal(openaiCalls, 0, 'nothing before the launch check fires');
    timeouts[0](); await flush(); await flush();
    assert.equal(openaiCalls, 1, 'launch: OpenAI is read without opening the GPT space');
    assert.equal(kimiCalls, 1);
    const afterLaunch = modelCheckState();
    assert.equal(afterLaunch.providers.openai?.ok, true);
    assert.deepEqual(failedModelChecks().map(f => [f.provider, f.error]), [['kimi', 'HTTP 401']]);
    assert.ok(lastModelCheckAt()! > 0);

    // A new model appears at the provider; four hours later the scheduled check sees it, whichever space is open.
    listed = ['gpt-5.5', 'gpt-9-fixture-new'];
    const realNow = Date.now; Date.now = () => realNow() + MODEL_CHECK_INTERVAL_MS;
    try { intervals[0].fn(); await flush(); await flush(); } finally { Date.now = realNow; }
    assert.equal(openaiCalls, 2, 'read again on the interval');
    assert.ok(pendingDiscoveries().some(d => d.provider === 'openai' && d.model === 'gpt-9-fixture-new'), 'recorded through recordRawCatalog');
    stop();

    // A list read in the last ten minutes (by any caller) is not read again by the scheduled check.
    recordRawCatalog('gemini', ['gemini-3.8-flash']);
    let geminiCalls = 0;
    const asked = await runModelCheck({ gemini: async () => { geminiCalls++; } });
    assert.deepEqual(asked, []); assert.equal(geminiCalls, 0);
    assert.ok(MODEL_CHECK_FRESH_MS <= 10 * 60 * 1000);
    // No key, no job: a provider App supplies no job for is never called.
    assert.deepEqual(await runModelCheck({}), []);
  } finally { globalThis.fetch = oldFetch; }
});

await provesAsync({ claim: undefined as never, id: 'v6875.gate10.pill_stays_quiet_with_last_check', evidence: 'production-mount', sourceRef: 'components/NewModelsIndicator (quiet with no count; last checked from modelCheck)' }, async () => {
  reset();
  let r!: TestRenderer.ReactTestRenderer;
  const pill = () => r.root.findAll(n => n.type === 'button' && n.props['aria-haspopup'] === 'dialog');
  await act(async () => { r = TestRenderer.create(<NewModelsIndicator onOpen={() => {}} />); });
  assert.equal(pill().length, 1, 'with nothing new the pill is still in the top bar');
  assert.equal(r.root.findAll(n => n.props.className === 'nm-count').length, 0, 'quiet: no count');
  assert.equal(r.root.findAll(n => n.props.className === 'nm-dot').length, 0, 'quiet: no dot');
  assert.equal(textOf(r.root.findByProps({ 'data-nm-checked': true })), 'not checked yet');

  // A list is read (any provider, any caller): the pill says when.
  await act(async () => { recordRawCatalog('openai', ['gpt-5.5']); });
  assert.equal(textOf(r.root.findByProps({ 'data-nm-checked': true })), 'checked just now');
  assert.match(String(pill()[0].props.title), /^No new models since you last looked · model lists checked just now/);
  await act(async () => { pill()[0].props.onClick(); });
  assert.equal(textOf(r.root.findByProps({ 'data-nm-head': true }).findByType('b')), 'Nothing new since you last looked');
  assert.match(textOf(r.root.findByProps({ 'data-nm-last-check': true })), /^Model lists checked just now/);
  assert.equal(r.root.findAll(n => n.props['data-open-new-models'] !== undefined && n.type === 'button').length, 1, 'still opens New models');
  await act(async () => { pill()[0].props.onClick(); });

  // Something new: the pill counts it, and still says when the lists were read.
  await act(async () => { recordRawCatalog('openai', ['gpt-5.5', 'gpt-9-fixture-new']); });
  assert.equal(textOf(r.root.findByProps({ className: 'nm-count' })), '1');
  assert.match(String(pill()[0].props.title), /^1 new model since you last looked · model lists checked just now/);
  // Looked at: it goes quiet again, it does not leave.
  await act(async () => { acknowledgeDiscoveries(Date.now() + 1000); });
  assert.equal(pill().length, 1);
  assert.equal(r.root.findAll(n => n.props.className === 'nm-count').length, 0);
  await act(async () => r.unmount());
});

// v6.8.7.5 corrective — the launch crash. With no substituted timers the scheduler must call the timer globals as plain
// functions. A browser throws "Illegal invocation" when window.setTimeout is called with `this` set to another object;
// Node allows it, so here the globals are replaced by ones that throw the same way.
await provesAsync({ claim: undefined as never, id: 'v6875.gate10.default_timers_called_unbound', evidence: 'production-behavior', sourceRef: 'modelCheck.startModelChecks default timers (no opts.timers)' }, async () => {
  const names = ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval'] as const;
  const g = globalThis as unknown as Record<string, (...a: unknown[]) => unknown>;
  const real = Object.fromEntries(names.map(n => [n, g[n]])) as Record<(typeof names)[number], (...a: unknown[]) => unknown>;
  const called: string[] = [];
  try {
    for (const n of names) {
      g[n] = function (this: unknown, ...a: unknown[]) {
        if (this !== undefined && this !== globalThis) throw new TypeError(`Illegal invocation (${n})`);
        called.push(n);
        return real[n].apply(globalThis, a);
      };
    }
    const stop = startModelChecks(() => ({}));
    stop();
  } finally { for (const n of names) g[n] = real[n]; }
  assert.deepEqual(called.sort(), [...names].sort(), 'all four timer globals were used, each called unbound');
});

finishEvidenceSuite('v6.8.7.5 Gate 10 — new models checked everywhere; the pill stays');
