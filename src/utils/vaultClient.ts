// ── vaultClient.ts (v6.8.8.13 session 3, Gate B2) — the page's side of LocAI Vault ──
//
// A provider key kept in the Mac's Keychain (LocAI Vault.app) is not in the page: not in localStorage, not in a cookie, not in memory.
// What the page has is a mark (scripts/tai-native/vault-mark.mjs) that says which of LocAI Vault's keys a request needs. Every reader of a
// key (getApiKey, getGeminiKey, storedAuxiliaryCredentials …) gives the mark when LocAI Vault has the provider, so every surface works
// as before without one of them being taught anything; and `vaultFetch`, installed at the page's one `fetch`, hands a request that
// carries a mark to the launcher (`/launcher/vault/proxy`), which has LocAI Vault make it. The answer is the provider's own: its status,
// its headers, its stream as it comes. Stop ends it at the provider. A request with a real key, or none, goes as it always did.
//
// Which providers LocAI Vault has is remembered here between starts (a yes and the last four characters, nothing more), so LocAI does not
// show his providers as gone for the seconds before the launcher answers.
import { refuseEgress, ZeroEgressBlocked } from './egressDoor';
import { ZERO_EGRESS_CODE } from '../../scripts/zero-egress.mjs';
import { markedProvider, VAULT_MAX_BODY_BYTES, vaultMark, vaultMarkOf, type VaultProviderId } from '../../scripts/tai-native/vault-mark.mjs';
import { PROVIDER_ASSET_PREFIX, providerResultUrls } from '../../scripts/alibaba-mediation.mjs';

export type { VaultProviderId };
export { vaultMarkOf };
export const VAULT_PROVIDER_NAMES: Readonly<Record<VaultProviderId, string>> = Object.freeze({ xai: 'xAI', 'xai-mgmt': 'xAI account page', openai: 'OpenAI', gemini: 'Gemini', anthropic: 'Anthropic', kimi: 'Kimi', deepseek: 'DeepSeek', zai: 'Z.ai', alibaba: 'Alibaba' });
export const VAULT_IDS = Object.keys(VAULT_PROVIDER_NAMES) as VaultProviderId[];
type Held = Partial<Record<VaultProviderId, { last4: string | null }>>;
export interface VaultState { /** LocAI Vault answered, and is on this Mac */ available: boolean; /** signed with LocAI Local Code Signing, so macOS knows it again */ selfSigned: boolean; signingMode: string | null; /** why it is not available, in his words */ reason?: string; code?: string;
  /** the providers whose key it has */ held: Held; /** the launcher has answered at least once in this window */ read: boolean }

const HELD_KEY = 'locai:vault:held:v1';
const HEADERS = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
const isHeld = (v: unknown): v is { last4: string | null } => !!v && typeof v === 'object' && ((v as { last4?: unknown }).last4 === null || /^[\x21-\x7e]{4}$/.test(String((v as { last4?: unknown }).last4)));
function remembered(): Held {
  try { const v = JSON.parse(globalThis.localStorage?.getItem(HELD_KEY) ?? '{}') as Record<string, unknown>; return Object.fromEntries(VAULT_IDS.filter(id => isHeld(v?.[id])).map(id => [id, { last4: (v[id] as { last4: string | null }).last4 }])); }
  catch { return {}; }
}
let state: VaultState = { available: false, selfSigned: false, signingMode: null, held: remembered(), read: false };
const listeners = new Set<() => void>();
export const subscribeVault = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const vaultState = (): VaultState => state;
/** `known`: LocAI Vault said so itself. Only then is the record written: it is every LocAI tab's, and a tab that got no answer knows less. */
function become(next: VaultState, known = false): void {
  const gemini = state.held.gemini?.last4 !== next.held.gemini?.last4 || !state.held.gemini !== !next.held.gemini;
  state = next;
  if (known) try { if (Object.keys(next.held).length) globalThis.localStorage?.setItem(HELD_KEY, JSON.stringify(next.held)); else globalThis.localStorage?.removeItem(HELD_KEY); } catch { /* read again at the next start */ }
  if (gemini) globalThis.dispatchEvent?.(new Event('locai:gemini-credential-changed'));
  for (const f of [...listeners]) { try { f(); } catch { /* a reader never breaks it */ } }
}

/** The mark that stands for this provider's key, or '' when LocAI Vault does not have it. */
export const vaultKeyFor = (provider: VaultProviderId): string => (state.held[provider] ? vaultMark(provider) : '');
/** "Keychain · ••••1234", or null when the key is not in LocAI Vault. */
export const keychainWords = (provider: VaultProviderId): string | null => { const h = state.held[provider]; return h ? `Keychain${h.last4 ? ` · ••••${h.last4}` : ''}` : null; };
/** He has moved keys to the Keychain, so a new one goes there too, or nowhere: also while LocAI Vault does not answer (then the save
 *  fails and says so). A key must never end up in the browser because the launcher was a moment late. */
export const vaultInUse = (): boolean => Object.keys(state.held).length > 0;

/** A call LocAI Vault or the launcher did not make. `requestSent: false`: nothing left this Mac, so nothing is billed or tried again. */
export class VaultRefused extends Error {
  readonly requestSent?: false;
  constructor(message: string, readonly code: string, sent = false) { super(message); this.name = 'VaultRefused'; if (!sent) this.requestSent = false; }
}
type Send = typeof fetch;
const plain: Send = (...a) => globalThis.fetch(...a);
async function ask<T>(op: string, body?: unknown, send: Send = plain): Promise<T> {
  let r: Response;
  try { r = await send(`/launcher/vault/${op}`, body === undefined ? { headers: HEADERS } : { method: 'POST', headers: HEADERS, body: JSON.stringify(body) }); }
  catch { throw new VaultRefused('LocAI’s launcher is not answering.', 'offline'); }
  const out = await r.json().catch(() => null) as (T & { error?: string; code?: string }) | null;
  if (!r.ok || !out) throw new VaultRefused(out?.error ?? `LocAI’s launcher answered ${r.status}.`, out?.code ?? `http-${r.status}`);
  return out;
}
type Status = { available: boolean; signingMode: string | null; selfSigned: boolean; reason?: string; code?: string; providers: Record<string, { configured: boolean; last4: string | null }> };
const heldOf = (s: Status): Held => Object.fromEntries(VAULT_IDS.filter(id => s.providers?.[id]?.configured === true).map(id => [id, { last4: s.providers[id]!.last4 ?? null }]));
/** Reads LocAI Vault's status. While it cannot say, what it had stands: silence is never "no key". */
export async function loadVault(send: Send = plain): Promise<VaultState> {
  try {
    const s = await ask<Status>('status', undefined, send);
    if (typeof s.available !== 'boolean') throw new VaultRefused('This launcher has no LocAI Vault.', 'old-launcher');
    become({ available: s.available, selfSigned: s.available && s.selfSigned === true, signingMode: s.signingMode ?? null, ...(s.available ? {} : { reason: s.reason, code: s.code }), held: s.available ? heldOf(s) : state.held, read: true }, s.available);
  } catch (e) { become({ ...state, available: false, selfSigned: false, reason: (e as Error).message, code: (e as VaultRefused).code ?? 'offline' }); }
  return state;
}
/* Keys moved, added or removed in another LocAI tab: this one follows at once, so a key pasted here does not go to the browser and Log out
   here names what the Keychain has. */
let watching = false;
function watchOtherTabs(): void {
  if (watching || typeof globalThis.addEventListener !== 'function') return; watching = true;
  globalThis.addEventListener('storage', e => { const k = (e as StorageEvent).key; if (k !== HELD_KEY && k !== null) return; become({ ...state, held: remembered() }); void loadVault(); });
}
/** At LocAI's start: read now, and again while LocAI Vault is still being built. */
export async function startVault(o: { tries?: number; everyMs?: number } = {}): Promise<VaultState> {
  watchOtherTabs();
  for (let left = o.tries ?? 10; ; left--) {
    const s = await loadVault();
    if (s.available || left <= 1 || !['not-built', 'offline', 'broker-exited', 'launch-failed', 'launch-timeout'].includes(s.code ?? '')) return s;
    await new Promise(r => setTimeout(r, o.everyMs ?? 3000));
  }
}

/** Saves a key in the Keychain and reads back that it is there. Resolves only when LocAI Vault says so with this key's last four. */
export async function vaultSave(provider: VaultProviderId, key: string): Promise<void> {
  const mine = key.trim();
  if (vaultMarkOf(mine)) throw new VaultRefused('That is LocAI’s own stand-in for a key, not a key.', 'a-mark');
  await ask('set', { provider, key: mine });
  const s = await loadVault(), kept = s.held[provider];
  if (!s.available || !kept || (kept.last4 !== null && kept.last4 !== mine.slice(-4))) throw new VaultRefused('The Keychain did not confirm the key.', 'not-confirmed');
}
export async function vaultRemove(provider: VaultProviderId): Promise<void> {
  await ask('delete', { provider });
  if ((await loadVault()).held[provider]) throw new VaultRefused('The key is still in the Keychain.', 'not-removed');
}

/* ── the page's requests ── */
/** This page's own paths and the provider each one reaches, as vite.config.ts's proxy table has them (`/v1` is kept: xAI's own path starts with it). */
export const PROVIDER_PATHS: ReadonlyArray<{ path: string; provider: VaultProviderId; origin: string; keep?: true }> = Object.freeze([
  { path: '/mgmt', provider: 'xai-mgmt', origin: 'https://management-api.x.ai' }, { path: '/openai', provider: 'openai', origin: 'https://api.openai.com' }, { path: '/anthropic', provider: 'anthropic', origin: 'https://api.anthropic.com' },
  { path: '/kimi', provider: 'kimi', origin: 'https://api.moonshot.ai' }, { path: '/deepseek', provider: 'deepseek', origin: 'https://api.deepseek.com' }, { path: '/zai', provider: 'zai', origin: 'https://api.z.ai' },
  { path: '/gemini', provider: 'gemini', origin: 'https://generativelanguage.googleapis.com' }, { path: '/v1', provider: 'xai', origin: 'https://api.x.ai', keep: true },
] as const);
const pageUrl = () => globalThis.location?.href ?? 'http://localhost/';
/** The provider's own address for a request of this page's, or null when it is not one LocAI Vault's keys go to. Pure. */
export function providerAddress(address: string, here = pageUrl()): string | null {
  let u: URL, page: URL;
  try { page = new URL(here); u = new URL(address, page); } catch { return null; }
  if (u.host !== page.host) return u.protocol === 'https:' ? u.href.split('#')[0]! : null;
  const ali = /^\/alibaba-api\/([^/]+)\/([^/]+)(\/.*)$/.exec(u.pathname);
  if (ali) return `https://${ali[2]}.${ali[1]}.maas.aliyuncs.com${ali[3]}${u.search}`;
  const p = PROVIDER_PATHS.find(x => u.pathname === x.path || u.pathname.startsWith(`${x.path}/`));
  return p ? `${p.origin}${p.keep ? u.pathname : u.pathname.slice(p.path.length) || '/'}${u.search}` : null;
}
const toBase64 = (bytes: Uint8Array): string => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
const aborted = (signal?: AbortSignal | null) => signal?.reason instanceof Error ? signal.reason : new DOMException('This operation was aborted', 'AbortError');

/** `fetch`, but a request whose credential is LocAI Vault's mark is made by LocAI Vault. */
export async function vaultFetch(input: RequestInfo | URL, init?: RequestInit, send: Send = plain): Promise<Response> {
  const given = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined)), provider = markedProvider(n => given.get(n));
  if (!provider) return send(input, init);
  refuseEgress(input);   // Zero-egress, on the address the page asked for: what goes on from here is a call to this Mac
  const address = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, url = providerAddress(address), signal = init?.signal ?? (input instanceof Request ? input.signal : null);
  if (!url) throw new VaultRefused('That address is not one a key in the Keychain can go to.', 'host-not-allowed');
  if (signal?.aborted) throw aborted(signal);
  /* The browser's own Request makes the body's bytes and, for a form, its content type. */
  const whole = input instanceof Request ? new Request(input, init) : new Request(url, { ...init, headers: given, signal: undefined });
  const body = ['GET', 'HEAD'].includes(whole.method) ? null : new Uint8Array(await whole.arrayBuffer());
  if (body && body.length > VAULT_MAX_BODY_BYTES) throw new VaultRefused(`This request is ${Math.ceil(body.length / 1048576)} MB, and with the ${VAULT_PROVIDER_NAMES[provider]} key in your Keychain one can be 32 MB at most. Nothing was sent. Use a smaller file.`, 'body-too-large');
  let r: Response;
  try {
    r = await send('/launcher/vault/proxy', { method: 'POST', headers: HEADERS, ...(signal ? { signal } : {}), body: JSON.stringify({ provider, method: whole.method, url, headers: Object.fromEntries(whole.headers), stream: true, ...(body?.length ? { bodyBase64: toBase64(body) } : {}) }) });
  } catch (e) { if (signal?.aborted) throw aborted(signal); throw new VaultRefused(`LocAI’s launcher is not answering, and only it can use the ${VAULT_PROVIDER_NAMES[provider]} key in your Keychain. (${String((e as Error)?.message ?? e).slice(0, 80)})`, 'offline', true); }
  const how = r.headers.get('X-LocAI-Vault');
  if (how === 'answered') { if (provider === 'alibaba') await allowResults(r, send); return r; }
  const said = await r.json().catch(() => null) as { error?: string; code?: string; requestSent?: boolean } | null, code = said?.code ?? `http-${r.status}`;
  if (signal?.aborted) throw aborted(signal);
  if (code === ZERO_EGRESS_CODE) throw new ZeroEgressBlocked(said?.error ?? 'Zero-egress is on, so nothing leaves this Mac.');
  if (code === 'no-key') void loadVault();
  /* The launcher says whether it can have reached the provider. No word from it (it stopped midway, and the page's server answered for
     it) is not a no: the call may have been made, and paid for. Its own guard's refusals (4xx, no code) come before anything is sent. */
  const notSent = said?.requestSent === false || (!!said && !said.code && r.status >= 400 && r.status < 500);
  throw new VaultRefused(said?.error ?? `LocAI’s launcher stopped before it answered (${r.status}).`, code, !notSent);
}
/** Alibaba's pictures and clips are fetched by an address its answer names; the server that fetches them allows only addresses it saw in
 *  one (scripts/alibaba-mediation.mjs). These answers no longer pass it, so it is told, before the page can ask. */
async function allowResults(r: Response, send: Send): Promise<void> {
  if (!r.ok || !/json/i.test(r.headers.get('content-type') ?? '')) return;
  const urls = providerResultUrls(await r.clone().json().catch(() => null));
  if (urls.length) await send(`${PROVIDER_ASSET_PREFIX}/observe`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ urls }) }).catch(() => undefined);
}
const doored = new WeakSet<object>();
/** Installed once, over the page's `fetch` (main.tsx) and TIA Home's (tai/home/homeMind.ts). */
export function installVaultDoor(target: { fetch: Send } = globalThis): void {
  if (doored.has(target)) return; doored.add(target);
  const send = target.fetch.bind(target);
  target.fetch = ((input: RequestInfo | URL, init?: RequestInit) => vaultFetch(input, init, send)) as Send;
}
export function resetVaultForTests(): void { state = { available: false, selfSigned: false, signingMode: null, held: remembered(), read: false }; }
