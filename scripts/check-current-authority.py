"""Validate scoped authority without regrading historical qualifications."""
import copy, json, pathlib, subprocess, tempfile
BASE='9b9152cf9db157c0ece2f2b65c2d00f630976d09'
class AuthorityError(ValueError): pass
def need(condition, code):
    if not condition: raise AuthorityError(code)
def validate(data, read_bytes, blob):
    need(data.get('schema')==1, 'SCHEMA')
    current=data['current_work']; qualified=data['latest_qualified_baseline']
    need(current['status'] in ('IN_PROGRESS_NOT_QUALIFIED','ENGINEERING_CLOSED_NOT_FULLY_QUALIFIED') and current['release_designation']=='NOT_RELEASED','CURRENT_SCOPE')
    need(qualified['integrated_commit']==BASE,'BASELINE_IDENTITY')
    need(qualified['qualified_commit']=='e4627cc43aeac1619432317b71da84bee8f4b3cb','QUALIFIED_IDENTITY')
    need(qualified['product_test_fingerprint']=='5cf3f3d60e1bbd433010d9ce9c1c3450c87133209038080371dc0d9f781efc70','FINGERPRINT')
    need(qualified['counts']=={'executed':344,'pass':344,'fail':0,'unknown':0,'not_run':0,'reused':0,'skipped':0},'COUNTS')
    need(qualified['release_designation']=='NOT_RELEASED','RELEASE')
    need(qualified['owner_mac']=='PENDING_SEPARATE' and qualified['macos27_sdk']=='PENDING_SEPARATE','ACCEPTANCE_SCOPE')
    for kind in ['report','log']:
        path=qualified[kind]; need(blob(path)==qualified[kind+'_blob'],'EVIDENCE_BLOB_'+kind.upper())
        read_bytes(path) # missing files cannot satisfy a negative through a wrong exception
    report=read_bytes(qualified['report']).decode()
    need('344 executed, 344 pass, 0 FAIL, 0 UNKNOWN, 0 NOT RUN' in report and 'Not released' in report,'REPORT')
    seen=set()
    for old in data['supersession']:
        need(old['path'] not in seen,'DUPLICATE_SUPERSESSION'); seen.add(old['path'])
        need(old['status']=='HISTORICAL_FAIL' and old['superseded_by']==qualified['report'] and old['original_bytes_preserved'] is True,'SUPERSESSION')
        need(b'FAIL' in read_bytes(old['path']),'FAIL_HISTORY')
    need(len(seen)==2,'SUPERSESSION_INCOMPLETE')
    need(data['archive']['commit']==BASE and data['archive']['independent_backup_verified'] is False and data['archive']['retirement_authorized_by_this_pointer'] is False,'ARCHIVE_SCOPE')
    return True
def selftest(data):
    # Explicit positive control and exact refusal reasons; not unrestricted throws.
    baseline=data['latest_qualified_baseline']; fake={baseline['report']:b'344 executed, 344 pass, 0 FAIL, 0 UNKNOWN, 0 NOT RUN. Not released',baseline['log']:b'log'}
    fake.update({x['path']:b'FAIL original' for x in data['supersession']})
    blobs={baseline[k]:baseline[k+'_blob'] for k in ['report','log']}
    assert validate(data,lambda p:fake[p],lambda p:blobs[p])
    for expected,change in [('COUNTS',lambda d:d['latest_qualified_baseline']['counts'].update({'pass':343})),('CURRENT_SCOPE',lambda d:d['current_work'].update(status='PASS')),('RELEASE',lambda d:d['latest_qualified_baseline'].update(release_designation='RELEASE')),('SUPERSESSION',lambda d:d['supersession'][0].update(status='PASS')),('ARCHIVE_SCOPE',lambda d:d['archive'].update(independent_backup_verified=True))]:
        bad=copy.deepcopy(data); change(bad)
        try: validate(bad,lambda p:fake[p],lambda p:blobs[p])
        except AuthorityError as error: assert str(error)==expected,(expected,error)
        else: raise AssertionError('negative control did not refuse '+expected)
def main():
    data=json.loads(pathlib.Path('docs/qualification/current.json').read_text())
    selftest(data)
    def original(path):return subprocess.check_output(['git','show',BASE+':'+path])
    def blob(path):return subprocess.check_output(['git','rev-parse',BASE+':'+path]).decode().strip()
    validate(data,lambda p:pathlib.Path(p).read_bytes(),blob)
    # Historical report bytes remain unchanged in this candidate.
    for path in [data['latest_qualified_baseline']['report'],data['latest_qualified_baseline']['log'],*[x['path'] for x in data['supersession']]]:
        need(pathlib.Path(path).read_bytes()==original(path),'HISTORY_CHANGED')
    for path in ['BUILD_STATE.md','RESUME.md','docs/LocAI_START_HERE.md']:
        text=pathlib.Path(path).read_text()
        if data.get('version')=='6.8.6.3' and data['current_work']['status']=='ENGINEERING_CLOSED_NOT_FULLY_QUALIFIED':
            top=text.split('\n# ')[0]
            need('NOT FULLY QUALIFIED' in top and 'baseline' in top and 'NOT RELEASED' in top,'ENTRYPOINT_SCOPE')
            continue
        if not text.endswith(original(path).decode()):
            ledger=json.loads(pathlib.Path('docs/engineering/modernization/RETIREMENT.json').read_text())
            receipt=json.loads(pathlib.Path('docs/engineering/modernization/ARCHIVE_RECEIPT.json').read_text())
            item=next((x for x in ledger['consolidated'] if x['path']==path),None)
            import hashlib
            need(item is not None and item['blob']==blob(path) and item['sha256']==hashlib.sha256(original(path)).hexdigest(),'HISTORICAL_SUFFIX_CHANGED')
            need(receipt['status']=='ARCHIVE_DOWNLOAD_RESTORE_PASS' and receipt['source_commit']==BASE and ledger['archive_sha256']==receipt['archive_sha256'],'ARCHIVE_PROOF')
        top=text.split('\n# ')[0]
        # A cross-version integration must identify the present unqualified work,
        # not falsely advertise the pre-modernization v6.8.6 candidate as current.
        # Preserve strict fail-closed checks for historical evidence and status.
        if data.get('version')=='6.8.6.1':
            need('INTEGRATION CANDIDATE' in top and 'NOT QUALIFIED' in top
                 and 'NOT RELEASED' in top and 'baseline' in top
                 and 'v6.8.6.1' in top,'ENTRYPOINT_SCOPE')
        elif data.get('version')=='6.8.6.3' and current['status']=='ENGINEERING_CLOSED_NOT_FULLY_QUALIFIED':
            need(('ENGINEERING CLOSED' in top or 'Engineering closed' in top)
                 and 'NOT FULLY QUALIFIED' in top and 'baseline' in top,'ENTRYPOINT_SCOPE')
        else:
            need('QUALIFICATION IN PROGRESS / NOT RELEASED' in top
                 and 'baseline' in top,'ENTRYPOINT_SCOPE')
    print(json.dumps(dict(status='AUTHORITY_PASS',source=subprocess.check_output(['git','rev-parse','HEAD']).decode().strip(),qualified_baseline=BASE,current_candidate='NOT_QUALIFIED',negative_controls=5,historical_records_unchanged=True)))
if __name__=='__main__': main()
