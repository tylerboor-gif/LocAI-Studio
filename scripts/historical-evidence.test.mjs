import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {retiredEntry,validateRetirementEntry} from './historical-evidence.mjs';
const json=p=>JSON.parse(readFileSync(p,'utf8'));
const ledger=json('docs/engineering/modernization/RETIREMENT.json');
const receipt=json('docs/engineering/modernization/SECOND_ARCHIVE_PUBLISHED_RECEIPT.json');
const entry=ledger.removed.find(x=>x.archive_tag===receipt.tag);
test('second archive selects its immutable receipt and rejects missing or changed authority',()=>{
  assert.ok(entry);
  assert.deepEqual(retiredEntry(entry.path,entry.blob),entry);
  const validate=(l=ledger,r=receipt,b=entry.blob)=>validateRetirementEntry(entry.path,b,l,r);
  for(const patch of [{status:'NOT_RUN'},{immutable:false},{draft:true},{removal_authorized:false},{tag:'wrong'},{tag_commit:'0'.repeat(40)},{source_commit:'0'.repeat(40)},{source_tree:'0'.repeat(40)},{archive_sha256:'0'.repeat(64)},{manifest_sha256:'0'.repeat(64)},{files:0}]) assert.throws(()=>validate(ledger,{...receipt,...patch}),/ARCHIVE_PROOF_REQUIRED/);
  assert.throws(()=>validateRetirementEntry(entry.path,entry.blob,ledger,undefined),/ARCHIVE_PROOF_REQUIRED/);
  assert.throws(()=>validate(ledger,receipt,'0'.repeat(40)),/UNAPPROVED_RETIREMENT/);
  for(const patch of [{archive_tag:'missing'},{archive_tag:undefined},{bytes:entry.bytes+1},{mode:'100755'},{sha256:'0'.repeat(64)}]) {
    const l=structuredClone(ledger);Object.assign(l.removed.find(x=>x.path===entry.path),patch);
    assert.throws(()=>validate(l),/ARCHIVE_PROOF_REQUIRED|UNAPPROVED_RETIREMENT/);
  }
  const l=structuredClone(ledger);delete l.archives[receipt.tag];assert.throws(()=>validate(l),/ARCHIVE_PROOF_REQUIRED/);
});
test('original first-archive rows retain their exact historical receipt',()=>{
  const old=ledger.removed.find(x=>!x.archive_tag);
  const original=json('docs/engineering/modernization/ARCHIVE_RECEIPT.json');
  assert.deepEqual(validateRetirementEntry(old.path,old.blob,ledger,original),old);
  assert.throws(()=>validateRetirementEntry(old.path,old.blob,ledger,receipt),/ARCHIVE_PROOF_REQUIRED/);
  assert.throws(()=>validateRetirementEntry(entry.path,entry.blob,ledger,original),/ARCHIVE_PROOF_REQUIRED/);
});
