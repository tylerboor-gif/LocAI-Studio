// v6.8.5 M1 — the Test Lab "TAI native" rail mounted against the real launcher routes and fixture broker:
// stall badge from a real stall record, native app status, and Loop A acceptance checks run end to end
// with an owner answer and an exported report. $0.
// Grid modernization (2026-11-17): v6.8.7.2 (bdd881f8, D9 "TAI Diagnostics retired") removed the TaiNativeRail wrapper
// and moved its panels to Insights › Health, so this file no longer built. It now mounts the same production panels
// directly. The wrapper's own promise ("nothing is read from the launcher until a section is opened") belongs to
// Insights › Health today and is checked there (tests/mounted-ui/v6872-insights-health.tsx: "hidden: nothing is read
// at all", "acceptance checks are not mounted until opened").
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import TestRenderer, { act } from 'react-test-renderer';
import { AcceptancePanel, NativeAppsPanel, StallBadge, StallPanel } from '../../src/components/TaiNativeRail';
import { ingestStallEntries, resetStallsForTests } from '../../src/utils/perf/stallMonitor';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const text = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(text).join('');
const settle = (ms = 30) => act(async () => { await new Promise(r => setTimeout(r, ms)); });

await provesAsync({ claim: ['v685.test_lab_native_rail', 'v685.acceptance_report', 'v685.stall_monitor'], id: 'v685.m1.test_lab_native_rail_mounted', evidence: ['production-mount', 'production-callsite', 'production-behavior'], sourceRef: 'TaiNativeRail → nativeClient → launcher /tai/native/* → supervisor → fixture broker; stallMonitor badge; acceptance loop A' }, async () => {
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : undefined), platform: 'linux' });
  const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port;
  setNativeTransportForTests(((input: string, init?: RequestInit) => fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch);
  resetStallsForTests();
  let r!: TestRenderer.ReactTestRenderer;
  try {
    await act(async () => { r = TestRenderer.create(<div><StallBadge /><StallPanel /><NativeAppsPanel /><AcceptancePanel /></div>); });
    await settle(100);
    assert.ok(r.root.findAll(n => n.props['data-stall-panel']).length === 1);
    assert.equal(r.root.findAll(n => n.props['data-stall-badge']).length, 0, 'no badge before a stall');
    await act(async () => { ingestStallEntries([{ entryType: 'long-animation-frame', startTime: 1, duration: 320, scripts: [{ invoker: 'click', sourceFunctionName: 'heavy', sourceURL: 'x/app.js', duration: 300 }] }], 0); await new Promise(res => setTimeout(res, 10)); });
    const badge = r.root.findAll(n => n.props['data-stall-badge'])[0]; assert.ok(badge); assert.match(text(badge), /Stall 320 ms/);
    assert.match(text(r.root.findAll(n => n.props['data-stall-panel'])[0]), /click → heavy @ app\.js/);
    assert.match(text(r.root.findAll(n => n.props['data-native-apps'])[0]), /LocAI Voice.*Not running/s);
    const loopSelect = () => r.root.findAll(n => n.type === 'button' && /^Mac loop: /.test(String(n.props['aria-label'])))[0];
    assert.match(String(loopSelect().props['aria-label']), /Mac loop: C — senses/, 'the panel opens on the current Mac loop');
    await act(async () => { loopSelect().props.onClick(); });
    await act(async () => { r.root.findAll(n => n.type === 'li' && n.props.role === 'option' && n.props['data-value'] === 'A')[0].props.onClick(); });
    const runAll = r.root.findAll(n => n.type === 'button' && text(n) === "Run this loop's checks")[0];
    await act(async () => { runAll.props.onClick(); });
    for (let i = 0; i < 200 && (r.root.findAll(n => n.type === 'button' && text(n) === 'Running…').length || !r.root.findAll(n => n.props['data-check'] === 'stall-monitor')[0].props.className); i++) await settle(50);
    const check = (id: string) => r.root.findAll(n => n.props['data-check'] === id)[0];
    assert.match(String(check('broker-supervision').props.className), /is-pass/, text(check('broker-supervision')));
    assert.match(String(check('stall-monitor').props.className), /is-pass/);
    assert.match(String(check('voice-speak').props.className), /is-needs-owner/);
    const yes = check('voice-speak').findAll(n => n.type === 'button' && text(n) === 'Yes')[0];
    await act(async () => { yes.props.onClick(); });
    assert.match(String(check('voice-speak').props.className), /is-pass/, 'the owner answer records the result');
    const downloads = (globalThis as unknown as { __v64downloads: string[] }).__v64downloads; const before = downloads.length;
    const exp = r.root.findAll(n => n.type === 'button' && text(n) === 'Export report')[0];
    await act(async () => { exp.props.onClick(); });
    for (let i = 0; i < 100 && downloads.length === before; i++) await settle(20);
    assert.match(downloads[before] ?? '', /^locai-native-acceptance-\d{4}-\d{2}-\d{2}\.json$/);
    const refresh = r.root.findAll(n => n.type === 'button' && text(n) === 'Refresh')[0];
    await act(async () => { refresh.props.onClick(); });
    await settle(100);
    assert.match(text(r.root.findAll(n => n.props['data-native-apps'])[0]), /LocAI Senses.*Running/s, 'Refresh reads the current state');
  } finally {
    await act(async () => r?.unmount());
    setNativeTransportForTests(null); resetStallsForTests(); await tai.native.shutdown(); await new Promise<void>(res => server.close(() => res()));
  }
});

finishEvidenceSuite('v6.8.5 M1 Test Lab native rail mounted against the fixture broker');
