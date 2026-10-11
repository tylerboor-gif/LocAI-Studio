// v6.6.6.9 WS-H — New Models containment is a LAYOUT contract (a test renderer
// cannot measure boxes), so this is an honest source-static check over the
// final cascade: grid tracks pinned, cards contain inline size, text regions clamp.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { provesStatic, finishEvidenceSuite } from '../support/evidence';

provesStatic({ claim: 'ui.new_models_containment', id: 'v6669.h.grid_tracks_pinned', sourceRef: 'src/styles/42-v6669.css (final cascade)' }, () => {
  const rules = new Map<string, string>();
  for (const f of readdirSync('src/styles').filter(x => x.endsWith('.css')).sort())
    for (const m of readFileSync(`src/styles/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^}]*)\}/g))
      for (const sel of m[1].split(',').map(x => x.trim())) rules.set(sel, `${rules.get(sel) ?? ''};${m[2]}`);
  const last = (sel: string, prop: string) => { const all = [...(rules.get(sel) ?? '').matchAll(new RegExp(`(?:^|[;{\\s])${prop}\\s*:\\s*([^;]+)`, 'g'))]; return all.at(-1)?.[1].trim(); };
  assert.equal(last('.nm-pop', 'grid-template-columns'), 'minmax(0, 1fr)', 'the popover grid track cannot grow past the popover (the RCA)');
  assert.equal(last('.nm-list', 'grid-template-columns'), 'minmax(0, 1fr)');
  assert.equal(last('.nm-card', 'contain'), 'inline-size', 'each card contains its own inline size');
  assert.match(last('.nm-card .nm-facts', '-webkit-line-clamp') ?? '', /^3$/, 'facts clamp inside their row');
  assert.match(last('.nm-id b', '-webkit-line-clamp') ?? '', /^2$/, 'long ids clamp without resizing the card');
});

provesStatic({ claim: 'ui.new_models_containment', id: 'reissue.j.intro_copy_bounded', sourceRef: 'src/styles/42-v6669.css .nm-head / .nm-intro (final cascade)' }, () => {
  const rules = new Map<string, string>();
  for (const f of readdirSync('src/styles').filter(x => x.endsWith('.css')).sort())
    for (const m of readFileSync(`src/styles/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^}]*)\}/g))
      for (const sel of m[1].split(',').map(x => x.trim())) rules.set(sel, `${rules.get(sel) ?? ''};${m[2]}`);
  const last = (sel: string, prop: string) => [...(rules.get(sel) ?? '').matchAll(new RegExp(`(?:^|[;{\\s])${prop}\\s*:\\s*([^;]+)`, 'g'))].at(-1)?.[1].trim();
  assert.equal(last('.nm-head', 'grid-template-columns'), 'minmax(0, 1fr)', 'the intro row cannot be wider than the popover');
  assert.equal(last('.nm-head .nm-intro', 'min-width'), '0');
  /* final recovery F1 — reversed: the intro wraps IN FULL. */
  assert.equal(last('.nm-head .nm-intro', '-webkit-line-clamp'), 'unset', 'no line clamp');
  assert.equal(last('.nm-head .nm-intro', 'white-space'), 'normal');
  assert.equal(last('.nm-head .nm-intro', 'text-overflow'), 'clip', 'no ellipsis');
  assert.equal(last('.nm-head .nm-intro', 'overflow'), 'visible', 'no truncation');
  assert.equal(last('.nm-head .nm-intro', 'height'), 'auto');
  assert.equal(last('.nm-head .nm-intro', 'overflow-wrap'), 'anywhere');
  assert.match(readFileSync('src/components/NewModelsIndicator.tsx', 'utf8'), /data-nm-intro title="Seen in a provider/, 'the full copy stays available');
});

finishEvidenceSuite('v6.6.6.9 WS-H — New Models containment (layout contract)');
