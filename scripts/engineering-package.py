#!/usr/bin/env python3
"""Read-only, reproducible engineering-source distribution; never release promotion.
All input bytes come from a committed Git tree. Historical tracked evidence stays put.
"""
import argparse, hashlib, io, json, os, re, subprocess, tarfile, tempfile, zipfile
from pathlib import Path

BINARY = {'.png', '.jpg', '.jpeg', '.webp', '.gif', '.mp4', '.mov', '.zip', '.gz', '.pdf', '.bundle'}

def git(repo, *args):
    return subprocess.check_output(['git', '-C', str(repo), *args])

def digest(data):
    return hashlib.sha256(data).hexdigest()

def package(repo, commit, baseline, out, inventory_only=False):
    repo, out = Path(repo).resolve(), Path(out).resolve()
    if out == repo or repo in out.parents:
        raise ValueError('Output must be outside the source checkout')
    out.mkdir(parents=True, exist_ok=True)
    sha = git(repo, 'rev-parse', commit+'^{commit}').decode().strip()
    tree = git(repo, 'rev-parse', sha+'^{tree}').decode().strip()
    base = git(repo, 'rev-parse', baseline+'^{commit}').decode().strip()
    git(repo, 'merge-base', '--is-ancestor', base, sha)
    added = set(git(repo, 'diff', '--name-only', '--diff-filter=A', base, sha).decode().splitlines())
    rows, heavy, reference_text, hashes = [], [], {}, {}
    # A disk-backed tar avoids buffering repository-size stdout in a subprocess pipe.
    with tempfile.TemporaryFile() as archive:
        subprocess.run(['git', '-C', str(repo), 'archive', '--format=tar', sha], stdout=archive, check=True)
        archive.seek(0)
        with tarfile.open(fileobj=archive, mode='r:') as tf:
            for member in tf:
                if not member.isfile() and not member.issym():
                    continue
                data = tf.extractfile(member).read() if member.isfile() else member.linkname.encode()
                row = {'path':member.name, 'bytes':len(data), 'sha256':digest(data), 'mode': 'symlink' if member.issym() else oct(member.mode)}
                rows.append(row); hashes.setdefault(row['sha256'], []).append(member.name)
                if member.name.startswith(('src/','tests/','scripts/')) or (member.name.endswith(('.md','.yml','.yaml')) and len(data)<2_000_000):
                    if b'\0' not in data:
                        reference_text[member.name] = data.decode('utf8', errors='replace')
                if len(data)>=65536 or (member.name.startswith('docs/qualification/') and Path(member.name).suffix.lower() in BINARY):
                    heavy.append(dict(row))
            for row in heavy:
                path=row['path']; name=Path(path).name
                refs=[p for p,t in reference_text.items() if p!=path and (path in t or (len(name)>16 and name in t))]
                required=[p for p in refs if p.startswith(('src/','tests/','scripts/'))]
                context=[p for p in reference_text if p.startswith(str(Path(path).parent)+'/') and p.endswith(('.md','.yml','.yaml'))]
                row.update({'sourceCommit':sha,'sourceTree':tree,'references':refs,'runtimeBuildFixtureReferences':required,'runContextRecords':context,'runTestClaimBinding':'See referenced/context records; no inferred PASS or live acceptance','privacy':'Historical evidence: preserve original access controls; contents not redacted or publicly uploaded by this tool','copies':hashes[row['sha256']],'canonicalStatus':'Original tracked bytes; canonical/copy authority unchanged'})
            required_paths={r['path'] for r in heavy if r['runtimeBuildFixtureReferences']}
            excluded=[r for r in rows if r['path'].startswith('docs/qualification/') and Path(r['path']).suffix.lower() in BINARY and r['path'] not in required_paths]
            excluded_paths={r['path'] for r in excluded}
            included=[r for r in rows if r['path'] not in excluded_paths]
            duplicates=[r for r in rows if r['path'] in added and r['bytes']>=131072 and Path(r['path']).suffix.lower() in BINARY and len(hashes[r['sha256']])>1]
            guard={'baseline':base,'source':sha,'newDuplicatedHeavyBinaries':duplicates,'passed':not duplicates,'policy':'Reject new >=128 KiB binary copies; grandfather all historical evidence. No deletion, ignore or relocation.'}
            identity={'sourceCommit':sha,'sourceTree':tree,'baseline':base,'disposition':'ENGINEERING CANDIDATE — NOT QUALIFIED / NOT RELEASED','archiveMigration':'NOT AUTHORIZED — historical source tree unchanged','trackedFiles':len(rows),'trackedBytes':sum(r['bytes'] for r in rows)}
            def write(name, data):
                (out/name).write_text(json.dumps(data,indent=2,sort_keys=True)+'\n')
            write('evidence-inventory.json',{'identity':identity,'heavyItems':heavy})
            write('lean-manifest.json',{'identity':identity,'included':included,'excludedTrackedEvidence':excluded,'restoration':'Use full-tracked-source.zip or full-history.bundle at sourceCommit. Lean exclusions are not deletions or a complete qualification archive.'})
            write('binary-evidence-guard.json',guard)
            if duplicates:
                raise ValueError('New duplicated heavy binaries found; see binary-evidence-guard.json')
            if not inventory_only:
                for name, selected in [('full-tracked-source.zip',rows),('lean-source.zip',included),('tracked-evidence.zip',[r for r in rows if r['path'].startswith('docs/qualification/')])]:
                    with zipfile.ZipFile(out/name,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
                        for row in sorted(selected,key=lambda r:r['path']):
                            member=tf.getmember(row['path'])
                            data=tf.extractfile(member).read() if member.isfile() else member.linkname.encode()
                            info=zipfile.ZipInfo(row['path'],date_time=(1980,1,1,0,0,0));info.create_system=3
                            info.external_attr=((0o120777 if member.issym() else (0o100000|member.mode))<<16)
                            info.compress_type=zipfile.ZIP_DEFLATED
                            z.writestr(info,data,compresslevel=9)
                    # Verify archive entries, not just intended inputs.
                    with zipfile.ZipFile(out/name) as z:
                        if sorted(z.namelist())!=sorted(r['path'] for r in selected):raise ValueError('Archive membership mismatch')
                        for row in selected:
                            if digest(z.read(row['path']))!=row['sha256']:raise ValueError('Archive byte mismatch: '+row['path'])
                manifest={p.name: digest(p.read_bytes()) for p in sorted(out.iterdir()) if p.is_file() and p.name!='SHA256SUMS'}
                (out/'SHA256SUMS').write_text(''.join(h+'  '+n+'\n' for n,h in manifest.items()))
    print(json.dumps(identity))

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--repo',default='.');p.add_argument('--commit',required=True);p.add_argument('--baseline',required=True);p.add_argument('--out',required=True);p.add_argument('--inventory-only',action='store_true')
    a=p.parse_args();package(a.repo,a.commit,a.baseline,a.out,a.inventory_only)
