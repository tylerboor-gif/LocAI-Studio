import subprocess,hashlib,json
rev=subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()
paths=[p for p in subprocess.check_output(['git','ls-tree','-r','--name-only',rev],text=True).splitlines() if not p.startswith('docs/') and p not in ['BUILD_STATE.md','RESUME.md']]
raw=subprocess.check_output(['git','cat-file','--batch'],input=''.join(f'{rev}:{p}\n' for p in paths).encode());entries=[];at=0
for path in paths:
 end=raw.index(b'\n',at);size=int(raw[at:end].split()[-1]);body=raw[end+1:end+1+size];at=end+size+2;entries.append([path,hashlib.sha256(body).hexdigest()])
result={'sourceCommit':rev,'gitTree':subprocess.check_output(['git','rev-parse',rev+'^{tree}'],text=True).strip(),'algorithm':'SHA-256 of UTF-8 compact JSON [[path,SHA-256(git blob bytes)],...] in git ls-tree path order; all tracked files except docs/**, BUILD_STATE.md and RESUME.md. Builder source/test digest, not a promotion/qualification identity.','fileCount':len(entries),'sha256':hashlib.sha256(json.dumps(entries,separators=(',',':'),ensure_ascii=False).encode()).hexdigest(),'files':entries}
json.dump(result,open('/workspace/artifacts/LocAI-v6854/frozen-source-identity.json','w'),indent=2)
print({k:v for k,v in result.items() if k!='files'})
