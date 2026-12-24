#!/usr/bin/env node
/**
 * LocAI v6.8.8.13 session 1 (A1) — LocAI Vault, run without a Mac's Keychain and without a provider (`node scripts/tai-native/vault-sim.mjs`).
 *
 *   1. Rules: compiles Vault/VaultRules.swift and VaultNet.swift (Foundation only) with tests/support/vault/rules.swift, gives it every
 *      case below, and compares each answer with vault-rules.mjs's own. Neither side is written down here: they are held to each other,
 *      and the cases that matter most to what they must say (`must`).
 *   2. The program: compiles the shipped BrokerCore, VaultRules, VaultNet and VaultModule into one program with keys in memory
 *      (tests/support/vault/app.swift) and drives it through the launcher's client over its real pipes, against one server on this
 *      machine (tests/support/vault/drive.mjs). The stand-in (fixture-vault.mjs) is driven through the same list.
 *
 * Runs on Linux (LOCAI_SWIFTC names a toolchain; tests/support/vault/Darwin.swift stands in for the Mac's C library) and on the CI
 * Mac, where the app build.mjs has just signed is also started. Not proven here: keeping a key in a real Keychain, which is the
 * Mac check's (native-check.mjs).
 */
import { existsSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { findSwiftc, swiftcMissingReason } from './bargein-sim.mjs';
import { APPS, bundlePath } from './build.mjs';
import * as V from './vault-rules.mjs';

const ROOT = process.cwd();
const O = 'https://api.openai.com', WS = 'https://ws-1.ap-southeast-1.maas.aliyuncs.com';

/** [provider, address, what must come of it: a refusal's code, or 'ok'] */
export const ADDRESS_CASES = [
  ...Object.entries(V.VAULT_PROVIDERS).flatMap(([id, p]) => p.hosts.flatMap(h => [[id, `https://${h}/v1/x?y=1`, 'ok'], [id, `https://${h}`, 'ok'], [id, `https://${h.toUpperCase()}/A`, 'ok'], [id, `https://${h}:443/`, 'ok'], [id, `http://${h}/`, 'https-only'], [id, `https://${h}.evil.example/`, 'host-not-allowed'], [id, `https://x.${h}/`, 'host-not-allowed'], [id, `https://${h}./`, 'host-not-allowed']])),
  ...V.VAULT_ALIBABA_REGIONS.map(r => ['alibaba', `https://My_ws-9.${r}.maas.aliyuncs.com/api/v1/tasks/1`, 'ok']),
  ['alibaba', `${WS}/compatible-mode/v1/chat/completions`, 'ok'], ['alibaba', 'https://ws.us-west-9.maas.aliyuncs.com/', 'host-not-allowed'], ['alibaba', 'https://a.b.us-east-1.maas.aliyuncs.com/', 'host-not-allowed'],
  ['alibaba', 'https://us-east-1.maas.aliyuncs.com/', 'host-not-allowed'], ['alibaba', 'https://-ws.us-east-1.maas.aliyuncs.com/', 'host-not-allowed'], ['alibaba', `https://${'w'.repeat(64)}.us-east-1.maas.aliyuncs.com/`, 'host-not-allowed'], ['alibaba', 'https://w.us-east-1.maas.aliyuncs.com/', 'host-not-allowed'],
  ['alibaba', 'https://ws.us-east-1.maas.aliyuncs.com.evil.example/', 'host-not-allowed'], ['alibaba', 'https://ws.us-east-1.evilmaas.aliyuncs.com/', 'host-not-allowed'], ['alibaba', 'https://.us-east-1.maas.aliyuncs.com/', 'host-not-allowed'], ['alibaba', 'https://dashscope.aliyuncs.com/', 'host-not-allowed'],
  ...[['https://api.x.ai/', 'host-not-allowed'], ['https://management-api.x.ai/', 'host-not-allowed'], ['https://evil.example/', 'host-not-allowed'], ['https://evil.example/api.openai.com', 'host-not-allowed'], ['https://evil.example?x=https://api.openai.com/', 'host-not-allowed'], ['https://api-openai.com/', 'host-not-allowed'], ['https://%61pi.openai.com/', 'host-not-allowed'], ['https://api.openai.com%2eevil.example/', 'host-not-allowed'], ['https://api.openai.com%00.evil.example/', 'host-not-allowed'],
    ['https://user@api.openai.com/', 'credentials-in-url'], ['https://user:pw@api.openai.com/', 'credentials-in-url'], ['https://api.openai.com@evil.example/', 'credentials-in-url'], ['https://@api.openai.com/', 'credentials-in-url'],
    ['https://api.openai.com:80/', 'port-not-allowed'], ['https://api.openai.com:/', 'port-not-allowed'], ['https://api.openai.com:0443/', 'port-not-allowed'], ['https://api.openai.com:443:443/', 'port-not-allowed'], ['https://api.openai.com:4430/', 'port-not-allowed'],
    ['https://127.0.0.1/', 'ip-literal'], ['https://10.0.0.1:443/', 'ip-literal'], ['https://127.1/', 'ip-literal'], ['https://2130706433/', 'ip-literal'], ['https://0x7f000001/', 'ip-literal'], ['https://0x7f.0.0.1/', 'ip-literal'], ['https://127.0.0.1./', 'ip-literal'], ['https://[::1]/', 'ip-literal'], ['https://[::ffff:127.0.0.1]:443/', 'ip-literal'], ['https://[::1]x/', 'invalid-url'], ['https://[::1/', 'invalid-url'],
    ['https://localhost/', 'host-not-allowed'], ['ftp://api.openai.com/', 'https-only'], ['file:///etc/passwd', 'https-only'], ['javascript:alert(1)', 'invalid-url'], ['data:text/plain,x', 'invalid-url'], ['//api.openai.com/', 'invalid-url'], ['/v1/models', 'invalid-url'], ['api.openai.com/v1', 'invalid-url'], ['', 'invalid-url'], ['https://', 'invalid-url'], ['https:///v1', 'invalid-url'], ['https:/api.openai.com/', 'invalid-url'], ['://api.openai.com/', 'invalid-url'], ['1https://api.openai.com/', 'invalid-url'],
    [' https://api.openai.com/', 'invalid-url'], ['https://api.openai.com/a b', 'invalid-url'], ['https://api.openai.com/\n', 'invalid-url'], ['https://api.openai.com/\r\nHost: evil', 'invalid-url'], ['https://api.openai.com\\@evil.example/', 'invalid-url'], ['https://api.openai.com/\\..', 'invalid-url'], ['https://api.openai.com/#x', 'invalid-url'], ['https://api.openai.com#@evil.example/', 'invalid-url'], ['https://api.ópenai.com/', 'invalid-url'], ['https://api.openai.com/ü', 'invalid-url'], ['https://api.openai.com/\t', 'invalid-url'],
    ['HTTPS://API.OPENAI.COM/V1', 'ok'], [`${O}?x=1`, 'ok'], [`${O}/v1/@me:x?y=a@b:c`, 'ok'], [`${O}//double//slash`, 'ok'], [`${O}/v1/../v2`, 'ok'], [`${O}/v1?monkey=1&keys=2&x=key`, 'ok'], [`${O}/${'a'.repeat(8192 - O.length - 1)}`, 'ok'], [`${O}/${'a'.repeat(8192 - O.length)}`, 'invalid-url'],
    [`${O}/v1?key=abc`, 'credentials-in-url'], [`${O}/v1?a=1&KEY=abc`, 'credentials-in-url'], [`${O}/v1?access_token=abc`, 'credentials-in-url'], [`${O}/v1?api_key`, 'credentials-in-url']].map(([u, must]) => ['openai', u, must]),
  // v6.8.8.13 s3: xAI's two keys and their two hosts never cross
  ['xai-mgmt', 'https://management-api.x.ai/auth/teams/t/prepaid/balance', 'ok'], ['xai-mgmt', 'https://api.x.ai/v1/responses', 'host-not-allowed'], ['xai', 'https://management-api.x.ai/auth/teams/t/prepaid/balance', 'host-not-allowed'], ['xai-mgmt', 'https://x.ai/', 'host-not-allowed'], ['xai_mgmt', 'https://management-api.x.ai/', 'unknown-provider'],
  ['nobody', `${O}/`, 'unknown-provider'], ['', `${O}/`, 'unknown-provider'], ['constructor', `${O}/`, 'unknown-provider'], ['OpenAI', `${O}/`, 'unknown-provider'],
];
export const REDIRECT_CASES = [
  ['openai', `${O}/a`, `${O}/b`, null], ['openai', `${O}/a`, 'https://API.OPENAI.com/b', null], ['openai', `${O}/a`, 'https://api.x.ai/b', 'host-not-allowed'], ['openai', `${O}/a`, 'http://api.openai.com/a', 'https-only'], ['openai', `${O}/a`, `${O}:444/a`, 'port-not-allowed'], ['openai', `${O}/a`, 'https://127.0.0.1/', 'ip-literal'], ['openai', `${O}/a`, '', 'invalid-url'],
  ['xai', 'https://api.x.ai/a', 'https://management-api.x.ai/a', 'host-not-allowed'], ['xai-mgmt', 'https://management-api.x.ai/a', 'https://api.x.ai/a', 'host-not-allowed'],
  ['kimi', 'https://api.moonshot.ai/a', 'https://api.moonshot.cn/a', 'redirect-to-another-host'], ['zai', 'https://api.z.ai/a', 'https://open.bigmodel.cn/a', 'redirect-to-another-host'], ['alibaba', `${WS}/a`, 'https://ws-2.ap-southeast-1.maas.aliyuncs.com/a', 'redirect-to-another-host'], ['alibaba', `${WS}/a`, `${WS}/b`, null],
];
const TARGET_CASES = [[`${O}/a/b?c=1`, `${O}/z`], [`${O}/a/b?c=1`, '/z?y=1'], [`${O}/a/b?c=1`, 'z'], [`${O}/a/b?c=1`, '?d=2'], [`${O}/a/b`, '//evil.example/x'], [`${O}`, 'z'], [`${O}?q`, '?d'], [`${O}/a`, ''], [`${O}/a`, 'javascript:alert(1)'], [`${O}/a`, ' /spaced ']];
const HEADER_CASES = [
  ...V.VAULT_PROVIDER_IDS.map(id => [id, { 'Content-Type': 'application/json', AUTHORIZATION: 'Bearer theirs', 'X-Api-Key': 'theirs', 'x-goog-api-key': 'theirs', 'api-key': 'theirs', 'Proxy-Authorization': 'theirs', cookie: 'theirs', Host: 'evil.example', 'Content-Length': '1', 'Transfer-Encoding': 'chunked', Origin: 'http://localhost', Referer: 'http://localhost/x', 'anthropic-version': '2023-06-01' }, 'made-up-key-000001']),
  ['openai', null, 'k'.repeat(20)], ['openai', {}, 'k'.repeat(20)], ['openai', { a: '1', A: '2' }, 'k'.repeat(20)], ['openai', { 'bad name': 'x' }, 'k'], ['openai', { 'x\r\nauthorization': 'x' }, 'k'], ['openai', { x: 'a\r\nauthorization: b' }, 'k'], ['openai', { x: 'tab\tok' }, 'k'], ['openai', { x: 'ü' }, 'k'], ['openai', { x: 5 }, 'k'], ['openai', ['x'], 'k'], ['openai', 'x', 'k'], ['openai', { '': 'x' }, 'k'],
  ['openai', { x: 'v'.repeat(8192) }, 'k'], ['openai', { x: 'v'.repeat(8193) }, 'k'], ['openai', Object.fromEntries(Array.from({ length: 64 }, (_, i) => [`x-${i}`, '1'])), 'k'], ['openai', Object.fromEntries(Array.from({ length: 65 }, (_, i) => [`x-${i}`, '1'])), 'k'], ['nobody', {}, 'k'],
];
const ANSWER_CASES = [[{ 'Content-Type': 'text/plain', 'Set-Cookie': 'a=b', 'Content-Encoding': 'gzip', 'Content-Length': '9', Authorization: 'x', 'X-Echo': 'you sent made-up-key-000001, made-up-key-000001', 'X-Request-Id': 'r' }, 'made-up-key-000001'], [{}, 'made-up-key-000001']];
const KEY_CASES = [['made-up-key-000001'], ['12345678'], ['1234567'], ['fifteen-chars-x'], ['sixteen-chars-xy'], ['x'.repeat(512)], ['x'.repeat(513)], ['has space in it'], ['line\nbreak-here'], ['tab\there-there'], ['ünicode-key-here'], [''], [null], [12345678], [{ a: 1 }]];
const K = 'sk-sk-made-up-sk';   // its own beginning comes again inside it: the hardest case for a key that arrives in pieces
const REDACT_CASES = [[K, ['nothing here']], [K, [`a ${K} b ${K}${K}`]], ...Array.from({ length: K.length + 1 }, (_, i) => [K, [`x${K.slice(0, i)}`, `${K.slice(i)}y`]]), [K, [...`s sk- sk-sk-m ${K.slice(0, -1)} sk-${K} end sk-sk`]], [K, ['', K.slice(0, 5), '', K.slice(5), '']], [K, [K.slice(0, 9)]], [K, ['üü ', K, ' üü']]];
const PROXY_CASES = [
  { provider: 'openai', url: `${O}/v1` }, { provider: 'openai', url: `${O}/v1`, method: 'POST', bodyBase64: 'aGk=', stream: true, headers: { a: 'b' } }, { provider: 'openai', url: `${O}/v1`, method: 'POST', bodyBase64: '' }, { provider: 'openai', url: `${O}/v1`, method: 'post' }, { provider: 'openai', url: `${O}/v1`, method: 'CONNECT' }, { provider: 'openai', url: `${O}/v1`, method: 'TRACE' }, { provider: 'openai', url: `${O}/v1`, method: null }, { provider: 'openai', url: `${O}/v1`, method: 5 },
  { provider: 'openai', url: `${O}/v1`, bodyBase64: 'aGk=' }, { provider: 'openai', url: `${O}/v1`, method: 'PUT', bodyBase64: 'not base64' }, { provider: 'openai', url: `${O}/v1`, method: 'PUT', bodyBase64: 'aGk' }, { provider: 'openai', url: `${O}/v1`, method: 'PUT', bodyBase64: 7 }, { provider: 'openai', url: `${O}/v1`, method: 'PUT', bodyBase64: null }, { provider: 'openai', url: `${O}/v1`, stream: 'yes' }, { provider: 'openai', url: `${O}/v1`, headers: { 'bad name': 'x' } },
  { url: `${O}/v1` }, { provider: 'openai' }, { provider: 'openai', url: 5 }, { provider: ['openai'], url: `${O}/v1` }, {},
];

const orNull = (v) => v ?? null;
/** vault-rules.mjs's own answers, in the shape tests/support/vault/rules.swift prints. */
function jsAnswers() {
  const said = (r, ok) => (r.ok ? ok(r) : { code: r.code });
  return {
    facts: { providers: Object.fromEntries(Object.entries(V.VAULT_PROVIDERS).map(([id, p]) => [id, { hosts: [...p.hosts], header: p.header, scheme: p.scheme }])), regions: [...V.VAULT_ALIBABA_REGIONS].sort(), workspace: V.VAULT_WORKSPACE_RE.source, service: V.vaultService('xai'), account: V.VAULT_ACCOUNT, methods: [...V.VAULT_METHODS].sort(),
      maxUrl: V.VAULT_MAX_URL_CHARS, maxHeaders: V.VAULT_MAX_HEADERS, maxHeader: V.VAULT_MAX_HEADER_CHARS, maxBody: V.VAULT_MAX_BODY_BYTES, maxFrame: V.VAULT_MAX_FRAME, chunk: V.VAULT_CHUNK_BYTES, redacted: V.VAULT_REDACTED, redirects: V.VAULT_MAX_REDIRECTS, problems: { ...V.VAULT_PROBLEMS } },
    address: ADDRESS_CASES.map(([p, u]) => said(V.vaultAddress(p, u), r => ({ host: r.host, url: r.url }))),
    redirect: REDIRECT_CASES.map(([p, a, b]) => orNull(V.vaultRedirectProblem(p, a, b))),
    get: ['GET', 'HEAD', 'POST', 'PUT', 'DELETE'].flatMap(m => [301, 302, 303, 307, 308].map(s => V.vaultRedirectIsGet(s, m))),
    headers: HEADER_CASES.map(([p, h, k]) => said(V.vaultRequestHeaders(p, h, k), r => r.headers)),
    answer: ANSWER_CASES.map(([h, k]) => V.vaultResponseHeaders(h, k)),
    key: KEY_CASES.map(([k]) => [orNull(V.vaultKeyProblem(k)), V.vaultLast4(k)]),
    redact: REDACT_CASES.map(([k, pieces]) => { const r = V.vaultRedactor(k); return Buffer.concat([...pieces.map(p => r.feed(Buffer.from(p))), r.end()]).toString(); }),
    proxy: PROXY_CASES.map(a => said(V.vaultProxyRequest(a), r => ({ url: r.url, host: r.host, method: r.method, body: r.body ? r.body.length : -1, stream: r.stream }))),
  };
}
const row = (scenario, problems) => ({ scenario, correct: problems.length === 0, ...(problems.length ? { why: problems.slice(0, 4).join(' | ').slice(0, 600), wrong: problems.length } : {}) });
/** One row a group: every case the same on both sides, and what must be so is so. */
export function compareRules(swift, js = jsAnswers()) {
  const diff = (name, cases) => js[name].flatMap((want, i) => (isDeepStrictEqual(swift[name]?.[i], want) ? [] : [`${JSON.stringify(cases?.[i] ?? i).slice(0, 120)}: Swift ${JSON.stringify(swift[name]?.[i])?.slice(0, 120)}, JS ${JSON.stringify(want).slice(0, 120)}`]));
  const code = (a) => a.code ?? 'ok';
  return [
    row('R1-the-same-lists-bounds-and-words', Object.keys(js.facts).filter(k => !isDeepStrictEqual(swift.facts?.[k], js.facts[k]))),
    row('R2-every-address-read-the-same-and-as-it-must-be', [...diff('address', ADDRESS_CASES), ...ADDRESS_CASES.flatMap(([p, u, must], i) => (code(js.address[i]) === must ? [] : [`${p} ${u.slice(0, 80)}: ${code(js.address[i])}, must be ${must}`]))]),
    row('R3-a-redirect-stays-on-its-host', [...diff('redirect', REDIRECT_CASES), ...diff('get'), ...REDIRECT_CASES.flatMap(([, a, b, must], i) => (js.redirect[i] === must ? [] : [`${a} to ${b}: ${js.redirect[i]}, must be ${must}`]))]),
    row('R4-headers-only-the-providers-own-credential', [...diff('headers', HEADER_CASES), ...js.headers.flatMap((h, i) => (JSON.stringify(h).includes('theirs') ? [`case ${i} kept a caller's credential`] : []))]),
    row('R5-an-answers-headers-without-the-key', [...diff('answer', ANSWER_CASES), ...js.answer.flatMap((h, i) => (JSON.stringify(h).includes('made-up-key') ? [`case ${i} kept the key`] : []))]),
    row('R6-which-keys-are-kept-and-what-is-told-of-them', diff('key', KEY_CASES)),
    row('R7-a-key-in-pieces-is-cut-out', [...diff('redact', REDACT_CASES), ...js.redact.flatMap((t, i) => (t.includes(K) ? [`case ${i} let the key through`] : t.replaceAll(V.VAULT_REDACTED, K) === REDACT_CASES[i][1].join('') ? [] : [`case ${i} changed other words`]))]),
    row('R8-a-whole-call-checked-before-a-key-is-read', diff('proxy', PROXY_CASES)),
    row('R9-where-a-location-points', TARGET_CASES.flatMap(([from, to], i) => { let want = ''; try { want = to.trim() ? new URL(to, from).href : ''; } catch { want = ''; } const got = swift.target?.[i]; let same = got === want; try { same ||= new URL(got).href === want; } catch { /* not an address */ } return same ? [] : [`${from} and ${to}: ${got}, must be ${want}`]; })),
  ];
}

export function runVaultSim({ root = ROOT, env = process.env } = {}) {
  const tool = findSwiftc(env);
  if (!tool) return { ran: false, reason: swiftcMissingReason(env) };
  const dir = mkdtempSync(join(tmpdir(), 'locai-vault-')), here = (f) => join(root, f), swift = (args) => spawnSync(tool.swiftc, ['-swift-version', '5', ...args], { cwd: dir, encoding: 'utf8', timeout: 170000, maxBuffer: 8 << 20 });
  const failed = (what, r) => ({ ran: false, compiled: what !== 'compile', reason: what === 'compile' ? 'Swift compile failed' : `simulation exited ${r.status}`, compiler: tool.version, output: `${r.stdout}${r.stderr}`.slice(-4000) });
  try {
    const native = ['Vault/VaultRules.swift', 'Vault/VaultNet.swift'].map(f => here(`scripts/tai-native/${f}`));
    writeFileSync(join(dir, 'main.swift'), readFileSync(here('tests/support/vault/rules.swift'), 'utf8'));
    const c1 = swift(['-D', 'VAULT_SIM', '-module-name', 'VaultRulesSim', '-o', 'rules', 'main.swift', ...native]);
    if (c1.status !== 0) return failed('compile', c1);
    const r1 = spawnSync(join(dir, 'rules'), [], { input: JSON.stringify({ address: ADDRESS_CASES, redirect: REDIRECT_CASES, target: TARGET_CASES, headers: HEADER_CASES, answer: ANSWER_CASES, key: KEY_CASES, redact: REDACT_CASES, proxy: PROXY_CASES.map(a => [a]) }), encoding: 'utf8', timeout: 60000, maxBuffer: 8 << 20 });
    if (r1.status !== 0) return failed('run', r1);
    const rows = compareRules(JSON.parse(r1.stdout));
    const linux = process.platform === 'linux';
    if (linux) {
      const shim = swift(['-parse-as-library', '-emit-module', '-emit-object', '-module-name', 'Darwin', '-o', 'Darwin.o', '-emit-module-path', 'Darwin.swiftmodule', here('tests/support/vault/Darwin.swift')]);
      if (shim.status !== 0) return failed('compile', shim);
    }
    writeFileSync(join(dir, 'main.swift'), readFileSync(here('tests/support/vault/app.swift'), 'utf8'));
    const c2 = swift(['-D', 'VAULT_SIM', ...(linux ? ['-I', '.', 'Darwin.o'] : []), '-module-name', 'VaultSim', '-o', 'vault', 'main.swift', here('scripts/tai-native/Shared/BrokerCore.swift'), ...native, here('scripts/tai-native/Vault/VaultModule.swift')]);
    if (c2.status !== 0) return failed('compile', c2);
    // 3. On a Mac where build.mjs has built it: the signed app itself (it starts, and says how it is signed; no key, no call).
    const built = join(bundlePath(root, 'vault'), 'Contents', 'MacOS', APPS.vault.exe), signed = process.platform === 'darwin' && existsSync(built);
    for (const args of [['app', join(dir, 'vault')], ['fixture'], ...(signed ? [['signed', built]] : [])]) {
      const r = spawnSync(process.execPath, [here('tests/support/vault/drive.mjs'), ...args], { cwd: root, encoding: 'utf8', timeout: 90000, maxBuffer: 8 << 20 });
      if (r.status !== 0) return failed('run', r);
      rows.push(...JSON.parse(r.stdout));
    }
    return { ran: true, compiler: tool.version, rows };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
if (/vault-sim\.mjs$/.test(process.argv[1] ?? '')) {
  const out = runVaultSim();
  if (!out.ran) { console.log(`NOT RUN — ${out.reason}${out.output ? `\n${out.output}` : ''}`); process.exit(1); }
  for (const r of out.rows) console.log(`${String(r.scenario).padEnd(72)} ${r.correct ? 'correct' : `WRONG ${r.why ?? ''}`}`);
  process.exit(out.rows.every(r => r.correct) ? 0 : 1);
}
