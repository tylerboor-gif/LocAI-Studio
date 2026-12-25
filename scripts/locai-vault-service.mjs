// ── scripts/locai-vault-service.mjs (v6.8.8.13 session 3, Gate B1) — the launcher's routes to LocAI Vault ──
//
// LocAI Vault.app keeps Ty's provider keys in his Mac's Keychain and makes the provider calls itself (scripts/tai-native/Vault/,
// vault-client.mjs). These routes let LocAI's window use it. Each is behind the launcher's guard (this Mac, LocAI's own client header);
// none answers with a key, and nothing here logs an address, a header or a body.
//
//   GET  /vault/status      → {available, mode, signingMode, selfSigned, providers: {<id>: {configured, last4}}}
//   POST /vault/set         {provider, key} → {provider, configured: true, last4}: the one time a key passes through here, on its way in
//   POST /vault/delete      {provider} → {provider, configured: false}
//   POST /vault/proxy       {provider, method, url, headers, bodyBase64?, stream?} → the provider's own status, headers and body, as it comes
//   POST /vault/self-test   a made-up key saved and removed in a place that has none; no provider is called, no key of his is touched
//
// An answer from a provider carries `X-LocAI-Vault: answered`; a refusal made here or in LocAI Vault carries `refused` and says why, so
// the page never takes one for the other. Zero-egress is asked first and closes on doubt.
import { randomBytes } from 'node:crypto';
import { markedProvider, vaultMarkOf } from './tai-native/vault-mark.mjs';
import { VAULT_MAX_FRAME, VAULT_PROBLEMS, VAULT_PROVIDER_IDS } from './tai-native/vault-rules.mjs';
import { ZERO_EGRESS_CODE, zeroEgressLine } from './zero-egress.mjs';

export const VAULT_HEADER = 'X-LocAI-Vault';
/** A pull that changed LocAI Vault has it built again as LocAI starts (about 4 s): a call waits this long for it. */
export const VAULT_BUILD_WAIT_MS = 20_000;
/** A streamed answer may run this long, as LocAI Vault's own limit has it (VaultNet.swift); a whole one keeps the client's 10 minutes. */
const STREAM_WITHIN_MS = 3_600_000;
/** What a provider's answer may not tell LocAI's own window: these are about the provider's address, not this Mac's. */
const NOT_OURS = new Set(['strict-transport-security', 'alt-svc', 'clear-site-data', 'refresh', 'report-to', 'nel', 'content-security-policy', 'content-security-policy-report-only', 'set-cookie', 'service-worker-allowed', 'x-locai-vault']);
const STATUS_OF = { 'no-key': 404, 'host-not-allowed': 403, 'redirect-to-another-host': 502, network: 502, keychain: 423, 'body-too-large': 413, 'response-too-large': 502, deadline: 504, cancelled: 499 };
const WORDS = {
  'not-built': 'LocAI Vault is not built yet. It is built as LocAI starts; try again in a few seconds.',
  'unsupported-platform': 'LocAI Vault runs only on a Mac.',
  'launch-failed': 'LocAI Vault could not be started.',
  'a-mark': 'That is LocAI’s own stand-in for a key the Keychain already has, not a key.',
};
const said = (code, e) => WORDS[code] ?? (Object.hasOwn(VAULT_PROBLEMS, code) ? VAULT_PROBLEMS[code] : code === 'deadline' ? 'The provider did not answer in time.' : 'LocAI Vault did not answer.');
const refusal = (code) => Object.assign(new Error(said(code)), { code });
/* Whether a call that failed can have reached the provider, said here once, because money hangs on it: only what is known to have stopped
   on this Mac counts as not sent. Anything else (LocAI Vault stopped, silent, cut off, cancelled) may have been made, and paid for. */
const STOPPED_HERE = new Set([...Object.keys(VAULT_PROBLEMS).filter((c) => !['network', 'redirect-to-another-host', 'response-too-large'].includes(c)), 'not-built', 'unsupported-platform', 'a-mark', 'busy', 'unknown-op', 'launch-timeout', 'launch-failed', 'unauthorized', 'cancelled-unsent']);
/** An address refused by LocAI Vault itself (its receipt is there), after this launcher let it through: the provider sent the call on to it. */
const REDIRECT_CODES = new Set(['invalid-url', 'https-only', 'credentials-in-url', 'port-not-allowed']);
/** macOS's numbers for "never connected" (LocAI Vault's receipt carries them): no such host, no connection to it; and no network, which it
 *  may also say when the network went away midway, so that counts only when it came at once. */
const NO_HOST = new Set([-1003, -1004, -1006]), NO_NETWORK = new Set([-1009, -1018, -1020]), AT_ONCE_MS = 3000;
export function vaultNeverSent(e) {
  if (e?.code === 'network') { const n = e.receipt?.diagnostics?.code; return NO_HOST.has(n) || (NO_NETWORK.has(n) && e.receipt.ms < AT_ONCE_MS); }
  return STOPPED_HERE.has(e?.code) && !(e.receipt && REDIRECT_CODES.has(e.code));
}

export function createVaultService({ selfRoot, envValue = () => undefined, platform = process.platform, egress = async () => null, guardRequest, readBoundedJson, log = () => {}, client = null, fresh = null, waitMs = VAULT_BUILD_WAIT_MS }) {
  const fixture = envValue('LOCAI_VAULT_FIXTURE') === '1', mode = fixture ? 'fixture' : 'native', upstream = envValue('LOCAI_VAULT_UPSTREAM');
  let live = client;
  /* Read when first needed: vault-client.mjs brings build.mjs, whose top-level await would hold up every module that imports this one. */
  const vault = async () => { if (live) return live; const { createVaultClient } = await import('./tai-native/vault-client.mjs'); return (live ??= createVaultClient({ selfRoot, mode, platform, log, ...(fixture ? { fixtureArgs: [...(upstream ? ['--upstream', upstream] : []), ...(envValue('LOCAI_VAULT_BEHAVE') ? ['--behave', envValue('LOCAI_VAULT_BEHAVE')] : [])] } : {}) })); };
  let oldSince = null, onOld = false, busy = 0;
  /** LocAI Vault can be used now. The one that is running always can. One that is being built again is not started from under its builder;
   *  but if no new one has come within `waitMs` (its build failed, or a pull changed the sources while LocAI runs), the one on disk is
   *  used as it is: it holds the same keys, and his providers must not all stop over it. The new one takes its place as soon as it is
   *  there and no call is under way. */
  async function usable() {
    if (fixture || platform !== 'darwin' || (client && !fresh) || (live?.running?.() && !onOld)) return true;
    const how = (fresh ??= (await import('./tai-native/build.mjs')).freshness)(selfRoot, 'vault');
    if (how === 'fresh') {
      if (onOld && !busy) { const old = live; live = null; onOld = false; void old?.stop().catch(() => {}); }
      oldSince = null; return true;
    }
    if (live?.running?.()) return true;
    oldSince ??= Date.now();
    return how !== 'missing' && Date.now() - oldSince >= waitMs && (onOld = true);
  }
  async function ready(within = waitMs) {
    let ok = await usable();
    for (const until = Date.now() + within; !ok; ok = await usable()) { if (Date.now() >= until) throw refusal('not-built'); await new Promise((r) => setTimeout(r, Math.min(250, within || 250))); }
  }
  /** Every use of LocAI Vault. Which one it is, is read after it is counted: one that is being used is never replaced. */
  const use = async (what, within) => { await ready(within); busy++; try { return await what(await vault()); } finally { busy--; } };

  async function status() {
    try {
      const s = await use((v) => v.status(), 0);
      return { available: true, mode, signingMode: s.signingMode, selfSigned: s.signingMode === 'self-signed', providers: Object.fromEntries(VAULT_PROVIDER_IDS.map((id) => [id, { configured: s.providers?.[id]?.configured === true, last4: s.providers?.[id]?.last4 ?? null }])) };
    } catch (e) { const code = String(e?.code ?? 'error'); return { available: false, mode, signingMode: null, selfSigned: false, code, reason: said(code), providers: {} }; }   // no `configured: false`: it is not known
  }
  const selfTest = () => use(async (v) => {
    const started = Date.now(), before = await v.status();
    const free = VAULT_PROVIDER_IDS.find((id) => before.providers[id]?.configured === false);
    if (!free) return { ok: true, tried: false, signingMode: before.signingMode, ms: Date.now() - started, note: 'Every place has a key of yours, so none was used for the test. LocAI Vault answers.' };
    const made = `made-up-${randomBytes(12).toString('hex')}`;
    try { const kept = await v.set(free, made); if (!kept.configured || kept.last4 !== made.slice(-4)) throw refusal('keychain'); }
    finally { await v.remove(free); }
    return { ok: (await v.status()).providers[free]?.configured === false, tried: true, signingMode: before.signingMode, ms: Date.now() - started };
  });

  /** Why nothing may leave this Mac now, or null. A reader that fails closes. */
  const blocked = async () => { try { return await egress(); } catch { return 'Your cloud settings could not be read, so nothing leaves this Mac.'; } };
  async function proxy(req, res, json, body) {
    const refuse = (code, status, error, requestSent) => { if (!res.headersSent) { res.setHeader(VAULT_HEADER, 'refused'); json(status, { error, code, requestSent }); } else res.destroy(); };   // cut off, never ended as if it were whole
    let why = await blocked();
    if (why) return refuse(ZERO_EGRESS_CODE, 403, zeroEgressLine(why), false);
    const gone = new AbortController();
    res.on('close', () => { if (!res.writableFinished) gone.abort(); });   // Stop in the page ends the call to the provider
    const head = ({ status, headers }) => {
      if (res.headersSent) return;
      res.removeHeader('Content-Type');
      res.statusCode = status;
      for (const [k, v] of Object.entries(headers)) if (!NOT_OURS.has(k)) { try { res.setHeader(k, v); } catch { /* a header Node will not send on */ } }
      res.setHeader(VAULT_HEADER, 'answered'); res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders();
    };
    try {
      const stream = body.stream === true;
      const out = await use(async (v) => ((why = await blocked()) ? null : v.proxy({ provider: body.provider, method: body.method, url: body.url, headers: body.headers ?? {}, body: typeof body.bodyBase64 === 'string' ? Buffer.from(body.bodyBase64, 'base64') : null },
        { signal: gone.signal, ...(stream ? { deadlineMs: STREAM_WITHIN_MS, onHead: head, onData: (piece) => { if (!res.destroyed) res.write(piece); } } : {}) })));
      if (!out) return refuse(ZERO_EGRESS_CODE, 403, zeroEgressLine(why), false);   // asked again: `ready` can have waited, and he may have turned it on
      head(out);
      res.end(stream ? undefined : out.body);
    } catch (e) {
      const code = String(e?.code ?? 'error');
      if (!code.startsWith('cancelled')) log(`[locai-vault] a call was not made or not finished (${code})`);
      if (!res.destroyed) refuse(code, STATUS_OF[code] ?? (Object.hasOwn(VAULT_PROBLEMS, code) ? 422 : 503), said(code), !vaultNeverSent(e));
    }
  }

  async function handle(url, req, json, res) {
    if (!url.pathname.startsWith('/vault/')) return false;
    const op = url.pathname.slice('/vault/'.length), get = req.method === 'GET', g = guardRequest(req, { mutating: !get });
    if (!g.ok) { json(g.code, { error: g.error }); return true; }
    if (get) { if (op === 'status') json(200, await status()); else json(404, { error: 'unknown vault route' }); return true; }
    if (!['set', 'delete', 'proxy', 'self-test'].includes(op)) { json(404, { error: 'unknown vault route' }); return true; }
    const { body, error } = await readBoundedJson(req, op === 'proxy' ? VAULT_MAX_FRAME : 16 * 1024);
    if (error || !body || typeof body !== 'object') { json(error === 'too-large' ? 413 : 400, { error: 'Bad or oversized request.' }); return true; }
    if (op === 'proxy') { await proxy(req, res, json, body); return true; }
    try {
      if (op === 'set') {
        if (vaultMarkOf(body.key)) throw refusal('a-mark');
        const r = await use((v) => v.set(body.provider, body.key));
        json(200, { provider: r.provider, configured: r.configured === true, last4: r.last4 ?? null });
      } else if (op === 'delete') { const r = await use((v) => v.remove(body.provider)); json(200, { provider: r.provider, configured: r.configured === true }); }
      else json(200, await selfTest());
    } catch (e) { const code = String(e?.code ?? 'error'); json(STATUS_OF[code] ?? (Object.hasOwn(VAULT_PROBLEMS, code) || code === 'a-mark' ? 422 : 503), { error: said(code), code }); }
    return true;
  }

  /** For the launcher's own provider calls (a voice session's short-lived key, a voice preview): `fetch`, but one whose credential is a
   *  mark goes through LocAI Vault. Anything else is sent as it is. */
  const wrap = (send) => async (address, init = {}) => {
    const headers = new Headers(init.headers), provider = markedProvider((n) => headers.get(n));
    if (!provider) return send(address, init);
    const open = async () => { const why = await blocked(); if (why) throw Object.assign(new Error(zeroEgressLine(why)), { code: ZERO_EGRESS_CODE, name: 'ZeroEgressBlocked', requestSent: false }); };
    await open();
    let out;
    try {
      out = await use(async (v) => { await open(); return v.proxy({ provider, method: init.method ?? 'GET', url: String(address), headers: Object.fromEntries(headers), body: init.body ?? null }, { signal: init.signal ?? null }); });
    } catch (e) { if (vaultNeverSent(e)) Object.assign(e, { requestSent: false, message: said(e.code) }); throw e; }
    return new Response([204, 205, 304].includes(out.status) ? null : out.body, { status: out.status, headers: out.headers });
  };
  return { handle, status, selfTest, wrap, shutdown() { void live?.stop?.().catch?.(() => {}); } };
}
