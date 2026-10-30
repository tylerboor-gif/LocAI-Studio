import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { provesRan, finishEvidenceSuite } from '../support/evidence';
const result = spawnSync('python3', ['tests/support/tts-cache-resolution.py'], { encoding: 'utf8', timeout: 25000 });
for (const [id, marker] of [['snapshot_parity', 'cache parity PASS'], ['real_python_ensure', 'real ensure PASS'], ['http_diagnostics', 'HTTP diagnostics PASS'], ['realistic_layouts', 'realistic layouts PASS']]) {
 provesRan({ claim: ['v6861.tts_host'], id: `v6861.cache.${id}`, evidence: 'production-behavior', sourceRef: 'real Node/Python filesystem resolvers and Python ensure/HTTP; fake MLX loader/audio, no Mac acceptance' }, !result.error, result.error?.message, () => {
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.ok(result.stdout.includes(marker), result.stdout + result.stderr);
 });
}
finishEvidenceSuite('v6861-tts-cache-resolution');
