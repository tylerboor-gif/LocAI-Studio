import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import TestRenderer from 'react-test-renderer';
import { RoundtableWorkspace } from '../../src/components/RoundtableWorkspace';
import { newProject, saveProjects, loadProjects } from '../../src/utils/projectChat';
import { HandoffBanner } from '../../src/components/HandoffBanner';
import { __useLegacyTicketFixture, ensureTicketsLoaded, setTickets, getTickets, newTicket } from '../../src/utils/tickets';
import { attachReplyAsDiagnosis } from '../../src/utils/workHandoff';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

__useLegacyTicketFixture();
await ensureTicketsLoaded();
await provesAsync({ claim: undefined as never, id: 'v6854.d.compact_context_truthful_mutation_and_pending_draft', evidence: ['production-mount','production-behavior'], sourceRef: 'Actual HandoffBanner → real attachReplyAsDiagnosis → local ticket store; unavailable/partial/throw cases' }, async () => {
  const original = getTickets();
  const first = newTicket({ title: 'A long linked title with enough detail to inspect in a narrow rail '.repeat(3) });
  const second = newTicket({ title: 'Second linked ticket' });
  setTickets([first, second]);
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  let replace = 0, append = 0, dismiss = 0, unlink = 0, calls = 0;
  const raw = 'Only the latest speaker reply.\nRoot cause: missing containment.';
  const render = async (ids = [first.id], mode: 'real'|'throw' = 'real', reply: string | null = raw) => {
    await act(async () => root.render(<HandoffBanner linked={{ticketIds: ids, egress: 'Only selected ticket text leaves when explicitly sent.'}}
      pendingText="An unsent ticket draft" latestReply={reply ? {raw: reply, provider:'anthropic', model:'fixture'} : null}
      onReplace={()=>replace++} onAppend={()=>append++} onDismissPending={()=>dismiss++} onUnlink={()=>unlink++}
      onAttach={()=>{ calls++; if(mode==='throw')throw Error('fixture failure'); return attachReplyAsDiagnosis({ticketIds: ids, raw: reply!, surface:'roundtable'}); }}/ >));
  };
  const click = async (text: string) => {const b=[...host.querySelectorAll('button')].find(b=>b.textContent===text);assert.ok(b);await act(async()=>b.click());};
  try {
    await render(); assert.equal(calls,0,'mounting never attaches or sends');
    assert.equal(host.querySelector('details')?.hasAttribute('open'),false,'context is initially compact');
    assert.match(host.querySelector('summary')!.textContent!,new RegExp(first.id));
    assert.match(host.textContent!,/not the whole room/);assert.match(host.textContent!,/Attachment context: inspect linked tickets/);
    assert.match(host.querySelector('pre')!.textContent!,/unsent ticket draft/);
    for(const text of ['Replace','Append','Dismiss','Unlink'])await click(text);
    assert.deepEqual([replace,append,dismiss,unlink],[1,1,1,1]);assert.equal(calls,0);
    await click('Add latest reply as diagnosis');assert.match(host.querySelector('[role=status]')!.textContent!,/1 of 1/);
    assert.equal(getTickets()[0].diagnoses.at(-1)?.raw,raw);assert.equal(getTickets()[1].diagnoses.length,0);
    await render([first.id,second.id,'missing']);assert.equal(host.querySelectorAll('.handoff-tickets li').length,3);
    assert.match(host.textContent!,/Link retained · unavailable locally/);
    await click('Add latest reply as diagnosis');assert.match(host.querySelector('[role=status]')!.textContent!,/2 of 3.*Some links are unavailable/);
    await render(['missing']);await click('Add latest reply as diagnosis');assert.match(host.querySelector('[role=status]')!.textContent!,/No diagnosis added/);
    await render([first.id],'throw','Another latest reply');assert.equal(host.querySelector('[role=status]'),null,'old success never follows a different reply');
    await click('Add latest reply as diagnosis');assert.match(host.querySelector('[role=status]')!.textContent!,/Could not finish/);
    await render([first.id],'real',null);assert.equal([...host.querySelectorAll('button')].find(b=>b.textContent==='Add latest reply as diagnosis')!.disabled,true);
    await act(async()=>setTickets(getTickets().map(t=>t.id===first.id?{...t,title:'Updated title'}:t)));
    assert.match(host.querySelector('summary')!.textContent!,/Updated title/,'linked title reflects the canonical store');
  } finally { await act(async()=>root.unmount()); host.remove(); setTickets(original); }
});
await provesAsync({claim: undefined as never, id:'v6854.d.roundtable_latest_reply_and_durable_unlink', evidence:['production-mount','production-behavior'], sourceRef:'Mounted real RoundtableWorkspace → HandoffBanner callback → ticket diagnoses; unlink → saved conversation'}, async()=>{
  const ticket = newTicket({title:'Linked context fixture'});setTickets([ticket]);
  const project = newProject('Roundtable context fixture');
  project.chats[0].ticketIds=[ticket.id];
  project.chats[0].messages=[
    {id:'older',role:'assistant',speaker:'kimi',model:'fixture',content:'Earlier room reply',createdAt:1},
    {id:'latest',role:'assistant',speaker:'anthropic',model:'fixture',content:'Latest single reply',createdAt:2},
  ];
  await saveProjects('compare',[project]);
  let root!:TestRenderer.ReactTestRenderer, calls=0;
  await act(async()=>{root=TestRenderer.create(<RoundtableWorkspace connections={[]} available={[]} models={{}} runSpeaker={async()=>{calls++;throw Error('no generation allowed');}}/>);});
  try {
    for(let i=0;i<30 && !root.root.findAllByType(HandoffBanner).length;i++)await act(async()=>{await new Promise(r=>setTimeout(r,20));});
    const banner=root.root.findByType(HandoffBanner);assert.equal(banner.props.latestReply.raw,'Latest single reply');
    await act(async()=>banner.props.onAttach());
    assert.equal(getTickets()[0].diagnoses.length,1);assert.equal(getTickets()[0].diagnoses[0].raw,'Latest single reply');assert.equal(getTickets()[0].diagnoses[0].provider,'anthropic');
    await act(async()=>banner.props.onUnlink());
    await act(async()=>{await new Promise(r=>setTimeout(r,60));});
    assert.equal(root.root.findAllByType(HandoffBanner).length,0);assert.deepEqual((await loadProjects('compare'))[0].chats[0].ticketIds,[]);
    assert.equal((await loadProjects('compare'))[0].chats[0].messages.length,2);assert.equal(calls,0);
  } finally {await act(async()=>root.unmount());}
});
finishEvidenceSuite('v6.8.5.4 linked ticket context · local evidence only');
