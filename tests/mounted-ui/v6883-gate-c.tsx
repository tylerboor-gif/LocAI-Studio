// v6.8.8.3 Gate C, mounted (layout updated by corrective G2): TIA › Activity is a day timeline (seven days on the page, the
// older ones in an "All N days" popover; one ChipFilter row only for what is in the list; a search box) and a read carries no
// outcome badge; Conversations are one row each (the title Apple's model gave, else the first words; who answered; per-row
// Open · Export · Delete with a confirm; five on the page, "Show all" opens them in a popover with its own search); the
// Keep settings (now cards in Abilities) change retention through the stores. Real components against the fixture launcher ($0, no model, no network).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createServer } from 'node:http';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { TaiActivityLedger, quietRead, DAYS_SHOWN } from '../../src/components/TaiActivityLedger';
import { TaiTranscriptHistory, CONVERSATIONS_SHOWN, conversationLabel, conversationHue } from '../../src/components/TaiTranscriptHistory';
import { TaiKeepSettings } from '../../src/components/TaiKeepSettings';
import { newTaiSession } from '../../src/utils/tai/sessionProtocol';
import { saveTaiTranscript, taiHistoryIndex, setTaiHistoryPreferences, deleteTaiTranscripts } from '../../src/utils/tai/transcriptStore';
import { setActivityTransportForTests, activityAppend, activityEvent, activityList, activityDelete, activityStatus, type ActivityEntryInput } from '../../src/utils/tai/activity/client';
import { setMemoryTransportForTests, memoryPut } from '../../src/utils/tai/memory/client';
import { resetPendingActivityForTests } from '../../src/utils/tai/capabilities/pendingActivity';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const host = document.createElement('div'); document.body.appendChild(host);
const root = createRoot(host);
const q = (sel: string, within: ParentNode = host) => within.querySelector(sel) as HTMLElement | null;
const qa = (sel: string, within: ParentNode = host) => Array.from(within.querySelectorAll(sel)) as HTMLElement[];
const button = (label: string, within: ParentNode = host) => (Array.from(within.querySelectorAll('button')) as HTMLButtonElement[]).find(b => b.textContent?.trim() === label)!;
const settle = (ms = 60) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const click = async (el: Element | null | undefined) => { assert.ok(el, 'something to click'); await act(async () => { (el as HTMLElement).click(); }); await settle(); };
const chip = (group: string, id: string) => q(`[role="radiogroup"][aria-label="${group}"] [data-segment="${id}"]`) as HTMLButtonElement | null;
const segments = (group: string) => qa(`[role="radiogroup"][aria-label="${group}"] [role="radio"]`).map(e => e.dataset.segment);

const escape = (el: EventTarget) => { const e = document.createEvent('Event') as Event & { key: string }; e.initEvent('keydown', true, true); Object.defineProperty(e, 'key', { value: 'Escape' }); el.dispatchEvent(e); };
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

const DAY = 86_400_000, NOON = (() => { const d = new Date(); d.setHours(12, 0, 0, 0); return d.getTime(); })();
const base = (o: Partial<ActivityEntryInput> & { createdAt?: number }): ActivityEntryInput => ({ id: `act-${Math.random().toString(36).slice(2, 10)}`, capabilityId: 'minutes.notes-send', title: 'Save to Apple Notes', method: 'shortcut', effect: 'create', status: 'ran', reason: 'ran',
  why: { turnId: 'turn-1', sessionId: 's', paraphrase: 'Save “Smoke” to Notes', requestedBy: 'owner-intent' }, where: { app: 'senses', shortcut: 'TAI Save to Notes', module: 'shortcuts' }, approval: { policy: 'free', by: 'policy', at: NOON, what: 'text' },
  inputs: 'text', verification: { spec: 'notes.read · text-match', channel: 'independent' }, duplicateKey: null, undo: null, evidence: null, money: null, globalLedgerRefs: [], ...o } as ActivityEntryInput);
const wipeActivity = async () => { const all = await activityList({ limit: 500 }); if (all.length) await activityDelete(all.map(e => e.id)); resetPendingActivityForTests(); };
const showLedger = async () => { await act(async () => root.render(<TaiActivityLedger />)); await settle(120); };
const hideAll = () => act(async () => root.render(<></>));

try {
  proves({ claim: undefined as never, id: 'v6883.c.quiet_read_is_a_read_that_ran', evidence: 'production-behavior', sourceRef: 'TaiActivityLedger.quietRead' }, () => {
    assert.equal(quietRead({ effect: 'read', status: 'ran' }), true);
    for (const e of [{ effect: 'read', status: 'failed' }, { effect: 'read', status: 'uncertain' }, { effect: 'read', status: 'refused' }, { effect: 'create', status: 'ran' }, { effect: 'send', status: 'ran' }, { effect: 'interact', status: 'ran' }] as const) assert.equal(quietRead(e as never), false, `${e.effect}/${e.status}`);
  });

  await provesAsync({ claim: ['v6862.activity_ledger'], id: 'v6883.c.reads_carry_no_outcome_chip_and_a_non_read_still_does', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiActivityLedger outcomeKey / quietRead ← launcher /tai/activity' }, async () => {
    await wipeActivity();
    const page = await activityAppend(base({ capabilityId: 'browser.read', title: 'Read apple.com', effect: 'read', method: 'locai-browser', verification: { spec: null, channel: null }, createdAt: NOON - 5000 }));
    const step = await activityAppend(base({ capabilityId: 'browser.open', title: 'Opened Apple', effect: 'read', method: 'locai-browser', verification: { spec: 'frame', channel: 'locai' }, createdAt: NOON - 4000 }));
    await activityEvent(step.id, 'verification', { outcome: 'verified', reason: 'LocAI captured the page itself', evidenceRefs: [] });
    const failedRead = await activityAppend(base({ capabilityId: 'browser.read', title: 'Read a page that failed', effect: 'read', status: 'failed', method: 'locai-browser', verification: { spec: null, channel: null }, createdAt: NOON - 3000 }));
    const sent = await activityAppend(base({ capabilityId: 'mail.send', title: 'Send a note', effect: 'send', verification: { spec: null, channel: null }, createdAt: NOON - 2000 }));
    await activityEvent(sent.id, 'verification', { outcome: 'unverified', reason: 'No verifier for this capability.', evidenceRefs: [] });
    const made = await activityAppend(base({ title: 'Save to Apple Notes', effect: 'create', createdAt: NOON - 1000 }));
    await activityEvent(made.id, 'verification', { outcome: 'verified', reason: 'Found through notes.read.', evidenceRefs: ['check:notes.read'] });
    await showLedger();
    const outcome = (id: string) => q(`[data-tai-activity-entry="${id}"] [data-tai-activity-outcome]`)?.textContent ?? null;
    assert.equal(outcome(page.id), null, 'a web read that ran has no outcome chip');
    assert.equal(outcome(step.id), null, 'a browser step that ran has none either, although its record resolved');
    assert.equal(outcome(failedRead.id), 'Failed', 'a read that failed still says so');
    assert.equal(outcome(sent.id), 'Unverified · no verifier', 'a send with no verifier keeps its honest outcome');
    assert.equal(outcome(made.id), 'Verified');
    assert.doesNotMatch(q(`[data-tai-activity-entry="${page.id}"]`)!.textContent!, /Unverified|no verifier|Uncertain/, 'nothing alarming on a read');
    assert.equal(q(`[data-tai-activity-entry="${page.id}"] .ui-dot`)!.dataset.hue, 'read', 'the row still says what it was (its kind colour)');
    await hideAll();
  });

  await provesAsync({ claim: ['v6862.activity_ledger'], id: 'v6883.c.timeline_shows_seven_days_and_the_rest_in_all_days', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiActivityLedger DAYS_SHOWN + the "All N days" popover (no Later/Earlier paging)' }, async () => {
    assert.equal(DAYS_SHOWN, 7);
    await wipeActivity();
    for (let d = 0; d < 10; d++) await activityAppend(base({ title: `Day ${d} note`, createdAt: NOON - d * DAY, id: `act-day-${d}`, verification: { spec: null, channel: null } }));
    await showLedger();
    assert.equal(qa('.tai-activity-rows > [data-tai-activity-day]').length, 7, 'at most seven days on the page');   // s9 Gate C (C4, rule 19): the days sit in .tai-activity-rows
    assert.ok(!q('[data-tai-activity-pager]'), 'no Later/Earlier paging');
    assert.ok(q('[data-tai-activity-entry="act-day-0"]') && !q('[data-tai-activity-entry="act-day-1"]'), 'only today is open; the other days are one summary line each');
    const all = q('[data-tai-activity-all-days]')!; assert.ok(all, 'older days are behind "All 10 days"'); assert.equal(all.textContent, 'All 10 days');
    await click(all);
    const pop = q('[data-tai-activity-days-popover]')!; assert.ok(pop, 'a popover');
    assert.equal(qa('[data-tai-activity-day]', pop).length, 10, 'every day is in it');
    await click(qa('[data-tai-activity-day]', pop)[9]!.querySelector('.tai-activity-dayline'));
    assert.ok(q('[data-tai-activity-entry="act-day-9"]', pop), 'a day opens in place inside the popover');
    await act(async () => { escape(pop); }); await settle();
    assert.ok(!q('[data-tai-activity-days-popover]'), 'Escape closes it');
    // search narrows to the matching day; a short list has no "All days" button
    await act(async () => { const f = q('[data-tai-activity-search]') as HTMLInputElement; const key = Object.keys(f).find(k => k.startsWith('__reactProps'))!; (f as unknown as Record<string, { onChange: (e: unknown) => void }>)[key]!.onChange({ target: { value: 'day 8' } }); }); await settle();
    assert.equal(qa('[data-tai-activity-day]').length, 1, 'search finds the one day');
    await click(q('[data-tai-activity-day] .tai-activity-dayline'));
    assert.deepEqual(qa('[data-tai-activity-entry]').map(e => e.dataset.taiActivityEntry), ['act-day-8'], 'search finds the one entry');
    assert.ok(!q('[data-tai-activity-all-days]'), 'no "All days" for one day');
    await hideAll();
  });

  await provesAsync({ claim: ['v6862.activity_ledger'], id: 'v6883.c.one_chip_row_only_for_what_is_in_the_list', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiActivityLedger ChipFilter (one row; shown only with more than All)' }, async () => {
    const chipIds = () => qa('[role="radiogroup"][aria-label="Show"] [data-chip]').map(e => e.dataset.chip);
    const none = { spec: null, channel: null };
    await wipeActivity();
    await activityAppend(base({ title: 'Only one kind', effect: 'create', createdAt: NOON, id: 'act-chip-one', verification: none }));
    await showLedger();
    assert.deepEqual(chipIds(), ['all', 'create'], 'one kind present: All and that kind, nothing else');
    assert.ok(q('[data-tai-activity-search]'), 'the search box is always there');
    assert.ok(!q('[role="radiogroup"][aria-label="Kind"]') && !q('[role="radiogroup"][aria-label="Outcome"]'), 'the two old rows are gone');
    await hideAll(); await wipeActivity(); await showLedger();
    assert.ok(!q('[role="radiogroup"][aria-label="Show"]'), 'an empty list has no chips at all');
    await hideAll();
    await activityAppend(base({ title: 'Only one kind', effect: 'create', createdAt: NOON, id: 'act-chip-one', verification: none }));
    await activityAppend(base({ title: 'A read', effect: 'read', method: 'locai-browser', verification: none, createdAt: NOON - 10, id: 'act-chip-two' }));
    await activityAppend(base({ title: 'A refused spend', effect: 'spend', status: 'refused', approval: null, verification: none, createdAt: NOON - 20, id: 'act-chip-three' }));
    await showLedger();
    assert.deepEqual(chipIds(), ['all', 'read', 'create', 'spend'], 'one row: All, then exactly the kinds present');
    assert.equal(qa('[role="radiogroup"]').filter(g => /^(Show|Kind|Outcome)$/.test(g.getAttribute('aria-label') ?? '')).length, 1, 'a single chip row');
    await click(q('[data-chip="read"]'));
    assert.deepEqual(qa('[data-tai-activity-entry]').map(e => e.dataset.taiActivityEntry), ['act-chip-two']);
    await click(q('[data-chip="spend"]'));
    assert.deepEqual(qa('[data-tai-activity-entry]').map(e => e.dataset.taiActivityEntry), ['act-chip-three'], 'the kind chip filters');
    await hideAll(); await wipeActivity();
  });

  /* ── Conversations ── */
  const at = Date.now();
  const turns = (id: string, text: string, route: Record<string, unknown> | null) => [{ id: `${id}-u`, role: 'user', source: 'typed', text, status: 'final', startedAt: at, updatedAt: at, revisions: [] },
    { id: `${id}-a`, role: 'assistant', responseId: `${id}-r`, source: 'qwen-local', generatedText: 'Sure.', route, startedAt: at, updatedAt: at }];
  const session = (id: string, text: string, route: Record<string, unknown> | null) => ({ ...newTaiSession({ sessionId: id, mode: 'qwen-apple', at }), turns: turns(id, text, route) }) as never;
  const wipeHistory = async () => { const i = await taiHistoryIndex(); if (i.entries.length) await deleteTaiTranscripts(i.entries.map(e => e.id)); };
  const current = newTaiSession({ sessionId: 'now', mode: 'text', at });
  const showHistory = async () => { await act(async () => root.render(<TaiTranscriptHistory session={current} flush={async () => {}} />)); await settle(150); };

  await provesAsync({ claim: undefined as never, id: 'v6883.c.conversation_rows_title_brains_and_actions', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiTranscriptHistory ← transcriptStore (brains, summaryTitle) ← memory episode subject (the noticer)' }, async () => {
    await wipeHistory();
    await setTaiHistoryPreferences({ enabled: true, maxSessions: 50, maxAgeDays: 0 });
    await saveTaiTranscript(session('c-titled', 'plan the studio move for next week please', { answeredBy: 'qwen', deepBrain: 'pcc' }), at);
    await saveTaiTranscript(session('c-plain', 'what is the weather like in Nashville today', { answeredBy: 'apple' }), at - 1000);
    await saveTaiTranscript(session('c-first', 'remind me about the dentist on Tuesday morning', null), at - 2000);
    // The noticer's episodes (the launcher's list, scripted: only LocAI's noticer may write one): the first carries a title as its
    // subject, the older one only a summary, whose first sentence names the conversation.
    const episode = (id: string, text: string, subject?: string) => ({ id: `mem-${id}`, text, kind: 'episode', source: 'tai-noticed', subject, sourceRefs: [`transcript:${id}`, 'restricted:none'], createdAt: at, updatedAt: at });
    setMemoryTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => String(input).includes('/tai/memory/list')
      ? Response.json({ memories: [episode('c-titled', 'Ty and TIA planned the studio move for next week and settled on Friday.', 'Studio move plan'), episode('c-plain', 'Ty asked about the weather in Nashville. It is sunny and warm.')] })
      : localFetch(input, init)) as typeof fetch);
    await showHistory();
    for (let i = 0; i < 20 && q('[data-tai-history-row="c-titled"]')?.dataset.titled !== 'apple'; i++) await settle(60);
    const titled = q('[data-tai-history-row="c-titled"]')!, plain = q('[data-tai-history-row="c-plain"]')!;
    assert.equal(qa('[data-tai-history-row]').length, 3, 'one row each');
    const first = q('[data-tai-history-row="c-first"]')!;
    assert.equal(q('.tai-history-title', first)!.textContent, 'remind me about the dentist on Tuesday morning', 'with no episode yet: the first words');
    assert.equal(first.dataset.titled, 'first-words');
    assert.doesNotMatch(q('[data-tai-history-brains]', first)!.textContent!, /Qwen \+ Apple Intelligence/, 'never the mode name "Qwen + Apple Intelligence" (an unlabeled hybrid conversation says TIA; see conversation_label_follows_who_answered)');
    assert.equal(q('.tai-history-title', titled)!.textContent, 'Studio move plan', 'the title Apple\'s model gave wins over the first words');
    assert.equal(titled.dataset.titled, 'apple');
    assert.equal(q('.tai-history-title', plain)!.textContent, 'Ty asked about the weather in Nashville', 'an episode with no title: its summary\'s first sentence');
    assert.equal(plain.dataset.titled, 'apple');
    assert.match(q('[data-tai-history-brains]', titled)!.textContent!, /^Private cloud$/, 'who answered, from the turns');
    assert.match(q('.tai-history-gist', titled)!.textContent!, /^Private cloud · Ty and TIA planned the studio move/, 'a one-line gist from the noticer\'s episode');
    assert.doesNotMatch(titled.textContent!, /Qwen/, 'never the mode name on a private-cloud conversation');
    assert.match(q('[data-tai-history-brains]', plain)!.textContent!, /^Apple on device$/);
    assert.equal(qa('[data-tai-history-export]', titled).length, 1, 'its own Export'); assert.equal(qa('[data-tai-history-export]').length, 3, 'one per row, not one under every row plus another');
    assert.deepEqual(qa('.tai-history-actions button', titled).map(b => b.textContent), ['Open', 'Export', 'Delete'], 'three labelled pills in one row');
    assert.ok(!q('button[aria-label="Export conversation"]'), 'no whole-list export button on the page');
    // Delete asks first, and Keep leaves it
    await click(q('button[aria-label^="Delete Studio move plan"]', titled));
    assert.ok(button('Delete', titled) && button('Keep', titled), 'a confirm on the row');
    await click(button('Keep', titled));
    assert.equal(qa('[data-tai-history-row]').length, 3, 'Keep deletes nothing');
    await click(q('button[aria-label^="Delete Ty asked about the weather"]', plain)); await click(button('Delete', q('[data-tai-history-row="c-plain"]')!));
    for (let i = 0; i < 10 && q('[data-tai-history-row="c-plain"]'); i++) await settle(60);
    assert.deepEqual(qa('[data-tai-history-row]').map(e => e.dataset.taiHistoryRow), ['c-titled', 'c-first'], 'Delete removed only that conversation');
    assert.ok(!(await taiHistoryIndex()).entries.some(e => e.id === 'c-plain'));
    await hideAll(); await wipeHistory();
  });

  await provesAsync({ claim: undefined as never, id: 'v6883.c.conversations_five_on_the_page_and_show_all_in_a_popover', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiTranscriptHistory CONVERSATIONS_SHOWN + Show all popover + its search' }, async () => {
    assert.equal(CONVERSATIONS_SHOWN, 5);
    await wipeHistory(); await setTaiHistoryPreferences({ enabled: true, maxSessions: 50, maxAgeDays: 0 });
    for (let i = 0; i < 11; i++) await saveTaiTranscript(session(`p-${i}`, `topic number ${i} ${i === 3 ? 'unicorn' : 'plain'}`, { answeredBy: 'apple' }), at - i * 1000);
    await showHistory();
    assert.equal(qa('[data-tai-history-row]').length, 5, 'five rows on the page');
    assert.ok(!q('[data-tai-history-pager]'), 'no Newer/Older paging');
    const all = q('[data-tai-history-show-all]')!; assert.ok(all); assert.equal(all.textContent, 'Show all 11');
    await click(all);
    const pop = q('[data-tai-history-popover]')!; assert.ok(pop, 'Show all opens a popover');
    assert.equal(qa('[data-tai-history-row]', pop).length, 11, 'every conversation, in the same rows');
    assert.equal(qa('[data-tai-history-row]').length, 16, 'and the page still shows its own five');
    await act(async () => { const f = q('[data-tai-history-search]', pop) as HTMLInputElement; const key = Object.keys(f).find(k => k.startsWith('__reactProps'))!; (f as unknown as Record<string, { onChange: (e: unknown) => void }>)[key]!.onChange({ target: { value: 'unicorn' } }); }); await settle();
    assert.deepEqual(qa('[data-tai-history-row]', q('[data-tai-history-popover]')!).map(e => e.dataset.taiHistoryRow), ['p-3'], 'the popover has its own search');
    assert.equal(qa('[data-tai-history-row]').length, 6, 'the page behind it is not filtered');
    await act(async () => { escape(q('[data-tai-history-popover]')!); }); await settle();
    assert.ok(!q('[data-tai-history-popover]'), 'Escape closes it');
    await hideAll(); await wipeHistory();
  });

  await provesAsync({ claim: undefined as never, id: 'v6883.c.conversation_label_follows_who_answered', evidence: ['production-behavior'], sourceRef: 'TaiTranscriptHistory.conversationLabel / conversationHue' }, async () => {
    assert.equal(conversationLabel({ mode: 'qwen-apple' }), 'TIA', 'a hybrid conversation with no brains on record is TIA');
    assert.equal(conversationLabel({ mode: 'qwen-apple', brains: [] }), 'TIA');
    assert.doesNotMatch(conversationLabel({ mode: 'qwen-apple' }), /Qwen|Apple Intelligence/);
    assert.equal(conversationLabel({ mode: 'qwen-apple', brains: ['Private cloud'] }), 'Private cloud');
    assert.equal(conversationLabel({ mode: 'qwen-apple', brains: ['Apple on device', 'Qwen'] }), 'Apple on device and Qwen');
    // v6.8.8.9 s9 (B2), rule 19: each dot wears its brain's own tint from the one list (brainHue): the private cloud and Apple on this Mac share Apple's.
    assert.equal(conversationHue({ brains: ['Private cloud'] }), 'tint-apple'); assert.equal(conversationHue({ brains: ['Apple on device'] }), 'tint-apple');
    assert.equal(conversationHue({ brains: ['Qwen'] }), 'tint-qwen'); assert.equal(conversationHue({}), 'unknown');
  });

  await provesAsync({ claim: undefined as never, id: 'v6883.c.keep_cards_change_retention_through_the_stores', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiKeepSettings → transcriptStore.setTaiHistoryPreferences · activity/client.activitySetRetention' }, async () => {
    await wipeHistory(); await setTaiHistoryPreferences({ enabled: true, maxSessions: 20, maxAgeDays: 0 });
    await act(async () => root.render(<TaiKeepSettings />)); await settle(150);
    assert.ok(!q('.ui-disclosure-button') && !q('details'), 'no caret fold: the settings are cards');
    for (let i = 0; i < 10 && !q('[role="switch"][aria-label="Keep conversations"]'); i++) await settle(60);
    const keep = () => q('[role="switch"][aria-label="Keep conversations"]')!;
    assert.equal(keep().getAttribute('aria-checked'), 'true');
    assert.ok(!q('select'), 'no native select'); assert.ok(!q('input[type="checkbox"]'), 'no checkbox');
    await click(chip('Conversations kept', '10')); assert.equal((await taiHistoryIndex()).preferences.maxSessions, 10);
    await click(chip('Conversation age limit', '30')); assert.equal((await taiHistoryIndex()).preferences.maxAgeDays, 30);
    for (let i = 0; i < 10 && !chip('Activity kept for', '1-year'); i++) await settle(60);
    await click(chip('Activity kept for', '1-year')); assert.equal((await activityStatus()).retention, '1-year', 'activity retention is the store\'s');
    assert.equal(chip('Activity kept for', '1-year')!.getAttribute('aria-checked'), 'true');
    await click(chip('Activity kept for', 'forever')); assert.equal((await activityStatus()).retention, 'forever');
    await click(keep()); assert.equal((await taiHistoryIndex()).preferences.enabled, false, 'Keep conversations off is saved');
    assert.equal(keep().getAttribute('aria-checked'), 'false');
    await setTaiHistoryPreferences({ enabled: true, maxSessions: 20, maxAgeDays: 0 }); await hideAll();
  });
} finally {
  await act(async () => root.unmount()); host.remove();
  setActivityTransportForTests(null); setMemoryTransportForTests(null); globalThis.fetch = realFetch;
  services.shutdown(); await services.tai?.native.shutdown(); await new Promise<void>(r => server.close(() => r()));
}
finishEvidenceSuite('v6.8.8.3 Gate C — Activity timeline, Conversations rows and What TIA keeps (fixture launcher; no pixels claimed)');
