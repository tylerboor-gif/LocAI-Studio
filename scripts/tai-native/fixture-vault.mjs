#!/usr/bin/env node
// ── scripts/tai-native/fixture-vault.mjs (v6.8.8.13 session 1, A1) — the stand-in for LocAI Vault.app (tests, and Linux) ──
//
// The same frames over the same pipes (Shared/BrokerCore.swift runPiped) and the same rules, read from vault-rules.mjs (house rule 22:
// it holds no list of its own). Keys are kept in this process's memory only. A call goes out only when `--upstream <loopback
// address>` names a server on this machine to stand in for every provider; without it every call that passes the rules fails as
// `network`, so a test can never reach a provider.
//
//   node fixture-vault.mjs --stdio [--upstream http://127.0.0.1:<port>] [--behave a,b]
//   --behave: bad-token · old-protocol · no-pong · exit-on-set · keychain-refused · ad-hoc
import { VAULT_CHUNK_BYTES, VAULT_MAX_BODY_BYTES, VAULT_MAX_FRAME, VAULT_MAX_REDIRECTS, VAULT_OPERATIONS, VAULT_PROBLEMS, VAULT_PROVIDERS, VAULT_PROVIDER_IDS, vaultAddress, vaultKeyProblem, vaultLast4, vaultProxyRequest, vaultRedactor, vaultRedirectIsGet, vaultRedirectProblem, vaultRequestHeaders, vaultResponseHeaders } from './vault-rules.mjs';
import { vaultFrameReader } from './vault-client.mjs';

const argv = process.argv.slice(2), arg = (k) => { const i = argv.indexOf(k); return i === -1 ? null : argv[i + 1]; };
if (!argv.includes('--stdio')) { process.stderr.write('LocAI Vault is started by the LocAI launcher, not directly.\n'); process.exit(64); }
const behave = new Set(String(arg('--behave') ?? '').split(',').filter(Boolean)), upstream = arg('--upstream');
if (upstream && !/^http:\/\/127\.0\.0\.1:\d+$/.test(upstream)) { process.stderr.write('--upstream takes a loopback address only\n'); process.exit(64); }
const PROTOCOL = behave.has('old-protocol') ? 'locai-broker/0' : 'locai-broker/1';
const keys = new Map(), calls = new Map();
let token = null, welcomed = false;
const send = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);
const problem = (code) => Object.assign(new Error(VAULT_PROBLEMS[code]), { code });
const manifest = () => ({ t: 'capabilities', app: 'vault', modules: [{ id: 'vault', version: '1', operations: [...VAULT_OPERATIONS], providers: [...VAULT_PROVIDER_IDS].sort(), readiness: 'ready', readinessReason: '', permission: 'not-required', osGating: { minimum: '26.0' }, maxBodyBytes: VAULT_MAX_BODY_BYTES, fixture: true }] });

const own = (provider) => { if (typeof provider !== 'string' || !Object.hasOwn(VAULT_PROVIDERS, provider)) throw problem('unknown-provider'); return provider; };
const OPS = {
  status: () => ({ signingMode: behave.has('ad-hoc') ? 'ad-hoc' : 'self-signed', providers: Object.fromEntries(VAULT_PROVIDER_IDS.map(id => [id, { configured: keys.has(id), last4: keys.has(id) ? vaultLast4(keys.get(id)) : null }])), fixture: true }),
  set(a) {
    const p = own(a.provider);
    if (behave.has('exit-on-set')) process.exit(9);
    if (vaultKeyProblem(a.key)) throw problem('invalid-key');
    if (behave.has('keychain-refused')) throw problem('keychain');
    keys.set(p, a.key);
    return { provider: p, configured: true, last4: vaultLast4(a.key), fixture: true };
  },
  delete(a) { const p = own(a.provider); if (behave.has('keychain-refused')) throw problem('keychain'); keys.delete(p); return { provider: p, configured: false, fixture: true }; },
  async proxy(a, call) {
    const plan = vaultProxyRequest(a);
    if (!plan.ok) throw problem(plan.code);
    const key = keys.get(a.provider);
    if (!key) throw problem('no-key');
    const headers = vaultRequestHeaders(a.provider, plan.headers, key).headers;
    let at = plan.url, method = plan.method, body = plan.body, res;
    if (!upstream) throw problem('network');
    for (let hop = 0; ; hop++) {
      const u = new URL(at);
      try { res = await fetch(`${upstream}${u.pathname}${u.search}`, { method, headers: { ...headers, 'x-vault-host': u.host }, body: body ?? undefined, redirect: 'manual', signal: call.ac.signal }); }
      catch { throw call.ac.signal.aborted ? Object.assign(new Error('Cancelled by LocAI.'), { code: 'cancelled' }) : problem('network'); }
      const location = res.headers.get('location');
      if (![301, 302, 303, 307, 308].includes(res.status) || !location) break;
      let next; try { next = new URL(location, at).href; } catch { next = ''; }
      const no = vaultRedirectProblem(a.provider, at, next);
      if (no) throw problem(['host-not-allowed', 'ip-literal'].includes(no) ? 'redirect-to-another-host' : no);
      if (hop >= VAULT_MAX_REDIRECTS) throw problem('network');
      at = vaultAddress(a.provider, next).url;
      if (vaultRedirectIsGet(res.status, method)) { method = 'GET'; body = null; }
    }
    const out = { status: res.status, headers: vaultResponseHeaders(Object.fromEntries(res.headers), key) }, cut = vaultRedactor(key), whole = [];
    if (plan.stream) call.chunk(out);
    let bytes = 0, kept = 0;
    const hand = (safe) => {
      if (!safe.length) return;
      if (!plan.stream) { whole.push(safe); kept += safe.length; if (kept > VAULT_MAX_BODY_BYTES) { call.ac.abort(); throw problem('response-too-large'); } return; }
      for (let i = 0; i < safe.length; i += VAULT_CHUNK_BYTES) call.chunk({ bodyBase64: safe.subarray(i, i + VAULT_CHUNK_BYTES).toString('base64') });
    };
    for await (const piece of res.body ?? []) { bytes += piece.length; hand(cut.feed(Buffer.from(piece))); }
    hand(cut.end());
    return { ...out, bytes, ...(plan.stream ? {} : { bodyBase64: Buffer.concat(whole).toString('base64') }), fixture: true };
  },
};

async function invoke(f) {
  const startedAt = Date.now(), ac = new AbortController();
  const receipt = (resultClass) => ({ callId: f.id, module: f.module, op: f.op, startedAt, endedAt: Date.now(), ms: Date.now() - startedAt, resultClass, app: 'vault', metering: 'not-metered', fixture: true });
  const call = { ac, n: 0, chunk(chunk) { send({ t: 'stream', id: f.id, seq: ++call.n, chunk }); } };
  calls.set(f.id, call);
  try {
    const run = f.module === 'vault' && VAULT_OPERATIONS.includes(f.op) ? OPS[f.op] : null;
    if (!run) throw Object.assign(new Error(f.module === 'vault' ? `vault has no operation ${f.op}.` : `No module ${f.module} in vault.`), { code: f.module === 'vault' ? 'unknown-op' : 'unknown-module' });
    const result = await run(f.args ?? {}, call);
    send({ t: 'result', id: f.id, result, receipt: receipt('ok') });
  } catch (e) { const code = String(e?.code ?? 'error'); send({ t: 'error', id: f.id, code, message: Object.hasOwn(VAULT_PROBLEMS, code) || ['unknown-op', 'unknown-module', 'cancelled'].includes(code) ? e.message : 'LocAI Vault refused that.', receipt: receipt(code === 'cancelled' ? 'cancelled' : code === 'no-key' ? 'unavailable' : code === 'network' || code === 'keychain' ? 'error' : 'refused') }); }
  finally { calls.delete(f.id); }
}

process.stdin.on('data', vaultFrameReader(VAULT_MAX_FRAME, (f) => {
  if (!token) {
    if (f.t !== 'auth' || typeof f.token !== 'string' || f.token.length < 32) process.exit(2);
    token = f.token;
    send({ t: 'hello', protocol: PROTOCOL, app: 'vault', token: behave.has('bad-token') ? 'x'.repeat(token.length) : token, pid: process.pid, build: { id: 'fixture-vault', bundle: 'local.locai.vault' }, os: { version: 'fixture', build: 'FIXTURE' } });
    return;
  }
  if (f.t === 'welcome') { welcomed = true; send(manifest()); return; }
  if (f.t === 'ping') { if (!behave.has('no-pong')) send({ t: 'pong', seq: f.seq ?? 0, inFlight: calls.size, mainLagMs: 0 }); return; }
  if (f.t === 'shutdown') process.exit(0);
  if (f.t === 'cancel') { calls.get(f.id)?.ac.abort(); return; }
  if (f.t === 'invoke' && welcomed) void invoke(f);
}, () => process.exit(4)));
process.stdin.on('end', () => process.exit(0));
