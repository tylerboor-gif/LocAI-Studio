import '../support/setup';
import { strict as assert } from 'node:assert';
import {createHash} from 'node:crypto';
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
proves({claim:'v6841.engineering_handoff',id:'v6841.handoff.frozen_owner_scope_and_permanent_registration',evidence:['production-behavior','artifact'],sourceRef:'Exact v6.8.4.1 owner contract bytes → strict claim projection / permanent manifest / preserved qualified baseline identity'},()=>{
  const bytes=readFileSync('docs/build-contract/V6_8_4_1_IMPLEMENTATION_2026_10_15.md');
  assert.equal(createHash('sha256').update(bytes).digest('hex'),'931001894ae7b2db27826609423216d888c2d48fa9e933ec9000558e13126ab6');
  const delta=readFileSync('docs/build-contract/V6_8_4_1_QUALIFICATION_CLAIM_DELTA.md','utf8'),parsed=parseBuildPlanClaims(delta);assert.equal(parsed.release,'6.8.4.1');assert.equal(parsed.claims.length,14);assert.ok(parsed.claims.every(c=>c.required));assert.deepEqual(verifyParserCompleteness(delta,parsed),[]);
  const r2Claims=['v6841.mini_stability','v6841.mini_geometry','v6841.voice_discovery','v6841.interruption','v6841.provider_workflow','v6841.argon_contract','v6841.argon_economics','v6841.argon_presentation','v6841.argon_surfaces','v6841.hub_artifact','v6841.worker_dismissal','v6841.engineering_handoff'];
  const r3Additions=['v6841.gemini_start_freeze','v6841.gemini_tier_consent'];const claimIds=parsed.claims.map(c=>c.id);
  assert.deepEqual(claimIds.filter(id=>!r3Additions.includes(id)),r2Claims,'all 12 original R2 claims remain, in order');
  assert.deepEqual(claimIds.filter(id=>r3Additions.includes(id)),r3Additions,'the two additions are exactly the reviewed R3 claims');
  assert.equal(new Set(claimIds).size,claimIds.length,'no duplicate claim identities');
  const declared=new Set(Object.values(SUITE_INTENT).flat());for(const c of parsed.claims)assert.ok(declared.has(c.id),c.id);
  assert.ok(SUITE_INTENT['live-session'].includes('v6841.gemini_start_freeze'));
  assert.ok(SUITE_INTENT['live-session'].includes('v6841.gemini_tier_consent'));
  const m=releaseManifest('6.8.4.1')!;assert.deepEqual(new Set(m.releaseBlocking),new Set(PERMANENT_SUITES.map(s=>s.id)));for(const file of m.newRegressions)assert.ok(statSync(file).isFile());assert.ok(m.newRegressions.includes('tests/mounted-ui/hub-artifact-presentation.tsx'));
  assert.ok(m.newRegressions.includes('tests/live-session/v6841-r3-gemini-start-freeze.ts'));
  assert.ok(m.newRegressions.includes('tests/mounted-ui/v6841-r3-gemini-rail.tsx'));
  const baseline=JSON.parse(readFileSync('docs/qualification/v6.8.4.1/gate-0/baseline-verification.json','utf8'));assert.equal(baseline.commit,'c2669433193e2313464ae45b61180feda8bd6362');assert.equal(baseline.entriesVerified,1022);assert.equal(baseline.fingerprint,'63faff8264489b764f42b00e073e334250809d3fe4b7b119f26356e09121a1c6');
  const notes=readFileSync('docs/qualification/v6.8.4.1/gate-d/README.md','utf8');assert.match(notes,/explicitly unsupported/);assert.match(notes,/not provider-live acceptance/);assert.match(notes,/original live sequence is not claimed reproduced/);
});
finishEvidenceSuite('v6.8.4 engineering checkpoint integrity; partial receipts remain partial, full qualification/provider-live acceptance is not claimed');
