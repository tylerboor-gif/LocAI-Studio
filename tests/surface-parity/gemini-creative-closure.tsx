import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { GeminiOmniPage } from '../../src/pages/GeminiOmni';
import { GeminiVideoPage } from '../../src/pages/GeminiVideo';
import { GeminiImagePage } from '../../src/pages/GeminiImage';
import { CloudStudio } from '../../src/components/CloudStudio';
import { SourcePanel } from '../../src/components/SourcePanel';
import { FALLBACK_IMAGE, FALLBACK_VIDEO } from '../../src/utils/gemini';
import { uploadGeminiVideo } from '../../src/utils/geminiInteractions';
import { chooseFileRoute, prepareGeminiFile, listEgressReceipts, clearFileSession, GEMINI_FILE_LIMITS, LOCAI_FILE_ROUTING } from '../../src/utils/geminiFiles';
import { validateVeo, veoAllowedDurations, OMNI_RESOLUTIONS, buildOmniRequest, omniLineage } from '../../src/utils/generativeCapabilities';
import { runCompareGemini } from '../../src/utils/compareGemini';
import { geminiImageCapabilities } from '../../src/utils/generativeCapabilities';
import { searchSuggestionsOf } from '../../src/utils/geminiInteractionsEngine';
import { geminiImage } from '../../src/utils/gemini';
import { getRequestTrace } from '../../src/utils/requestTrace';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

// The pages use the browser's FileReader; Node has none. A minimal, behavior-faithful shim for the TEST environment only.
if (!('FileReader' in globalThis)) {
  (globalThis as any).FileReader = class {
    result: string | null = null; onload: (() => void) | null = null; onerror: ((e: unknown) => void) | null = null;
    readAsDataURL(b: Blob) { b.arrayBuffer().then(buf => { this.result = `data:${b.type};base64,${Buffer.from(buf).toString('base64')}`; this.onload?.(); }, e => this.onerror?.(e)); }
  };
}
type Call = { url: string; method: string; body?: any; headers?: Record<string, string> };
/** A scripted Google: Files API (resumable start + finalize), Interactions, and Veo. */
function google(interaction: unknown) {
  const calls: Call[] = []; const old = globalThis.fetch; let uploads = 0;
  globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
    const u = String(url); const body = init.body && typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({ url: u, method: init.method ?? 'GET', body, headers: init.headers as Record<string, string> });
    if (u === '/gemini/upload/v1beta/files') { uploads++; return new Response('', { status: 200, headers: { 'x-goog-upload-url': `https://generativelanguage.googleapis.com/upload/v1beta/files/u${uploads}` } }); }
    if (u.startsWith('/gemini/upload/v1beta/files/')) return new Response(JSON.stringify({ file: { name: `files/f${uploads}`, uri: `https://generativelanguage.googleapis.com/v1beta/files/f${uploads}`, state: 'ACTIVE' } }), { status: 200 });
    if (u.includes('predictLongRunning')) return new Response('{"error":{"message":"stop here"}}', { status: 400 });
    if (u.includes('/interactions')) return new Response(JSON.stringify(interaction), { status: 200, headers: { 'content-type': 'application/json' } });
    return new Response('{}', { status: 404 });
  }) as typeof fetch;
  return { calls, uploads: () => uploads, restore: () => { globalThis.fetch = old; } };
}
const tick = (ms = 60) => new Promise(r => setTimeout(r, ms));
/** Wait for the REAL completion condition (not a fixed sleep). */
const until = async (cond: () => boolean, ms = 16_000) => { const end = Date.now() + ms; while (!cond() && Date.now() < end) await tick(50); return cond(); };
const options = (n: TestRenderer.ReactTestInstance) => n.findAll(o => o.type === 'option');
const selectWith = (r: TestRenderer.ReactTestRenderer, value: string) => r.root.findAll(n => n.type === 'select').find(x => options(x).some(o => String(o.props.value) === value))!;
const flat = (n: unknown): string => typeof n === 'string' ? n : Array.isArray(n) ? n.map(flat).join('') : n && typeof n === 'object' ? flat((n as { children?: unknown; props?: { children?: unknown } }).children ?? (n as { props?: { children?: unknown } }).props?.children) : '';
const video = () => new File([new Uint8Array(4096).fill(7)], 'harbour.mp4', { type: 'video/mp4' });

/* ── shared Files service (plan §10) ───────────────────────────────────────── */
proves({ claim: 'gemini.files.shared_service', id: 'v67.files.routes_are_decided_by_one_authority', evidence: 'production-behavior', sourceRef: 'geminiFiles.chooseFileRoute / GEMINI_FILE_LIMITS / LOCAI_FILE_ROUTING' }, () => {
  const L = GEMINI_FILE_LIMITS; const P = LOCAI_FILE_ROUTING; const MB = 1024 * 1024;
  // PROVIDER capability, as Google documents it — recorded once, dated, not scattered across pages
  assert.deepEqual([L.inlineMaxBytes / MB, L.pdfInlineMaxBytes / MB, L.fileApiMaxBytes / MB / 1024, L.fileApiProjectStorageBytes / MB / 1024, L.fileApiRetentionHours], [100, 50, 2, 20, 48]);
  assert.match(L.asOf, /^\d{4}-\d{2}-\d{2}$/); assert.ok(L.source.length > 10);
  // LocAI PRODUCT POLICY is a separate, smaller number — never mistaken for the provider's limit
  assert.equal(P.inlineThresholdBytes / MB, 20); assert.ok(P.inlineThresholdBytes < L.inlineMaxBytes);
  assert.equal(chooseFileRoute({ bytes: 1_000, mime: 'image/png' }).route, 'inline', 'a small image is sent inline, not uploaded');
  assert.equal(chooseFileRoute({ bytes: 30 * MB, mime: 'image/png' }).route, 'files-api', '30 MB is within Google’s 100 MB inline limit but above LocAI’s routing threshold');
  assert.match(chooseFileRoute({ bytes: 30 * MB, mime: 'image/png' }).reason, /provider allows 104857600/, 'and the reason states both numbers');
  assert.equal(chooseFileRoute({ bytes: 30 * MB, mime: 'image/png' }, L, { inlineThresholdBytes: L.inlineMaxBytes }).route, 'inline', 'the policy is the only thing that routed it away — with policy = provider limit it is inline');
  assert.equal(chooseFileRoute({ bytes: 60 * MB, mime: 'application/pdf' }, L, { inlineThresholdBytes: 200 * MB }).route, 'files-api', 'a PDF above Google’s 50 MB PDF limit cannot go inline even under a permissive policy');
  assert.equal(chooseFileRoute({ bytes: 1_000, mime: 'application/pdf' }).route, 'inline');
  assert.equal(chooseFileRoute({ bytes: 1_000, mime: 'video/mp4' }).route, 'inline', 'small video follows the shared inline preference; APIs requiring a URI explicitly requireRemote');
  assert.equal(chooseFileRoute({ bytes: L.fileApiMaxBytes + 1, mime: 'video/mp4' }).route, 'too-large');
  assert.equal(chooseFileRoute({ bytes: 9e9, mime: 'video/mp4', suppliedUri: 'https://example.test/v.mp4' }).route, 'supplied-uri', 'an explicitly supplied URI is never re-uploaded');
});

await provesAsync({ claim: ['gemini.files.shared_service', 'gemini.files.egress_receipt'], id: 'v67.files.upload_receipt_and_reuse_via_production_uploader', evidence: ['production-callsite', 'production-behavior', 'artifact'], sourceRef: 'geminiInteractions.uploadGeminiVideo → geminiFiles.prepareGeminiFile' }, async () => {
  clearFileSession(); const g = google({}); const seen: string[] = [];
  try {
    const f = video();
    const uri1 = await uploadGeminiVideo('k', f, undefined, 'Video → Image', 'gallery:abc');
    assert.equal(g.uploads(), 1); assert.match(uri1, /\/files\/f1$/);
    const r = listEgressReceipts().at(-1)!;
    // the local-first EGRESS RECEIPT (plan §10.3): every field the plan lists
    assert.deepEqual([r.localSource, r.mime, r.bytes, r.provider, r.requiredBy], ['gallery:abc', 'video/mp4', 4096, 'google-gemini-files', 'Video → Image']);
    assert.equal(r.googleFileName, 'files/f1'); assert.equal(r.googleFileUri, uri1);
    assert.match(r.sha256, /^[0-9a-f]{64}$/); assert.equal(r.retentionHours, 48); assert.match(r.uploadedAt, /^\d{4}-\d{2}-\d{2}T/);
    // reuse: the same bytes in the same session are NOT re-uploaded
    const uri2 = await uploadGeminiVideo('k', video(), undefined, 'Omni video edit');
    assert.equal(uri2, uri1); assert.equal(g.uploads(), 1, 'identical bytes reuse the live Google File'); assert.equal(listEgressReceipts().length, 1); assert.equal(listEgressReceipts()[0].reusedBy, 1);
    // …but never a stale reference: past the retention window (minus margin) it uploads again
    const later = await prepareGeminiFile('k', video(), { feature: 'x', requireRemote: true, now: () => Date.parse(r.uploadedAt) + 47 * 3_600_000 });
    assert.equal(later.reused, false); assert.equal(g.uploads(), 2, 'a reference about to expire is not trusted');
    // a small image goes INLINE — no upload, no egress receipt
    const before = listEgressReceipts().length; seen.push(String(g.uploads()));
    const img = await prepareGeminiFile('k', new File([new Uint8Array(100)], 'a.png', { type: 'image/png' }), { feature: 'ref' });
    assert.equal(img.route, 'inline'); assert.ok(img.part.data); assert.equal(g.uploads(), 2); assert.equal(listEgressReceipts().length, before);
  } finally { g.restore(); }
});

/* ── Omni page: current controls + local lineage (plan §11) ───────────────── */
const OMNI_REPLY = { id: 'v1b_omni_1', status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'video', mime_type: 'video/mp4', data: 'AAAA' }] }],
  usage: { total_input_tokens: 200, output_tokens_by_modality: [{ modality: 'video', tokens: 5792 * 2 }] } };

await provesAsync({ claim: ['gemini.omni.current_controls', 'gemini.omni.local_lineage', 'gemini.files.egress_receipt', 'gemini.omni.guidance_truth', 'gemini.generate.current_lifecycle_models'], id: 'v67.omni.page_resolution_lineage_and_egress', evidence: ['production-mount', 'production-behavior', 'wire-request', 'production-callsite', 'artifact'], sourceRef: 'pages/GeminiOmni → buildOmniRequest / runGeminiInteraction / geminiFiles / omniLineage' }, async () => {
  clearFileSession(); const g = google(OMNI_REPLY); const entries: any[] = [];
  try {
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<GeminiOmniPage apiKey="k" onGenerated={e => entries.push(e)} onSpend={() => {}} onSavePrompt={() => {}} />); });
    const tips=flat(r.root.findByType(CloudStudio).props.tips.props.items);
    assert.match(tips,/Veo/); assert.match(tips,/48 hours/); assert.match(tips,/5,792/); assert.match(tips,/preflight is Unknown/);
    assert.deepEqual(r.root.findAllByType('option').filter(o=>String(o.props.value).startsWith('gemini-omni')).map(o=>o.props.value),['gemini-omni-1.1-flash']);
    const res = r.root.findAll(n => n.type === 'select' && n.props['aria-label'] === 'Resolution')[0];
    assert.deepEqual(options(res).map(o => o.props.value), [...OMNI_RESOLUTIONS], 'the four GA resolutions are offered');
    assert.deepEqual([...OMNI_RESOLUTIONS], ['360p', '720p', '1080p', '4K']);
    assert.equal(res.props.value, '720p');
    assert.equal(r.root.findAll(n => n.type === 'input' && /duration/i.test(String(n.props['aria-label'] ?? n.props.placeholder ?? ''))).length, 0, 'NO duration control — the request schema has none (plan §11.3)');
    await act(async () => { res.props.onChange({ target: { value: '1080p' } }); });
    await act(async () => { r.root.findByType(SourcePanel).props.onFile(video()); });
    await act(async () => { r.root.findByType(CloudStudio).props.onPromptChange('slow dusk over the harbour'); });
    await act(async () => { r.root.findByType(CloudStudio).props.onGenerate(); await until(() => entries.length === 1); });
    // wire: the chosen resolution reaches the request; no invented duration field; state policy explicit
    const post = g.calls.find(c => c.url.includes('/interactions') && c.method === 'POST')!;
    assert.equal(post.body.response_format.resolution, '1080p'); assert.equal(post.body.response_format.type, 'video');
    assert.equal(post.body.store, true); assert.equal(JSON.stringify(post.body).includes('duration'), false, 'no duration_seconds-style parameter is invented');
    assert.equal(post.body.input[0].type, 'video'); assert.match(post.body.input[0].uri, /\/files\/f1$/, 'the uploaded video rides the shared Files service');
    // the Gallery record (the ARTIFACT) carries independent lineage
    assert.equal(entries.length, 1, 'the page produced a Gallery record; page said: ' + flat(r.toJSON()).slice(0, 400)); const e = entries[0]; const s = JSON.parse(e.settings); const L = s.lineage;
    assert.equal(e.resolution, '1080p'); assert.equal(e.originSurface, 'gemini-omni');
    assert.deepEqual([L.model, L.resolution, L.task, L.durationSeconds, L.stateMode], ['gemini-omni-1.1-flash', '1080p', 'video-edit', 'unspecified', 'provider-stateful (store:true)']);
    assert.equal(L.providerInteractionId, 'v1b_omni_1'); assert.equal(L.previousInteractionId, undefined); assert.equal(L.parentGalleryId, undefined);
    assert.deepEqual([L.sources[0].kind, L.sources[0].name, L.sources[0].bytes, L.sources[0].mime], ['local-video', 'harbour.mp4', 4096, 'video/mp4']);
    assert.match(L.sources[0].googleFile.uri, /\/files\/f1$/); assert.equal(L.cost.confidence, 'derived'); assert.ok(L.cost.usd > 0);
    assert.equal(listEgressReceipts().at(-1)!.requiredBy, 'Omni video edit', 'the egress receipt names the feature that required it');
    await act(async () => r.unmount());
  } finally { g.restore(); }
});

proves({ claim: 'gemini.omni.current_controls', id: 'v67.omni.request_resolution_is_validated', evidence: ['production-behavior', 'wire-request'], sourceRef: 'generativeCapabilities.buildOmniRequest / omniLineage' }, () => {
  for (const res of OMNI_RESOLUTIONS) assert.equal(buildOmniRequest('p', undefined, undefined, undefined, res).response_format.resolution, res);
  assert.throws(() => buildOmniRequest('p', undefined, undefined, undefined, '8k' as never), /Unsupported Omni resolution/);
  const edit = omniLineage({ parentGalleryId: 'g1', providerInteractionId: 'i2', previousInteractionId: 'i1', model: 'gemini-omni-1.1-flash', resolution: '720p', receipt: { usd: 0.2, confidence: 'derived' }, storeTrue: true, now: () => 0 });
  assert.equal(edit.task, 'edit-previous'); assert.equal(edit.parentGalleryId, 'g1'); assert.equal(edit.recordedAt, '1970-01-01T00:00:00.000Z');
});

/* ── Veo page: duration contract (plan §12.2/12.3) ─────────────────────────── */
await provesAsync({ claim: 'gemini.veo.duration_contract', id: 'v67.veo.page_offers_only_valid_durations_and_sends_the_choice', evidence: ['production-mount', 'production-behavior', 'wire-request'], sourceRef: 'pages/GeminiVideo → veoAllowedDurations / validateVeo / veoGenerate' }, async () => {
  const g = google({});
  try {
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<GeminiVideoPage apiKey="k" models={FALLBACK_VIDEO} onGenerated={() => {}} onSpend={() => {}} />); });
    const dur = () => r.root.findAll(n => n.type === 'select' && n.props['aria-label'] === 'Duration')[0];
    const enabled = () => options(dur()).filter(o => !o.props.disabled).map(o => Number(o.props.value));
    assert.deepEqual(options(dur()).map(o => Number(o.props.value)), [4, 6, 8]); assert.deepEqual(enabled(), [4, 6, 8]);
    await act(async () => { dur().props.onChange({ target: { value: '6' } }); });
    assert.equal(dur().props.value, 6);
    await act(async () => { selectWith(r, '1080p').props.onChange({ target: { value: '1080p' } }); });
    assert.deepEqual(enabled(), [8], '1080p requires the 8-second setting: the invalid choices are not offered');
    assert.equal(dur().props.value, 8, 'a choice that becomes invalid snaps to the valid one — it is not left for Google to reject');
    await act(async () => { selectWith(r, '720p').props.onChange({ target: { value: '720p' } }); });
    await act(async () => { dur().props.onChange({ target: { value: '6' } }); });
    await act(async () => { r.root.findByType(CloudStudio).props.onPromptChange('a lighthouse in fog'); });
    await act(async () => { r.root.findByType(CloudStudio).props.onGenerate(); await tick(120); });
    const veo = g.calls.find(c => c.url.includes('predictLongRunning'))!;
    assert.equal(veo.body.parameters.durationSeconds, 6, 'the chosen duration reaches the request');
    assert.equal(veo.body.parameters.resolution, '720p');
    await act(async () => r.unmount());
  } finally { g.restore(); }
});

proves({ claim: ['gemini.veo.duration_contract', 'gemini.veo.constraint_validation'], id: 'v67.veo.duration_constraints_are_enforced', evidence: 'production-behavior', sourceRef: 'generativeCapabilities.validateVeo / veoAllowedDurations' }, () => {
  assert.deepEqual(veoAllowedDurations({ resolution: '720p' }), [4, 6, 8]);
  assert.deepEqual(veoAllowedDurations({ resolution: '1080p' }), [8]); assert.deepEqual(veoAllowedDurations({ resolution: '4k' }), [8]);
  assert.deepEqual(veoAllowedDurations({ resolution: '720p', refs: 1 }), [8]); assert.deepEqual(veoAllowedDurations({ resolution: '720p', extension: true }), [8]);
  assert.doesNotThrow(() => validateVeo('veo-3.1-generate-preview', '720p', false, 0, 4));
  assert.throws(() => validateVeo('veo-3.1-generate-preview', '720p', false, 0, 5), /4, 6 or 8 seconds/);
  assert.throws(() => validateVeo('veo-3.1-generate-preview', '720p', false, 2, 6), /reference images require an 8-second clip/);
  assert.throws(() => validateVeo('veo-3.1-generate-preview', '1080p', false, 0, 6), /1080p and 4K require an 8-second clip/);
  assert.throws(() => validateVeo('veo-3.1-generate-preview', '4k', false, 0, 4), /1080p and 4K require an 8-second clip/);
  assert.throws(() => validateVeo('veo-3.1-generate-preview', '720p', true, 0, 6), /extension requires the provider’s 8-second setting/);
  assert.doesNotThrow(() => validateVeo('veo-3.1-generate-preview', '720p', true, 0, 8));
});

/* ── Image page: Web/Image Search grounding + video → image (plan §9.4/9.7) ── */
const IMG_REPLY = { id: 'v1b_img_s', status: 'completed', steps: [
  { type: 'google_search_call', id: 's1', signature: 'a', arguments: { queries: ['harbour lighthouse'] } },
  { type: 'google_search_result', call_id: 's1', signature: 'b', result: [{ search_suggestions: '<div class="chips">harbour lighthouse</div>' }] },
  { type: 'model_output', content: [{ type: 'image', mime_type: 'image/png', data: 'iVBORw0KGgo=' }] }],
  usage: { total_input_tokens: 50, output_tokens_by_modality: [{ modality: 'image', tokens: 1120 }] } };

await provesAsync({ claim: ['gemini.image.search_grounding', 'gemini.image.video_input', 'gemini.files.shared_service'], id: 'v67.image.page_search_grounding_and_video_input', evidence: ['production-callsite', 'production-behavior', 'wire-request'], sourceRef: 'pages/GeminiImage → runGeminiInteraction / geminiFiles / provider suggestions' }, async () => {
  clearFileSession(); const g = google(IMG_REPLY);
  try {
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<GeminiImagePage variant="generate" apiKey="k" models={FALLBACK_IMAGE} onGenerated={() => {}} onSpend={() => {}} onSavePrompt={() => {}} />); });
    const toggle = (label: string) => r.root.findAll(n => n.type === 'button' && flat(n.children) === label)[0];
    assert.ok(toggle('Web search') && toggle('Image search'), 'Web search and Image search toggles are offered for this model');
    for (const l of ['Web search', 'Image search']) await act(async () => { toggle(l).props.onClick(); });
    assert.equal(toggle('Web search').props['aria-pressed'], true); assert.equal(toggle('Image search').props['aria-pressed'], true);
    const fileInput = r.root.findAll(n => n.type === 'input' && n.props.type === 'file' && n.props.accept === 'video/*')[0];
    await act(async () => { fileInput.props.onChange({ target: { files: [video()] }, currentTarget: { value: '' } }); });
    await act(async () => { r.root.findByType(CloudStudio).props.onPromptChange('the harbour at dusk'); });
    const isPost = (c: Call) => c.url.includes('/interactions') && c.method === 'POST';
    await act(async () => { r.root.findByType(CloudStudio).props.onGenerate(); await until(() => g.calls.some(isPost)); await tick(400); });
    const post = g.calls.find(isPost)!;
    assert.ok(post, 'the request was sent; page said: ' + flat(r.toJSON()).slice(0, 500));
    assert.equal(post.url, '/gemini/v1beta/interactions', 'Image Search and video input have no affirmative stable-v1 proof ⇒ v1beta');
    const search = post.body.tools.find((t: any) => t.type === 'google_search');
    assert.ok(search.search_types.includes('image_search') && search.search_types.includes('web_search'), 'Web AND Image Search grounding are requested');
    assert.equal(post.body.store, false, 'a one-shot image request is not retained by Google');
    const vid = post.body.input.find((x: any) => x.type === 'video');
    assert.equal(vid.uri, undefined); assert.ok(vid.data, 'small video uses shared inline routing'); assert.equal(vid.mime_type, 'video/mp4');
    assert.equal(g.uploads(), 0); assert.equal(listEgressReceipts().length, 0, 'inline input creates no Files upload receipt');
    const needs = getRequestTrace().filter(t => t.model === 'gemini-3.1-flash-image').at(-1)!.transport!.needs;
    for (const n of ['google-search', 'image-search', 'video-input']) assert.ok(needs.includes(n as never), `the transport receipt records ${n}`);
    // PROVIDER-REQUIRED attribution is rendered, not dropped
    const findFrame = () => r.root.findAll(n => n.props?.title === 'Google Search suggestions')[0];
    await act(async () => { await until(() => !!findFrame(), 16_000); });
    const frame = findFrame();
    assert.ok(frame, 'the provider-required suggestions are rendered; page said: ' + flat(r.toJSON()).slice(0, 500));
    assert.match(String(frame.props.srcDoc), /harbour lighthouse/); assert.equal(frame.props.sandbox, 'allow-popups allow-popups-to-escape-sandbox');
    assert.match(flat(r.toJSON()), /Search attribution/, 'and the grounding metadata is available beside it');
    await act(async () => r.unmount());
  } finally { g.restore(); }
});

/* ── Compare keeps Gemini as a participant through the shared resolver (plan §8.5) ── */
await provesAsync({ claim: 'gemini.surface.compare_preserved', id: 'v67.compare.gemini_participant_through_the_shared_resolver', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'utils/compareGemini.runCompareGemini (called by pages/Compare) → geminiTurn' }, async () => {
  const g = google({ id: 'v1_c', status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: 'Gemini says hello.' }] }], usage: { total_input_tokens: 20, total_output_tokens: 5 } });
  try {
    const out = await runCompareGemini({ key: 'k', model: 'gemini-3.8-flash', prompt: 'compare me', systemPrompt: ' be terse ', xaiTemp: 0.9, tools: { webSearch: true, codeInterpreter: false, urlContext: false }, trace: { actionId: 'act-compare-v67', surface: 'compare-chat', kind: 'initial' } });
    const post = g.calls.find(c => c.url.includes('/interactions'))!;
    assert.equal(post.url, '/gemini/v1/interactions', 'the same Interactions authority as every surface');
    assert.equal(post.body.system_instruction, 'be terse'); assert.deepEqual(post.body.tools, [{ type: 'google_search' }]);
    assert.equal(post.body.generation_config?.temperature, undefined, 'Compare’s shared temperature is gated for a model that removed it');
    assert.equal(post.body.temperature, undefined);
    assert.equal(post.body.store, false); assert.equal(post.body.input.at(-1).content[0].text, 'compare me');
    assert.equal(out.text, 'Gemini says hello.'); assert.equal(typeof out.costUsd, 'number', 'and the reply carries an exact settled cost for Compare’s column');
    const row = getRequestTrace().find(t => t.actionId === 'act-compare-v67')!;
    assert.equal(row.surface, 'compare-chat'); assert.equal(row.transport?.label, 'Interactions · v1 · local state');
  } finally { g.restore(); }
});

/* ── Image reference fidelity contract (plan §9.6) ─────────────────────────── */
await provesAsync({ claim: 'gemini.image.reference_contract', id: 'v67.image.reference_budgets_differ_per_model', evidence: ['production-mount', 'production-behavior'], sourceRef: 'generativeCapabilities.geminiImageCapabilities → pages/GeminiImage reference counter' }, async () => {
  // the documented budgets, per model — "14 refs" is no longer one thing
  const cap = (id: string) => geminiImageCapabilities(id).references;
  assert.deepEqual(cap('gemini-3.1-flash-image'), { object: 10, character: 4 });
  assert.deepEqual(cap('gemini-3-pro-image'), { object: 6, character: 5 });
  assert.deepEqual(cap('gemini-3.1-flash-lite-image'), { object: 14, character: 0 });
  assert.equal(cap('gemini-2.5-flash-image').object, 3);
  for (const m of FALLBACK_IMAGE) assert.equal(m.maxRefs, geminiImageCapabilities(m.id).maxRefs, `${m.id}: the static roster agrees with the capability authority`);
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<GeminiImagePage variant="edit" apiKey="k" models={FALLBACK_IMAGE} onGenerated={() => {}} onSpend={() => {}} onSavePrompt={() => {}} />); });
  const counter = () => flat(r.toJSON()).match(/\d+\/(\d+) object refs/)?.[1];
  assert.equal(counter(), '10', 'Nano Banana 2 offers its 10-object-reference budget');
  await act(async () => { selectWith(r, 'gemini-3-pro-image').props.onChange({ target: { value: 'gemini-3-pro-image' } }); });
  assert.equal(counter(), '6', 'Nano Banana Pro offers 6 — the composer shows the model’s real budget');
  await act(async () => { selectWith(r, 'gemini-3.1-flash-lite-image').props.onChange({ target: { value: 'gemini-3.1-flash-lite-image' } }); });
  assert.equal(counter(), '14', 'Nano Banana 2 Lite offers 14');
  await act(async () => r.unmount());
  // the shared helper refuses an over-budget request before any network call
  const g = google({});
  try {
    const seven = Array.from({ length: 7 }, () => new Blob([new Uint8Array(4)], { type: 'image/png' }));
    await assert.rejects(geminiImage({ key: 'k', model: 'gemini-3-pro-image', prompt: 'x', sources: seven }), /At most 6 references/);
    assert.equal(g.calls.length, 0);
  } finally { g.restore(); }
});

proves({ claim: 'gemini.image.search_grounding', id: 'v67.image.suggestions_read_from_every_documented_shape', evidence: 'production-behavior', sourceRef: 'geminiInteractionsEngine.searchSuggestionsOf' }, () => {
  assert.deepEqual(searchSuggestionsOf({ type: 'google_search_result', result: [{ search_suggestions: '<a/>' }] }), ['<a/>']);
  assert.deepEqual(searchSuggestionsOf({ type: 'google_search_result', result: { search_suggestions: '<b/>' } }), ['<b/>']);
  assert.deepEqual(searchSuggestionsOf({ type: 'google_search_result', search_suggestions: '<c/>' }), ['<c/>']);
  assert.deepEqual(searchSuggestionsOf({ type: 'google_search_result', result: [] }), [], 'absent stays absent — nothing invented');
});

finishEvidenceSuite('v6.7 closure — Files service, Omni controls + lineage, Veo durations, Image search + video input, Compare');
