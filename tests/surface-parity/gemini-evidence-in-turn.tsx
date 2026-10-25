// v6.8.3.1 GEM-01 — Gemini Search evidence belongs INSIDE its own assistant turn on every supported host.
// Hosts: Interact (ChatPage), Projects (ProjectWorkspace), Roundtable (RoundtableWorkspace). Compare is DEFERRED by owner
// decision (GEM-01c) and is deliberately not claimed here. $0: no provider call; persisted + live-shaped fixtures.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { ChatPage } from '../../src/pages/Chat';
import { ProjectWorkspace } from '../../src/components/ProjectWorkspace';
import { RoundtableWorkspace } from '../../src/components/RoundtableWorkspace';
import { ConversationEvidence } from '../../src/components/ConversationEvidence';
import { InterleavedTurn } from '../../src/components/TurnBody';
import { newProject, saveProjects } from '../../src/utils/projectChat';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { connections } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

type I = TestRenderer.ReactTestInstance;
const settle = async () => { for (let i = 0; i < 5; i++) await act(async () => { await new Promise((r) => setTimeout(r, 10)); }); };
const turn = (id: string, speaker: string, query: string, extra: Record<string, unknown> = {}) => ({
  id, turnId: id, role: 'assistant', ts: 1, speaker, provider: speaker === 'gemini' ? 'gemini' : speaker, model: speaker === 'gemini' ? 'gemini-3.8-flash' : 'kimi-k3',
  content: `Answer from ${speaker} about ${query}.`,
  /* The live shape senders.ts produces: Gemini grounding is normalized to `web_search` titled "Google Search executed". */
  toolEvents: [{ id: `search-${id}`, tool: 'web_search', title: speaker === 'gemini' ? `Google Search executed · 1 sources (${query})` : `Searched: ${query}`, output: `Results for ${query}`, links: [`https://example.com/${encodeURIComponent(query)}`] }],
  ...extra,
});
const ancestors = (n: I) => { const out: I[] = []; let p = n.parent; while (p) { out.push(p); p = p.parent; } return out; };
/** The evidence for a turn must live inside the element that directly contains that turn's body (its bubble). */
function assertInsideOwnTurn(root: I, label: string) {
  const turns = root.findAllByType(InterleavedTurn), evidence = root.findAllByType(ConversationEvidence);
  assert.ok(turns.length >= 1 && evidence.length === turns.length, `${label}: one evidence block per assistant turn (${evidence.length}/${turns.length})`);
  for (const ev of evidence) {
    const owner = turns.find((t) => ancestors(ev).includes(t.parent!));
    assert.ok(owner, `${label}: evidence is not inside any assistant bubble (orphaned sibling)`);
    const queries = JSON.stringify(ev.props.message.toolEvents);
    assert.ok(queries.includes(String(owner!.props.turn)), `${label}: evidence of ${owner!.props.turn} sits in its own bubble, not another turn's`);
    assert.equal((ev.props.message.toolEvents ?? []).length, 1, `${label}: no duplicated or lost tool results`);
  }
}
await ensureProjectsLoaded();

await provesAsync({ claim: ['v6831.gem01.interact_in_turn', 'v6831.gem01.live_stream_in_turn', 'v6831.gem01.consecutive_turns'], id: 'v6831.c.gem_interact', evidence: ['production-mount'], sourceRef: 'ChatPage assistant bubble → ConversationEvidence (persisted + streaming + consecutive)' }, async () => {
  const msgs = [turn('g-1', 'gemini', 'tides'), { id: 'u-2', role: 'user', content: 'and moons?', ts: 2 }, turn('g-2', 'gemini', 'moons', { isStreaming: true })];
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<ChatPage sessionKey="gem01" provider="gemini" apiKey="" config={{ model: 'gemini-3.8-flash', systemPrompt: '', temperature: 0.7, maxTokens: 1000, webSearch: true, reasoningEffort: 'medium' } as never} messages={msgs as never} setMessages={() => {}} onSpend={() => {}} input="" setInput={() => {}} onRunAppTool={undefined} />); });
  await settle();
  assertInsideOwnTurn(r.root, 'Interact');
  await act(async () => r.unmount());
});

await provesAsync({ claim: ['v6831.gem01.projects_in_turn', 'v6831.gem01.persisted_replay'], id: 'v6831.c.gem_projects', evidence: ['production-mount'], sourceRef: 'ProjectWorkspace persisted chat → bubble → ConversationEvidence' }, async () => {
  const project = newProject('GEM-01 Projects'); project.chats[0].provider = 'gemini' as never;
  project.chats[0].messages = [turn('p-1', 'gemini', 'orbits'), { id: 'u', role: 'user', content: 'more', ts: 2 }, turn('p-2', 'gemini', 'comets')] as never;
  setProjects([project]);
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<ProjectWorkspace provider={'gemini' as never} accent="#888" models={[{ id: 'gemini-3.8-flash', label: 'Gemini' }]} onSend={async () => { throw new Error('No dispatch in presentation fixture'); }} />); });
  await settle();
  assertInsideOwnTurn(r.root, 'Projects');
  await act(async () => r.unmount());
});

await provesAsync({ claim: ['v6831.gem01.roundtable_in_turn', 'v6831.gem01.no_cross_seat_attribution', 'v6831.gem01.persisted_replay'], id: 'v6831.c.gem_roundtable', evidence: ['production-mount'], sourceRef: 'RoundtableWorkspace (Gemini + Kimi seats, saved and reloaded) → each seat bubble → ConversationEvidence' }, async () => {
  const project = newProject('GEM-01 Roundtable');
  project.roundtable = { participants: ['gemini', 'kimi'], models: { gemini: 'gemini-3.8-flash', kimi: 'kimi-k3' }, rounds: 1, spendCeiling: 5, spendPosture: { schema: 1, mode: 'advisory', targetUsd: 5, origin: 'user-selection', confirmedAt: 1 }, locaiSource: 'off' } as never;
  project.chats[0].messages = [turn('r-g', 'gemini', 'eclipses'), turn('r-k', 'kimi', 'eclipses history')] as never;
  await saveProjects('compare', [project]);
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<RoundtableWorkspace connections={connections} available={['gemini', 'kimi']} models={{ gemini: [{ id: 'gemini-3.8-flash', label: 'Gemini' }], kimi: [{ id: 'kimi-k3', label: 'Kimi' }] }} runSpeaker={async () => { throw new Error('No dispatch in presentation fixture'); }} />); });
  await settle();
  assertInsideOwnTurn(r.root, 'Roundtable');
  const proofs = r.root.findAll((n) => typeof n.type === 'string' && n.props['data-roundtable-tool-proof'] !== undefined).map((n) => n.props['data-roundtable-tool-proof']);
  assert.deepEqual(proofs.sort(), ['r-g', 'r-k'], 'each seat keeps its own search (Gemini never shows Kimi’s, or vice versa)');
  await act(async () => r.unmount());
});

await provesAsync({claim:'v6831.gem01.persisted_replay',id:'v6854.ii.gem.answer_urls_are_not_structured_citations',evidence:'production-mount',sourceRef:'Real ChatPage assistant bubble with answer URL and suggestion-only event; no inferred structured citation links'},async()=>{
 const message=turn('unstructured-url','gemini','fixture',{content:'Model-reported URL https://example.com/narration-only',toolEvents:[{id:'suggestions',tool:'web_search',title:'Google Search',suggestionsHtml:['<a href="https://www.google.com/search?q=fixture">Google suggestion</a>']}]});let r!:TestRenderer.ReactTestRenderer;
 await act(async()=>{r=TestRenderer.create(<ChatPage sessionKey="gemini-chat" provider="gemini" apiKey="fixture" apiBase="/gemini" config={{model:'gemini-3.8-flash',systemPrompt:'',temperature:.7,maxTokens:512,memory:false}} messages={[message] as never} setMessages={()=>{}} input="" setInput={()=>{}} onSpend={()=>{throw Error('No paid calls');}}/>);});
 try{const head=r.root.findByProps({className:'tool-disclosure-head'});await act(async()=>head.props.onClick());assert.equal(r.root.findAllByProps({className:'tool-disclosure-links'}).length,0);assert.equal(r.root.findAllByType('iframe').length,1);assert.match(JSON.stringify(r.toJSON()),/no structured citation URLs/);}finally{await act(async()=>r.unmount());}
});

finishEvidenceSuite('v6.8.3.1 Gate C — GEM-01 Gemini evidence inside its turn (Compare deferred: GEM-01c; owner visual O-05 pending)');
