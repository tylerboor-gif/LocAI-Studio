import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { parseBuildPlanClaims } from '../../src/utils/bench/planClaims';
import { SUITE_INTENT } from '../../src/utils/bench/planIntent';
import { PERMANENT_SUITES } from '../../src/utils/bench/suites';
import { provesStatic, finishEvidenceSuite } from '../support/evidence';

const plan = [
  readFileSync('docs/archive/retired-in-v6.8.1/V6_7_3_CHANGELOG.md', 'utf8'),
  readFileSync('docs/archive/retired-in-v6.8.1/V6_7_2_CHANGELOG.md', 'utf8'),
  readFileSync('docs/archive/retired-in-v6.8.1/V6_7_1_CHANGELOG.md', 'utf8'),
  readFileSync('docs/build-contract/V6_7_BUILD_PLAN_REV1.md', 'utf8').split('# 25. MACHINE')[1],
  readFileSync('docs/build-contract/V6_7_ERRATA_1.md', 'utf8'),
  readFileSync('docs/build-contract/V6_7_ERRATA_2.md', 'utf8'),
  readFileSync('docs/build-contract/LocAI_v6_7_0_FINALIZATION_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-09-30.md', 'utf8').split('# 11. MACHINE')[1],
].join('\n');
const PLAN_IDS = new Set([...plan.matchAll(/- id: (\S+)/g)].map(m => m[1]));
for(const c of parseBuildPlanClaims(readFileSync('docs/build-contract/LocAI_v6_7_4_COST_AUTHORITY_EXECUTION_SOURCE_NAVIGATION_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-10-02.md','utf8')).claims) PLAN_IDS.add(c.id);
for(const c of parseBuildPlanClaims(readFileSync('docs/build-contract/LocAI_v6_7_5_NAVIGATION_HUB_SPEND_AUTHORITY_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-10-03.md','utf8')).claims) PLAN_IDS.add(c.id);
for(const c of parseBuildPlanClaims(readFileSync('docs/build-contract/LocAI_v6_7_6_HUB_SPEND_RESILIENCE_EXECUTION_UI_ACCOUNT_BALANCE_BEHOLD_CLOSURE_BUILD_PLAN_2026-10-03.md','utf8')).claims) PLAN_IDS.add(c.id);
for(const c of parseBuildPlanClaims(readFileSync('docs/archive/retired-in-v6.8.1/V6_7_6_CHANGELOG.md','utf8')).claims) PLAN_IDS.add(c.id);
for(const c of parseBuildPlanClaims(readFileSync('docs/build-contract/LocAI_v6_7_7_HUB_AUTONOMY_PROVIDER_EXECUTION_ACCOUNTS_MODERNIZATION_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-10-04.md','utf8')).claims) PLAN_IDS.add(c.id);
for(const c of parseBuildPlanClaims(readFileSync('docs/archive/retired-in-v6.8.1/V6_7_7_CHANGELOG.md','utf8')).claims) PLAN_IDS.add(c.id);
for(const c of parseBuildPlanClaims(readFileSync('docs/build-contract/LocAI_v6_7_8_HUB_RELIABILITY_ALIBABA_PROVIDER_ACCOUNTS_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-10-04.md','utf8')).claims) PLAN_IDS.add(c.id);
for(const c of parseBuildPlanClaims(readFileSync('docs/archive/retired-in-v6.8.1/V6_7_8_CHANGELOG.md','utf8')).claims) PLAN_IDS.add(c.id);
for(const c of parseBuildPlanClaims(readFileSync('docs/build-contract/LocAI_v6_7_9_HUB_PRODUCT_TRUTH_STERLING_CLOSURE_BUILD_PLAN_2026-10-05.md','utf8')).claims) PLAN_IDS.add(c.id);
// v6.7.9.1 — frozen amended plan + four-clause owner supplement (same parser as the release grader).
for(const c of parseBuildPlanClaims(readFileSync('docs/build-contract/LocAI_v6_7_9_1_HUB_ECONOMIC_RECOVERY_PRODUCT_POLISH_CORRECTIVE_BUILD_PLAN_AMENDED_2026-10-06.md','utf8')).claims) PLAN_IDS.add(c.id);
for(const c of parseBuildPlanClaims(readFileSync('docs/build-contract/LocAI_v6_7_9_1_OWNER_VERIFICATION_SUPPLEMENT_2026-10-06.md','utf8')).claims) PLAN_IDS.add(c.id);
for(const c of parseBuildPlanClaims(readFileSync('docs/build-contract/LocAI_v6_7_9_1_CORRECTIVE_REISSUE_ADDENDUM_2026-10-06.md','utf8')).claims) PLAN_IDS.add(c.id);
for(const c of parseBuildPlanClaims(readFileSync('docs/build-contract/LocAI_v6_7_9_2_HUB_OWNER_FLOW_CONVERSATIONAL_PARITY_BUILD_PLAN_FROZEN_2026-10-07.md','utf8')).claims) PLAN_IDS.add(c.id);
for(const c of parseBuildPlanClaims(readFileSync('docs/build-contract/V6_8_0_QUALIFICATION_CLAIM_DELTA.md','utf8')).claims) PLAN_IDS.add(c.id);
for(const c of parseBuildPlanClaims(readFileSync('docs/build-contract/V6_8_1_QUALIFICATION_CLAIM_DELTA.md','utf8')).claims) PLAN_IDS.add(c.id);
for(const c of parseBuildPlanClaims(readFileSync('docs/build-contract/V6_8_2_QUALIFICATION_CLAIM_DELTA.md','utf8')).claims) PLAN_IDS.add(c.id);
for(const c of parseBuildPlanClaims(readFileSync('docs/build-contract/V6_8_2_2_QUALIFICATION_CLAIM_DELTA.md','utf8')).claims) PLAN_IDS.add(c.id);
for(const c of parseBuildPlanClaims(readFileSync('docs/build-contract/V6_8_4_QUALIFICATION_CLAIM_DELTA.md','utf8')).claims) PLAN_IDS.add(c.id);
for(const c of parseBuildPlanClaims(readFileSync('docs/build-contract/V6_8_4_1_QUALIFICATION_CLAIM_DELTA.md','utf8')).claims) PLAN_IDS.add(c.id);
for(const c of parseBuildPlanClaims(readFileSync('docs/build-contract/V6_8_4_2_QUALIFICATION_CLAIM_DELTA.md','utf8')).claims) PLAN_IDS.add(c.id);
for(const c of parseBuildPlanClaims(readFileSync('docs/build-contract/V6_8_4_2_R1_QUALIFICATION_CLAIM_DELTA.md','utf8')).claims) PLAN_IDS.add(c.id);
for(const c of parseBuildPlanClaims(readFileSync('docs/build-contract/V6_8_5_QUALIFICATION_CLAIM_DELTA.md','utf8')).claims) PLAN_IDS.add(c.id);
for(const c of parseBuildPlanClaims(readFileSync('docs/build-contract/V6_8_5_1_QUALIFICATION_CLAIM_DELTA.md','utf8')).claims) PLAN_IDS.add(c.id);
for(const c of parseBuildPlanClaims(readFileSync('docs/build-contract/V6_8_5_2_QUALIFICATION_CLAIM_DELTA.md','utf8')).claims) PLAN_IDS.add(c.id);
// v6.8.6.1 declares its current owner-approved claim identities in the
// versioned claim matrix; do not require a new copy of every historical plan.
// The strict bidirectional check below still requires an actual test emission
// for each declared suite claim, and rejects any undeclared test claim.
for (const match of readFileSync('docs/build-contract/v6.8.6.1/CLAIM_MATRIX.md','utf8').matchAll(/^\| `(v6861\.[^`]+)` \|/gm)) PLAN_IDS.add(match[1]);
// v6.8.6.2 follows the same versioned claim-matrix registration (Track I first; Track M extends it).
for (const match of readFileSync('docs/build-contract/v6.8.6.2/CLAIM_MATRIX.md','utf8').matchAll(/^\| `(v6862\.[^`]+)` \|/gm)) PLAN_IDS.add(match[1]);
// v6.8.6.3: the build's claim matrix (PROGRESS R-03, additive), the same rule as v6.8.6.2.
for (const match of readFileSync('docs/build-contract/v6.8.6.3/CLAIM_MATRIX.md','utf8').matchAll(/^\| `(v6863\.[^`]+)` \|/gm)) PLAN_IDS.add(match[1]);
const OWNER_SMOKE = new Set([...PLAN_IDS].filter(id => id.startsWith('smoke.')));   // Errata 1: pending owner resolutions; the suite hosts prerequisites only

function claimsNamedBy(dir: string): Set<string> {
  const out = new Set<string>();
  for (const f of readdirSync(`tests/${dir}`).filter(n => /\.tsx?$/.test(n))) {
    const text = readFileSync(`tests/${dir}/${f}`, 'utf8');
    for (const m of text.matchAll(/claim:\s*(\[[^\]]*\]|'[^']*')/g)) for (const c of m[1].matchAll(/'([^']+)'/g)) if (PLAN_IDS.has(c[1])) out.add(c[1]);
  }
  return out;
}

provesStatic({ claim: undefined as never, id: 'v67.closure.suite_intent_matches_the_tests', sourceRef: 'bench/planIntent.SUITE_INTENT ↔ tests/**/claim:' }, () => {
  const problems: string[] = [];
  for (const s of PERMANENT_SUITES) {
    const named = claimsNamedBy(s.dir); const declared = new Set(SUITE_INTENT[s.id] ?? []);
    for (const c of named) if (!declared.has(c)) problems.push(`${s.id}: tests emit \`${c}\` but the suite does not declare it`);
    for (const c of declared) if (!named.has(c) && !OWNER_SMOKE.has(c)) problems.push(`${s.id}: declares \`${c}\` but no test in ${s.dir}/ names it`);
    for (const c of declared) if (!PLAN_IDS.has(c)) problems.push(`${s.id}: declares \`${c}\`, which is not a plan claim`);
  }
  assert.deepEqual(problems, [], 'the declaration table and the tests must agree in both directions');
  assert.ok(Object.values(SUITE_INTENT).flat().length > 60);
});

finishEvidenceSuite('v6.7 closure — Test Bench claim declarations match the tests');
