// v6.8.8.13 session 2, Gate C5, mounted (the REAL App): "Log out" used to remove only xAI's key. It asks first, and on a yes every
// provider's key saved in this browser goes: each connection's own, every Alibaba region's, xAI's team management key and the free
// Gemini Live key. On a no nothing changes. Projects, chats, saved prompts and spend stay either way. The providers come from the
// app's own list (PROVIDER_CONNECTIONS) and the key names the backup already treats as secret. $0, no network.
import '../support/setup';
import '../support/viteGlob';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import App from '../../src/App';
import { StudioTopBar } from '../../src/components/StudioTopBar';
import { ConnectionsPage } from '../../src/pages/Connections';
import { AccountPage } from '../../src/pages/Account';
import { PROVIDER_CONNECTIONS } from '../../src/utils/providerConnections';
import { KNOWN_CREDENTIAL_STORAGE_NAMES, isSecretKeyName } from '../../src/utils/archiveExport';
import { geminiLiveCredential, saveGeminiLiveFreeCredential } from '../../src/utils/tai/geminiLiveProfiles';
import { getApiKey, setApiKey, getMgmtKey, getTeamId } from '../../src/hooks/useStorage';
import { newProject, newChat } from '../../src/utils/projectChat';
import { ensureProjectsLoaded, getProjects, setProjects } from '../../src/utils/projectStore';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

document.cookie = '';
console.warn = () => {};
globalThis.fetch = async () => { throw new Error('No provider or network calls here'); };

/* The xAI key is a cookie; every other key is a local entry. */
const NAMES = [...new Set([...PROVIDER_CONNECTIONS.flatMap(d => (d.credentialKey ? [d.credentialKey] : [])), ...KNOWN_CREDENTIAL_STORAGE_NAMES, 'locai-provider-alibaba-key-singapore'])].filter(n => n !== 'xai_api_key');
const KEPT = { 'locai-kept-note': 'stays' };

function seed() {
  localStorage.clear(); sessionStorage.clear();
  setApiKey('xai-fixture');
  for (const n of NAMES) localStorage.setItem(n, `fixture-${n}`);
  localStorage.setItem('grok_team_id', 'team-1');
  saveGeminiLiveFreeCredential('free-fixture', 'Free');
  for (const [k, v] of Object.entries(KEPT)) localStorage.setItem(k, v);
}
const savedKeys = () => [...(getApiKey() ? ['xai_api_key'] : []), ...NAMES.filter(n => localStorage.getItem(n) !== null), ...(geminiLiveCredential('gemini-live-free') ? ['gemini live free'] : [])];
/** Everything saved that is not a key. */
const others = () => Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!).filter(k => !isSecretKeyName(k) && k !== 'grok_team_id' && !k.startsWith('locai-provider-alibaba-key') && !k.includes('live-free-key'));

const settle = () => act(async () => { await new Promise(r => setTimeout(r, 30)); });
const text = (n: TestRenderer.ReactTestInstance | string): string => (typeof n === 'string' ? n : n.children.map(text).join(''));

await provesAsync({ claim: undefined as never, evidence: ['production-mount', 'production-behavior'], id: 'v68813.s2.log_out.removes_every_saved_key_after_a_yes', sourceRef: 'App handleLogout → disconnectProvider + providerSignOut' }, async () => {
  seed();
  const project = { ...newProject('Corner bakery'), chats: [newChat('Menu')] };
  await ensureProjectsLoaded(); setProjects([project]);
  const stored = () => getProjects().map(p => [p.id, p.chats.map(c => c.id)]);
  sessionStorage.setItem('locai-navigation-v1', JSON.stringify({ page: 'account', space: 'xai', welcome: false }));
  const asked: string[] = []; let answer = false;
  window.confirm = (m?: string) => { asked.push(String(m)); return answer; };
  let root!: TestRenderer.ReactTestRenderer;
  await act(async () => { root = TestRenderer.create(<App />); });
  try {
    await settle();
    const account = () => text(root.root.findByType(AccountPage));
    assert.ok(root.root.findByType(AccountPage).findAll(n => n.props?.placeholder === 'xai-mgmt-…').length === 0, 'the management key is saved, so there is no field for it');
    await act(async () => { root.root.findByType(StudioTopBar).props.onSwitchDestination('accounts'); }); await settle();
    const cards = () => root.root.findByType(ConnectionsPage).props.connections as Array<{ id: string; name: string; credentialPresent: boolean }>;
    assert.deepEqual(cards().filter(c => c.credentialPresent).map(c => c.id).sort(), PROVIDER_CONNECTIONS.map(d => d.id).sort(), 'every provider has a saved key');
    const logOut = () => root.root.findAll(n => n.type === 'button' && text(n) === 'Log out')[0]!;
    const before = savedKeys(), kept = others(), prompts = localStorage.getItem('grok_studio_prompts');
    assert.ok(prompts, 'saved prompts exist');
    assert.equal(before.length, NAMES.length + 2);

    await act(async () => { logOut().props.onClick(); }); await settle();
    assert.equal(asked.length, 1, 'it asks first');
    for (const d of PROVIDER_CONNECTIONS) assert.ok(asked[0]!.includes(d.name), `the question names ${d.name}`);
    assert.match(asked[0]!, /xAI team management/); assert.match(asked[0]!, /Gemini Live free/);
    assert.match(asked[0]!, /projects, chats and Gallery stay/i);
    assert.deepEqual(savedKeys(), before, 'a no removes nothing');
    assert.equal(getTeamId(), 'team-1');
    assert.ok(cards().every(c => c.credentialPresent));

    answer = true;
    await act(async () => { logOut().props.onClick(); }); await settle();
    assert.deepEqual(savedKeys(), [], 'every saved key is gone');
    assert.deepEqual(Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!).filter(isSecretKeyName), [], 'nothing secret is left under any name');
    assert.equal(getMgmtKey(), ''); assert.equal(getTeamId(), '');
    assert.deepEqual(cards().filter(c => c.credentialPresent), [], 'Connections shows none');
    assert.match(account(), /xAI/);
    assert.equal(root.root.findByType(AccountPage).findAll(n => n.type === 'input' && n.props.placeholder === 'xai-mgmt-…').length, 1, 'the mounted Account page forgot the management key');

    for (const [k, v] of Object.entries(KEPT)) assert.equal(localStorage.getItem(k), v, `${k} stays`);
    assert.equal(localStorage.getItem('grok_studio_prompts'), prompts, 'saved prompts stay');
    for (const k of kept) assert.notEqual(localStorage.getItem(k), null, `${k} stays`);
    assert.deepEqual(stored(), [[project.id, [project.chats[0]!.id]]], 'projects and their chats stay');
  } finally { await act(async () => root.unmount()); }
});
finishEvidenceSuite('v6.8.8.13 s2 Gate C5 · Log out removes every saved key · $0');
