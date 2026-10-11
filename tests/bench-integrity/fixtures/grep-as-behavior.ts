// Gate L fixture: one dishonest "behaviour" check (a grep) and one honest one.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { canonicalPackageDiffTotals } from '../../../scripts/heal/packageCandidate.mjs';
import { proves, finishEvidenceSuite } from '../../support/evidence';
const src = readFileSync('scripts/heal/packageCandidate.mjs', 'utf8');
proves({ claim: 'demo', id: 'fixture.grep', evidence: 'production-behavior', sourceRef: 'grep' }, () => { assert.match(src, /canonicalPackageDiffTotals/); });
proves({ claim: 'demo', id: 'fixture.real', evidence: 'production-behavior', sourceRef: 'call' }, () => {
  assert.equal(canonicalPackageDiffTotals({ totals: { files: 1, added: 1, deleted: 0, edited: 0 } }).files, 1);
});
finishEvidenceSuite('gate-l fixture');
