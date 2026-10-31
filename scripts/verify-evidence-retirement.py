"""Verify exact retirement membership and original byte identity; no product PASS implied."""
import hashlib,json,pathlib,subprocess
BASE='9b9152cf9db157c0ece2f2b65c2d00f630976d09'
def git(*args):return subprocess.check_output(['git',*args])
def check(ok,code):
    if not ok:raise ValueError(code)
def main():
    ledger=json.loads(pathlib.Path('docs/engineering/modernization/RETIREMENT.json').read_text())
    receipt=json.loads(pathlib.Path('docs/engineering/modernization/ARCHIVE_RECEIPT.json').read_text())
    check(receipt['status']=='ARCHIVE_DOWNLOAD_RESTORE_PASS' and receipt['source_commit']==BASE and receipt['files']==10516,'ARCHIVE_PROOF')
    check(ledger['archive_sha256']==receipt['archive_sha256'] and ledger['manifest_sha256']==receipt['manifest_sha256'],'ARCHIVE_IDENTITY')
    check(ledger['retired_test_files']==[] and ledger['claims_removed']==[],'PROTECTION_REMOVAL')
    entries={}
    for row in git('ls-tree','-r','-l','-z',BASE).split(b'\0'):
        if row:
            meta,path=row.split(b'\t',1);mode,kind,blob,size=meta.split();entries[path.decode()]=(mode.decode(),blob.decode(),int(size))
    removed=ledger['removed'];seen=set()
    check(len(removed)==ledger['count'] and sum(x['bytes'] for x in removed)==ledger['bytes'],'COUNT')
    for item in removed+ledger['consolidated']:
        p=item['path'];check(p not in seen,'DUPLICATE');seen.add(p)
        check(p in entries and entries[p]==(item['mode'],item['blob'],item['bytes']),'ORIGINAL_IDENTITY')
        raw=git('show',BASE+':'+p)
        check(hashlib.sha256(raw).hexdigest()==item['sha256'],'ORIGINAL_SHA256')
    for item in removed:
        p=item['path']
        check(p.startswith(('docs/qualification/','docs/build-contract/','docs/archive/')) and p.endswith(('.log','.png','.jpg','.jpeg','.tar.gz','.zip','.mp4','.webm')),'SCOPE')
        check(not p.startswith(('docs/qualification/v6.8.6/','docs/build-contract/v6.8.6/','docs/qualification/runs/')),'CURRENT_EVIDENCE')
        check(not pathlib.Path(p).exists(),'RETIRED_COPY_PRESENT')
    deleted=git('diff','--name-only','--diff-filter=D',BASE,'HEAD').decode().splitlines()
    check(set(deleted)=={x['path'] for x in removed},'UNDECLARED_REMOVAL')
    # Product, financial, consent, Governor, privacy, native and execution source is untouched.
    check(not git('diff','--name-only',BASE,'HEAD','--','src','server','migrations','public','package.json','package-lock.json').strip(),'PRODUCT_CHANGED')
    print(json.dumps(dict(status='RETIREMENT_IDENTITY_PASS',source=git('rev-parse','HEAD').decode().strip(),removed=len(removed),retired_bytes=ledger['bytes'],consolidated=len(ledger['consolidated']),original_sha256_verified=True,product_source_unchanged=True,release_grid='NOT_RUN')))
if __name__=='__main__':main()
