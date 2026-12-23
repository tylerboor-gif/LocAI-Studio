// v6.8.8.3 corrective G2, mounted: TIA's content areas to the locked reference (docs/reference/tia-design/README.md).
//   Activity: the scan's "Uncertain" cause (outcomeKey), the strip's counts, one ChipFilter row with counts and the Needs a
//   look filter, a day folds and opens, the inspector only when a row is picked (four fields).
//   Conversations: five rows, Show all in a popover with its own search, the label follows who answered.
//   Abilities: a row per source with its one toggle beside its title (v6.8.8.11 s5), Asks first / On her own, "Asks every time".
//   Memory: tabs, Working habits (Undo, Delete, empty text). Session usage: MLX only for Qwen. SettingRow 'beside'. TaiJobs hideEmpty.
// Real components against the fixture launcher / a stand-in launcher ($0, no model, no network).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createServer } from 'node:http';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { TaiActivityLedger } from '../../src/components/TaiActivityLedger';
import { TaiTranscriptHistory, CONVERSATIONS_SHOWN, conversationLabel } from '../../src/components/TaiTranscriptHistory';
import { TaiCapabilitiesView, abilityRuns, RUNS_TABS } from '../../src/components/TaiCapabilitiesView';
import { TaiMemoryPanel, HABITS_EMPTY } from '../../src/components/TaiMemoryPanel';
import { TaiSessionUsage } from '../../src/components/TaiSessionUsage';
import { TaiJobs } from '../../src/components/TaiJobs';
import { createJobQueue } from '../../src/utils/tai/jobs/queue';
import { SettingRow, SettingLayout, Toggle } from '../../src/components/ui';
import { scanActivity } from '../../src/utils/tai/senses/deskScan';
import { newTaiSession } from '../../src/utils/tai/sessionProtocol';
import { saveTaiTranscript, setTaiHistoryPreferences, taiHistoryIndex, deleteTaiTranscripts } from '../../src/utils/tai/transcriptStore';
import { setActivityTransportForTests, activityAppend, activityEvent, activityList, activityDelete, type ActivityEntryInput } from '../../src/utils/tai/activity/client';
import { setMemoryTransportForTests } from '../../src/utils/tai/memory/client';
import { setSleepTransportForTests } from '../../src/utils/tai/sleep/client';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setDispatchInputsForTests, resetDispatcherForTests, currentCapabilitySnapshot } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { appleToolEligible } from '../../src/utils/tai/capabilities/appleTools';
import { CLOUD_PREF_DEFAULTS, loadCloudPrefs, saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests, capabilityAsksFirst } from '../../src/utils/tai/shortcutPrefs';
import { resetPendingActivityForTests } from '../../src/utils/tai/capabilities/pendingActivity';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const host = document.createElement('div'); document.body.appendChild(host);
const root = createRoot(host);
const q = (sel: string, within: ParentNode = host) => within.querySelector(sel) as HTMLElement | null;
const qa = (sel: string, within: ParentNode = host) => Array.from(within.querySelectorAll(sel)) as HTMLElement[];
const settle = (ms = 60) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const click = async (el: Element | null | undefined) => { assert.ok(el, 'something to click'); await act(async () => { (el as HTMLElement).click(); }); await settle(); };
const escape = (el: EventTarget) => { const e = document.createEvent('Event') as Event & { key: string }; e.initEvent('keydown', true, true); Object.defineProperty(e, 'key', { value: 'Escape' }); el.dispatchEvent(e); };
const typeInto = async (el: HTMLElement, value: string) => { const key = Object.keys(el).find(k => k.startsWith('__reactProps'))!; await act(async () => { (el as unknown as Record<string, { onChange: (e: unknown) => void }>)[key]!.onChange({ target: { value } }); }); await settle(); };
const hideAll = () => act(async () => root.render(<></>));

const realFetch = globalThis.fetch;
const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_SPEECH_FIXTURE: '1' } as Record<string, string>)[k] });
const server = createServer(async (req, res) => {
  const json = (code: number, body: unknown) => { if (!res.headersSent) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); } res.end(JSON.stringify(body)); };
  if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {});
});
await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
const port = (server.address() as { port: number }).port;
const localFetch = ((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch;
setActivityTransportForTests(localFetch); setMemoryTransportForTests(localFetch);
globalThis.fetch = (async () => { throw new Error('No provider or network call'); }) as typeof fetch;

const MIN = 60_000, DAY = 86_400_000;
const base = (o: Partial<ActivityEntryInput> & { createdAt?: number }): ActivityEntryInput => ({ id: `act-${Math.random().toString(36).slice(2, 10)}`, capabilityId: 'minutes.notes-send', title: 'Save to Apple Notes', method: 'shortcut', effect: 'create', status: 'ran', reason: 'ran',
  why: { turnId: 'turn-1', sessionId: 's', paraphrase: 'Save “Smoke” to Notes', requestedBy: 'owner-intent' }, where: { app: 'senses', shortcut: 'TAI Save to Notes', module: 'shortcuts' }, approval: { policy: 'free', by: 'policy', at: Date.now(), what: 'text' },
  inputs: 'text', verification: { spec: 'notes.read · text-match', channel: 'independent' }, duplicateKey: null, undo: null, evidence: null, money: null, globalLedgerRefs: [], ...o } as ActivityEntryInput);
const wipeActivity = async () => { const all = await activityList({ limit: 500 }); if (all.length) await activityDelete(all.map(e => e.id)); resetPendingActivityForTests(); };
const showLedger = async () => { await act(async () => root.render(<TaiActivityLedger />)); await settle(120); };
/** Open every folded day, in place (a day near midnight may not be today). */
// s9 Gate C (C4, rule 19): the days sit in .tai-activity-rows, beside the picked row's card
const openDays = async () => { for (const b of qa('.tai-activity-rows > [data-tai-activity-day][data-open="false"] .tai-activity-dayline')) await click(b); };
const badge = (id: string) => q(`[data-tai-activity-entry="${id}"] [data-tai-activity-outcome]`);

try {
  /* ── Activity ───────────────────────────────────────────────────────────────────────────────────────────────────── */
  await provesAsync({ claim: undefined as never, id: 'v6883.g2.scan_with_no_verifier_is_not_uncertain_a_due_verifier_with_no_outcome_is', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiActivityLedger.outcomeKey ← senses/deskScan.scanActivity (no verifier, no outcome)' }, async () => {
    await wipeActivity();
    const old = Date.now() - 10 * MIN;   // well past CHECKING_DEADLINE_MS (2 minutes)
    const scan = scanActivity('object 1', { ok: true, wallMs: 4200, bytes: 2_500_000, gaussians: 1000, compiledNow: false } as never, old);
    await activityAppend(scan);
    const due = await activityAppend(base({ title: 'Save to Apple Notes (due check)', createdAt: old, id: 'act-due-verifier' }));
    const fresh = await activityAppend(base({ title: 'Save to Apple Notes (fresh)', createdAt: Date.now(), id: 'act-fresh-verifier' }));
    await showLedger(); await openDays();
    assert.equal(badge(scan.id)!.textContent, 'Unverified · no verifier', 'the scan that worked is not "Uncertain · check it" after the deadline');
    assert.equal(badge(scan.id)!.dataset.taiActivityOutcome, 'unverified');
    assert.equal(badge(scan.id)!.dataset.state, 'unknown', 'and its badge is grey (no alarm colour)');
    assert.equal(badge(due.id)!.textContent, 'Uncertain · check it', 'a verifier that was due and wrote no outcome is Uncertain');
    assert.equal(badge(due.id)!.dataset.state, 'ask');
    assert.equal(badge(fresh.id)!.textContent, 'Checking…', 'a fresh check is still Checking…');
    assert.equal(q('[data-tai-activity-needs]')!.dataset.taiActivityNeeds, '1', 'only the due verifier needs a look, not the scan');
    // a scan whose record carries an outcome keeps it
    const withOutcome = await activityAppend(scanActivity('object 2', { ok: true, wallMs: 1, bytes: 1, gaussians: 1, compiledNow: false } as never, old - 1000));
    await activityEvent(withOutcome.id, 'verification', { outcome: 'verified', reason: 'checked', evidenceRefs: [] });
    await showLedger(); await openDays();
    assert.equal(badge(withOutcome.id)!.textContent, 'Verified');
    await hideAll(); await wipeActivity();
  });

  await provesAsync({ claim: undefined as never, id: 'v6883.g2.strip_chips_needs_a_look_days_and_the_inspector', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiActivityLedger strip (Stat, StackedBars), ChipFilter, day lines, inspector' }, async () => {
    await wipeActivity();
    const t = Date.now() - 10 * MIN, none = { spec: null, channel: null };
    const ok1 = await activityAppend(base({ title: 'Made a note', createdAt: t, id: 'act-g2-ok1', verification: none }));
    const bad1 = await activityAppend(base({ title: 'Sent a note', effect: 'send', status: 'failed', reason: 'failed', createdAt: t - 1000, id: 'act-g2-bad1', verification: none }));
    const bad2 = await activityAppend(base({ title: 'Made another note', status: 'failed', reason: 'failed', createdAt: t - 2000, id: 'act-g2-bad2', verification: none }));
    const look = await activityAppend(base({ title: 'A check nobody wrote', createdAt: t - 3000, id: 'act-g2-look' }));   // a due verifier, no outcome: Uncertain
    const owner = await activityAppend(base({ title: 'Needs Ty', createdAt: t - 4000, id: 'act-g2-owner' }));
    await activityEvent(owner.id, 'verification', { outcome: 'needs-owner-look', reason: 'Two notes matched.', evidenceRefs: [] });
    const read = await activityAppend(base({ title: 'Read a page', effect: 'read', method: 'locai-browser', verification: none, createdAt: t - 5000, id: 'act-g2-read' }));
    const old = await activityAppend(base({ title: 'Yesterday note', createdAt: Date.now() - 2 * DAY, id: 'act-g2-old', verification: none }));
    await showLedger(); await openDays();
    // the strip: a visual first
    const strip = q('[data-tai-activity-strip]')!; assert.ok(strip, 'a strip opens the page');
    assert.equal(qa('.ui-stackbar', strip).length, 7, 'a 7-day stacked bar chart');
    assert.equal(q('[data-tai-activity-needs]')!.dataset.taiActivityNeeds, '2', 'Needs your look counts the unwritten check and the owner-look outcome');
    assert.ok(q('[data-tai-activity-needs]')!.classList.contains('is-warn'), 'in amber (warn)'); assert.ok(q('[data-tai-activity-show-me]'), 'with Show me');
    assert.equal(q('[data-tai-activity-failed]')!.dataset.taiActivityFailed, '2', 'Failed this week counts the two failures'); assert.ok(q('[data-tai-activity-failed]')!.classList.contains('is-bad'), 'in red (bad)');
    assert.match(q('[data-tai-activity-latest]')!.textContent!, /Working on/);
    // one chip row, with counts; Needs a look is a chip
    const chips = qa('[role="radiogroup"][aria-label="Show"] [data-chip]');
    assert.deepEqual(chips.map(c => c.dataset.chip), ['all', 'look', 'read', 'create', 'send'], 'one row: All, Needs a look, then the kinds present');
    const count = (id: string) => q(`[data-chip="${id}"] .ui-chip-count`)!.textContent;
    assert.deepEqual(['all', 'look', 'read', 'create', 'send'].map(count), ['7', '2', '1', '5', '1'], 'counts on every chip');
    assert.equal(qa('[role="radiogroup"]').filter(g => /^(Show|Kind|Outcome)$/.test(g.getAttribute('aria-label') ?? '')).length, 1);
    // Needs a look filters, and Show me does the same
    await click(q('[data-chip="look"]'));
    assert.deepEqual(qa('[data-tai-activity-entry]').map(e => e.dataset.taiActivityEntry).sort(), ['act-g2-look', 'act-g2-owner']);
    await click(q('[data-chip="all"]')); assert.equal(qa('[data-tai-activity-entry]').length >= 6, true);
    await click(q('[data-tai-activity-show-me]'));
    assert.deepEqual(qa('[data-tai-activity-entry]').map(e => e.dataset.taiActivityEntry).sort(), ['act-g2-look', 'act-g2-owner'], 'Show me filters to what needs a look');
    await click(q('[data-chip="all"]'));
    // outcome badges: coloured only for Failed, Needs a look and Verified; reads carry none
    assert.equal(badge(bad1.id)!.textContent, 'Failed'); assert.equal(badge(bad1.id)!.className.includes('is-bad'), true);
    assert.equal(badge(owner.id)!.className.includes('is-warn'), true); assert.equal(badge(look.id)!.className.includes('is-warn'), true);
    assert.equal(badge(ok1.id)!.className.includes('is-neutral'), true, 'Unverified is grey'); assert.equal(badge(read.id), null, 'a read carries no badge');
    // the old day folds into one summary line and opens in place
    const dayOf = (id: string) => q(`[data-tai-activity-entry="${id}"]`)?.closest('[data-tai-activity-day]') as HTMLElement | null;
    const oldDay = dayOf(old.id); assert.ok(oldDay && oldDay.dataset.open === 'true', 'opened in place');
    await click(oldDay!.querySelector('.tai-activity-dayline'));
    const folded = qa('[data-tai-activity-day]').find(d => d.dataset.open === 'false')!; assert.ok(folded, 'a folded day is one summary line');
    assert.equal(qa('[data-tai-activity-entry]', folded).length, 0, 'folded: no rows');
    assert.ok(folded.querySelector('.ui-minibar') && /1 create/.test(folded.textContent!), 'a mini bar and counts');
    await click(folded.querySelector('.tai-activity-dayline')); assert.ok(q('[data-tai-activity-entry="act-g2-old"]'), 'opens in place');
    // the inspector: absent until a row is picked, then the four fields
    assert.equal(q('[data-tai-activity-inspector]'), null, 'no inspector until an action is picked');
    await click(q('[data-tai-activity-entry="act-g2-bad1"] .tai-activity-summary'));
    const ins = q('[data-tai-activity-inspector]')!; assert.ok(ins, 'picked: the inspector appears');
    assert.deepEqual(qa('.tai-activity-fields .ui-stat-label', ins).map(e => e.textContent), ['Where it came from', 'Approval', 'Result', 'Undo'], 'four fields');
    assert.ok(q('[data-tai-activity-receipt]', ins), 'with a Receipt button'); assert.equal(q('[data-tai-activity-receipt-popover]'), null);
    await click(q('[data-tai-activity-receipt]', ins)); assert.ok(q('[data-tai-activity-receipt-popover] [data-tai-activity-detail="act-g2-bad1"]'), 'the full detail opens on demand');
    escape(q('[data-tai-activity-receipt-popover]')!); await settle(); assert.equal(q('[data-tai-activity-receipt-popover]'), null);
    await click(q('button[aria-label="Close the inspector"]')); assert.equal(q('[data-tai-activity-inspector]'), null, 'closing it removes it');
    // exports are in the list's toolbar, not at the bottom; no Keep fold here
    assert.ok(q('.tai-activity-controls [data-tai-activity-export="csv"]') && q('.tai-activity-controls [data-tai-activity-export="json"]'), 'CSV and JSON export in the list toolbar');
    assert.equal(q('[data-tai-keep]'), null, 'What TIA keeps is not on the Activity page'); assert.equal(q('.ui-disclosure-button'), null); assert.equal(q('details'), null);
    void bad2;
    await hideAll(); await wipeActivity();
  });

  /* ── Conversations ──────────────────────────────────────────────────────────────────────────────────────────────── */
  await provesAsync({ claim: undefined as never, id: 'v6883.g2.conversations_five_show_all_popover_and_label', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiTranscriptHistory CONVERSATIONS_SHOWN, Show all popover, conversationLabel' }, async () => {
    const at = Date.now();
    const session = (id: string, text: string) => ({ ...newTaiSession({ sessionId: id, mode: 'qwen-apple', at }), turns: [{ id: `${id}-u`, role: 'user', source: 'typed', text, status: 'final', startedAt: at, updatedAt: at, revisions: [] },
      { id: `${id}-a`, role: 'assistant', responseId: `${id}-r`, source: 'qwen-local', generatedText: 'Sure.', route: { answeredBy: 'apple' }, startedAt: at, updatedAt: at }] }) as never;
    const wipe = async () => { const i = await taiHistoryIndex(); if (i.entries.length) await deleteTaiTranscripts(i.entries.map(e => e.id)); };
    await wipe(); await setTaiHistoryPreferences({ enabled: true, maxSessions: 50, maxAgeDays: 0 });
    for (let i = 0; i < 9; i++) await saveTaiTranscript(session(`g2c-${i}`, `topic number ${i} ${i === 6 ? 'marmot' : 'plain'}`), at - i * 1000);
    await act(async () => root.render(<TaiTranscriptHistory session={newTaiSession({ sessionId: 'now', mode: 'text', at })} flush={async () => {}} />)); await settle(150);
    assert.equal(CONVERSATIONS_SHOWN, 5); assert.equal(qa('[data-tai-history-row]').length, 5, 'the page shows five');
    assert.deepEqual(qa('.tai-history-actions', q('[data-tai-history-row]')!).map(a => qa('button', a).map(b => b.textContent)), [['Open', 'Export', 'Delete']], 'one row of three labelled pills');
    assert.equal(q('[data-tai-history-row] .ui-dot')!.dataset.hue, 'tint-apple', 'the dot is the colour of the brain that answered (v6.8.8.9 s9 B2, rule 19: its own tint from the one list)');
    await click(q('[data-tai-history-show-all]'));
    const pop = q('[data-tai-history-popover]')!; assert.ok(pop, 'Show all opens a popover');
    assert.equal(qa('[data-tai-history-row]', pop).length, 9, 'every conversation, in the same rows');
    await typeInto(q('[data-tai-history-search]', pop)!, 'marmot');
    assert.deepEqual(qa('[data-tai-history-row]', q('[data-tai-history-popover]')!).map(e => e.dataset.taiHistoryRow), ['g2c-6'], 'with its own search');
    escape(q('[data-tai-history-popover]')!); await settle(); assert.equal(q('[data-tai-history-popover]'), null);
    assert.equal(conversationLabel({ mode: 'qwen-apple' }), 'TIA', 'no brains on record: TIA');
    assert.doesNotMatch(conversationLabel({ mode: 'qwen-apple', brains: [] }), /Qwen \+ Apple Intelligence/);
    assert.equal(conversationLabel({ mode: 'qwen-apple', brains: ['Private cloud'] }), 'Private cloud');
    await hideAll(); await wipe();
  });

  /* ── Jobs on the Activity page ──────────────────────────────────────────────────────────────────────────────────── */
  await provesAsync({ claim: undefined as never, id: 'v6883.g2.jobs_hide_when_empty', evidence: ['mounted-ui'], sourceRef: 'TaiJobs hideEmpty' }, async () => {
    const queue = createJobQueue();
    await act(async () => root.render(<TaiJobs queue={queue} history hideEmpty />)); await settle();
    assert.equal(q('[data-tai-jobs]'), null, 'no empty card on the Activity page');
    queue.mirror({ id: 'hub-j1', kind: 'hub', title: 'Hub job: a page', state: 'waiting-on-you', progress: 'Waiting on you', createdAt: Date.now(), hub: { jobId: 'j1' } } as never); await settle();
    assert.ok(q('[data-tai-jobs]'), 'a job brings it back');
    await act(async () => root.render(<TaiJobs queue={createJobQueue()} history />)); await settle();
    assert.ok(q('[data-tai-jobs-empty]'), 'without hideEmpty the panel still says "Nothing right now."');
    await hideAll();
  });
} finally {
  await act(async () => root.render(<></>));
}

/* ── Abilities ──────────────────────────────────────────────────────────────────────────────────────────────────── */
type Row = { id: string; kind: 'standing'; armed: boolean; standing?: boolean; canStand: boolean; armedAt?: number | null; expiresAt: null };
const STANDING = ['calendar-read', 'spotlight', 'reminders-read', 'mail-read', 'contacts-read', 'browser-read'];
let ledger: Record<string, Row> = {};
const resetLedger = (armed: string[] = []) => { ledger = Object.fromEntries(STANDING.map(id => [id, { id, kind: 'standing', armed: armed.includes(id), canStand: true, expiresAt: null, ...(armed.includes(id) ? { standing: true, armedAt: 1_700_000_000_000 } : {}) } as Row])); };
const jsonR = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
setNativeTransportForTests((async (url: string, init?: RequestInit) => {
  const path = String(url).replace(/^\/launcher/, ''), body = init?.body ? JSON.parse(String(init.body)) : undefined;
  if (path === '/tai/native/consent') return jsonR({ capabilities: Object.values(ledger), log: [] });
  if (path === '/tai/native/consent/arm') { ledger[String(body.capability)] = { ...ledger[String(body.capability)]!, armed: true, standing: true, armedAt: 1 }; return jsonR({ ok: true, expiresAt: null, standing: true }); }
  if (path === '/tai/native/consent/disarm') { ledger[String(body.capability)] = { ...ledger[String(body.capability)]!, armed: false }; return jsonR({ ok: true, wasArmed: true }); }
  if (path === '/tai/native/invoke') return new Response(`${JSON.stringify({ t: 'result', result: body.op === 'lists' ? { lists: [{ id: 'l1', name: 'Errands', open: 3 }] } : body.op === 'accounts' ? { accounts: [] } : {} })}\n`);
  return jsonR({}, 404);
}) as typeof fetch);
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
const cardOf = (id: string) => q(`[data-tai-capability="${id}"]`);
const runsGroup = (id: string) => q('[role="radiogroup"]', cardOf(id)!);
await provesAsync({ claim: undefined as never, id: 'v6883.g2.abilities_cards_toggle_in_the_head_asks_first_and_every_time', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiCapabilitiesView source rows (SourceRow), RunsChoice → shortcutPrefs.capabilitiesAsk → appleTools.appleToolEligible' }, async () => {
  resetShortcutPrefsForTests(); resetDispatcherForTests(); saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS }); resetLedger(['calendar-read']);
  setDispatchInputsForTests((): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [
    mod('calendar', { operations: ['upcoming', 'create', 'deleteCreated', 'requestAccess'], permission: { calendar: 'granted' } }), mod('spotlight', { operations: ['search'] }), mod('reminders', { operations: ['read', 'lists'], permission: { reminders: 'granted' } }),
    mod('contacts', { operations: ['search', 'contact'], permission: { contacts: 'granted' } }), mod('mail', { operations: ['read', 'message', 'accounts'] }), mod('shortcuts', { operations: ['list', 'run'] }), mod('imageSource', { operations: ['look'] }), mod('language', { operations: ['analyze'] })] } } } as never,
    consent: { capabilities: Object.values(ledger) } as never, shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(), reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': true, 'TAI ChatGPT': false }, navigator: true }));
  await act(async () => root.render(<TaiCapabilitiesView />)); await settle(150); await settle(150);
  try {
    // one row per ability; its one On switch stands beside the title (v6.8.8.11 s5: rows where there were cards)
    const cards = qa('[data-tai-capability]'); assert.ok(cards.length >= 15, `${cards.length} rows`);
    const ids = cards.map(c => c.dataset.taiCapability).filter(id => id !== 'sense.mail.read');
    assert.equal(new Set(ids).size, ids.length, 'one row per ability');
    for (const c of cards) { assert.ok(c.classList.contains('tai-source'), `${c.dataset.taiCapability} is a source row`); assert.ok(qa('.tai-source-on [role="switch"]', c).length <= 1); assert.equal(qa('.tai-source-runs [role="switch"], .tai-source-what [role="switch"]', c).length, 0, `${c.dataset.taiCapability}: no other On switch`); }
    const cal = cardOf('sense.calendar.read')!;
    assert.equal(qa('[data-tai-ability-status]', q('.tai-source-title', cal)!).length, 1, 'one status chip beside the title');
    assert.ok(q('.tai-source-says', cal), 'the description is on its own line'); assert.equal(qa('input[type="checkbox"], select', host).length, 0, 'no checkbox, no native select');
    assert.equal(q('.ui-disclosure-button', host), null, 'no caret fold');
    // Asks first / On her own on a card that is on and may be called by the model
    const g = runsGroup('sense.calendar.read')!; assert.ok(g, 'the card has Asks first / On her own');
    assert.deepEqual(qa('[role="radio"]', g).map(b => b.textContent), RUNS_TABS.map(t => t.label), 'Asks first · On her own');
    const entry = () => currentCapabilitySnapshot().entries.find(e => e.id === 'sense.calendar.read')!;
    assert.equal(qa('[role="radio"]', g).find(b => b.getAttribute('aria-checked') === 'true')!.dataset.segment, 'own', 'a read starts On her own');
    assert.equal(capabilityAsksFirst('sense.calendar.read'), false); assert.equal(appleToolEligible(entry()), true);
    await click(q('[data-segment="ask"]', runsGroup('sense.calendar.read')!));
    assert.deepEqual(loadShortcutPrefs().capabilitiesAsk, ['sense.calendar.read'], 'capabilitiesAsk holds it'); assert.equal(capabilityAsksFirst('sense.calendar.read'), true);
    assert.equal(appleToolEligible(entry()), false, 'an Asks first read is no longer offered to the model');
    assert.equal(qa('[role="radio"]', runsGroup('sense.calendar.read')!).find(b => b.getAttribute('aria-checked') === 'true')!.dataset.segment, 'ask');
    await click(q('[data-segment="own"]', runsGroup('sense.calendar.read')!));
    assert.deepEqual(loadShortcutPrefs().capabilitiesAsk ?? [], [], 'back On her own'); assert.equal(appleToolEligible(entry()), true);
    // stricter only: the choice cannot loosen anything that asks every time
    const fakeCap = (effect: string, policy: string) => ({ ...entry(), id: `x.${effect}`, effect, approval: { ...entry().approval, policy }, modelCallable: true }) as never;
    for (const [effect, policy] of [['send', 'auto'], ['delete', 'auto'], ['spend', 'auto'], ['create', 'always-ask']] as const) {
      const r = abilityRuns(fakeCap(effect, policy), true); assert.deepEqual(r, { kind: 'fixed', text: 'Asks every time' }, `${effect}: Asks every time, no choice`);
    }
    assert.equal(abilityRuns(fakeCap('read', 'auto'), true).kind, 'choice', 'only a read that runs on its own has the choice');
    assert.deepEqual(abilityRuns(fakeCap('read', 'auto'), false), { kind: 'fixed', text: 'Only when you ask (Let TIA decide is off)' });
    // v6.8.8.11 s5: LocAI's own delete has no switch and no row of its own; it is named in its group's Always on line, with no choice
    assert.ok(cardOf('sense.calendar.delete-created') === null && qa('[data-tai-always-on]').some(p => p.dataset.taiAlwaysOn!.split(' ').includes('sense.calendar.delete-created')), 'a delete never gets the choice');
    // rewritten for v6.8.8.9 s9 (S8, Ty 12-18): an event has the choice, Asks first by default; a create of another kind (Save to Apple Notes) does not
    assert.ok(runsGroup('sense.calendar.create') !== null, 'an event has the choice'); assert.equal(qa('[role="radio"]', runsGroup('sense.calendar.create')!).find(b => b.getAttribute('aria-checked') === 'true')!.dataset.segment, 'ask', 'Asks first by default');
    const notes = cardOf('minutes.notes-send'); if (notes) assert.ok(runsGroup('minutes.notes-send') === null, 'Save to Apple Notes gets no choice');
  } finally { await act(async () => root.render(<></>)); setDispatchInputsForTests(null); resetShortcutPrefsForTests(); resetDispatcherForTests(); }
});

/* ── Memory ─────────────────────────────────────────────────────────────────────────────────────────────────────── */
await provesAsync({ claim: undefined as never, id: 'v6883.g2.memory_tabs_and_working_habits', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiMemoryPanel views + Working habits ← GET /tai/sleep/habits, POST undo, POST habit-delete' }, async () => {
  const habit = { id: 'hab-1', text: 'Keep answers to two sentences unless asked for more.', proven: false, changeId: 'chg-1', reason: 'You asked for shorter answers twice.', evidence: { conversations: 2, turns: 4 }, watch: { seen: 7, of: 25 }, seat: 'apple', at: Date.now() - DAY, category: 'verbosity' };
  let habits: unknown[] = [habit]; const posts: Array<{ path: string; body: Record<string, unknown> }> = [];
  setSleepTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace(/^\/launcher/, ''), body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path === '/tai/sleep/habits') return jsonR({ rev: 1, watchTurns: 25, habits });
    if (path === '/tai/sleep/undo' || path === '/tai/sleep/habit-delete') { posts.push({ path, body }); habits = []; return jsonR({ ok: true }); }
    return jsonR({}, 404);
  }) as typeof fetch);
  await act(async () => root.render(<TaiMemoryPanel />)); await settle(200); await settle(200);
  try {
    assert.ok(q('[data-tai-memory-kpis]'), 'a KPI strip first');
    assert.deepEqual(qa('[role="tablist"][aria-label="Memory"] [role="tab"]').map(t => t.textContent), ['What TIA knows', 'Past conversations', 'Manage & export'], 'the three views');
    assert.equal(q('.ui-disclosure-button', host), null, 'no caret fold'); assert.equal(q('details', host), null);
    const view = async (label: string) => click(qa('[role="tab"]').find(t => t.textContent === label));
    const tab = async (label: string) => { if (label === 'Working habits') { await view('Past conversations'); await click(q('[data-chip="habits"]')); } else await view(label); };
    await tab('Working habits');
    await tab('Working habits');
    const card = q('[data-tai-habit="hab-1"]')!; assert.ok(card, 'her habit is a card');
    assert.match(card.textContent!, /Keep answers to two sentences/); assert.match(card.textContent!, /From 2 conversations, 4 turns/, 'its evidence'); assert.match(card.textContent!, /watching: 7 of 25 turns seen/, 'its watch progress');
    assert.ok(q('[data-tai-habit-undo]', card) && q('[data-tai-habit-delete]', card));
    await click(q('[data-tai-habit-undo]', card));
    assert.deepEqual(posts, [{ path: '/tai/sleep/undo', body: { changeId: 'chg-1' } }], 'Undo calls undo (never again)');
    assert.match(q('[data-tai-habits-empty]')!.textContent!, /^No habits yet\./); assert.equal(q('[data-tai-habits-empty]')!.textContent, HABITS_EMPTY);
    assert.equal(HABITS_EMPTY, 'No habits yet. She forms one when you steer her the same way in two conversations.', 'the empty text, as asked');
    habits = [habit]; posts.length = 0;
    await view('What TIA knows'); await click(qa('button').find(b => b.textContent === 'Refresh')); await settle(100); await tab('Working habits');
    await click(q('[data-tai-habit-delete]', q('[data-tai-habit="hab-1"]')!));
    assert.deepEqual(posts, [{ path: '/tai/sleep/habit-delete', body: { changeId: 'chg-1' } }], 'Delete calls habit-delete (it may form again)');
    await view('Manage & export'); assert.doesNotMatch(host.textContent!, /Browser copy/, 'the retired browser copy has no card');
  } finally { await act(async () => root.render(<></>)); setSleepTransportForTests(null); }
});

/* ── Session usage ──────────────────────────────────────────────────────────────────────────────────────────────── */
await provesAsync({ claim: undefined as never, id: 'v6883.g2.session_usage_follows_the_brain_that_answered', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiSessionUsage (brainOfTurn): MLX fields only for Qwen' }, async () => {
  const at = Date.now();
  const sessionWith = (route: Record<string, unknown>) => ({ ...newTaiSession({ sessionId: 'usage', mode: 'qwen-apple', at }), state: 'listening', turns: [
    { id: 'u', role: 'user', source: 'typed', text: 'hi', status: 'final', startedAt: at, updatedAt: at, revisions: [] },
    { id: 'a', role: 'assistant', responseId: 'r', source: 'qwen-local', generatedText: 'Sure.', route, startedAt: at, updatedAt: at, generationReceipt: { outputTokens: 12, firstGeneratedTokenMs: 300, completionMs: 900, mlxPeakMemoryGb: 4.2 } }] }) as never;
  const text = async (route: Record<string, unknown>) => { await act(async () => root.render(<TaiSessionUsage session={sessionWith(route)} />)); return host.textContent ?? ''; };
  const pcc = await text({ answeredBy: 'qwen', deepBrain: 'pcc' });
  assert.match(pcc, /Last answered by Apple’s private cloud/); assert.doesNotMatch(pcc, /MLX|Qwen|Output tokens/, 'a private-cloud reply shows no MLX or Qwen fields');
  assert.match(pcc, /\$0 to LocAI/);
  const apple = await text({ answeredBy: 'apple' });
  assert.match(apple, /Last answered by Apple’s model on this Mac/); assert.doesNotMatch(apple, /MLX/);
  const qwen = await text({ answeredBy: 'qwen' });
  assert.match(qwen, /Qwen on this Mac/); assert.match(qwen, /MLX peak allocation/); assert.match(qwen, /4\.2 GB/, 'Qwen shows its MLX fields');
  assert.doesNotMatch(await text({ answeredBy: 'qwen', deepBrain: 'pcc' }), /Qwen \+ Apple Intelligence/);
  await act(async () => root.render(<></>));
});

/* ── The shared setting row, beside its label ───────────────────────────────────────────────────────────────────── */
await provesAsync({ claim: undefined as never, id: 'v6883.g2.setting_row_beside_puts_the_control_on_the_label_line', evidence: ['mounted-ui'], sourceRef: 'ui SettingRow under SettingLayout kind="beside"' }, async () => {
  const row = () => <SettingRow label="Also check Qwen" help="Runs the same questions on Qwen too." control={<Toggle label="Also check Qwen" checked onChange={() => undefined} showState={false} />} />;
  await act(async () => root.render(<SettingLayout kind="beside">{row()}</SettingLayout>));
  const beside = q('.ui-setting-row')!;
  assert.equal(beside.dataset.settingLayout, 'beside'); assert.ok(q(':scope > .ui-setting-head [role="switch"]', beside), 'the control is inside .ui-setting-head, with the label');
  assert.ok(q(':scope > .ui-setting-head .ui-setting-label', beside)); assert.ok(q(':scope > p.ui-setting-help', beside), 'the help is under it, at the full width');
  await act(async () => root.render(row()));
  const plain = q('.ui-setting-row')!;
  assert.equal(plain.dataset.settingLayout, undefined, 'outside TIA\'s pages the row is unchanged'); assert.equal(q('.ui-setting-head', plain), null); assert.ok(q(':scope > .ui-setting-control [role="switch"]', plain), 'the control stays in its own column');
  await act(async () => root.render(<></>));
});

await act(async () => root.unmount()); host.remove();
setActivityTransportForTests(null); setMemoryTransportForTests(null); setNativeTransportForTests(null); globalThis.fetch = realFetch;
services.shutdown(); await services.tai?.native.shutdown(); await new Promise<void>(r => server.close(() => r()));
finishEvidenceSuite('v6.8.8.3 corrective G2 — Activity strip and inspector, Conversations, Abilities cards, Memory tabs and habits, session usage, setting rows (no pixels claimed)');
