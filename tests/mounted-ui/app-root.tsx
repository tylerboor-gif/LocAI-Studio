import {TestLab} from '../../src/pages/TestLab';
import {taiImageDestinations} from '../../src/utils/tai/imageDraft';
import {GalleryPage} from '../../src/pages/Gallery';
import {NewModelsIndicator} from '../../src/components/NewModelsIndicator';
import {QualificationDraftPanel} from '../../src/components/QualificationDraftPanel';
import { ChatPage } from '../../src/pages/Chat';
// v6.6.6.6 corrective reissue — production App root, $0 StrictMode mount.
import '../support/setup';
import { EXPERIMENTS as TEST_LAB_EXPERIMENTS } from '../../src/utils/testLab/experiments';
import { strict as assert } from 'node:assert';
import { mock } from 'node:test';
import { act, StrictMode } from 'react';
import TestRenderer from 'react-test-renderer';
import {readFileSync} from 'node:fs';
import {ApiConsole} from '../../src/components/ApiConsole';
import {PROVIDER_CONNECTIONS,saveAlibabaProfile,activeAlibabaProfile,readAlibabaProfiles} from '../../src/utils/providerConnections';
import {modelCheckState,failedModelChecks,MODEL_CHECK_INTERVAL_MS,MODEL_CHECK_LAUNCH_DELAY_MS} from '../../src/utils/modelCheck';
import {providerApiPrice} from '../../src/utils/pricingRegistry';
import {modelRoster} from '../../src/utils/hubRoster';
import {BuildCrewPanel} from '../../src/components/HubBuildCrew';
import {ConnectionsPage} from '../../src/pages/Connections';
import {WidgetBoard} from '../../src/components/WidgetBoard';
import {spineSlotOf} from '../../src/components/accountSpine';
import {SystemPromptCard} from '../../src/components/SystemPromptCard';
import {ModelSweepPanel} from '../../src/components/ModelSweepPanel';
import {systemPromptDefs,systemPromptFor,setSystemPrompt,chatSystemFor,CHAT_DEFAULT,legacyChatPrompts} from '../../src/utils/systemPrompts';
import {ReleasesPage} from '../../src/pages/Releases';
import {APP_VERSION} from '../../src/types';
import App from '../../src/App';
import { ProjectHome } from '../../src/components/ProjectPanels';
import { ProjectWorkspace } from '../../src/components/ProjectWorkspace';
import { WorkspaceParentNav } from '../../src/components/WorkspaceParentNav';
import { StudioPageHeader, StudioRail, StudioRailHost } from '../../src/components/StudioRail';
import { ensureProjectsLoaded, setProjects as setSharedProjects, getProjects } from '../../src/utils/projectStore';
import { StudioSidebar } from '../../src/components/StudioSidebar';
import { HubGlobalLedger } from '../../src/components/HubGlobalLedger';
import { HubAccountPage } from '../../src/components/HubAccount';
import { StageStrip,ClaimCoveragePanel } from '../../src/components/HubWorkspace';
import { role } from '../support/fixtures';
import {requestHubJob} from '../../src/utils/hubSeed';
import {researchDraft,snapshotResearch,researchHubSeed} from '../../src/utils/researchTarget';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { RoundtableWorkspace } from '../../src/components/RoundtableWorkspace';
import { CompareAccountPage } from '../../src/pages/CompareAccount';
import { StudioTopBar } from '../../src/components/StudioTopBar';
import { newProject, newChat, loadProjects, saveProjects } from '../../src/utils/projectChat';
import { flushRoundtables } from '../../src/utils/roundtableStore';
import { ensureJobsLoaded, newJob, setJobs } from '../../src/utils/hub';
import { idbPut } from '../../src/utils/idb';
import { MODEL_CATALOG_SOURCES, type CatalogSource } from '../../src/utils/hubRoster';
import {learnAndIntegrate,packets,packetFor,PACKET_FIELDS, pendingDiscoveries, discoveries, __reloadDiscoveriesForTests, __resetDiscoveriesForTests } from '../../src/utils/modelDiscovery';
import { provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';
import { requestTestLabView, TIA_PAGES } from '../../src/utils/tai/hostBridge';
import { requestLabView } from '../../src/utils/tai/insights/labNav';

document.cookie = '';
/* v6.9 s4: a fresh open plays First Light, whose page this renderer cannot mount (a portal); Calm motion keeps it away, on any day, so
   mount() sets it each time. The film and the front door have their own test (v69-s4-desktop-first-light-and-front-door.tsx). */
const noFirstLight = () => localStorage.setItem('locai:first-light:calm:v1', '1');
globalThis.fetch = async () => { throw new Error('No provider or network calls in app-root regression'); };
type Root = TestRenderer.ReactTestRenderer;
const mounted = new Set<Root>();
async function mount(): Promise<Root> {
  let root!: Root;
  noFirstLight();
  await act(async () => { root = TestRenderer.create(<StrictMode><App /></StrictMode>); });
  mounted.add(root);
  assert.ok(root.root.findAll(n => typeof n.type === 'string' && n.props.className === 'app-shell').length, 'application shell renders');
  assert.equal(root.root.findAll(n => typeof n.type === 'string' && n.children?.some(c => typeof c === 'string' && c.includes('Something in this view failed'))).length, 0, 'root and page CrashGuards stay clear');
  return root;
}
const close = (r: Root) => { mounted.delete(r); return act(async () => { r.unmount(); }); };
/* The scenarios below wait for the app's own timers. A fake clock runs the same span of them without sitting it out.
   Each 10 ms step yields to real I/O (IndexedDB, stand-in fetches), so their answers land as the clock moves. */
type Wait = (ms: number) => Promise<void>;
async function onFakeClock(scenario: (wait: Wait) => Promise<void>): Promise<void> {
  const realSetTimeout = globalThis.setTimeout;
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: Date.now() });
  /* Real timers wait at least 1 ms. The mock does not, so a 0 ms loop (the animation-frame stand-in) would never end. */
  const mocked = globalThis.setTimeout;
  globalThis.setTimeout = ((fn: (...a: unknown[]) => void, ms?: number, ...rest: unknown[]) => mocked(fn, Math.max(1, ms ?? 1), ...rest)) as typeof setTimeout;
  /* Real time would also give the app's own I/O many event-loop turns (IndexedDB takes several per read, hashing runs on a
     thread), so every step yields some, and every wait ends with a short real pause. */
  const turns = async (n: number) => { for (let i = 0; i < n; i++) await new Promise(r => setImmediate(r)); };
  const wait: Wait = async ms => {
    for (let t = 0; t < ms; t += 10) { mock.timers.tick(Math.min(10, ms - t)); await turns(5); }
    await turns(100); await new Promise(r => realSetTimeout(r, 10)); await turns(100);
  };
  // An app a failed scenario left open is closed on this clock, so the failure stays its own.
  try { await scenario(wait); } finally { for (const r of mounted) await close(r); /* what the app is still storing ends on the clock it began on */ await Promise.all([flushRoundtables(), wait(40)]); globalThis.setTimeout = mocked; mock.timers.reset(); }
}

await provesAsync({ claim: 'app.root_boot', id: 'v6666.reissue.fresh_boot', evidence: 'production-mount', sourceRef: 'src/App.tsx App in StrictMode' }, async () => {
  sessionStorage.clear(); __resetDiscoveriesForTests();
  const root = await mount();
  /* v6.9 s4 (Gate C): nothing saved opens TIA's stage with nothing round it, not a Welcome page. */
  const shell = root.root.findByProps({ className: 'app-shell' });
  assert.equal(shell.props['data-page'], 'tia-companion'); assert.equal(shell.props['data-front-door'], 'on');
  assert.equal(root.root.findByType(StudioTopBar).props.atHome, true);
  await close(root);
});

// A display catalog that reads discovery recreates the reported selector edge:
// pendingDiscoveries → knownIds → modelRoster → source.list → pendingDiscoveries.
// The supported-id index must break the cycle without hiding stored records.
const sources = MODEL_CATALOG_SOURCES as CatalogSource[];
sources.push({ id: 'discovery-display-probe', provider: 'openai', kind: 'text', surfaces: ['squad'], status: 'selectable', declaredIn: 'test discovery display', list: () => { pendingDiscoveries(); return []; } });
try {
  await provesAsync({ claim: 'app.persisted_boot', id: 'v6666.reissue.persisted_boot', evidence: 'production-mount', sourceRef: 'src/App.tsx App → NewModelsIndicator with persisted discovery and Hub job' }, async () => {
    localStorage.setItem('locai:model-discovery:v1', JSON.stringify([{ provider: 'openai', model: 'gpt-99-unqualified', firstSeenAt: 1, lastSeenAt: 1, source: 'raw-catalog', state: 'discovered' }]));
    __reloadDiscoveriesForTests();
    await ensureJobsLoaded();
    const saved = newJob('Persisted local job', '', 'Read local history', { output: 'job' } as never);
    await act(async () => { setJobs([saved]); });
    await idbPut('hub:jobs', JSON.stringify([saved]));
    sessionStorage.setItem('locai-navigation-v1', JSON.stringify({ page: 'hub', space: 'hub', welcome: false }));
    const root = await mount();
    assert.ok(root.root.findAllByType(HubWorkspace).length, 'Hub restored');
    assert.deepEqual(pendingDiscoveries().map(d => d.model), ['gpt-99-unqualified'], 'stored discovery remains visible');
    await close(root);
  });

  await provesAsync({ claim: 'app.shared_navigation', id: 'v6666.reissue.hub_ledger_squad', evidence: 'production-mount', sourceRef: 'src/App.tsx StudioSidebar navigation → HubWorkspace / HubGlobalLedger / HubAccountPage' }, async () => {
    const root = await mount();
    for (const [page, view] of [['hub-ledger', HubGlobalLedger], ['hub-account', HubAccountPage], ['hub', HubWorkspace]] as const) {
      await act(async () => { root.root.findByType(StudioSidebar).props.onNavigate(page); });
      assert.equal(root.root.findByType(StudioSidebar).props.page, page, `${page} is selected`);
      assert.ok(root.root.findAllByType(view).length, `${page} is mounted`);
      assert.equal(root.root.findAll(n => typeof n.type === 'string' && n.children?.some(c => typeof c === 'string' && c.includes('Something in this view failed'))).length, 0, `${page} has no crash`);
    }
    await close(root);
  });
} finally {
  sources.pop(); __resetDiscoveriesForTests();
  await act(async () => { setJobs([]); });
}
await provesAsync({claim:'roundtable.route_state',id:'v673.roundtable.legacy_route_same_state',evidence:['production-mount','production-behavior'],sourceRef:'App legacy navigation canonicalization → existing compare Project store / RoundtableWorkspace'},()=>onFakeClock(async wait=>{
 const table=newProject('Existing table');table.chats.push(newChat('Selected session'));table.lastActiveChatId=table.chats[1].id;table.chats[1].messages=[{id:'old-message',role:'assistant',content:'Preserved table history'}] as never;
 table.files=[{id:'old-file',name:'kept.txt',content:'existing file',bytes:13}] as never;table.notes='Existing notes';table.sourceProjectId='linked-project';table.roundtable={participants:['gpt','anthropic'],models:{gpt:'gpt-6-sol',anthropic:'claude-sonnet-5-5'},builder:'gpt',rounds:2,locaiSource:'armed',tools:{gpt:{memory:true,fileSearch:true,vectorStoreIds:'vs_existing'}},systemPrompt:'Existing settings',spendCeiling:12} as never;
 await saveProjects('compare',[table]);sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page:'compare-projects',space:'compare',welcome:false}));
 const root=await mount();await act(async()=>{await wait(40);});assert.equal(root.root.findByType(StudioSidebar).props.page,'roundtable');assert.equal(root.root.findByType(StudioTopBar).props.activeDestination,'roundtable');assert.ok(root.root.findAllByType(RoundtableWorkspace).length);assert.match(JSON.stringify(root.toJSON()),/Preserved table history/);
 const persisted=(await loadProjects('compare'))[0];for(const key of ['id','name','files','notes','sourceProjectId','roundtable','chats','lastActiveChatId'] as const)assert.deepEqual(persisted[key],table[key],`same ${key}`);
 await act(async()=>{root.root.findByType(StudioTopBar).props.onSwitchDestination('projects');await wait(450);});assert.equal(root.root.findByType(StudioTopBar).props.activeDestination,'projects');
 await act(async()=>{root.root.findByType(StudioTopBar).props.onSwitchDestination('roundtable');await wait(450);});assert.equal(root.root.findByType(StudioSidebar).props.page,'roundtable');await close(root);
 const reload=await mount();await act(async()=>{await wait(40);});assert.equal(reload.root.findByType(StudioSidebar).props.page,'roundtable');assert.match(JSON.stringify(reload.toJSON()),/Preserved table history/);await close(reload);
}));
await provesAsync({claim:'v68813.s2.compare_retired',id:'v68813.s2.saved_compare_routes_restore_to_roundtable',evidence:['production-mount','production-behavior'],sourceRef:'App route restoration, navigate, top bar → RoundtableWorkspace ← chatproj:compare; roundtable-account'},()=>onFakeClock(async wait=>{
 const table=newProject('Kept table');table.chats[0].messages=[{id:'kept',role:'assistant',content:'Stored roundtable answer',ts:1,speaker:'gpt'}] as never;table.lastActiveChatId=table.chats[0].id;await saveProjects('compare',[table]);
 const atRoundtable=(root:Root,what:string)=>{assert.equal(root.root.findByType(StudioSidebar).props.page,'roundtable',`${what}: page`);assert.equal(root.root.findByType(StudioTopBar).props.activeDestination,'roundtable',`${what}: top bar`);assert.equal(root.root.findAllByType(RoundtableWorkspace).length,1,`${what}: mounted`);};
 const titles=(n:TestRenderer.ReactTestInstance)=>n.findAll(b=>b.type==='button').map(b=>`${b.children.filter(c=>typeof c==='string').join('')} ${b.props.title??''}`);
 for(const saved of [{page:'compare',space:'compare'},{page:'compare-account',space:'compare'},{page:'gallery',space:'compare'}]){
  sessionStorage.setItem('locai-navigation-v1',JSON.stringify({...saved,welcome:false}));const root=await mount();await act(async()=>{await wait(60);});
  atRoundtable(root,saved.page);assert.match(JSON.stringify(root.toJSON()),/Stored roundtable answer/,`${saved.page}: the stored session loads`);await close(root);
 }
 assert.deepEqual((await loadProjects('compare'))[0]!.chats,table.chats,'the stored sessions are untouched');
 /* v6.9 s4: a tab left on the retired Welcome page opens TIA › Companion, and the top bar reaches what Welcome's doors did. */
 sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page:'roundtable',space:'roundtable',welcome:true}));const root=await mount();await act(async()=>{await wait(60);});
 assert.equal(root.root.findByProps({className:'app-shell'}).props['data-page'],'tia-companion');
 const words=(n:TestRenderer.ReactTestInstance|string):string=>typeof n==='string'?n:n.children.map(words).join('');
 const tabs=root.root.findByType(StudioTopBar).findByProps({className:'studio-dests'}).findAll(b=>b.type==='button').map(words);
 for(const name of ['Generate','Interact','Projects','Roundtable','Hub','Gallery','Accounts'])assert.ok(tabs.some(t=>t.includes(name)),`the top bar offers ${name}: ${JSON.stringify(tabs)}`);
 assert.ok(!tabs.some(t=>/\bCompare\b/.test(t))&&!titles(root.root.findByType(StudioTopBar)).some(t=>/compare/i.test(t)),'no Compare in the top bar');
 await act(async()=>{root.root.findByType(StudioTopBar).props.onSwitchDestination('roundtable');await wait(450);});atRoundtable(root,'from the top bar');
 // A request for a retired page while the app is running lands on the Roundtable too.
 for(const page of ['compare','compare-account','compare-projects']){
  await act(async()=>{root.root.findByType(StudioSidebar).props.onNavigate('gallery');await wait(40);});
  await act(async()=>{root.root.findByType(StudioSidebar).props.onNavigate(page);await wait(40);});atRoundtable(root,page);
 }
 await act(async()=>{root.root.findByType(StudioSidebar).props.onNavigate('roundtable-account');await wait(40);});
 assert.equal(root.root.findByType(StudioSidebar).props.page,'roundtable-account');assert.equal(root.root.findByType(StudioTopBar).props.activeDestination,'roundtable');
 assert.equal(root.root.findAllByType(CompareAccountPage).length,1,'the Roundtable Account page opens');
 assert.ok(!titles(root.root.findByType(StudioSidebar)).some(t=>/compare/i.test(t)),'the side list names no retired space');await close(root);
}));
await provesAsync({claim:['roundtable.sacred_topbar','owner.08.11','owner.08.12'],id:'v673.roundtable.topbar_structure',evidence:['production-mount','production-behavior'],sourceRef:'App → StudioTopBar destination sequence and search/ticket anchor structure, in the row'},()=>onFakeClock(async wait=>{
 const root=await mount(),bar=root.root.findByType(StudioTopBar);const tabs=bar.findByProps({className:'studio-dests'}).findAll(n=>n.type==='button').map(n=>n.props.title);
 assert.deepEqual(tabs.slice(0,6),['TIA: her companion, today, activity, memory, abilities and check-up','Provider-native image and video generation','Provider-native Chat and Code','Shared Projects and conversations','Collaborative tables and conversations','Multi-model jobs']);
 await act(async()=>{bar.findByProps({className:'studio-dests'}).findAllByType('button')[5].props.onClick();await wait(450);});assert.ok(root.root.findAllByType(HubWorkspace).length);
 await act(async()=>{bar.findByProps({className:'studio-dests'}).findAllByType('button')[4].props.onClick();await wait(450);});assert.ok(root.root.findAllByType(RoundtableWorkspace).length);assert.equal(root.root.findByType(StudioSidebar).props.page,'roundtable');
 const region=bar.findByProps({className:'topbar-search-region'});assert.equal(region.children.length,1);const anchor=region.findByProps({className:'topbar-quick-anchor'});assert.equal(anchor.children.length,2);assert.equal((anchor.children[0] as TestRenderer.ReactTestInstance).props.className,'topbar-ticket-anchor');const tickets=anchor.findByProps({className:'topbar-ticket-anchor'});assert.equal(tickets.children.length,2);assert.equal((tickets.children[0] as TestRenderer.ReactTestInstance).type.name,'NewModelsIndicator');assert.equal((tickets.children[1] as TestRenderer.ReactTestInstance).type.name,'TicketPill');assert.equal((anchor.children[1] as TestRenderer.ReactTestInstance).type.name,'QuickAsk');assert.equal(bar.findAllByProps({className:'topbar-search-region'}).length,1);await close(root);
}));
await provesAsync({claim:['owner.07.01','owner.07.02','owner.07.03','owner.07.04','owner.07.05','owner.07.06','owner.07.07','owner.07.08','owner.07.09'],id:'workspace.projects.parent_sidebar_live_store',evidence:['production-mount','production-behavior'],sourceRef:'App → ProjectWorkspace canonical Project store → StudioSidebar fixed parents/children → StudioPageHeader and local Home'},()=>onFakeClock(async wait=>{
 await ensureProjectsLoaded();const a=newProject('Antigravity test'),b=newProject('Self Build Smoke');a.createdAt=20;b.createdAt=10;a.files=[{id:'kept-source',name:'source.txt',text:'original',bytes:8,addedAt:1,source:'upload'}];a.notes='Preserved notes';a.chats[0].title='Create a small self-contained page';a.chats[0].messages=[{role:'user',content:'Preserved transcript',ts:1}];a.lastActiveChatId=a.chats[0].id;
 setSharedProjects([a,b]);sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page:'projects',space:'projects',welcome:false}));const root=await mount();await act(async()=>{await wait(60);});
 const sidebar=root.root.findByType(StudioSidebar);const nav=sidebar.findByType(WorkspaceParentNav);assert.equal(nav.props.items.length,2);assert.equal(sidebar.findByProps({'data-parent-children':a.id}).findAll(n=>n.type==='button'&&n.children.includes(a.chats[0].title)).length,1);assert.equal(root.root.findByType(ProjectWorkspace).findAllByType(WorkspaceParentNav).length,0,'no old selection column');assert.match(root.root.findByType(StudioPageHeader).findByType('h1').children.filter(c=>typeof c==='string').join(''),/Antigravity test/);
 const home=root.root.findByType(StudioPageHeader).findAll(n=>n.type==='button'&&n.children.includes('⌂ Home / Overview'));assert.equal(home.length,1);assert.equal(root.root.findByType(ProjectWorkspace).findAll(n=>n.type==='button'&&n.children.includes(a.name)).length,0,'parent title is identity');await act(async()=>home[0].props.onClick());assert.equal(root.root.findAllByType(ProjectHome).length,1);await act(async()=>root.root.findAll(n=>n.type==='button'&&n.props.className==='workspace-child-title')[0].props.onClick());assert.match(JSON.stringify(root.toJSON()),/Preserved transcript/);
 const original=structuredClone(getProjects());await act(async()=>sidebar.findByType(WorkspaceParentNav).props.onSelect(b.id,b.chats[0].id));await act(async()=>sidebar.findByProps({'data-parent-children':b.id}).findAll(n=>n.type==='button'&&n.children.filter(c=>typeof c==='string').join('')==='＋ New chat')[0].props.onClick());assert.equal(getProjects().find(p=>p.id===b.id)!.chats.length,2);assert.equal(getProjects().find(p=>p.id===a.id)!.chats.length,1);assert.deepEqual(getProjects().find(p=>p.id===a.id)!.files,original.find(p=>p.id===a.id)!.files);assert.equal(root.root.findByType(WorkspaceParentNav).props.selectedParent,b.id);await close(root);
 const reload=await mount();await act(async()=>{await wait(40);});assert.equal(reload.root.findByType(WorkspaceParentNav).props.items.find((p:any)=>p.id===b.id).chats.length,2);await close(reload);
}));
await provesAsync({claim:['owner.08.01','owner.08.02','owner.08.03','owner.08.04','owner.08.05','owner.08.06','owner.08.07','owner.08.08','owner.08.09','owner.08.10'],id:'workspace.roundtable.parent_sidebar_home',evidence:['production-mount','production-behavior'],sourceRef:'App → existing compare storage → RoundtableWorkspace local Home and StudioSidebar parent sessions'},()=>onFakeClock(async wait=>{
 const a=newProject('Robot Parts'),b=newProject('Anti-gravity love');a.chats[0].title='Chat 1';a.chats[0].messages=[{role:'assistant',content:'Table history',ts:1,speaker:'gpt',cost:.04}];a.spend={gpt:.04};a.notes='Shared table notes';a.lastActiveChatId=a.chats[0].id;await saveProjects('compare',[a,b]);sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page:'roundtable',space:'roundtable',welcome:false}));const root=await mount();await act(async()=>{await wait(60);});
 const side=root.root.findByType(StudioSidebar),work=root.root.findByType(RoundtableWorkspace);assert.equal(side.findByType(WorkspaceParentNav).props.items.length,2);await act(async()=>side.findByType(WorkspaceParentNav).props.onSelect(a.id,a.chats[0].id));assert.equal(work.findAllByType(WorkspaceParentNav).length,0);assert.match(root.root.findByType(StudioPageHeader).findByType('h1').children.filter(c=>typeof c==='string').join(''),/Robot Parts/);assert.equal(work.findAll(n=>n.type==='button'&&n.children.includes(a.name)).length,0);const home=root.root.findByType(StudioPageHeader).findAll(n=>n.type==='button'&&n.children.includes('⌂ Home / Overview'));assert.equal(home.length,1);await act(async()=>home[0].props.onClick());assert.ok(work.findByProps({'data-roundtable-home':true}));await act(async()=>work.findByProps({className:'workspace-child-title'}).props.onClick());assert.ok(work.findByProps({'data-seat-spend':'gpt'}));
 await act(async()=>side.findByType(WorkspaceParentNav).props.onSelect(b.id,b.chats[0].id));await act(async()=>side.findByProps({'data-parent-children':b.id}).findAll(n=>n.type==='button'&&n.children.filter(c=>typeof c==='string').join('')==='＋ New session')[0].props.onClick());await act(async()=>{await wait(40);});const persisted=await loadProjects('compare');assert.equal(persisted.find(p=>p.id===b.id)!.chats.length,2);for(const key of ['id','name','files','notes','chats','spend'] as const)assert.deepEqual(persisted.find(p=>p.id===a.id)![key],a[key]);await close(root);
}));
await provesAsync({claim:['owner.05.01','owner.05.02','owner.05.05'],id:'hub.standalone_stage_views_claim_navigation',evidence:['production-mount','production-behavior'],sourceRef:'App → HubWorkspace New job Standalone + stage navigation + actionable ClaimCoveragePanel'},()=>onFakeClock(async wait=>{
 await ensureProjectsLoaded();setSharedProjects([newProject('Active Project')]);await ensureJobsLoaded();setJobs([]);sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page:'hub',space:'hub',welcome:false}));const root=await mount();await act(async()=>{await wait(50);});const button=root.root.findAll(n=>n.type==='button'&&n.children.includes('＋ New job'))[0];assert.ok(button);await act(async()=>button.props.onClick());/* v6.8.7.5 Gate 4 — ＋ New job opens the one box; the draft is "Set it up by hand". */await act(async()=>root.root.findAll(n=>n.type==='button'&&n.props['data-brief-by-hand']!==undefined)[0].props.onClick());const created=(await import('../../src/utils/hub')).getJobs()[0];assert.equal(created.projectId,'');assert.equal(created.workspaceKind,'standalone');assert.equal(created.settings.output,'job');assert.equal(created.settings.sourcePolicy,'none');assert.ok(!JSON.stringify(root.toJSON()).includes('0 files selected from Active Project'));await close(root);
 let selected='';let strip!:Root;await act(async()=>{strip=TestRenderer.create(<StageStrip stage="run" composing={false} onSelect={s=>{selected=s;}}/>);});const stages=strip.root.findByType('ol');assert.match(stages.props['aria-label'],/navigation does not roll back lifecycle/);await act(async()=>strip.root.findAllByType('button')[2].props.onClick());assert.equal(selected,'plan');await close(strip);
 const j={...created,roles:[role('writer','xai','grok-4.7')],tasks:[{id:'task',title:'Task',detail:'Write',roleId:'writer',status:'todo',dependsOn:[],spendUsd:0,createdBy:'you',order:0}],settings:{...created.settings,buildPlan:{claims:[{id:'required.claim',required:true,evidence:['production-behavior'],line:9}],release:'6.7.4',schema:'locai-build-claims-v1',parserVersion:'fixture'}}} as never;
 let panel!:Root;await act(async()=>{panel=TestRenderer.create(<ClaimCoveragePanel job={j}/>);});const inspect=panel.root.findByProps({'data-unmapped-claims':true});await act(async()=>inspect.props.onClick());assert.equal(panel.root.findAll(n=>n.type==='li'&&n.props['data-claim-id']==='required.claim')[0].props.className,'is-active');await close(panel);
}));
await provesAsync({claim:'owner.10.09',id:'release.current_ui_notes_render',evidence:['production-mount','production-behavior','artifact'],sourceRef:'ReleasesPage current version authority and explicitly revealed historical release notes'},async()=>{
 let root!:Root;await act(async()=>{root=TestRenderer.create(<ReleasesPage/>);});let text=JSON.stringify(root.toJSON());
 // Current identity follows the source authority; old notes belong behind the real history disclosure.
 const versionLabel=/^v([0-9]+(?:\.[0-9]+)+)(?: (R[1-9][0-9]*))?$/;
 const versions=root.root.findAll(n=>n.type==='span'&&n.children.length===1&&typeof n.children[0]==='string'&&versionLabel.test(n.children[0]));
 const current=versionLabel.exec(String(versions[0].children[0]))!;
 assert.equal(current[1],APP_VERSION,'the visible current candidate has the exact package version');
 assert.equal(current[2],undefined,'the current v6.8.5 candidate does not inherit the historical v6.8.4.2 R1 suffix');
 assert.equal(versions[0].children[0],`v${APP_VERSION}`,'the actual current heading is selected before historical releases');
 assert.ok(versions[0].parent!.parent!.findAllByType('li').length>0,'the current release renders its actual changes');
 const currentRow=versions[0].parent!.parent!;
 const currentStatus=currentRow.findAll(n=>n.type==='span'&&n.children.length===1&&typeof n.children[0]==='string').map(n=>String(n.children[0])).find(s=>/owner[- ]smoke/i.test(s));
 assert.ok(currentStatus,'the current release heading exposes the owner-smoke disposition');
 // v6.8.6.4 corrective: the current heading states the owner's smoke outcome as "Owner smoke: working as intended" (earlier builds: "scoped owner-smoke acceptance"). Either states a reported smoke outcome; qualification and not-released lifecycle are still asserted below.
 assert.match(currentStatus!,/scoped owner-smoke acceptance|owner smoke: working as intended|owner smoke: exceptions recorded/i,'a reported smoke outcome or explicit development exception disposition is required');
 // v6.8.6: the current row states its own qualification lifecycle (6.8.5.4's was FAILED; 6.8.6 awaits independent qualification).
 assert.match(currentStatus!,/qualification (?:failed|in progress|blocked)/i,'the current row states its actual qualification lifecycle');
 assert.match(currentStatus!,/candidate, not released/i,'the current row remains a candidate and is not released');
 assert.doesNotMatch(currentStatus!,/\b(?:qualified|officially released)\b/i,'the current row does not claim qualification or official release');
 const history=root.root.findAll(n=>n.type==='button'&&n.children.includes('6')&&n.children.includes(' line'))[0];assert.ok(history,'v6 history remains accessible');await act(async()=>history.props.onClick());text=JSON.stringify(root.toJSON());
 // Historical rows render version/date/changes, not their former current-release badge.
 const historicalR1=root.root.findAll(n=>n.type==='span'&&n.children.length===1&&n.children[0]==='v6.8.4.2 R1');assert.equal(historicalR1.length,1,'the historical R1 suffix remains intact');assert.ok(historicalR1[0].parent!.parent!.findAllByType('li').length>0,'historical R1 changes remain accessible');
 for(const required of ['v6.8.3.5','NOT QUALIFIED','locally validated images','nothing sends automatically','existing neural renderer','Owner visual/Mac GPU acceptance and final qualification remain pending'])assert.ok(text.includes(required),`prior release history must preserve ${required}`);
 for(const required of ['v6.8.3.4','Haiku 5.5','Imagine Video 1.5 Lite','Production Gallery','v6.8.3.3','PREVIEW, not promoted','Laya is retired from Decision Lab (NOT QUALIFIED','v6.7.9.1','canonical durable Hub budget broker','Revise crew','owner visual acceptance'])assert.ok(text.includes(required),`prior release history must preserve ${required}`);await close(root);
});
await provesAsync({claim:['owner.05.01','owner.05.02','owner.05.03','owner.05.06','owner.05.10','reissue.accounts.global_instances','reissue.accounts.canonical_prompts','reissue.accounts.glass_and_layout','reissue.accounts.viewport','owner.24.17','owner.24.18'],id:'accounts.global_operator_composition',evidence:['production-mount','production-behavior'],sourceRef:'Actual App → ConnectionsPage production ten-widget board → saved provider pages + canonical prompt store + ModelSweep'},()=>onFakeClock(async wait=>{
 sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page:'connections',space:'xai',welcome:false}));const root=await mount();await act(async()=>{await wait(60);});
 const connections=root.root.findByType(ConnectionsPage);assert.equal(connections.findAllByType(WidgetBoard).length,1);const global=connections.findByType(WidgetBoard);assert.equal(global.props.widgets.length,9);assert.equal(new Set(global.props.widgets.map((w:any)=>w.id)).size,9);assert.equal(connections.findAllByType(ModelSweepPanel).length,1);assert.equal(connections.findAllByType(SystemPromptCard).length,1);
 const prompts=connections.findByType(SystemPromptCard);assert.equal(prompts.props.provider,'all');const expected=['chat','roundtable','projects'];assert.deepEqual(systemPromptDefs('all').map(d=>d.id),expected);assert.deepEqual(prompts.findAll(n=>n.type==='div'&&n.props['data-system-prompt-id']).map(n=>n.props['data-system-prompt-id']),expected);assert.deepEqual(prompts.findAll(n=>n.type==='span'&&n.props.className==='mem-name').map(n=>n.children.join('')),['Chat & Code','Roundtable','Projects']);assert.equal(prompts.findAll(n=>n.type==='div'&&n.props.className==='mem-row').length,expected.length);
 const sentinel='Global prompt edit applies to existing Projects';await act(async()=>setSystemPrompt('projects',sentinel));assert.equal(systemPromptFor('projects','fallback'),sentinel);assert.ok(JSON.stringify(root.toJSON()).includes(sentinel));await act(async()=>setSystemPrompt('projects',''));
 const globalIds=['global-spend','repo','system-prompts','memory','memory-test','semantic','diagnostics','archive-maintenance','sweep'];
 assert.deepEqual(global.props.widgets.map((w:any)=>w.id),globalIds);
 for(const id of globalIds)assert.equal(connections.findAll(n=>n.type==='section'&&n.props['data-widget-id']===id).length,1,id);
 assert.equal(connections.findAllByType(ApiConsole).length,0,'provider consoles stay provider-owned');
 const cm=root.root.findByProps({'data-page-mount':'connections'});assert.equal(cm.props.style.flex,1);assert.equal(cm.props.style.minHeight,0);assert.equal(cm.props.style.display,'flex');
 const accountMain=root.root.findByType('main');assert.ok(accountMain.props.className.includes('accounts-content'));assert.deepEqual(accountMain.props.style,{display:'flex',flexDirection:'column',minHeight:0,overflow:'hidden'});
 assert.equal(root.root.findByType(StudioRailHost).props.quiet,true);assert.equal(root.root.findAllByType(StudioRail).length,1);
 assert.equal(root.root.findByType(StudioRail).findAll(n=>typeof n.type==='string'&&n.props.className==='srail-group').length,0,'quiet standard Accounts rail');
 assert.equal(connections.findAll(n=>n.type==='h2'&&n.children.includes('Provider Connections')).length,0,'App owns the sole page title');
 const operator=['connection-readiness','provider-models-pricing'];
 const expectedPanes:Record<string,string[]>={account:[...operator,'api-console','provider-balance','provider-spend','team','work-log'],'gpt-account':[...operator,'provider-balance','spend-ledger','tokenizer','api-console','work-log'],'gemini-account':[...operator,/* v6.8.8.7 s3 (L1.4): his word on the key's tier */'gemini-key-tier','gemini-live-profiles','spend-ledger','provider-balance','api-console','work-log'],'claude-account':[...operator,'provider-balance','spend-ledger','provider-diagnostics','api-console','work-log'],'kimi-account':[...operator,'provider-balance','spend-ledger','api-console','work-log']};
 for(const page of ['account','gpt-account','gemini-account','kimi-account'])expectedPanes[page].splice(operator.length,0,'provider-diagnostics');
 const aux=['connection-readiness','provider-spend','connection-diagnostics','models-and-pricing'];for(const provider of ['deepseek','zai','alibaba'])expectedPanes[`${provider}-account`]=[...(provider==='alibaba'?['regional-profiles']:[]),...aux,...(provider==='alibaba'?[]:['provider-balance']),'api-console','work-log'];
 for(const page of ['account','gpt-account','gemini-account','claude-account','kimi-account','deepseek-account','zai-account','alibaba-account']){await act(async()=>root.root.findByType(StudioSidebar).props.onNavigate(page));await act(async()=>{await wait(40);});assert.equal(root.root.findAllByType(ModelSweepPanel).length,1,'only global sweep retained');assert.equal(root.root.findAllByType(SystemPromptCard).length,1,'only global prompt card retained');
 const mount=root.root.findByProps({'data-page-mount':page});assert.equal(mount.props.style.flex,1,page);assert.equal(root.root.findByType(StudioRailHost).props.quiet,true);
 const board=mount.findByType(WidgetBoard);{const got=board.props.widgets.filter((w:any)=>w.id!=='billing-reconciliation').map((w:any)=>w.id);assert.deepEqual([...got].sort(),[...expectedPanes[page]].sort(),'all original provider panes retained');
  /* v6.8.8.3 Gate D: the order is now the one shared spine (connection, models, spend, work log, the provider's own, diagnostics, console), not each page's own; v6883-gate-d.tsx checks each page's order in detail. */
  const slots=board.props.widgets.map((w:any)=>spineSlotOf(w.id));assert.deepEqual([...slots].sort((a:number,b:number)=>a-b),slots,page+': spine order');}assert.equal(board.props.widgets.filter((w:any)=>w.id==='billing-reconciliation').length,1);
 assert.equal(mount.findAllByType(ApiConsole).length,1);assert.equal(board.findAll(n=>n.type==='div'&&String(n.props.className).includes('wb-measure')&&n.props['data-account-surface']!==undefined).length,expectedPanes[page].length+1);for(const pane of board.findAll(n=>n.type==='div'&&String(n.props.className).includes('wb-measure')&&n.props['data-account-surface']!==undefined)){assert.equal(pane.props.style.background,undefined,'shared translucent CSS owns pane paint');assert.ok(String(pane.props.className).includes('account-pane'));assert.equal(pane.props.style.color,undefined,'theme owns text color');assert.equal(pane.props.style.borderRadius,undefined,'theme owns matching radius');assert.equal(pane.props.style.border,undefined,'theme owns the thin glass border');}
 const oldOrder=[...expectedPanes[page]].reverse();const first=oldOrder[0];await act(async()=>board.findAll(n=>n.type==='button'&&n.props.className?.includes('wb-arrange'))[0].props.onClick());
 const handle=board.findAll(n=>n.type==='div'&&n.props.className==='wb-handle')[0];await act(async()=>handle.props.onKeyDown({key:'ArrowRight',preventDefault(){}}));
 const saved=JSON.parse(localStorage.getItem(board.props.storageKey)!);assert.ok(saved.spans[expectedPanes[page][0]]>=6,'resizing persists');
 const retained=board.props.widgets.map((w:any)=>w.id);localStorage.setItem(board.props.storageKey,JSON.stringify({order:oldOrder,spans:{[first]:9}}));
 let restored!:Root;await act(async()=>{restored=TestRenderer.create(<WidgetBoard storageKey={board.props.storageKey} widgets={board.props.widgets}/>);});
 assert.deepEqual(restored.root.findAll(n=>n.type==='section'&&n.props['data-widget-id']).map(n=>n.props['data-widget-id']),[...oldOrder,'billing-reconciliation']);
 assert.equal(restored.root.findByProps({'data-widget-id':first}).props.style.gridColumn,'span 9');assert.deepEqual(restored.root.findByType(WidgetBoard).props.widgets.map((w:any)=>w.id),retained);await close(restored);
 }
 assert.equal(root.root.findAll(n=>n.type==='div'&&n.props.className==='app-shell').length,1);await close(root);
}));

provesStatic({claim:undefined as never,id:'accounts.shared_frame_and_glass_styles',sourceRef:'Account fill-chain CSS and one glass pane surface; mounted claims are tested separately'},()=>{
 const css=readFileSync('src/styles/46-v676.css','utf8');
 assert.match(css,/\.app-shell \.main-content\.accounts-content\s*\{[^}]*overflow: hidden;[^}]*padding-bottom: 0;/);
 assert.match(css,/\.accounts-content \[data-page-mount\] > \.connections-page\s*\{[^}]*height: auto;[^}]*flex: 1;/);
 assert.match(css,/\.account-widget-board \.account-pane\s*\{[^}]*background: color-mix/);
 assert.match(css,/\.account-pane > :is\(\.card, \.ph-card, \.acct-card\)\s*\{[^}]*background: transparent;/);
});
await provesAsync({claim:'reissue.accounts.canonical_prompts',id:'accounts.legacy_prompts_shared_authority',evidence:['production-mount','production-behavior'],sourceRef:'systemPrompts canonical definitions + compatibility resolver → actual SystemPromptCard edit and reset'},async()=>{
 const old=localStorage.getItem('locai-system-prompts');let root!:Root;
 try{localStorage.setItem('locai-system-prompts',JSON.stringify({'chat:xai':'Saved xAI custom instruction','chat:openai':'Saved OpenAI custom instruction'}));
 await act(async()=>{root=TestRenderer.create(<SystemPromptCard provider="all" label="all providers"/>);});
 assert.equal(root.root.findAll(n=>n.type==='div'&&n.props['data-system-prompt-id']==='chat').length,1);assert.equal(chatSystemFor('xai'),'Saved xAI custom instruction');assert.equal(chatSystemFor('openai'),'Saved OpenAI custom instruction');
 assert.ok(JSON.stringify(root.toJSON()).includes('Saved OpenAI custom instruction'));
 const chat=root.root.findByProps({'data-system-prompt-id':'chat'});await act(async()=>chat.findAll(n=>n.type==='button'&&n.children.includes('Edit'))[0].props.onClick());await act(async()=>chat.findByType('textarea').props.onChange({target:{value:'Canonical shared instruction'}}));await act(async()=>chat.findAll(n=>n.type==='button'&&n.children.includes('Save'))[0].props.onClick());
 for(const provider of PROVIDER_CONNECTIONS.map(p=>p.id))assert.equal(chatSystemFor(provider),'Canonical shared instruction');assert.equal(chatSystemFor('openai','Explicit per-chat prompt'),'Explicit per-chat prompt');
 assert.equal(legacyChatPrompts().length,2);assert.equal(legacyChatPrompts().some(p=>p.active),false);await act(async()=>chat.findAll(n=>n.type==='button'&&n.children.includes('Reset to default'))[0].props.onClick());for(const p of PROVIDER_CONNECTIONS)assert.equal(chatSystemFor(p.id),CHAT_DEFAULT);assert.equal(legacyChatPrompts().length,2);
 }finally{if(root)await close(root);if(old===null)localStorage.removeItem('locai-system-prompts');else localStorage.setItem('locai-system-prompts',old);}
});
await provesAsync({claim:['reissue.accounts.credentials','reissue.alibaba.inspection_only'],id:'accounts.app_saved_console_auth_and_raw_catalog',evidence:['production-mount','production-behavior','wire-request'],sourceRef:'App canonical saved credential → provider Account ApiConsole → actual safe GET; raw Alibaba catalog never mutates support'},async()=>{
 const originalFetch=globalThis.fetch;const providers=['deepseek','zai','alibaba'] as const;const priorProfiles=localStorage.getItem('locai-alibaba-profiles');localStorage.removeItem('locai-alibaba-profiles');
 const saved=new Map<string,string|null>();for(const p of providers){const key=PROVIDER_CONNECTIONS.find(c=>c.id===p)!.credentialKey!;saved.set(key,localStorage.getItem(key));localStorage.setItem(key,`saved-${p}-credential`);}
 const configKey='locai-provider-alibaba-config';saved.set(configKey,localStorage.getItem(configKey));localStorage.setItem(configKey,JSON.stringify({region:'ap-northeast-1',workspaceId:'llm-owner-tokyo'}));
 const writes:string[]=[];const put=localStorage.setItem.bind(localStorage);localStorage.setItem=(key,value)=>{if(saved.has(key))writes.push(key);put(key,value);};
 const requests:Array<{url:string;auth:string|null;method:string|undefined}>=[];
 globalThis.fetch=async(input,init)=>{const url=String(input);if(!['/deepseek/v1/models','/zai/api/paas/v4/models','/alibaba-api/ap-northeast-1/llm-owner-tokyo/api/v1/models'].includes(url))throw new Error('Unrelated request is not authorized by this fixture');requests.push({url,auth:new Headers(init?.headers).get('Authorization'),method:init?.method});return new Response(JSON.stringify({data:[{id:'qwen-unqualified-catalog-only',object:'model',owner_extension:{raw:true}}]}),{status:200,statusText:'OK'});};
 let root!:Root;try{sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page:'connections',space:'xai',welcome:false}));root=await mount();const roster=JSON.stringify(modelRoster().map(m=>[m.provider,m.id]));const discoveryKeys=['locai:model-discovery:v1','locai:model-tombstones:v1','locai:model-qualification-packets:v1'];const discovery=discoveryKeys.map(k=>localStorage.getItem(k));
 for(const provider of providers){await act(async()=>root.root.findByType(StudioSidebar).props.onNavigate(`${provider}-account`));const console=root.root.findByProps({'data-page-mount':`${provider}-account`}).findByType(ApiConsole);assert.equal(console.props.apiKey,`saved-${provider}-credential`);
 if(provider==='zai')await act(async()=>console.findByType('input').props.onChange({target:{value:'/api/paas/v4/models'}}));
 const count=requests.length;await act(async()=>console.findAll(n=>n.type==='button'&&n.children.includes('Send'))[0].props.onClick());assert.equal(requests.length,count+1);assert.equal(requests.at(-1)!.auth,`Bearer saved-${provider}-credential`);assert.equal(requests.at(-1)!.method,'GET');assert.match(requests.at(-1)!.url,new RegExp(provider==='alibaba'?'ap-northeast-1/llm-owner-tokyo/api/v1/models':`^/${provider}/`));assert.ok(JSON.stringify(console.findAllByType('pre').map(n=>n.children)).includes('owner_extension'));
 }
 assert.equal(JSON.stringify(modelRoster().map(m=>[m.provider,m.id])),roster);assert.deepEqual(discoveryKeys.map(k=>localStorage.getItem(k)),discovery);assert.equal(providerApiPrice('alibaba','qwen-unqualified-catalog-only'),undefined);assert.deepEqual(writes,[],'opening/sending never rotates or resaves credentials/config');
 }finally{if(root)await close(root);globalThis.fetch=originalFetch;localStorage.setItem=put;if(priorProfiles===null)localStorage.removeItem('locai-alibaba-profiles');else localStorage.setItem('locai-alibaba-profiles',priorProfiles);for(const [key,value]of saved){if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value);}}
});
await provesAsync({claim:'reissue.hub.failover_copy',id:'accounts.build_crew_current_recovery_help',evidence:['production-mount','production-behavior'],sourceRef:'Actual BuildCrewPanel recovery control help describes current Cost-aware contract'},async()=>{
 const job=newJob('Copy-only recovery audit');let root!:Root;await act(async()=>{root=TestRenderer.create(<BuildCrewPanel job={job} engine={{} as never} catalogs={{}} connections={[]}/>);});
 try{/* v6.8.7.5 Gate 3 — the recovery row holds segmented buttons, so it is a div (a label would click its first button). */const label=root.root.findAll(n=>(n.type==='label'||n.type==='div')&&String(n.props.className??'').includes('hub-rail-row')&&n.props.title)[0];assert.match(label.props.title,/Cost-aware failover/);assert.match(label.props.title,/capability, containment and remaining spend authority/);assert.match(label.props.title,/Unknown exposure uses existing approved authority/);assert.match(label.props.title,/new authority is requested only when absent/);assert.doesNotMatch(label.props.title,/Unknown costs still require owner approval/);assert.doesNotMatch(label.props.title,/at or below|same cost or cheaper|known cost at/);}finally{await close(root);}
});


await provesAsync({claim:'plan.35.17',id:'v681.lab.radial_app_rehearsal',evidence:['production-mount','production-callsite'],sourceRef:'actual App → graduated Lab navigation retirement → production Gallery callback → real unsent Interact image draft; no generation'},()=>onFakeClock(async wait=>{
 const prior=localStorage.getItem('grok-studio-openai-key'),originalFetch=globalThis.fetch;let posts=0;let root:Root|undefined;
 const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2Oc8AAAAASUVORK5CYII=';
 try{
  localStorage.setItem('grok-studio-openai-key','fixture-only');
  globalThis.fetch=async(input,init)=>{if((init?.method??'GET').toUpperCase()!=='GET'){if(!String(input).startsWith('/launcher/'))posts++;throw new Error('No generation authorized');}if(String(input)==='/openai/v1/models')return new Response(JSON.stringify({data:[{id:'gpt-image-2',object:'model'},{id:'gpt-6.1-sol',object:'model'}]}));throw new Error('Unrelated network request blocked');};
  await idbPut('meta:radial-app-fixture',JSON.stringify({id:'radial-app-fixture',mode:'text-to-image',prompt:'App radial source',collections:[]}));await idbPut('out:radial-app-fixture',image);
  localStorage.setItem('test-lab:view:v1','tai-companion');sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page:'hub-test-lab',space:'hub',welcome:false}));root=await mount();await act(async()=>{await wait(80);});/* v6.8.8.3 Gate B: the saved Test Lab page opens TIA's Companion page */
  const text=(n:TestRenderer.ReactTestInstance|string):string=>typeof n==='string'?n:n.children.map(text).join('');
  const click=async(label:string)=>{const b=root!.root.findAll(n=>n.type==='button'&&text(n)===label)[0];assert.ok(b,label);await act(async()=>b.props.onClick());await act(async()=>{await wait(35);});};
  assert.equal(root.root.findAll(n=>n.type==='button'&&text(n)==='Radial Send To').length,0,'graduated radial has no obsolete Lab tab');
  assert.ok(TEST_LAB_EXPERIMENTS.every(e=>e.id!=='radial-send-to'));
  assert.equal(root.root.findByProps({className:'app-shell'}).props['data-page'],'tia-companion','no navigation to live Generate');assert.equal(posts,0);
  await act(async()=>root!.root.findByType(StudioSidebar).props.onNavigate('gallery'));await act(async()=>{await wait(100);});
  await act(async()=>root!.root.findByType(GalleryPage).props.onAttachToChat(image,'gpt',{model:'gpt-6.1-sol',prompt:'App radial source',sourceId:'radial-app-fixture'}));await act(async()=>{await wait(100);});
  assert.equal(root.root.findByProps({className:'app-shell'}).props['data-page'],'gpt-chat');const chat=root.root.findByType(ChatPage);assert.equal(chat.props.config.model,'gpt-6.1-sol');assert.match(chat.props.input,/App radial source/);assert.ok(chat.findAll(n=>n.type==='img'&&n.props.src===image).length,'exact image present in real unsent composer');assert.equal(posts,0);

 }finally{if(root)await close(root);globalThis.fetch=originalFetch;if(prior===null)localStorage.removeItem('grok-studio-openai-key');else localStorage.setItem('grok-studio-openai-key',prior);}
}));

await provesAsync({claim:['v682.surface_header.decision_lab.canonical','v682.surface_header.test_lab.canonical','v682.surface_header.about.canonical','v682.topbar.about.nav_pill','v682.workspace_shell.full_height','v682.workspace_shell.hub.full_height','v682.test_lab.layout.no_header_overlap'],id:'v682.app.canonical_headers_and_shell',evidence:'production-mount',sourceRef:'actual App → canonical page header slot → active KeepAlive mount → workspace/scroll root; no pixel-height claim'},()=>onFakeClock(async wait=>{
 sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page:'hub',space:'hub',welcome:false}));const root=await mount();
 try{for(const [page,surface,mountKey] of [['hub','hub','hub'],['hub-decision-lab','decision-lab','hub-decision-lab'],['tia-companion','test-lab','tia'],['about-locai','about','about-locai']]){/* v6.8.8.3 Gate B: TIA's pages share one mount, 'tia' */
   if(page==='about-locai'){const b=root.root.findByProps({'aria-label':'About LocAI'});assert.ok(b.props.className.includes('locai-pill'));await act(async()=>b.props.onClick());}
   else await act(async()=>root.root.findByType(StudioSidebar).props.onNavigate(page));
   await act(async()=>{await wait(100);});
   assert.equal(root.root.findByProps({className:'app-shell'}).props['data-workspace'],'fill');
   const mountNode=root.root.findByProps({'data-page-mount':mountKey});assert.equal(mountNode.props['aria-hidden'],false);
   const workspace=mountNode.findByProps({'data-workspace-root':surface});assert.ok(workspace.findAll(n=>typeof n.type==='string'&&n.props['data-workspace-scroll']!==undefined).length || workspace.props['data-workspace-scroll']!==undefined);
   assert.equal(workspace.findAll(n=>typeof n.type==='string'&&['dl-header','tl-header','about-header'].includes(n.props.className)).length,0,'no duplicate body slab');
   if(page!=='hub'){const nav=root.root.findByType(StudioPageHeader).findByProps({'data-page-header-nav':surface});/* v6.8.3 (owner-approved): the Composer tab merged into TAI, so Test Lab's nav is exactly its visible experiments. */ assert.ok(nav.findAll(n=>n.type==='button').length>=(surface==='test-lab'?0:3));if(surface==='test-lab')assert.equal(nav.props.role,undefined,'her pages have no tab row: the sidebar is her navigation');assert.equal(workspace.findAll(n=>typeof n.type==='string'&&n.props['data-page-header-nav']).length,0,'nav belongs to header, not page body');}
 } }finally{await close(root);}
}));

await provesAsync({claim:'models.qualification_packet',id:'v6823.app_exact_packet_handoff_all_four_destinations',evidence:['production-mount','production-callsite'],sourceRef:'App Hub › Squad › New models (HubAccountPage newModels.onRoute) → actual current composer / safe conflict choices / Model Integration input seed'},()=>onFakeClock(async wait=>{
 const prior=localStorage.getItem('grok-studio-openai-key'),originalFetch=globalThis.fetch;let posts=0,root:Root|undefined;
 const settle=async()=>act(async()=>{await wait(400);});
 const click=async(label:string)=>{const button=root!.root.findAllByType('button').find(n=>n.children.join('')===label);assert.ok(button,label);await act(async()=>button.props.onClick());await settle();};
 try{
  localStorage.setItem('grok-studio-openai-key','fixture-only');
  globalThis.fetch=async(input,init)=>{if((init?.method??'GET').toUpperCase()!=='GET'){if(!String(input).startsWith('/launcher/'))posts++;throw new Error('No paid research calls');}if(String(input)==='/openai/v1/models')return new Response(JSON.stringify({data:[{id:'gpt-6.1-sol',object:'model'}]}));throw new Error('Unrelated network request blocked');};
  __resetDiscoveriesForTests();const packet=learnAndIntegrate({provider:'anthropic',model:'claude-unpublished-fixture-634',firstSeenAt:1791540000000});
  await ensureProjectsLoaded();const ownerProject=newProject('Owner research project');setSharedProjects([ownerProject]);const researchRoom=newProject('Owner research room');researchRoom.lastActiveChatId=researchRoom.chats[0].id;await saveProjects('compare',[researchRoom]);
  sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page:'gpt-chat',space:'gpt',welcome:false}));root=await mount();await settle();
  const currentChat=()=>root!.root.findAllByType(ChatPage).find(n=>n.props.sessionKey==='gpt-chat')!;
  await act(async()=>currentChat().props.setInput('Owner existing draft'));const beforeModel=currentChat().props.config.model;
  const route=async(surface:'interact'|'projects'|'roundtable'|'hub')=>{await act(async()=>root!.root.findByType(NewModelsIndicator).props.onOpen());await settle();assert.ok(root!.root.findAll(n=>n.type==='div'&&n.props['data-new-models-space']!==undefined).length,'the top bar opens Hub › Squad › New models');await act(async()=>root!.root.findByType(HubAccountPage).props.newModels.onRoute(surface,packet));await settle();};
  await route('interact');assert.equal(currentChat().props.input,'Owner existing draft');await click('Cancel');assert.equal(currentChat().props.input,'Owner existing draft');
  await route('interact');await click('Append research');assert.ok(currentChat().props.input.startsWith('Owner existing draft\n\n'));assert.equal(currentChat().props.config.model,beforeModel);assert.equal(root.root.findAllByType(QualificationDraftPanel).length,0,'no duplicate full editor');
  for(const surface of ['projects','roundtable'] as const){
   await route(surface);const nav=root.root.findByType(StudioSidebar).findByType(WorkspaceParentNav);
   const owner=nav.props.items.find((p:{id:string})=>p.id===(surface==='projects'?ownerProject.id:researchRoom.id));assert.ok(owner,'route preserves existing owner conversation inventory');
   await act(async()=>nav.props.onSelect(owner.id,owner.chats[0].id));await settle();
   const match=(n:TestRenderer.ReactTestInstance)=>n.type==='textarea'&&String(n.props.placeholder??'').startsWith(surface==='projects'?'Message ':'Put a question');
   const field=()=>root!.root.findAll(match)[0];assert.ok(field());
   await act(async()=>field().props.onChange({target:{value:'Owner preserved workspace draft'}}));await route(surface);
   assert.equal(field().props.value,'Owner preserved workspace draft');await click('Replace draft');assert.ok(field().props.value.includes(packet.id));
   assert.ok(root.root.findAllByProps({'data-research-target':packet.model}).length);
  }
  await route('hub');const hub=root.root.findByType(HubWorkspace);assert.equal(hub.props.seed.presetId,'model-integration');
  const evidence=hub.props.seed.files.find((f:{name:string})=>f.name==='research-evidence.json');assert.ok(evidence);assert.equal(JSON.parse(evidence.text).target.packet.id,packet.id);
  const goal=()=>root!.root.findAllByType('textarea').find(n=>String(n.props.value).includes('Review research-evidence.json'))!;
  assert.ok(goal());await act(async()=>goal().props.onChange({target:{value:'Owner unsent Hub goal'}}));
  const target=snapshotResearch(researchDraft(packet),'Exact research',{surface:'interact',conversation:'owner'}),next=researchHubSeed(target,{text:'New result',incomplete:true});
  const originalConfirm=window.confirm;try{
   window.confirm=()=>false;await act(async()=>assert.equal(requestHubJob(next),false));await settle();assert.ok(root.root.findAllByType('textarea').some(n=>n.props.value==='Owner unsent Hub goal'),'Cancel preserves actual edited Hub composer');assert.equal(root.root.findByType(HubWorkspace).props.seed,hub.props.seed);
   window.confirm=()=>true;await act(async()=>assert.equal(requestHubJob(next),true));await settle();assert.equal(root.root.findByType(HubWorkspace).props.seed.goal,next.goal);assert.ok(goal());
  }finally{window.confirm=originalConfirm;}
  assert.equal(packetFor('anthropic',packet.model)!.state,'unqualified');assert.equal(packets().filter(p=>p.id===packet.id).length,1);assert.equal(posts,0);
 }finally{if(root)await close(root);globalThis.fetch=originalFetch;if(prior===null)localStorage.removeItem('grok-studio-openai-key');else localStorage.setItem('grok-studio-openai-key',prior);}
}));

await provesAsync({claim:undefined as never,id:'v6835.image.app_real_unsent_attachment_persists',evidence:['production-mount','production-callsite'],sourceRef:'App TestLab image host → canonical Gallery/App attachment handler → ChatPage recovered image draft'},()=>onFakeClock(async wait=>{
 const uri='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jF9kAAAAASUVORK5CYII=';
 const source={uri,name:'actual.png',type:'image/png',origin:'local-file',bytes:68};
 const settle=async(ms=20)=>act(async()=>{await wait(ms);});
 let posts=0;const prior=globalThis.fetch;globalThis.fetch=async(input,init)=>{if((init?.method??'GET')!=='GET'){if(!String(input).startsWith('/launcher/'))posts++;throw new Error('No send authorized');}if(String(input)==='/openai/v1/models')return new Response(JSON.stringify({data:[{id:'gpt-6.1-sol'},{id:'gpt-image-2'}]}));throw new Error('Network blocked');};
 localStorage.setItem('grok-studio-openai-key','fixture-only');localStorage.setItem('test-lab:view:v1','tai-companion');sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page:'hub-test-lab',space:'hub',welcome:false}));
 let root!:TestRenderer.ReactTestRenderer;
 try{
  await act(async()=>{root=TestRenderer.create(<App/>);});await settle(150);
  const lab=root.root.findByType(TestLab),context=lab.props.radialContext;
  const r:any={provider:'GPT',route:'chat:openai',routeLabel:'Chat',source:{name:'actual.png',origin:'local-file',bytes:68,type:'image/png'},prefill:true,reason:'fixture',handler:'fixture',at:1,attachmentDraft:{uri,model:'gpt-6.1-sol'}};r.provider=taiImageDestinations(context).find(p=>p.id==='openai')!.name;
  await act(async()=>lab.props.onTaiImageDraft(r,source));await settle(100);
  assert.equal(root.root.findByProps({className:'app-shell'}).props['data-page'],'gpt-chat');
  let chat=root.root.findByType(ChatPage);assert.equal(chat.props.config.model,'gpt-6.1-sol');assert.ok(chat.findAll(n=>n.type==='img'&&n.props.src===uri).length,'actual bytes in unsent composer');
  await settle(450);await act(async()=>root.unmount());await settle(40);
  await act(async()=>{root=TestRenderer.create(<App/>);});await settle(150);chat=root.root.findByType(ChatPage);assert.ok(chat.findAll(n=>n.type==='img'&&n.props.src===uri).length,'unsent attachment recovered after remount');assert.equal(posts,0);
 }finally{if(root)await act(async()=>root.unmount());globalThis.fetch=prior;localStorage.removeItem('grok-studio-openai-key');}
}));

await provesAsync({claim:undefined as never,id:'v6883.b.app_saved_and_retired_pages_redirect',evidence:['production-mount','production-callsite'],sourceRef:'App retiredLabNavigation / navigate(hub-test-lab) / subscribeTestLabRequests / subscribeLabView'},()=>onFakeClock(async wait=>{
 const pageOf=(r:Root)=>r.root.findByProps({className:'app-shell'}).props['data-page'];
 const settle=async(ms=80)=>act(async()=>{await wait(ms);});
 const start=(page:string)=>sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page,space:'hub',welcome:false}));
 const fresh=()=>{localStorage.clear();sessionStorage.clear();};
 try{
  // a saved Test Lab page opens the page for the saved view key (retired ids included)
  for(const [saved,page] of [['tai-today','tia-today'],['tai-allowed','tia-abilities'],['tai-native','tia-mac'],['tai-tuning','tia-voice'],['tai-memory','tia-memory']] as const){
   fresh();localStorage.setItem('test-lab:view:v1',saved);start('hub-test-lab');
   const r=await mount();await settle();try{assert.equal(pageOf(r),page,`saved hub-test-lab with ${saved} -> ${page}`);}finally{await close(r);}
  }
  // a saved Decision Lab page on TIA's models opens Check-up; one on the Governor stays
  fresh();start('hub-decision-lab');
  let r=await mount();await settle();try{assert.equal(pageOf(r),'tia-checkup',"saved Decision Lab on TIA's models -> Check-up");}finally{await close(r);}
  fresh();localStorage.setItem('locai:decision-lab:view:v1',JSON.stringify({lens:'governor',tab:'overview'}));start('hub-decision-lab');
  r=await mount();await settle();try{assert.equal(pageOf(r),'hub-decision-lab','the Governor stays in the Decision Lab');}finally{await close(r);}
  // the retired Hub page, and requests made from other pages
  fresh();start('hub-bench');r=await mount();
  try{
   const side=()=>r.root.findByType(StudioSidebar);const away=async()=>{await act(async()=>side().props.onNavigate('hub-bench'));await settle(60);};
   localStorage.setItem('test-lab:view:v1','tai-activity');await act(async()=>side().props.onNavigate('hub-test-lab'));await settle();
   assert.equal(pageOf(r),'tia-activity','navigating to the retired Test Lab page opens her last page');
   await away();await act(async()=>requestTestLabView('tai-allowed'));await settle();assert.equal(pageOf(r),'tia-abilities','a request for "What TIA may do without asking" opens Abilities');
   await away();await act(async()=>requestLabView('skills'));await settle();assert.equal(pageOf(r),'tia-checkup','a request for one of her model tabs opens Check-up');
   await away();await act(async()=>requestLabView('governor'));await settle();assert.equal(pageOf(r),'hub-decision-lab','a Governor request opens the Decision Lab');
   await away();await act(async()=>requestTestLabView('tai-diagnostics'));await settle();assert.equal(pageOf(r),'tia-checkup','the retired diagnostics id opens Check-up');
  }finally{await close(r);}
 }finally{fresh();}
}));

// v6.8.8.3 Gate D: the Hub's top-bar chip is the Hub's own session spend (every provider the Hub's engine settled on), not xAI's counter.
await provesAsync({claim:undefined as never,id:'v6883.d.the_hub_chip_counts_the_hubs_own_spend',evidence:['production-mount','production-behavior'],sourceRef:'App top-bar chip (activeDestination hub) ← hubSessionSpend; its reset button'},()=>onFakeClock(async wait=>{
 const { addHubSessionSpend, hubSessionSpend, resetHubSessionSpend } = await import('../../src/utils/hubSessionSpend');
 resetHubSessionSpend();
 const root=await mount();await act(async()=>{await wait(40);});
 try{
  await act(async()=>{root.root.findByType(StudioTopBar).props.onSwitchDestination('hub');await wait(450);});
  assert.equal(root.root.findByType(StudioTopBar).props.activeDestination,'hub');
  const chips=()=>root.root.findAll(n=>typeof n.type==='string'&&n.props['data-session-spend']!=null);
  assert.equal(chips().length,1,'one session chip');assert.equal(chips()[0].props['data-session-spend'],'hub',"the Hub's chip, not a provider's");
  assert.match(JSON.stringify(root.toJSON()),/Hub session/);
  assert.match(chips()[0].children.join(''),/^\$?0(\.0+)?$|0\.00/,'it starts at nothing');
  await act(async()=>{addHubSessionSpend(0.5);await wait(60);});
  assert.equal(hubSessionSpend(),0.5);assert.match(chips()[0].children.join(''),/0\.5/,'it follows what the Hub settled, with no reload');
  await act(async()=>{resetHubSessionSpend();await wait(60);});
  assert.equal(hubSessionSpend(),0);assert.doesNotMatch(chips()[0].children.join(''),/0\.5/,'the reset clears it');
 }finally{resetHubSessionSpend();await close(root);}
}));

// v6.8.8.3 corrective G1: the right rail host (the node TIA's settings are portaled into) is mounted on every page of her stage,
// so the Companion never falls back to an in-stage settings column that pushed the orb and composer over the transcript.
await provesAsync({claim:undefined as never,id:'v6883.g1.app_mounts_the_right_rail_host_on_every_tia_stage_page',evidence:['production-mount'],sourceRef:'App tiaStagePage → project-settings-rail-host (a stage page opened from its saved page id)'},()=>onFakeClock(async wait=>{
 const settle=async(ms=80)=>act(async()=>{await wait(ms);});
 const hostOf=(r:Root)=>r.root.findAll(n=>typeof n.type==='string'&&n.props.className==='project-settings-rail-host');
 try{
  for(const t of TIA_PAGES.filter(p=>p.page!=='tia-checkup')){
   localStorage.clear();sessionStorage.clear();sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page:t.page,space:'hub',welcome:false}));
   const r=await mount();await settle();
   try{
    assert.equal(r.root.findByProps({className:'app-shell'}).props['data-page'],t.page,`${t.page} opened`);
    assert.equal(hostOf(r).length,1,`${t.page}: one right rail host, where her settings go`);
    assert.equal(r.root.findAll(n=>typeof n.type==='string'&&String(n.props.className??'').split(' ').includes('taui-rail-session')).length,0,`${t.page}: no settings column in her stage`);
   }finally{await close(r);}
  }
 }finally{localStorage.clear();sessionStorage.clear();}
}));


/* v6.8.8.5 session 4 Gate D (D1): the scheduled model check the real App builds covers DeepSeek, Z.ai and Alibaba, and skips a provider with no key.
   (Here, not in a new file: the runner compiles App.tsx only for app-root.tsx.) The launch timer is caught and fired by hand; fetch is a stand-in. */
await provesAsync({claim:undefined as never,id:'v6885.s4.gated.d.app_job_map_has_deepseek_zai_alibaba_and_skips_a_provider_with_no_key',evidence:['production-mount','production-callsite','wire-request'],sourceRef:'App.tsx modelCheckJobsRef.current → modelCheck.startModelChecks (mounted; launch timer fired by hand)'},async()=>{
  const fetchBefore=globalThis.fetch,realSetTimeout=globalThis.setTimeout,realSetInterval=globalThis.setInterval;
  let launches:Array<()=>void>=[];const intervals:number[]=[];
  const body=(b:unknown,status=200)=>new Response(JSON.stringify(b),{status,headers:{'content-type':'application/json'}});
  const flush=()=>new Promise<void>(res=>realSetTimeout(res,0));
  const mountApp=async()=>{
    const urls:string[]=[];launches=[];intervals.length=0;
    globalThis.fetch=(async(url:RequestInfo|URL)=>{const u=String(url);urls.push(u);
      if(u==='/deepseek/v1/models')return body({data:[{id:'deepseek-chat'}]});
      if(u==='/zai/api/paas/v4/models')return body({error:'not found'},404);
      if(u==='/alibaba-api/ap-northeast-1/fixture-workspace/api/v1/models')return body({data:[{id:'qwen-app-fixture'}],has_more:false});
      return body({error:'unexpected in this fixture'},500);}) as typeof fetch;
    globalThis.setTimeout=((fn:()=>void,ms?:number,...rest:unknown[])=>{if(ms===MODEL_CHECK_LAUNCH_DELAY_MS){launches.push(fn);return 0 as never;}return realSetTimeout(fn,ms,...rest);}) as typeof setTimeout;
    globalThis.setInterval=((fn:()=>void,ms?:number,...rest:unknown[])=>{if(ms===MODEL_CHECK_INTERVAL_MS){intervals.push(ms);return 0 as never;}return realSetInterval(fn,ms,...rest);}) as typeof setInterval;
    let root!:Root;try{root=await mount();}finally{globalThis.setTimeout=realSetTimeout;globalThis.setInterval=realSetInterval;}
    assert.ok(launches.length>=1,'the app scheduled its launch model check');assert.ok(intervals.length>=1,'and the four-hourly one');
    await act(async()=>{for(const l of launches)l();await flush();await flush();await flush();});
    return {urls,root};
  };
  try{
    // keys for DeepSeek and Z.ai and an active Alibaba profile; no OpenAI, Anthropic, Gemini or Kimi key
    localStorage.clear();sessionStorage.clear();__resetDiscoveriesForTests();
    localStorage.setItem('locai-provider-deepseek-key','ds-app-key');localStorage.setItem('locai-provider-zai-key','zai-app-key');
    saveAlibabaProfile({profileId:'gate-d-app',label:'Gate D app',region:'ap-northeast-1',workspaceId:'fixture-workspace',active:true},'ali-app-key');
    let m=await mountApp();
    for(const u of ['/deepseek/v1/models','/zai/api/paas/v4/models','/alibaba-api/ap-northeast-1/fixture-workspace/api/v1/models'])assert.ok(m.urls.includes(u),`the scheduled check read ${u}: ${JSON.stringify(m.urls)}`);
    assert.ok(!m.urls.some(u=>/openai|anthropic|gemini|kimi|moonshot|\/xai|x\.ai/.test(u)),`no key, no read: ${JSON.stringify(m.urls)}`);
    const st=modelCheckState().providers;
    assert.equal(st.deepseek?.ok,true);assert.equal(st.alibaba?.ok,true);
    assert.equal(st.zai?.ok,true);assert.equal(st.zai?.noList,'Z.ai offers no model list at this address (HTTP 404)',"Z.ai's 404 through the real job map is no list, not a failure");
    assert.deepEqual(failedModelChecks().map(f=>f.provider),[]);
    assert.ok(discoveries().some(d=>d.provider==='deepseek'&&d.model==='deepseek-chat')&&discoveries().some(d=>d.provider==='alibaba'&&d.model==='qwen-app-fixture'),'recorded');
    await close(m.root);
    // no Z.ai key and no active Alibaba profile: those two are skipped, DeepSeek is still read
    localStorage.removeItem('locai.modelCheck.v1');localStorage.removeItem('locai-provider-zai-key');__resetDiscoveriesForTests();
    localStorage.setItem('locai-alibaba-profiles',JSON.stringify(readAlibabaProfiles().map(p=>({...p,active:false}))));
    assert.equal(activeAlibabaProfile(),undefined,'no active Alibaba profile');
    m=await mountApp();
    assert.ok(m.urls.includes('/deepseek/v1/models'));assert.ok(!m.urls.some(u=>u.startsWith('/zai/')),'no Z.ai key: not read');assert.ok(!m.urls.some(u=>u.startsWith('/alibaba-api/')),'no active Alibaba profile: not read');
    assert.equal(modelCheckState().providers.zai,undefined);assert.equal(modelCheckState().providers.alibaba,undefined);
    await close(m.root);
  }finally{globalThis.setTimeout=realSetTimeout;globalThis.setInterval=realSetInterval;globalThis.fetch=fetchBefore;localStorage.clear();sessionStorage.clear();__resetDiscoveriesForTests();}
});

finishEvidenceSuite('Application root and permanent Roundtable shell composition');
