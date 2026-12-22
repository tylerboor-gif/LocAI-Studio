// v6.8.8.10 session 5, Gate 0 mounted: (0.3) an ability card's title line holds the title, its status and one switch; Change folders is an action in the card's
// body and the paid-sight tag sits under the title; (0.4) the vision evidence of a look the paid brain saw says where the picture went; (0.5) a finished run's
// finish line carries each brain's score and its own Export CSV, and a failed run has none. Real: TaiCapabilitiesView, TaiVisionInspect, CheckRunCard. Stand-ins:
// the launcher's consent ledger (the k2 pattern), made-up turns and runs. No provider, no network, no model. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiCapabilitiesView } from '../../src/components/TaiCapabilitiesView';
import { TaiVisionInspect } from '../../src/components/TaiVisionEvidence';
import { CheckRunCard } from '../../src/components/insights/CheckRunCard';
import type { CheckRun } from '../../src/components/insights/useCheckRun';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS, loadCloudPrefs, saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import { newTaiSession, type TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 60) => new Promise(r => setTimeout(r, ms));
const NOW = Date.UTC(2026, 11, 14);

// ── a stand-in launcher: only LocAI's consent ledger ──
type Row = { id: string; kind: 'standing'; armed: boolean; standing?: boolean; canStand: boolean; scopes?: string[] | null; armedAt?: number | null; lastUsedAt?: number | null; expiresAt: null };
const STANDING = ['calendar-read', 'spotlight', 'reminders-read', 'mail-read', 'contacts-read', 'browser-read', 'documents-write'];
let ledger: Record<string, Row> = {};
const reset = (armed: Record<string, Partial<Row>> = {}) => {
  ledger = Object.fromEntries(STANDING.map(id => [id, { id, kind: 'standing', armed: false, canStand: true, expiresAt: null, ...(armed[id] ? { armed: true, standing: true, armedAt: 1_700_000_000_000, ...armed[id] } : {}) } as Row]));
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
setNativeTransportForTests((async (url: string) => {
  const path = String(url).replace(/^\/launcher/, '');
  if (path === '/tai/native/consent') return json({ capabilities: Object.values(ledger), log: [] });
  return json({}, 404);
}) as typeof fetch);
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
setDispatchInputsForTests((): ResolverInputs => ({ asOf: NOW, native: { apps: { senses: { state: 'ready', modules: [
  mod('calendar', { operations: ['upcoming', 'create', 'deleteCreated', 'requestAccess'], permission: { calendar: 'granted' } }), mod('spotlight', { operations: ['search'] }),
  mod('reminders', { operations: ['read', 'lists', 'requestAccess'], permission: { reminders: 'granted' } }), mod('contacts', { operations: ['search', 'contact', 'requestAccess'], permission: { contacts: 'granted' } }),
  mod('mail', { operations: ['read', 'message', 'accounts'] }), mod('shortcuts', { operations: ['list', 'run'] }), mod('imageSource', { operations: ['look'] }), mod('language', { operations: ['analyze'] }) ] } } } as never,
  consent: { capabilities: Object.values(ledger) } as never, shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(), reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': true, 'TAI ChatGPT': false }, navigator: true }));

const mount = async (node: React.ReactNode, ms = 120) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await settle(ms); }); await act(async () => { await settle(ms); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};

await provesAsync({ ...C, id: 'v68810.s5.g0.ui.ability_card_title_line_holds_title_status_and_one_switch', sourceRef: 'TaiCapabilitiesView.tsx TaiCapabilityRow (title, tagline, actions)' }, async () => {
  resetShortcutPrefsForTests(); resetDispatcherForTests(); saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS }); reset({ spotlight: { scopes: ['/fixture/one'] } });
  const m = await mount(<TaiCapabilitiesView />);
  try {
    const find = m.host.querySelector('[data-tai-capability="sense.spotlight.search"]') as HTMLElement;
    assert.ok(find, 'the Find files card is there');
    const head = find.querySelector('.ui-card-head')!;
    assert.ok(head.querySelector('[role="switch"]'), 'its one switch is on the title line');
    assert.equal(head.querySelectorAll('[role="switch"]').length, 1);
    assert.equal(head.querySelectorAll('[data-tai-ability-status]').length, 1, 'with its status');
    const change = find.querySelector('[data-tai-folders-change]');
    assert.ok(change, 'on with a folder: Change folders is there');
    assert.equal(head.querySelector('[data-tai-folders-change]'), null, 'and not in the title line');
    assert.ok(change!.closest('[data-tai-capability-actions]'), 'it is an action in the card\'s body');
    assert.ok(!head.contains(change), 'the body is outside the head');
    // a card with the paid-sight tag shows it under the title, inside the title element
    const cal = m.host.querySelector('[data-tai-capability="sense.calendar.read"]') as HTMLElement;
    const tag = cal.querySelector('[data-tai-capability-tagline]');
    assert.ok(tag, 'the calendar card has a tagline'); assert.ok(tag!.closest('.tai-capability-title'), 'inside the title'); assert.ok(tag!.querySelector('[data-tai-paid-sight-tag]') ?? tag!.textContent, 'carrying the paid-sight tag');
    assert.match(tag!.textContent ?? '', /Paid brain/);
    assert.equal(cal.querySelector('[data-tai-folders-change]'), null, 'a card with no folders has no Change folders');
    // off: the action is gone
  } finally { await m.unmount(); }
  reset({}); resetDispatcherForTests();
  const off = await mount(<TaiCapabilitiesView />);
  try { assert.equal(off.host.querySelector('[data-tai-folders-change]'), null, 'Find files off: no Change folders'); } finally { await off.unmount(); }
});

await provesAsync({ ...C, id: 'v68810.s5.g0.ui.vision_inspect_of_a_paid_look_says_where_the_pixels_went', sourceRef: 'TaiVisionEvidence.tsx TaiVisionInspect, visionDestination' }, async () => {
  const base = newTaiSession({ sessionId: 'sv', mode: 'apple-intelligence' as never, at: NOW });
  const turn = (route: Record<string, unknown>, paid: boolean) => ({ role: 'assistant', responseId: 'r1', route, updatedAt: NOW, status: 'final', text: 'A red mug.',
    generationReceipt: { modelId: 'claude-sonnet-5-5', runtime: 'provider', runtimeVersion: 'anthropic', configSha256: 'c'.repeat(64), contextTokens: 0, requestId: 'q1', image: { source: 'camera', outcome: 'completed', subject: 'camera', capturedAt: NOW, format: 'jpeg', bytes: 1111, discarded: true, retainRequested: false }, ...(paid ? { paid: { provider: 'anthropic', model: 'claude-sonnet-5-5', inputTokens: 1, outputTokens: 1, costUsd: 0.01, image: { mimeType: 'image/jpeg', bytes: 20480, width: 1280, height: 720 } } } : {}) } });
  const sess = (t: unknown) => ({ ...base, turns: [{ role: 'user', turnId: 'u1', text: 'What am I holding?', status: 'final' }, t] }) as unknown as TaiSessionV1;
  const paid = await mount(<TaiVisionInspect session={sess(turn({ pictureBy: 'paid' }, true))} responseId="r1" onClose={() => undefined} />);
  try {
    const where = document.querySelector('[data-tai-vision-where="paid"]');
    assert.ok(where, 'the evidence says the picture went to the paid brain');
    assert.match(where!.textContent ?? '', /Claude Sonnet 5\.5/); assert.doesNotMatch(document.body.textContent ?? '', /On this Mac only/); assert.doesNotMatch(document.body.textContent ?? '', /Pixels were never sent/);
    const input = document.querySelector('[data-tai-vision-input="paid"]')!;
    assert.ok(input); assert.match(input.textContent ?? '', /1280×720 px/); assert.doesNotMatch(input.textContent ?? '', /Unknown×Unknown/);
    assert.equal(document.querySelector('[data-tai-vision-destination]')?.getAttribute('data-tai-vision-destination'), 'paid');
  } finally { await paid.unmount(); }
  const mac = await mount(<TaiVisionInspect session={sess(turn({ pictureBy: 'qwen' }, false))} responseId="r1" onClose={() => undefined} />);
  try {
    assert.match(document.querySelector('[data-tai-vision-where="mac"]')?.textContent ?? '', /On this Mac only/); assert.equal(document.querySelector('[data-tai-vision-input="paid"]'), null);
  } finally { await mac.unmount(); }
});

await provesAsync({ ...C, id: 'v68810.s5.g0.ui.finished_run_shows_its_score_and_export_failed_run_has_none', sourceRef: 'CheckRunCard.tsx finish line (runDoneWords, exportOf)' }, async () => {
  const runs = [
    { check: 'checkup', brainId: 'local:gemma4-e4b', name: 'Gemma', at: NOW, state: 'done', checkup: { runId: 'run-g', results: [{ passed: 40, samples: 50 }, { passed: 41, samples: 42 }] } },
    { check: 'checkup', brainId: 'local:qwen3.5-4b', name: 'Qwen', at: NOW, state: 'failed', checkup: { runId: 'run-q', results: [{ passed: 1, samples: 2 }] } },
  ];
  const run = { runs, lastCheckup: null, list: null, failed: null, running: false, options: [], check: 'checkup', line: '', setCheck: () => undefined, setPicked: () => undefined, start: () => undefined, stop: () => undefined, all: { id: 'all' } } as unknown as CheckRun;
  const m = await mount(<CheckRunCard run={run} />, 30);
  try {
    const g = m.host.querySelector('[data-ins-check-done-brain="local:gemma4-e4b"]')!;
    assert.ok(g, 'one finish line per brain'); assert.match(g.textContent ?? '', /Gemma: finished · 81 \/ 92 passed/);
    const ex = g.querySelector('[data-ins-check-export="local:gemma4-e4b"]');
    assert.ok(ex, 'a finished run has its Export CSV'); assert.equal(ex!.textContent, 'Export CSV'); assert.match(ex!.getAttribute('aria-label') ?? '', /Gemma/);
    const q = m.host.querySelector('[data-ins-check-done-brain="local:qwen3.5-4b"]')!;
    assert.match(q.textContent ?? '', /^Qwen: failed/); assert.equal(q.querySelector('[data-ins-check-export]'), null, 'a failed run has no export');
    assert.equal(m.host.querySelectorAll('[data-ins-check-export]').length, 1);
  } finally { await m.unmount(); }
});

finishEvidenceSuite('v68810-s5-gate-0-ui');
