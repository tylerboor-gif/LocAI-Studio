// v6.8.1 corrective §6 — OpenAI Hosted Shell: build scratch is not the artifact. Production
// `runProviderExecution` with a provider-shaped fixture transport; no paid calls, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { runProviderExecution, type ExecutionRequest } from '../../src/utils/providerExecution';
import { hubExecutionOutputs, exportRelativePath, isDeclaredOutput, OPENAI_SHELL_SCRATCH_ROOT, OPENAI_SHELL_EXPORT_BASE } from '../../src/utils/executionExport';
import { idbKeys, idbGetStrict } from '../../src/utils/idb';
import { budgetSnapshot } from '../../src/utils/inferenceBroker';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const originalFetch = globalThis.fetch;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
type Item = { id: string; path: string; text?: string };

/** A synthetic provider listing. It does NOT run npm/Vite or prove provider compatibility. */
function hostedShell(opts: { exportFiles: (root: string) => Item[]; scratchFiles?: number; pageSize?: number; dispatch?: (n: number) => Response | Promise<Response>; containerStatus?: (id: string) => string }) {
  const wires: Array<{ url: string; method: string; body?: any }> = [];
  let containers = 0, dispatches = 0, exportRoot = '';
  const fetchFn = async (input: unknown, init?: RequestInit) => {
    const url = String(input), method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    wires.push({ url, method, body });
    if (url.endsWith('/containers') && method === 'POST') return json({ id: `cntr_${++containers}` });
    if (/\/containers\/cntr_\d+$/.test(url) && method === 'GET') return json({ id: url.split('/').at(-1), status: opts.containerStatus?.(url.split('/').at(-1)!) ?? 'running' });
    if (url.endsWith('/files') && method === 'POST') return json({ id: `in_${wires.length}` });
    if (url.endsWith('/responses')) {
      exportRoot = (String(body?.input ?? '').match(/\/mnt\/data\/export\/[A-Za-z0-9_-]+/) ?? [''])[0];
      dispatches++;
      return opts.dispatch ? opts.dispatch(dispatches) : json({ status: 'completed', output_text: 'Built and exported', usage: { input_tokens: 100, output_tokens: 20 } });
    }
    const listing = /\/containers\/(cntr_\d+)\/files(\?after=([^&]+))?$/.exec(url);
    if (listing && method === 'GET') {
      // The provider-visible runtime: mounted inputs, THOUSANDS of build-scratch files, and the export root.
      const all: Item[] = [
        { id: 'f_input', path: '/mnt/data/brief.md' },
        ...Array.from({ length: opts.scratchFiles ?? 0 }, (_, i) => ({ id: `s_${i}`, path: `${OPENAI_SHELL_SCRATCH_ROOT}/node_modules/pkg${i}/index.js` })),
        { id: 'stale_export', path: `${OPENAI_SHELL_EXPORT_BASE}/olddispatch/dist/index.html`, text: 'STALE' },
        ...opts.exportFiles(exportRoot),
      ];
      const size = opts.pageSize ?? 100, after = listing[3] ? decodeURIComponent(listing[3]) : undefined;
      const start = after ? all.findIndex((x) => x.id === after) + 1 : 0, page = all.slice(start, start + size);
      return json({ data: page.map(({ id, path }) => ({ id, path })), has_more: start + size < all.length, last_id: page.at(-1)?.id });
    }
    const content = /\/files\/([^/]+)\/content$/.exec(url);
    if (content) {
      const item = opts.exportFiles(exportRoot).find((x) => x.id === decodeURIComponent(content[1]));
      if (!item) throw new Error(`Downloaded a non-export file: ${content[1]}`);
      return new Response(item.text ?? 'x', { headers: { 'content-type': 'text/plain' } });
    }
    throw new Error(`Unexpected wire ${method} ${url}`);
  };
  return { fetchFn, wires, counts: () => ({ containers, dispatches }) };
}

const request = (scopeId: string, extra: Partial<ExecutionRequest> = {}): ExecutionRequest => ({
  config: { allowUnknownCost: true, environmentId: 'openai-shell', allowance: { network: 'allowlist', allowedDomains: ['registry.npmjs.org'] } },
  provider: 'openai', model: 'gpt-6-sol', key: 'fixture-key', surface: 'hub', scopeId, actionId: `${scopeId}-action`,
  prompt: 'Build the Vite/Three.js app offline and deliver dist/', system: 'Authorized build',
  files: [{ name: 'brief.md', text: '# brief' }],
  requirements: { shell: true, node: true, packageInstall: true, filesystemRead: true, filesystemWrite: true },
  outputContract: hubExecutionOutputs({ artifactExpectation: 'interactive-web' }, 'dist/index.html'),
  requiredOutputs: ['dist/index.html'],
  signal: new AbortController().signal, importFiles: async () => {}, ...extra,
});
const distFiles = (root: string): Item[] => [
  { id: 'e_index', path: `${root}/dist/index.html`, text: '<!doctype html><script src="assets/app.js"></script>' },
  { id: 'e_app', path: `${root}/dist/assets/app.js`, text: 'console.log(1)' },
  { id: 'e_map', path: `${root}/dist/assets/app.js.map`, text: '{}' },
];

// §6.5 — interactive-web gets an explicit export boundary even without a file-kind expectation.
proves({ claim: 'corrective.6.5', id: 'v681c.hub.interactive_web_contract', evidence: 'production-behavior', sourceRef: 'executionExport.hubExecutionOutputs' }, () => {
  assert.deepEqual(hubExecutionOutputs({ artifactExpectation: 'interactive-web' }, 'dist/index.html'), { kind: 'interactive-web', requiredOutputs: ['dist/index.html'], directories: ['dist/'], entry: 'dist/index.html' });
  assert.deepEqual(hubExecutionOutputs({ expectedArtifact: { kind: 'interactive-web' } }, undefined).requiredOutputs, ['index.html']);
  // An entry also declared as a file still owes its scripts/assets (found by the 502 suite during this corrective).
  assert.deepEqual(hubExecutionOutputs({ artifactExpectation: 'interactive-web', expectedArtifact: { kind: 'file', path: 'index.html' } }, 'index.html').directories, ['']);
  assert.deepEqual(hubExecutionOutputs({ expectedArtifact: { kind: 'file', path: 'revised.pdf' } }, undefined), { kind: 'file', requiredOutputs: ['revised.pdf'], directories: [] });
  const contract = hubExecutionOutputs({ artifactExpectation: 'interactive-web' }, 'dist/index.html');
  assert.equal(exportRelativePath('/mnt/data/export/abc/dist/index.html', '/mnt/data/export/abc'), 'dist/index.html');
  assert.equal(exportRelativePath('/tmp/locai-work/dist/index.html', '/mnt/data/export/abc'), null, 'scratch is never the artifact');
  assert.equal(exportRelativePath('/mnt/data/export/abc/../x', '/mnt/data/export/abc'), null);
  assert.ok(isDeclaredOutput('dist/assets/app.js', contract)); assert.ok(!isDeclaredOutput('src/main.ts', contract));
});

// OWNER LIVE SMOKE PENDING: this fake accepts the request before synthesizing files; it cannot prove provider file-count enforcement.
// §6.1–6.4 — thousands of scratch files; only the declared dist/ export is imported, across pagination.
await provesAsync({ claim: ['v682.hosted_shell.qualification.honest','corrective.6.1', 'corrective.6.2', 'corrective.6.3', 'corrective.6.4'], id: 'v681c.hub.scratch_vs_export', evidence: ['wire-request', 'production-behavior'], sourceRef: 'runProviderExecution openai-shell → dispatch instructions → paginated scoped retrieval → importFiles' }, async () => {
  const shell = hostedShell({ exportFiles: distFiles, scratchFiles: 7527, pageSize: 100 });
  globalThis.fetch = shell.fetchFn as typeof fetch;
  let imported: string[] = [];
  try {
    const result = await runProviderExecution(request('scratch-export', { importFiles: async (files) => { imported = files.map((f) => f.name); } }));
    assert.equal(result.status, 'completed', 'fixture accepted dispatch: LocAI retrieves only declared exports from a listing with 7,527 unrelated scratch files; real provider acceptance is not exercised');
    assert.deepEqual(result.files.map((f) => f.name).sort(), ['dist/assets/app.js', 'dist/assets/app.js.map', 'dist/index.html']);
    assert.deepEqual(imported.sort(), result.files.map((f) => f.name).sort(), 'exactly the declared bytes reach LocAI');
    assert.ok(!result.files.some((f) => /node_modules|brief\.md/.test(f.name)), 'no scratch, no inputs');
    assert.ok(!result.files.some((f) => f.text === 'STALE'), "another dispatch's export root is ignored");
    const input = String(shell.wires.find((w) => w.url.endsWith('/responses'))!.body.input);
    assert.match(input, /\/tmp\/locai-work/); assert.match(input, /Never install packages or build inside \/mnt\/data/);
    assert.match(input, /\/mnt\/data\/export\/[A-Za-z0-9_-]+\//, 'a per-dispatch export root is declared');
    const pages = shell.wires.filter((w) => /\/files(\?after=.*)?$/.test(w.url) && w.method === 'GET');
    assert.ok(pages.length > 70, `pagination walked the provider listing (${pages.length} pages)`);
    assert.ok(pages.slice(1).every((p) => /\?after=/.test(p.url)), 'later pages use the provider cursor');
    assert.equal(shell.wires.filter((w) => w.url.endsWith('/content')).length, 3, 'only declared outputs are downloaded');
  } finally { globalThis.fetch = originalFetch; }
});

await provesAsync({ claim: ['corrective.6.3', 'corrective.6.4'], id: 'v681c.hub.exact_outputs_stop_early', evidence: ['wire-request', 'production-behavior'], sourceRef: 'walkProviderFilePages early stop for exact-path contracts; undeclared export files ignored' }, async () => {
  const shell = hostedShell({ exportFiles: (root) => [{ id: 'want', path: `${root}/revised.md`, text: 'final' }, { id: 'extra', path: `${root}/notes.txt`, text: 'scratch notes' }], scratchFiles: 0, pageSize: 1 });
  globalThis.fetch = shell.fetchFn as typeof fetch;
  try {
    const result = await runProviderExecution(request('exact-outputs', { outputContract: { kind: 'file', requiredOutputs: ['revised.md'], directories: [] }, requiredOutputs: ['revised.md'] }));
    assert.deepEqual(result.files.map((f) => f.name), ['revised.md'], 'an exported but undeclared file is not imported');
    const pages = shell.wires.filter((w) => /\/files(\?after=.*)?$/.test(w.url) && w.method === 'GET').length;
    assert.ok(pages <= 4, `stopped once the required output was found (${pages} pages, page size 1)`);
  } finally { globalThis.fetch = originalFetch; }
});

// §6.6 — ambiguous transport after the runtime was mutated: no blind reuse; canonical inputs re-materialized; spend kept.
await provesAsync({ claim: 'corrective.6.6', id: 'v681c.hub.no_dirty_runtime_reuse', evidence: ['wire-request', 'production-behavior'], sourceRef: 'providerExecution dispatchInFlight → retire → fresh runtime' }, async () => {
  const budget = { id: 'corrective-dirty-runtime', ceilingUsd: 5, allowUnknownPricing: true };
  const shell = hostedShell({ exportFiles: distFiles, dispatch: (n) => { if (n === 1) throw new TypeError('network connection lost mid-dispatch'); return json({ status: 'completed', output_text: 'ok', usage: { input_tokens: 10, output_tokens: 5 } }); } });
  globalThis.fetch = shell.fetchFn as typeof fetch;
  try {
    await assert.rejects(() => runProviderExecution(request('dirty-runtime', { budget })), /network connection lost/);
    const marked = JSON.parse(String(await idbGetStrict('execution:dirty-runtime:openai-shell:gpt-6-sol')));
    assert.ok(marked.dispatchInFlight, 'the ambiguous dispatch left a durable mark');
    const spendAfterFailure = budgetSnapshot(budget).requests.length;
    const statuses: string[] = [];
    const result = await runProviderExecution(request('dirty-runtime', { budget, onStatus: (s) => statuses.push(s) }));
    assert.equal(result.status, 'completed');
    assert.equal(shell.counts().containers, 2, 'a fresh runtime was created');
    assert.ok(!shell.wires.some((w) => w.url.endsWith('/containers/cntr_1') && w.method === 'GET'), 'the dirty runtime was never probed for reuse');
    assert.equal(shell.wires.filter((w) => w.url.endsWith('/responses')).at(-1)!.body.tools[0].environment.container_id, 'cntr_2');
    assert.ok(shell.wires.some((w) => w.url.endsWith('/containers/cntr_2/files') && w.method === 'POST'), 'canonical inputs re-uploaded');
    assert.ok(statuses.some((s) => /side effects of an unfinished dispatch/.test(s)), 'the owner is told why');
    const retired = await idbKeys('execution:dirty-runtime:openai-shell:gpt-6-sol:retired:');
    assert.equal(retired.length, 1);
    assert.equal(JSON.parse(String(await idbGetStrict(retired[0]))).retiredReason, 'ambiguous-dispatch', 'lineage of the retired runtime is kept');
    assert.ok(budgetSnapshot(budget).requests.length > spendAfterFailure, 'new spend adds to, never replaces, the failed attempt');
    assert.ok(budgetSnapshot(budget).requests.slice(0, spendAfterFailure).every((r) => r.runtimeId !== 'cntr_2'), 'prior attempt economics retained under the old runtime');
    const clean = JSON.parse(String(await idbGetStrict('execution:dirty-runtime:openai-shell:gpt-6-sol')));
    assert.equal(clean.dispatchInFlight, undefined, 'a clean completion clears the mark');
  } finally { globalThis.fetch = originalFetch; }
});

// A cleanly completed runtime IS reusable (healthy continuity) — and a later-expired one is detected by the read-only probe.
await provesAsync({ claim: 'corrective.6.6', id: 'v681c.hub.clean_reuse_and_expired_probe', evidence: ['wire-request', 'production-behavior'], sourceRef: 'providerExecution runtime-validate GET for clean runtimes' }, async () => {
  let status = 'running';
  const shell = hostedShell({ exportFiles: distFiles, containerStatus: () => status });
  globalThis.fetch = shell.fetchFn as typeof fetch;
  try {
    await runProviderExecution(request('clean-runtime',{actionId:`clean-runtime-${status}-${shell.wires.length}`}));
    await runProviderExecution(request('clean-runtime',{actionId:`clean-runtime-${status}-${shell.wires.length}`}));
    assert.equal(shell.counts().containers, 1, 'a cleanly completed runtime is reused');
    assert.ok(shell.wires.some((w) => w.url.endsWith('/containers/cntr_1') && w.method === 'GET'), 'after a read-only liveness probe');
    const roots = shell.wires.filter((w) => w.url.endsWith('/responses')).map((w) => String(w.body.input).match(/\/mnt\/data\/export\/[A-Za-z0-9_-]+/)![0]);
    assert.notEqual(roots[0], roots[1], 'each dispatch exports to its own root, so reuse cannot leak a previous export');
    status = 'expired';
    await runProviderExecution(request('clean-runtime',{actionId:`clean-runtime-${status}-${shell.wires.length}`}));
    assert.equal(shell.counts().containers, 2, 'an expired runtime is discarded and rematerialized');
  } finally { globalThis.fetch = originalFetch; }
});

finishEvidenceSuite('v6.8.1 corrective · Hosted Shell scratch/export boundary, scoped paginated retrieval, no dirty-runtime reuse · fixture transport, $0');
