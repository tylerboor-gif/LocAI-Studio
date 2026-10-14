import subprocess,json,time
from pathlib import Path
out=Path('/tmp/locai-v684/gate-f/final-frozen');out.mkdir(exist_ok=True)
record={'sourceSha':subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip(),'sourceTree':subprocess.check_output(['git','rev-parse','HEAD^{tree}'],text=True).strip(),'statusBefore':subprocess.check_output(['git','status','--porcelain'],text=True),'checks':[],'scope':'targeted engineering checks only; no complete release grid'}
(out/'preflight.json').write_text(json.dumps(record,indent=2)+'\n')
if record['statusBefore']:raise SystemExit('Working tree must be clean')
files=['tests/storage-integrity/v684-tai-transcripts.ts','tests/mounted-ui/v684-tai-stage.tsx','tests/mounted-ui/tai-companion.tsx','tests/mounted-ui/taui-stage.tsx','tests/mounted-ui/test-lab.tsx','tests/bench-integrity/owner-plan-authority.ts','tests/bench-integrity/plan-intent.ts','tests/bench-integrity/v684-engineering-handoff.ts']
for f in files:
 if not Path(f).exists():raise SystemExit('Explicit target missing: '+f)
commands=[('version',['npm','run','check:version']),('typecheck',['npm','run','typecheck']),('build',['npm','run','build']),('targeted',['node','scripts/run-suites.mjs',*files,'--no-cache','--report','--report-dir',str(out/'targeted')])]
for name,cmd in commands:
 start=time.time()
 with (out/(name+'.console.log')).open('w') as log:r=subprocess.run(cmd,stdout=log,stderr=subprocess.STDOUT)
 record['checks'].append({'name':name,'command':cmd,'exit':r.returncode,'elapsedSeconds':round(time.time()-start,3)})
 (out/'preflight.json').write_text(json.dumps(record,indent=2)+'\n');print(name,r.returncode,flush=True)
 if r.returncode:raise SystemExit(r.returncode)
record['statusAfter']=subprocess.check_output(['git','status','--porcelain'],text=True)
(out/'preflight.json').write_text(json.dumps(record,indent=2)+'\n')
