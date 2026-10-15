import subprocess,json,time
from pathlib import Path
out=Path('/tmp/locai-v684-r1/frozen');out.mkdir(exist_ok=True)
record={'sourceSha':subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip(),'sourceTree':subprocess.check_output(['git','rev-parse','HEAD^{tree}'],text=True).strip(),'statusBefore':subprocess.check_output(['git','status','--porcelain'],text=True),'checks':[],'scope':'R1 explicit affected files only; not complete qualification grid'}
assert not record['statusBefore'],'Clean source required'
files=['tests/live-session/v684-r1-lifecycle.ts','tests/storage-integrity/v684-r1-transcript-integrity.ts','tests/mounted-ui/v684-r1-settings.tsx','tests/mounted-ui/v684-r1-usage-pacing.tsx','tests/live-session/v684-gemini-live.ts','tests/mounted-ui/v684-live-accounts.tsx','tests/mounted-ui/v684-tai-stage.tsx','tests/live-session/v684-qwen-conversation.ts','tests/live-session/apple-bridge.ts','tests/live-session/session-contract.ts','tests/live-session/xai-realtime.ts','tests/live-session/v684-local-text.ts','tests/storage-integrity/v684-tai-transcripts.ts','tests/mounted-ui/tai-companion.tsx','tests/mounted-ui/taui-stage.tsx','tests/mounted-ui/tai-rail-legibility.tsx','tests/mounted-ui/tai-composer.tsx','tests/mounted-ui/test-lab.tsx','tests/mounted-ui/v6835-horizon-lifecycle.tsx','tests/mounted-ui/v6835-tai-image-drop.tsx','tests/mounted-ui/app-root.tsx','tests/bench-integrity/owner-plan-authority.ts','tests/bench-integrity/plan-intent.ts','tests/bench-integrity/v684-engineering-handoff.ts']
for f in files:assert Path(f).is_file(),f
for name,cmd in [('version',['npm','run','check:version']),('typecheck',['npm','run','typecheck']),('build',['npm','run','build']),('targeted',['node','scripts/run-suites.mjs',*files,'--no-cache','--report','--report-dir',str(out/'targeted')])]:
 t=time.time()
 with (out/(name+'.console.log')).open('w') as log:r=subprocess.run(cmd,stdout=log,stderr=subprocess.STDOUT)
 record['checks'].append({'name':name,'command':cmd,'exit':r.returncode,'elapsedSeconds':round(time.time()-t,3)})
 (out/'preflight.json').write_text(json.dumps(record,indent=2)+'\n');print(name,r.returncode,flush=True)
 if r.returncode:raise SystemExit(r.returncode)
record['statusAfter']=subprocess.check_output(['git','status','--porcelain'],text=True);assert not record['statusAfter']
(out/'preflight.json').write_text(json.dumps(record,indent=2)+'\n')
