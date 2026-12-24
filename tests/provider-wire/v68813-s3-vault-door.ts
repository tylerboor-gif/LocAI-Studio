// v6.8.8.13 session 3, Gate B2 (wire): the page's side of LocAI Vault (utils/vaultClient.ts).
// REAL: vaultFetch, providerAddress, loadVault, vaultSave/Remove, Zero-egress's setting and door rules; vite.config.ts's proxy table is read
// from the file and vault-rules.mjs's hosts are imported. STAND-IN: `send` (the launcher) is a function here. Made-up keys, no network, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { installVaultDoor, startVault, subscribeVault, vaultInUse, loadVault, providerAddress, PROVIDER_PATHS, resetVaultForTests, vaultFetch, vaultKeyFor, vaultRemove, vaultSave, vaultState, VaultRefused, VAULT_IDS } from '../../src/utils/vaultClient';
import { inKeychain } from '../../src/utils/providerSignOut';
import { createBatch } from '../../src/utils/batchLifecycle';
import { ensureLedgerLoaded } from '../../src/utils/ledger';
import { ZeroEgressBlocked } from '../../src/utils/egressDoor';
import { saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { vaultHostAllowed } from '../../scripts/tai-native/vault-rules.mjs';
import { vaultMark } from '../../scripts/tai-native/vault-mark.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};

(globalThis as { location?: unknown }).location = { href: 'http://localhost:5173/' };
const C = { claim: undefined as never, evidence: ['wire-request', 'production-behavior'] as ['wire-request', 'production-behavior'] };
const HELD = 'locai:vault:held:v1';

type Sent = { url: string; init?: RequestInit; body: any };
function launcher(reply: (s: Sent) => Response | Promise<Response> = () => answered('ok')) {
  const sent: Sent[] = [], args: unknown[][] = [];
  const send = (async (...a: [RequestInfo | URL, RequestInit?]) => {
    args.push(a);
    const s: Sent = { url: String(a[0] instanceof Request ? a[0].url : a[0]), init: a[1], body: typeof a[1]?.body === 'string' && a[1].body.startsWith('{') ? JSON.parse(a[1].body) : undefined };
    sent.push(s); return reply(s);
  }) as typeof fetch;
  return { send, sent, args };
}
const answered = (body: string, o: { status?: number; type?: string } = {}) => new Response(body, { status: o.status ?? 200, headers: { 'content-type': o.type ?? 'text/plain', 'X-LocAI-Vault': 'answered' } });
/* The launcher's refusal, with its own word on whether the call can have reached the provider (locai-vault-service.mjs). */
const refused = (code: string, status = 422, error = `refused: ${code}`, requestSent: boolean | undefined = false) => new Response(JSON.stringify({ error, code, requestSent }), { status, headers: { 'content-type': 'application/json', 'X-LocAI-Vault': 'refused' } });
const bytesOf = (s: Sent) => new Uint8Array(Buffer.from(s.body.bodyBase64 ?? '', 'base64'));
const bearer = (id: Parameters<typeof vaultMark>[0]) => ({ Authorization: `Bearer ${vaultMark(id)}` });
const status = (held: Record<string, string | null>, o: Record<string, unknown> = {}) => new Response(JSON.stringify({ available: true, signingMode: 'self-signed', selfSigned: true,
  providers: Object.fromEntries(VAULT_IDS.map(id => [id, { configured: id in held, last4: held[id] ?? null }])), ...o }), { headers: { 'content-type': 'application/json' } });
const fails = async (p: Promise<unknown>) => { try { await p; } catch (e) { return e as VaultRefused; } return assert.fail('it must not succeed'); };

await provesAsync({ ...C, id: 'v68813.s3.vault_door_paths_are_vites', sourceRef: 'vaultClient PROVIDER_PATHS vs vite.config.ts PROXY_TABLE' }, async () => {
  const vite = readFileSync('vite.config.ts', 'utf8'), table = vite.slice(vite.indexOf('const PROXY_TABLE'));
  const entries = new Map<string, { target: string; stripped: boolean }>();
  for (const m of table.matchAll(/^ {6}'(\/[\w-]+)': \{\n {8}target: '([^']+)',\n( {8}rewrite:)?/gm)) entries.set(m[1]!, { target: m[2]!, stripped: !!m[3] });
  const keyless = ['/launcher', '/imgen', '/forge', '/comfy', '/alibaba-cdn', '/alibaba-cdn-cn', '/zai-cdn', '/xai-cdn'];
  assert.deepEqual([...entries.keys()].filter(p => !keyless.includes(p)).sort(), PROVIDER_PATHS.map(p => p.path).sort(), 'every provider path of the table, and no other');
  for (const p of PROVIDER_PATHS) {
    const e = entries.get(p.path)!;
    assert.equal(p.origin, e.target, p.path);
    assert.equal(!p.keep, e.stripped, `${p.path}: the prefix is stripped by both or neither`);
    assert.ok(vaultHostAllowed(p.provider, new URL(p.origin).hostname), `${p.provider} may go to ${p.origin}`);
    assert.equal(providerAddress(`${p.path}/v1/x?a=1#f`), `${p.origin}${p.keep ? p.path : ''}/v1/x?a=1`);
  }
  assert.equal(providerAddress('/alibaba-api/ap-southeast-1/ws-1/compatible-mode/v1/chat/completions?x=1'), 'https://ws-1.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/chat/completions?x=1');
  assert.ok(vaultHostAllowed('alibaba', 'ws-1.ap-southeast-1.maas.aliyuncs.com'));
  assert.equal(providerAddress('https://api.openai.com/v1/models#x'), 'https://api.openai.com/v1/models');
  for (const no of ['http://api.openai.com/v1/models', '/launcher/tai/x', '/forge/x', '/openaix/y', 'http://[']) assert.equal(providerAddress(no), null, no);
});

await provesAsync({ ...C, id: 'v68813.s3.vault_door_passes_everything_else_untouched', sourceRef: 'vaultFetch markedProvider' }, async () => {
  const l = launcher(() => new Response('direct'));
  const cases: [RequestInfo | URL, RequestInit | undefined][] = [
    ['/openai/v1/models', { headers: { Authorization: 'Bearer made-up-real-key' } }], ['/v1/models', undefined], [new URL('https://api.x.ai/v1/models'), { method: 'POST', body: 'x' }],
    [new Request('https://api.anthropic.com/v1/messages', { headers: { 'x-api-key': 'made-up' } }), undefined], ['/openai/v1/x', { headers: { 'x-note': vaultMark('openai') } }],
  ];
  for (const [input, init] of cases) {
    assert.equal(await (await vaultFetch(input, init, l.send)).text(), 'direct');
    const a = l.args.at(-1)!; assert.equal(a[0], input); assert.equal(a[1], init);
  }
  assert.ok(!l.sent.some(s => s.url.startsWith('/launcher/vault')));
});

await provesAsync({ ...C, id: 'v68813.s3.vault_door_bodies_arrive_byte_for_byte', sourceRef: 'vaultFetch new Request().arrayBuffer -> bodyBase64' }, async () => {
  const l = launcher();
  const json = JSON.stringify({ text: 'héllo \u2028 end' });
  await vaultFetch('/anthropic/v1/messages', { method: 'POST', headers: { 'x-api-key': vaultMark('anthropic'), 'content-type': 'application/json', 'anthropic-version': '2023-06-01' }, body: json }, l.send);
  let s = l.sent.at(-1)!;
  assert.equal(s.url, '/launcher/vault/proxy'); assert.equal(s.init!.method, 'POST');
  assert.equal(new Headers(s.init!.headers).get('X-LocAI-Client'), 'locai-app');
  assert.deepEqual([s.body.provider, s.body.method, s.body.url, s.body.stream], ['anthropic', 'POST', 'https://api.anthropic.com/v1/messages', true]);
  assert.equal(Buffer.from(bytesOf(s)).toString('utf8'), json);
  assert.equal(s.body.headers['anthropic-version'], '2023-06-01'); assert.equal(s.body.headers['content-type'], 'application/json');

  const binary = new Uint8Array(100_000).map((_, i) => (i * 31) & 0xff);
  await vaultFetch('/openai/v1/files', { method: 'POST', headers: bearer('openai'), body: binary }, l.send);
  assert.deepEqual(bytesOf(l.sent.at(-1)!), binary);
  await vaultFetch('/openai/v1/files', { method: 'POST', headers: bearer('openai'), body: new Blob([binary.subarray(0, 1000)], { type: 'audio/wav' }) }, l.send);
  assert.deepEqual(bytesOf(l.sent.at(-1)!), binary.subarray(0, 1000)); assert.equal(l.sent.at(-1)!.body.headers['content-type'], 'audio/wav');

  const form = new FormData(); form.set('model', 'm'); form.set('file', new File([binary.subarray(0, 5000)], 'a.bin', { type: 'application/octet-stream' }));
  await vaultFetch('/openai/v1/audio/transcriptions', { method: 'POST', headers: bearer('openai'), body: form }, l.send);
  s = l.sent.at(-1)!;
  const type = s.body.headers['content-type'] as string;
  assert.match(type, /^multipart\/form-data; boundary=/);
  const back = await new Response(bytesOf(s), { headers: { 'content-type': type } }).formData();
  assert.equal(back.get('model'), 'm'); assert.deepEqual(new Uint8Array(await (back.get('file') as File).arrayBuffer()), binary.subarray(0, 5000));

  await vaultFetch(new Request('https://generativelanguage.googleapis.com/v1beta/models/x:generateContent', { method: 'POST', headers: { 'x-goog-api-key': vaultMark('gemini') }, body: '{"q":1}' }), undefined, l.send);
  s = l.sent.at(-1)!;
  assert.deepEqual([s.body.provider, s.body.method, Buffer.from(bytesOf(s)).toString()], ['gemini', 'POST', '{"q":1}']);
  await vaultFetch('/v1/models', { headers: bearer('xai') }, l.send);
  s = l.sent.at(-1)!;
  assert.deepEqual([s.body.method, s.body.url, 'bodyBase64' in s.body], ['GET', 'https://api.x.ai/v1/models', false]);
  await fails(vaultFetch('http://api.openai.com/v1/x', { headers: bearer('openai') }, l.send)).then(e => assert.deepEqual([e.code, e.requestSent], ['host-not-allowed', false]));
});

await provesAsync({ ...C, id: 'v68813.s3.vault_door_zero_egress_and_abort', sourceRef: 'vaultFetch refuseEgress, aborted' }, async () => {
  const l = launcher();
  saveCloudPrefs({ zeroEgress: true });
  try {
    for (const address of ['/openai/v1/responses', 'https://api.openai.com/v1/responses', '/alibaba-api/us-east-1/ws1/compatible-mode/v1/x', '/v1/models']) {
      await assert.rejects(vaultFetch(address, { headers: bearer('openai') }, l.send), ZeroEgressBlocked, address);
    }
    assert.equal(l.sent.length, 0, 'the launcher was not asked');
  } finally { saveCloudPrefs({ zeroEgress: false }); }
  const already = new AbortController(); already.abort();
  assert.equal((await fails(vaultFetch('/openai/v1/x', { headers: bearer('openai'), signal: already.signal }, l.send))).name, 'AbortError');
  assert.equal(l.sent.length, 0);
  const during = new AbortController();
  let gotSignal: AbortSignal | undefined;
  const hanging = launcher(s => new Promise<Response>((_r, reject) => { gotSignal = s.init!.signal!; gotSignal.addEventListener('abort', () => reject(new DOMException('x', 'AbortError'))); during.abort(); }));
  assert.equal((await fails(vaultFetch('/openai/v1/x', { headers: bearer('openai'), signal: during.signal }, hanging.send))).name, 'AbortError');
  assert.equal(gotSignal, during.signal, 'Stop reaches the call to the launcher, which ends it at the provider');
});

await provesAsync({ ...C, id: 'v68813.s3.vault_door_refusals_say_whether_it_left', sourceRef: 'vaultFetch VaultRefused requestSent' }, async () => {
  const call = (reply: (s: Sent) => Response | Promise<Response>) => { const l = launcher(reply); return fails(vaultFetch('/openai/v1/x', { headers: bearer('openai') }, l.send)).then(e => ({ e, sent: l.sent })); };
  for (const code of ['no-key', 'keychain', 'not-built', 'unsupported-platform', 'host-not-allowed', 'body-too-large', 'invalid-headers', 'unknown-provider']) {
    const { e } = await call(() => refused(code));
    assert.ok(e instanceof VaultRefused); assert.deepEqual([e.code, e.requestSent, e.message], [code, false, `refused: ${code}`], code);
  }
  for (const code of ['network', 'deadline', 'response-too-large', 'redirect-to-another-host', 'broker-exited', 'silent']) {
    const { e } = await call(() => refused(code, 502, undefined, true));
    assert.equal(e.requestSent, undefined, `${code} may have reached the provider`);
  }
  /* Vite's own 502 when the launcher stopped: an empty, unmarked answer. That is not the launcher saying no. */
  const gone = await call(() => new Response('', { status: 502 }));
  assert.deepEqual([gone.e.code, gone.e.requestSent], ['http-502', undefined]);
  assert.match(gone.e.message, /launcher stopped before it answered \(502\)/);
  /* The launcher's guard refuses before anything is sent: JSON, a 4xx, no code. A 5xx with no code says nothing. */
  const guard = await call(() => new Response('{"error":"Missing LocAI client header."}', { status: 403, headers: { 'content-type': 'application/json' } }));
  assert.deepEqual([guard.e.code, guard.e.requestSent, guard.e.message], ['http-403', false, 'Missing LocAI client header.']);
  assert.equal((await call(() => new Response('{"error":"x"}', { status: 500 }))).e.requestSent, undefined);
  assert.equal((await call(() => new Response('{"error":"x","code":"something-new"}', { status: 422 }))).e.requestSent, undefined, 'a code with no word on it is not a no');
  const dropped = await call(() => { throw new TypeError('fetch failed'); });
  assert.equal(dropped.e.code, 'offline'); assert.match(dropped.e.message, /launcher is not answering/);
  assert.equal(dropped.e.requestSent, undefined, 'a connection that broke is not proof nothing left');
  await assert.rejects(vaultFetch('/openai/v1/x', { headers: bearer('openai') }, launcher(() => refused('ZERO_EGRESS', 403, 'Zero-egress is on.')).send), (e: Error) => e instanceof ZeroEgressBlocked && e.message === 'Zero-egress is on.');
  const real = globalThis.fetch, asked: string[] = [];   // the re-read goes by the page's own fetch
  globalThis.fetch = (async (u: RequestInfo | URL) => { asked.push(String(u)); return status({}); }) as typeof fetch;
  try {
    await call(() => refused('no-key', 404));
    assert.ok(asked.includes('/launcher/vault/status'), 'a key gone from the Keychain is read again');
  } finally { globalThis.fetch = real; }
  /* The provider's own refusal is the answer, not an error of ours. */
  const r = await vaultFetch('/openai/v1/x', { headers: bearer('openai') }, launcher(() => answered('{"error":"slow"}', { status: 429, type: 'application/json' })).send);
  assert.deepEqual([r.status, await r.json()], [429, { error: 'slow' }]);
});

await provesAsync({ ...C, id: 'v68813.s3.vault_door_alibaba_results_are_registered_first', sourceRef: 'vaultClient allowResults -> /provider-asset/observe' }, async () => {
  const payload = { output: { results: [{ url: 'https://results.example/a.png' }], video_url: 'https://results.example/b.mp4' } };
  let release!: () => void; const gate = new Promise<void>(r => { release = r; });
  const l = launcher(async s => { if (s.url === '/provider-asset/observe') { await gate; return new Response('{}'); } return answered(JSON.stringify(payload), { type: 'application/json' }); });
  let done = false;
  const out = vaultFetch('/alibaba-api/us-east-1/ws1/api/v1/tasks/t1', { headers: bearer('alibaba') }, l.send).then(r => { done = true; return r; });
  while (l.sent.length < 2) await new Promise(r => setImmediate(r));
  for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r));
  assert.equal(done, false, 'the answer is not handed on before the addresses are registered');
  assert.deepEqual(l.sent[1]!.body, { urls: ['https://results.example/b.mp4', 'https://results.example/a.png'] });
  release();
  assert.deepEqual(await (await out).json(), payload, 'and its body is still readable');
  const other = launcher(() => answered(JSON.stringify(payload), { type: 'application/json' }));
  await vaultFetch('/openai/v1/x', { headers: bearer('openai') }, other.send);
  await vaultFetch('/alibaba-api/us-east-1/ws1/compatible-mode/v1/x', { headers: bearer('alibaba') }, launcher(() => answered('data: 1\n\n', { type: 'text/event-stream' })).send);
  assert.equal(other.sent.length, 1, 'only Alibaba’s answers name files to fetch');
});

await provesAsync({ ...C, id: 'v68813.s3.vault_held_is_remembered_and_silence_keeps_it', sourceRef: 'vaultClient loadVault, remembered' }, async () => {
  localStorage.clear(); resetVaultForTests();
  await loadVault(launcher(() => status({ openai: 'abcd', kimi: null })).send);
  assert.deepEqual(vaultState().held, { openai: { last4: 'abcd' }, kimi: { last4: null } });
  assert.equal(vaultKeyFor('openai'), vaultMark('openai'));
  assert.deepEqual(JSON.parse(localStorage.getItem(HELD)!), vaultState().held, 'a yes and four characters, nothing more');
  resetVaultForTests();
  assert.deepEqual([vaultState().held, vaultState().read, vaultState().available], [{ openai: { last4: 'abcd' }, kimi: { last4: null } }, false, false], 'after a restart, before the launcher answers');
  const silent: (() => Response)[] = [() => { throw new TypeError('down'); }, () => new Response('', { status: 502 }), () => new Response('{}', { headers: { 'content-type': 'application/json' } }),
    () => status({}, { available: false, code: 'not-built', reason: 'Not built yet.' })];
  for (const reply of silent) { await loadVault(launcher(reply).send); assert.deepEqual(Object.keys(vaultState().held), ['openai', 'kimi']); assert.equal(vaultState().available, false); }
  await loadVault(launcher(() => status({ kimi: 'wxyz' })).send);
  assert.deepEqual(vaultState().held, { kimi: { last4: 'wxyz' } }, 'an available LocAI Vault without the key drops it');
  await loadVault(launcher(() => status({})).send);
  assert.equal(localStorage.getItem(HELD), null);
});

await provesAsync({ ...C, id: 'v68813.s3.vault_hostile_record_is_ignored', sourceRef: 'vaultClient remembered/isHeld' }, async () => {
  for (const raw of ['not json', 'null', '[1,2]', '"x"', '{"__proto__":{"last4":"abcd"},"evil":{"last4":"abcd"},"openai":{"last4":"sk-a-whole-key-here"},"gemini":"yes","xai":{},"zai":null}']) {
    localStorage.setItem(HELD, raw); resetVaultForTests();
    assert.deepEqual(vaultState().held, {}, raw);
  }
  localStorage.setItem(HELD, '{"kimi":{"last4":null,"key":"sk-x"}}'); resetVaultForTests();
  assert.deepEqual(vaultState().held, { kimi: { last4: null } });
  localStorage.clear(); resetVaultForTests();
});

await provesAsync({ ...C, id: 'v68813.s3.vault_save_and_remove_are_confirmed', sourceRef: 'vaultClient vaultSave, vaultRemove' }, async () => {
  const real = globalThis.fetch;
  let held: Record<string, string | null> = {};
  const l = launcher(s => s.url.endsWith('/status') ? status(held) : new Response('{}', { headers: { 'content-type': 'application/json' } }));
  globalThis.fetch = l.send;
  try {
    await assert.rejects(vaultSave('openai', vaultMark('openai')), (e: VaultRefused) => e.code === 'a-mark');
    assert.equal(l.sent.length, 0);
    await assert.rejects(vaultSave('openai', 'made-up-key-1234'), (e: VaultRefused) => e.code === 'not-confirmed', 'not there');
    held = { openai: '9999' };
    await assert.rejects(vaultSave('openai', 'made-up-key-1234'), (e: VaultRefused) => e.code === 'not-confirmed', 'another key’s four');
    held = { openai: '1234' };
    await vaultSave('openai', '  made-up-key-1234  ');
    assert.equal(l.sent.filter(s => s.url.endsWith('/set')).at(-1)!.body.key, 'made-up-key-1234');
    await assert.rejects(vaultRemove('openai'), (e: VaultRefused) => e.code === 'not-removed');
    held = {}; await vaultRemove('openai');
  } finally { globalThis.fetch = real; }
  localStorage.clear(); resetVaultForTests();
});

await provesAsync({ ...C, id: 'v68813.s3.vault_door_installed_once', sourceRef: 'vaultClient installVaultDoor' }, async () => {
  const l = launcher(() => answered('through')), target = { fetch: l.send };
  installVaultDoor(target); const once = target.fetch; installVaultDoor(target);
  assert.equal(target.fetch, once);
  assert.equal(await (await target.fetch('/openai/v1/x', { headers: bearer('openai') })).text(), 'through');
  assert.deepEqual(l.sent.map(s => s.url), ['/launcher/vault/proxy']);
});
await provesAsync({ ...C, id: 'v68813.s3.vault_door_a_body_over_32_mb_is_refused_before_anything', sourceRef: 'vaultFetch VAULT_MAX_BODY_BYTES' }, async () => {
  const l = launcher();
  const e = await fails(vaultFetch('/openai/v1/files', { method: 'POST', headers: bearer('openai'), body: new Uint8Array(32 * 1024 * 1024 + 1) }, l.send));
  assert.deepEqual([e.code, e.requestSent, l.sent.length], ['body-too-large', false, 0]);
  assert.match(e.message, /33 MB.*32 MB at most\. Nothing was sent/);
});

await provesAsync({ ...C, id: 'v68813.s3.vault_record_is_followed_across_tabs_and_kept_on_silence', sourceRef: 'vaultClient watchOtherTabs, become(known)' }, async () => {
  const real = globalThis.fetch;
  globalThis.fetch = (async () => { throw new TypeError('down'); }) as typeof fetch;
  const storage = (key: string | null) => { const e = new Event('storage'); Object.defineProperty(e, 'key', { value: key }); globalThis.dispatchEvent(e); };
  const settle = () => new Promise(r => setImmediate(r));
  try {
    localStorage.clear(); resetVaultForTests();
    await startVault({ tries: 1 });
    assert.deepEqual([vaultInUse(), inKeychain()], [false, []]);
    let told = 0; const stop = subscribeVault(() => { told++; });
    const theirs = JSON.stringify({ openai: { last4: 'abcd' }, kimi: { last4: null } });
    localStorage.setItem(HELD, theirs);                 // another tab moved them
    storage('some-other-key'); assert.equal(vaultInUse(), false);
    storage(HELD); await settle(); await settle();
    assert.deepEqual([vaultInUse(), inKeychain().sort()], [true, ['kimi', 'openai']], 'this tab follows');
    assert.ok(told > 0);
    assert.equal(localStorage.getItem(HELD), theirs, 'the failed read that followed neither wrote nor removed it');
    localStorage.removeItem(HELD); storage(HELD); await settle(); await settle();
    assert.deepEqual([vaultInUse(), inKeychain()], [false, []], 'and follows when they are removed there');
    stop();
    /* a tab that got no answer knows less than the record: it leaves it alone */
    localStorage.setItem(HELD, theirs); resetVaultForTests(); localStorage.setItem(HELD, '{"zai":{"last4":"wxyz"}}');
    await loadVault();
    assert.equal(localStorage.getItem(HELD), '{"zai":{"last4":"wxyz"}}');
    localStorage.clear(); resetVaultForTests(); localStorage.setItem(HELD, theirs);
    await loadVault(launcher(() => status({}, { available: false, code: 'not-built', reason: 'x' })).send);
    assert.equal(localStorage.getItem(HELD), theirs);
  } finally { globalThis.fetch = real; localStorage.clear(); resetVaultForTests(); }
});

await provesAsync({ ...C, id: 'v68813.s3.a_batch_whose_answer_was_lost_is_unknown_not_refused', sourceRef: 'vaultFetch requestSent -> batchLifecycle submit' }, async () => {
  const real = globalThis.fetch;
  let submit: () => Response = () => new Response('', { status: 502 });
  globalThis.fetch = (async (_u: RequestInfo | URL, init?: RequestInit) => {
    const url = (JSON.parse(String(init!.body)) as { url: string }).url;
    return url.endsWith('/v1/files') ? answered('{"id":"file-1","purpose":"batch"}', { type: 'application/json' }) : submit();
  }) as typeof fetch;
  try {
    await ensureLedgerLoaded();
    const make = () => createBatch({ provider: 'openai', model: 'gpt-6-sol', endpoint: '/v1/responses', surface: 'decision-lab', authorization: { ownerAuthorizedAt: 1, deliveryWindow: '24h', egress: 'fixture', fallback: 'none-after-submission' },
      children: [{ lineage: { actionId: 'a1', jobId: 'j', taskId: 't', attemptId: 'x' }, body: { model: 'gpt-6-sol', input: [{ role: 'user', content: 'hi' }], max_output_tokens: 100 } }] }, { apiKey: vaultMark('openai'), budget: { id: 'hub:vault-batch', ceilingUsd: 1, mode: 'hard' } });
    const lost = await make();
    assert.deepEqual([lost.submitAttempts[0]!.outcome, lost.state], ['unknown', 'ack-unknown']);
    submit = () => refused('no-key', 404);
    const no = await make();
    assert.deepEqual([no.submitAttempts[0]!.outcome, no.state], ['refused-before-send', 'failed-before-submit']);
  } finally { globalThis.fetch = real; }
});
await provesAsync({ ...C, id: 'v68813.s3.vault_is_asked_again_while_it_is_starting', sourceRef: 'vaultClient startVault' }, async () => {
  const real = globalThis.fetch;
  try {
    for (const code of ['launch-failed', 'broker-exited', 'launch-timeout', 'not-built', 'unsupported-platform']) {
      localStorage.clear(); resetVaultForTests();
      const l = launcher(() => (l.sent.length < 3 ? status({}, { available: false, code, reason: 'x' }) : status({ openai: 'abcd' })));
      globalThis.fetch = l.send;
      const s = await startVault({ tries: 5, everyMs: 1 });
      assert.deepEqual([l.sent.length, s.available], code === 'unsupported-platform' ? [1, false] : [3, true], code);
    }
  } finally { globalThis.fetch = real; localStorage.clear(); resetVaultForTests(); }
});
finishEvidenceSuite('v6.8.8.13 s3 Gate B2 · LocAI Vault, the page’s side · $0');
