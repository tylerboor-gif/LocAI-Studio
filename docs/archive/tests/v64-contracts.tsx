// ── tests/v64-contracts.tsx — v6.4 Projects Foundation deterministic suite ────
// $0. No network, no provider calls, no browser. Run: npm run test:v64
// Each test is labelled with its evidence class:
//   [render]      a production component rendered with react-test-renderer
//   [production]  the exact function the workspace / tool bridge calls
//   [store+idb]   the shared store persisted through fake IndexedDB
//   [source]      a source-level contract (grep), labelled because it is weaker
import './v64-setup';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { ResultStage } from '../src/components/ResultStage';
import { claimAutoDownload } from '../src/utils/autoDownload';
import { LoadingOverlay } from '../src/components/LoadingOverlay';
import { DurationControl, durationTicks } from '../src/components/DurationControl';
import { AddMemberTile } from '../src/pages/ReferenceBuilder';
import { ProjectWorkspace, type SendArgs } from '../src/components/ProjectWorkspace';
import { newProject, newChat, READ_FILE_CAP, type ChatProject, type ProjectFile } from '../src/utils/projectChat';
import { ensureProjectsLoaded, setProjects, getProjects, UNIFIED_KEY } from '../src/utils/projectStore';
import * as PM from '../src/utils/projectModel';
import {
  runMemoryCommand, resolveScope, setMemoryAuthority, listProjectKnowledge, listMemory, promoteEntryManually,
  type MemorySurface,
} from '../src/utils/memoryTool';
import { recordLedger, ensureLedgerLoaded, getLedger } from '../src/utils/ledger';
import { idbGet } from '../src/utils/idb';

type R = { name: string; kind: string; ok: boolean; err?: string };
const results: R[] = [];
async function test(kind: string, name: string, fn: () => unknown | Promise<unknown>) {
  try { await fn(); results.push({ name, kind, ok: true }); }
  catch (e) { results.push({ name, kind, ok: false, err: e instanceof Error ? (e.stack ?? e.message) : String(e) }); }
}
function assert(c: unknown, msg: string): asserts c { if (!c) throw new Error(msg); }
function eq<T>(a: T, b: T, msg: string) { if (a !== b) throw new Error(`${msg}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); }
const near = (a: number, b: number, msg: string) => { if (Math.abs(a - b) > 1e-9) throw new Error(`${msg}: expected ${b}, got ${a}`); };
const src = (p: string) => readFileSync(p, 'utf8');
const walk = (dir: string): string[] => readdirSync(dir).flatMap(n => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const flush = async (ms = 0) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const textOf = (n: any): string => (n.children ?? []).map((c: any) => (typeof c === 'string' ? c : textOf(c))).join('');
const downloads = () => ((globalThis as Record<string, unknown>).__v64downloads as string[] | undefined) ?? [];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const byClass = (r: TestRenderer.ReactTestRenderer, cls: string) => r.root.findAll((n: any) => typeof n.type === 'string' && n.props?.className === cls);

// ═══ A · carried v6.3.1 regressions ═══════════════════════════════════════════

await test('render', 'A1 ResultStage auto-downloads one generated asset once across rerender and remount', async () => {
  const start = downloads().length;
  const url = 'data:image/png;base64,iVBORw0KGgo=';
  let r!: TestRenderer.ReactTestRenderer;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const meta = (t: number): any => ({ timestamp: t, prompt: 'p' });
  await act(async () => { r = TestRenderer.create(<ResultStage resultId="gen-aaaa1111" urls={[url]} prompt="first" baseName="grok-image" metadata={meta(1)} />); });
  eq(downloads().length - start, 1, 'first completion downloads once');
  await act(async () => { r.update(<ResultStage resultId="gen-aaaa1111" urls={[url]} prompt="typed afterwards" baseName="grok-image" metadata={meta(Date.now())} />); });
  eq(downloads().length - start, 1, 'rerender with fresh render-time metadata does not download again');
  await act(async () => { r.unmount(); });
  await act(async () => { r = TestRenderer.create(<ResultStage resultId="gen-aaaa1111" urls={[url]} prompt="x" baseName="grok-image" metadata={meta(2)} />); });
  eq(downloads().length - start, 1, 'remount (page return / KeepAlive) does not download again');
  await act(async () => { r.update(<ResultStage resultId="gen-bbbb2222" urls={[url]} prompt="y" baseName="grok-image" metadata={meta(3)} />); });
  eq(downloads().length - start, 2, 'a new generation downloads exactly once');
  await act(async () => { r.update(<ResultStage resultId="gen-cccc3333" urls={[url, url]} prompt="z" baseName="grok-image" metadata={meta(4)} />); });
  eq(downloads().length - start, 2, 'a result set is not a single auto-download');
  await act(async () => { r.unmount(); });
});

await test('production+source', 'A1 Edit Session and Result Stage share one global claim; every ResultStage call site passes an immutable id', () => {
  assert(claimAutoDownload('edit-node-1') === true, 'first claim wins');
  assert(claimAutoDownload('edit-node-1') === false, 'second claim of the same id loses');
  assert(claimAutoDownload('result:gen-aaaa1111') === false, 'the ResultStage claim lives in the same global store');
  const es = src('src/components/EditSessionWorkspace.tsx');
  assert(es.includes('claimAutoDownload('), 'Edit Session claims through claimAutoDownload');
  assert(src('src/components/ResultStage.tsx').includes('claimAutoDownload(`result:${resultId}`)'), 'ResultStage claims by result identity');
  const sites = walk('src').filter(f => f.endsWith('.tsx') && src(f).includes('<ResultStage'));
  // v6.4.2 added Qwen Image / GLM-Image as a sixth call site. The count is
  // pinned deliberately so a NEW page cannot quietly omit `resultId`.
  eq(sites.length, 6, 'ResultStage call sites');
  for (const f of sites) assert(src(f).includes('resultId='), `${f} passes resultId`);
  assert(!walk('src').some(f => src(f).includes('metadata={downloadMeta()}')), 'no page passes render-time metadata as the result');
});

await test('render+source', 'A2 generation loader animates in the provider accent and invents no progress', async () => {
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<LoadingOverlay message="Generating" progress={-1} estimatedWait="~30s" mode="text-to-image" onCancel={() => {}} accent="#0e9384" />); });
  const wave = byClass(r, 'gen-wave');
  eq(wave.length, 1, 'one equaliser'); eq(wave[0].children.length, 7, 'seven bars');
  eq(byClass(r, 'loading-overlay')[0].props.style['--gen-accent'], '#0e9384', 'provider accent reaches the card');
  assert(!textOf(r.root).includes('%'), 'no percentage when the provider reported none (pages pass -1)');
  await act(async () => { r.update(<LoadingOverlay message="Generating" progress={42} estimatedWait="~30s" mode="text-to-video" onCancel={() => {}} />); });
  assert(textOf(r.root).includes('42%'), 'a genuine provider percentage is still shown');
  const css = src('src/styles/01-base.css');
  assert(/@media \(prefers-reduced-motion: reduce\) \{ \.gen-wave span/.test(css) && css.includes(':root[data-surface="calm"] .gen-wave span'), 'reduced-motion and Calm fallbacks');
  await act(async () => { r.unmount(); });
});

await test('source', 'A3 v6.3.1 browser-default controls restyled (3 of 3 surfaces)', () => {
  const gem = src('src/pages/GeminiImage.tsx');
  assert(!gem.includes('type="checkbox"'), 'Gemini Image: no raw checkboxes');
  assert(/type="file" accept="video\/\*" style=\{\{display:'none'\}\}/.test(gem), 'Gemini Image: hidden file input behind a pill');
  const gpt = src('src/pages/GptImage.tsx');
  assert(!gpt.includes('<label>Additional edit sources') && /multiple style=\{\{ display: 'none' \}\}/.test(gpt), 'GPT Image: pill file control');
  eq((src('src/components/WidgetBoard.tsx').match(/className="wb-size-btn"/g) ?? []).length, 2, 'Account widget resize arrows styled');
});

await test('render+source', 'A4 one xAI duration control: provider range, ticks, numeric change, 6s default on 4 surfaces', async () => {
  const seen: number[] = [];
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<DurationControl value={6} onChange={v => seen.push(v)} min={1} max={15} />); });
  const input = r.root.findByType('input');
  eq(input.props.min, 1, 'min'); eq(input.props.max, 15, 'max'); eq(input.props.value, 6, 'value'); eq(input.props.step, 1, 'step');
  eq(byClass(r, 'duration-control-tick').length, 3, 'second ticks 5/10/15');
  await act(async () => { input.props.onChange({ target: { value: '9' } }); });
  eq(seen[0], 9, 'onChange passes seconds as a number');
  eq(JSON.stringify(durationTicks(2, 10)), '[5,10]', 'ticks follow the caller range');
  for (const f of ['TextToVideo', 'ImageToVideo', 'ReferenceToVideo', 'VideoComposer']) {
    const s = src(`src/pages/${f}.tsx`);
    assert(s.includes('<DurationControl value={duration} onChange={setDuration} min={1} max={15} />'), `${f} uses DurationControl`);
    assert(/\[duration, setDuration\] = (React\.)?useState\(6\)/.test(s), `${f} defaults to 6s`);
    assert(!s.includes('dur-ticks-'), `${f} carries no private copy`);
  }
  await act(async () => { r.unmount(); });
});

await test('render', 'A5 Reference Builder: Upload is a real mode; the drop tray exists only there', async () => {
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<AddMemberTile collectionId="col-1" existingIds={[]} onPick={() => {}} onUpload={() => {}} uploading={false} />); });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const btn = (label: string) => r.root.findAll((n: any) => n.type === 'button' && textOf(n).trim().startsWith(label))[0];
  await act(async () => { btn('+ Add reference').props.onClick(); });
  await flush(30);
  eq(byClass(r, 'rb-drop-tray').length, 0, 'This collection: no drop tray');
  eq(byClass(r, 'rb-candidates').length, 1, 'This collection: picker grid visible');
  await act(async () => { btn('Upload').props.onClick(); });
  await flush(10);
  eq(byClass(r, 'rb-drop-tray').length, 1, 'Upload: drop tray visible');
  eq(byClass(r, 'rb-candidates').length, 0, 'Upload: picker grid hidden');
  await act(async () => { btn('All images').props.onClick(); });
  await flush(30);
  eq(byClass(r, 'rb-drop-tray').length, 0, 'All images: no drop tray');
  eq(byClass(r, 'rb-candidates').length, 1, 'All images: picker grid visible');
  await act(async () => { r.unmount(); });
});

await test('source', 'A5 Reference Builder workspace is height-bounded with independent scroll regions', () => {
  assert(src('src/App.tsx').includes("where='reference-builder' fill>"), 'mount fills the main column');
  const css = src('src/styles/17-projects-foundation.css');
  assert(css.includes('.app-shell[data-page="reference-builder"] .main-content { overflow: hidden;'), 'main column bounded');
  assert(/\.rb-candidates \{[^}]*max-height: min\(360px, 42vh\); overflow-y: auto/.test(css), 'candidate grid bounded and scrollable');
  const rb = src('src/pages/ReferenceBuilder.tsx');
  assert(rb.includes("overflowY: 'auto', overscrollBehavior: 'contain', minHeight: 0"), 'Reference Set rail scrolls on its own');
  assert(rb.includes("flex: 1, minWidth: 0, minHeight: 0, overflowY: 'auto'"), 'Builder canvas scrolls on its own');
  assert(rb.includes('className="rb-head"'), 'bounded two-column header');
});

// ═══ B–F · Projects rendered end to end ═══════════════════════════════════════

const now = Date.now();
const BIG = Array.from({ length: 5000 }, (_, i) => (i === 2500 ? 'MIDDLE-MARKER line' : `line ${i} of the big research source, padded with ordinary words`)).join('\n');
const NOTES = 'NOTES-BODY-MARKER short working notes';
const files = [
  { id: 'f-big', name: 'big.md', text: BIG, bytes: BIG.length, addedAt: now },
  { id: 'f-notes', name: 'notes.md', text: NOTES, bytes: NOTES.length, addedAt: now },
] as unknown as ProjectFile[];
const legacyChat = {
  ...newChat('Legacy'), provider: 'gpt' as const, updatedAt: now - 1000,
  messages: [
    { role: 'user' as const, content: 'What did we decide?', ts: now - 3000 },
    { role: 'assistant' as const, content: 'LEGACY-GPT-ANSWER', ts: now - 2000 },
  ],
};
const siblingChat = {
  ...newChat('Sibling'), originProvider: 'claude' as const, updatedAt: now - 5000,
  messages: [
    { role: 'user' as const, content: 'Sibling question', ts: now - 6000 },
    { role: 'assistant' as const, content: 'SIBLING-MIDDLE-TURN detail', ts: now - 5500, provider: 'claude' as const, model: 'claude-x' },
    { role: 'user' as const, content: 'follow up', ts: now - 5200 },
  ],
};
// Legacy explicit "ticked" selection: both files ticked, nothing pinned.
const seedProject: ChatProject = {
  ...newProject('Alpha'), id: 'p-alpha', files, chats: [legacyChat, siblingChat], crossChat: true, contextFileIds: ['f-big', 'f-notes'],
};
const PROVIDERS = [
  { id: 'xai', label: 'Grok', accent: 'var(--accent)', ready: true },
  { id: 'gpt', label: 'GPT', accent: '#0e9384', ready: true },
  { id: 'gemini', label: 'Gemini', accent: '#3b82f6', ready: true },
  { id: 'kimi', label: 'Kimi', accent: '#7c5cff', ready: true },
  { id: 'claude', label: 'Claude', accent: '#d97757', ready: true },
] as const;

const sends: SendArgs[] = [];
const spendCalls: Array<{ usd: number; projectId?: string; model?: string }> = [];
let hopCosts = [0.02, 0.03];
const onSend = async (args: SendArgs) => {
  sends.push(args);
  args.onChunk(`reply from ${args.model}`);
  for (const c of hopCosts) args.onUsage?.({ inputTokens: 10, outputTokens: 5, cost: c });
};
const nodeMock = () => ({
  style: { setProperty() {}, removeProperty() {} }, scrollTop: 0, scrollHeight: 0, clientHeight: 0, offsetHeight: 0,
  querySelector: () => null, querySelectorAll: () => [], getBoundingClientRect: () => ({ top: 0, left: 0, width: 0, height: 0, bottom: 0, right: 0 }),
  focus() {}, blur() {}, scrollTo() {}, scrollIntoView() {}, addEventListener() {}, removeEventListener() {}, contains: () => false, setSelectionRange() {},
});
const workspace = (provider: 'xai' | 'gemini', models: Array<{ id: string; label: string }>) => (
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  <ProjectWorkspace provider={provider} accent="#8b9dc3" models={models} onSend={onSend} providerChoices={PROVIDERS as any}
    onSpend={(usd, o) => spendCalls.push({ usd, ...o })} onProviderChange={() => {}} onRunAppTool={async () => 'ok'} active />
);
let ws!: TestRenderer.ReactTestRenderer;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const find = (pred: (n: any) => boolean) => ws.root.findAll(pred);
const badges = () => byClass(ws, 'pw-msg-badge').map(n => textOf(n));
const storeProject = () => getProjects().find(p => p.id === 'p-alpha') as ChatProject;
async function sendText(text: string) {
  const ta = find(n => n.type === 'textarea' && String(n.props.placeholder ?? '').includes('answers next'))[0];
  assert(ta, 'composer textarea rendered');
  await act(async () => { ta.props.onChange({ target: { value: text, style: {} }, currentTarget: { value: text, style: {} } }); });
  const btn = find(n => n.type === 'button' && textOf(n) === 'Send')[0];
  assert(btn, 'Send button rendered');
  await act(async () => { btn.props.onClick(); });
  await flush(120);
}

let renderReady = false;
await test('render', 'B/I Projects mount on the recent chat; Project Home remains one click away', async () => {
  await ensureProjectsLoaded();
  setProjects(() => [seedProject]);
  await act(async () => { ws = TestRenderer.create(workspace('xai', [{ id: 'grok-4', label: 'Grok 4' }]), { createNodeMock: nodeMock }); });
  await flush(40);
  assert(badges().some(b => b.startsWith('GPT')), `most-recent legacy chat opens with origin provenance (badges: ${badges().join(' | ')})`);
  const home = find(n => n.type === 'button' && n.props.title === 'Project Home')[0];
  assert(home, 'Project Home remains directly reachable');
  await act(async () => { home.props.onClick(); });
  await flush(20);
  eq(byClass(ws, 'ph pane-glass').length, 1, 'Project Home opens on demand');
  assert(textOf(byClass(ws, 'pw-spend-chip')[0]).includes('Project $0.0000'), 'Project spend chip on Home');
  const row = find(n => n.type === 'button' && n.props.title === 'Legacy')[0];
  assert(row, 'legacy conversation listed (not hidden as another provider\'s chat)');
  await act(async () => { row.props.onClick(); });
  await flush(20);
  assert(badges().some(b => b.startsWith('GPT')), `legacy reply attributed to its origin provider (badges: ${badges().join(' | ')})`);
  renderReady = true;
});

await test('render', 'B1/B2/D Grok continues a GPT-started conversation; provenance and multi-hop spend are durable', async () => {
  assert(renderReady, 'workspace rendered');
  await sendText('Continue please');
  eq(sends.length, 1, 'one send');
  const p = storeProject();
  const chat = p.chats.find(c => c.title === 'Legacy')!;
  eq(chat.messages.length, 4, 'same conversation continued');
  const reply = chat.messages[3];
  eq(reply.provider, 'xai', 'reply stamped with the provider that answered');
  eq(reply.model, sends[0].model, 'reply stamped with the model actually sent');
  near(p.spend?.xai ?? 0, 0.05, 'both paid hops recorded (functional updater, no lost hop)');
  near(p.spendByModel?.[`xai::${sends[0].model}`] ?? 0, 0.05, 'per-model bucket');
  eq(spendCalls.length, 2, 'ledger writer called per paid hop');
  assert(spendCalls.every(c => c.projectId === 'p-alpha' && c.model === sends[0].model), 'ledger rows carry projectId + the model that ran');
});

await test('render', 'E1/E2 migrated ticked sources are indexed and readable on demand, not injected', async () => {
  const s = sends[0];
  assert(s.system.includes('## Project sources') && s.system.includes('big.md') && s.system.includes('on demand — call read_file'), 'available source indexed');
  assert(!s.system.includes('MIDDLE-MARKER') && !s.system.includes('NOTES-BODY-MARKER'), 'no source body injected without a pin');
  const names = (s.fileTools ?? []).map(t => t.name);
  assert(names.includes('read_file') && names.includes('list_files'), 'read tools offered');
  const piece = await s.onFileTool!('read_file', { name: 'big.md' });
  assert(piece.includes('Showing lines 1–') && piece.includes('Next read: read_file({ name: "big.md", from: '), 'production handler pages with an exact continuation');
});

await test('render', 'F1/F2 cross-chat ON: index in context, read_project_chat offered, middle turn retrievable with provenance', async () => {
  const s = sends[0];
  assert(s.system.includes('## Other conversations in this Project') && s.system.includes('"Sibling"'), 'conversation index present');
  assert(!s.system.includes('SIBLING-MIDDLE-TURN'), 'index is not the conversation body');
  assert((s.fileTools ?? []).some(t => t.name === 'read_project_chat'), 'read_project_chat offered');
  const out = await s.onFileTool!('read_project_chat', { chat: 'Sibling', from: 2, to: 2 });
  assert(out.includes('SIBLING-MIDDLE-TURN') && out.includes('#2 · Claude (claude-x)'), `middle turn retrieved with attribution: ${out.slice(0, 160)}`);
});

await test('render', 'B2/C/D switching the responder recolors nothing historical and does not reset Project spend', async () => {
  await act(async () => { ws.update(workspace('gemini', [{ id: 'gemini-3-pro', label: 'Gemini 3 Pro' }])); });
  await flush(30);
  const b = badges();
  assert(b.some(x => x.startsWith('GPT')), `GPT reply keeps GPT (${b.join(' | ')})`);
  assert(b.some(x => x.startsWith('Grok')), `Grok reply keeps Grok (${b.join(' | ')})`);
  assert(!b.some(x => x.startsWith('Gemini')), 'no historical reply became Gemini');
  assert(textOf(byClass(ws, 'pw-identity')[0]).includes('Gemini'), 'current-turn identity follows the responder');
  assert(textOf(byClass(ws, 'pw-spend-chip')[0]).includes('Project $0.0500'), 'Project spend survives the responder change');
});

await test('render', 'B1/D any provider continues the same conversation; provider buckets sum to the Project total', async () => {
  hopCosts = [0.01];
  await sendText('And Gemini?');
  eq(sends.length, 2, 'second send');
  const p = storeProject();
  const chat = p.chats.find(c => c.title === 'Legacy')!;
  eq(chat.messages.length, 6, 'still one conversation');
  eq(chat.messages[5].provider, 'gemini', 'Gemini reply stamped');
  eq(chat.messages[3].provider, 'xai', 'earlier Grok reply unchanged');
  const br = PM.projectSpendBreakdown(p);
  near(br.total, 0.06, 'Project total');
  near(br.byProvider.reduce((n, x) => n + x.usd, 0), br.total, 'provider buckets reconcile');
  near(br.byModel.reduce((n, x) => n + x.usd, 0), br.total, 'model buckets reconcile');
  assert(br.receiptsTotal === 0 || Math.abs(br.receiptsTotal - br.total) < 1e-9, `message receipts consistent with ledger (${br.receiptsTotal} vs ${br.total})`);
  assert(!sends[1].system.includes('MIDDLE-MARKER'), 'a later turn still injects no unpinned body');
});

await test('render', 'F1 cross-chat OFF isolates: no index, no read_project_chat', async () => {
  setProjects(prev => prev.map(p => (p.id === 'p-alpha' ? { ...p, crossChat: false } : p)));
  await flush(10);
  hopCosts = [];
  await sendText('Isolated turn');
  const s = sends[sends.length - 1];
  assert(!s.system.includes('Other conversations in this Project'), 'no index');
  assert(!(s.fileTools ?? []).some(t => t.name === 'read_project_chat'), 'tool not offered');
  const refused = await s.onFileTool!('read_project_chat', { chat: 'Sibling' });
  assert(refused.startsWith('Cross-chat awareness is off'), 'handler refuses even if called');
  await act(async () => { ws.unmount(); });
});

// ═══ E · source authority (production helpers the workspace calls) ════════════

await test('production', 'E1 Available vs Pinned vs Excluded; new sources default Available; new chat causes no reinjection', async () => {
  eq(PM.sourceAccessOf(seedProject, 'f-big'), 'available', 'legacy ticked → Available on demand (not Pinned)');
  const pinned = { ...seedProject, ...PM.withSourceAccess(seedProject, ['f-notes'], 'pinned') };
  const b = PM.buildProjectSystemPrompt(pinned, 'xai');
  assert(b.system.includes('NOTES-BODY-MARKER'), 'pinned body injected');
  assert(!b.system.includes('MIDDLE-MARKER'), 'available body not injected');
  eq(b.pinned, 1, 'pinned count'); eq(b.available, 1, 'available count');
  const ex = { ...pinned, ...PM.withSourceAccess(pinned, ['f-big'], 'excluded') };
  const e = PM.buildProjectSystemPrompt(ex, 'xai');
  assert(!e.system.includes('big.md'), 'excluded neither listed nor injected');
  assert((await PM.runProjectSourceTool(ex, 'read_file', { name: 'big.md' })).includes('excluded'), 'read_file refuses an excluded source');
  assert(!(await PM.runProjectSourceTool(ex, 'list_files', {})).includes('big.md'), 'list_files omits an excluded source');
  const added = { ...ex, ...PM.withNewSources(ex, [{ id: 'f-new', name: 'new.md', text: 'n', bytes: 1 } as unknown as ProjectFile]) };
  eq(PM.sourceAccessOf(added, 'f-new'), 'available', 'new source under an explicit selection is Available');
  assert(!/filesFingerprint|projectFilesFingerprint|filesMode/.test(src('src/components/ProjectWorkspace.tsx')), '[source] no per-chat "full first" rule remains in the workspace');
});

await test('production', 'E4 read_file pages at the real 60,000-character cap with an exact continuation and no line limit', async () => {
  const first = await PM.runProjectSourceTool(seedProject, 'read_file', { name: 'big.md' });
  const shown = first.match(/Showing lines 1–(\d+) of (\d+)/);
  const next = first.match(/Next read: read_file\(\{ name: "big\.md", from: (\d+) \}\)/);
  assert(shown && next, 'lines shown and next call stated');
  eq(Number(next![1]), Number(shown![1]) + 1, 'continuation starts at the next line');
  eq(Number(shown![2]), 5000, 'total lines stated');
  const body = first.split('\n').filter(l => l.startsWith('line ') || l.startsWith('MIDDLE')).join('\n');
  assert(body.length <= READ_FILE_CAP && body.length > READ_FILE_CAP - 200, `piece sized by the character cap (${body.length})`);
  assert(first.includes('60,000 characters') && first.includes('there is no line-count limit'), 'contract stated in the result');
  const second = await PM.runProjectSourceTool(seedProject, 'read_file', { name: 'big.md', from: Number(next![1]) });
  assert(second.includes(`Showing lines ${next![1]}–`), 'second piece starts where the first said');
  const schema = src('src/utils/roundtable.ts');
  assert(schema.includes('Limit: 60,000 characters per call') && schema.includes('no line-count limit'), '[source] tool description states the limit');
});

await test('production', 'F2 conversation index and read_project_chat keep provenance; this conversation is not re-read', () => {
  const idx = PM.buildConversationIndex(seedProject, legacyChat.id);
  assert(idx.includes('"Sibling"') && idx.includes('models: Claude'), 'index lists title and models');
  const self = PM.readProjectChat(seedProject, legacyChat.id, { chat: legacyChat.id }, { enabled: true });
  assert(self.startsWith('That is this conversation'), 'current chat not re-read');
  const legacy = PM.readProjectChat(seedProject, siblingChat.id, { chat: 'Legacy' }, { enabled: true });
  assert(legacy.includes('#2 · GPT'), 'legacy origin fallback survives in reads');
});

// ═══ G/H · memory authority, boundaries, staleness (production memory command) ═

const scopeA = resolveScope({ kind: 'project', id: 'A' }, 'Grok');
const scopeB = resolveScope({ kind: 'project', id: 'B' }, 'GPT');
const rootA = '/memories/scope/proj:A';
const rootB = '/memories/scope/proj:B';
const chatScope = resolveScope({ kind: 'chat' }, 'You');
const prov = async (projectId: string, leaf: string) => (await listProjectKnowledge(projectId)).find(k => k.path.endsWith(`/${leaf}`))?.prov;

await test('production', 'G memory is Project-scoped by default; Project A cannot read Project B; Core stays readable', async () => {
  assert(!(await runMemoryCommand({ command: 'create', path: '/memories/team-facts.md', file_text: 'CORE-FACT' }, chatScope)).isError, 'core seed');
  assert(!(await runMemoryCommand({ command: 'create', path: `${rootA}/notes.md`, file_text: 'A-SECRET observation' }, scopeA)).isError, 'A write');
  assert(!(await runMemoryCommand({ command: 'create', path: `${rootB}/notes.md`, file_text: 'B-SECRET' }, scopeB)).isError, 'B write');
  const redirected = await runMemoryCommand({ command: 'create', path: '/memories/fresh-idea.md', file_text: 'idea' }, scopeA);
  assert(redirected.text.includes(rootA), `a new path lands in the Project scope: ${redirected.text}`);
  assert((await runMemoryCommand({ command: 'view', path: `${rootB}/notes.md` }, scopeA)).isError, 'A cannot view B');
  assert(!(await runMemoryCommand({ command: 'search', query: 'B-SECRET' }, scopeA)).text.includes(rootB), 'A cannot search B');
  assert(!(await runMemoryCommand({ command: 'view', path: '/memories' }, scopeA)).text.includes('proj:B'), 'A\'s directory listing omits B');
  const core = await runMemoryCommand({ command: 'view', path: '/memories/team-facts.md' }, scopeA);
  assert(!core.isError && core.text.includes('CORE-FACT'), 'Core readable from a Project');
});

await test('production', 'G2 a model cannot self-promote authority; user acceptance changes authority; a model edit demotes it', async () => {
  eq((await prov('A', 'notes.md'))?.authority, 'observation', 'Project writes default to observation');
  const claimed = await runMemoryCommand({ command: 'create', path: `${rootA}/decision.md`, file_text: 'We chose X', authority: 'decision' }, scopeA);
  assert(claimed.text.includes('Only the user can mark'), 'model told it cannot set decision');
  const p1 = await prov('A', 'decision.md');
  eq(p1?.authority, 'proposal', 'stored as a proposal'); eq(p1?.authorityBy, 'model', 'set by the model');
  assert(await setMemoryAuthority(`${rootA}/decision.md`, 'accepted'), 'user action succeeds');
  const p2 = await prov('A', 'decision.md');
  eq(p2?.authority, 'accepted', 'user accepted'); eq(p2?.authorityBy, 'user', 'by the user');
  const edit = await runMemoryCommand({ command: 'str_replace', path: `${rootA}/decision.md`, old_str: 'We chose X', new_str: 'We chose Y' }, scopeA);
  assert(!edit.isError && edit.text.includes('returns it to a proposal'), 'model edit of accepted entry noted');
  eq((await prov('A', 'decision.md'))?.authority, 'proposal', 'model edit demotes to proposal');
});

await test('production', 'G4 conflicting observations coexist rather than overwrite', async () => {
  assert(!(await runMemoryCommand({ command: 'create', path: `${rootA}/claim-b.md`, file_text: 'X is false', authority: 'contested' }, scopeA)).isError, 'contested write');
  eq((await prov('A', 'notes.md'))?.authority, 'observation', 'first observation intact');
  eq((await prov('A', 'claim-b.md'))?.authority, 'contested', 'conflicting entry kept as contested');
});

await test('production', 'G5 (Project chats only) Core writes, deletes and promotion need the user; Chat/Hub/Roundtable scopes unchanged', async () => {
  const w = await runMemoryCommand({ command: 'str_replace', path: '/memories/team-facts.md', old_str: 'CORE-FACT', new_str: 'HIJACK' }, scopeA);
  assert(w.isError && w.text.includes('read-only here'), 'Project model cannot edit Core');
  assert((await runMemoryCommand({ command: 'delete', path: '/memories/team-facts.md' }, scopeA)).isError, 'Project model cannot delete Core');
  assert((await runMemoryCommand({ command: 'delete', path: `${rootB}/notes.md` }, scopeA)).isError, 'Project model cannot delete another Project');
  const before = (await listMemory()).length;
  const promo = await runMemoryCommand({ command: 'promote', path: `${rootA}/notes.md` }, scopeA);
  assert(!promo.isError && !promo.wrote && promo.text.includes('needs the user'), 'promotion becomes a request');
  eq((await listMemory()).length, before, 'nothing copied to Core');
  assert((await prov('A', 'notes.md'))?.promotionRequested, 'request recorded for Project Home');
  const user = await promoteEntryManually(`${rootA}/notes.md`);
  assert(user.ok, `the user path promotes: ${user.text}`);
  eq(scopeA.coreWrites, 'user-only', 'Project scope is user-only');
  eq(chatScope.coreWrites, undefined, 'Chat unchanged');
  eq(resolveScope({ kind: 'roundtable', id: 'r' }, 'x').coreWrites, undefined, 'Roundtable unchanged');
  eq(resolveScope({ kind: 'run', id: 'j', parent: { kind: 'project', id: 'A' } } as MemorySurface, 'x').coreWrites, undefined, 'Hub run unchanged');
});

await test('production', 'H a digest goes STALE when its source hash changes while unrelated digests stay fresh', async () => {
  const hBig = PM.sourceHash(BIG);
  const hNotes = PM.sourceHash(NOTES);
  const dBig = await runMemoryCommand({ command: 'digest', path: `${rootA}/digest-big.md`, file_text: 'summary of big', source_hash: hBig, source_name: 'big.md' }, scopeA);
  assert(!dBig.isError, `digest big: ${dBig.text}`);
  assert(!(await runMemoryCommand({ command: 'digest', path: `${rootA}/digest-notes.md`, file_text: 'summary of notes', source_hash: hNotes, source_name: 'notes.md' }, scopeA)).isError, 'digest notes');
  const fresh = PM.liveSourceHashes(seedProject);
  eq(fresh['big.md'], hBig, 'live hash matches the manifest hash');
  const changed = { ...seedProject, files: seedProject.files.map(f => (f.name === 'big.md' ? { ...f, text: `${BIG}\nedited` } : f)) };
  const scope = resolveScope({ kind: 'project', id: 'A', liveHashes: PM.liveSourceHashes(changed) }, 'Grok');
  const manifest = (await runMemoryCommand({ command: 'manifest' }, scope)).text.split('\n');
  const line = (leaf: string) => manifest.find(l => l.includes(leaf)) ?? '';
  assert(line('digest-big.md').includes('STALE'), `changed source → stale: ${line('digest-big.md')}`);
  assert(line('digest-big.md') && !line('digest-notes.md').includes('STALE'), `unrelated digest stays fresh: ${line('digest-notes.md')}`);
  const unchangedScope = resolveScope({ kind: 'project', id: 'A', liveHashes: fresh }, 'Grok');
  const clean = (await runMemoryCommand({ command: 'manifest' }, unchangedScope)).text.split('\n').filter(l => l.startsWith('- digest-'));
  assert(clean.length === 2 && clean.every(l => !l.includes('STALE')), `no false staleness: ${clean.join(' | ')}`);
});

await test('production', 'Hub hierarchy: a run reads its own tier + parent Project + Core, and nothing else', async () => {
  const run1 = resolveScope({ kind: 'run', id: 'job1', parent: { kind: 'project', id: 'A' }, readAll: true } as MemorySurface, 'Hub');
  const run2 = resolveScope({ kind: 'run', id: 'job2', parent: { kind: 'project', id: 'B' }, readAll: true } as MemorySurface, 'Hub');
  const privateRun = resolveScope({ kind: 'run', id: 'job3', parent: { kind: 'project', id: 'A' }, readAll: false } as MemorySurface, 'Hub');
  assert(!(await runMemoryCommand({ command: 'create', path: '/memories/run/job1/n.md', file_text: 'RUN1' }, run1)).isError, 'run1 writes its tier');
  assert(!(await runMemoryCommand({ command: 'create', path: '/memories/run/job2/n.md', file_text: 'RUN2' }, run2)).isError, 'run2 writes its tier');
  assert(!(await runMemoryCommand({ command: 'create', path: '/memories/run/job3/n.md', file_text: 'RUN3' }, privateRun)).isError, 'private run writes its tier');
  const view = async (s: typeof run1, p: string) => !(await runMemoryCommand({ command: 'view', path: p }, s)).isError;
  assert(await view(run1, '/memories/run/job1/n.md'), 'own run tier');
  assert(await view(run1, `${rootA}/claim-b.md`), 'parent Project scope');
  assert(await view(run1, '/memories/team-facts.md'), 'Core');
  assert(!(await view(run1, `${rootB}/notes.md`)), 'NOT an unrelated Project');
  assert(!(await view(run1, '/memories/run/job2/n.md')), 'NOT an unrelated run');
  assert(!(await runMemoryCommand({ command: 'search', query: 'RUN2' }, run1)).text.includes('job2'), 'search respects the boundary');
  assert(await view(privateRun, '/memories/run/job3/n.md'), 'job-private run reads its own tier');
  assert(!(await view(privateRun, `${rootA}/claim-b.md`)) && !(await view(privateRun, '/memories/team-facts.md')), 'job-private run reads nothing else');
});

// ═══ D/I/J · spend helper, ledger, persistence, artifacts ═════════════════════

await test('production', 'D/#4 ledger rows take projectId + model additively; rows without them still record', async () => {
  await ensureLedgerLoaded();
  recordLedger({ space: 'xai', provider: 'xai', usd: 0.1 });
  recordLedger({ space: 'gpt', provider: 'gpt', usd: 0.5, projectId: 'p-alpha', model: 'gpt-5.5' });
  const rows = getLedger();
  const tagged = rows.find(r => r.usd === 0.5);
  const legacy = rows.find(r => r.usd === 0.1);
  eq(tagged?.projectId, 'p-alpha', 'projectId recorded'); eq(tagged?.model, 'gpt-5.5', 'model recorded');
  assert(legacy && legacy.projectId === undefined, 'a row without the fields is valid');
  eq((src('src/App.tsx').match(/usd: amount, \.\.\.ledgerExtra\(opts\)/g) ?? []).length, 5, '[source] all five App spend writers pass the fields');
  const p = PM.addProjectSpend(PM.addProjectSpend(seedProject, 'gpt', 'gpt-5.5', 0.2), 'gpt', 'gpt-5.5', 0.3);
  near(p.spend!.gpt, 0.5, 'addProjectSpend accumulates'); near(PM.projectSpendTotal(p), 0.5, 'total');
});

await test('store+idb', 'I/J Project Home metadata and artifact references survive reload; legacy chat provider migrates', async () => {
  setProjects(prev => prev.map(p => (p.id === 'p-alpha'
    ? { ...p, objective: 'Ship v6.4', artifacts: PM.addArtifactRef(p, { kind: 'file', ref: 'big.md', title: 'big.md', chatId: legacyChat.id, provider: 'xai', model: 'grok-4' }) }
    : p)));
  await new Promise(r => setTimeout(r, 400));
  const raw = await idbGet(UNIFIED_KEY);
  const reloaded = (JSON.parse(String(raw)) as ChatProject[]).map(PM.normalizeProject).find(p => p.id === 'p-alpha')!;
  eq(reloaded.objective, 'Ship v6.4', 'objective persisted');
  eq(reloaded.artifacts?.[0]?.ref, 'big.md', 'artifact persisted');
  eq(reloaded.chats.find(c => c.title === 'Legacy')?.originProvider, 'gpt', 'legacy provider → originProvider');
  eq(reloaded.chats.find(c => c.title === 'Legacy')?.messages[3]?.provider, 'xai', 'message provenance persisted');
});

await test('production', 'J artifacts are references, not payloads; removing one leaves the asset', () => {
  const list = PM.addArtifactRef(seedProject, { kind: 'file', ref: 'big.md', title: 'big.md' });
  const again = PM.addArtifactRef({ artifacts: list }, { kind: 'file', ref: 'big.md', title: 'big.md' });
  eq(again.length, 1, 'same reference is not duplicated');
  const a = list[0] as unknown as Record<string, unknown>;
  assert(!('text' in a) && !('bytes' in a) && JSON.stringify(a).length < 300, 'no payload stored');
  const removed = PM.removeArtifactRef({ artifacts: list }, list[0].id);
  eq(removed.length, 0, 'reference removed');
  eq(seedProject.files.some(f => f.name === 'big.md'), true, 'the source itself is untouched');
});

// ── report ────────────────────────────────────────────────────────────────────
for (const r of results) {
  console.log(`${r.ok ? 'PASS' : 'FAIL'} [${r.kind}] ${r.name}`);
  if (!r.ok) console.log(`  ${String(r.err).split('\n').slice(0, 6).join('\n  ')}`);
}
const passed = results.filter(r => r.ok).length;
console.log(`v6.4 contracts: ${passed}/${results.length} passed ($0; evidence class labelled per test).`);
process.exit(passed === results.length ? 0 : 1);
