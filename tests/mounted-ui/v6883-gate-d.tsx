// v6.8.8.3 Gate D: every provider Account page puts its widgets in one spine (connection, models, spend, work log, the provider's
// own section, diagnostics and the API console folded) with the shared titles; a saved layout from before the spine does not
// outrank it; and the Hub's top-bar chip counts the Hub's own session spend. Real pages and components; no provider, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { accountSpine, accountBoardKey, spineSlotOf, SPINE_NAMES } from '../../src/components/accountSpine';
import type { WidgetDef } from '../../src/components/WidgetBoard';
import { addHubSessionSpend, hubSessionSpend, hubSessionSpendRevision, resetHubSessionSpend, subscribeHubSessionSpend } from '../../src/utils/hubSessionSpend';
import { AccountPage } from '../../src/pages/Account';
import { GptAccountPage } from '../../src/pages/GptAccount';
import { ClaudeAccountPage } from '../../src/pages/ClaudeAccount';
import { GeminiAccount } from '../../src/pages/GeminiAccount';
import { KimiAccountPage } from '../../src/pages/KimiAccount';
import { ProviderAccountPage } from '../../src/pages/ProviderAccount';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

(Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView?: () => void }).scrollIntoView = () => {};
globalThis.fetch = (async () => { throw new Error('No provider or network calls in the Gate D test'); }) as typeof fetch;
const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const w = (id: string, defaultSpan?: number, title = id): WidgetDef => ({ id, title, ...(defaultSpan ? { defaultSpan } : {}), node: <span data-probe={id} /> });

proves({ claim: undefined as never, id: 'v6883.d.the_spine_orders_by_slot_and_shares_titles', evidence: 'production-behavior', sourceRef: 'accountSpine.accountSpine, spineSlotOf' }, () => {
  const out = accountSpine([w('api-console', 12), w('team', 12), w('work-log', 6), w('billing-reconciliation', 6), w('provider-balance', 6), w('spend-ledger', 12), w('models-and-pricing', 12), w('connection-diagnostics', 6), w('tokenizer', 6), w('connection-readiness', 12)]);
  assert.deepEqual(out.map(x => x.id), ['connection-readiness', 'models-and-pricing', 'spend-ledger', 'provider-balance', 'billing-reconciliation', 'work-log', 'team', 'tokenizer', 'connection-diagnostics', 'api-console'],
    'connection, models, spend (ledger, balance, reconciliation), work log, the provider\'s own in the order the page gave them, then diagnostics and the API console');
  assert.deepEqual(out.map(x => spineSlotOf(x.id)), [1, 2, 3, 3, 3, 4, 5, 5, 6, 6]);
  assert.equal(spineSlotOf('some-future-provider-widget'), 5, 'an id the spine does not know is the provider\'s own section');
  // the same title everywhere for the shared widgets; the provider's own keep theirs
  const titles = Object.fromEntries(out.map(x => [x.id, x.title]));
  assert.equal(titles['connection-readiness'], 'Connection & readiness'); assert.equal(titles['models-and-pricing'], 'Models · capabilities · pricing');
  assert.equal(titles['spend-ledger'], 'Spend'); assert.equal(titles['work-log'], 'Work log'); assert.equal(titles['api-console'], 'API console'); assert.equal(titles['team'], 'team');
  assert.equal(accountSpine([w('provider-models-pricing', 6, 'Old title')])[0].title, 'Models · capabilities · pricing', 'both ids of the models widget share one title');
  assert.equal(accountSpine([w('provider-spend', 6, 'Old')])[0].title, 'Spend');
  assert.equal(SPINE_NAMES[6], 'Diagnostics and API console');
  // the provider's own section is absent where a provider has none, and nothing is invented
  assert.deepEqual(accountSpine([w('connection-readiness', 6), w('work-log', 6)]).map(x => x.id), ['connection-readiness', 'work-log']);
  assert.deepEqual(accountSpine([]), []);
});

await provesAsync({ claim: undefined as never, id: 'v6883.d.the_api_console_is_folded_and_the_rest_is_not', evidence: ['production-behavior', 'production-mount'], sourceRef: 'accountSpine → AccountDiagnostics' }, async () => {
  const out = accountSpine([w('api-console', 12), w('work-log', 6)]);
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(<>{out.map(x => <section key={x.id} data-id={x.id}>{x.node}</section>)}</>)); await settle();
    const fold = host.querySelector('[data-id="api-console"] details.account-diagnostics')!;
    assert.ok(fold, 'the API console sits in the shared fold'); assert.equal(fold.querySelector('summary')!.textContent, 'API console'); assert.ok(fold.querySelector('[data-probe="api-console"]'));
    assert.equal(fold.hasAttribute('open'), false, 'folded');
    assert.equal(host.querySelectorAll('[data-id="work-log"] details').length, 0, 'other widgets are not wrapped');
  } finally { await act(async () => root.unmount()); host.remove(); }
});

proves({ claim: undefined as never, id: 'v6883.d.dense_packing_cannot_reorder', evidence: 'production-behavior', sourceRef: 'accountSpine span widening' }, () => {
  // a half-width widget followed by a full-width one would leave a hole that dense packing fills from later: it is widened instead
  const out = accountSpine([w('connection-readiness', 6), w('models-and-pricing', 12), w('work-log', 6), w('api-console', 12)]);
  assert.deepEqual(out.map(x => [x.id, x.defaultSpan]), [['connection-readiness', 12], ['models-and-pricing', 12], ['work-log', 12], ['api-console', 12]]);
  // two halves stay halves; a missing span is half (6)
  assert.deepEqual(accountSpine([w('connection-readiness', 6), w('models-and-pricing'), w('work-log', 12)]).map(x => x.defaultSpan), [6, 6, 12]);
  // a third half after a pair starts a new row, so the pair's last widget is not stretched, the lone third one is the row's end
  assert.deepEqual(accountSpine([w('connection-readiness', 6), w('models-and-pricing', 6), w('work-log', 6), w('api-console', 12)]).map(x => x.defaultSpan), [6, 6, 12, 12]);
  // the input's own objects are not changed
  const input = [w('connection-readiness', 6), w('api-console', 12)]; accountSpine(input); assert.equal(input[0].defaultSpan, 6);
});

proves({ claim: undefined as never, id: 'v6883.d.board_keys_are_new_for_every_provider', evidence: 'production-behavior', sourceRef: 'accountSpine.accountBoardKey' }, () => {
  const keys = ['xai', 'gpt', 'gemini', 'kimi', 'claude', 'deepseek', 'zai', 'alibaba'].map(accountBoardKey);
  assert.equal(new Set(keys).size, 8); for (const k of keys) assert.match(k, /^locai-acct-layout-[a-z]+-spine-v1$/);
  assert.ok(!keys.some(k => /-v1$/.test(k) && !/spine-v1$/.test(k)), 'none is an old key, so every saved layout resets to the spine once');
});

proves({ claim: undefined as never, id: 'v6883.d.hub_session_spend_adds_resets_and_tells_listeners', evidence: 'production-behavior', sourceRef: 'hubSessionSpend add/reset/subscribe' }, () => {
  resetHubSessionSpend();
  let calls = 0; const off = subscribeHubSessionSpend(() => { calls++; });
  const rev = hubSessionSpendRevision();
  addHubSessionSpend(0); addHubSessionSpend(-1); addHubSessionSpend(Number.NaN); addHubSessionSpend(Number.POSITIVE_INFINITY); addHubSessionSpend(Number.NEGATIVE_INFINITY);
  assert.equal(hubSessionSpend(), 0, 'zero, negative and non-finite amounts add nothing'); assert.equal(calls, 0); assert.equal(hubSessionSpendRevision(), rev);
  addHubSessionSpend(0.25); addHubSessionSpend(0.5);
  assert.equal(hubSessionSpend(), 0.75); assert.equal(calls, 2); assert.equal(hubSessionSpendRevision(), rev + 2);
  resetHubSessionSpend(); assert.equal(hubSessionSpend(), 0); assert.equal(calls, 3);
  resetHubSessionSpend(); assert.equal(calls, 3, 'resetting an empty total tells nobody');
  // a listener that throws never breaks spend or the other listeners
  const off2 = subscribeHubSessionSpend(() => { throw new Error('a bad listener'); }); addHubSessionSpend(1); assert.equal(hubSessionSpend(), 1); assert.equal(calls, 4);
  off(); off2(); addHubSessionSpend(1); assert.equal(calls, 4, 'an unsubscribed listener is not called'); resetHubSessionSpend();
});

const aliConnection = { id: 'alibaba', credentialPresent: true, configComplete: true, connected: true, configValues: { region: 'ap-northeast-1', workspaceId: 'fixture-workspace' } } as never;
const PAGES: Array<[string, () => React.ReactNode]> = [
  ['xai', () => <AccountPage totalSpend={0} history={[]} apiKey="" onLogout={() => {}} onImportHistory={() => {}} onImportPrompts={() => {}} />],
  ['gpt', () => <GptAccountPage apiKey="" onChangeKey={() => {}} onClearKey={() => {}} totalSpend={0} lifetimeSpend={0} onResetLifetime={() => {}} />],
  ['claude', () => <ClaudeAccountPage apiKey="" onKeyChange={() => {}} spend={0} sessionSpend={0} models={[]} catalogProblem={null} onResetSpend={() => {}} />],
  ['gemini', () => <GeminiAccount apiKey="" />],
  ['kimi', () => <KimiAccountPage />],
  ...(['deepseek', 'zai', 'alibaba'] as const).map((p): [string, () => React.ReactNode] => [p, () => <ProviderAccountPage provider={p} connection={p === 'alibaba' ? aliConnection : undefined} apiKey="" spaceLabel={p} onOpenConnections={() => {}} />]),
];

await provesAsync({ claim: undefined as never, id: 'v6883.d.every_provider_page_renders_its_widgets_in_spine_order', evidence: ['production-mount', 'production-behavior'], sourceRef: 'Account, GptAccount, GeminiAccount, KimiAccount, ClaudeAccount, ProviderAccount (deepseek, zai, alibaba) → accountSpine → WidgetBoard' }, async () => {
  assert.equal(PAGES.length, 8);
  for (const [name, page] of PAGES) {
    localStorage.clear();
    // a layout saved by the page before the spine (the old keys) is not read: it would put the console first
    for (const old of [`locai-acct-layout-${name}-v1`, `locai-acct-layout-${name}-v2`]) localStorage.setItem(old, JSON.stringify({ order: ['api-console', 'work-log', 'connection-readiness'], spans: {} }));
    const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
    try {
      await act(async () => root.render(page())); await settle();
      const nodes = [...host.querySelectorAll('[data-widget-id]')], ids = nodes.map(n => n.getAttribute('data-widget-id')!);
      assert.ok(ids.length > 2, `${name}: widgets rendered`); assert.equal(new Set(ids).size, ids.length, `${name}: no widget twice`);
      const slots = ids.map(spineSlotOf);
      assert.deepEqual([...slots].sort((a, b) => a - b), slots, `${name}: widgets are in spine order (${ids.map((id, i) => `${id}:${slots[i]}`).join(', ')})`);
      assert.equal(slots[slots.length - 1], 6, `${name}: it ends with diagnostics and the API console`); assert.equal(ids[ids.length - 1], 'api-console', `${name}: the API console is last`);
      assert.ok(slots.includes(1) || ids.some(i => /connection/.test(i)), `${name}: a connection section opens the page or is its own`);
      assert.equal(slots.indexOf(5) === -1 || slots.indexOf(5) > slots.lastIndexOf(4) || slots.lastIndexOf(4) === -1, true, `${name}: the provider's own section comes after the work log`);
      // the folded console is the shared fold
      const consoleNode = nodes.find(n => n.getAttribute('data-widget-id') === 'api-console')!;
      assert.ok(consoleNode.querySelector('.account-diagnostics'), `${name}: the API console is in the shared fold`);
      // shared titles on the board's handles: Work log (one title on every page) and Spend where there is a ledger
      const handle = (id: string) => host.querySelector(`[data-widget-id="${id}"]`)?.textContent ?? '';
      if (ids.includes('work-log')) assert.match(handle('work-log'), /Work log/, `${name}: one title for the work log`);
      assert.ok(localStorage.getItem(accountBoardKey(name)) == null || JSON.parse(localStorage.getItem(accountBoardKey(name))!).order[0] !== 'api-console', `${name}: the new board key starts from the spine`);
    } finally { await act(async () => root.unmount()); host.remove(); }
  }
  localStorage.clear();
});

finishEvidenceSuite('v6.8.8.3 Gate D: the Account spine, its titles, widths and board keys, every provider page in order, the Hub\'s session spend');
