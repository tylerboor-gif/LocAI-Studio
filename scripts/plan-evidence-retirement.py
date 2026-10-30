"""Conservative reference closure for generated historical payload only; no deletion."""
import hashlib, json, os, pathlib, posixpath, re, subprocess, tempfile, collections
BASE='9b9152cf9db157c0ece2f2b65c2d00f630976d09'
REPO='tylerboor-gif/LocAI-Studio'
TAG='archive-locai-v6.8.6-9b9152cf'
DYN='$'+'{'
def cmd(*args):return subprocess.check_output(args)
def main():
    receipt=json.loads(pathlib.Path('docs/engineering/modernization/ARCHIVE_RECEIPT.json').read_text())
    assert receipt['status']=='ARCHIVE_DOWNLOAD_RESTORE_PASS' and receipt['source_commit']==BASE
    work=pathlib.Path(tempfile.mkdtemp(prefix='locai-retirement-plan-',dir=os.environ['RUNNER_TEMP']))
    name='locai-source-v6.8.6-9b9152cf.manifest.json'
    cmd('gh','release','download',TAG,'--repo',REPO,'--pattern',name,'--dir',str(work))
    raw=(work/name).read_bytes();assert hashlib.sha256(raw).hexdigest()==receipt['manifest_sha256']
    archived=json.loads(raw);entries={x['path']:x for x in archived['entries']}
    candidates={p:x for p,x in entries.items() if p.startswith(('docs/qualification/','docs/build-contract/','docs/archive/')) and not p.startswith(('docs/qualification/v6.8.6/','docs/build-contract/v6.8.6/','docs/qualification/runs/')) and p.lower().endswith(('.log','.png','.jpg','.jpeg','.tar.gz','.zip','.mp4','.webm'))}
    live={p.as_posix() for p in pathlib.Path('.').rglob('*') if p.is_file() and '.git' not in p.parts and 'node_modules' not in p.parts}
    directories={parent.as_posix() for path in entries for parent in pathlib.PurePosixPath(path).parents if parent.as_posix()!='.'}
    protected=collections.defaultdict(set);queue=[];visited=set();patterns=[]
    exemptions={'tests/bench-integrity/v6843-evidence-hygiene.ts','scripts/archive-baseline.py','scripts/plan-evidence-retirement.py'}
    packagers={'scripts/engineering-package.py','scripts/release-package.mjs'}
    def reference(source, token, directory_binding=None):
        if directory_binding is None:directory_binding=not source.endswith('.md')
        token=token.split('#')[0].split('?')[0].strip()
        token=token.replace(DYN+'APP_VERSION}','6.8.6').replace(DYN+'VERSION}','6.8.6')
        if not token or token.startswith(('http:','https:','data:')):return
        options=[]
        if token.startswith('docs/'):options.append(token)
        if token.startswith('.') or source.endswith(('.md','.json')):options.append(posixpath.normpath(posixpath.join(posixpath.dirname(source),token)))
        if token=='docs':options.append(token)
        for p in options:
            if not p.startswith('docs') or p.startswith('docs/../'):continue
            if DYN in p or '*' in p:
                pattern=re.escape(p)
                pattern=re.sub(r'\\\$\\\{.*?\\\}', '.*',pattern).replace(r'\*','.*')
                try:rx=re.compile('^'+pattern+'(?:/.*)?$')
                except re.error:continue
                matches=[f for f in candidates if rx.fullmatch(f)]
                for f in matches:protected[f].add(source+' dynamic/glob '+p)
                patterns.append((source,p,len(matches)))
            elif p in entries or p in live:
                if p in candidates:protected[p].add(source+' exact '+p)
                if p.endswith(('.md','.json','.txt')) and p not in visited:queue.append(p)
            elif p.rstrip('/') in directories:
                if not directory_binding:continue # prose/navigation does not require every descendant to stay live
                # These audited packagers enumerate available current files; actual
                # package-hygiene verification remains required after migration.
                if source in packagers:continue
                for f in candidates:
                    if f.startswith(p.rstrip('/')+'/'):protected[f].add(source+' directory '+p)
                patterns.append((source,p,sum(f.startswith(p.rstrip('/')+'/') for f in candidates)))
    roots=[p for p in live if p.startswith(('src/','tests/','scripts/','server/','migrations/')) and pathlib.Path(p).suffix in ('.ts','.tsx','.mjs','.cjs','.js','.py','.sh','.swift')]
    roots += ['docs/architecture/LOCAI_PROJECT_STATE_AND_DIRECTION.md','docs/LocAI_CONTRACTS.md','docs/LocAI_ARCHITECTURE.md','docs/LocAI_CODEMAP.md','docs/engineering/modernization/AUTHORITY.md','BUILD_STATE.md','RESUME.md','docs/LocAI_START_HERE.md','docs/qualification/current.json']
    queue.extend(roots)
    while queue:
        p=queue.pop()
        if p in visited or p in exemptions:continue
        visited.add(p);path=pathlib.Path(p)
        if not path.is_file():continue
        try:text=path.read_text()
        except UnicodeError:continue
        if p in ['BUILD_STATE.md','RESUME.md','docs/LocAI_START_HERE.md']:text=text.split('\n# Historical snapshots')[0]
        for m in re.finditer(r"""(['"\x60])((?:\\.|(?!\1)[^\\\n])*)\1""",text):
            token=m.group(2)
            if token=='docs' and not p.endswith(('.md','.json')):
                before=text[max(0,m.start()-100):m.start()]
                direct=re.search(r'(?:readdirSync|readdir|walk|glob|join|resolve)\s*\(\s*
        if p.endswith('.json'):
            try:data=json.loads(text)
            except json.JSONDecodeError:continue
            def walk(x):
                if isinstance(x,str):reference(p,x)
                elif isinstance(x,list):
                    for v in x:walk(v)
                elif isinstance(x,dict):
                    for v in x.values():walk(v)
            walk(data)
        if p.endswith('.md'):
            for link in re.findall(r'\]\(([^)\s]+)(?:\s+[^)]*)?\)',text):reference(p,link,directory_binding=True)
    removed=[dict(path=p,blob=x['blob'],mode=x['mode'],bytes=x['bytes'],sha256=x['sha256'],version=(re.search(r'v(\d+(?:\.\d+)+)',p).group(1) if re.search(r'v(\d+(?:\.\d+)+)',p) else 'historical/unversioned'),rationale='generated historical payload; verified private archive; no active literal, directory, glob, referenced JSON or current-doc dependency found',references=[]) for p,x in candidates.items() if p not in protected]
    result=dict(schema=1,status='PROPOSED_RESTORE_BACKED_GENERATED_PAYLOAD_RETIREMENT',source_commit=BASE,source_tree=archived['source_tree'],assessed_source=cmd('git','rev-parse','HEAD').decode().strip(),archive_sha256=receipt['archive_sha256'],manifest_sha256=receipt['manifest_sha256'],archive_url=receipt['release_url'],removed=sorted(removed,key=lambda x:x['path']),consolidated=[],retired_test_files=[],claims_removed=[],reference_check=dict(files_scanned=len(visited),protected_candidates=len(protected),directory_and_dynamic_scopes=patterns,exemptions_with_replacement={'tests/bench-integrity/v6843-evidence-hygiene.ts':'pinned original replay plus restore-backed path ledger; hosted PASS 41146829128','scripts/archive-baseline.py':'reads original committed Git tree, not candidate working-tree evidence','scripts/plan-evidence-retirement.py':'this analysis script; never a product input'},packager_directory_enumeration='audited current-tree enumeration; package-hygiene must pass after migration',limitations='conservative lexical/referenced-data closure, not a runtime filesystem trace; no final full release or owner/platform acceptance claimed'),count=len(removed),bytes=sum(x['bytes'] for x in removed))
    output=work/('retirement-plan-'+os.environ['GITHUB_SHA']+'.json');output.write_text(json.dumps(result,separators=(',',':'))+'\n')
    cmd('gh','release','upload',TAG,str(output),'--repo',REPO)
    print('RETIREMENT_PLAN_JSON='+json.dumps(result,separators=(',',':')))
if __name__=='__main__':main()
,before)
                assigned=re.search(r'(?:const|let)\s+(\w+)\s*=\s*
        if p.endswith('.json'):
            try:data=json.loads(text)
            except json.JSONDecodeError:continue
            def walk(x):
                if isinstance(x,str):reference(p,x)
                elif isinstance(x,list):
                    for v in x:walk(v)
                elif isinstance(x,dict):
                    for v in x.values():walk(v)
            walk(data)
        if p.endswith('.md'):
            for link in re.findall(r'\]\(([^)\s]+)(?:\s+[^)]*)?\)',text):reference(p,link)
    removed=[dict(path=p,blob=x['blob'],mode=x['mode'],bytes=x['bytes'],sha256=x['sha256'],version=(re.search(r'v(\d+(?:\.\d+)+)',p).group(1) if re.search(r'v(\d+(?:\.\d+)+)',p) else 'historical/unversioned'),rationale='generated historical payload; verified private archive; no active literal, directory, glob, referenced JSON or current-doc dependency found',references=[]) for p,x in candidates.items() if p not in protected]
    result=dict(schema=1,status='PROPOSED_RESTORE_BACKED_GENERATED_PAYLOAD_RETIREMENT',source_commit=BASE,source_tree=archived['source_tree'],assessed_source=cmd('git','rev-parse','HEAD').decode().strip(),archive_sha256=receipt['archive_sha256'],manifest_sha256=receipt['manifest_sha256'],archive_url=receipt['release_url'],removed=sorted(removed,key=lambda x:x['path']),consolidated=[],retired_test_files=[],claims_removed=[],reference_check=dict(files_scanned=len(visited),protected_candidates=len(protected),directory_and_dynamic_scopes=patterns,exemptions_with_replacement={'tests/bench-integrity/v6843-evidence-hygiene.ts':'pinned original replay plus restore-backed path ledger; hosted PASS 41146829128','scripts/archive-baseline.py':'reads original committed Git tree, not candidate working-tree evidence','scripts/plan-evidence-retirement.py':'this analysis script; never a product input'},packager_directory_enumeration='audited current-tree enumeration; package-hygiene must pass after migration',limitations='conservative lexical/referenced-data closure, not a runtime filesystem trace; no final full release or owner/platform acceptance claimed'),count=len(removed),bytes=sum(x['bytes'] for x in removed))
    output=work/('retirement-plan-'+os.environ['GITHUB_SHA']+'.json');output.write_text(json.dumps(result,separators=(',',':'))+'\n')
    cmd('gh','release','upload',TAG,str(output),'--repo',REPO)
    print('RETIREMENT_PLAN_JSON='+json.dumps(result,separators=(',',':')))
if __name__=='__main__':main()
,before)
                used=assigned and re.search(r'(?:readdirSync|readdir|walk|glob)\s*\(\s*'+re.escape(assigned.group(1))+r'\b',text)
                if not direct and not used:continue # e.g. filename-filter segment comparison
            if 'docs' in token or p.endswith(('.md','.json')):reference(p,token)
        if p.endswith('.json'):
            try:data=json.loads(text)
            except json.JSONDecodeError:continue
            def walk(x):
                if isinstance(x,str):reference(p,x)
                elif isinstance(x,list):
                    for v in x:walk(v)
                elif isinstance(x,dict):
                    for v in x.values():walk(v)
            walk(data)
        if p.endswith('.md'):
            for link in re.findall(r'\]\(([^)\s]+)(?:\s+[^)]*)?\)',text):reference(p,link)
    removed=[dict(path=p,blob=x['blob'],mode=x['mode'],bytes=x['bytes'],sha256=x['sha256'],version=(re.search(r'v(\d+(?:\.\d+)+)',p).group(1) if re.search(r'v(\d+(?:\.\d+)+)',p) else 'historical/unversioned'),rationale='generated historical payload; verified private archive; no active literal, directory, glob, referenced JSON or current-doc dependency found',references=[]) for p,x in candidates.items() if p not in protected]
    result=dict(schema=1,status='PROPOSED_RESTORE_BACKED_GENERATED_PAYLOAD_RETIREMENT',source_commit=BASE,source_tree=archived['source_tree'],assessed_source=cmd('git','rev-parse','HEAD').decode().strip(),archive_sha256=receipt['archive_sha256'],manifest_sha256=receipt['manifest_sha256'],archive_url=receipt['release_url'],removed=sorted(removed,key=lambda x:x['path']),consolidated=[],retired_test_files=[],claims_removed=[],reference_check=dict(files_scanned=len(visited),protected_candidates=len(protected),directory_and_dynamic_scopes=patterns,exemptions_with_replacement={'tests/bench-integrity/v6843-evidence-hygiene.ts':'pinned original replay plus restore-backed path ledger; hosted PASS 41146829128','scripts/archive-baseline.py':'reads original committed Git tree, not candidate working-tree evidence','scripts/plan-evidence-retirement.py':'this analysis script; never a product input'},packager_directory_enumeration='audited current-tree enumeration; package-hygiene must pass after migration',limitations='conservative lexical/referenced-data closure, not a runtime filesystem trace; no final full release or owner/platform acceptance claimed'),count=len(removed),bytes=sum(x['bytes'] for x in removed))
    output=work/('retirement-plan-'+os.environ['GITHUB_SHA']+'.json');output.write_text(json.dumps(result,separators=(',',':'))+'\n')
    cmd('gh','release','upload',TAG,str(output),'--repo',REPO)
    print('RETIREMENT_PLAN_JSON='+json.dumps(result,separators=(',',':')))
if __name__=='__main__':main()
