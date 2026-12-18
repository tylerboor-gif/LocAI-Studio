// v6.8.7.2 D7 — the Turns tab, mounted for real: the log, its filters, the inspector, rating, "Add to test set", and
// "Data on this Mac". Behaviour Ty can see and do; the launcher is a stub fetch and nothing leaves this process.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { InsightsTurns } from '../../src/components/insights/InsightsTurns';
import { whoLabel } from '../../src/components/insights/turnsView';
import type { InsightsTabProps } from '../../src/components/insights/types';
import { setTelemetryTransportForTests } from '../../src/utils/tai/telemetry/client';
import { setOwnerSetTransportForTests } from '../../src/utils/tai/insights/ownerSet';
import { recordModelSaw, useMemoryModelSawForTests } from '../../src/utils/knowing/modelSaw';
import { saveTaiTranscript } from '../../src/utils/tai/transcriptStore';
import { newTaiSession, reduceTaiSession, hybridSeat, setHybridSeat } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node, HTMLTextAreaElement: domWindow.HTMLTextAreaElement });
const C = { claim: 'v6872.d7_turns', evidence: 'production-mount' as const };
const settle = () => new Promise(r => setTimeout(r, 25));

const T0 = Date.now() - 3600_000;
const turn = (id: string, o: Record<string, unknown>) => ({ schema: 'locai-tai-turn/1', turnId: id, sessionId: 's1', mode: 'qwen-apple', at: T0, fingerprintId: null, stages: {}, route: null, answeredBy: 'apple', assists: [], apple: null, qwen: null,
  outcome: { reaskedWithin30s: false, ownerCorrection: false, ownerRating: null, cancelledByBargeIn: false, delivery: 'spoken', endedBy: null }, resources: null, text: { prompt: 'x', response: 'y' }, ...o });
const FAST = turn('t-fast', { at: T0 + 1000, answeredBy: 'apple', stages: { speechEnd: T0, transcriptFinal: T0 + 200, routeStart: T0 + 210, routeEnd: T0 + 260, firstAudioOut: T0 + 900, turnEnd: T0 + 2500 },
  route: { answeredBy: 'apple', tier: 'rules', intent: 'quick-fact' }, text: { prompt: 'What is the capital of France?', response: 'Paris.' } });
const SLOW = turn('t-slow', { at: T0 + 2000, answeredBy: 'qwen', stages: { speechEnd: T0 + 5000, transcriptFinal: T0 + 5300, routeStart: T0 + 5310, routeEnd: T0 + 5400, brainFirstToken: T0 + 9300, turnEnd: T0 + 14000 },
  route: { answeredBy: 'qwen', deepBrain: 'qwen', tier: 'apple-model', intent: 'writing-help', contextManifest: { route: 'qwen', windowTokens: 16384, windowBasis: 'configured', counting: 'estimate', outputReserve: 2458, fixedTokens: 900, totalTokens: 3100, overBudget: false,
    slices: { task: { tokens: 0, budget: 1310 }, passages: { tokens: 0, budget: 7372 }, memory: { tokens: 120, budget: 1310 }, history: { tokens: 700, budget: 2458 }, message: { tokens: 40 } },
    supplied: [{ id: 'm1', kind: 'memory', tokens: 120 }], omitted: [{ id: 'turn-3', kind: 'turn', reason: 'history-budget' }], truncated: [] } },
  text: { prompt: 'Help me write a thank-you note to my neighbour', response: 'Dear neighbour, thank you…' } });
const WEB = turn('t-web', { at: T0 + 3000, answeredBy: 'qwen', stages: { transcriptFinal: T0 + 8000, routeEnd: T0 + 8100, brainFirstToken: T0 + 8900, turnEnd: T0 + 11000 },
  route: { answeredBy: 'none', tier: 'rules', needsFreshInformation: true, contextManifest: { route: 'apple', windowTokens: 4096, windowBasis: 'runtime-reported', counting: 'exact', outputReserve: 614, fixedTokens: 200, totalTokens: 1500, overBudget: false,
    slices: { task: { tokens: 0, budget: 300 }, passages: { tokens: 900, budget: 1800 }, memory: { tokens: 0, budget: 300 }, history: { tokens: 0, budget: 600 }, message: { tokens: 20 } },
    supplied: [{ id: 'W1', kind: 'web-passage', tokens: 900 }], omitted: [], truncated: [] } },
  outcome: { reaskedWithin30s: true, ownerCorrection: false, ownerRating: 4, cancelledByBargeIn: false, delivery: 'spoken', endedBy: null },
  text: { prompt: 'Who won the match last night?', response: 'The home side won 2-1.\n\nSources: [W1] Match report — https://news.example/match (fetched 09:41).' } });
const TURNS = [WEB, SLOW, FAST];

interface Calls { posts: Array<{ url: string; body: any }>; sets: any[]; confirmAsked: number; gets: string[] }
function stub(over: { turnsError?: boolean; turns?: unknown[] } = {}) {
  const calls: Calls = { posts: [], sets: [], confirmAsked: 0, gets: [] };
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
  const f = (async (input: any, init?: any) => {
    const url = String(input), method = init?.method ?? 'GET', body = init?.body ? JSON.parse(init.body) : null;
    if (method === 'POST') calls.posts.push({ url, body }); else calls.gets.push(url);
    if (url.includes('/tai/evals/owner-set')) { calls.sets.push(body); return json({ added: true, count: 7 }); }
    if (url.includes('/telemetry/turns') && method === 'GET') return over.turnsError ? json({ error: 'LocAI is not answering.' }, 503) : json({ turns: over.turns ?? TURNS });
    if (url.includes('/telemetry/turns')) return json({ stored: body.records.length });
    if (url.includes('/telemetry/summary')) return json({ window: 3, generatedAt: Date.now(), shareAnsweredByApple: 0.4, shareAssisted: 0.2, medianRouteMs: 120,
      medianFirstWordMsByMode: { 'qwen-apple': { medianMs: 900, n: 2 }, 'qwen-local': { medianMs: 4200, n: 3 } }, reaskRateByAnswerer: { apple: { rate: 0, n: 1 }, qwen: { rate: 0.5, n: 2 } },
      estimatedQwenTimeSaved: { label: 'estimate', perTurnMs: 3300, totalMs: 6600, controlMedianMs: 4200, appleMedianMs: 900, controlN: 3, appleN: 2, basis: 'x' } });
    if (url.includes('/telemetry/retention')) return method === 'POST' ? json({ days: body.days }) : json({ days: 90 });
    if (url.includes('/telemetry/clear')) return json({ cleared: body.kind });
    return json({ error: 'unexpected' }, 404);
  }) as typeof fetch;
  return { f, calls };
}

const props = (o: Partial<InsightsTabProps> = {}): InsightsTabProps => ({ summary: null, error: null, reload: () => undefined, model: 'both', range: '7d', visible: true, open: () => undefined, ...o });
async function mount(p: InsightsTabProps) {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(<InsightsTurns {...p} />); await settle(); await settle(); });
  return { host, root, rerender: async (q: InsightsTabProps) => { await act(async () => { root.render(<InsightsTurns {...q} />); await settle(); }); }, done: async () => { await act(async () => root.unmount()); host.remove(); } };
}
const click = async (el: Element | null) => { assert.ok(el, 'element to click'); await act(async () => { el!.dispatchEvent(new domWindow.Event('click', { bubbles: true })); await settle(); }); };
const key = async (el: Element | null, k: string) => { assert.ok(el); await act(async () => { const ev = new domWindow.Event('keydown', { bubbles: true }); Object.defineProperty(ev, 'key', { value: k }); el!.dispatchEvent(ev); await settle(); }); };
// This jsdom has no `oninput`, so React's text-input events are not wired; call the field's own change handler, as a keystroke would.
const typeInto = async (el: Element | null, text: string) => { assert.ok(el); const k = Object.keys(el!).find(x => x.startsWith('__reactProps$'))!; await act(async () => { (el as any)[k].onChange({ target: { value: text } }); await settle(); }); };
const rowIds = (h: Element) => [...h.querySelectorAll('tbody tr')].map(r => r.getAttribute('data-turn'));
const pickOption = async (host: Element, label: string, option: string) => {
  const btn = [...host.querySelectorAll('.ui-select-button')].find(b => (b.getAttribute('aria-label') ?? '').startsWith(`${label}:`));
  await click(btn ?? null);
  await click([...host.querySelectorAll('[role="option"]')].find(o => o.textContent?.startsWith(option)) ?? null);
};
const textOf = (el: Element | null) => el?.textContent ?? '';

useMemoryModelSawForTests(true);
Object.defineProperty(domWindow, 'confirm', { value: () => { throw new Error('the browser confirm() must not be used'); }, configurable: true });

await provesAsync({ ...C, id: 'v6872.d7.log_and_summary', sourceRef: 'src/components/insights/InsightsTurns.tsx' }, async () => {
  const { f, calls } = stub(); setTelemetryTransportForTests(f); setOwnerSetTransportForTests(f);
  // v6.8.8.4 A5: the hybrid's mode label follows the Deep brain setting (pinned to Qwen here; the private cloud's label is in v6884-a5-no-qwen.ts).
  const seatWas = hybridSeat(); setHybridSeat(() => 'qwen');
  const m = await mount(props());
  try {
    assert.deepEqual(rowIds(m.host), ['t-web', 't-slow', 't-fast'], 'every stored turn, newest first');
    const fast = m.host.querySelector('[data-turn="t-fast"]')!, slow = m.host.querySelector('[data-turn="t-slow"]')!, web = m.host.querySelector('[data-turn="t-web"]')!;
    assert.match(textOf(fast), /What is the capital of France\?/); assert.match(textOf(fast), /Apple/); assert.match(textOf(fast), /Rules/); assert.match(textOf(fast), /0\.7 s/); assert.match(textOf(fast), /Good/); assert.match(textOf(fast), /Not rated/);
    // v6.8.8.4 B3: a hybrid deep turn with no recorded seat names no brain (production's deep seat always records one).
    assert.equal(whoLabel({ ...SLOW, route: { ...SLOW.route, deepBrain: undefined } } as never), 'Deep brain (not recorded)');
    assert.equal(whoLabel(SLOW as never), 'Qwen');
    assert.match(textOf(slow), /Qwen/); assert.match(textOf(slow), /Apple's decision/); assert.match(textOf(slow), /4\.0 s/); assert.match(textOf(slow), /Struggling/);
    assert.match(textOf(web), /Looked up on the web/); assert.match(textOf(web), /4 of 5/);
    const sum = textOf(m.host.querySelector('[data-turns-summary]'));
    assert.match(sum, /Answered by Apple/); assert.match(sum, /40%/); assert.match(sum, /Apple 0% · .+ 50%/);   // the deep seat's re-ask rate (its label is an aggregate key with no seat: see InsightsTurns.tsx:105)
    assert.match(sum, /An estimate, not a measurement/); assert.match(sum, /About 3\.3 s per Apple answer/);
    const lines = [...m.host.querySelectorAll('[data-ins-metric="first-words"]')];
    assert.equal(lines.length, 2, 'median first words by mode, each with a verdict');
    assert.ok(lines.some(l => l.getAttribute('data-ins-verdict') === 'Good' && /Qwen with Apple's help/.test(textOf(l))));
    assert.ok(lines.some(l => l.getAttribute('data-ins-verdict') === 'Struggling' && /Qwen on its own/.test(textOf(l))));
    assert.ok(calls.gets.some(u => u.includes('/telemetry/turns')) && calls.gets.some(u => u.includes('/telemetry/summary')), 'read from the local launcher');
  } finally { setHybridSeat(() => seatWas); await m.done(); }
});

await provesAsync({ ...C, id: 'v6872.d7.reads_only_while_visible', sourceRef: 'src/components/insights/InsightsTurns.tsx' }, async () => {
  const { f, calls } = stub(); setTelemetryTransportForTests(f);
  const m = await mount(props({ visible: false }));
  try {
    assert.equal(calls.gets.length, 0, 'nothing is read while the tab is not on screen');
    await m.rerender(props({ visible: true })); await act(async () => { await settle(); });
    assert.ok(calls.gets.length >= 2);
  } finally { await m.done(); }
  const e = stub({ turnsError: true }); setTelemetryTransportForTests(e.f);
  const bad = await mount(props());
  try { assert.match(textOf(bad.host), /turn log is not available: LocAI is not answering/); assert.equal(bad.host.querySelector('table'), null); } finally { await bad.done(); }
});

await provesAsync({ ...C, id: 'v6872.d7.filters', sourceRef: 'src/components/insights/InsightsTurns.tsx' }, async () => {
  const { f } = stub(); setTelemetryTransportForTests(f);
  const m = await mount(props());
  try {
    const tog = (n: string) => m.host.querySelector(`[data-filter="${n}"]`);
    // Ty's report: the four switches showed only Off/On. Each now prints what it filters, as visible text.
    const visibleLabel = (n: string) => textOf(tog(n)).replace(/On|Off/, '').trim();
    assert.deepEqual(['slow', 'reasked', 'rated', 'sources'].map(visibleLabel), ['Slow to start only', 'Asked again only', 'Rated only', 'With web sources only']);
    assert.equal(tog('rated')!.getAttribute('aria-label'), 'Rated only', 'the same words reach screen readers');
    await click(tog('slow')); assert.deepEqual(rowIds(m.host), ['t-slow'], 'only the turn that was slow to start'); await click(tog('slow'));
    await click(tog('reasked')); assert.deepEqual(rowIds(m.host), ['t-web']); await click(tog('reasked'));
    await click(tog('rated')); assert.deepEqual(rowIds(m.host), ['t-web']); await click(tog('rated'));
    await click(tog('sources')); assert.deepEqual(rowIds(m.host), ['t-web']); await click(tog('sources'));
    // v6.8.8.8 s7B (F7): the two deep filters are named for the deep seat, whoever sat in it.
    await click([...m.host.querySelectorAll('.ui-select-button')].find(b => (b.getAttribute('aria-label') ?? '').startsWith('Model:')) ?? null);
    const localNames = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<{ key: string; label: string; name?: string }> }).profiles.map(p => p.name || p.label);
    const opts = [...m.host.querySelectorAll('[role="option"]')].map(o => o.textContent ?? '');
    assert.ok(opts.some(o => o.startsWith('Deep brain')) && opts.some(o => o.startsWith('Apple then the deep brain')), `deep filter labels: ${opts.join(' | ')}`);
    assert.ok(!opts.some(o => /^(Qwen|Apple then Qwen)/.test(o) && !localNames.includes(o)), 'the aggregate options are named for the deep seat, not a brain');
    const localOpts = opts.filter(o => localNames.includes(o)); assert.deepEqual(localOpts, localNames, 'one option per local model, each named for its profile');
    await click([...m.host.querySelectorAll('[role="option"]')].find(o => o.textContent?.startsWith('Any model')) ?? null);
    await pickOption(m.host, 'Model', 'Apple'); assert.deepEqual(rowIds(m.host), ['t-fast']);
    await pickOption(m.host, 'Model', 'Any model'); await pickOption(m.host, 'Route', "Apple's decision"); assert.deepEqual(rowIds(m.host), ['t-slow']);
    await pickOption(m.host, 'Route', 'Looked up'); assert.deepEqual(rowIds(m.host), ['t-web']);
    await click(tog('slow')); assert.equal(m.host.querySelector('table'), null); assert.match(textOf(m.host), /No turns match these filters/);
    assert.equal(m.host.querySelector('select'), null, 'no native dropdowns');
  } finally { await m.done(); }
  const q = await mount(props({ model: 'qwen' }));
  try { assert.deepEqual(rowIds(q.host), ['t-web', 't-slow'], 'the lens model choice narrows the log'); } finally { await q.done(); }
});

await provesAsync({ ...C, id: 'v6872.d7.inspector_with_keyboard', sourceRef: 'src/components/insights/InsightsTurns.tsx' }, async () => {
  const { f } = stub(); setTelemetryTransportForTests(f);
  await recordModelSaw({ surface: 'tai', label: 'TAI (Qwen, local)', provider: 'qwen-local', model: 'qwen', turnId: 't-slow', supplied: [{ id: 'turn-4', kind: 'turn', revision: 'unknown', chars: 120, extent: 'full' }, { id: 'notes.txt', kind: 'file', revision: 'unknown', chars: null, extent: 'listed' }, { id: 'long.pdf', kind: 'file', revision: 'unknown', chars: 9000, extent: 'partial', span: { unit: 'page', start: 1, end: 3 } }],
    summaries: [], omitted: [{ id: 'turn-3', kind: 'turn', reason: 'history-budget' }], budget: { basis: 'estimated', inputTokens: 3100, chars: null }, destination: { offDevice: false, decision: 'local-only', reason: 'Qwen runs on this Mac' }, requestDigest: '', coverage: 'itemized' });
  const m = await mount(props());
  try {
    assert.match(textOf(m.host.querySelector('[data-turn-inspector-empty]')), /Choose a turn/);
    const first = m.host.querySelector('[data-turn="t-web"]')!;
    await act(async () => { (first as HTMLElement).focus(); }); await key(first, 'ArrowDown');
    const slowRow = m.host.querySelector('[data-turn="t-slow"]')!;
    assert.equal(slowRow.getAttribute('aria-selected'), 'true', 'arrow keys move the selection');
    await key(slowRow, 'ArrowUp'); assert.equal(m.host.querySelector('[data-turn="t-web"]')!.getAttribute('aria-selected'), 'true'); await key(m.host.querySelector('[data-turn="t-web"]'), 'ArrowDown');
    const ins = m.host.querySelector('[data-turn-inspector="t-slow"]')!;
    assert.ok(ins, 'the inspector shows the selected turn');
    assert.ok(ins.querySelector('[data-turn-timeline]'), 'a timeline bar');
    assert.deepEqual([...ins.querySelectorAll('[data-stage]')].map(s => s.getAttribute('data-stage')), ['understood', 'routed', 'first-words', 'finished']);
    const slowStage = ins.querySelector('[data-slow="true"]')!;
    assert.equal(slowStage.getAttribute('data-stage'), 'first-words', 'the slow step is marked'); assert.match(textOf(slowStage), /3\.9 s/); assert.match(textOf(slowStage), /slowest step before the first words/);
    assert.ok(ins.querySelector('.ins-timeline-seg.is-slow'), 'and marked on the bar');
    const given = textOf(ins.querySelector('[data-given-basis="recorded"]'));
    assert.match(textOf(ins.querySelector('[data-given="In full"]')), /turn-4/); assert.match(textOf(ins.querySelector('[data-given="By name only"]')), /notes\.txt/);
    assert.match(textOf(ins.querySelector('[data-given="In part"]')), /long\.pdf.*page 1–3/);
    assert.match(textOf(ins.querySelector('[data-given="Left out"]')), /turn-3: it did not fit the room set aside for earlier turns/);
    assert.ok(given.length > 0);
    const budget = textOf(ins.querySelector('[data-context-budget]'));
    assert.match(budget, /3,100 tokens/); assert.match(budget, /16,384 tokens/); assert.match(budget, /Estimated, not counted exactly/);
    assert.equal(ins.querySelector('[data-turn-sources]'), null, 'no sources for an answer that did not use the web');
    // a turn the browser has no model-saw record for still shows what the context budget recorded
    await key(m.host.querySelector('[data-turn="t-slow"]'), 'ArrowDown'); // t-fast
    await key(m.host.querySelector('[data-turn="t-fast"]'), 'ArrowUp'); // back to t-slow
    await click(m.host.querySelector('[data-turn="t-web"]'));
    const w = m.host.querySelector('[data-turn-inspector="t-web"]')!;
    assert.match(textOf(w.querySelector('[data-turn-sources]')), /Match report/); assert.match(textOf(w.querySelector('[data-turn-sources]')), /news\.example\/match/);
    assert.match(textOf(w.querySelector('[data-given-basis="budget-only"]')), /web-passage W1/);
    assert.match(textOf(w), /Counted exactly/);
    assert.match(textOf(w.querySelector('[data-ins-metric="first-words"]')), /0\.9 s/);
    assert.equal(w.querySelector('[data-slow="true"]'), null, 'no slow step marked when the first words were Good');
  } finally { await m.done(); }
});

await provesAsync({ ...C, id: 'v6872.d7.rating_and_test_set', sourceRef: 'src/components/insights/InsightsTurns.tsx' }, async () => {
  const { f, calls } = stub(); setTelemetryTransportForTests(f); setOwnerSetTransportForTests(f);
  const m = await mount(props());
  try {
    await click(m.host.querySelector('[data-turn="t-fast"]'));
    const ins = () => m.host.querySelector('[data-turn-inspector="t-fast"]')!;
    await click([...ins().querySelectorAll('[role="radio"]')].find(b => b.textContent === '5') ?? null);
    await act(async () => { await new Promise(r => setTimeout(r, 400)); });
    const sent = calls.posts.find(p => p.url.includes('/telemetry/turns'));
    assert.ok(sent, 'the rating is sent to the local telemetry store'); assert.equal(sent!.body.records[0].turnId, 't-fast'); assert.equal(sent!.body.records[0].outcome.ownerRating, 5);
    assert.match(textOf(m.host.querySelector('[data-turn="t-fast"]')), /5 of 5/, 'the table shows it at once');
    assert.match(textOf(m.host.querySelector('[data-rating-note]')), /Saved: 5 of 5/);
    await typeInto(m.host.querySelector('textarea[aria-label="What a good answer looks like"]'), 'Says Paris');
    assert.equal(calls.sets.length, 0, 'nothing is stored until Ty clicks');
    await click(m.host.querySelector('[data-add-to-test-set]'));
    assert.deepEqual(calls.sets, [{ prompt: 'What is the capital of France?', expected: 'Says Paris', answer: 'Paris.' }]);
    assert.match(textOf(m.host.querySelector('[data-test-set-note]')), /now holds 7 samples\. It stays on this Mac/);
  } finally { await m.done(); }
});

await provesAsync({ ...C, id: 'v6872.d7.data_on_this_mac', sourceRef: 'src/components/insights/TelemetryData.tsx' }, async () => {
  const { f, calls } = stub(); setTelemetryTransportForTests(f);
  const m = await mount(props());
  try {
    const data = m.host.querySelector('[data-turns-data]')!;
    // v6.8.8.3 corrective G2: the data section is a Surface, open: no caret fold, and no check-up export here (that is on Check-up › Skills)
    assert.equal(data.querySelector('.ui-disclosure-button'), null); assert.equal(data.closest('details'), null);
    assert.equal(data.querySelectorAll('select').length, 0);
    await pickOption(data, 'Keep turn records for', '180 days');
    assert.equal(calls.posts.find(p => p.url.includes('/telemetry/retention'))?.body.days, 180);
    assert.match(textOf(data.querySelector('[data-telemetry-note]')), /Keeping turn records for 180 days/);
    await click(data.querySelector('[data-clear-turns]'));
    assert.ok(data.querySelector('[data-clear-confirm="turns"]'), 'a confirm step built from blocks');
    assert.equal(calls.posts.some(p => p.url.includes('/telemetry/clear')), false, 'asking is not deleting');
    await click(data.querySelector('[data-clear-confirm-cancel]'));
    assert.equal(data.querySelector('[data-clear-confirm]'), null); assert.equal(calls.posts.some(p => p.url.includes('/telemetry/clear')), false);
    await click(data.querySelector('[data-clear-turns]')); await click(data.querySelector('[data-clear-confirm-go]'));
    assert.deepEqual(calls.posts.filter(p => p.url.includes('/telemetry/clear')).map(p => p.body), [{ kind: 'turns' }]);
    assert.match(textOf(data.querySelector('[data-telemetry-note]')), /Turn records deleted/);
  } finally { await m.done(); }
});

await provesAsync({ ...C, id: 'v6872.d7.open_in_conversation', sourceRef: 'src/components/insights/InsightsTurns.tsx' }, async () => {
  const at = Date.now();
  let session = newTaiSession({ sessionId: 's1', mode: 'qwen-text', at });
  session = reduceTaiSession(session, { type: 'user.typed', epoch: 0, at, turnId: 'typed-owner', text: 'What is the capital of France?' });
  await saveTaiTranscript(session);
  const orphan = turn('t-orphan', { at: T0 + 4000, sessionId: '', text: { prompt: 'No session here', response: 'z' } });
  const gone = turn('t-gone', { at: T0 + 5000, sessionId: 'never-kept', text: { prompt: 'Not retained', response: 'z' } });
  const { f } = stub({ turns: [FAST, orphan, gone] }); setTelemetryTransportForTests(f);
  const m = await mount(props());
  try {
    assert.equal(m.host.querySelector('[data-turn-open-conversation]'), null, 'no button until a turn is opened');
    await click(m.host.querySelector('[data-turn="t-fast"]'));
    const btn = m.host.querySelector('[data-turn-inspector="t-fast"] [data-turn-open-conversation]') as HTMLButtonElement;
    assert.ok(btn, 'the inspector has the button'); assert.match(textOf(btn), /See it in the conversation/); assert.equal(btn.disabled, false);
    assert.equal(document.querySelector('[data-tai-export-session]'), null, 'the popover is closed to begin with');
    await click(btn);
    const sheet = document.querySelector('[data-tai-export-session="s1"]');
    assert.ok(sheet, 'the existing TAI transcript popover opened on that turn\'s session');
    assert.match(textOf(sheet), /What is the capital of France\?/);
    await click([...document.querySelectorAll('button')].find(b => /close/i.test(b.getAttribute('aria-label') ?? b.textContent ?? '')) ?? null);
    assert.equal(document.querySelector('[data-tai-export-session]'), null, 'closing returns to the turn log');
    // a turn with no session link: disabled, with the reason
    await click(m.host.querySelector('[data-turn="t-orphan"]'));
    const dis = m.host.querySelector('[data-turn-inspector="t-orphan"] [data-turn-open-conversation]') as HTMLButtonElement;
    assert.equal(dis.disabled, true); assert.match(textOf(m.host.querySelector('[data-turn-conversation-reason]')), /no conversation recorded/);
    // a linked session that is no longer kept: says so, opens nothing
    await click(m.host.querySelector('[data-turn="t-gone"]'));
    await click(m.host.querySelector('[data-turn-inspector="t-gone"] [data-turn-open-conversation]'));
    assert.match(textOf(m.host.querySelector('[data-turn-conversation-note]')), /no longer kept on this Mac/);
    assert.equal(document.querySelector('[data-tai-export-session]'), null);
  } finally { await m.done(); }
});

setTelemetryTransportForTests(null); setOwnerSetTransportForTests(null); useMemoryModelSawForTests(false);
finishEvidenceSuite('v6872 insights turns');
