// v6.4.4 targeted $0 fixtures. Production callsites, not helpers in isolation.
// No network, no paid provider call.
import { readFileSync } from 'node:fs';
import {
  buildQwenImageSubmit, parseQwenMultimodalImage, parseQwenAsyncImage, alibabaContext,
  validateWanMedia, WAN_MEDIA_LIMITS,
} from '../src/utils/alibaba';
import { splitProviderError } from '../src/components/ProviderError';
import {
  EMPTY_DESTINATION_MEMORY, rememberVisit, resolveDestinationTarget, isScopedDestination,
} from '../src/utils/destinationMemory';
import {
  authorizeProviderResultAsset, checkResultAssetGrant, clearResultAssetGrants,
} from '../src/utils/resultAssetAuthority';

let passed = 0;
const test = (name: string, fn: () => void) => {
  try { fn(); passed += 1; console.log(`PASS ${name}`); }
  catch (e) { console.error(`FAIL ${name}\n  ${e instanceof Error ? e.message : String(e)}`); process.exitCode = 1; }
};
const assert = (ok: unknown, m: string) => { if (!ok) throw new Error(m); };
const equal = (a: unknown, b: unknown, m: string) => assert(JSON.stringify(a) === JSON.stringify(b), `${m}: got ${JSON.stringify(a)}`);

const CTX = alibabaContext({ apiKey: 'k', config: { region: 'ap-northeast-1', workspaceId: 'llm-tokyo' } });
assert(CTX.ok, 'context resolves');
const ctx = (CTX as { ok: true; ctx: Parameters<typeof buildQwenImageSubmit>[0] }).ctx;

// ── §3.3 one coherent SYNC contract ─────────────────────────────────────────

test('Qwen Image sends no async header — the exact thing the owner 403 rejected', () => {
  const plan = buildQwenImageSubmit(ctx, { model: 'qwen-image-3.0', prompt: 'a boat' });
  assert(plan.url.endsWith('/api/v1/services/aigc/multimodal-generation/generation'), `multimodal endpoint: ${plan.url}`);
  // 403 AccessDenied: current user api does not support asynchronous calls
  assert(!('X-DashScope-Async' in plan.headers), 'no async header on a synchronous contract');
  equal(Object.keys(plan.headers).filter(h => /async/i.test(h)), [], 'no async header under any casing');
  const input = plan.body.input as Record<string, unknown>;
  assert(Array.isArray(input.messages), 'multimodal messages body');
});

test('the production Qwen path is synchronous end to end — no poller', () => {
  const src = readFileSync('src/utils/alibaba.ts', 'utf8');
  const fn = src.slice(src.indexOf('export async function runQwenImage'), src.indexOf('export async function runWanVideo'));
  assert(!/submitAlibabaJob|awaitAlibabaJob|pollDashScopeTask/.test(fn), 'no task submit or poll on this transport');
  assert(/parseQwenMultimodalImage/.test(fn), 'the multimodal parser is used');
  assert(!/parseQwenAsyncImage|extractQwenImage/.test(fn), 'and the async parser cannot be reached from here');
  // Wan still uses the task lifecycle — the change is scoped to Qwen Image.
  const wan = src.slice(src.indexOf('export async function runWanVideo'));
  assert(/submitAlibabaJob/.test(wan) && /awaitAlibabaJob/.test(wan), 'Wan keeps its async lifecycle');
});

test('each transport has exactly one parser; drift fails instead of being masked', () => {
  const multimodal = { choices: [{ message: { content: [{ image: 'https://h.example/a.png' }] } }] };
  const asyncShape = { results: [{ url: 'https://h.example/b.png' }] };
  equal(parseQwenMultimodalImage(multimodal).urls, ['https://h.example/a.png'], 'multimodal parser reads its own shape');
  // ⚠️ The cross-protocol fallback is gone: the sync parser must NOT rescue an
  // async reply, because that is how endpoint/body drift stayed invisible.
  equal(parseQwenMultimodalImage(asyncShape).urls, [], 'and refuses the async shape');
  equal(parseQwenAsyncImage(multimodal).urls, [], 'the async parser refuses the multimodal shape');
  equal(parseQwenAsyncImage(asyncShape).urls, ['https://h.example/b.png'], 'and reads its own');
  // An unmatched reply reports the fields that were actually present.
  const none = parseQwenMultimodalImage({ task_status: 'SUCCEEDED', submit_time: 'x' });
  equal(none.shape, 'none', 'unmatched');
  assert(none.outputKeys.includes('submit_time'), 'and surfaces the real fields for diagnosis');
});

test('multi-output is preserved, and never silently truncated', () => {
  const two = parseQwenMultimodalImage({
    choices: [{ message: { content: [{ image: 'https://h.example/1.png' }, { image: 'https://h.example/2.png' }] } }],
  });
  equal(two.urls.length, 2, 'every returned image is kept');
  /* v6.4.4 correction — `n` is NOT sent on this contract (see the serializer
     test below). Multi-output here means the parser keeps everything the
     provider returns, not that we request a count the endpoint may ignore. */
  // References still ride the multimodal content parts.
  const refs = buildQwenImageSubmit(ctx, { model: 'qwen-image-3.0', prompt: 'p', images: ['a', 'b'] });
  const content = ((refs.body.input as Record<string, unknown>).messages as Array<Record<string, unknown>>)[0].content as unknown[];
  equal(content.length, 3, 'two references plus one text part');
});

// ── §3.4 canonical archive records, at the production callsite ──────────────

test('new creative pages write canonical outputUrl with no unsafe cast', () => {
  for (const f of ['src/pages/ProviderImage.tsx', 'src/pages/ProviderVideo.tsx']) {
    const raw = readFileSync(f, 'utf8');
    /* The defect: imageUrl/videoUrl forced through a cast, so the Gallery —
       which reads outputUrl — had a record it could not display.
       Comments are stripped before asserting: prose explaining why a cast is
       gone is not a cast, and a substring test that cannot tell them apart is
       not a test. Same lesson as the v6.4.3 ledger check. */
    const src = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert(!/as unknown as HistoryEntry/.test(src), `${f} no longer casts away the contract`);
    assert(/outputUrl: /.test(src), `${f} writes the canonical field`);
    assert(/const entry: HistoryEntry = \{/.test(src), `${f} is type-checked against the real shape`);
    // Required by the contract, and previously hidden by the cast.
    assert(/inputImageUrl: /.test(src), `${f} supplies the required input field`);
    // Metadata the plan asks to preserve.
    for (const field of ['provider', 'model', 'timestamp', 'originSurface']) {
      assert(new RegExp(`${field}[,:]`).test(src), `${f} preserves ${field}`);
    }
    assert(/providerRequestId/.test(src), `${f} preserves the provider request id where known`);
    assert(/costEstimated: true/.test(src), `${f} marks cost as unsettled rather than free`);
  }
  // The archived bytes, not the expiring provider URL, are what is stored.
  const img = readFileSync('src/pages/ProviderImage.tsx', 'utf8');
  assert(/outputUrl: uri/.test(img), 'the image record points at archived bytes');
  const vid = readFileSync('src/pages/ProviderVideo.tsx', 'utf8');
  assert(/outputUrl: archived/.test(vid), 'the video record points at archived bytes');
});

test('the canonical contract is what a Gallery consumer reads', () => {
  const types = readFileSync('src/types.ts', 'utf8');
  const entry = types.slice(types.indexOf('export interface HistoryEntry'), types.indexOf('export interface', types.indexOf('export interface HistoryEntry') + 10));
  assert(/\n  outputUrl: string;/.test(entry), 'outputUrl is required on the contract');
  assert(/\n  inputImageUrl: string;/.test(entry), 'so is inputImageUrl');
  assert(/providerRequestId\?: string;/.test(entry), 'provider request id is an optional contract field, not a cast-in extra');
});

// ── §3.1/§3.2 loader ────────────────────────────────────────────────────────

test('the provider accent reaches the loading overlay', () => {
  const shell = readFileSync('src/components/CloudStudio.tsx', 'utf8');
  const overlay = shell.slice(shell.indexOf('<LoadingOverlay'), shell.indexOf('/>', shell.indexOf('<LoadingOverlay')));
  assert(/accent=\{accent\}/.test(overlay), 'the shared shell supplies an accent');
  for (const f of ['src/pages/ProviderImage.tsx', 'src/pages/ProviderVideo.tsx']) {
    const src = readFileSync(f, 'utf8');
    assert(/accent=\{PROVIDER_TINT\[provider\]\}/.test(src), `${f} sources it from the provider registry`);
    assert(!/accent="#/.test(src), `${f} uses no colour literal`);
  }
});

test('async progress is truthful — lifecycle and elapsed, never an invented percentage', () => {
  const img = readFileSync('src/pages/ProviderImage.tsx', 'utf8');
  assert(/PHASE_LABEL/.test(img), 'lifecycle phases are named');
  for (const phase of ['submitting', 'queued', 'processing', 'retrieving']) {
    assert(img.includes(phase), `phase ${phase} exists`);
  }
  assert(/Math\.round\(elapsed \/ 1000\)/.test(img), 'elapsed time is shown');
  // The overlay's determinate mode is only for a real provider number.
  assert(!/percent:\s*Math|progress=\{Math\.min\(\d+, .*elapsed/.test(img), 'no percentage derived from elapsed time');
  const adapter = readFileSync('src/utils/alibaba.ts', 'utf8');
  assert(/percent\?: number;/.test(adapter), 'percent is optional on the progress type');
  assert(/Only when the provider actually returns one/.test(adapter), 'and documented as provider-sourced only');
});

// ── §5.2 result pane ────────────────────────────────────────────────────────

test('the shared result pane remains bounded-capable while v6.4.6 gives scroll to the shell', () => {
  const panel = readFileSync('src/components/ResultPanel.tsx', 'utf8');
  assert(/bounded\?: boolean;/.test(panel), 'bounding is opt-in so incumbents are untouched');
  assert(/result-panel-body/.test(panel), 'and is addressable from CSS');
  const current = readFileSync('src/styles/25-v648.css', 'utf8');
  assert(/\.main-content:has\([^}]*overflow:\s*auto/s.test(current), 'central shell owns current overflow');
  assert(/\.generation-shell \.result-panel[^}]*overflow:\s*visible/s.test(current), 'result pane does not trap the wheel');
  for (const f of ['src/pages/ProviderImage.tsx', 'src/pages/ProviderVideo.tsx']) {
    assert(/boundedResult/.test(readFileSync(f, 'utf8')), `${f} opts in`);
  }
});

// ── §8.1 provider errors ────────────────────────────────────────────────────

test('a long provider error becomes a summary plus disclosure, losing nothing', () => {
  const staged = 'The provider finished the work, but LocAI could not read the result. '
    + 'Response output carried: task_status, submit_time. '
    + 'This generation already ran, so it has been charged — retrying repeats the cost. '
    + '[Alibaba · qwen-image-3.0 · request task-abc · HTTP 403]';
  const { summary, detail, code } = splitProviderError(staged);
  assert(summary.length < 120, `summary is short: ${summary.length} chars`);
  assert(/could not read the result/.test(summary), 'and says what happened');
  equal(code, '403', 'status is surfaced separately');
  // Nothing is discarded — the request id is what resolves the next question.
  assert(detail.includes('task-abc'), 'the request id survives in the detail');
  assert(detail.includes('task_status'), 'as do the observed response fields');
  equal(splitProviderError('').summary, 'The request failed.', 'an empty message still reads sanely');
});

// ── §6.2/§6.3 navigation ────────────────────────────────────────────────────

test('same-provider navigation does not run a space transition', () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  const fn = app.slice(app.indexOf('function runSpaceTransition'), app.indexOf('setSpaceTransitioning(true);', app.indexOf('function runSpaceTransition')));
  assert(/if \(target === activeSpace\)/.test(fn), 'the same-space case is handled before the veil');
  assert(/if \(!landing \|\| landing === page\) return;/.test(fn), 'clicking the current child is a no-op');
  assert(/navigate\(landing\)/.test(fn), 'a sibling page navigates immediately');
  // The veil still runs for a real provider change.
  const after = app.slice(app.indexOf('function runSpaceTransition'));
  assert(/setSpaceTransitioning\(true\)/.test(after), 'a different space still transitions');
});

test('Accounts has its own provider identity, and Projects stays out of the map', () => {
  assert(isScopedDestination('accounts'), 'Accounts joined the destination map');
  assert(isScopedDestination('generate') && isScopedDestination('interact'), 'as did the original two');
  assert(!isScopedDestination('projects'), 'Projects is responder-driven and deliberately excluded');
  assert(!isScopedDestination('hub') && !isScopedDestination('compare'), 'Compare and Hub keep composite semantics');
  // Each destination remembers independently.
  let m = EMPTY_DESTINATION_MEMORY;
  m = rememberVisit(m, 'generate', 'xai', 'text-to-image');
  m = rememberVisit(m, 'interact', 'openai', 'gpt-chat');
  m = rememberVisit(m, 'accounts', 'gemini', 'gemini-account');
  equal(m.generate.activeProvider, 'xai', 'Generate keeps xAI');
  equal(m.interact.activeProvider, 'openai', 'Interact keeps GPT');
  equal(m.accounts.activeProvider, 'gemini', 'Accounts keeps its own');
  equal(resolveDestinationTarget(m, 'generate', ['xai', 'openai', 'gemini'])?.provider, 'xai',
    'and none of them repaint from another');
});

// ── result-asset authority, unchanged guarantees ────────────────────────────

test('the result-asset trust boundary still holds', () => {
  clearResultAssetGrants();
  const url = 'https://dashscope-result-jp.oss-ap-northeast-1.aliyuncs.com/a.png';
  assert(authorizeProviderResultAsset('Alibaba', url, 'req-1'), 'an observed URL is authorized');
  assert(checkResultAssetGrant(url).ok, 'and fetchable');
  assert(!checkResultAssetGrant('https://dashscope-result-jp.oss-ap-northeast-1.aliyuncs.com/other.png').ok,
    'a sibling object on the same host is refused');
  assert(!authorizeProviderResultAsset('Alibaba', 'http://h.example/a.png', 'x'), 'non-https refused');
  // One registration seam: the pages must not hand-roll a second one.
  for (const f of ['src/pages/ProviderImage.tsx', 'src/pages/ProviderVideo.tsx']) {
    assert(!/authorizeProviderResultAsset/.test(readFileSync(f, 'utf8')),
      `${f} does not register assets itself — the adapter does, from the authenticated response`);
  }
});


// ── §7.3 serializer strict / parser tolerant / UI transport-specific ────────

test('the sync transport serializes its owner-verified 1–6 output contract', () => {
  const plan = buildQwenImageSubmit(ctx, { model: 'qwen-image-3.0', prompt: 'p', n: 4 });
  const params = plan.body.parameters as Record<string, unknown>;
  equal(params.n, 4, 'n is serialized on the sync multimodal contract');
  // Fields that ARE confirmed for this body still travel.
  const withAll = buildQwenImageSubmit(ctx, {
    model: 'qwen-image-3.0', prompt: 'p', size: '1024x1024',
    negativePrompt: 'blurry', seed: 7, promptExtend: false, watermark: false,
  });
  const p2 = withAll.body.parameters as Record<string, unknown>;
  equal(p2.size, '1024*1024', 'size is sent, on the DashScope encoding');
  equal(p2.negative_prompt, 'blurry', 'negative prompt is sent');
  equal(p2.seed, 7, 'seed is sent');
});

test('the parser stays tolerant of more than one returned image', () => {
  // Strict serializer, tolerant parser: we do not ASK for more than one, but if
  // Alibaba returns more we keep every part and record the real count.
  const two = parseQwenMultimodalImage({
    choices: [{ message: { content: [{ image: 'https://h/1.png' }, { image: 'https://h/2.png' }] } }],
  });
  equal(two.urls.length, 2, 'every returned image part is kept');
  const across = parseQwenMultimodalImage({
    choices: [
      { message: { content: [{ image: 'https://h/1.png' }] } },
      { message: { content: [{ image: 'https://h/2.png' }] } },
    ],
  });
  equal(across.urls.length, 2, 'including across multiple choices');
});

test('the UI exposes the owner-verified 1–6 output contract', () => {
  const img = readFileSync('src/pages/ProviderImage.tsx', 'utf8');
  assert(/setCount|QWEN_IMAGE_MAX_N/.test(img), 'the 1-6 result picker is present');
  assert(/archived\.length > 1 \? \{ count: archived\.length \}/.test(img),
    'count is recorded from what returned, not from what was requested');
});

// ── §5.2/§5.3 all four Generate routes ──────────────────────────────────────

test('all four new Generate routes use the shared result pane and controls portal', () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  // Four routes, two components, one flatMap: covered by construction rather
  // than by four opt-ins that could drift apart.
  assert(/\(\['alibaba', 'zai'\] as const\)\.flatMap/.test(app), 'the four routes come from one mapping');
  for (const f of ['src/pages/ProviderImage.tsx', 'src/pages/ProviderVideo.tsx']) {
    const src = readFileSync(f, 'utf8');
    assert(/boundedResult/.test(src), `${f} bounds its result pane`);
  }
  const dualStart = app.indexOf('const dualControlPage');
  const dual = app.slice(dualStart, app.indexOf('].includes(page)', dualStart));
  for (const route of ['zai-image', 'zai-video', 'alibaba-image', 'alibaba-video']) {
    assert(dual.includes(`'${route}'`), `${route} opts into the shared portal`);
  }
  assert(/<ControlsSlotProvider slot=\{dualControlPage \? railControlsSlot : null\}/.test(app),
    'the route uses the existing controls slot');
  const shell = readFileSync('src/components/CloudStudio.tsx', 'utf8');
  assert(!/useGenerateRail|railKey/.test(shell), 'the page shell does not publish React nodes to an external store');
  const bar = readFileSync('src/components/FloatingCommandBar.tsx', 'utf8');
  assert(/useControlsSlot\(hostRef\)/.test(bar) && /createPortal\(/.test(bar),
    'the same control nodes are portaled into the rail');
});

test('archive records carry no dollar figure while the rate is unknown', () => {
  for (const f of ['src/pages/ProviderImage.tsx', 'src/pages/ProviderVideo.tsx']) {
    const raw = readFileSync(f, 'utf8');
    const src = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert(/costEstimated: true/.test(src), `${f} marks cost as an estimate, never settlement`);
    // An absent number reads as unknown; a zero reads as free.
    assert(!/\bcost:/.test(src), `${f} writes no dollar figure`);
    assert(!/estimatedCost:/.test(src), `${f} writes no modelled figure either`);
  }
});


// ── §7.2/§7.4 provider-native modes, from verified rules only ───────────────

test('Wan modes mirror the documented exclusion rather than the adapter types', () => {
  const page = readFileSync('src/pages/ProviderVideo.tsx', 'utf8');
  // The three legal shapes, named up front.
  for (const mode of ["'text'", "'frames'", "'reference'"]) {
    assert(page.includes(`wanSourceMode === ${mode}`), `mode ${mode} is offered`);
  }
  // The full verified reference set is exposed...
  for (const t of ['reference_image', 'reference_video', 'reference_audio']) {
    assert(page.includes(t), `${t} is exposed`);
  }
  // ...and `file`/`link` are NOT, despite the adapter type carrying them.
  assert(!/type: 'file'|type: 'link'/.test(page), 'file and link stay deferred');
  // Capacity comes from the provider limits, not a number typed into the page.
  assert(/WAN_MEDIA_LIMITS\.reference_image/.test(page), 'reference capacity reads the documented limit');
  assert(!/length: 10|length: 5\b/.test(page), 'no hardcoded capacity');
});

test('validateWanMedia stays the source of truth for legal combinations', () => {
  // Frames XOR references — the rule the modes exist to express.
  assert(validateWanMedia([{ type: 'first_frame', url: 'a' }, { type: 'reference_image', url: 'b' }]) !== null,
    'frames plus references is refused');
  assert(validateWanMedia([{ type: 'first_frame', url: 'a' }, { type: 'last_frame', url: 'b' }]) === null,
    'first and last frame together is legal');
  assert(validateWanMedia([
    { type: 'reference_image', url: 'a' }, { type: 'reference_video', url: 'b' }, { type: 'reference_audio', url: 'c' },
  ]) === null, 'the reference types combine');
  assert(validateWanMedia([], 'a prompt') === null, 'text-to-video needs no media');
  assert(validateWanMedia(Array.from({ length: WAN_MEDIA_LIMITS.reference_image + 1 }, () => ({ type: 'reference_image' as const, url: 'x' }))) !== null,
    'the documented reference cap is enforced');
  // The page validates through it rather than re-deriving the rule.
  const page = readFileSync('src/pages/ProviderVideo.tsx', 'utf8');
  assert(/validateWanMedia\(wanMedia, prompt\)/.test(page), 'the page asks the validator');
});

test('Wan exposes the remaining verified parameters', () => {
  const page = readFileSync('src/pages/ProviderVideo.tsx', 'utf8');
  for (const param of ['promptExtend', 'watermark', 'seed']) {
    assert(page.includes(param), `${param} is exposed`);
  }
  assert(/promptExtend,\n\s*watermark,/.test(page), 'and sent on the request');
});

test('CogVideoX modes are discoverable and its quality rule is enforced', () => {
  const page = readFileSync('src/pages/ProviderVideo.tsx', 'utf8');
  for (const mode of ["'text'", "'image'", "'frames'"]) {
    assert(page.includes(`zaiMode === ${mode}`) || page.includes(`setZaiMode(${mode})`), `CogVideoX mode ${mode}`);
  }
  /* Provider rule: first+last frame is accepted ONLY at speed quality. Selecting
     the mode picks speed, and choosing quality leaves the mode — rather than
     letting the request go out invalid. */
  assert(/setZaiMode\('frames'\); setZaiQuality\('speed'\)/.test(page), 'choosing frames selects speed');
  assert(/next === 'quality' && zaiMode === 'frames'/.test(page), 'choosing quality leaves the frames mode');
  // Its own duration rule, not xAI's and not Wan's.
  assert(/zaiDuration/.test(page) && !/DurationControl[\s\S]{0,200}zaiDuration/.test(page),
    'CogVideoX keeps its 5/10 enum rather than inheriting a slider');
});

// ── sidebar marker geometry, at the one authority ──────────────────────────

test('the selection marker is centred on the row it marks, at any row height', () => {
  const sidebar = readFileSync('src/components/StudioSidebar.tsx', 'utf8');
  // The fixed inset is gone: it was not a centring rule, and v6.4.4 made row
  // heights differ between provider parents and nested children.
  assert(!/host\.scrollTop \+ 4\}px/.test(sidebar), 'the constant 4px top inset is gone');
  assert(!/b\.height - 8/.test(sidebar), 'and the constant height reduction with it');
  assert(/\(b\.height - markerH\) \/ 2/.test(sidebar), 'the offset centres the two boxes');
  assert(/Math\.max\(MARKER_MIN, Math\.min\(MARKER_MAX/.test(sidebar), 'the bar is clamped for very tall and very short rows');
  // One indicator, not two.
  for (const f of ['src/styles/20-v643.css', 'src/styles/21-v6432.css']) {
    assert(!/\.nav-provider::before \{/.test(readFileSync(f, 'utf8')), `${f} no longer paints a second paddle`);
  }
  // And no per-row offsets were introduced to compensate.
  const css = readFileSync('src/styles/22-v644.css', 'utf8');
  assert(!/\.nav-item[^{]*\{[^}]*margin-top/.test(css), 'no per-row margin nudges');
});

// ── Account surface geometry ───────────────────────────────────────────────

test('the pinned rail occupies exactly the column reserved for it', () => {
  const css = readFileSync('src/styles/21-v6432.css', 'utf8');
  const zone = css.slice(css.indexOf('.app-shell[data-rail="on"] .srail-zone.pinned {'));
  /* A fixed element wider than its reserved grid track overhangs the page
     beneath — which is what cut off the new Account surfaces. */
  assert(/width: var\(--settings-rail-w/.test(zone.slice(0, 900)), 'the zone reads the physical rail width');
  assert(!/width: 300px/.test(zone.slice(0, 900)), 'and no longer a wider literal');
  const base = readFileSync('src/styles/01-base.css', 'utf8');
  assert(/--rail-w:\s*var\(--settings-rail-w\)/.test(base), 'the reserved track derives from that same variable');
  assert(/grid-template-columns:\s*var\(--sidebar-w\) minmax\(0, 1fr\) var\(--rail-w\)/.test(base),
    'the grid reserves it beside a shrink-safe center track');
});

test('new-provider Account pages are bounded and scroll their own content', () => {
  const css = readFileSync('src/styles/22-v644.css', 'utf8');
  assert(/\[data-page-mount\] > \.connections-page/.test(css), 'targets the real KeepAlive hook');
  assert(/overflow-y: auto/.test(css.slice(css.indexOf('[data-page-mount]'))), 'and gives the page its own scroller');
  const guard = readFileSync('src/components/CrashGuard.tsx', 'utf8');
  assert(/data-page-mount=\{where\}/.test(guard), 'which is the attribute KeepAlive actually sets');
  // Geometry only — the page itself is untouched.
  const page = readFileSync('src/pages/ProviderAccount.tsx', 'utf8');
  assert(/connections-page/.test(page), 'the Account page keeps its existing shell class');
});

console.log(`v6.4.4 contracts: ${passed}/${passed + (process.exitCode ? 1 : 0)} reported ($0).`);
