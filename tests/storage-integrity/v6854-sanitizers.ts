import '../support/setup';
import { strict as assert } from 'node:assert';
import { sanitizeRoleIcon } from '../../src/components/RoleIconPicker';
import { canonicalizeLocalRef } from '../../src/utils/localArtifactRef';
import { collectReferenceDataUris } from '../../src/utils/referenceSpec';
import { idbPut } from '../../src/utils/idb';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

proves({claim:undefined as never,id:'v6854.f.sanitizer_control_boundaries_and_unicode',evidence:'production-behavior',sourceRef:'RoleIconPicker.sanitizeRoleIcon and canonicalizeLocalRef; exhaustive ASCII control boundaries + non-BMP glyphs'},()=>{
  for(let n=0;n<32;n++){
    const c=String.fromCharCode(n);assert.equal(sanitizeRoleIcon('◆'+c+'⚙'),'◆⚙');
    assert.equal(canonicalizeLocalRef('folder/a'+c+'b').ok,false);
  }
  assert.equal(sanitizeRoleIcon('◆\u007f⚙'),'◆⚙');assert.equal(sanitizeRoleIcon('<>&"\'`\\'),'');
  assert.equal(sanitizeRoleIcon(' 🪐⚙✦ '),'🪐⚙');
  assert.deepEqual(canonicalizeLocalRef('folder/./a.txt'),{ok:true,name:'folder/a.txt'});
  for(const path of ['../a','/a','https://example.com/a','a%2fb'])assert.equal(canonicalizeLocalRef(path).ok,false);
});
await provesAsync({claim:undefined as never,id:'v6854.f.reference_failure_retains_original_cause',evidence:'production-behavior',sourceRef:'Real IndexedDB reference → failed fetch → preparation error → numbered collection error; no provider'},async()=>{
  const previous=globalThis.fetch, failure=new Error('fixture connection failure');let calls=0;
  await idbPut('out:lint-reference-fixture','https://fixture.invalid/image.png');
  globalThis.fetch=async()=>{calls++;throw failure;};
  try {
    await assert.rejects(collectReferenceDataUris({members:[{entryId:'lint-reference-fixture',role:'subject'}],voiceIds:[],remoteCache:false}),error=>{
      assert.ok(error instanceof Error);assert.match(error.message,/Reference 1 cannot be used/);
      const cause=(error as Error & {cause:Error & {cause:unknown}}).cause;
      assert.match(cause.message,/link that could not be loaded/);assert.equal(cause.cause,failure);return true;
    });assert.equal(calls,1);
  } finally {globalThis.fetch=previous;}
});
finishEvidenceSuite('v6.8.5.4 maintenance sanitizer boundaries and retained reference cause');
