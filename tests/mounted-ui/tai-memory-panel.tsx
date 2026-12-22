// v6.8.5 M7 — Test Lab → TAI memory mounted against the real launcher memory store: list, correct, delete, add,
// the TAI learned log and the read-only browser copy with import. Reads once (no polling). $0, loopback only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import TestRenderer, { act } from 'react-test-renderer';
import { TaiMemoryPanel } from '../../src/components/TaiMemoryPanel';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setMemoryTransportForTests, handoverPut, memoryList, learnedLog } from '../../src/utils/tai/memory/client';
import { learnFromTurn } from '../../src/utils/tai/memory/learner';
import { runMemoryCommand, SHARED_MEMORY_FILE, readMemory } from '../../src/utils/memoryTool';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const text = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(text).join('');
const settle = (ms = 30) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : undefined), platform: 'linux' });
const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
const port = (server.address() as { port: number }).port;
let calls = 0;
const toLauncher = ((input: string, init?: RequestInit) => { calls++; return fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init); }) as typeof fetch;
setNativeTransportForTests(toLauncher); setMemoryTransportForTests(toLauncher);
const until = async (f: () => boolean, label: string) => { for (let i = 0; i < 200 && !f(); i++) await settle(25); assert.ok(f(), label); };

try {
  await provesAsync({ claim: ['v685.memory_learned', 'v685.memory_import'], id: 'v685.m7.tai_memory_panel_mounted', evidence: ['production-mount', 'production-callsite', 'production-behavior'], sourceRef: 'TaiMemoryPanel → memory/client → /tai/memory/* → createMemoryStore; importer → memoryTool (IndexedDB, read-only)' }, async () => {
    await learnFromTurn('u1', 'Remember that the drummer is called Sam.');
    await runMemoryCommand({ command: 'create', path: SHARED_MEMORY_FILE, file_text: '- The studio is in Nashville.' }, { by: 'Claude', surface: 'chat' } as never);
    const browserBefore = await readMemory(SHARED_MEMORY_FILE);
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<TaiMemoryPanel />); });
    await until(() => r.root.findAll(n => n.props['data-memory-list']).length === 1, 'panel read');
    const n0 = calls; await settle(250); assert.equal(calls, n0, 'no polling');
    const panel = () => text(r.root.findAll(n => n.props['data-tai-memory'])[0]);
    assert.match(panel(), /drummer is called Sam/);
    const press = async (attr: string) => { await act(async () => { r.root.findAll(n => n.type === 'button' && n.props[attr])[0]!.props.onClick(); }); };
    const row = () => r.root.findAll(n => typeof n.type === 'string' && n.props['data-memory'] && /drummer/.test(text(n)))[0]!;
    await act(async () => { row().findByType('button').props.onClick(); });
    const inspector = () => r.root.findAll(n => typeof n.type === 'string' && n.props['data-tai-memory-inspector'])[0]!;
    assert.match(text(inspector()), /TIA learned it/);
    await press('data-tai-memory-edit');
    await act(async () => { inspector().findByType('textarea').props.onChange({ target: { value: 'Ty said: "the drummer is called Alex"' } }); });
    await press('data-tai-memory-save');
    await until(() => /drummer is called Alex/.test(panel()), 'corrected');
    assert.equal((await learnedLog(5))[0].action, 'corrected');
    await press('data-tai-memory-delete');
    await until(() => !/drummer is called Alex/.test(text(r.root.findAll(n => n.props['data-memory-list'])[0])), 'deleted');
    assert.ok(!(await memoryList()).some(m => /drummer/.test(m.text)));
    // v6.8.8.11 s5 (Gate C3, rule 19): the retired browser copy has no card; its file is still left as it was.
    await act(async () => { r.root.findAll(n => n.type === 'button' && n.props.role === 'tab' && text(n) === 'Manage & export')[0].props.onClick(); });
    assert.doesNotMatch(panel(), /Browser copy/);
    assert.match(panel(), /The memory itself is at /);
    assert.equal(r.root.findAll(n => n.type === 'button' && /Import into TIA memory/.test(text(n))).length, 0, 'no import button');
    assert.equal(await readMemory(SHARED_MEMORY_FILE), browserBefore, 'the browser copy stays as it was');
    await act(async () => r.unmount());
  });
  // v6.8.8.11 Gate Z.0 (rule 19): the card has its own pane and her note is one line under it; its lines open from a pill
  // (opened in v68811-z0-memory-ui.tsx, which has a real page to put the popover on).
  await provesAsync({ claim: ['v685.memory_learned'], id: 'v6883.b.her_note_to_herself_is_under_the_briefing_card', evidence: ['production-mount'], sourceRef: 'TaiMemoryPanel → TaiBriefingCard handover → DetailPill TaiHandoverNote' }, async () => {
    await handoverPut({ schema: 'locai-tai-handover/1', writtenAt: Date.now(), by: 'template', sections: { about: [{ text: 'Mixes in Logic Pro.' }], inProgress: [], lately: [] } });
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<TaiMemoryPanel />); });
    await until(() => r.root.findAll(n => n.props['data-memory-list']).length === 1, 'panel read');
    const host = (p: string) => r.root.findAll(n => typeof n.type === 'string' && n.props[p] !== undefined);
    const card = host('data-tai-briefing');
    assert.equal(card.length, 1, 'one Briefing Card');
    const under = (p: string) => card[0]!.findAll(n => typeof n.type === 'string' && n.props[p] !== undefined);
    assert.equal(under('data-tai-handover-open').length, 1, 'her note is under the Briefing Card');
    assert.equal(under('data-tai-briefing-rewrite').length, 1);
    assert.equal(host('data-tai-handover').length, 0, 'and its list is not stacked under it');
    await act(async () => r.unmount());
  });
} finally { setNativeTransportForTests(null); setMemoryTransportForTests(null); await tai.native.shutdown(); tai.shutdown(); await new Promise<void>(r => server.close(() => r())); }

finishEvidenceSuite('v6.8.5 M7 TAI memory panel, mounted');
