import {createRoot} from 'react-dom/client';
import '../support/setup';
import {strict as assert} from 'node:assert';
import TestRenderer,{act} from 'react-test-renderer';
import {WorkQueue} from '../../src/components/WorkQueue';
import {TicketIntakeSheet} from '../../src/components/TicketIntake';
import {githubFixture} from '../support/githubFixture';
import {setGitHubTransportForTests,listGitHubIssues} from '../../src/utils/githubClient';
import {ensureTicketsLoaded,getTickets,upsertTicket,newTicket,ownerCloseTickets,flushTickets,refreshGitHubTickets} from '../../src/utils/tickets';
import {registerHandoffHandler,requestWorkHandoff} from '../../src/utils/workHandoff';
import {idbPutStrict,idbGetStrict} from '../../src/utils/idb';
import {clearTicketDraft,patchTicketDraft,getTicketDraft} from '../../src/utils/ticketDraft';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
const f=githubFixture();f.seed(1,'Backlog index');const issue=f.seed(27,'GitHub work loop');issue.body='<script>globalThis.attacked=true</script>\nhttps://github.com/tylerboor-gif/LocAI-Studio/pull/123';const closed=f.seed(55,'Historical qualification');closed.state='closed';closed.state_reason='completed';
setGitHubTransportForTests(f.transport);globalThis.fetch=async()=>new Response(JSON.stringify({ok:true,roots:[]}));
const text=(n:TestRenderer.ReactTestInstance|string):string=>typeof n==='string'?n:n.children.map(text).join('');
const pause=()=>act(async()=>{await new Promise(r=>setTimeout(r,20));});
await provesAsync({claim:undefined as never,id:'v6843.github.single_authority_and_legacy_orphan',evidence:['production-callsite','production-behavior'],sourceRef:'tickets production GitHub projection; shared writer callsites'},async()=>{
 assert.equal((await listGitHubIssues()).length,3);
 const old=JSON.stringify([newTicket({id:'legacy-local-job-ticket',title:'Old linked ticket',jobId:'historical-job'})]);await idbPutStrict('hub:tickets:v66',old);await idbPutStrict('unrelated-owner-data','keep');await ensureTicketsLoaded();assert.equal(getTickets().filter(t=>t.github).length,3);assert.equal(getTickets().find(t=>t.id==='legacy-local-job-ticket')!.localKind,'orphan');
 const remote=getTickets().find(t=>t.github?.number===27)!;ownerCloseTickets([remote.id],'machine must not close');upsertTicket({...remote,title:'phantom overwrite',status:'closed'});assert.equal(getTickets().find(t=>t.id===remote.id)!.title,'GitHub work loop');assert.equal(getTickets().find(t=>t.id===remote.id)!.github!.state,'open');assert.equal(f.writes.length,0);
 const draft=upsertTicket(newTicket({title:'Finding awaiting owner'}));assert.equal(draft.localKind,'unsent');assert.equal((await requestWorkHandoff({ticketIds:[draft.id],destination:'hub',intent:'build'})).ok,false);await flushTickets();assert.equal(await idbGetStrict('hub:tickets:v66'),old);assert.equal(await idbGetStrict('unrelated-owner-data'),'keep');
 let received=false;const unregister=registerHandoffHandler(req=>{received=true;assert.equal(req.tickets[0].id,remote.id);});const routed=await requestWorkHandoff({ticketIds:[remote.id],destination:'hub',intent:'build'});assert.ok(routed.ok&&received);assert.equal(f.writes.length,0);unregister();
});
await provesAsync({claim:undefined as never,id:'v6843.github.mounted_issue_truth_safe_review',evidence:['production-mount','production-behavior'],sourceRef:'WorkQueue → real fake-GitHub launcher preview/approve; inert issue text'},async()=>{
 let r!:TestRenderer.ReactTestRenderer;await act(async()=>{r=TestRenderer.create(<WorkQueue/>);});await pause();
 const row=r.root.findAll(n=>n.type==='button'&&n.props.className==='wq-main'&&text(n).includes('GitHub work loop'))[0];await act(async()=>row.props.onClick());await pause();assert.equal(r.root.findAllByType('script').length,0);assert.ok(r.root.findAllByType('a').some(n=>n.props.href==='https://github.com/tylerboor-gif/LocAI-Studio/pull/123'));
 const button=(label:string)=>r.root.findAll(n=>n.type==='button'&&text(n)===label)[0];await act(async()=>button('Edit issue…').props.onClick());await act(async()=>r.root.findByProps({'aria-label':'GitHub issue title'}).props.onChange({target:{value:'Reviewed remote title'}}));const before=f.writes.length;await act(async()=>button('Review issue edit').props.onClick());assert.equal(f.writes.length,before);assert.ok(r.root.findByProps({'data-github-preview':true}));await act(async()=>r.root.findByProps({'data-github-approve':true}).props.onClick());assert.equal(f.writes.length,before+1);assert.equal(f.issues.get(27)!.title,'Reviewed remote title');
 await act(async()=>button('Closed 1').props.onClick());assert.ok(r.root.findAll(n=>n.type==='button'&&n.props.className==='wq-main').some(n=>text(n).includes('#55')));await act(async()=>r.unmount());
});
await provesAsync({claim:undefined as never,id:'v6843.github.intake_unsent_preview_remote_receipt',evidence:['production-mount','production-behavior'],sourceRef:'Topbar TicketIntake real DOM portal → persistent draft → owner preview → exact remote receipt'},async()=>{
 Object.assign(globalThis,{innerWidth:1024,innerHeight:768});
 const proto=Object.getPrototypeOf(document.createElement('div'));proto.focus=()=>undefined;proto.scrollIntoView=()=>undefined;
 const mount=async(onDone:(s:string)=>void)=>{const host=document.createElement('div');document.body.append(host);const root=createRoot(host);await act(async()=>root.render(<TicketIntakeSheet providers={[]} onClose={()=>undefined} onDone={onDone}/>));await pause();return {async close(){await act(async()=>root.unmount());host.remove();}};};
 const click=async(label:string)=>{const el=[...document.querySelectorAll('button')].find(e=>e.textContent?.trim()===label);assert.ok(el,'reachable intake button '+label);await act(async()=>el.click());await pause();};
 await clearTicketDraft('discarded');patchTicketDraft({title:'Disposable fixture only',description:'Owner preview',type:'task',priority:'p2'});let done='';let m=await mount(s=>{done=s;});const before=f.writes.length;await click('Review GitHub issue');assert.equal(f.writes.length,before);assert.ok(getTickets().some(t=>t.localKind==='unsent'&&t.title==='Disposable fixture only'));assert.ok(document.querySelector('[data-github-preview]'),'remote preview before any write');await click('Approve GitHub change');assert.equal(f.writes.length,before+1);assert.match(done,/GitHub #\d+ created: https:\/\/github.com/);assert.equal(getTicketDraft().title,'');await m.close();
 patchTicketDraft({title:'Offline unsent draft',description:'Never silently published'});f.setOffline(true);m=await mount(()=>undefined);const writes=f.writes.length;await click('Review GitHub issue');assert.equal(f.writes.length,writes);assert.equal(getTicketDraft().title,'Offline unsent draft');assert.ok(getTickets().some(t=>t.title==='Offline unsent draft'&&t.localKind==='unsent'));await m.close();f.setOffline(false);
});
await provesAsync({claim:undefined as never,id:'v6843.github.list_race_preserves_latest_response',evidence:'production-behavior',sourceRef:'refreshGitHubTickets request generation'},async()=>{
 const issues=await f.service.list();let release!:(r:Response)=>void,calls=0;setGitHubTransportForTests(async()=>{calls++;if(calls===1)return new Promise<Response>(r=>{release=r;});return new Response(JSON.stringify({ok:true,value:issues.map(i=>({...i,title:i.number===27?'new response':i.title}))}));});const first=refreshGitHubTickets();await new Promise(r=>setTimeout(r,1));await refreshGitHubTickets();release(new Response(JSON.stringify({ok:true,value:issues.map(i=>({...i,title:'stale response'}))})));await first;assert.equal(getTickets().find(t=>t.github?.number===27)!.title,'new response');setGitHubTransportForTests(f.transport);
});
finishEvidenceSuite('v6.8.4.3 GitHub-authoritative Work Queue, unsent drafts and remote-safe mounted controls');
