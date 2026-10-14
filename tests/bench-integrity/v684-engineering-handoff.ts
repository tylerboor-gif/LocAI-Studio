import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { proves, finishEvidenceSuite } from '../support/evidence';
import { releaseManifest, releaseManifestProblems, PERMANENT_SUITES } from '../../src/utils/bench/suites';
import { parseBuildPlanClaims, verifyParserCompleteness } from '../../src/utils/bench/planClaims';
import { SUITE_INTENT } from '../../src/utils/bench/planIntent';
import { evaluateReleaseGate } from '../../src/utils/bench/report';

proves({claim:['v684.f01','v684.f02','v684.f03','v684.f04'],id:'v684.handoff.permanent_manifest_claims_and_partial_evidence_cannot_qualify',evidence:'production-behavior',sourceRef:'Permanent release manifest/strict claim parser → production release gate; original clean Gate D targeted receipts'},()=>{
  const files:string[]=[];const walk=(d:string)=>{for(const name of readdirSync(d)){const path=join(d,name);if(statSync(path).isDirectory())walk(path);else files.push(path);}};walk('tests');
  const manifest=releaseManifest('6.8.4')!;assert.equal(manifest.releaseBlocking.length,17);assert.deepEqual(new Set(manifest.releaseBlocking),new Set(PERMANENT_SUITES.map(s=>s.id)));
  assert.deepEqual(releaseManifestProblems(manifest,files),[]);
  const text=readFileSync('docs/build-contract/V6_8_4_QUALIFICATION_CLAIM_DELTA.md','utf8'),claims=parseBuildPlanClaims(text);
  assert.equal(claims.claims.length,45);assert.deepEqual(verifyParserCompleteness(text,claims),[]);
  const declared=new Set(Object.values(SUITE_INTENT).flat());for(const c of claims.claims)assert.ok(declared.has(c.id),`Permanent claim declaration missing: ${c.id}`);
  const preflight=JSON.parse(readFileSync('docs/qualification/v6.8.4/gate-d/receipts/preflight.json','utf8'));
  assert.equal(preflight.sha,'588f6925cfe5108630a99983b00c41159c5affc9');assert.equal(preflight.statusBefore,'');assert.equal(preflight.statusAfter,'');assert.ok(preflight.checks.every((c:any)=>c.exit===0));
  const targeted=JSON.parse(readFileSync('docs/qualification/v6.8.4/gate-d/receipts/targeted/summary.json','utf8'));
  assert.equal(targeted.dirty,false);assert.equal(targeted.commit,preflight.sha);
  // Five targeted passes cannot establish a new frozen source/full release.
  const gate=evaluateReleaseGate({candidate:'v6.8.4',runId:'targeted-only',runAddressed:false,inputs:[],typecheck:'pass',productionBuild:'pass',claims:[],
    planCoverage:{authority:{},unaccounted:['complete release qualification'],integrity:[]},blockers:['Owner final implementation smoke and independent qualification pending'],ownerSmoke:['Mac performance / accepted audio-feedback deferment'],liveCanaries:['Google Live Free/Paid and usage provenance']} as never);
  assert.equal(gate.ok,false);assert.equal(gate.level,'checkpoint');assert.ok(gate.reasons.some(r=>r.includes('immutable run')));assert.ok(gate.visible.some(r=>r.includes('Google Live')));
});
proves({claim:['v684.f05','v684.f06'],id:'v684.handoff.owner_deferments_and_required_smoke_are_visible',evidence:'artifact',mechanism:'artifact',sourceRef:'Existing current issue register and preserved Gate B owner continuation authority'},()=>{
  const supplement=readFileSync('docs/build-contract/V6_8_4_GATE_B_OWNER_REVIEW_RESUME_2026_10_14.md','utf8'),issues=readFileSync('docs/V6_8_4_ISSUE_STATUS.md','utf8');
  assert.match(supplement,/OWNER-CONFIRMED/);assert.match(supplement,/OPEN \/ OWNER-ACCEPTED DEFERMENT/);assert.match(supplement,/must NOT run the complete release/);
  assert.match(issues,/FALSE BARGE-IN \/ AUDIO FEEDBACK/);assert.match(issues,/stutter/i);assert.match(issues,/entitlement.*unverified|unverified.*entitlement/i);
  assert.match(issues,/OWNER ACCEPTED.*continuation|OWNER ACCEPTED FOR CONTINUATION/i);assert.match(issues,/Hard Stop refuses unbounded Live/);
});
finishEvidenceSuite('v6.8.4 engineering checkpoint integrity; partial receipts remain partial, full qualification/provider-live acceptance is not claimed');
