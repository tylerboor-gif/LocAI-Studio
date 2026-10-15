import subprocess,json,time
from pathlib import Path
out=Path('/tmp/locai-v684-r1/final-frozen');out.mkdir(exist_ok=True)
record={'sourceSha':subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip(),'sourceTree':subprocess.check_output(['git','rev-parse','HEAD^{tree}'],text=True).strip(),'statusBefore':subprocess.check_output(['git','status','--porcelain'],text=True),'checks':[],'scope':'R1 explicit affected files only; not complete qualification grid'}
assert not record['statusBefore'],'Clean source required'
files=['tests/mounted-ui/app-root.tsx','tests/bench-integrity/owner-plan-authority.ts','tests/bench-integrity/plan-intent.ts','tests/bench-integrity/v684-engineering-handoff.ts']
for f in files:assert Path(f).is_file(),f
for name,cmd in [('version',['npm','run','check:version']),('typecheck',['npm','run','typecheck']),('build',['npm','run','build']),('targeted',['node','scripts/run-suites.mjs',*files,'--no-cache','--report','--report-dir',str(out/'targeted')])]:
 t=time.time()
 with (out/(name+'.console.log')).open('w') as log:r=subprocess.run(cmd,stdout=log,stderr=subprocess.STDOUT)
 record['checks'].append({'name':name,'command':cmd,'exit':r.returncode,'elapsedSeconds':round(time.time()-t,3)})
 (out/'preflight.json').write_text(json.dumps(record,indent=2)+'\n');print(name,r.returncode,flush=True)
 if r.returncode:raise SystemExit(r.returncode)
record['statusAfter']=subprocess.check_output(['git','status','--porcelain'],text=True);assert not record['statusAfter']
(out/'preflight.json').write_text(json.dumps(record,indent=2)+'\n')
