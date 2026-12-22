// v6.8.8.10 session 2, Gate B2 mounted — TIA > Memory > What she learned: "Prune test-era memories". The real TaiMemoryPanel against the
// real launcher memory store (temp folder), loopback only, no model, no clock-dependent text. $0.
// Proves: testEraLine says counting while null, nothing to remove at 0, and otherwise the counts and that own and imported memories are
// not touched; the button data-tai-prune-test-era opens a confirm data-tai-prune-confirm that shows the counts read from
// GET /tai/memory/test-era and changes nothing; Keep them (data-tai-prune-cancel) POSTs nothing; Remove them (data-tai-prune-go) POSTs once and the note says how
// many were removed; a memory Ty wrote, an imported one and a real conversation's memory stay; with nothing to remove Remove them is disabled.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import TestRenderer, { act } from 'react-test-renderer';
import { TaiMemoryPanel, testEraLine } from '../../src/components/TaiMemoryPanel';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setMemoryTransportForTests, memoryList } from '../../src/utils/tai/memory/client';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const text = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(text).join('');
const settle = (ms = 30) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const root = mkdtempSync(join(tmpdir(), 'locai-prune-ui-'));
const tai = createTaiServices({ selfRoot: root, envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : undefined), platform: 'linux' });
const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
const port = (server.address() as { port: number }).port;
const calls: string[] = [];
const toLauncher = ((input: string, init?: RequestInit) => { calls.push(`${init?.method ?? 'GET'} ${String(input).replace(/^\/launcher/, '')}`); return fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init); }) as typeof fetch;
setNativeTransportForTests(toLauncher); setMemoryTransportForTests(toLauncher);
const until = async (f: () => boolean, label: string) => { for (let i = 0; i < 200 && !f(); i++) await settle(25); assert.ok(f(), label); };
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const openTab = async (r: TestRenderer.ReactTestRenderer, label: string) => { await act(async () => { r.root.findAll(n => n.type === 'button' && n.props.role === 'tab' && text(n) === label)[0]!.props.onClick(); }); };
const eraCalls = () => calls.filter(c => /\/tai\/memory\/test-era/.test(c));

try {
  proves({ ...C, id: 'v68810.s2.b2.test_era_line_in_words', sourceRef: 'TaiMemoryPanel.tsx testEraLine' }, () => {
    assert.match(testEraLine(null), /Counting/);
    assert.match(testEraLine({ count: 0, by: { testRun: 0, probe: 0, replayKeep: 0 } }), /nothing to remove/i);
    const line = testEraLine({ count: 4, by: { testRun: 2, probe: 1, replayKeep: 1 } });
    assert.match(line, /4 memories/); assert.match(line, /2 learned in test runs/); assert.match(line, /1 kept by the memory probe/); assert.match(line, /1 kept by a conversation replay/);
    assert.match(line, /Your own and imported memories are not touched/);
    assert.doesNotMatch(testEraLine({ count: 1, by: { testRun: 1, probe: 0, replayKeep: 0 } }), /probe|replay/, 'only the reasons there are');
    assert.match(testEraLine({ count: 1, by: { testRun: 1, probe: 0, replayKeep: 0 } }), /1 memory came/);
  });

  await provesAsync({ ...C, id: 'v68810.s2.b2.prune_test_era_button_counts_then_removes', sourceRef: 'TaiMemoryPanel (data-tai-prune-test-era, -confirm, -go, -cancel) → memory/client memoryTestEraCounts, memoryPruneTestEra → /tai/memory/test-era → createMemoryStore' }, async () => {
    const store = tai.memory() as { put: (m: Record<string, unknown>, o?: Record<string, unknown>) => { memory: { id: string } }; get: (id: string) => { deletedAt?: number | null } };
    const mine = store.put({ text: 'The studio door code is on the whiteboard.', kind: 'fact', source: 'owner', sourceRefs: [] }).memory;
    const imported = store.put({ text: 'The owner mixes in Logic Pro.', kind: 'fact', source: 'imported', sourceRefs: ['browser:memory.md#1'] }, { by: 'import' }).memory;
    const probeA = store.put({ text: 'A probe line about the cobalt drawer in the hall.', kind: 'note', source: 'tai-learned', sourceRefs: ['turn:locai-probe-ui-a'] }, { by: 'tai', turnRef: 'locai-probe-ui-a' }).memory;
    const probeB = store.put({ text: 'A probe line about the amber lamp on the shelf.', kind: 'note', source: 'tai-learned', sourceRefs: ['turn:locai-probe-ui-b'] }, { by: 'tai', turnRef: 'locai-probe-ui-b' }).memory;
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<TaiMemoryPanel />); });
    await until(() => r.root.findAll(n => n.props['data-memory-list']).length > 0, 'panel read');
    await openTab(r, 'Manage & export');
    const button = () => r.root.findAll(n => n.type === 'button' && n.props['data-tai-prune-test-era'])[0]!;
    const confirm = () => r.root.findAll(n => typeof n.type === 'string' && n.props['data-tai-prune-confirm']);
    const click = async (attr: string) => { await act(async () => { r.root.findAll(n => n.type === 'button' && n.props[attr])[0]!.props.onClick(); }); };
    assert.equal(text(button()), 'Count them…'); assert.match(text(r.root.findAll(n => typeof n.type === 'string' && n.props['data-tai-memory-storage'] !== undefined)[0]!), /Prune test-era memories/); assert.equal(confirm().length, 0, 'no confirm until pressed'); assert.equal(eraCalls().length, 0, 'nothing asked before the press');
    await click('data-tai-prune-test-era');
    assert.equal(confirm().length, 1); assert.equal(confirm()[0]!.props.role, 'alertdialog');
    await until(() => /2 memories came from test runs/.test(text(confirm()[0]!)), 'the confirm counts what it would remove');
    assert.match(text(confirm()[0]!), /2 kept by the memory probe/); assert.match(text(confirm()[0]!), /Your own and imported memories are not touched/);
    assert.deepEqual(eraCalls(), ['GET /tai/memory/test-era'], 'the count is a read only');
    assert.equal((await memoryList()).length, 4, 'the count removed nothing');
    await click('data-tai-prune-cancel');
    assert.equal(confirm().length, 0); assert.deepEqual(eraCalls(), ['GET /tai/memory/test-era'], 'Keep them posts nothing'); assert.equal((await memoryList()).length, 4);
    await click('data-tai-prune-test-era'); await until(() => /2 memories came/.test(text(confirm()[0]!)), 'counted again');
    await click('data-tai-prune-go');
    await until(() => /Removed 2 memories left by test runs\./.test(text(r.root.findAll(n => n.props['data-tai-memory'])[0]!)), 'the note says how many were removed');
    assert.equal(eraCalls().filter(c => c.startsWith('POST')).length, 1, 'one POST, one press'); assert.equal(confirm().length, 0, 'the confirm closed');
    const live = (await memoryList()).map(m => m.id);
    for (const gone of [probeA, probeB]) assert.ok(!live.includes(gone.id), 'a probe memory is removed');
    for (const stay of [mine, imported]) assert.ok(live.includes(stay.id) && store.get(stay.id).deletedAt == null, 'what Ty wrote and what was imported stay');
    // nothing left to prune: the confirm says so and Remove them is disabled
    await click('data-tai-prune-test-era');
    await until(() => /nothing to remove/i.test(text(confirm()[0]!)), 'nothing to remove');
    assert.equal(r.root.findAll(n => n.type === 'button' && n.props['data-tai-prune-go'])[0]!.props.disabled, true);
    await act(async () => r.unmount());
  });
} finally { setNativeTransportForTests(null); setMemoryTransportForTests(null); await tai.native.shutdown(); tai.shutdown(); await new Promise<void>(r => server.close(() => r())); }

finishEvidenceSuite('v6.8.8.10 s2 B2 prune test-era memories, mounted');
