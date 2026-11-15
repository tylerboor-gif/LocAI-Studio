import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { selectImpacted, reuseDecision, environmentKey, RUNNER_VERSION, analyzeMetafile, dependencyPathsOverlap } from './test-impact.mjs';
import { claimsFromSource, claimProblems, validateNativeResult, retiredClaimsFor } from './preflight.mjs';
test('unknown computed runtime reads expand selection', () => {
  const files=['tests/x/a.ts']; const index={tests:{[files[0]]:{inputs:['src/a.ts'],scope:'tree',literalTokens:[],repoWalk:false}}};
  assert.equal(selectImpacted({files,changed:['src/a.ts'],index}).size,1);
  // Known module input belongs to a second test; unknown reader still runs.
  index.tests['tests/y/b.ts']={inputs:['src/b.ts'],scope:'bundle'};
  assert.equal(selectImpacted({files,changed:['src/b.ts'],index}).size,1);
});
test('declared directory, ancestor, deleted and invalid paths cannot narrow falsely', () => {
  const file='tests/x/a.ts', index={tests:{[file]:{inputs:['src/a.ts'],scope:'bundle',declaredDeps:['fixtures']}}};
  for(const changed of [['fixtures/new.json'],['fixtures'],['new/resolver.ts'],['src']]) assert.equal(selectImpacted({files:[file],changed,index}).size,1);
  assert.equal(dependencyPathsOverlap('../escape','src/a.ts'),true);
  assert.equal(dependencyPathsOverlap('fixtures','fixtures-other/a.json'),false);
  assert.equal(dependencyPathsOverlap('fixtures/','fixtures/a.json'),true);
});
test('native/runtime results never reused before dependency validation', () => {
  const file='tests/x/a.ts', index={tests:{[file]:{scope:'tree',inputs:['src/a.ts'],lastPass:{fingerprint:'fake'}}}};
  assert.equal(reuseDecision(index,file,{env:environmentKey(),optionsKey:'x'}).reuse,false);
  assert.notDeepEqual(environmentKey({PATH:'/tool/a'}), environmentKey({PATH:'/tool/b'}));
  assert.notDeepEqual(environmentKey({SDKROOT:'/sdk/a'}), environmentKey({SDKROOT:'/sdk/b'}));
  assert.notEqual(RUNNER_VERSION,'tqe-1');
});
test('declaration is selection data, not trusted proof of complete filesystem reads', () => {
  const root=mkdtempSync(join(tmpdir(),'locai-dep-negative-'));
  try {
    mkdirSync(join(root,'src'));writeFileSync(join(root,'src/a.ts'),"import {readFileSync} from 'node:fs';\n// @locai-test-deps none — assertion only\nreadFileSync(computedPath);\n");
    const result=analyzeMetafile({inputs:{'src/a.ts':{}}},root);
    assert.equal(result.scope,'tree');
  } finally {rmSync(root,{recursive:true,force:true});}
});
test('AST claims ignore prose; known late ambient metadata failure is caught', () => {
  const old=claimsFromSource('fixture.ts',"proves({claim:undefined as never,id:'harness'},()=>{});");
  const current=claimsFromSource('fixture.ts',"proves({claim:'v685.ambient_listening',id:'harness'},()=>{});");
  assert.deepEqual(old.claims,[]);
  assert.match(claimProblems('tests/artifact-contracts/a.ts',current,old,['artifact.execution_binary_roundtrip']).join(),/undeclared claim/);
  const valid=claimsFromSource('fixture.ts',"proves({claim:['a','b']},()=>{}); // claim: 'prose'\n");
  assert.deepEqual(valid.claims,['a','b']);
  assert.deepEqual(claimProblems('fixture.ts',valid,valid,['a','b']),[]);
  assert.match(claimProblems('fixture.ts',{claims:[],dynamic:[]},valid,[]).join(),/removed claim/);
});
test('a claim retired for one file may leave that file only; one retired everywhere may leave any', () => {
  const retired=[{claim:'feature.gone'},{claim:'shared.claim',file:'tests/a/one.ts'}];
  const had=claimsFromSource('x.ts',"proves({claim:['feature.gone','shared.claim']},()=>{});"), now={claims:[],dynamic:[]};
  assert.deepEqual(claimProblems('tests/a/one.ts',now,had,[],retiredClaimsFor(retired,'tests/a/one.ts')),[]);
  assert.deepEqual(claimProblems('tests/a/two.ts',now,had,[],retiredClaimsFor(retired,'tests/a/two.ts')),['tests/a/two.ts: removed claim requires reviewed supersession shared.claim']);
  assert.deepEqual(retiredClaimsFor(retired),['feature.gone'],'a suite may stop declaring only what is retired everywhere');
});

test('both runner paths reject an explicitly unmatched selection', () => {
  for (const extra of [[],['--no-cache','--report-dir',join(tmpdir(),'locai-zero-'+Date.now())]]) {
    const r=spawnSync(process.execPath,['scripts/run-suites.mjs','--suite','pricing','__modernization_nonexistent_test__',...extra],{encoding:'utf8',timeout:30000});
    assert.equal(r.status,3,r.stdout+r.stderr);
    assert.match(r.stderr,/matched zero files/);
    assert.doesNotMatch(r.stdout,/all 0 files.*passed/);
  }
});

test('native validation distinguishes historical comparators and exact existing limits from current failures', () => {
  const valid = { ran:true, compiler:'fixture', rows:[{scenario:'legacy',listener:'legacy-v6.8.3-listener',correct:false},{scenario:'current',listener:'voice-turn-engine',correct:true},{scenario:'S8-music-in-room-60s',listener:'voice-turn-engine',correct:false,knownLimit:true}],turnBoundaries:Array.from({length:4},()=>({correct:true})),yields:Array.from({length:7},()=>({correct:true})) };
  assert.equal(validateNativeResult('bargein',valid).status,'SCRIPTED_PASS');
  assert.throws(()=>validateNativeResult('bargein',{...valid,ran:false}),/NOT_RUN_OR_EMPTY/);
  assert.throws(()=>validateNativeResult('bargein',{...valid,rows:[]}),/NOT_RUN_OR_EMPTY/);
  const fail=structuredClone(valid);fail.rows[1].correct=false;
  assert.throws(()=>validateNativeResult('bargein',fail),/CURRENT_FAILURE: current/);
  const newLimit=structuredClone(valid);newLimit.rows[2].scenario='new-unapproved-limit';
  assert.throws(()=>validateNativeResult('bargein',newLimit),/NEW_LIMIT/);
  assert.throws(()=>validateNativeResult('bargein',{...valid,turnBoundaries:[]}),/REQUIRED_SCENARIOS/);
  assert.throws(()=>validateNativeResult('ambient',{ran:true,compiler:'fixture',rows:[{scenario:'privacy',correct:false}]}),/CURRENT_FAILURE/);
});

test('a failed native compile reports the compiler and its output, not only the reason', () => {
  const failed = { ran: false, compiled: false, reason: 'Swift compile failed', compiler: 'Apple Swift version X', output: 'ScreenGeometry.swift:9:3: error: example compiler message' };
  assert.throws(() => validateNativeResult('screen-geometry', failed), err => /NOT_RUN_OR_EMPTY: screen-geometry Swift compile failed/.test(err.message) && /compiler: Apple Swift version X/.test(err.message) && /compiled: false/.test(err.message) && /error: example compiler message/.test(err.message));
  assert.throws(() => validateNativeResult('screen-geometry', { ran: false, reason: 'Swift toolchain missing' }), /Swift toolchain missing$/);
});

import { lifecycle, assertLifecycle, LifecycleError } from './qualification-lifecycle.mjs';
import { historicalBytes, validateRetirementEntry } from './historical-evidence.mjs';

test('lifecycle refusal codes prove intended failures and a complete positive control succeeds', () => {
  const source='9b9152cf9db157c0ece2f2b65c2d00f630976d09', top='v6.8.6 QUALIFICATION PASS / NOT RELEASED';
  const summary={complete:true,dirty:false,source,counts:{EXECUTED:344,PASSED:344,FAILED:0,REUSED:0,SKIPPED:0,UNKNOWN:0,NOT_RUN:0}};
  const options={version:'6.8.6',summary,expectedCount:344,expectedSource:source};
  assert.equal(assertLifecycle(top,'Decision:** PASS',options),'PASS');
  const refuses=(fn,code)=>assert.throws(fn,e=>e instanceof LifecycleError && e.code===code);
  refuses(()=>assertLifecycle(top,'Decision:** PASS',{version:'6.8.6'}),'SUMMARY_REQUIRED');
  refuses(()=>assertLifecycle(top,'Decision:** PASS',{...options,summary:{...summary,counts:{...summary.counts,PASSED:343}}}),'COUNTS');
  refuses(()=>assertLifecycle(top,'Decision:** PASS',{...options,summary:{...summary,source:'0'.repeat(40)}}),'SOURCE_IDENTITY');
  refuses(()=>assertLifecycle(top,'Decision:** PASS',{...options,summary:{...summary,dirty:true}}),'INCOMPLETE_OR_DIRTY');
  refuses(()=>lifecycle('QUALIFICATION IN PROGRESS / QUALIFICATION BLOCKED'),'AMBIGUOUS_STATUS');
  refuses(()=>assertLifecycle('v6.8.6 QUALIFICATION BLOCKED / RELEASED','',options),'RELEASE_CLAIM');
});
test('pinned historical reads match original blobs and reject traversal/ambiguous source', () => {
  assert.ok(historicalBytes('BUILD_STATE.md').length>1000);
  assert.throws(()=>historicalBytes('../escape'),/HISTORICAL_IDENTITY_REQUIRED/);
  assert.throws(()=>historicalBytes('BUILD_STATE.md','main'),/HISTORICAL_IDENTITY_REQUIRED/);
});

test('missing historical copies require exact restore proof and explicit path/blob membership', () => {
  const source='9b9152cf9db157c0ece2f2b65c2d00f630976d09', entry={path:'docs/qualification/old.log',blob:'a'.repeat(40),sha256:'b'.repeat(64)};
  const ledger={source_commit:source,archive_sha256:'c'.repeat(64),removed:[entry]};
  const receipt={status:'ARCHIVE_DOWNLOAD_RESTORE_PASS',source_commit:source,files:10516,archive_sha256:'c'.repeat(64)};
  assert.equal(validateRetirementEntry(entry.path,entry.blob,ledger,receipt),entry);
  assert.throws(()=>validateRetirementEntry('docs/qualification/unapproved.log',entry.blob,ledger,receipt),/UNAPPROVED_RETIREMENT/);
  assert.throws(()=>validateRetirementEntry(entry.path,'d'.repeat(40),ledger,receipt),/UNAPPROVED_RETIREMENT/);
  assert.throws(()=>validateRetirementEntry(entry.path,entry.blob,ledger,{...receipt,status:'NOT_RUN'}),/ARCHIVE_PROOF_REQUIRED/);
  assert.throws(()=>validateRetirementEntry(entry.path,entry.blob,{...ledger,archive_sha256:'different'},receipt),/ARCHIVE_PROOF_REQUIRED/);
});

test('bundle pass without an attributable original source/run/test is not reusable', () => {
  const f='tests/x/a.ts',index={tests:{[f]:{scope:'bundle',inputs:['src/a.ts'],lastPass:{fingerprint:'fake',at:'then'}}}};
  const result=reuseDecision(index,f,{env:environmentKey(),optionsKey:'fixture'});
  assert.equal(result.reuse,false);
  assert.match(result.reason,/original source\/run\/test identity/);
});
