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
    # The original modernization was docs-only relative to v6.8.6.
    # The integration is intentionally a NEW product version. Preserve exact
    # v6.8.6.1 voice bytes except the two explicitly reviewed claim/manifest
    # registration files; never misreport legitimate voice code as a
    # modernization-caused regression or waive source identity entirely.
    voice='3841331990cd59ee31cf90d11d3645368c215cc8'
    current_version=json.loads(pathlib.Path('package.json').read_text()).get('version')
    if current_version=='6.8.6.1':
        check(git('merge-base','--is-ancestor',voice,'HEAD')==b'', 'VOICE_ANCESTRY')
        # The first corrective qualifier found that two new Scribe instruction
        # sources were absent from the canonical registry. Only the registry
        # inventory correction is newly authorized; all other voice product
        # sources remain pinned to the frozen owner-smoke version.
        allowed={'src/utils/bench/suites.ts','src/utils/bench/planIntent.ts',
                 'src/utils/instructions/registry.ts'}
        different=set(git('diff','--name-only',voice,'HEAD','--',
                          'src','server','migrations','public','package.json','package-lock.json').decode().splitlines())
        check(different <= allowed, 'VOICE_PRODUCT_IDENTITY')
        detail={'voice_source':voice,'voice_product_differences':sorted(different),
                'product_equivalent_to_voice_except_registered_claims':True}
    else:
        check(not git('diff','--name-only',BASE,'HEAD','--','src','server','migrations','public','package.json','package-lock.json').strip(),'PRODUCT_CHANGED')
        detail={'product_source_unchanged':True}
    print(json.dumps(dict(status='RETIREMENT_IDENTITY_PASS',source=git('rev-parse','HEAD').decode().strip(),removed=len(removed),retired_bytes=ledger['bytes'],consolidated=len(ledger['consolidated']),original_sha256_verified=True,release_grid='NOT_RUN',**detail)))
if __name__=='__main__':main()
