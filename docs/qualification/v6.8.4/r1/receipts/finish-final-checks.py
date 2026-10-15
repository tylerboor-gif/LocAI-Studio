import subprocess,json,time
from pathlib import Path
out=Path('/tmp/locai-v684-r1/final-continuation');out.mkdir(exist_ok=True)
r={'sourceSha':subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip(),'sourceTree':subprocess.check_output(['git','rev-parse','HEAD^{tree}'],text=True).strip(),'statusBefore':subprocess.check_output(['git','status','--porcelain'],text=True),'scope':'Only unstarted build and four affected composition/integrity checks; not a complete grid','priorPreflight':'../final-frozen/preflight.json: version/typecheck exit 0; wrapper ended before build file creation, cause unconfirmed','checks':[]}
assert r['sourceSha']=='d881e452b6c13d3660d2ad49c59806cf6eb17f8e' and not r['statusBefore']
files=['tests/mounted-ui/app-root.tsx','tests/bench-integrity/owner-plan-authority.ts','tests/bench-integrity/plan-intent.ts','tests/bench-integrity/v684-engineering-handoff.ts']
for name,cmd in [('build',['npm','run','build']),('targeted',['node','scripts/run-suites.mjs',*files,'--no-cache','--report','--report-dir',str(out/'targeted')])]:
 r['running']=name;(out/'preflight.json').write_text(json.dumps(r,indent=2)+'\n');t=time.time()
 with (out/(name+'.console.log')).open('w') as log:completed=subprocess.run(cmd,stdout=log,stderr=subprocess.STDOUT)
 r['checks'].append({'name':name,'command':cmd,'exit':completed.returncode,'elapsedSeconds':round(time.time()-t,3)})
 r.pop('running',None);(out/'preflight.json').write_text(json.dumps(r,indent=2)+'\n')
 if completed.returncode:raise SystemExit(completed.returncode)
r['statusAfter']=subprocess.check_output(['git','status','--porcelain'],text=True);assert not r['statusAfter'];(out/'preflight.json').write_text(json.dumps(r,indent=2)+'\n')
