// v6.8.8.13 session 3, Gate B2: his keys from this browser into the Mac's Keychain, and his provider calls afterwards.
// REAL: utils/vaultClient, vaultMigration, the key readers, inferenceBroker with its budget and trace, sendClaudeMessage, management's
// balance, and a real launcher child (tests/support/vaultLauncher.ts). STAND-IN: LocAI Vault.app (fixture-vault.mjs), the providers (a
// server on this machine), the cookie jar, and the page's `fetch`, which sends /launcher/* to the child and notes every request. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { launcher, providers, type Upstream } from '../support/vaultLauncher';
import { installVaultDoor, loadVault, resetVaultForTests, vaultState, vaultKeyFor, VAULT_IDS, type VaultProviderId } from '../../src/utils/vaultClient';
import { browserKey, forgetKey, keepInKeychain, keysInBrowser, moveKeysToKeychain } from '../../src/utils/vaultMigration';
import { getApiKey, getMgmtKey, setApiKey } from '../../src/hooks/useStorage';
import { keysThatStay } from '../../src/utils/providerSignOut';
import { getGeminiKey } from '../../src/utils/gemini';
import { getKimiKey } from '../../src/utils/kimi';
import { activateAlibabaProfile, alibabaKeyOf, ALIBABA_VAULT_REF_KEY, readAlibabaProfiles, saveAlibabaProfile, storedAuxiliaryCredentials, PROVIDER_CONNECTIONS } from '../../src/utils/providerConnections';
import { sendClaudeMessage, resetBetweenToolsLock } from '../../src/utils/anthropic';
import { budgetSnapshot, inferenceFetch, settleInferenceResponse, takeInterruptedUsage } from '../../src/utils/inferenceBroker';
import { getRequestTrace, type UsageReceipt } from '../../src/utils/requestTrace';
import { getCreditBalance } from '../../src/utils/management';
import { saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { ZeroEgressBlocked } from '../../src/utils/egressDoor';
import { vaultMark } from '../../scripts/tai-native/vault-mark.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};

/* ── a browser's cookie jar ── */
const jar = new Map<string, string>(), events: string[] = [];
Object.defineProperty(document, 'cookie', { configurable: true,
  get: () => [...jar].map(([k, v]) => `${k}=${v}`).join('; '),
  set: (line: string) => { const [pair, ...rest] = String(line).split(';'), at = pair!.indexOf('='), name = pair!.slice(0, at).trim(), value = pair!.slice(at + 1);
    if (!value || rest.some(p => /^\s*max-age=0$/i.test(p))) { if (jar.delete(name)) events.push(`removed ${name}`); } else jar.set(name, value); } });
const remove = localStorage.removeItem.bind(localStorage);
localStorage.removeItem = (k: string) => { if (localStorage.getItem(k) !== null) events.push(`removed ${k}`); remove(k); };
(globalThis as { location?: unknown }).location = { href: 'http://localhost:5173/' };

/* ── the providers ── */
const enc = (e: unknown) => `data: ${JSON.stringify(e)}\n\n`;
const CLAUDE = [{ type: 'message_start', message: { usage: { input_tokens: 1000, output_tokens: 1 } } }, { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
  { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'From the stand-in.' } }, { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 500 } }, { type: 'message_stop' }];
let mode: 'ok' | 'hang' = 'ok', hungClosed: Promise<void> = Promise.resolve();
function reply(u: Upstream, res: import('node:http').ServerResponse) {
  if (u.path.includes('/v1/messages')) {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'request-id': 'req-made-up' });
    if (mode === 'hang') { hungClosed = new Promise(r => res.once('close', () => r())); res.write(CLAUDE.slice(0, 3).map(enc).join('')); return; }
    res.end(CLAUDE.map(enc).join(''));
  } else if (u.path.includes('/prepaid/balance')) { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ total: { val: '-1234' }, changes: [] })); }
  else { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ id: 'r1', usage: { input_tokens: 10, output_tokens: 10 } })); }
}

/* ── the page's one fetch ── */
type Asked = { url: string; method: string; headers: string; body: string };
const asked: Asked[] = [], confirmed = new Map<string, string | null>();
let at = '', over: ((path: string, body: any) => Response | 'throw' | undefined) | null = null;
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  asked.push({ url, method: init?.method ?? 'GET', headers: JSON.stringify([...headers]), body: typeof init?.body === 'string' ? init.body : '' });
  if (url.startsWith('/launcher/')) {
    const path = url.slice('/launcher'.length), body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined, instead = over?.(path, body);
    if (instead === 'throw') throw new TypeError('fetch failed');
    const r = instead ?? await realFetch(`${at}${path}`, init);
    if (path === '/vault/status' && r.ok) { const s = await r.clone().json(); confirmed.clear(); for (const [id, p] of Object.entries(s.providers as Record<string, { configured: boolean; last4: string | null }>)) if (p.configured) confirmed.set(id, p.last4); }
    return r;
  }
  if (url.startsWith('/anthropic/')) return new Response(CLAUDE.map(enc).join(''), { headers: { 'content-type': 'text/event-stream', 'request-id': 'req-made-up' } });
  if (url.startsWith('/mgmt/')) return new Response(JSON.stringify({ total: { val: '-1234' }, changes: [] }));
  throw new Error(`no other address is reached here: ${url}`);
}) as typeof fetch;
installVaultDoor();

const keyOf = (id: string) => `sk-made-up-${id}-0123456789-K${id.length}${id.slice(0, 2)}`;
const KEYS = VAULT_IDS.map(keyOf);
const NAME: Partial<Record<VaultProviderId, string>> = { 'xai-mgmt': 'grok_mgmt_key', alibaba: 'locai-provider-alibaba-key-p1' };
for (const d of PROVIDER_CONNECTIONS) if (d.credentialKey && d.id !== 'alibaba' && d.id !== 'xai') NAME[d.id as VaultProviderId] = d.credentialKey;
const OTHER_REGION = 'sk-made-up-other-region-0123456789';
function seed(): void {
  localStorage.clear(); jar.clear(); events.length = 0; asked.length = 0; resetVaultForTests();
  setApiKey(keyOf('xai'));
  saveAlibabaProfile({ profileId: 'p2', label: 'Other', region: 'eu-central-1', workspaceId: 'ws2', active: false }, OTHER_REGION);
  saveAlibabaProfile({ profileId: 'p1', label: 'In use', region: 'us-east-1', workspaceId: 'ws1', active: true }, keyOf('alibaba'));
  for (const [id, name] of Object.entries(NAME)) if (id !== 'alibaba') localStorage.setItem(name!, keyOf(id));
}
const inBrowser = () => `${JSON.stringify(Array.from({ length: localStorage.length }, (_, i) => localStorage.getItem(localStorage.key(i)!)))} ${document.cookie}`;
const C = { claim: undefined as never, evidence: ['production-behavior', 'production-callsite'] as ['production-behavior', 'production-callsite'] };

const up = await providers(reply);
const good = await launcher(up.url), adhoc = await launcher(up.url, 'ad-hoc'), fresh = await launcher(up.url);
const vault = (path: string, body?: unknown) => realFetch(`${at}/vault/${path}`, { method: body ? 'POST' : 'GET', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) }).then(r => r.json()) as Promise<any>;
const emptyVault = async () => { for (const id of VAULT_IDS) await vault('delete', { provider: id }); };
const usd: Record<string, UsageReceipt> = {};
let turns = 0;
async function claudeTurn(budget: { id: string; ceilingUsd: number }, signal?: AbortSignal, onText?: (t: string) => void) {
  resetBetweenToolsLock();
  let text = '', receipt: UsageReceipt | undefined;
  await sendClaudeMessage(storedAuxiliaryCredentials().anthropic!, [{ role: 'user', content: 'hi' }], { model: 'claude-sonnet-5-6', systemPrompt: '', maxTokens: 2000, temperature: 1, conversationKey: `v${++turns}`, trace: { actionId: budget.id, surface: 'claude', budget } } as never,
    t => { text += t; onText?.(t); }, () => {}, u => { receipt = u.receipt; }, signal);
  return { text, receipt: receipt! };
}
const settled = (budget: { id: string; ceilingUsd: number }) => { const s = budgetSnapshot(budget); return { settled: Math.round(s.settledKnownUsd * 1e8) / 1e8, held: s.activeReservationUsd, unresolved: s.unresolvedCount }; };
const rowsFor = (id: string) => getRequestTrace().filter(r => r.actionId === id);

try {
  await provesAsync({ ...C, id: 'v68813.s3.no_vault_is_as_before', sourceRef: 'vaultClient loadVault unavailable; key readers; inferenceFetch' }, async () => {
    seed(); at = good.base;
    over = () => new Response('', { status: 502 });
    await loadVault();
    assert.equal(vaultState().available, false);
    assert.equal(getApiKey(), keyOf('xai')); assert.equal(getMgmtKey(), keyOf('xai-mgmt')); assert.equal(getGeminiKey(), keyOf('gemini')); assert.equal(getKimiKey(), keyOf('kimi'));
    assert.equal(storedAuxiliaryCredentials().anthropic, keyOf('anthropic')); assert.equal(storedAuxiliaryCredentials().alibaba, keyOf('alibaba'));
    const moved = await moveKeysToKeychain();
    assert.ok(moved.length === 9 && moved.every(m => !m.ok), JSON.stringify(moved));
    assert.deepEqual(keysInBrowser(), VAULT_IDS); assert.deepEqual(events, []);
    asked.length = 0;
    const budget = { id: 'no-vault', ceilingUsd: 5 };
    usd.plain = (await claudeTurn(budget)).receipt;
    const direct = asked.find(a => a.url.startsWith('/anthropic/'))!;
    assert.ok(direct.headers.includes(keyOf('anthropic')));
    await getCreditBalance(getMgmtKey(), 'team');
    assert.ok(!asked.some(a => a.url === '/launcher/vault/proxy'));
    over = null;
  });

  await provesAsync({ ...C, id: 'v68813.s3.nothing_moves_to_an_adhoc_or_absent_vault', sourceRef: 'vaultMigration cannotMove' }, async () => {
    for (const [base, why] of [[adhoc.base, /not signed with.*Put that certificate back in Keychain Access and restart LocAI’s launcher\. Your keys stay in this browser\.$/], ['', /launcher is not answering/]] as const) {
      seed(); at = base; over = base ? null : () => 'throw';
      const moved = await moveKeysToKeychain();
      assert.equal(moved.length, 9);
      for (const m of moved) { assert.equal(m.ok, false); assert.match((m as { why: string }).why, why); }
      assert.deepEqual(events, []); assert.deepEqual(keysInBrowser(), VAULT_IDS);
      assert.ok(!asked.some(a => a.url === '/launcher/vault/set'), 'no key was sent anywhere');
      over = null;
    }
  });

  await provesAsync({ ...C, id: 'v68813.s3.a_key_that_was_not_confirmed_stays', sourceRef: 'vaultMigration keepInKeychain' }, async () => {
    at = good.base;
    /* one save fails; one is not confirmed (another key's last four) */
    seed(); await emptyVault();
    let lie = false;
    over = (path, body) => {
      if (path === '/vault/set' && body.provider === 'openai') return new Response(JSON.stringify({ error: 'The Mac’s Keychain did not allow that.', code: 'keychain' }), { status: 423 });
      if (path === '/vault/set') lie = body.provider === 'gemini';
      if (path === '/vault/status' && lie) return new Response(JSON.stringify({ available: true, signingMode: 'self-signed', selfSigned: true, providers: { gemini: { configured: true, last4: 'zzzz' } } }));
      return undefined;
    };
    let moved = await moveKeysToKeychain();
    assert.deepEqual(moved.filter(m => !m.ok).map(m => m.id).sort(), ['gemini', 'openai']);
    assert.equal(browserKey('openai'), keyOf('openai')); assert.equal(browserKey('gemini'), keyOf('gemini'));
    assert.equal(moved.filter(m => m.ok).length, 7);
    /* the vault dies after two keys */
    over = null; seed(); await emptyVault();
    let saved = 0;
    over = path => { if (path === '/vault/set') saved++; return saved > 2 ? 'throw' : undefined; };
    moved = await moveKeysToKeychain();
    assert.deepEqual(moved.map(m => m.ok), [true, true, false, false, false, false, false, false, false]);
    assert.deepEqual(keysInBrowser(), VAULT_IDS.slice(2), 'the later ones are still here');
    for (const id of VAULT_IDS.slice(3)) assert.equal(browserKey(id), keyOf(id), id);
    over = null;
  });

  await provesAsync({ ...C, id: 'v68813.s3.a_different_key_in_the_keychain_is_left', sourceRef: 'vaultMigration moveKeysToKeychain' }, async () => {
    at = good.base; seed(); await emptyVault();
    await vault('set', { provider: 'openai', key: 'sk-made-up-already-there-QQQQ' });
    const moved = await moveKeysToKeychain();
    const openai = moved.find(m => m.id === 'openai') as { ok: boolean; why: string };
    assert.equal(openai.ok, false); assert.match(openai.why, /already has another OpenAI key \(••••QQQQ\)/);
    assert.equal(browserKey('openai'), keyOf('openai'));
    assert.equal((await vault('status')).providers.openai.last4, 'QQQQ', 'the Keychain’s was not written over');
  });

  await provesAsync({ ...C, id: 'v68813.s3.all_nine_move_and_each_is_removed_only_once_confirmed', sourceRef: 'vaultMigration moveKeysToKeychain' }, async () => {
    at = good.base; seed(); await emptyVault(); confirmed.clear();
    const atRemoval: [string, boolean][] = [];
    const push = events.push.bind(events);
    events.push = (...e: string[]) => { for (const line of e) { const name = line.slice('removed '.length), id = name === 'xai_api_key' ? 'xai' : Object.entries(NAME).find(([, n]) => n === name)?.[0]; if (id) atRemoval.push([id, confirmed.get(id) === keyOf(id).slice(-4)]); } return push(...e); };
    const steps: string[] = [];
    const moved = await moveKeysToKeychain(m => steps.push(m.id));
    events.push = push;
    assert.deepEqual(moved, VAULT_IDS.map(id => ({ id, ok: true })));
    assert.deepEqual(steps, VAULT_IDS);
    assert.deepEqual(atRemoval, VAULT_IDS.map(id => [id, true]), 'at the moment of each removal LocAI Vault had said it has that key');
    const s = await vault('status');
    for (const id of VAULT_IDS) assert.equal(s.providers[id].last4, keyOf(id).slice(-4), id);
    assert.deepEqual(keysInBrowser(), []);
    for (const k of KEYS) assert.ok(!inBrowser().includes(k), k);
    assert.ok(inBrowser().includes(OTHER_REGION), 'the other region’s key has no place there and stays');
    /* what the app holds now: marks */
    assert.equal(getApiKey(), vaultMark('xai')); assert.equal(getMgmtKey(), vaultMark('xai-mgmt')); assert.equal(getGeminiKey(), vaultMark('gemini')); assert.equal(getKimiKey(), vaultMark('kimi'));
    const creds = storedAuxiliaryCredentials();
    for (const id of ['openai', 'anthropic', 'deepseek', 'zai', 'alibaba'] as const) assert.equal(creds[id], vaultMark(id), id);
    const held = JSON.stringify([vaultState(), creds, getApiKey(), getMgmtKey()]);
    for (const k of KEYS) assert.ok(!held.includes(k), k);
  });

  await provesAsync({ ...C, id: 'v68813.s3.calls_go_by_the_vault_and_are_booked_the_same', sourceRef: 'inferenceBroker vaultFetch; management getCreditBalance' }, async () => {
    asked.length = 0; up.got.length = 0;
    const budget = { id: 'by-vault', ceilingUsd: 5 };
    const r = await claudeTurn(budget);
    assert.equal(r.text, 'From the stand-in.');
    assert.equal(up.got.length, 1);
    assert.deepEqual([up.got[0]!.host, up.got[0]!.key], ['api.anthropic.com', keyOf('anthropic')]);
    assert.deepEqual(asked.filter(a => /anthropic|vault\/proxy/.test(a.url)).map(a => a.url), ['/launcher/vault/proxy']);
    assert.ok((usd.plain!.billing?.modelUsd ?? 0) > 0, 'the turn has a price');
    const { economicRequestIds: _a, ...direct } = usd.plain!, { economicRequestIds: _b, ...kept } = r.receipt;
    assert.deepEqual(kept, direct, 'the same receipt as without the vault');
    assert.deepEqual(settled(budget), settled({ id: 'no-vault', ceilingUsd: 5 }));
    assert.equal(rowsFor('by-vault')[0]!.status, rowsFor('no-vault')[0]!.status);
    up.got.length = 0;
    const balance = await getCreditBalance(getMgmtKey(), 'team');
    assert.equal(balance.total.usdCents, '1234');
    assert.deepEqual([up.got[0]!.host, up.got[0]!.key, up.got[0]!.path], ['management-api.x.ai', keyOf('xai-mgmt'), '/v1/billing/teams/team/prepaid/balance']);
  });

  await provesAsync({ ...C, id: 'v68813.s3.stop_ends_the_call_and_is_booked', sourceRef: 'vaultFetch signal -> launcher gone.abort' }, async () => {
    mode = 'hang';
    const stop = new AbortController(), budget = { id: 'stopped', ceilingUsd: 5 };
    let error: unknown;
    try { await claudeTurn(budget, stop.signal, () => setTimeout(() => stop.abort(), 0)); } catch (e) { error = e; }
    mode = 'ok';
    assert.ok(error, 'a stopped turn ends in an error');
    await hungClosed;
    const receipt = takeInterruptedUsage(error)!;
    assert.ok(receipt, 'the error carries what the request cost');
    assert.ok((receipt.billing?.knownSubtotalUsd ?? 0) > 0);
    assert.deepEqual(rowsFor('stopped').map(x => x.status), ['aborted']);
    assert.equal(settled(budget).held, 0);
  });

  await provesAsync({ ...C, id: 'v68813.s3.a_refusal_on_this_mac_is_no_charge', sourceRef: 'inferenceBroker requestSent false -> release' }, async () => {
    const send = (id: string) => inferenceFetch({ actionId: id, surface: 'roundtable', provider: 'openai', model: 'gpt-6.1-sol', endpoint: '/responses', budget: { id, ceilingUsd: 1 } }, '/openai/v1/responses', { method: 'POST', headers: { Authorization: `Bearer ${vaultKeyFor('openai') || vaultMark('openai')}`, 'content-type': 'application/json' }, body: JSON.stringify({ model: 'gpt-6.1-sol', input: 'hi', max_output_tokens: 100 }) });
    const free = async (id: string, what: (e: unknown) => boolean) => {
      up.got.length = 0;
      await assert.rejects(send(id), (e: unknown) => (assert.ok(what(e), String(e)), true));
      assert.equal(up.got.length, 0, `${id}: nothing reached the provider`);
      assert.deepEqual(settled({ id, ceilingUsd: 1 }), { settled: 0, held: 0, unresolved: 0 }, id);
      assert.deepEqual(rowsFor(id).map(x => x.status), ['failed'], id);
    };
    /* the control: the same request does go through and reserve */
    const ok = await send('sent'); assert.equal(ok.status, 200); assert.ok(budgetSnapshot({ id: 'sent', ceilingUsd: 1 }).activeReservationUsd > 0);
    settleInferenceResponse(ok, { confidence: 'actual', usd: 0, source: 'test' } as never);
    /* the launcher's guard says no before anything is sent: released */
    over = path => (path === '/vault/proxy' ? new Response('{"error":"Missing LocAI client header."}', { status: 403 }) : undefined);
    await free('launcher-guard', e => (e as { requestSent?: boolean }).requestSent === false);
    /* the page's server answers for a launcher that stopped midway: the call may have been made, so what it may cost is kept */
    for (const [id, answer] of [['launcher-died', () => new Response('', { status: 502 })], ['vault-died', () => new Response('{"error":"x","code":"broker-exited","requestSent":true}', { status: 503 })]] as const) {
      over = path => (path === '/vault/proxy' ? answer() : undefined);
      await assert.rejects(send(id), (e: unknown) => (e as { requestSent?: boolean }).requestSent === undefined);
      assert.deepEqual(settled({ id, ceilingUsd: 1 }), { settled: 0, held: 0, unresolved: 1 }, `${id}: the exposure is kept, not released`);
      assert.deepEqual(rowsFor(id).map(x => x.status), ['unknown'], id);
    }
    over = null;
    await realFetch(`${at}/tai/store/prefs/set`, { method: 'POST', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' }, body: JSON.stringify({ key: 'locai:tai:cloud-lanes:v1', value: JSON.stringify({ zeroEgress: true }) }) });
    await free('launcher-zero-egress', e => e instanceof ZeroEgressBlocked);
    await realFetch(`${at}/tai/store/prefs/set`, { method: 'POST', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' }, body: JSON.stringify({ key: 'locai:tai:cloud-lanes:v1', value: JSON.stringify({ zeroEgress: false }) }) });
    saveCloudPrefs({ zeroEgress: true });
    const before = asked.length;
    await assert.rejects(send('page-zero-egress'), ZeroEgressBlocked);
    assert.equal(asked.slice(before).filter(a => a.url === '/launcher/vault/proxy').length, 0);
    assert.deepEqual(settled({ id: 'page-zero-egress', ceilingUsd: 1 }), { settled: 0, held: 0, unresolved: 0 });
    saveCloudPrefs({ zeroEgress: false });
    await vault('delete', { provider: 'openai' });
    await free('no-key', e => (e as { code?: string; requestSent?: boolean }).code === 'no-key' && (e as { requestSent?: boolean }).requestSent === false);
  });

  await provesAsync({ ...C, id: 'v68813.s3.forget_removes_it_wherever_it_is', sourceRef: 'vaultMigration forgetKey' }, async () => {
    localStorage.setItem(NAME.deepseek!, keyOf('deepseek'));
    await forgetKey('deepseek');
    assert.equal((await vault('status')).providers.deepseek.configured, false); assert.equal(vaultKeyFor('deepseek'), ''); assert.equal(browserKey('deepseek'), '');
    await forgetKey('alibaba');
    assert.equal((await vault('status')).providers.alibaba.configured, false);
    assert.ok(inBrowser().includes(OTHER_REGION), 'the other region’s key is not this one');
  });

  const profile = (id: string) => readAlibabaProfiles().find(p => p.profileId === id)!;
  const sets = () => asked.filter(a => a.url === '/launcher/vault/set').length, deletes = () => asked.filter(a => a.url === '/launcher/vault/delete').length;
  const alibabaLast4 = async () => (await vault('status')).providers.alibaba.last4 as string | null;

  await provesAsync({ ...C, id: 'v68813.s3.a_second_alibaba_region_never_writes_over_the_keychains_key', sourceRef: 'vaultMigration keepInKeychain, keysInBrowser, forgetKey; providerConnections alibabaKeyOf' }, async () => {
    at = good.base; over = null; seed(); await emptyVault(); await loadVault();
    assert.equal(await keepInKeychain('alibaba', keyOf('alibaba')), 'keychain');   // region p1 (A)
    activateAlibabaProfile('p2');                                                  // region p2 (B) in use
    const B = 'sk-made-up-second-region-new-key-BBBB', before = sets();
    assert.equal(await keepInKeychain('alibaba', B), 'browser');
    assert.equal(sets(), before, 'LocAI Vault is not asked to save it');
    assert.equal(await alibabaLast4(), keyOf('alibaba').slice(-4), 'the Keychain’s key is still the first region’s');
    assert.equal(localStorage.getItem(profile('p2').keyRef), B, 'the second region’s is here under its own name');
    assert.equal(alibabaKeyOf(profile('p1')), vaultMark('alibaba'));
    assert.equal(alibabaKeyOf(profile('p2')), B);
    assert.equal(storedAuxiliaryCredentials().alibaba, B, 'the region in use sends its own');
    assert.ok(!keysInBrowser().includes('alibaba'), 'it has no place in LocAI Vault');
    assert.deepEqual(keysThatStay(), ['the keys of your other Alibaba regions']);
    const moved = await moveKeysToKeychain();
    assert.ok(!moved.some(m => m.id === 'alibaba'));
    assert.equal(await alibabaLast4(), keyOf('alibaba').slice(-4));

    const d = deletes();
    await forgetKey('alibaba');
    assert.equal(deletes(), d, 'removing the second region’s key never touches the Keychain');
    assert.equal(localStorage.getItem(profile('p2').keyRef), null);
    assert.equal(await alibabaLast4(), keyOf('alibaba').slice(-4));
    assert.equal(alibabaKeyOf(profile('p1')), vaultMark('alibaba'));
    activateAlibabaProfile('p1');
    await forgetKey('alibaba');
    assert.equal(deletes(), d + 1);
    assert.equal(await alibabaLast4(), null); assert.equal(vaultKeyFor('alibaba'), '');
  });

  await provesAsync({ ...C, id: 'v68813.s3.a_region_switch_during_a_save_touches_only_that_regions_copy', sourceRef: 'vaultMigration keepInKeychain ref' }, async () => {
    at = good.base; over = null; seed(); await emptyVault(); await loadVault();
    over = path => { if (path === '/vault/set') activateAlibabaProfile('p2'); return undefined; };
    assert.equal(await keepInKeychain('alibaba', keyOf('alibaba')), 'keychain');
    over = null;
    assert.equal(await alibabaLast4(), keyOf('alibaba').slice(-4));
    assert.equal(localStorage.getItem(ALIBABA_VAULT_REF_KEY), profile('p1').keyRef, 'the Keychain’s key is the region’s it was saved for');
    assert.equal(localStorage.getItem(profile('p1').keyRef), null);
    assert.equal(localStorage.getItem(profile('p2').keyRef), OTHER_REGION, 'the other region’s copy is not removed');
    assert.equal(alibabaKeyOf(profile('p1')), vaultMark('alibaba')); assert.equal(alibabaKeyOf(profile('p2')), OTHER_REGION);
  });

  await provesAsync({ ...C, id: 'v68813.s3.a_keychain_key_too_short_to_show_is_never_written_over', sourceRef: 'vaultMigration moveKeysToKeychain last4 null' }, async () => {
    at = good.base; over = null; seed(); await emptyVault();
    await vault('set', { provider: 'openai', key: 'short-key-01' });
    assert.equal((await vault('status')).providers.openai.last4, null);
    const before = asked.length;
    const openai = (await moveKeysToKeychain()).find(m => m.id === 'openai') as { ok: boolean; why: string };
    assert.equal(openai.ok, false); assert.match(openai.why, /already has another OpenAI key, and that is the one in use/);
    assert.ok(!asked.slice(before).some(a => a.url === '/launcher/vault/set' && JSON.parse(a.body).provider === 'openai'));
    assert.equal(browserKey('openai'), keyOf('openai'));
    up.got.length = 0;
    await realFetch(`${at}/vault/proxy`, { method: 'POST', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: 'openai', url: 'https://api.openai.com/v1/models', headers: {} }) });
    assert.equal(up.got[0]!.key, 'short-key-01');
  });

  await provesAsync({ ...C, id: 'v68813.s3.a_recorded_region_no_profile_has_leaves_the_key_to_the_one_in_use', sourceRef: 'providerConnections alibabaInKeychain' }, async () => {
    at = good.base; over = null; seed(); await emptyVault(); await loadVault();
    await keepInKeychain('alibaba', keyOf('alibaba'));
    localStorage.setItem(ALIBABA_VAULT_REF_KEY, 'locai-provider-alibaba-key-gone');
    assert.equal(alibabaKeyOf(profile('p1')), vaultMark('alibaba'));
    assert.equal(alibabaKeyOf(profile('p2')), OTHER_REGION);
    assert.equal(storedAuxiliaryCredentials().alibaba, vaultMark('alibaba'));
    await forgetKey('alibaba');
    assert.equal(await alibabaLast4(), null);
  });

  await provesAsync({ ...C, id: 'v68813.s3.no_key_is_saved_into_a_vault_that_is_not_self_signed', sourceRef: 'vaultMigration keepInKeychain' }, async () => {
    at = adhoc.base; over = null; seed(); await loadVault();
    assert.deepEqual([vaultState().available, vaultState().selfSigned], [true, false]);
    for (const id of ['openai', 'xai', 'alibaba'] as const) await assert.rejects(keepInKeychain(id, keyOf(id)), /not signed with “LocAI Local Code Signing”.*Put that certificate back in Keychain Access and restart LocAI’s launcher\.$/, id);
    assert.equal(sets(), 0, 'no key was sent to it');
    assert.deepEqual(keysInBrowser(), VAULT_IDS); assert.equal(events.length, 0);
  });

  await provesAsync({ ...C, id: 'v68813.s3.a_copy_changed_by_another_tab_during_the_save_is_left', sourceRef: 'vaultMigration keepInKeychain copy()' }, async () => {
    at = good.base; over = null; seed(); await emptyVault(); await loadVault();
    const theirs = 'sk-made-up-saved-in-another-tab-ZZZZ', place = profile('p1').keyRef;
    for (const [id, name] of [['openai', NAME.openai!], ['alibaba', place]] as const) {
      over = path => { if (path === '/vault/set') localStorage.setItem(name, theirs); return undefined; };
      assert.equal(await keepInKeychain(id, keyOf(id)), 'keychain');
      assert.equal(localStorage.getItem(name), theirs, `${id}: not thrown away unread`);
      assert.equal((await vault('status')).providers[id].last4, keyOf(id).slice(-4));
    }
    over = null;
  });

  await provesAsync({ ...C, id: 'v68813.s3.no_key_in_any_request_after_the_move', sourceRef: 'every request of the page above, after its key moved' }, async () => {
    at = fresh.base; seed(); await emptyVault(); await moveKeysToKeychain();
    asked.length = 0;
    await claudeTurn({ id: 'scan', ceilingUsd: 5 }); await getCreditBalance(getMgmtKey(), 'team'); await loadVault();
    const all = JSON.stringify(asked);
    assert.ok(asked.length >= 3);
    for (const k of KEYS) { assert.ok(!all.includes(k), k); assert.ok(!all.includes(Buffer.from(k).toString('base64').slice(0, 24)), k); }
    for (const l of [good, adhoc, fresh]) for (const k of KEYS) assert.ok(!l.log().includes(k), `the launcher’s log: ${k}`);
  });
} finally {
  await Promise.all([good.close(), adhoc.close(), fresh.close(), up.close()]);
}
finishEvidenceSuite('v6.8.8.13 s3 Gate B2 · his keys into the Keychain · $0');
