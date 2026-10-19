from pathlib import Path
import subprocess,hashlib,json
root=Path('/tmp/locai-v685-qualification')
sha=subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip()
paths=subprocess.check_output(['git','ls-files','-z'],cwd=root).decode().split('\0')
paths=sorted(p for p in paths if p and not p.startswith(('docs/','artifacts/')) and not p.lower().endswith('.md'))
manifest=''.join(hashlib.sha256((root/p).read_bytes()).hexdigest()+'  '+p+'\n' for p in paths)
out=Path('/workspace/artifacts/LocAI-v6.8.5.1-owner-smoke-reissue/gate-4/final-source')
(out/'NON_DOCUMENTATION_SHA256SUMS').write_text(manifest)
checks={}
for p in ['src/components/tai/taiScene.ts','src/utils/tai/sessionController.ts','scripts/tai-native/consent.mjs','package.json','package-lock.json','src/utils/durableBudget.ts']:
 before=subprocess.check_output(['git','show',f'5caa29fc275d885444852cf9421609e1de9ed1f8:{p}'],cwd=root)
 checks[p]=hashlib.sha256(before).hexdigest()==hashlib.sha256((root/p).read_bytes()).hexdigest()
assert all(checks.values()),checks
historical=subprocess.check_output(['git','diff','--name-only','5caa29f','HEAD','--','docs/qualification','artifacts'],cwd=root,text=True).strip()
assert not historical,historical
record={'productSource':sha,'tree':subprocess.check_output(['git','rev-parse','HEAD^{tree}'],cwd=root,text=True).strip(),'fingerprint':hashlib.sha256(manifest.encode()).hexdigest(),'entries':len(paths),'algorithm':'SHA-256 of sorted UTF-8 lines <file SHA-256><two spaces><Git path><LF>, all tracked paths except docs/, artifacts/ and *.md','unchangedSinceAuthorizedOpus':checks,'historicalQualificationAndArtifactsDiff':historical,'scope':'Engineering source identity; not an independent qualification receipt.'}
(out/'source-identity.json').write_text(json.dumps(record,indent=2)+'\n')
print(json.dumps(record,indent=2))
