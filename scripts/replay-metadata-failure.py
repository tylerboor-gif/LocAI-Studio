"""Reproduce original metadata failures at their actual source; preserve, do not regrade."""
import json,os,pathlib,subprocess,tempfile
source='8060283628ff18a6cccbe0631804eb46771a5f1c'
root=pathlib.Path(tempfile.mkdtemp(prefix='locai-metadata-replay-',dir=os.environ['RUNNER_TEMP']))/'source'
subprocess.run(['git','worktree','add','--detach',str(root),source],check=True,capture_output=True)
(root/'node_modules').symlink_to(pathlib.Path('node_modules').resolve(),target_is_directory=True)
result=subprocess.run(['node','scripts/run-suites.mjs','--suite','bench-integrity','owner-plan-authority','v6821-claim-traceability'],cwd=root,capture_output=True,text=True)
output=result.stdout+result.stderr
report=pathlib.Path(os.environ['RUNNER_TEMP'])/'modernization-original-failure';report.mkdir()
(report/'source.json').write_text(json.dumps({'source':source,'status':result.returncode,'replay':True,'not_original_execution':True})+'\n')
(report/'console.log').write_text(output)
assert result.returncode==1,output[-8000:]
assert 'pre-qualification owner state remains explicit' in output,output[-8000:]
assert 'BLOCKED' in output and 'v6821.trace.verbatim_and_honest' in output,output[-8000:]
assert 'ENOENT' not in output
print(json.dumps({'status':'ORIGINAL_METADATA_FAILURES_REPRODUCED','source':source,'classification':'current owner-status field missing; historical disposition scoped to wrong release','original_failures_remain':True}))
