import subprocess,json,time,pathlib,hashlib,datetime
out=pathlib.Path('/tmp/locai-v6841-evidence/gate-f/frozen');out.mkdir(parents=True,exist_ok=True)
def git(*args):return subprocess.check_output(['git',*args],text=True).strip()
source=git('rev-parse','HEAD');assert source=='c8aac8311ca27bd2e680e7e7a81b5efa65f91359';assert not git('status','--porcelain')
rows=[]
for raw in subprocess.check_output(['git','ls-tree','-rz','--full-tree',source]).split(b'\0'):
 if not raw:continue
 meta,path=raw.decode().split('\t',1);mode,typ,blob=meta.split()
 if not(path.startswith('docs/')or('/'not in path and path.endswith('.md'))):rows.append(dict(path=path,mode=mode,type=typ,blob=blob))
manifest=dict(sourceSha=source,sourceTree=git('rev-parse','HEAD^{tree}'),scope='All tracked non-documentation entries; excludes docs/ and root *.md only',encoding='UTF-8 compact JSON array in Git tree order',entryCount=len(rows),entriesSha256=hashlib.sha256(json.dumps(rows,separators=(',',':')).encode()).hexdigest(),entries=rows)
(out/'source-manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
files=['tests/mounted-ui/tai-stabilization.tsx','tests/live-session/apple-interruption-boundary.ts','tests/mounted-ui/tai-provider-lifecycle.tsx','tests/provider-wire/gemini-argon-contract.ts','tests/pricing/gemini-argon.ts','tests/surface-parity/gemini-argon-surfaces.tsx','tests/mounted-ui/hub-artifact-presentation.tsx','tests/bench-integrity/plan-intent.ts','tests/bench-integrity/v684-engineering-handoff.ts','tests/bench-integrity/owner-plan-authority.ts','tests/mounted-ui/app-root.tsx','tests/provider-wire/gemini-interactions-engine.ts','tests/artifact-contracts/owner-exception-eligibility.tsx','tests/artifact-contracts/owner-verification-exceptions.ts','tests/mounted-ui/hub-toolbar-consolidation.tsx']
for f in files:assert pathlib.Path(f).is_file(),f
commands=[['npm','run','check:version'],['npm','run','typecheck'],['npm','run','build'],['node','scripts/run-suites.mjs',*files,'--no-cache','--report','--report-dir',str(out/'targeted')]]
receipt=dict(sourceSha=source,sourceTree=manifest['sourceTree'],fingerprint=manifest['entriesSha256'],selectedFiles=files,startedAt=datetime.datetime.now(datetime.timezone.utc).isoformat(),statusBefore=git('status','--porcelain'),checks=[],complete=False)
for n,cmd in enumerate(commands):
 start=time.time();before=git('status','--porcelain');assert not before
 with (out/f'{n}.log').open('w') as log:r=subprocess.run(cmd,stdout=log,stderr=subprocess.STDOUT)
 after=git('status','--porcelain');receipt['checks'].append(dict(command=cmd,exit=r.returncode,seconds=time.time()-start,statusBefore=before,statusAfter=after,head=git('rev-parse','HEAD')))
 (out/'checks.json').write_text(json.dumps(receipt,indent=2)+'\n');print(n,r.returncode,round(time.time()-start,1),flush=True)
 if r.returncode or after:break
else:
 receipt['complete']=True
receipt['statusAfter']=git('status','--porcelain');receipt['finishedAt']=datetime.datetime.now(datetime.timezone.utc).isoformat();(out/'checks.json').write_text(json.dumps(receipt,indent=2)+'\n')
