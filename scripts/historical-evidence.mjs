import { readFileSync } from 'node:fs';
// Original evidence is replayed at a pinned source, never inferred from a filename's age.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
export const HISTORICAL_BASE='9b9152cf9db157c0ece2f2b65c2d00f630976d09';
export function historicalBytes(path, source=HISTORICAL_BASE) {
  if(!/^[a-f0-9]{40}$/.test(source) || typeof path!=='string' || path.startsWith('/') || path.split('/').includes('..') || path.includes('\0') || path.includes('\\')) throw new Error('HISTORICAL_IDENTITY_REQUIRED');
  const raw=execFileSync('git',['show',source+':'+path],{maxBuffer:64*1024*1024});
  const expected=execFileSync('git',['rev-parse',source+':'+path],{encoding:'utf8'}).trim();
  const actual=createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex');
  if(actual!==expected)throw new Error('HISTORICAL_BLOB_MISMATCH: '+path);
  return raw;
}

export function validateRetirementEntry(path,blob,ledger,receipt) {
  if(receipt?.status!=='ARCHIVE_DOWNLOAD_RESTORE_PASS' || receipt.source_commit!==HISTORICAL_BASE || receipt.files!==10516 || receipt.archive_sha256!==ledger?.archive_sha256 || ledger.source_commit!==HISTORICAL_BASE) throw new Error('ARCHIVE_PROOF_REQUIRED');
  const entry=[...(ledger.removed??[]),...(ledger.consolidated??[])].find(x=>x.path===path);
  if(!entry || entry.blob!==blob || !/^[a-f0-9]{64}$/.test(entry.sha256??'')) throw new Error('UNAPPROVED_RETIREMENT: '+path);
  return entry;
}
export function retiredEntry(path,blob) {
  const ledger=JSON.parse(readFileSync('docs/engineering/modernization/RETIREMENT.json','utf8'));
  const receipt=JSON.parse(readFileSync('docs/engineering/modernization/ARCHIVE_RECEIPT.json','utf8'));
  return validateRetirementEntry(path,blob,ledger,receipt);
}
