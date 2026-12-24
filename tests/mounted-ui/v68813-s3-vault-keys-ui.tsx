// v6.8.8.13 session 3, Gate B2, mounted: the "Move keys to Mac Keychain" card, and the REAL App once his keys are there.
// REAL: VaultKeysCard, App, ConnectionsPage, its connect/disconnect/log-out handlers, vaultClient/vaultMigration, and a real launcher
// child (tests/support/vaultLauncher.ts). STAND-IN: LocAI Vault.app (fixture-vault.mjs), the cookie jar, and the page's `fetch`, which
// sends /launcher/* to the child and refuses everything else. Made-up keys, no provider, $0.
import '../support/setup';
import '../support/viteGlob';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import App from '../../src/App';
import { StudioTopBar } from '../../src/components/StudioTopBar';
import { ConnectionsPage } from '../../src/pages/Connections';
import { VaultKeysCard } from '../../src/components/VaultKeysCard';
import { AlibabaProfileManager } from '../../src/components/AlibabaProfileManager';
import { launcher, providers } from '../support/vaultLauncher';
import { loadVault, resetVaultForTests, VAULT_IDS } from '../../src/utils/vaultClient';
import { keysInBrowser, ONE_ALIBABA_KEY } from '../../src/utils/vaultMigration';
import { setApiKey, getMgmtKey } from '../../src/hooks/useStorage';
import { PROVIDER_CONNECTIONS, activateAlibabaProfile, alibabaKeyOf, readAlibabaProfiles } from '../../src/utils/providerConnections';
import { geminiLiveCredential, saveGeminiLiveFreeCredential } from '../../src/utils/tai/geminiLiveProfiles';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};

const jar = new Map<string, string>(), written: string[] = [];
Object.defineProperty(document, 'cookie', { configurable: true,
  get: () => [...jar].map(([k, v]) => `${k}=${v}`).join('; '),
  set: (line: string) => { written.push(line); const [pair, ...rest] = String(line).split(';'), at = pair!.indexOf('='), name = pair!.slice(0, at).trim(), value = pair!.slice(at + 1);
    if (!value || rest.some(p => /^\s*max-age=0$/i.test(p))) jar.delete(name); else jar.set(name, value); } });
const set = localStorage.setItem.bind(localStorage);
localStorage.setItem = (k: string, v: string) => { written.push(`${k}=${v}`); set(k, v); };
(globalThis as { location?: unknown }).location = { href: 'http://localhost:5173/' };

const up = await providers((_u, res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{}'); });
const good = await launcher(up.url), adhoc = await launcher(up.url, 'ad-hoc');
let at = good.base, over: ((path: string, body: any) => Response | 'throw' | undefined) | null = null;
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (!url.startsWith('/launcher/vault/')) throw new Error('No provider or network calls here');
  const path = url.slice('/launcher'.length), instead = over?.(path, typeof init?.body === 'string' ? JSON.parse(init.body) : undefined);
  if (instead === 'throw') throw new TypeError('fetch failed');
  return instead ?? realFetch(`${at}${path}`, init);
}) as typeof fetch;
const vault = (path: string, body?: unknown) => realFetch(`${at}/vault/${path}`, { method: body ? 'POST' : 'GET', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) }).then(r => r.json()) as Promise<any>;
const emptyVault = async () => { for (const id of VAULT_IDS) await vault('delete', { provider: id }); };
const inVault = async () => { const s = await vault('status'); return VAULT_IDS.filter(id => s.providers[id].configured); };

const keyOf = (id: string) => `sk-made-up-${id}-0123456789-K${id.length}${id.slice(0, 2)}`;
function seed() {
  localStorage.clear(); sessionStorage.clear(); jar.clear(); resetVaultForTests();
  setApiKey(keyOf('xai'));
  localStorage.setItem('grok_mgmt_key', keyOf('xai-mgmt')); localStorage.setItem('grok_team_id', 'team-1');
  for (const d of PROVIDER_CONNECTIONS) if (d.credentialKey && d.id !== 'xai') localStorage.setItem(d.credentialKey, keyOf(d.id));
}
const saved = () => `${JSON.stringify(Array.from({ length: localStorage.length }, (_, i) => localStorage.getItem(localStorage.key(i)!)))} ${document.cookie}`;
const text = (n: TestRenderer.ReactTestInstance | string): string => (typeof n === 'string' ? n : n.children.map(text).join(''));
const settle = () => act(async () => { await new Promise(r => setTimeout(r, 30)); });
/** Waits for the thing itself, not for a time. */
async function until(what: () => boolean | Promise<boolean>, say: string) { for (let i = 0; i < 300; i++) { if (await what()) return; await settle(); } assert.fail(`never happened: ${say}`); }
const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as ['production-mount', 'production-behavior'] };
const moveButton = (r: TestRenderer.ReactTestRenderer) => r.root.findAll(n => n.type === 'button' && /^Move \d+ keys?$|^Moving/.test(text(n)))[0];
const card = (r: TestRenderer.ReactTestRenderer) => r.root.findAll(n => typeof n.type === 'string' && n.props['data-vault-keys'] !== undefined)[0];
const status = (o: Record<string, unknown>) => new Response(JSON.stringify({ available: false, signingMode: null, selfSigned: false, providers: {}, ...o }));
async function mountCard() { let r!: TestRenderer.ReactTestRenderer; await act(async () => { r = TestRenderer.create(<VaultKeysCard />); }); return r; }
const noKeyShown = (r: TestRenderer.ReactTestRenderer, what: string) => { const all = JSON.stringify(r.toJSON()); for (const id of VAULT_IDS) assert.ok(!all.includes(keyOf(id)), `${what}: ${id}`); };

try {
  await provesAsync({ ...C, id: 'v68813.s3.vault_card_states', sourceRef: 'components/VaultKeysCard' }, async () => {
    /* nothing on a machine that is not a Mac, or with a launcher from before LocAI Vault, or none */
    for (const [name, reply] of [['not a Mac', () => status({ code: 'unsupported-platform', reason: 'LocAI Vault runs only on a Mac.' })], ['old launcher', () => new Response('{"error":"not found"}', { status: 404 })], ['no launcher', () => 'throw' as const]] as const) {
      seed(); over = reply;
      const r = await mountCard(); await settle(); await settle();
      assert.equal(r.toJSON(), null, name);
      await act(async () => r.unmount());
    }
    /* not available for a reason he can be told */
    seed(); over = () => status({ code: 'not-built', reason: 'LocAI Vault is not built yet.' });
    let r = await mountCard(); await until(() => !!card(r), 'the card');
    assert.equal(moveButton(r)!.props.disabled, true); assert.match(text(card(r)!), /not built yet/); assert.match(text(card(r)!), /Try again/);
    await act(async () => r.unmount());
    /* ad-hoc signed */
    seed(); over = null; at = adhoc.base;
    r = await mountCard(); await until(() => !!card(r), 'the card');
    assert.equal(card(r)!.props['data-vault-keys'], 'in-browser');
    assert.equal(moveButton(r)!.props.disabled, true);
    assert.match(text(card(r)!), /not signed with “LocAI Local Code Signing”.*Put that certificate back in Keychain Access and restart LocAI’s launcher\. Your keys stay in this browser/);
    noKeyShown(r, 'ad-hoc');
    await act(async () => r.unmount());
    /* ready */
    seed(); at = good.base; await emptyVault();
    r = await mountCard(); await until(() => !!card(r), 'the card');
    assert.equal(moveButton(r)!.props.disabled, false); assert.equal(text(moveButton(r)!), 'Move 9 keys'); assert.match(text(card(r)!), /9 keys in this browser/);
    noKeyShown(r, 'ready');
    await act(async () => r.unmount());
  });

  await provesAsync({ ...C, id: 'v68813.s3.vault_card_moves_and_says_what_stayed', sourceRef: 'VaultKeysCard move -> moveKeysToKeychain' }, async () => {
    seed(); at = good.base; await emptyVault();
    over = (path, body) => (path === '/vault/set' && body.provider === 'openai' ? new Response(JSON.stringify({ error: 'The Mac’s Keychain did not allow that.', code: 'keychain' }), { status: 423 }) : undefined);
    const r = await mountCard(); await until(() => !!moveButton(r), 'the button');
    await act(async () => { moveButton(r)!.props.onClick(); });
    await until(() => r.root.findAll(n => n.props['data-vault-not-moved'] === 'openai').length > 0 && !r.root.findAll(n => n.type === 'button' && text(n) === 'Moving…').length, 'the move finishes');
    assert.match(text(r.root.findAll(n => typeof n.type === 'string' && n.props['data-vault-not-moved'] === 'openai')[0]!), /OpenAI: The Mac’s Keychain did not allow that\. It is still in this browser\./);
    const done = text(r.root.findAll(n => typeof n.type === 'string' && n.props['data-vault-moved'] !== undefined)[0]!);
    assert.match(done, /gone from this browser: xAI, /); assert.ok(!done.includes('OpenAI'));
    assert.deepEqual(keysInBrowser(), ['openai']);
    noKeyShown(r, 'after the move');
    over = null;
    await act(async () => { moveButton(r)!.props.onClick(); });
    await until(() => card(r)!.props['data-vault-keys'] === 'in-keychain', 'everything in the Keychain');
    assert.equal(moveButton(r), undefined);
    assert.match(text(card(r)!), /Keys in your Mac’s Keychain/);
    noKeyShown(r, 'in keychain');
    await act(async () => r.unmount());
  });

  /* ── the real App ── */
  const asked: string[] = [], alerts: string[] = [];
  let answers: boolean[] = [];
  window.confirm = (m?: string) => { asked.push(String(m)); return answers.shift() ?? false; };
  window.alert = (m?: unknown) => { alerts.push(String(m)); };
  async function withApp(run: (app: { root: TestRenderer.ReactTestRenderer; page: () => TestRenderer.ReactTestInstance; cards: () => any[]; logOut: () => Promise<void> }) => Promise<void>) {
    seed(); at = good.base; over = null; asked.length = 0; alerts.length = 0; await emptyVault();
    sessionStorage.setItem('locai-navigation-v1', JSON.stringify({ page: 'account', space: 'xai', welcome: false }));
    await loadVault();
    let root!: TestRenderer.ReactTestRenderer;
    await act(async () => { root = TestRenderer.create(<App />); });
    try {
      await settle();
      await act(async () => { root.root.findByType(StudioTopBar).props.onSwitchDestination('accounts'); }); await settle();
      await run({ root, page: () => root.root.findByType(ConnectionsPage), cards: () => root.root.findByType(ConnectionsPage).props.connections,
        logOut: async () => { await act(async () => { root.root.findAll(n => n.type === 'button' && text(n) === 'Log out')[0]!.props.onClick(); }); await settle(); } });
    } finally { await act(async () => root.unmount()); }
  }
  const moveAll = async (root: TestRenderer.ReactTestRenderer) => {
    await until(() => !!moveButton(root), 'the Move button');
    await act(async () => { moveButton(root)!.props.onClick(); });
    await until(() => keysInBrowser().length === 0 && card(root)!.props['data-vault-keys'] === 'in-keychain', 'the keys move');
    await settle();
  };

  await provesAsync({ ...C, id: 'v68813.s3.connections_shows_keychain_and_no_key', sourceRef: 'ConnectionsPage data-connection-keychain' }, async () => {
    await withApp(async ({ root, page, cards }) => {
      assert.match(text(page()), /Keys stay in this browser/);
      await moveAll(root);
      await until(() => cards().every(c => c.source === 'vault'), 'every card reads the Keychain');
      assert.deepEqual(cards().map(c => c.id).sort(), PROVIDER_CONNECTIONS.map(d => d.id).sort());
      for (const c of cards()) {
        const line = page().findAll(n => typeof n.type === 'string' && n.props['data-connection-keychain'] === c.id)[0];
        assert.equal(line && text(line), `Keychain · ••••${keyOf(c.id).slice(-4)}`, c.id);
      }
      assert.match(text(page()), /Keys are kept in your Mac’s Keychain/);
      noKeyShown(root, 'the whole app');
    });
  });

  await provesAsync({ ...C, id: 'v68813.s3.a_new_key_never_touches_the_browser', sourceRef: 'App connectProvider/disconnectProvider with vaultInUse' }, async () => {
    await withApp(async ({ root, page, cards }) => {
      await moveAll(root);
      const has = (id: string) => cards().find(c => c.id === id);
      await act(async () => { page().props.onDisconnect('openai'); });
      await until(async () => !(await inVault()).includes('openai') && !has('openai').credentialPresent, 'Disconnect removes it from the Keychain');
      written.length = 0;
      const NEW = 'sk-made-up-brand-new-openai-key-9NEW';
      await act(async () => { page().props.onConnect('openai', NEW); });
      await until(() => has('openai').source === 'vault' && has('openai').keychain === 'Keychain · ••••9NEW', 'saved to the Keychain');
      assert.ok(!written.some(w => w.includes(NEW)), 'never written to localStorage or the cookie');
      /* and when it cannot be saved it is kept nowhere */
      const FAILS = 'sk-made-up-refused-zai-key-0000FAIL';
      await act(async () => { page().props.onDisconnect('zai'); });
      await until(() => !has('zai').credentialPresent, 'zai disconnected');
      over = path => (path === '/vault/set' ? new Response(JSON.stringify({ error: 'The Mac’s Keychain did not allow that.', code: 'keychain' }), { status: 423 }) : undefined);
      written.length = 0;
      await act(async () => { page().props.onConnect('zai', FAILS); });
      await until(() => /was not saved in your Mac’s Keychain/.test(text(page())), 'the card says so');
      assert.ok(!written.some(w => w.includes(FAILS)) && !saved().includes(FAILS));
      assert.equal(has('zai').credentialPresent, false);
      assert.ok(!(await inVault()).includes('zai'));
      /* also with the launcher gone */
      over = () => 'throw';
      await act(async () => { page().props.onConnect('xai', 'xai-made-up-while-launcher-away-AWAY'); });
      await settle(); await settle();
      assert.ok(!written.some(w => w.includes('AWAY')) && !saved().includes('AWAY'));
      over = null;
    });
  });

  await provesAsync({ ...C, id: 'v68813.s3.log_out_asks_about_the_keychain_on_its_own', sourceRef: 'App handleLogout + providerSignOut' }, async () => {
    await withApp(async ({ root, cards, logOut }) => {
      await moveAll(root);
      saveGeminiLiveFreeCredential('free-made-up-key-0001', 'Free');
      const all = await inVault(); assert.equal(all.length, 9);
      /* yes to the browser's, no to the Keychain's */
      answers = [true, false]; await logOut();
      assert.equal(asked.length, 2);
      assert.match(asked[0]!, /keys saved in this browser: Gemini Live free/); assert.match(asked[0]!, /Mac’s Keychain \(.*\) are asked about next/);
      assert.match(asked[1]!, /Also remove these keys from your Mac’s Keychain: xAI, /);
      assert.equal(geminiLiveCredential('gemini-live-free') ?? '', '', 'the browser’s key is gone');
      assert.deepEqual(await inVault(), all);
      assert.ok(cards().every(c => c.credentialPresent && c.source === 'vault'), 'the providers stay connected');
      /* nothing in the browser now: the one question; one cannot be removed and is named */
      asked.length = 0; answers = [true];
      over = (path, body) => (path === '/vault/delete' && body.provider === 'kimi' ? new Response(JSON.stringify({ error: 'no', code: 'keychain' }), { status: 423 }) : undefined);
      await logOut();
      assert.equal(asked.length, 1); assert.match(asked[0]!, /^Also remove these keys/);
      await until(() => alerts.length === 1, 'he is told');
      assert.match(alerts[0]!, /Still in your Mac’s Keychain.*: Kimi\./);
      assert.deepEqual(await inVault(), ['kimi']);
      await until(() => cards().filter(c => c.credentialPresent).map(c => c.id).join() === 'kimi', 'only Kimi is left connected');
      /* and yes removes the last */
      over = null; asked.length = 0; answers = [true]; alerts.length = 0;
      await logOut();
      await until(async () => (await inVault()).length === 0 && cards().every(c => !c.credentialPresent), 'all gone');
      assert.equal(getMgmtKey(), ''); assert.deepEqual(alerts, []);
    });
  });
  await provesAsync({ ...C, id: 'v68813.s3.log_out_reads_the_keychain_again_before_it_asks', sourceRef: 'App handleLogout loadVault' }, async () => {
    await withApp(async ({ root, logOut }) => {
      await moveAll(root);
      for (const id of VAULT_IDS) if (id !== 'zai') await vault('delete', { provider: id });   // changed elsewhere, unseen by this page
      answers = [false]; asked.length = 0; await logOut();
      await until(() => asked.length === 1, 'the question');
      assert.match(asked[0]!, /^Also remove these keys from your Mac’s Keychain: Z\.ai\?/);
      assert.deepEqual(await inVault(), ['zai']);
    });
  });

  await provesAsync({ ...C, id: 'v68813.s3.launcher_away_a_provider_the_keychain_lacks_is_not_kept_in_the_browser', sourceRef: 'vaultClient vaultInUse -> App connectProvider' }, async () => {
    seed(); at = good.base; over = null; await emptyVault();
    localStorage.clear(); jar.clear();
    await vault('set', { provider: 'openai', key: keyOf('openai') });
    await loadVault();   // the page has seen that one key is in the Keychain
    resetVaultForTests(); over = () => 'throw';   // LocAI starts again and the launcher does not answer
    await loadVault();
    sessionStorage.setItem('locai-navigation-v1', JSON.stringify({ page: 'account', space: 'xai', welcome: false }));
    let root!: TestRenderer.ReactTestRenderer;
    await act(async () => { root = TestRenderer.create(<App />); });
    try {
      await settle();
      await act(async () => { root.root.findByType(StudioTopBar).props.onSwitchDestination('accounts'); }); await settle();
      const page = () => root.root.findByType(ConnectionsPage), zai = () => page().props.connections.find((c: any) => c.id === 'zai');
      written.length = 0;
      const NEW = 'sk-made-up-zai-while-away-000000GONE';
      await act(async () => { page().props.onConnect('zai', NEW); });
      await until(() => /The key was not saved in your Mac’s Keychain/.test(text(page())), 'the Z.ai card says so');
      assert.ok(!written.some(w => w.includes(NEW)) && !saved().includes(NEW), 'nothing in localStorage or the cookie');
      assert.equal(zai().credentialPresent, false);
    } finally { await act(async () => root.unmount()); over = null; }
    assert.deepEqual(await inVault(), ['openai']);
  });

  await provesAsync({ ...C, id: 'v68813.s3.alibaba_profiles_with_the_vault_in_use', sourceRef: 'AlibabaProfileManager save' }, async () => {
    seed(); at = good.base; over = null; await emptyVault();
    localStorage.clear(); jar.clear();
    await vault('set', { provider: 'openai', key: keyOf('openai') });
    await loadVault();
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<AlibabaProfileManager />); });
    const field = (label: string) => r.root.findAll(n => typeof n.type === 'string' && n.props['aria-label'] === label)[0]!;
    const type = (label: string, value: string) => act(async () => { field(label).props.onChange({ target: { value } }); });
    const press = (name: string) => act(async () => { r.root.findAll(n => n.type === 'button' && text(n) === name)[0]!.props.onClick(); });
    async function add(label: string, region: string, workspace: string, key: string) {
      await type('Profile label', label); await type('Alibaba region', region); await type('Workspace ID', workspace); await type('Profile API key', key);
      await press('Add profile'); await settle();
    }
    try {
      const FIRST = 'sk-made-up-alibaba-in-use-0000AAAA', OTHER = 'sk-made-up-alibaba-other-00000BBBB', NEXT = 'sk-made-up-alibaba-replaced-000CCCC';
      written.length = 0;
      await add('In use', 'us-east-1', 'ws1', FIRST);
      await until(() => /Its key is in your Mac’s Keychain/.test(text(r.root)), 'the active profile’s key is saved');
      assert.ok(!written.some(w => w.includes(FIRST)), 'never written in the browser');
      assert.equal((await vault('status')).providers.alibaba.last4, 'AAAA');
      await add('Other', 'eu-central-1', 'ws2', OTHER);
      const other = readAlibabaProfiles().find(p => p.label === 'Other')!;
      assert.equal(other.active, false);
      assert.equal(localStorage.getItem(other.keyRef), OTHER, 'another profile’s key stays in the browser under its own name');
      assert.equal((await vault('status')).providers.alibaba.last4, 'AAAA', 'and the Keychain’s is not written over');
      await press('Edit'); await settle();   // the first row: the profile in use
      written.length = 0;
      await type('Profile API key', NEXT); await press('Save profile');
      await until(async () => (await vault('status')).providers.alibaba.last4 === 'CCCC', 'the replacement goes to the Keychain');
      await settle();
      assert.ok(!written.some(w => w.includes(NEXT)) && !saved().includes(NEXT));
      const inUse = readAlibabaProfiles().find(p => p.label === 'In use')!;
      assert.equal(alibabaKeyOf(inUse), 'locai-vault-key.alibaba');
      assert.equal(alibabaKeyOf(other), OTHER);
      /* the other region in use: its key is saved here, never over the first region's in the Keychain */
      const SECOND = 'sk-made-up-alibaba-second-new-0DDDD';
      await act(async () => { activateAlibabaProfile(other.profileId); });
      const editRows = () => r.root.findAll(n => n.type === 'button' && text(n) === 'Edit');
      await act(async () => { editRows()[readAlibabaProfiles().findIndex(p => p.profileId === other.profileId)]!.props.onClick(); });
      await type('Profile API key', SECOND); await press('Save profile');
      await until(() => text(r.root).includes(`Profile saved. ${ONE_ALIBABA_KEY}`), 'he is told where it is');
      assert.equal((await vault('status')).providers.alibaba.last4, 'CCCC');
      assert.equal(localStorage.getItem(other.keyRef), SECOND);
      assert.equal(alibabaKeyOf({ ...inUse, active: false }), 'locai-vault-key.alibaba');
      assert.equal(alibabaKeyOf(readAlibabaProfiles().find(p => p.profileId === other.profileId)!), SECOND);
    } finally { await act(async () => r.unmount()); }
  });
} finally {
  await Promise.all([good.close(), adhoc.close(), up.close()]);
}
finishEvidenceSuite('v6.8.8.13 s3 Gate B2 · the Keychain card and the App · $0');
process.exit(process.exitCode ?? 0);
