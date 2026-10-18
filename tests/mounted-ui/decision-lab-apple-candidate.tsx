// v6.8.5 Gate C — Decision Lab with Apple Intelligence as the Governor candidate shows Apple's own readiness and limits,
// not Qwen's (loop C: Qwen's readiness card and its 90 s deadline appeared while Apple was selected, and the owner
// deferred the audition because of it). Selecting Qwen still shows Qwen's. Lab store and stubbed launcher only. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { DecisionLab } from '../../src/pages/DecisionLab';
import { BannerSlot } from '../../src/components/TipsSlot';
import { resetLabProjectionForTests, loadLab } from '../../src/utils/governor/store';
import { APPLE, QWEN } from '../../src/utils/governor/protocol';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { createServer } from 'node:http';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { governorContext } from '../support/governorFixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

type N = TestRenderer.ReactTestInstance;
const text = (n: N | string): string => (typeof n === 'string' ? n : n.children.map(text).join(''));
const settle = (ms = 40) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => String(input).startsWith('http://127.0.0.1') ? realFetch(input, init) : String(input).includes('/tai/local/status') ? json({ state: 'stopped' }) : json({})) as typeof fetch;
// The real launcher routes with the fixture LocAI Senses (Apple model twin).
const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : undefined), platform: 'linux' });
const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const out = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, out, res))) out(404, {}); });
await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
const port = (server.address() as { port: number }).port;
setNativeTransportForTests(((input: string, init?: RequestInit) => fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch);

try {
  await provesAsync({ claim: ['v685.apple_governor'], id: 'v685.gate_c.decision_lab_shows_the_selected_candidates_readiness', evidence: ['production-mount', 'production-behavior'], sourceRef: 'DecisionLab Candidate select → AppleGovernorReadinessCard (appleModel.availability) | QwenReadinessCard' }, async () => {
    resetLabProjectionForTests(); await loadLab(true);
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<><BannerSlot /><DecisionLab active apiKey="fixture-only" context={governorContext} /></>); }); await settle();
    const select = () => r.root.findAll(n => n.type === 'select' && n.props['aria-label'] === 'Candidate')[0];
    const card = (label: string) => r.root.findAll(n => n.type === 'section' && n.props['aria-label'] === label);
    assert.ok(select().findAll(n => n.type === 'option' && n.props.value === APPLE.id).length, 'Apple is an active candidate');
    await act(async () => { select().props.onChange({ target: { value: APPLE.id } }); }); await settle();
    assert.equal(card('Apple Intelligence local Governor readiness').length, 1, "Apple's own readiness");
    assert.equal(card('Qwen local Governor readiness').length, 0, "no Qwen readiness while Apple is selected");
    const apple = text(card('Apple Intelligence local Governor readiness')[0]);
    for (let i = 0; i < 100 && /Checking…/.test(text(card('Apple Intelligence local Governor readiness')[0])); i++) await settle(50);
    const appleNow = text(card('Apple Intelligence local Governor readiness')[0]); assert.match(appleNow, /Available · macOS /, appleNow); assert.match(apple, /nothing to start or stop/); assert.doesNotMatch(apple, /Qwen|90 s|Start Qwen/);
    await act(async () => { select().props.onChange({ target: { value: QWEN.id } }); }); await settle();
    assert.equal(card('Qwen local Governor readiness').length, 1, "Qwen's readiness when Qwen is selected");
    assert.equal(card('Apple Intelligence local Governor readiness').length, 0);
    await act(async () => r.unmount());
  });
} finally { setNativeTransportForTests(null); globalThis.fetch = realFetch; await tai.native.shutdown(); tai.shutdown(); await new Promise<void>(r => server.close(() => r())); }

finishEvidenceSuite('v6.8.5 Gate C Decision Lab: the selected candidate\'s readiness');
