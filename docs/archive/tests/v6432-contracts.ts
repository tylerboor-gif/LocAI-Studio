// v6.4.3.2 targeted $0 fixtures. Real observed-response shapes, asset
// authorization security, staged failure reporting. No network, no paid call.
import { readFileSync } from 'node:fs';
import {
  buildQwenImageSubmit, parseQwenMultimodalImage, parseQwenAsyncImage, alibabaContext, type DashScopeTask,
} from '../src/utils/alibaba';
import {
  authorizeProviderResultAsset, checkResultAssetGrant, consumeResultAssetGrant,
  isAuthorizableAssetUrl, clearResultAssetGrants, grantCount, ASSET_GRANT_TTL_MS,
} from '../src/utils/resultAssetAuthority';
import { mediatedAssetUrl, MEDIATED_ASSET_ORIGINS } from '../src/utils/remoteAsset';
import { describeStageFailure, stageForStatus } from '../src/utils/retryGateway';
import { providerResultUrls, isAuthorizableAssetUrl as serverAuthorizable, createResultAssetAuthority } from '../scripts/alibaba-mediation.mjs';

let passed = 0;
const test = (name: string, fn: () => void) => {
  try { fn(); passed += 1; console.log(`PASS ${name}`); }
  catch (e) { console.error(`FAIL ${name}\n  ${e instanceof Error ? e.message : String(e)}`); process.exitCode = 1; }
};
const assert = (ok: unknown, m: string) => { if (!ok) throw new Error(m); };
const equal = (a: unknown, b: unknown, m: string) => assert(JSON.stringify(a) === JSON.stringify(b), `${m}: got ${JSON.stringify(a)}`);

const CTX = alibabaContext({ apiKey: 'k', config: { region: 'ap-northeast-1', workspaceId: 'llm-tokyo' } });
assert(CTX.ok, 'fixture context resolves');
const ctx = (CTX as { ok: true; ctx: Parameters<typeof buildQwenImageSubmit>[0] }).ctx;

// ── §2.1 the request and the response are one protocol ──────────────────────

test('the Qwen Image body and endpoint are the same protocol', () => {
  const plan = buildQwenImageSubmit(ctx, { model: 'qwen-image-3.0', prompt: 'a boat', size: '1024x1024' });
  // The body is the multimodal shape...
  const input = plan.body.input as Record<string, unknown>;
  assert(Array.isArray(input.messages), 'body carries messages (multimodal shape)');
  // ...so it must go to the multimodal endpoint. v6.4.3 sent it to the async
  // image-generation URL and then parsed THAT endpoint's response shape.
  assert(plan.url.endsWith('/api/v1/services/aigc/multimodal-generation/generation'),
    `multimodal endpoint: ${plan.url}`);
  assert(plan.url.startsWith('/alibaba-api/ap-northeast-1/llm-tokyo'), 'still same-origin mediated');
  equal((plan.body.parameters as Record<string, unknown>).size, '1024*1024', 'DashScope asterisk encoding kept');
});

test('the extractor reads the shape our request actually produces', () => {
  // The multimodal response shape — the counterpart of the body we send.
  const multimodal: DashScopeTask = {
    taskId: 't1', status: 'SUCCEEDED',
    output: { choices: [{ message: { content: [{ image: 'https://x.example/a.png' }] } }] },
  };
  /* v6.4.4 (§3.3) — the permissive "try both shapes" extractor is gone: each
     transport now has exactly one parser, so drift fails instead of being
     rescued by another protocol's branch. */
  const a = parseQwenMultimodalImage(multimodal.output);
  equal(a.urls, ['https://x.example/a.png'], 'multimodal image extracted');
  equal(a.shape, 'multimodal-choices', 'and the shape is reported');

  // The async image-generation shape stays supported — it is documented too.
  const asyncShape: DashScopeTask = {
    taskId: 't2', status: 'SUCCEEDED',
    output: { results: [{ url: 'https://x.example/b.png' }, { url: 'https://x.example/c.png' }] },
  };
  const b = parseQwenAsyncImage(asyncShape.output);
  equal(b.urls.length, 2, 'async results extracted');
  equal(b.shape, 'async-results', 'and distinguished from the multimodal shape');

  // Nothing matched: report the keys that WERE there, so the next call diagnoses.
  const unknown: DashScopeTask = { taskId: 't3', status: 'SUCCEEDED', output: { task_status: 'SUCCEEDED', submit_time: 'x' } };
  const c = parseQwenMultimodalImage(unknown.output);
  equal(c.urls, [], 'no invented URL');
  equal(c.shape, 'none', 'reported as unmatched');
  assert(c.outputKeys.includes('submit_time'), 'and the real fields are surfaced for diagnosis');
});

// ── §2.9 staged failure: a parse failure is not a transport failure ──────────

test('a successful generation is never reported as a transport failure', () => {
  const msg = describeStageFailure({
    stage: 'response parse', provider: 'Alibaba', model: 'qwen-image-3.0',
    requestId: 'task-abc', generationSucceeded: true,
    detail: 'Response output carried: task_status, submit_time.',
  });
  assert(/finished the work/.test(msg), 'it says the provider succeeded');
  assert(/could not read the result/.test(msg), 'and that reading it is what failed');
  assert(/already ran, so it has been charged/.test(msg), 'and that it cost money — retrying repeats it');
  for (const fact of ['Alibaba', 'qwen-image-3.0', 'task-abc']) {
    assert(msg.includes(fact), `carries ${fact}`);
  }
  // The five stages are distinct, with distinct leads.
  const leads = new Set((['request', 'provider processing', 'response parse', 'asset retrieval', 'archive'] as const)
    .map(stage => describeStageFailure({ stage, provider: 'P', detail: 'd' }).split('.')[0]));
  equal(leads.size, 5, 'each stage reads differently');
  equal(stageForStatus(500), 'provider processing', 'a 5xx is provider-side');
  equal(stageForStatus(400), 'request', 'a 4xx is our request');
  equal(stageForStatus(200, true), 'response parse', 'success + no result is a parse problem');
});

// ── §2.2 one provider-neutral authority ─────────────────────────────────────

test('generated assets are authorized by provenance, not hostname', () => {
  clearResultAssetGrants();
  const tokyo = 'https://dashscope-result-jp.oss-ap-northeast-1.aliyuncs.com/gen/a.png';
  // No hostname list could have known this host. Provenance does not care.
  assert(!mediatedAssetUrl(tokyo).mediated, 'the Tokyo host is on no static list');
  assert(authorizeProviderResultAsset('Alibaba', tokyo, 'task-1'), 'an observed URL is authorized');
  assert(checkResultAssetGrant(tokyo).ok, 'and is then fetchable');

  // The live Z.ai host that the static list got wrong.
  const zai = 'https://mlfile.z.ai/generated/abc.png';
  assert(!mediatedAssetUrl(zai).mediated, 'mlfile.z.ai was never on the list');
  assert(authorizeProviderResultAsset('Z.ai', zai, 'req-1'), 'same authority, no second system');
  assert(checkResultAssetGrant(zai).ok, 'Z.ai assets archive through it too');
});

test('the grant is for one exact URL, once', () => {
  clearResultAssetGrants();
  const url = 'https://host.example/gen/a.png';
  authorizeProviderResultAsset('Alibaba', url, 'task-2');
  // Same host, different object: never authorized by association.
  assert(!checkResultAssetGrant('https://host.example/gen/b.png').ok, 'a sibling object is not covered');
  assert(!checkResultAssetGrant('https://host.example/').ok, 'nor is the origin');
  assert(consumeResultAssetGrant(url).ok, 'first use succeeds');
  assert(!consumeResultAssetGrant(url).ok, 'a second use is refused');
  assert(/already used|not observe/.test(consumeResultAssetGrant(url).reason ?? ''), 'and says why');
});

test('nothing a browser or user can supply seeds the authority', () => {
  clearResultAssetGrants();
  for (const bad of [
    'http://host.example/a.png',            // not https
    'https://user:pw@host.example/a.png',   // credentials
    'https://host.example:8443/a.png',      // odd port
    'not a url', '', 'javascript:alert(1)', 'file:///etc/passwd',
  ]) {
    assert(!isAuthorizableAssetUrl(bad), `refused shape: ${bad}`);
    assert(!authorizeProviderResultAsset('Alibaba', bad, 'x'), `not authorized: ${bad}`);
  }
  equal(grantCount(), 0, 'nothing was stored');
  // An unobserved URL is refused even on a host we have previously served.
  authorizeProviderResultAsset('Alibaba', 'https://host.example/real.png', 'x');
  assert(!checkResultAssetGrant('https://host.example/invented.png').ok, 'an invented URL on the same host is refused');
});

test('grants expire', () => {
  clearResultAssetGrants();
  const url = 'https://host.example/expiring.png';
  authorizeProviderResultAsset('Alibaba', url, 'x');
  const original = Date.now;
  try {
    Date.now = () => original() + ASSET_GRANT_TTL_MS + 1000;
    const check = checkResultAssetGrant(url);
    assert(!check.ok && /expired|not observe/.test(check.reason ?? ''), 'an expired grant is refused');
  } finally { Date.now = original; }
});

// ── §2.2 the server holds the real authority ────────────────────────────────

test('the server authority is provider-neutral and reads documented shapes', () => {
  // Wan
  equal(providerResultUrls({ output: { video_url: 'https://h.example/v.mp4' } }), ['https://h.example/v.mp4'], 'video_url');
  // Async image
  equal(providerResultUrls({ output: { results: [{ url: 'https://h.example/a.png' }] } }), ['https://h.example/a.png'], 'results[].url');
  // Multimodal — the shape v6.4.3 could not see, which is why Qwen failed.
  equal(providerResultUrls({ output: { choices: [{ message: { content: [{ image: 'https://h.example/m.png' }] } }] } }),
    ['https://h.example/m.png'], 'multimodal content image');
  // OpenAI-compatible image
  equal(providerResultUrls({ data: [{ url: 'https://h.example/o.png' }] }), ['https://h.example/o.png'], 'data[].url');
  // Not a URL grab-bag: unrelated fields never authorize a fetch.
  equal(providerResultUrls({ output: { docs: 'https://h.example/not-a-result.png' } }), [], 'undocumented fields are ignored');
  equal(providerResultUrls({ output: { results: [{ url: 'http://h.example/a.png' }] } }), [], 'non-https refused server-side too');
  assert(!serverAuthorizable('https://u:p@h.example/a.png'), 'credentials refused server-side');
});

test('the server authority is exact-URL, one-use and TTL-bound', () => {
  let clock = 1_000;
  const authority = createResultAssetAuthority({ ttlMs: 5_000, now: () => clock });
  authority.observe({ output: { choices: [{ message: { content: [{ image: 'https://h.example/a.png' }] } }] } });
  assert(!authority.consume('https://h.example/b.png').ok, 'a different object is refused');
  assert(authority.consume('https://h.example/a.png').ok, 'the observed one is served');
  assert(!authority.consume('https://h.example/a.png').ok, 'once');
  // Explicit registration, for providers not passing through the proxy.
  authority.observeUrls(['https://h.example/zai.png', 'http://nope.example/x.png']);
  assert(authority.consume('https://h.example/zai.png').ok, 'explicit registration works');
  authority.observeUrls(['https://h.example/old.png']);
  clock += 10_000;
  assert(!authority.consume('https://h.example/old.png').ok, 'and expires');
});

test('there is one asset architecture, not two', () => {
  const remote = readFileSync('src/utils/remoteAsset.ts', 'utf8');
  // Static origins remain only for xAI product infrastructure.
  equal(MEDIATED_ASSET_ORIGINS.length, 2, 'only static xAI infrastructure remains');
  assert(MEDIATED_ASSET_ORIGINS.every(o => /x\.ai$/.test(new URL(o).host)), 'and it is only xAI');
  for (const gone of ['dashscope-result', 'aigc-files.bigmodel.cn']) {
    assert(!remote.includes(`'https://${gone}`), `${gone} is no longer statically trusted`);
  }
  // Both creative providers register through the same function.
  for (const f of ['src/utils/alibaba.ts', 'src/utils/zai.ts']) {
    assert(readFileSync(f, 'utf8').includes('authorizeProviderResultAsset'), `${f} uses the shared authority`);
  }
  const server = readFileSync('scripts/alibaba-mediation.mjs', 'utf8');
  assert(server.includes('createResultAssetAuthority'), 'the server authority is provider-neutral');
  assert(!/\*\.aliyuncs|\*\.z\.ai|\*\./.test(server.split('providerResultUrls')[0] ?? ''), 'no wildcard provider domains');
});

// ── §2.5 pinned and unpinned rail share one geometry ────────────────────────

test('the pinned rail is declared with the unpinned rail geometry, not a computed height', () => {
  const v6432 = readFileSync('src/styles/21-v6432.css', 'utf8');
  const block = v6432.slice(
    v6432.indexOf('.app-shell[data-rail="on"] .srail-zone.pinned {'),
    v6432.indexOf('.app-shell[data-rail="on"] .srail-zone.pinned .srail {'),
  );
  // The unpinned reference, verbatim: fixed + top + bottom. No arithmetic.
  const base = readFileSync('src/styles/03-studio-chrome.css', 'utf8');
  const unpinned = base.slice(base.indexOf('.srail-zone {'), base.indexOf('.srail-edge {'));
  for (const decl of ['position: fixed', 'top: var(--topbar-h', 'bottom: 0']) {
    assert(unpinned.includes(decl), `unpinned reference has ${decl}`);
    assert(block.includes(decl), `pinned uses the same ${decl}`);
  }
  // And explicitly is NOT a sized grid child any more.
  assert(!/calc\(/.test(block), 'no calc in the pinned rule');
  assert(/grid-row: auto/.test(block) && /grid-column: auto/.test(block), 'grid placement is released');
  assert(/height: auto/.test(block) && /max-height: none/.test(block), 'no height authority of its own');
  // Every older competing authority is retired at source, not overridden.
  const v643 = readFileSync('src/styles/20-v643.css', 'utf8');
  assert(/SUPERSEDED/.test(v643) && !/grid-row: 2;/.test(v643), 'the v6.4.3 grid-sized rule is gone');
  const v641 = readFileSync('src/styles/18-v641.css', 'utf8');
  assert(!/\.srail-zone\.pinned \{ grid-row: 2; height: calc/.test(v641), 'the v6.4.1 calc is gone');
  // Exactly one active pinned-zone rule across the whole manifest.
  const active = ['03-studio-chrome', '18-v641', '20-v643', '21-v6432']
    .map(f => readFileSync(`src/styles/${f}.css`, 'utf8'))
    .filter(css => /\.srail-zone\.pinned \{[^}]*(height|grid-row)/.test(css));
  equal(active.length, 2, 'only 03 (overlay fallback) and 21 (authority) declare pinned geometry');
});

// ── §2.6 topbar follows the destination ─────────────────────────────────────

test('topbar identity derives from the active destination, not a global provider', () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  assert(app.includes('activeProvider={topbarProvider}'), 'the top bar reads the derived value');
  assert(!/activeProvider=\{activeCloudProvider\}/.test(app), 'and no longer the global space provider');
  const block = app.slice(app.indexOf('const topbarProvider'), app.indexOf('}, [activeDestination, activeCloudProvider'));
  assert(/destinationMemory\[activeDestination\]\.activeProvider/.test(block),
    'falling back to that destination own remembered provider');
  // Reading memory must not write it: rendering the bar cannot mutate a space.
  assert(!/setDestinationMemory|writeDestinationMemory|rememberVisit/.test(block),
    'deriving the top bar never mutates destination memory');
});

// ── §2.7 provider parents dominate their children ───────────────────────────

test('the provider parent is visually dominant and the paddle tracks it', () => {
  const css = readFileSync('src/styles/21-v6432.css', 'utf8');
  const parent = css.slice(css.indexOf('.nav-provider {'), css.indexOf('.nav-provider.open,'));
  assert(/font-weight: 700/.test(parent), 'the parent is the heavier row');
  assert(/provider-tint/.test(parent), 'and carries the provider accent');
  // Children are subordinate rather than competing with the parent.
  assert(/\.sidebar-section\.provider-section \.nav-item \{[^}]*margin-left/.test(css), 'children are indented');
  assert(/\.sidebar-section\.provider-section \.nav-item \{[^}]*font-size: 11px/.test(css), 'and smaller than the parent');
  /* v6.4.4 SUPERSEDED — the `::before` paddle is gone. It was a SECOND
     indicator competing with `.nav-marker`, the travelling element
     StudioSidebar measures, which is the duplicate-registry mistake 12-nav.css
     warns about in its own header. One indicator now, centred on the measured
     row rather than inset by a constant, so it aligns at any row height. */
  for (const f of ['src/styles/20-v643.css', 'src/styles/21-v6432.css']) {
    assert(!/\.nav-provider::before \{/.test(readFileSync(f, 'utf8')), `${f} paints no second paddle`);
  }
  const sidebar = readFileSync('src/components/StudioSidebar.tsx', 'utf8');
  assert(/\(b\.height - markerH\) \/ 2/.test(sidebar), 'the one marker is centred on the row it marks');
});

// ── §2.8 search centring has a positioning context ──────────────────────────

test('search is centred against the bar itself', () => {
  const css = readFileSync('src/styles/21-v6432.css', 'utf8');
  // v6.4.3 centred absolutely but never established the containing block, so
  // `left: 50%` resolved against whichever ancestor happened to be positioned.
  assert(/\.topbar \{ position: relative; \}/.test(css), 'the bar is the positioning context');
  const region = css.slice(css.indexOf('.topbar-search-region {'));
  assert(/left: 50%/.test(region) && /translate\(-50%, -50%\)/.test(region), 'centred on both axes');
  // No per-provider offsets anywhere.
  assert(!/margin-left|margin-right/.test(region), 'no hard-coded margin offsets');
  const bar = readFileSync('src/components/StudioTopBar.tsx', 'utf8');
  assert(bar.includes('topbar-search-region'), 'and the widget is wrapped for it');
});

// ── §2.10 existence without reading ─────────────────────────────────────────

test('artifact existence is a metadata check, not a file read', () => {
  const client = readFileSync('src/utils/jobWorkspace.ts', 'utf8');
  const fn = client.slice(client.indexOf('export async function workspaceFileExists'));
  assert(/`stat\?jobId=/.test(fn), 'existence asks the stat endpoint');
  assert(!/readWorkspaceFile\(/.test(fn.slice(0, 600)), 'and no longer pulls the bytes across the bridge');
  const server = readFileSync('scripts/job-workspace.mjs', 'utf8');
  assert(/export function statWorkspaceFile/.test(server), 'the server exposes it');
  const stat = server.slice(server.indexOf('export function statWorkspaceFile'), server.indexOf('export function readWorkspaceFile'));
  assert(/containedPath\(rootPath, rel\)/.test(stat), 'behind the same containment authority');
  assert(/lstatSync/.test(stat), 'and does not follow symlinks');
  assert(/isSymbolicLink\(\)/.test(stat), 'reporting a link as not-a-file rather than following it');
});

// ── §1 Tips carry no other provider claims ──────────────────────────────────

test('new-provider Tips contain no incumbent-provider content', () => {
  const tips = readFileSync('src/utils/newProviderChat.ts', 'utf8');
  const block = tips.slice(tips.indexOf('export function newProviderTips'));
  for (const incumbent of ['Grok', 'xAI', 'GPT-', 'Gemini', 'Claude']) {
    assert(!block.includes(incumbent), `no ${incumbent} copy in new-provider tips`);
  }
  // Each provider gets its own branch rather than a shared fallback.
  for (const p of ["'deepseek'", "'zai'"]) assert(block.includes(p), `${p} has its own tips`);
  // And identity is declared, so a missing branch cannot inherit Grok's panel.
  const app = readFileSync('src/App.tsx', 'utf8');
  assert(app.includes('provider={p.space}'), 'new-provider mounts declare their provider');
});

console.log(`v6.4.3.2 contracts: ${passed}/${passed + (process.exitCode ? 1 : 0)} reported ($0).`);
