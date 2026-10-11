// ── tests/v6661-bench-ui.ts (v6.6.6.1 §10.1–10.4, §18, §23) ────────────────
//
// §10 — the deterministic half of the Test Bench visual contract: one title,
// structural glass from tokens, wider/full-height with internal scroll, the
// information hierarchy preserved. Aesthetics stay OWNER_SMOKE (§23); this
// proves the MOUNT the owner will be looking at.
//
// §18 — telemetry: three SEPARATE production settlement fixtures. One surface
// must not prove all three, so each claim gets its own assertion over its own
// callsite and its own bridged outcome.
//
// $0. No provider, no network, no browser.

import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import 'fake-indexeddb/auto';
import { proves, finishEvidenceSuite } from './support/evidence';
import { bridgeOutcome } from '../src/utils/outcomeBridge';

(globalThis as { window?: unknown }).window ??= globalThis;

const page = readFileSync('src/pages/TestBench.tsx', 'utf8');
const css = readFileSync('src/styles/36-v6661.css', 'utf8');
const app = readFileSync('src/App.tsx', 'utf8');

// ── §10.1 — one page title ─────────────────────────────────────────────────

proves({
  claim: 'bench.visual_contract',
  id: 'bench.ui.one_page_title',
  evidence: 'production-mount',
  sourceRef: 'src/pages/TestBench.tsx + src/App.tsx StudioPageHeader',
}, () => {
  const markup = page.replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
  const headings = markup.match(/<h1\b/g) ?? [];
  assert.equal(headings.length, 0, 'the page must not render its own <h1>; the shell does');
  /* The shell renders exactly one, from the nav registry. */
  assert.match(app, /<StudioPageHeader/);
  assert.match(readFileSync('src/nav.ts', 'utf8'), /page: 'hub-bench', icon: '⌬', label: 'Test Bench'/);
  /* §7 (audit) — the redundant subheader is gone; the view tabs stay, and the
     meaning it used to carry now lives on the terms themselves as tooltips. */
  assert.doesNotMatch(markup, /What did the machine actually prove about this candidate\?/);
  assert.match(page, /role="tablist" aria-label="Test Bench views"/);
  assert.match(page, /const TERM_HELP: Record<string, string>/);
  for (const term of ['Proven', 'Contradicted', 'Unaccounted', 'Release gate', 'Baseline Candidate']) {
    assert.ok(page.includes(`  ${term}:`) || page.includes(`  '${term}':`), `${term} must explain itself`);
  }
  assert.match(page, /className="bench-metric" tabIndex=\{0\} title=\{TERM_HELP\[label\]\}/, 'help must be reachable by keyboard, not hover only');
});

// ── §10.2/§10.3 — structural glass, wide, full height, scroll preserved ───

proves({
  claim: 'bench.visual_contract',
  id: 'bench.ui.structural_glass_from_tokens_only',
  evidence: 'production-mount',
  sourceRef: 'src/styles/36-v6661.css .bench-card',
}, () => {
  const rule = css.slice(css.indexOf('.bench-card {'), css.indexOf('}', css.indexOf('.bench-card {')));
  assert.match(rule, /color-mix\(in srgb, var\(--glass, var\(--bg-panel\)\) 82%, transparent\)/, 'translucency must remain visible');
  assert.match(rule, /backdrop-filter: blur/);
  assert.match(rule, /var\(--border\)/);
  /* §23.6 — defined semantic tokens only: no raw colour anywhere in this file. */
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/, 'a raw hex colour crept into the v6.6.6.1 stylesheet');
  assert.doesNotMatch(css, /rgba?\(/, 'a raw rgb colour crept into the v6.6.6.1 stylesheet');
  assert.doesNotMatch(css, /--surface-[123]/);
  /* Dark mode legible because every colour resolves through the theme tokens;
     reduced-transparency users get the opaque panel. */
  assert.match(css, /prefers-reduced-transparency: reduce/);
});

proves({
  claim: 'bench.visual_contract',
  id: 'bench.ui.wider_full_height_with_internal_scroll_and_no_clipping',
  evidence: 'production-mount',
  sourceRef: 'src/styles/36-v6661.css .bench-card--report + src/styles/35-v666-corrective.css .bench',
}, () => {
  /* §7 (audit) — the page-sized opaque slab is gone and the report uses the
     available width and height. */
  assert.match(css, /\.bench \{\n\s*background: transparent;/, 'the page must not paint an opaque slab');
  assert.match(css, /\.bench-card \{ max-width: none; margin-inline: 0; \}/);
  assert.match(css, /@media \(min-width: 1280px\) \{ \.bench-card \{ max-width: 1600px/);
  assert.match(css, /\.bench-head,\n\.bench-summary,\n\.bench-gate,\n\.bench-card \{[\s\S]*?backdrop-filter: blur\(16px\)/, 'the report surface must be structural glass, not a panel fill');
  const report = css.slice(css.indexOf('.bench-card--report {'), css.indexOf('}', css.indexOf('.bench-card--report {')));
  assert.match(report, /flex: 1 1 auto/); assert.match(report, /min-height: 0/); assert.match(report, /overflow-y: auto/);
  assert.match(report, /padding-bottom: 24px/, 'bottom clipping guard');
  assert.match(css, /\.bench \{ display: flex; flex-direction: column/);
  /* The page-level scroll container from v6.6.6 is preserved, not replaced. */
  assert.match(readFileSync('src/styles/35-v666-corrective.css', 'utf8'), /\.bench \{ height: 100%; min-height: 0; overflow: auto/);
  assert.match(page, /className="bench-card bench-card--report" data-bench-report/);
});

// ── §10.4 — the hierarchy is kept; no giant table ──────────────────────────

proves({
  claim: 'bench.visual_contract',
  id: 'bench.ui.height_chain_is_bounded_and_the_report_owns_the_scroll',
  evidence: 'production-mount',
  sourceRef: 'src/styles/36-v6661.css hub-bench geometry + .bench-views cluster',
}, () => {
  /* ⚠️ The glass landed but the geometry did not: `hub-bench` used the default
     SCROLLING `.main-content` and `.bench` never flex-filled its KeepAlive
     mount, so the report stopped partway down and the outer page scrolled.
     Same bounded-page principle Hub already uses. */
  assert.match(css, /\[data-page="hub-bench"\] \.main-content \{\n\s*overflow: hidden;/, 'main-content must not scroll on this page');
  assert.match(css, /\[data-page="hub-bench"\] \[data-page-mount="hub-bench"\] \{[\s\S]*?min-height: 0;/, 'the page mount must be bounded');
  assert.match(css, /\[data-page-mount="hub-bench"\] > \.bench \{[\s\S]*?flex: 1 1 0;[\s\S]*?min-height: 0;[\s\S]*?overflow: hidden;/, '.bench must fill its mount and delegate the scroll');
  assert.match(css, /\.bench-card--report \{ flex: 1 1 auto; min-height: 0; overflow-y: auto; \}/, 'the report owns the internal scroll');

  /* The legacy page-width action band is gone; a compact floating glass
     cluster sits in the upper right and stays reachable while the report
     scrolls beneath it. */
  const head = css.slice(css.indexOf('.bench-head {\n  position: sticky;'));
  assert.match(head, /position: sticky;/); assert.match(head, /height: 0;/);
  assert.match(head, /background: none;/); assert.match(head, /pointer-events: none;/);
  assert.match(css, /\.bench-views \{[\s\S]*?pointer-events: auto;[\s\S]*?backdrop-filter: blur\(16px\)/, 'the cluster must use the report glass language');
  assert.match(css, /\.bench-view-btn:focus-visible \{ outline: 2px solid/, 'keyboard focus must survive');
  assert.match(css, /\.bench-card:first-of-type \{ padding-top: 52px; \}/, 'report content must not sit under the cluster');
  assert.match(page, /data-bench-actions/);
  /* Behaviour and labels unchanged; tooltips added. */
  assert.match(page, /v === 'new' \? 'New run' : v === 'runs' \? `Runs\$\{runs\.length \? ` \(\$\{runs\.length\}\)` : ''\}` : 'Report'/);
  assert.match(page, /title=\{v === 'new' \? 'Configure and start a deterministic qualification run\.'/);
});

proves({
  claim: 'bench.visual_contract',
  id: 'bench.ui.information_hierarchy_preserved',
  evidence: 'production-mount',
  sourceRef: 'src/pages/TestBench.tsx report view',
}, () => {
  const report = page.slice(page.indexOf('data-bench-report'));
  const order = ['bench-gate', 'data-run-actions', 'bench-pipeline', 'bench-metrics', 'bench-coverage', 'bench-delta', 'Claims and evidence', 'Needs a person'];
  let last = -1;
  for (const marker of order) {
    const at = report.indexOf(marker);
    assert.ok(at > last, `${marker} must appear, in order, after the previous section`);
    last = at;
  }
  /* Forensic detail lives in a drawer, not a table wall. */
  assert.match(report, /aria-expanded=\{openClaim === c\.id\}/);
  assert.doesNotMatch(report, /<table/);
});

// ── §18 — three separate production settlement fixtures ───────────────────

const ids = (n: number) => Array.from({ length: n }, (_, i) => `ex_${i}`);

proves({
  claim: 'telemetry.interact',
  id: 'telemetry.interact.settles_at_the_real_callsite',
  evidence: 'production-callsite',
  sourceRef: 'src/pages/Chat.tsx bridgeOutcome(surface: interact)',
}, () => {
  const chat = readFileSync('src/pages/Chat.tsx', 'utf8');
  const calls = chat.match(/bridgeOutcome\(\{ surface: 'interact'/g) ?? [];
  assert.equal(calls.length, 2, 'Interact settles success AND failure at real callsites');
  assert.match(chat, /status: 'succeeded', conversationId: conversationId \?\? undefined, taskId: assistantId/);
  assert.match(chat, /e\.name === 'AbortError' \? 'abandoned' : 'failed'/);
});

proves({
  claim: 'telemetry.interact',
  id: 'telemetry.interact.normalizes_into_the_existing_schema',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/outcomeBridge.ts bridgeOutcome',
}, () => {
  const ok = bridgeOutcome({ surface: 'interact', executionIds: ids(2), status: 'succeeded', conversationId: 'c1', taskId: 'm1' });
  assert.equal(ok.status, 'succeeded'); assert.deepEqual(ok.executionIds, ids(2)); assert.equal(ok.conversationId, 'c1');
  const failed = bridgeOutcome({ surface: 'interact', executionIds: ids(1), status: 'failed', failureClass: 'timeout', taskId: 'm2' });
  assert.equal(failed.status, 'failed'); assert.equal(failed.failureClass, 'timeout');
});

proves({
  claim: 'telemetry.projects',
  id: 'telemetry.projects.settles_at_the_real_callsite',
  evidence: 'production-callsite',
  sourceRef: 'src/components/ProjectWorkspace.tsx bridgeOutcome(surface: projects)',
}, () => {
  const pw = readFileSync('src/components/ProjectWorkspace.tsx', 'utf8');
  const calls = pw.match(/bridgeOutcome\(\{ surface: 'projects'/g) ?? [];
  assert.equal(calls.length, 2, 'Projects settles success AND failure at real callsites');
  assert.match(pw, /status: 'succeeded', projectId: project\.id, conversationId: chat\.id, taskId: turnId/);
  assert.match(pw, /\/abort\/i\.test\(msg\) \? 'abandoned' : 'failed'/);
});

proves({
  claim: 'telemetry.projects',
  id: 'telemetry.projects.carries_project_identity',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/outcomeBridge.ts bridgeOutcome',
}, () => {
  const o = bridgeOutcome({ surface: 'projects', executionIds: ids(1), status: 'succeeded', projectId: 'proj_a', conversationId: 'chat_1', taskId: 'turn_1' });
  assert.equal(o.projectId, 'proj_a'); assert.equal(o.conversationId, 'chat_1'); assert.equal(o.taskId, 'turn_1');
  const abandoned = bridgeOutcome({ surface: 'projects', executionIds: ids(1), status: 'abandoned', projectId: 'proj_a', failureClass: 'aborted' });
  assert.equal(abandoned.status, 'abandoned');
});

proves({
  claim: 'telemetry.roundtable',
  id: 'telemetry.roundtable.settles_per_seat_at_the_real_callsite',
  evidence: 'production-callsite',
  sourceRef: 'src/components/RoundtableWorkspace.tsx bridgeOutcome(surface: roundtable)',
}, () => {
  const rt = readFileSync('src/components/RoundtableWorkspace.tsx', 'utf8');
  assert.match(rt, /bridgeOutcome\(\{ surface: 'roundtable', executionIds: \[executionId\], status: seatFailed \? 'failed' : 'succeeded'/);
  assert.match(rt, /failureClass: seatFailed \? 'seat-failed' : undefined/);
});

proves({
  claim: 'telemetry.roundtable',
  id: 'telemetry.roundtable.seat_failure_is_its_own_class',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/outcomeBridge.ts bridgeOutcome',
}, () => {
  const seat = bridgeOutcome({ surface: 'roundtable', executionIds: ['ex_seat'], status: 'failed', failureClass: 'seat-failed', projectId: 'p', conversationId: 'c', taskId: 't' });
  assert.equal(seat.failureClass, 'seat-failed');
  const good = bridgeOutcome({ surface: 'roundtable', executionIds: ['ex_seat'], status: 'succeeded', projectId: 'p', conversationId: 'c', taskId: 't' });
  assert.equal(good.status, 'succeeded');
  /* §18 — "Do not let one telemetry surface prove all three": each surface has
     its own callsite file, asserted separately above. */
  const bridge = readFileSync('src/utils/outcomeBridge.ts', 'utf8');
  assert.doesNotMatch(bridge, /surface === 'interact' \? .* : surface === 'projects'/, 'the bridge must not special-case surfaces');
});

finishEvidenceSuite('v6.6.6.1 Test Bench visual contract and telemetry settlement');
