// ── scripts/tai-native/vault-rules.mjs (v6.8.8.13 session 1, A1) — what LocAI Vault will do with a key, written once ──
//
// LocAI Vault.app keeps Ty's provider keys in his Mac's Keychain and makes the provider calls itself, so a key is typed in
// once and never comes back out: no page, no launcher and no log ever holds it again. These are its rules, the twin of
// Vault/VaultRules.swift (Foundation only; scripts/tai-native/vault-sim.mjs runs both over the same cases and holds them
// equal), read by the launcher's client (vault-client.mjs) and by the stand-in (fixture-vault.mjs): house rule 22.
//
//   · a key goes only to its own provider's hosts, over https on port 443: no other host, no address in numbers, no name or
//     password or key in the address, and never on to another host by a redirect;
//   · whatever credential a caller sends is dropped; the provider's own header is set from the Keychain;
//   · what comes back is searched for the key, and every trace is cut out before it leaves LocAI Vault.

/** Each provider's hosts, and the header its key goes in. Alibaba's host is made of his workspace and a region. */
export const VAULT_PROVIDERS = Object.freeze({
  xai: Object.freeze({ hosts: Object.freeze(['api.x.ai']), header: 'Authorization', scheme: 'Bearer ' }),
  /* v6.8.8.13 session 3 (Ty, 24 December): the key of xAI's account page is a slot of its own, so neither key can reach the other's host. */
  'xai-mgmt': Object.freeze({ hosts: Object.freeze(['management-api.x.ai']), header: 'Authorization', scheme: 'Bearer ' }),
  openai: Object.freeze({ hosts: Object.freeze(['api.openai.com']), header: 'Authorization', scheme: 'Bearer ' }),
  gemini: Object.freeze({ hosts: Object.freeze(['generativelanguage.googleapis.com']), header: 'x-goog-api-key', scheme: '' }),
  anthropic: Object.freeze({ hosts: Object.freeze(['api.anthropic.com']), header: 'x-api-key', scheme: '' }),
  kimi: Object.freeze({ hosts: Object.freeze(['api.moonshot.ai', 'api.moonshot.cn']), header: 'Authorization', scheme: 'Bearer ' }),
  deepseek: Object.freeze({ hosts: Object.freeze(['api.deepseek.com']), header: 'Authorization', scheme: 'Bearer ' }),
  zai: Object.freeze({ hosts: Object.freeze(['api.z.ai', 'open.bigmodel.cn']), header: 'Authorization', scheme: 'Bearer ' }),
  alibaba: Object.freeze({ hosts: Object.freeze([]), header: 'Authorization', scheme: 'Bearer ' }),
});
export const VAULT_PROVIDER_IDS = Object.freeze(Object.keys(VAULT_PROVIDERS));
export const VAULT_ALIBABA_SUFFIX = '.maas.aliyuncs.com';
/** Alibaba's regions and workspace id, as scripts/alibaba-mediation.mjs ALIBABA_REGIONS and WORKSPACE_RE (vault.test.mjs holds them
 *  equal; this folder runs on its own, so nothing here imports from outside it). */
export const VAULT_ALIBABA_REGIONS = Object.freeze(['ap-southeast-1', 'ap-northeast-1', 'eu-central-1', 'cn-hongkong', 'us-east-1', 'cn-beijing']);
export const VAULT_WORKSPACE_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{1,62}$/;

export const VAULT_OPERATIONS = Object.freeze(['status', 'set', 'delete', 'proxy']);
/** Where a key is kept: one Keychain item a provider. */
export const VAULT_SERVICE_PREFIX = 'LocAI.ProviderVault.';
export const VAULT_ACCOUNT = 'api-key';
export const vaultService = (provider) => `${VAULT_SERVICE_PREFIX}${provider}`;

export const VAULT_METHODS = Object.freeze(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE']);
export const VAULT_MAX_URL_CHARS = 8192;
export const VAULT_MAX_HEADERS = 64;
export const VAULT_MAX_HEADER_CHARS = 8192;
/** The largest body sent, and the largest answer kept whole (a streamed answer has no such bound). */
export const VAULT_MAX_BODY_BYTES = 32 * 1024 * 1024;
/** One frame on LocAI Vault's private pipe: a body in base64, and its envelope. */
export const VAULT_MAX_FRAME = 48 * 1024 * 1024;
/** A streamed answer is handed on in pieces of at most this. */
export const VAULT_CHUNK_BYTES = 256 * 1024;
export const VAULT_REDACTED = '[key removed by LocAI Vault]';

const DROPPED_REQUEST_HEADERS = new Set(['authorization', 'proxy-authorization', 'x-api-key', 'x-goog-api-key', 'api-key', 'cookie', 'host', 'content-length', 'connection', 'proxy-connection', 'transfer-encoding', 'te', 'upgrade', 'expect', 'origin', 'referer', 'accept-encoding']);
const DROPPED_RESPONSE_HEADERS = new Set(['set-cookie', 'content-encoding', 'content-length', 'transfer-encoding', 'connection', 'keep-alive', 'authorization', 'x-api-key', 'x-goog-api-key']);
const KEY_IN_QUERY = new Set(['key', 'api_key', 'apikey', 'access_token']);

const known = (provider) => typeof provider === 'string' && Object.hasOwn(VAULT_PROVIDERS, provider);

/** Whether `host` (lower case) is one of the provider's own. Pure. */
export function vaultHostAllowed(provider, host) {
  if (!known(provider)) return false;
  if (provider !== 'alibaba') return VAULT_PROVIDERS[provider].hosts.includes(host);
  if (!host.endsWith(VAULT_ALIBABA_SUFFIX)) return false;
  const labels = host.slice(0, -VAULT_ALIBABA_SUFFIX.length).split('.');
  return labels.length === 2 && VAULT_WORKSPACE_RE.test(labels[0]) && VAULT_ALIBABA_REGIONS.includes(labels[1]);
}

/** An address read strictly, without any forgiving URL parser: { ok, host, url } or { ok: false, code }. The address handed on is
 *  rebuilt from the parts that were checked. Pure. */
export function vaultAddress(provider, address) {
  const no = (code) => ({ ok: false, code });
  if (!known(provider)) return no('unknown-provider');
  if (typeof address !== 'string' || address.length > VAULT_MAX_URL_CHARS || !/^[\x21-\x7e]+$/.test(address) || address.includes('\\')) return no('invalid-url');
  const m = /^([A-Za-z][A-Za-z0-9+.-]*):\/\/([^/?#]*)([^#]*)$/.exec(address);
  if (!m) return no('invalid-url');
  const [, scheme, authority, rest] = m;
  if (scheme.toLowerCase() !== 'https') return no('https-only');
  if (authority.includes('@')) return no('credentials-in-url');
  const a = (authority.startsWith('[') ? /^(\[[^\]]*\])(?::(.*))?$/ : /^([^:]*)(?::(.*))?$/).exec(authority);
  if (!a || !a[1]) return no('invalid-url');
  if (a[2] !== undefined && a[2] !== '443') return no('port-not-allowed');
  const host = a[1].toLowerCase();
  if (host.startsWith('[') || /^(0x[0-9a-f]*|[0-9]+)(\.(0x[0-9a-f]*|[0-9]+))*\.?$/.test(host)) return no('ip-literal');
  if (!vaultHostAllowed(provider, host)) return no('host-not-allowed');
  const q = rest.indexOf('?');
  if (q >= 0 && rest.slice(q + 1).split('&').some((p) => KEY_IN_QUERY.has(p.split('=')[0].toLowerCase()))) return no('credentials-in-url');
  return { ok: true, host, url: `https://${host}${rest.startsWith('/') ? rest : `/${rest}`}` };
}
/** Where a redirect may go: the same host, by the same rules; never another one, not even another of the provider's. Pure. */
export function vaultRedirectProblem(provider, from, to) {
  const a = vaultAddress(provider, from), b = vaultAddress(provider, to);
  if (!a.ok || !b.ok) return b.ok ? a.code : b.code;
  return a.host === b.host ? null : 'redirect-to-another-host';
}

/** At most this many redirects are followed. */
export const VAULT_MAX_REDIRECTS = 5;
/** Whether a redirect is asked for with GET and no body (303, and 301 or 302 to a POST); else as the first request was. Pure. */
export const vaultRedirectIsGet = (status, method) => method !== 'HEAD' && (status === 303 || ((status === 301 || status === 302) && method === 'POST'));

const headerName = (n) => /^[A-Za-z0-9!#$%&'*+.^_`|~-]{1,128}$/.test(n);
/** The headers sent: the caller's own, without any credential or connection header, and the provider's from `key`.
 *  { ok, headers } or { ok: false, code }. Pure. */
export function vaultRequestHeaders(provider, given, key) {
  if (!known(provider)) return { ok: false, code: 'unknown-provider' };
  const entries = given === undefined || given === null ? [] : typeof given === 'object' && !Array.isArray(given) ? Object.entries(given) : null;
  if (!entries || entries.length > VAULT_MAX_HEADERS) return { ok: false, code: 'invalid-headers' };
  const headers = {}, seen = new Set();
  for (const [name, value] of entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    if (typeof value !== 'string' || !headerName(name) || value.length > VAULT_MAX_HEADER_CHARS || !/^[\x20-\x7e\t]*$/.test(value)) return { ok: false, code: 'invalid-headers' };
    const low = name.toLowerCase();
    if (DROPPED_REQUEST_HEADERS.has(low) || seen.has(low)) continue;
    seen.add(low); headers[name] = value;
  }
  const p = VAULT_PROVIDERS[provider];
  headers[p.header] = `${p.scheme}${key}`;
  return { ok: true, headers };
}
/** The answer's headers as a caller may see them (lower-case names): no cookie, no credential, nothing about a body LocAI Vault
 *  has already unpacked. Pure. */
export function vaultResponseHeaders(given, key) {
  const out = {};
  for (const [name, value] of Object.entries(given ?? {})) {
    const low = name.toLowerCase();
    if (!DROPPED_RESPONSE_HEADERS.has(low)) out[low] = key ? String(value).split(key).join(VAULT_REDACTED) : String(value);
  }
  return out;
}

/** Why a key cannot be kept, or null: one line of plain characters, 8 to 512 of them. Pure. */
export function vaultKeyProblem(key) {
  return typeof key === 'string' && key.length >= 8 && key.length <= 512 && /^[\x21-\x7e]+$/.test(key) ? null : 'invalid-key';
}
/** All that is ever told of a key: its last four characters, and only of one long enough that four say nothing. Pure. */
export const vaultLast4 = (key) => (typeof key === 'string' && key.length >= 16 ? key.slice(-4) : null);

/** Cuts a key out of bytes that arrive in pieces: `feed` gives back what is safe to hand on (the end that might be the start of the
 *  key waits for the next piece), `end` the rest. */
export function vaultRedactor(key) {
  const secret = Buffer.from(key, 'utf8'), mark = Buffer.from(VAULT_REDACTED, 'utf8');
  let held = Buffer.alloc(0);
  return {
    feed(piece) {
      let buf = held.length ? Buffer.concat([held, piece]) : Buffer.from(piece);
      const parts = [];
      for (let at; (at = buf.indexOf(secret)) !== -1; buf = buf.subarray(at + secret.length)) parts.push(buf.subarray(0, at), mark);
      let keep = Math.min(secret.length - 1, buf.length);
      while (keep > 0 && !buf.subarray(buf.length - keep).equals(secret.subarray(0, keep))) keep--;
      held = Buffer.from(buf.subarray(buf.length - keep));
      parts.push(buf.subarray(0, buf.length - keep));
      return Buffer.concat(parts);
    },
    end() { const rest = held; held = Buffer.alloc(0); return rest; },
  };
}

/** One `proxy` call checked whole, before a key is read: { ok, url, host, method, headers, body, stream } or { ok: false, code }.
 *  `headers` is the caller's, checked; the key's own is set by vaultRequestHeaders. Pure. */
export function vaultProxyRequest(args) {
  const a = args ?? {}, address = vaultAddress(a.provider, a.url);
  if (!address.ok) return address;
  const method = a.method === undefined ? 'GET' : a.method;
  if (!VAULT_METHODS.includes(method)) return { ok: false, code: 'method-not-allowed' };
  const headers = vaultRequestHeaders(a.provider, a.headers, 'checked');
  if (!headers.ok) return headers;
  let body = null;
  if (a.bodyBase64 !== undefined && a.bodyBase64 !== null) {
    if (typeof a.bodyBase64 !== 'string' || a.bodyBase64.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(a.bodyBase64)) return { ok: false, code: 'invalid-body' };
    if (a.bodyBase64.length > Math.ceil(VAULT_MAX_BODY_BYTES / 3) * 4) return { ok: false, code: 'body-too-large' };
    body = Buffer.from(a.bodyBase64, 'base64');
    if (body.length > VAULT_MAX_BODY_BYTES) return { ok: false, code: 'body-too-large' };
    if (body.length && (method === 'GET' || method === 'HEAD')) return { ok: false, code: 'invalid-body' };
  }
  return { ok: true, url: address.url, host: address.host, method, headers: a.headers ?? {}, body, stream: a.stream === true };
}

/** What each refusal means, in plain words (never the address or a header's value: they are the caller's own). */
export const VAULT_PROBLEMS = Object.freeze({
  'unknown-provider': 'LocAI Vault has no provider by that name.',
  'invalid-url': 'That is not a web address LocAI Vault can use.',
  'https-only': 'LocAI Vault sends a key over https only.',
  'credentials-in-url': 'An address with a name, a password or a key in it is refused.',
  'port-not-allowed': 'LocAI Vault uses the ordinary https port only.',
  'ip-literal': 'An address in numbers is refused: a key goes to its provider by name.',
  'host-not-allowed': "That is not one of this provider's own addresses, so the key was not sent.",
  'redirect-to-another-host': 'The provider sent the request on to another address, so LocAI Vault stopped it.',
  'method-not-allowed': 'LocAI Vault does not make that kind of request.',
  'invalid-headers': 'The request headers are not valid.',
  'invalid-body': 'The request body is not valid.',
  'body-too-large': 'The request is larger than 32 MB.',
  'response-too-large': 'The answer is larger than 32 MB. Ask for it as a stream.',
  'invalid-key': 'That does not look like a key: one line of plain characters, 8 to 512 of them.',
  'no-key': 'No key is saved for this provider.',
  'keychain': 'The Mac\'s Keychain did not allow that.',
  'network': 'The provider could not be reached.',
});
