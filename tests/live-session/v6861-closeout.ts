// v6.8.6.1 Gate H — the temporary owner-Mac smoke panel (Gate S) is gone: its panel, checks module, scalar hooks
// (tail-rate stats, the visual-state log, the launcher's process sampler, the scoped retention clock) and its tests are
// deleted, and nothing mounts, imports, styles or serves them. The committed owner results stay as evidence.
// Source-static; $0, no provider.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { proves, finishEvidenceSuite } from '../support/evidence';

const walk = (dir: string): string[] => readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx|css|mjs|py)$/.test(f) ? [p] : []; });

proves({ claim: ['v6861.closeout'], id: 'v6861.h.smoke_panel_removed', evidence: 'source-static', sourceRef: 'src/**, scripts/**, tests/** after Gate H' }, () => {
  for (const f of ['src/components/TaiSmokeV6861.tsx', 'src/utils/tai/v6861Smoke.ts', 'tests/live-session/v6861-smoke-panel.ts', 'tests/mounted-ui/v6861-smoke-panel.tsx'])
    assert.equal(existsSync(f), false, `${f} is deleted`);
  const hits = [...walk('src'), ...walk('tests'), ...walk('scripts')].filter(f => !f.endsWith('v6861-closeout.ts'))
    .filter(f => /TaiSmokeV6861|v6861Smoke|scribeSmokeStats|smokeMarks|runDesignSmoke|visualTrace|expireSmokeTranscript|smoke\/resources|data-v6861-smoke|tai-v6861-smoke|tai-v6861-checks|smokePanel/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(hits, [], 'nothing mounts, imports, styles or serves the smoke panel');
});

proves({ claim: ['v6861.closeout'], id: 'v6861.h.smoke_evidence_kept', evidence: 'artifact', sourceRef: 'docs/build-contract/v6.8.6.1/smoke/' }, () => {
  for (const f of ['round-1-060924d.json', 'round-2-6ee1cd5.json']) {
    const r = JSON.parse(readFileSync(join('docs/build-contract/v6.8.6.1/smoke', f), 'utf8'));
    assert.match(r.build, /^v6\.8\.6\.1-owner-smoke/); assert.ok(Array.isArray(r.results) && r.results.length > 0, f);
    assert.doesNotMatch(JSON.stringify(r), /"(?:text|lastLine|refText|audioBase64|pcm16|instruct)"|data:audio|data:image/, `${f}: scalars only`);
  }
  assert.ok(existsSync('docs/build-contract/v6.8.6.1/smoke/round-3-2fe8dc7-minutes.md'), 'the accepted round-3 minutes');
});

finishEvidenceSuite('v6.8.6.1 Gate H closeout — the temporary smoke panel is removed; its owner-Mac results are kept');
