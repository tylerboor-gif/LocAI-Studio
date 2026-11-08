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
  const entry=[...(ledger?.removed??[]),...(ledger?.consolidated??[])].find(x=>x.path===path);
  if(entry?.archive_tag) {
    const archive=ledger.archives?.[entry.archive_tag];
    const proof=()=>{throw new Error('ARCHIVE_PROOF_REQUIRED');};
    if(!archive || receipt?.status!=='ARCHIVE_DOWNLOAD_RESTORE_PASS' || receipt.tag!==entry.archive_tag || receipt.draft!==false || receipt.immutable!==true || receipt.removal_authorized!==true) proof();
    for(const key of ['source_commit','source_tree','archive_sha256','manifest_sha256']) {
      const pattern=key.endsWith('sha256') ? /^[a-f0-9]{64}$/ : /^[a-f0-9]{40}$/;
      if(!pattern.test(archive[key]??'') || entry[key]!==archive[key] || receipt[key]!==archive[key]) proof();
    }
    if(!Number.isInteger(archive.files) || archive.files<1 || receipt.files!==archive.files || receipt.tag_commit!==archive.source_commit) proof();
    if(!entry || entry.blob!==blob || !/^[a-f0-9]{64}$/.test(entry.sha256??'') || !['100644','100755'].includes(entry.mode) || !Number.isInteger(entry.bytes) || entry.bytes<0) throw new Error('UNAPPROVED_RETIREMENT: '+path);
    // The complete restore receipt binds the archive to this exact Git tree.
    // Recheck the individual original rather than trusting a hand-edited ledger digest.
    const tree=execFileSync('git',['rev-parse',archive.source_commit+'^{tree}'],{encoding:'utf8'}).trim();
    if(tree!==archive.source_tree) proof();
    const raw=historicalBytes(path,archive.source_commit);
    const metadata=execFileSync('git',['ls-tree','-l',archive.source_commit,'--',path],{encoding:'utf8'}).trim().split('\t')[0].trim().split(/\s+/);
    if(metadata[0]!==entry.mode || metadata[1]!=='blob' || metadata[2]!==blob || Number(metadata[3])!==entry.bytes || raw.length!==entry.bytes || createHash('sha256').update(raw).digest('hex')!==entry.sha256) throw new Error('UNAPPROVED_RETIREMENT: '+path);
    return entry;
  }
  // Existing rows keep their original first-archive authority; no new source
  // may fall back to that receipt merely by dropping its archive selector.
  if(receipt?.status!=='ARCHIVE_DOWNLOAD_RESTORE_PASS' || receipt.source_commit!==HISTORICAL_BASE || receipt.files!==10516 || receipt.archive_sha256!==ledger?.archive_sha256 || ledger.source_commit!==HISTORICAL_BASE || (entry?.source_commit && entry.source_commit!==HISTORICAL_BASE)) throw new Error('ARCHIVE_PROOF_REQUIRED');
  if(!entry || entry.blob!==blob || !/^[a-f0-9]{64}$/.test(entry.sha256??'')) throw new Error('UNAPPROVED_RETIREMENT: '+path);
  return entry;
}
export function retiredEntry(path,blob) {
  const ledger=JSON.parse(readFileSync('docs/engineering/modernization/RETIREMENT.json','utf8'));
  const entry=[...(ledger.removed??[]),...(ledger.consolidated??[])].find(x=>x.path===path);
  const receiptPath=entry?.archive_tag ? ledger.archives?.[entry.archive_tag]?.receipt_path : 'docs/engineering/modernization/ARCHIVE_RECEIPT.json';
  if(typeof receiptPath!=='string' || !/^docs\/engineering\/modernization\/[A-Z_]+\.json$/.test(receiptPath)) throw new Error('ARCHIVE_PROOF_REQUIRED');
  const receipt=JSON.parse(readFileSync(receiptPath,'utf8'));
  return validateRetirementEntry(path,blob,ledger,receipt);
}
