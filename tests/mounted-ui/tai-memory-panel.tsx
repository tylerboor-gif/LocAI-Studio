// v6.8.5 M7 — Test Lab → TAI memory mounted against the real launcher memory store: list, correct, delete, add,
// the TAI learned log and the read-only browser copy with import. Reads once (no polling). $0, loopback only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import TestRenderer, { act } from 'react-test-renderer';
import { TaiMemoryPanel } from '../../src/components/TaiMemoryPanel';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setMemoryTransportForTests, memoryList, learnedLog } from '../../src/utils/tai/memory/client';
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
    assert.match(panel(), /drummer is called Sam/); assert.match(panel(), /TIA learned/); assert.match(panel(), /kept by LocAI on this Mac/);
    const id = r.root.findAll(n => n.props['data-memory'] && /drummer/.test(text(n)))[0].props['data-memory'];
    const row = () => r.root.findAll(n => n.props['data-memory'] === id)[0];
    await act(async () => { row().findAll(n => n.type === 'button' && text(n) === 'Correct')[0].props.onClick(); });
    await act(async () => { row().findByType('textarea').props.onChange({ target: { value: 'Ty said: "the drummer is called Alex"' } }); });
    await act(async () => { row().findAll(n => n.type === 'button' && text(n) === 'Save')[0].props.onClick(); });
    await until(() => /drummer is called Alex/.test(panel()), 'corrected');
    assert.equal((await learnedLog(5))[0].action, 'corrected');
    await act(async () => { row().findAll(n => n.type === 'button' && text(n) === 'Delete')[0].props.onClick(); });
    await until(() => !/drummer is called Alex/.test(text(r.root.findAll(n => n.props['data-memory-list'])[0])), 'deleted');
    assert.ok(!(await memoryList()).some(m => /drummer/.test(m.text)));
    // v6.8.8.3 corrective G2: the browser copy's one-build rollback period is over, so the import is retired: Storage says so and offers no import.
    await act(async () => { r.root.findAll(n => n.type === 'button' && n.props.role === 'tab' && text(n) === 'Storage')[0].props.onClick(); });
    await until(() => r.root.findAll(n => n.props['data-memory-import'] !== undefined).length > 0, 'Storage tab');
    assert.match(text(r.root.findAll(n => n.props['data-memory-import'] !== undefined)[0]!), /Browser copy[\s\S]*Retired/);
    assert.equal(r.root.findAll(n => n.type === 'button' && /Import into TIA memory/.test(text(n))).length, 0, 'no import button');
    assert.equal(await readMemory(SHARED_MEMORY_FILE), browserBefore, 'the browser copy stays as it was');
    await act(async () => r.unmount());
  });
  await provesAsync({ claim: ['v685.memory_learned'], id: 'v6883.b.memory_page_shows_her_note_to_herself_first', evidence: ['production-mount'], sourceRef: 'TaiMemoryPanel (TIA › Memory): TaiHandoverNote is the first block, before the memory list' }, async () => {
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<TaiMemoryPanel />); });
    await until(() => r.root.findAll(n => n.props['data-memory-list']).length === 1, 'panel read');
    const panel = r.root.findAll(n => typeof n.type === 'string' && n.props['data-tai-memory'] !== undefined)[0]!;
    const blocks = panel.children.filter((c): c is TestRenderer.ReactTestInstance => typeof c !== 'string');
    assert.ok(blocks.length >= 2, 'the page has more than one block');
    // v6.8.8.3 corrective G2: the page opens with the KPI strip and the tabs; her note is the first block of the About tab.
    assert.ok(blocks[0]!.findAll(n => n.props['data-tai-memory-kpis'] !== undefined).length > 0, 'the KPI strip is first');
    const firstContent = blocks.find(b => b.findAll(n => n.props['data-tai-memory-kpis'] !== undefined).length === 0 && b.findAll(n => n.props.role === 'radiogroup' || n.props.role === 'tablist').length === 0)!;
    assert.ok(firstContent.findAll(n => n.props['data-tai-handover'] !== undefined).length > 0, 'her note to herself is the first content block');
    assert.equal(firstContent.findAll(n => n.props['data-memory-list'] !== undefined).length, 0, 'and it is not the memory list');
    const index = (pred: (n: TestRenderer.ReactTestInstance) => boolean) => blocks.findIndex(b => pred(b) || b.findAll(pred).length > 0);
    assert.ok(index(n => n.props['data-tai-handover'] !== undefined) < index(n => n.props['data-memory-list'] !== undefined), 'the note comes before the list');
    await act(async () => r.unmount());
  });
} finally { setNativeTransportForTests(null); setMemoryTransportForTests(null); await tai.native.shutdown(); tai.shutdown(); await new Promise<void>(r => server.close(() => r())); }

finishEvidenceSuite('v6.8.5 M7 TAI memory panel, mounted');
