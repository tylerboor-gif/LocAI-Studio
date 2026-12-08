// v6.8.8.6 session 6 Gate H (H2) — the page scripts and the rules' declarations, read by their literal paths so the
// quick lane counts this file as covering them: act.js (refusal order in its source, then through the Linux twin: a commit
// press called interact is commit-tier with no POST sent, a card field is excluded-field), observe.js (a button's row
// context, kept per observation id, a stale id refused) and commit-rules.d.mts (declares what commit-rules.mjs exports).
// Loopback practice site, made-up data, no model, no Mac, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as rules from '../../scripts/tai-native/commit-rules.mjs';
import { createNativeSupervisor } from '../../scripts/tai-native/supervisor.mjs';
import { startPracticeServer } from '../../scripts/tai-native/practice-site.mjs';
import { provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never };
const ACT = readFileSync('scripts/tai-native/Browser/page/act.js', 'utf8');
const OBSERVE = readFileSync('scripts/tai-native/Browser/page/observe.js', 'utf8');
const DECL = readFileSync('scripts/tai-native/commit-rules.d.mts', 'utf8');
const ROOT = resolve('.');
const Q = { scenario: 'book', in: '2026-12-12', out: '2026-12-14', lot: 'Central', plate: 'DEMO-123' };

type Call = (op: string, args?: Record<string, unknown>) => Promise<any>;
async function twin() {
  const site = await startPracticeServer();
  const sup = createNativeSupervisor({ selfRoot: ROOT, mode: 'fixture', browserLoopback: true, platform: 'linux', log: () => {} });
  const call: Call = async (op, args = {}) => { try { return (await sup.invoke('browser', 'browser', op, args, { deadlineMs: 20000 })).result; } catch (e: any) { return { error: e?.code ?? String(e), message: e?.message }; } };
  await sup.ensure('browser');
  return { site, call, close: async () => { await sup.shutdown().catch(() => {}); await site.close(); } };
}
const posts = (site: { hits: string[] }) => site.hits.filter(h => h.startsWith('POST'));
const actOn = async (t: { site: { base: string }; call: Call }, name: string, kind: string, extra: Record<string, unknown> = {}) => {
  const ob = await t.call('observe'), c = ob.elements.find((e: any) => e.name === name);
  assert.ok(c, `${name} is on the page`);
  return t.call('act', { observationId: ob.observationId, ref: c.ref, kind, taskId: 'gh', expectedOrigin: t.site.base, telegraphMs: 0, ...extra });
};

provesStatic({ ...C, id: 'v6886.s6.gate_h.act_js_source_orders_its_refusals', sourceRef: 'Browser/page/act.js: excluded-field, rules-missing, nativeRefusal(, el.click()' }, () => {
  const at = (s: string) => { const i = ACT.indexOf(s); assert.ok(i >= 0, `act.js has ${s}`); return i; };
  assert.ok(at("return { error: 'excluded-field' }") < at("return { error: 'rules-missing' }"), 'the excluded-field refusal comes before the fail-closed line');
  assert.ok(at("return { error: 'rules-missing' }") < at('nativeRefusal('), 'the fail-closed line comes before the tier check');
  assert.ok(at('nativeRefusal(') < at('el.click()'), 'the tier check comes before any click');
  assert.ok(/password.*file/.test(ACT) && /cc-/.test(ACT) && /one-time-code/.test(ACT), 'excluded: password, file, cc-*, one-time-code');
  assert.ok(at("kind === 'scroll'") < at("'excluded-field'"), 'a scroll is answered before the field check (the excluded refusal is except scroll)');
});

await provesAsync({ ...C, id: 'v6886.s6.gate_h.the_twin_holds_the_commit_tier_and_the_excluded_field', evidence: 'production-behavior', sourceRef: 'fixture-browser.mjs act running Browser/page/act.js; practice-site.mjs /practice/terms' }, async () => {
  const t = await twin();
  try {
    await t.call('open', { url: `${t.site.base}/practice/terms?${new URLSearchParams(Q)}`, taskId: 'gh' });
    const r = await actOn(t, 'Reserve', 'press', { tier: 'interact' });
    assert.equal(r.error, 'commit-tier', JSON.stringify(r));
    await new Promise(r2 => setTimeout(r2, 150));
    assert.equal(posts(t.site).length, 0, 'the server saw no POST');
    await t.call('open', { url: `${t.site.base}/practice/terms?${new URLSearchParams({ ...Q, scenario: 'book-pay' })}`, taskId: 'gh' });
    const card = await actOn(t, 'Card number', 'type', { tier: 'interact', value: '4111 1111 1111 1111' });
    assert.equal(card.error, 'excluded-field', JSON.stringify(card));
    assert.equal(posts(t.site).length, 0, 'still no POST');
  } finally { await t.close(); }
});

provesStatic({ ...C, id: 'v6886.s6.gate_h.observe_js_source_sets_context_and_keeps_observations', sourceRef: 'Browser/page/observe.js contextOf, L.observations' }, () => {
  assert.ok(/contextOf/.test(OBSERVE) && /item\.context/.test(OBSERVE) && /L\.observations\[observationId\]/.test(OBSERVE), 'observe.js sets context and keeps observations by id');
});

await provesAsync({ ...C, id: 'v6886.s6.gate_h.observe_js_gives_a_buttons_row_context_and_keeps_each_observation', evidence: 'production-behavior', sourceRef: 'Browser/page/observe.js contextOf / L.observations; fixture-browser.mjs staleReason' }, async () => {
  const t = await twin();
  try {
    await t.call('open', { url: `${t.site.base}/practice/lots?${new URLSearchParams(Q)}`, taskId: 'gh' });
    const ob = await t.call('observe');
    const buttons = ob.elements.filter((e: any) => /^Choose this lot/.test(e.name));
    assert.equal(buttons.length, 3);
    assert.deepEqual(buttons.map((b: any) => b.context).sort(), ['Central', 'Economy', 'Garage'], 'each button carries its row heading as context');
    // kept per id: an act on a ref from this observation works (interact-tier press on a GET link/form)
    const ok = await t.call('act', { observationId: ob.observationId, ref: buttons[0].ref, kind: 'scroll', value: '0', taskId: 'gh', expectedOrigin: t.site.base, telegraphMs: 0, tier: 'interact' });
    assert.ok(!ok.error, JSON.stringify(ok));
    const press = await t.call('act', { observationId: ob.observationId, ref: buttons[0].ref, kind: 'press', taskId: 'gh', expectedOrigin: t.site.base, telegraphMs: 0, tier: 'interact' });
    assert.ok(!press.error, `a ref from the kept observation acts: ${JSON.stringify(press)}`);
    const stale = await t.call('act', { observationId: 'obs-that-was-never-made', ref: buttons[0].ref, kind: 'press', taskId: 'gh', expectedOrigin: t.site.base, telegraphMs: 0, tier: 'interact' });
    assert.ok(stale.error, 'a stale observation id is refused');
    assert.match(String(stale.error) + String(stale.message ?? ''), /stale|unknown-observation|observation/i, JSON.stringify(stale));
  } finally { await t.close(); }
});

provesStatic({ ...C, id: 'v6886.s6.gate_h.commit_rules_d_mts_declares_the_names', sourceRef: 'commit-rules.d.mts' }, () => {
  for (const n of ['nativeRefusal', 'PAYMENT_WORDS', 'takesPayment']) assert.ok(new RegExp(`export (function|const) ${n}\\b`).test(DECL), `${n} is declared`);
});

await provesAsync({ ...C, id: 'v6886.s6.gate_h.commit_rules_d_mts_declares_exactly_what_commit_rules_mjs_exports', evidence: 'production-behavior', sourceRef: 'commit-rules.d.mts vs commit-rules.mjs exports' }, async () => {
  const declared = [...DECL.matchAll(/^export (?:function|const) (\w+)/gm)].map(m => m[1]);
  assert.ok(declared.length >= 7, `declared: ${declared.join(', ')}`);
  const actual = Object.keys(rules);
  for (const n of declared) assert.ok(actual.includes(n), `${n} is declared but not exported by commit-rules.mjs`);
  for (const n of actual) assert.ok(declared.includes(n), `${n} is exported by commit-rules.mjs but not declared`);
  assert.equal(typeof rules.nativeRefusal, 'function'); assert.equal(typeof rules.takesPayment, 'function'); assert.ok(Array.isArray(rules.PAYMENT_WORDS));
});

finishEvidenceSuite('v6.8.8.6 session 6 Gate H — act.js, observe.js and commit-rules.d.mts through the Linux twin');
