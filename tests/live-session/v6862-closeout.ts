// v6.8.6.2 Gate H — the temporary owner-Mac smoke panel (Gate S) is gone: its panel, checks module, the controller's
// spoken-input hold and its styles are deleted, and nothing mounts, imports, styles or serves them. The committed owner
// results stay as evidence (scalars only), without any test requiring a particular historical file to exist.
// Source-static; $0, no provider.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { proves, finishEvidenceSuite } from '../support/evidence';

const walk = (dir: string): string[] => readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx|css|mjs|py)$/.test(f) ? [p] : []; });

proves({ claim: ['v6862.closeout'], id: 'v6862.h.smoke_panel_removed', evidence: 'source-static', sourceRef: 'src/**, scripts/**, tests/** after Gate H' }, () => {
  for (const f of ['src/components/TaiSmokeV6862.tsx', 'src/utils/tai/v6862Smoke.ts']) assert.equal(existsSync(f), false, `${f} is deleted`);
  const hits = [...walk('src'), ...walk('tests'), ...walk('scripts')].filter(f => !f.endsWith('v6862-closeout.ts'))
    .filter(f => /TaiSmokeV6862|v6862Smoke|v6862SmokeFold|data-v6862-smoke|tai-v6862-smoke|tai-v6862-checks|tai-v6862-preview|holdSpokenInput|spokenInputHeld|heldSpokenEvents/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(hits, [], 'nothing mounts, imports, styles or serves the smoke panel');
});

proves({ claim: ['v6862.closeout'], id: 'v6862.h.smoke_evidence_scalars_only', evidence: 'artifact', sourceRef: 'docs/build-contract/v6.8.6.2/smoke/' }, () => {
  const dir = 'docs/build-contract/v6.8.6.2/smoke';
  if (!existsSync(dir)) return;   // evidence is kept, but no test requires a particular historical file
  for (const f of readdirSync(dir).filter(x => /^round-.*\.json$/.test(x))) {
    const r = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    assert.match(r.build, /^v6\.8\.6\.2-gate-s-round-\d/, `${f}: a v6.8.6.2 smoke report`); assert.ok(Array.isArray(r.results) && r.results.length > 0, f);
    assert.doesNotMatch(JSON.stringify(r), /"(?:audioBase64|pcm16|transcript|segments|apiKey|token|body|instruct)"|data:audio|data:image/, `${f}: scalars and LocAI’s own smoke items only`);
  }
});

finishEvidenceSuite('v6.8.6.2 Gate H closeout — the temporary smoke panel is removed; its owner-Mac results are kept');
