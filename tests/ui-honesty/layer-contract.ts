// v6.6.6.8 UI-03 — one overlay/stacking authority. Stacking cannot be measured
// in a test renderer, so this is an HONEST source-static contract over the CSS
// cascade (labelled static; it satisfies no behavioural claim).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { provesStatic, finishEvidenceSuite } from '../support/evidence';

provesStatic({ claim: 'ui.layer_contract', id: 'v6668.ui.layer_tokens_ordered', sourceRef: 'src/styles/41-v6668.css :root --layer-*' }, () => {
  const css = readFileSync('src/styles/41-v6668.css', 'utf8');
  const tok = (n: string) => Number(new RegExp(`--layer-${n}:\\s*(\\d+)`).exec(css)?.[1]);
  const order = ['base', 'workspace-header', 'sticky', 'topbar', 'topbar-popover', 'app-popover', 'modal', 'critical'].map(tok);
  assert.ok(order.every(Number.isFinite), 'every layer is a named token');
  for (let i = 1; i < order.length; i++) assert.ok(order[i] > order[i - 1], `layer ${i} outranks layer ${i - 1}`);
  assert.match(css, /\.topbar\s*\{[^}]*position:\s*relative;[^}]*z-index:\s*var\(--layer-topbar\)/, 'the topbar is a real stacking layer (the v6.6.6.7 RCA)');
  assert.match(css, /\.nm-pop\s*\{\s*z-index:\s*var\(--layer-topbar-popover\)/, 'New Models popover sits in the topbar layer, above it');
});

provesStatic({ claim: 'ui.layer_contract', id: 'v6668.ui.no_workspace_outranks_topbar', sourceRef: 'src/styles/*.css workspace sticky/header rules' }, () => {
  // The LAST rule in the cascade for each workspace-layer selector must use a token below the topbar.
  const files = readdirSync('src/styles').filter(f => f.endsWith('.css')).sort();
  const last = new Map<string, string>();
  for (const f of files) for (const m of readFileSync(`src/styles/${f}`, 'utf8').matchAll(/([^{}]+)\{([^}]*z-index:[^};]+)[^}]*\}/g)) {
    for (const sel of m[1].split(',').map(x => x.trim())) last.set(sel, /z-index:\s*([^;]+)/.exec(m[2])![1].trim());
  }
  for (const sel of ['.ledger-sticky-nav', '.hub-job-sticky', '.hub-stage-head']) {
    const v = last.get(sel);
    assert.ok(v && /var\(--layer-(sticky|workspace-header)\)/.test(v), `${sel} resolves to a workspace token (got ${v})`);
  }
});

finishEvidenceSuite('v6.6.6.8 UI-03 — overlay layer contract');
