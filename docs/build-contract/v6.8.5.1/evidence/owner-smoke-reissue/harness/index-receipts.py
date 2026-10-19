from pathlib import Path
import json
r=Path('/workspace/artifacts/LocAI-v6.8.5.1-owner-smoke-reissue')
latest={};attempts=[]
for p in r.rglob('summary.json'):
 d=json.loads(p.read_text());t=p.with_name('timing.json')
 if not t.exists():continue
 attempts.append({'report':str(p.relative_to(r)),'startedAt':d['startedAt'],'commit':d['commit'],'dirty':d['dirty'],'counts':d['counts']})
 for row in json.loads(t.read_text()):
  key=row['file']; item={'file':key,'status':row['status'],'exitCode':row.get('exitCode'),'report':str(p.relative_to(r)),'startedAt':d['startedAt'],'commit':d['commit'],'dirty':d['dirty'],'log':str(Path(row['log']).relative_to(r))}
  if key not in latest or latest[key]['startedAt']<d['startedAt']:latest[key]=item
rows=sorted(latest.values(),key=lambda x:x['file'])
assert rows and all(x['status']=='PASS' and x['exitCode']==0 for x in rows)
record={'kind':'Focused engineering checks, NOT full qualification; latest result per selected file, original attempts preserved','uniqueFiles':len(rows),'passed':sum(x['status']=='PASS' for x in rows),'files':rows,'attempts':sorted(attempts,key=lambda x:x['startedAt'])}
(r/'gate-4'/'focused-receipt-index.json').write_text(json.dumps(record,indent=2)+'\n')
print('Latest focused files:',len(rows),'PASS:',record['passed']);print('\n'.join(x['file'] for x in rows))
