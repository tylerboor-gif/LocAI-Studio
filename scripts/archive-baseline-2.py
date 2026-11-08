"""GitHub-hosted preservation rehearsal. Never deletes or modifies tracked source."""
import hashlib, json, os, pathlib, subprocess, tarfile, tempfile
BASE='d2617ea173ab37d87b3af753548f812468c856d0'
TREE='d88af8e69bb196f8584393aa1536218376e27def'
REPO='tylerboor-gif/LocAI-Studio'
TAG='archive-locai-v6.8.6.4-d2617ea1'
def command(*args, check=True):
    r=subprocess.run(args,check=False,capture_output=True)
    if check and r.returncode: raise RuntimeError('archive operation failed: '+args[0]+' '+args[1]+' '+r.stderr.decode(errors='replace')[-2000:])
    return r
def api(path):return json.loads(command('gh','api',path).stdout)
def digest(path):
    h=hashlib.sha256()
    with open(path,'rb') as f:
        for part in iter(lambda:f.read(1024*1024),b''):h.update(part)
    return h.hexdigest()
def main():
    repo=api('repos/'+REPO)
    assert repo['private'] is True,'Refuse public archive of private project'
    assert command('git','rev-parse',BASE+'^{tree}').stdout.decode().strip()==TREE
    entries={}
    for raw in command('git','ls-tree','-r','-l','-z',BASE).stdout.split(b'\0'):
        if not raw:continue
        meta,path=raw.split(b'\t',1); mode,kind,blob,size=meta.split()
        assert kind==b'blob' and mode in [b'100644',b'100755']
        entries[path.decode()]={'blob':blob.decode(),'mode':mode.decode(),'bytes':int(size)}
    assert len(entries)==7673 and sum(x['bytes'] for x in entries.values())==127180663
    work=pathlib.Path(tempfile.mkdtemp(prefix='locai-evidence-',dir=os.environ['RUNNER_TEMP']))
    archive=work/'locai-source-v6.8.6.4-d2617ea1.tar.gz'
    command('git','archive','--format=tar.gz','--output='+str(archive),BASE)
    seen=set();index=[]
    with tarfile.open(archive,'r:gz') as tf:
        for member in tf:
            assert not pathlib.PurePosixPath(member.name).is_absolute() and '..' not in pathlib.PurePosixPath(member.name).parts
            if member.isdir():continue
            assert member.isfile() and member.name not in seen and member.name in entries,'Unsafe or unexpected archive entry'
            seen.add(member.name);original=entries[member.name];raw=tf.extractfile(member).read()
            assert len(raw)==original['bytes']
            assert hashlib.sha1(b'blob '+str(len(raw)).encode()+b'\0'+raw).hexdigest()==original['blob']
            assert bool(member.mode&0o111)==(original['mode']=='100755')
            index.append(dict(path=member.name,source_commit=BASE,**original,sha256=hashlib.sha256(raw).hexdigest(),disposition='original baseline preservation; no removal approval'))
    assert seen==set(entries)
    manifest=work/'locai-source-v6.8.6.4-d2617ea1.manifest.json'
    data=dict(schema=1,source_commit=BASE,source_tree=TREE,files=7673,logical_bytes=127180663,archive_sha256=digest(archive),entries=sorted(index,key=lambda x:x['path']))
    manifest.write_text(json.dumps(data,sort_keys=True,separators=(',',':'))+'\n')
    def lookup_release():
        matches=[r for r in api('repos/'+REPO+'/releases?per_page=100') if r['tag_name']==TAG]
        assert len(matches)<=1,'Archive namespace collision'
        return matches[0] if matches else None
    release=lookup_release()
    if release is None:
        notes=work/'notes.md'
        notes.write_text('# Historical evidence preservation — NOT a product release\n\nExact second-archive source commit '+BASE+', tree '+TREE+'. Private complete source archive and per-entry original path/blob/mode/byte/SHA-256 index. No source removal is authorized by publication alone. Git history and archive branch remain. Separate payload copy within GitHub; not account-independent external storage and DRAFT PREPARATION ONLY: no removal until published with immutable=true and a fresh full restore verification. Repository immutability inspection currently requires unavailable Administration access. Not assumed immutable/protected. Original failed qualifications and owner evidence are preserved. Asset digest: '+data['archive_sha256']+'\n')
        command('gh','release','create',TAG,str(archive),str(manifest),'--repo',REPO,'--target',BASE,'--draft','--prerelease','--latest=false','--title','LocAI second historical evidence archive (not a product release)','--notes-file',str(notes))
    release=lookup_release()
    assert release['prerelease'] is True and BASE in release['body'],'Archive namespace collision or scope mismatch'
    assert release['target_commitish']==BASE,'Archive source mismatch'
    if release['draft']:
        assert not release.get('immutable',False),'Draft unexpectedly immutable'
        ref={'sha':None} # Draft publication has not yet established the archive tag.
    else:
        ref=api('repos/'+REPO+'/git/ref/tags/'+TAG)['object']
        if ref['type']=='tag':ref=api('repos/'+REPO+'/git/tags/'+ref['sha'])['object']
        assert ref['type']=='commit' and ref['sha']==BASE,'Archive tag moved'
        assert release.get('immutable') is True,'Published archive must actually be immutable'
    downloaded=work/'downloaded';downloaded.mkdir()
    command('gh','release','download',TAG,'--repo',REPO,'--pattern',archive.name,'--pattern',manifest.name,'--dir',str(downloaded))
    assert digest(downloaded/archive.name)==digest(archive),'Downloaded archive differs'
    assert digest(downloaded/manifest.name)==digest(manifest),'Downloaded manifest differs'
    restored=work/'restored';restored.mkdir()
    with tarfile.open(downloaded/archive.name,'r:gz') as tf:
        for member in tf:
            assert member.isdir() or member.isfile()
            assert not pathlib.PurePosixPath(member.name).is_absolute() and '..' not in pathlib.PurePosixPath(member.name).parts
        tf.extractall(restored,filter='data')
    actual={p.relative_to(restored).as_posix() for p in restored.rglob('*') if p.is_file()}
    assert actual==set(entries)
    for item in index:
        path=restored/item['path'];raw=path.read_bytes()
        assert len(raw)==item['bytes'] and digest(path)==item['sha256']
        assert hashlib.sha1(b'blob '+str(len(raw)).encode()+b'\0'+raw).hexdigest()==item['blob']
        assert bool(path.stat().st_mode&0o111)==(item['mode']=='100755')
    receipt=dict(schema=1,status='ARCHIVE_DOWNLOAD_RESTORE_PASS',source_commit=BASE,source_tree=TREE,files=7673,logical_bytes=127180663,archive_sha256=digest(archive),manifest_sha256=digest(manifest),release_id=release['id'],release_url=release['html_url'],tag=TAG,tag_commit=ref['sha'],immutable=release.get('immutable',False),draft=release['draft'],removal_authorized=(not release['draft'] and release.get('immutable') is True),protected_tag='NOT_VERIFIED',external_account_independent_backup=False,asset_names=[archive.name,manifest.name],asset_ids={a['name']:a['id'] for a in release['assets'] if a['name'] in [archive.name,manifest.name]},assessed_source=command('git','rev-parse','HEAD').stdout.decode().strip(),github_run_id=os.environ['GITHUB_RUN_ID'],no_tracked_files_removed=True)
    receipt_path=work/('second-archive-receipt-'+os.environ['GITHUB_RUN_ID']+'.json')
    receipt_path.write_text(json.dumps(receipt,sort_keys=True,indent=2)+'\n')
    if release['draft']:
        command('gh','release','upload',TAG,str(receipt_path),'--repo',REPO)
    print('ARCHIVE_RECEIPT_JSON='+json.dumps(receipt,sort_keys=True))
    with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as f:f.write('## Verified archive recovery\n\n'+json.dumps(receipt,indent=2)+'\n')
if __name__=='__main__':main()
