// v6.8.6 Gate H — the temporary owner-Mac smoke panel (Gate S) is gone: its panel, checks module, visual override and
// fixture test are deleted, nothing mounts or imports them, and TAI's renderer reads only the live session again. The
// committed smoke results stay as owner-Mac evidence. Source-static; $0, no provider.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { proves, finishEvidenceSuite } from '../support/evidence';

const walk = (dir: string): string[] => readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx|css|mjs)$/.test(f) ? [p] : []; });

proves({ claim: ['v686.closeout'], id: 'v686.h.smoke_panel_removed', evidence: 'source-static', sourceRef: 'src/** and tests/** after Gate H' }, () => {
  for (const f of ['src/components/TaiSmokePanel.tsx', 'src/utils/tai/smoke686.ts', 'src/components/tai/visualOverride.ts', 'tests/live-session/v686-smoke-panel.ts'])
    assert.equal(existsSync(f), false, `${f} is deleted`);
  const hits = [...walk('src'), ...walk('tests'), ...walk('scripts')].filter(f => !f.endsWith('v686-closeout.ts'))
    .filter(f => /TaiSmokePanel|smoke686|visualOverride|setTaiVisualOverride|SMOKE_686|locai:tai:smoke686|data-tai-smoke|\.tai-smoke/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(hits, [], 'nothing mounts, imports, styles or stores the smoke panel');
  const companion = readFileSync('src/components/tai/TaiCompanion.tsx', 'utf8');
  // v6.8.6.1 Gate D: the host's scribing flag (presentation only) wraps the live session's visual; nothing else does.
  assert.match(companion, /const runtime=withScribing\(taiRuntimeVisual\(conversation\?\.session\),scribingNow\);/, 'TAI draws the live session only');
});

proves({ claim: ['v686.closeout'], id: 'v686.h.smoke_evidence_kept', evidence: 'artifact', sourceRef: 'docs/build-contract/v6.8.6/smoke/' }, () => {
  for (const f of ['round-1-3936eec.json', 'round-2-ff91508.json', 'round-3-2b11237.json', 'round-3-senses-crash.txt'])
    assert.ok(existsSync(join('docs/build-contract/v6.8.6/smoke', f)), f);
  for (const f of ['round-1-3936eec.json', 'round-2-ff91508.json', 'round-3-2b11237.json']) {
    const r = JSON.parse(readFileSync(join('docs/build-contract/v6.8.6/smoke', f), 'utf8'));
    assert.equal(r.schema, 'locai-v686-smoke/1'); assert.doesNotMatch(JSON.stringify(r), /data:image|[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}/, `${f}: no images, no device UIDs`);
  }
});

finishEvidenceSuite('v6.8.6 Gate H closeout — the temporary smoke panel is removed; its owner-Mac results are kept');
