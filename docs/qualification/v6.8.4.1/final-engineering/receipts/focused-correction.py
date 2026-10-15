from pathlib import Path
import subprocess,json,time,hashlib
out=Path('/tmp/locai-v6841-evidence/gate-f/release-notes-final');out.mkdir(parents=True,exist_ok=True)
def git(*a):return subprocess.check_output(['git',*a],text=True).strip()
sha=git('rev-parse','HEAD');assert sha=='5fdcac09c23bf7e1449fcabcf6282cffac7586d3';assert not git('status','--porcelain')
assert git('diff','--name-only','c8aac83',sha)=='tests/mounted-ui/app-root.tsx'
assert not git('diff','c8aac83',sha,'--','src','scripts','package.json','package-lock.json','tsconfig.app.json','tsconfig.json','vite.config.ts')
rows=[]
for raw in subprocess.check_output(['git','ls-tree','-rz','--full-tree',sha]).split(b'\0'):
 if not raw:continue
 meta,path=raw.decode().split('\t',1);mode,typ,blob=meta.split()
 if not(path.startswith('docs/')or('/'not in path and path.endswith('.md'))):rows.append(dict(path=path,mode=mode,type=typ,blob=blob))
manifest=dict(sourceSha=sha,sourceTree=git('rev-parse','HEAD^{tree}'),scope='All tracked non-documentation entries; excludes docs/ and root *.md only',encoding='UTF-8 compact JSON array in Git tree order',entryCount=len(rows),entriesSha256=hashlib.sha256(json.dumps(rows,separators=(',',':')).encode()).hexdigest(),entries=rows)
(out/'source-manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
receipt=dict(sourceSha=sha,sourceTree=manifest['sourceTree'],priorSource='c8aac8311ca27bd2e680e7e7a81b5efa65f91359',onlyChangedFile='tests/mounted-ui/app-root.tsx',statusBefore=git('status','--porcelain'),productConfigDependenciesBuildInputEquivalent=True,checks=[])
for i,cmd in enumerate([['node','scripts/run-suites.mjs','--suite','mounted-ui','app-root.tsx','--no-cache','--report','--report-dir',str(out/'targeted')],['npm','run','check:version']]):
 start=time.time()
 with (out/f'{i}.log').open('w') as log:r=subprocess.run(cmd,stdout=log,stderr=subprocess.STDOUT)
 receipt['checks'].append(dict(command=cmd,exit=r.returncode,seconds=time.time()-start));(out/'receipt.json').write_text(json.dumps(receipt,indent=2)+'\n');print(i,r.returncode,flush=True)
 if r.returncode:break
receipt['statusAfter']=git('status','--porcelain');(out/'receipt.json').write_text(json.dumps(receipt,indent=2)+'\n')
