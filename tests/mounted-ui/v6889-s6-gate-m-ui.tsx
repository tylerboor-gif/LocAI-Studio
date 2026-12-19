// v6.8.8.9 session 6, Gate M1b, mounted: a play entry that ended "uncertain" and was closed later with the player's real outcome shows that outcome,
// not "Its check was due, and no outcome was recorded within two minutes." / "Uncertain". The real TaiActivityLedger against the real activity store
// (scripts/tai-store/activity.mjs through the local launcher services). No model, no network, no clock read. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createServer } from 'node:http';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { TaiActivityLedger } from '../../src/components/TaiActivityLedger';
import { setActivityTransportForTests, activityAppend, activityEvent, activityList, activityDelete, type ActivityEntryInput } from '../../src/utils/tai/activity/client';
import { resetPendingActivityForTests } from '../../src/utils/tai/capabilities/pendingActivity';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const host = document.createElement('div'); document.body.appendChild(host);
const root = createRoot(host);
const q = (sel: string, within: ParentNode = host) => within.querySelector(sel) as HTMLElement | null;
const qa = (sel: string, within: ParentNode = host) => Array.from(within.querySelectorAll(sel)) as HTMLElement[];
const settle = (ms = 60) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const click = async (el: Element | null | undefined) => { assert.ok(el, 'something to click'); await act(async () => { (el as HTMLElement).click(); }); await settle(); };

const realFetch = globalThis.fetch;
const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_SPEECH_FIXTURE: '1' } as Record<string, string>)[k] });
const server = createServer(async (req, res) => {
  const json = (code: number, body: unknown) => { if (!res.headersSent) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); } res.end(JSON.stringify(body)); };
  if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {});
});
await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
const port = (server.address() as { port: number }).port;
setActivityTransportForTests(((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch);
globalThis.fetch = (async () => { throw new Error('No provider or network call'); }) as typeof fetch;

const MIN = 60_000;
const base = (o: Partial<ActivityEntryInput> & { createdAt?: number }): ActivityEntryInput => ({ id: `act-${Math.random().toString(36).slice(2, 10)}`, capabilityId: 'minutes.notes-send', title: 'Save to Apple Notes', method: 'shortcut', effect: 'create', status: 'ran', reason: 'ran',
  why: { turnId: 'turn-1', sessionId: 's', paraphrase: 'Save “Smoke” to Notes', requestedBy: 'owner-intent' }, where: { app: 'senses', shortcut: 'TAI Save to Notes', module: 'shortcuts' }, approval: { policy: 'free', by: 'policy', at: Date.now(), what: 'text' },
  inputs: 'text', verification: { spec: 'notes.read · text-match', channel: 'independent' }, duplicateKey: null, undo: null, evidence: null, money: null, globalLedgerRefs: [], ...o } as ActivityEntryInput);
const wipeActivity = async () => { const all = await activityList({ limit: 500 }); if (all.length) await activityDelete(all.map(e => e.id)); resetPendingActivityForTests(); };
const showLedger = async () => { await act(async () => root.render(<TaiActivityLedger />)); await settle(120); };
const openDays = async () => { for (const b of qa('.tai-activity-rows > [data-tai-activity-day][data-open="false"] .tai-activity-dayline')) await click(b); };   // s9 Gate C (C4, rule 19): the days sit in .tai-activity-rows
const badge = (id: string) => q(`[data-tai-activity-entry="${id}"] [data-tai-activity-outcome]`);

try {
  await provesAsync({ claim: undefined as never, id: 'v6889.s6.m1b.a_play_closed_after_its_turn_shows_its_real_outcome_not_its_check_was_due', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiActivityLedger.outcomeKey, outcomeReasonOf ← activity.mjs fold (an uncertain entry with a verification event)' }, async () => {
    await wipeActivity();
    const old = Date.now() - 10 * MIN;   // well past the two minutes a check is awaited
    const open = await activityAppend(base({ title: 'Play in Music (still open)', status: 'uncertain', reason: 'The turn was stopped while it ran.', createdAt: old, id: 'act-m-open', verification: { spec: null, channel: null } }));
    const ok = await activityAppend(base({ title: 'Play in Music (it did start)', status: 'uncertain', reason: 'The turn was stopped while it ran.', createdAt: old - 1000, id: 'act-m-ok', verification: { spec: null, channel: null } }));
    const bad = await activityAppend(base({ title: 'Play in Music (it did not start)', status: 'uncertain', reason: 'The turn was stopped while it ran.', createdAt: old - 2000, id: 'act-m-bad', verification: { spec: null, channel: null } }));
    await activityEvent(ok.id, 'verification', { outcome: 'verified', reason: 'Music was playing it when LocAI read the player afterwards.', basis: 'deterministic' });
    await activityEvent(bad.id, 'verification', { outcome: 'failed', reason: 'Music was stopped when LocAI read the player afterwards: it did not start.', basis: 'deterministic' });
    await showLedger(); await openDays();
    assert.equal(badge(ok.id)!.textContent, 'Verified', 'closed with its real outcome');
    assert.equal(badge(bad.id)!.textContent, 'Failed');
    assert.notEqual(badge(open.id)!.dataset.taiActivityOutcome, 'verified', 'an entry nobody closed is not shown as verified');
    assert.equal(q('[data-tai-activity-needs]')!.dataset.taiActivityNeeds, '1', 'only the entry nobody closed needs a look');
    const hint = q('[data-tai-activity-needs]')!.textContent ?? '';
    assert.ok(!/Play in Music \(it did start\)|Play in Music \(it did not start\)/.test(hint), 'the closed ones are not named under "needs a look"');
    assert.ok(/Play in Music \(still open\)/.test(hint), 'the one nobody closed is the one named');
    await act(async () => root.render(<></>)); await wipeActivity();
  });
} finally {
  await act(async () => root.render(<></>));
  await new Promise<void>(r => server.close(() => r()));
}
finishEvidenceSuite('v6889-s6-gate-m-ui');
