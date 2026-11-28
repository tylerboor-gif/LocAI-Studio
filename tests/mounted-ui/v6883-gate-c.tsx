// v6.8.8.3 Gate C, mounted: TIA › Activity is a day timeline (seven days a page, Kind and Outcome chips only for what is in
// the list, a search box) and a read carries no outcome badge; Conversations are one row each (the title Apple's model gave,
// else the first words; who answered; per-row Export and Delete with a confirm; eight to a page; search); "What TIA keeps"
// changes retention through the stores. Real components against the fixture launcher ($0, no model, no network).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createServer } from 'node:http';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { TaiActivityLedger, quietRead, DAYS_SHOWN } from '../../src/components/TaiActivityLedger';
import { TaiTranscriptHistory, CONVERSATIONS_SHOWN } from '../../src/components/TaiTranscriptHistory';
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
    assert.equal(q(`[data-tai-activity-entry="${page.id}"] [data-effect]`)!.textContent, 'Reads', 'the row still says what it was');
    await hideAll();
  });

  await provesAsync({ claim: ['v6862.activity_ledger'], id: 'v6883.c.timeline_pages_seven_days_at_a_time', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiActivityLedger DAYS_SHOWN + Later/Earlier pager' }, async () => {
    assert.equal(DAYS_SHOWN, 7);
    await wipeActivity();
    for (let d = 0; d < 10; d++) await activityAppend(base({ title: `Day ${d} note`, createdAt: NOON - d * DAY, id: `act-day-${d}` }));
    await showLedger();
    assert.equal(qa('[data-tai-activity-day]').length, 7, 'at most seven days on screen');
    assert.ok(q('[data-tai-activity-entry="act-day-0"]') && !q('[data-tai-activity-entry="act-day-7"]'), 'newest first');
    const pager = q('[data-tai-activity-pager]')!; assert.ok(pager, 'a pager appears when there are more days');
    assert.equal(button('Later', pager).disabled, true, 'nothing newer than the newest page'); assert.equal(button('Earlier', pager).disabled, false);
    await click(button('Earlier', pager));
    assert.equal(qa('[data-tai-activity-day]').length, 3, 'the rest on the next page');
    assert.ok(q('[data-tai-activity-entry="act-day-9"]') && !q('[data-tai-activity-entry="act-day-0"]'));
    assert.equal(button('Earlier', q('[data-tai-activity-pager]')!).disabled, true);
    await click(button('Later', q('[data-tai-activity-pager]')!));
    assert.equal(qa('[data-tai-activity-day]').length, 7, 'and back');
    // search narrows to matching days, and a short list has no pager
    await act(async () => { const f = q('[data-tai-activity-search]') as HTMLInputElement; const key = Object.keys(f).find(k => k.startsWith('__reactProps'))!; (f as unknown as Record<string, { onChange: (e: unknown) => void }>)[key]!.onChange({ target: { value: 'day 8' } }); }); await settle();
    assert.deepEqual(qa('[data-tai-activity-entry]').map(e => e.dataset.taiActivityEntry), ['act-day-8'], 'search finds the one entry');
    assert.ok(!q('[data-tai-activity-pager]'), 'no pager for one page');
    await hideAll();
  });

  await provesAsync({ claim: ['v6862.activity_ledger'], id: 'v6883.c.chips_appear_only_for_what_is_in_the_list', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiActivityLedger kinds / outcomes chips (Segmented, shown only with more than All)' }, async () => {
    await wipeActivity();
    await activityAppend(base({ title: 'Only one kind', effect: 'create', createdAt: NOON, id: 'act-chip-one' }));
    await showLedger();
    assert.deepEqual(segments('Kind'), ['all', 'create'], 'one kind present: All and that kind, nothing else');
    assert.equal(segments('Outcome').length, 2, 'All and the one outcome there is');
    assert.ok(q('[data-tai-activity-search]'), 'the search box is always there');
    await hideAll(); await wipeActivity(); await showLedger();
    assert.ok(!q('[role="radiogroup"][aria-label="Kind"]') && !q('[role="radiogroup"][aria-label="Outcome"]'), 'an empty list has no chips at all');
    await hideAll();
    await activityAppend(base({ title: 'Only one kind', effect: 'create', createdAt: NOON, id: 'act-chip-one' }));
    await hideAll();
    await activityAppend(base({ title: 'A read', effect: 'read', method: 'locai-browser', verification: { spec: null, channel: null }, createdAt: NOON - 10, id: 'act-chip-two' }));
    await activityAppend(base({ title: 'A refused spend', effect: 'spend', status: 'refused', approval: null, verification: { spec: null, channel: null }, createdAt: NOON - 20, id: 'act-chip-three' }));
    await showLedger();
    assert.deepEqual(segments('Kind'), ['all', 'create', 'read', 'spend'], 'Kind lists exactly the kinds present, All first');
    assert.ok(!segments('Outcome').includes('failed') && !segments('Outcome').includes('declined'), 'and no outcome that is not there');
    assert.ok(segments('Outcome').includes('refused'));
    await click(chip('Kind', 'read'));
    assert.deepEqual(qa('[data-tai-activity-entry]').map(e => e.dataset.taiActivityEntry), ['act-chip-two']);
    await click(chip('Kind', 'all')); await click(chip('Outcome', 'refused'));
    assert.deepEqual(qa('[data-tai-activity-entry]').map(e => e.dataset.taiActivityEntry), ['act-chip-three'], 'Outcome filters too');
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
    assert.match(q('[data-tai-history-brains]', first)!.textContent!, /^Qwen|^Apple Intelligence|^TIA|^Local|\S/, 'a conversation whose turns do not say keeps the session\'s own name');
    assert.equal(q('.tai-history-title', titled)!.textContent, 'Studio move plan', 'the title Apple\'s model gave wins over the first words');
    assert.equal(titled.dataset.titled, 'apple');
    assert.equal(q('.tai-history-title', plain)!.textContent, 'Ty asked about the weather in Nashville', 'an episode with no title: its summary\'s first sentence');
    assert.equal(plain.dataset.titled, 'apple');
    assert.match(q('[data-tai-history-brains]', titled)!.textContent!, /^Private cloud · /, 'who answered, from the turns');
    assert.doesNotMatch(titled.textContent!, /Qwen/, 'never the mode name on a private-cloud conversation');
    assert.match(q('[data-tai-history-brains]', plain)!.textContent!, /^Apple on device · /);
    assert.equal(qa('button[aria-label="Export"]', titled).length, 1, 'its own Export'); assert.equal(qa('button[aria-label="Export"]').length, 3, 'one per row, not one under every row plus another');
    assert.ok(!q('button[aria-label="Export conversation"]'), 'no whole-list export button');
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

  await provesAsync({ claim: undefined as never, id: 'v6883.c.conversations_eight_to_a_page_and_search', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiTranscriptHistory CONVERSATIONS_SHOWN + Newer/Older + search' }, async () => {
    assert.equal(CONVERSATIONS_SHOWN, 8);
    await wipeHistory(); await setTaiHistoryPreferences({ enabled: true, maxSessions: 50, maxAgeDays: 0 });
    for (let i = 0; i < 11; i++) await saveTaiTranscript(session(`p-${i}`, `topic number ${i} ${i === 3 ? 'unicorn' : 'plain'}`, { answeredBy: 'apple' }), at - i * 1000);
    await showHistory();
    assert.equal(qa('[data-tai-history-row]').length, 8, 'eight rows on the first page');
    const pager = q('[data-tai-history-pager]')!; assert.ok(pager); assert.match(pager.textContent!, /1 of 2/);
    assert.equal(button('Newer', pager).disabled, true);
    await click(button('Older', pager));
    assert.equal(qa('[data-tai-history-row]').length, 3, 'the other three on page two'); assert.match(q('[data-tai-history-pager]')!.textContent!, /2 of 2/);
    await act(async () => { const f = q('[data-tai-history-search]') as HTMLInputElement; const key = Object.keys(f).find(k => k.startsWith('__reactProps'))!; (f as unknown as Record<string, { onChange: (e: unknown) => void }>)[key]!.onChange({ target: { value: 'unicorn' } }); }); await settle();
    assert.deepEqual(qa('[data-tai-history-row]').map(e => e.dataset.taiHistoryRow), ['p-3'], 'search finds it, and goes back to the first page');
    assert.ok(!q('[data-tai-history-pager]'));
    await hideAll(); await wipeHistory();
  });

  await provesAsync({ claim: undefined as never, id: 'v6883.c.what_tia_keeps_changes_retention_through_the_stores', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiKeepSettings → transcriptStore.setTaiHistoryPreferences · activity/client.activitySetRetention' }, async () => {
    await wipeHistory(); await setTaiHistoryPreferences({ enabled: true, maxSessions: 20, maxAgeDays: 0 });
    await act(async () => root.render(<TaiKeepSettings />)); await settle(150);
    assert.ok(!q('[role="switch"][aria-label="Keep conversations"]'), 'a closed fold reads and shows nothing');
    await click(q('[data-tai-keep] .ui-disclosure-button'));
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
