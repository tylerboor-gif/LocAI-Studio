import {historicalBytes} from '../../scripts/historical-evidence.mjs';
// v6.8.2.1 — plan-ID → qualification traceability and HONEST disposition. Reads the frozen plan, the executable claim
// delta and the real tests: every v6821.* ID verbatim exactly once; every `implemented` claim is named by an assertion;
// `not-implemented` / `pending-owner` claims are named by NO assertion (no claim can be decorated as proven); and while any
// required claim is not implemented, partial or owner-pending, BUILD_STATE must not say RELEASE/QUALIFIED. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { provesStatic, finishEvidenceSuite } from '../support/evidence';
import { parseBuildPlanClaims } from '../../src/utils/bench/planClaims';

const PLAN = 'docs/build-contract/LocAI_v6_8_2_1_STABILITY_HUB_ROUNDTABLE_FULL_SEND_RADIAL_BUILD_PLAN_2026-10-08.md';
const DELTA = 'docs/build-contract/V6_8_2_1_QUALIFICATION_CLAIM_DELTA.md';
provesStatic({ claim: undefined as never, id: 'v6821.trace.verbatim_and_honest', sourceRef: `${PLAN} ↔ ${DELTA} ↔ tests/** claim usage ↔ BUILD_STATE.md` }, () => {
  const planIds = [...new Set([...readFileSync(PLAN, 'utf8').matchAll(/`(v6821\.[a-z_.]+)`/g)].map(m => m[1]))].sort();
  const md = readFileSync(DELTA, 'utf8'); const manifest = parseBuildPlanClaims(md);
  assert.equal(manifest.release, '6.8.2.1'); assert.equal(planIds.length, 34);
  assert.deepEqual(manifest.claims.map(c => c.id).sort(), planIds, 'every plan ID verbatim, exactly once, no substitutes');
  const status = new Map<string, string>();
  for (const line of md.split('\n')) { const c = line.split('|').map(x => x.trim()); if (c.length >= 6 && /^v6821\./.test(c[1])) status.set(c[1], c[2]); }
  assert.deepEqual([...status.keys()].sort(), planIds, 'every ID has exactly one status row');
  const tests: string[] = []; const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(f) && !p.endsWith('v6821-claim-traceability.ts')) tests.push(readFileSync(p, 'utf8')); } };
  walk('tests');
  const named = (id: string) => tests.some(t => new RegExp(`claim:\\s*(\\[[^\\]]*)?['"]${id.replace(/\./g, '\\.')}['"]`).test(t));
  for (const [id, s] of status) {
    assert.ok(['implemented', 'partial', 'pending-owner', 'not-implemented'].includes(s), `${id}: status vocabulary`);
    if (s === 'implemented') assert.ok(named(id), `${id} is "implemented" but no assertion claims it`);
    if (s === 'not-implemented' || s === 'pending-owner') assert.ok(!named(id), `${id} is ${s} — no assertion may claim it`);
  }
  const incomplete = [...status.values()].some(s => s !== 'implemented');
  assert.ok(incomplete, 'historical v6.8.2.1 pending/partial claims must remain unqualified');
  const state = historicalBytes('BUILD_STATE.md').toString('utf8');
  if (incomplete) { assert.match(state, /BLOCKED/); assert.doesNotMatch(state, /Disposition:\s*(RELEASE|ENGINEERING QUALIFIED|OWNER ACCEPTED)/i, 'no qualification stamp while claims are incomplete'); }
  /* This disposition belongs to the frozen v6.8.2.1 observation, not every later release. */
  assert.match(state, /CANDIDATE\s*\/\s*BLOCKED/i, 'historical v6.8.2.1 disposition remains blocked while its claims are incomplete');
  const current = readFileSync('BUILD_STATE.md','utf8').split('\n# ')[0];
  assert.match(current,/NOT RELEASED/i,'current candidate does not claim release');
  const pointer=JSON.parse(readFileSync('docs/qualification/current.json','utf8'));
  assert.ok(['IN_PROGRESS_NOT_QUALIFIED','ENGINEERING_CLOSED_NOT_FULLY_QUALIFIED'].includes(pointer.current_work.status),'historical PASS does not qualify the current source');
});
finishEvidenceSuite('v6.8.2.1 claim traceability and honest disposition · $0');
