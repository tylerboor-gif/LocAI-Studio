// v6.6.6.9 WS-C — ONE read-only Repository Intelligence, consumed by Interact,
// Projects and Roundtable in their own UX; never the whole repository, never writes.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { buildLocaiSourceContext, prepareLocaiDigest, parseSeatReadRequests, serveSeatReads } from '../../src/utils/locaiSourceContext';
import { setRepoTransport, launcherRepoTransport, type RepoSearchResult } from '../../src/utils/repoIntel';
import { LocaiSourceControl, SourceReceiptChip } from '../../src/components/LocaiSourceControl';
import { buildSystemPrompt } from '../../src/utils/projectChat';
import { LocaiSourceCard } from '../../src/components/ProjectWorkspace';
import { renderRoundtableHandoff } from '../../src/utils/handoffEnvelope';
import { readFileSync } from 'node:fs';
import { newProject } from '../../src/utils/projectChat';
import { provesAsync, proves, provesStatic, finishEvidenceSuite } from '../support/evidence';

const RAW = 'export function newModelsSecretBody() { return 42; }';
const SEARCH: RepoSearchResult = { snapshot: 'snap000aaaa1', indexedAt: 1, query: 'q', files: 1, lines: 12, readOnly: true, hits: [{ path: 'src/components/NewModelsIndicator.tsx', hash: 'h1', startLine: 40, endLine: 51, symbol: 'NewModelsIndicator', reason: 'symbol', text: RAW }] };
const calls = { search: 0, read: [] as Array<{ path: string; start?: number; end?: number }> };
setRepoTransport({
  status: async () => ({ snapshot: 'snap000aaaa1', indexedAt: 1, files: 900, readOnly: true, operations: ['status', 'search', 'read'] }),
  search: async () => { calls.search++; return SEARCH; },
  read: async (path, start = 1, end = 80) => {
    calls.read.push({ path, start, end });
    if (path.includes('..') || path === 'node_modules/x.js') throw new Error('refused');
    return { snapshot: 'snap000aaaa1', path, hash: 'h2', startLine: start, endLine: Math.min(end, start + 79), text: 'pinned body', readOnly: true };
  },
});
const reset = () => { calls.search = 0; calls.read = []; };

await provesAsync({ claim: 'surfaces.locai_source', id: 'v6669.c.gate_pins_digest', evidence: 'production-behavior', sourceRef: 'utils/locaiSourceContext.buildLocaiSourceContext' }, async () => {
  reset();
  assert.equal(await buildLocaiSourceContext('Why is the LocAI popover overflowing?', { mode: 'off' }), null, 'Off: nothing');
  assert.equal(await buildLocaiSourceContext('Why is the popover overflowing?', { mode: 'auto' }), null, 'no LocAI, not armed: nothing');
  assert.equal(calls.search, 0, 'the index was never queried');
  const r = (await buildLocaiSourceContext('Why is the LocAI New Models popover overflowing?', { mode: 'auto' }))!;
  assert.equal(calls.search, 1); assert.ok(r.retrieved);
  assert.match(r.context, /^\[LocAI Source · read only · snapshot snap000aaaa1 · 1 file \/ 12 relevant lines\]/);
  assert.match(r.context, /You cannot edit the repository/);
  // Pin: the pinned REFS (bounded), even on a turn that does not retrieve — never the repository.
  reset();
  const pinned = (await buildLocaiSourceContext('thanks', { mode: 'auto', pins: [{ kind: 'repository', path: 'src/utils/exactPricing.ts', lineStart: 130, lineEnd: 400, repositorySnapshot: 'snap000aaaa1' }] }))!;
  assert.equal(calls.search, 0); assert.deepEqual(calls.read, [{ path: 'src/utils/exactPricing.ts', start: 130, end: 209 }], 'Pin reads exactly the pinned range, capped at 80 lines');
  assert.match(pinned.context, /PINNED src\/utils\/exactPricing\.ts:130-209/);
  // Deep Work: a SUBSYSTEM MAP (paths, ranges, symbols) — no raw source — that later turns carry.
  reset();
  const digest = await prepareLocaiDigest('New Models popover');
  assert.match(digest.text, /^src\/components\/NewModelsIndicator\.tsx · lines 40-51 · symbols NewModelsIndicator$/);
  assert.ok(!digest.text.includes(RAW), 'the digest is a map, not the raw repository');
  const later = (await buildLocaiSourceContext('ok, and then?', { mode: 'auto', digest }))!;
  assert.match(later.context, /SUBSYSTEM DIGEST "New Models popover" \(snapshot snap000aaaa1\)/);
  assert.ok(!later.context.includes(RAW), 'a later turn carries the digest, not raw source');
});

await provesAsync({ claim: 'surfaces.locai_source', id: 'v6669.c.roundtable_seat_reads', evidence: 'production-behavior', sourceRef: 'locaiSourceContext.parseSeatReadRequests / serveSeatReads' }, async () => {
  const reqs = parseSeatReadRequests('I need more. [[locai-read src/utils/hub.ts:120-900]] and [[locai-read src/a.ts]] and [[locai-read src/b.ts:1-5]] and [[locai-read ../../etc/passwd:1-5]]');
  assert.deepEqual(reqs, [{ path: 'src/utils/hub.ts', start: 120, end: 199 }, { path: 'src/a.ts', start: 1, end: 80 }], 'at most 2 per seat, each ≤ 80 lines');
  assert.deepEqual(parseSeatReadRequests('[[locai-read ../secret.ts:1-5]]'), [], 'traversal is never requested');
  reset();
  const served = await serveSeatReads([{ path: 'src/utils/hub.ts', start: 120, end: 199 }, { path: 'node_modules/x.js', start: 1, end: 5 }], 'Claude');
  assert.match(served.blocks[0], /^--- Claude requested src\/utils\/hub\.ts:120-199 · LocAI Source · read only · snapshot snap000aaaa1 ---/);
  assert.match(served.blocks[1], /refused \(outside the LocAI source index\)/);
  assert.equal(served.refs[0].seat, 'Claude', 'the seat is recorded in the provenance ref');
});

proves({ claim: 'surfaces.locai_source', id: 'v6669.c.full_files_never_repo', evidence: 'production-behavior', sourceRef: 'projectChat.buildSystemPrompt(filesMode full) — LocAI Source is not a project file' }, () => {
  const p = newProject('RT'); p.files = [{ id: 'f1', name: 'notes.md', text: 'project notes body', bytes: 18 } as never];
  (p as { locaiSource?: unknown }).locaiSource = { mode: 'armed', pins: [{ kind: 'repository', path: 'src/utils/hub.ts', lineStart: 1, lineEnd: 80 }], lastRefs: [{ kind: 'repository', path: 'src/utils/hub.ts' }] };
  const full = buildSystemPrompt(p, undefined, { filesMode: 'full' });
  assert.ok(full.includes('project notes body'), 'full mode sends PROJECT files');
  assert.ok(!full.includes('src/utils/hub.ts') && !full.includes(RAW), 'the repository is never a "full file" to every seat');
});

proves({ claim: 'surfaces.locai_source', id: 'v6669.c.no_write_surface', evidence: 'production-behavior', sourceRef: 'utils/repoIntel RepoTransport (status/search/read only)' }, () => {
  assert.deepEqual(Object.keys(launcherRepoTransport).sort(), ['list', 'read', 'search', 'status'], 'thinking surfaces get read-only operations — no write/patch/run/package');
});

await provesAsync({ claim: 'surfaces.locai_source', id: 'v6669.c.control_and_receipt', evidence: 'production-mount', sourceRef: 'components/LocaiSourceControl + SourceReceiptChip' }, async () => {
  const seen: string[] = []; let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<><LocaiSourceControl mode="auto" onChange={m => seen.push(m)} surface="interact" /><SourceReceiptChip receipt="LocAI Source · read only · snapshot abc · 1 file / 3 relevant lines" /></>); });
  const btn = (m: string) => r.root.findAll(n => n.type === 'button' && n.props['data-locai-mode'] === m)[0];
  assert.equal(btn('auto').props['aria-checked'], true, 'available but unarmed by default');
  await act(async () => { btn('armed').props.onClick(); btn('off').props.onClick(); });
  assert.deepEqual(seen, ['armed', 'off'], 'owner can arm and disable (reversible)');
  assert.equal(r.root.findAll(n => n.props && n.props['data-source-receipt'] !== undefined).length, 1, 'the receipt is visible when source was used');
  r.unmount();
  /* reissue C4 — the per-answer chip names the exact refs + retrieval time. */
  await act(async () => { r = TestRenderer.create(<SourceReceiptChip receipt="LocAI Source · read only · snapshot s1 · 1 file / 12 relevant lines" refs={[{ kind: 'repository', repositorySnapshot: 's1', path: 'src/utils/hub.ts', lineStart: 120, lineEnd: 131, symbol: 'runJob', seat: 'Grok', retrievedAt: Date.UTC(2026, 8, 27) }]} />); });
  const chip = r.root.findAll(n => n.props && n.props['data-source-receipt'] !== undefined)[0];
  assert.equal(chip.props['data-source-refs'], 1);
  assert.match(String(chip.props.title), /Retrieved [\s\S]*\nsrc\/utils\/hub\.ts:120-131 · runJob · requested by Grok$/);
  r.unmount();
});

await provesAsync({ claim: 'surfaces.locai_source', id: 'reissue.d.project_card_legible', evidence: 'production-mount', sourceRef: 'ProjectWorkspace.LocaiSourceCard (rail layout)' }, async () => {
  const p = newProject('Rail'); (p as { locaiSource?: unknown }).locaiSource = { mode: 'auto', pins: [{ kind: 'repository', path: 'src/utils/hub.ts', lineStart: 1, lineEnd: 40, repositorySnapshot: 's' }] };
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<LocaiSourceCard project={p as never} onPatch={() => {}} />); });
  const card = r.root.findAll(n => n.props && n.props['data-locai-card'] !== undefined)[0];
  assert.match(String(card.props.className), /locai-card--rail/, 'the vertical rail layout');
  const txt = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(txt).join('');
  assert.match(txt(card), /^LocAI Sourceread only · virtual/, 'titled as a read-only VIRTUAL source (not an uploaded file)');
  assert.equal(card.findAll(n => n.type === 'button' && n.props.role === 'radio').length, 0, 'v6.7.6 quick mode has one authority in the composer');
  assert.match(txt(card), /Quick mode is in the composer · auto/);
  assert.equal(card.findAll(n=>n.props?.['data-locai-digest-topic']!==undefined).length,1,'advanced source preparation remains in Files');
  assert.match(txt(card), /Auto = On Demand retrieval · Pin = specific refs · Deep Work = subsystem map/);
  assert.deepEqual(card.findAll(n => n.props && n.props['data-locai-pin'] !== undefined).map(n => n.props['data-locai-pin']), ['src/utils/hub.ts'], 'Pin targets specific refs');
  r.unmount();
});

proves({ claim: 'surfaces.locai_source', id: 'reissue.e.handoff_carries_evidence', evidence: 'production-behavior', sourceRef: 'handoffEnvelope.renderRoundtableHandoff' }, () => {
  const text = renderRoundtableHandoff({ version: 1, outcome: 'Pin the tracks.', evidence: [{ kind: 'repository', repositorySnapshot: 'snapR', path: 'src/styles/42-v6669.css', lineStart: 10, lineEnd: 20, symbol: '.nm-pop', seat: 'Claude' }], dissent: [], files: [], origin: { surface: 'roundtable', conversationId: 'c', turnId: 't' } });
  assert.match(text, /LocAI source evidence \(snapshot snapR\): src\/styles\/42-v6669\.css:10-20 \(\.nm-pop\) · Claude/);
});

provesStatic({ claim: 'surfaces.roundtable_files_static', id: 'reissue.e.control_in_files_evidence_real', sourceRef: 'RoundtableWorkspace Files pane + Send to Hub' }, () => {
  const rt = readFileSync('src/components/RoundtableWorkspace.tsx', 'utf8');
  const files = rt.indexOf("{pane === 'files' && ("), ctl = rt.indexOf('<LocaiSourceControl'), idx = rt.indexOf('Index + read on demand');
  assert.ok(files > 0 && ctl > 0 && ctl < files && idx > files, 'v6.7.6 Source quick mode lives in composer; attached Index/Full stays in Files');
  assert.equal(rt.split('<LocaiSourceControl').length - 1, 1, 'exactly one quick control; Files retains advanced source settings');
  assert.match(rt, /const evidence = \[\.\.\.new Map\(\(chat\?\.messages \?\? \[\]\)\.slice\(lastHuman \+ 1\)\.flatMap\(m => m\.sourceRefs/, 'Send to Hub takes the REAL refs behind the latest answers');
  assert.doesNotMatch(rt, /evidence: \[\], dissent/, 'never the empty-evidence handoff');
});

finishEvidenceSuite('v6.6.6.9 WS-C — LocAI Source across Interact / Projects / Roundtable');
