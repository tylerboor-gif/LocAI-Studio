// v6.8.8.8 session 10Z, Gate F (F3 and F6) — the weather card is gone from conversation turns, and the reminder's line and wait.
// F3: the conductor (which wraps every brain in the seat) no longer matches weather|temperature|forecast: a weather question
//     reaches the base responder as the plain text he said, with no card, no evidence and no 'retrieval.weather' dispatch, and a
//     held turn is not made to wait on those words. The file-search branch (unchanged) still raises its card.
// F6: quotedTitle gives one pair of curly quotes whatever the title carries; the reminder's and the calendar's duplicate lines say the
//     title once; the dispatcher asks the duplicate guard BEFORE a card (so he is never shown a card for what will be refused as a
//     duplicate) and again immediately before execution; duplicateConfirmed asks it never.
// Production code: qwenConductor.ts, calendarDraft.ts quotedTitle, reminderCreate.ts proposeReminder, calendarIntent.ts, the REAL
// governed dispatcher. Scripted Qwen over the real launcher + LocAI Senses twin (loopback). Made-up data; fixed clocks. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { setNativeTransportForTests, nativeConsentArm, nativeConsentDisarm } from '../../src/utils/tai/nativeClient';
import { createQwenConductor } from '../../src/utils/tai/qwenConductor';
import { SPOTLIGHT_TOOL_ID } from '../../src/utils/tai/senses/spotlight';
import { getPendingApprovals, settleApproval, subscribeApprovals } from '../../src/utils/toolApproval';
import { dispatchCapability, dispatchLog, setDispatchInputsForTests, resetDispatcherForTests, setDuplicateGuard, registerCapabilityExecutor, type ApprovalAnswer } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { loadShortcutPrefs } from '../../src/utils/tai/shortcutPrefs';
import { loadCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import '../../src/utils/tai/senses/calendar';
import { quotedTitle } from '../../src/utils/tai/senses/calendarDraft';
import { proposeReminder, previewReminder } from '../../src/utils/tai/senses/reminderCreate';
import { addEventFromWords, resetCalendarRequestsForTests } from '../../src/utils/tai/senses/calendarIntent';
import { governorContext } from '../support/governorFixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

// ── F3: the conductor, scripted Qwen as the base responder ───────────────────────────────────────────────────────────
const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_NATIVE_FIXTURE: '1' } as Record<string, string>)[k], platform: 'linux' });
const server = createServer(async (req, res) => { const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(new URL(req.url || '/', 'http://127.0.0.1'), req, json, res))) json(404, {}); });
await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
const port = (server.address() as { port: number }).port;
setNativeTransportForTests(((input: string, init?: RequestInit) => fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch);
const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', contextTokens: 16384, fixture: false, configSha256: 'a'.repeat(64) };
const sent: Array<Record<string, any>> = [];
let externalFetches = 0;
const qwenFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input), body = init?.body ? JSON.parse(String(init.body)) : {};
  if (!url.startsWith('/launcher/tai/local/')) { externalFetches++; throw new Error(`no network in this test: ${url}`); }
  if (url.endsWith('/status')) return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true }, health: { identity } });
  if (!url.endsWith('/generate')) return Response.json({ ok: true });
  sent.push(body);
  return new Response([{ type: 'started', identity }, { type: 'text', text: 'Plain answer.' }, { type: 'completed', metrics: {} }].map(p => JSON.stringify({ ...p, requestId: body.requestId })).join('\n') + '\n');
}) as typeof fetch;
const folder = mkdtempSync(join(tmpdir(), 'locai-owner-folder-')); writeFileSync(join(folder, 'Nashville Mix v2.wav'), 'x');
const conductor = createQwenConductor({ getEvidenceContext: () => governorContext, fetchImpl: qwenFetch });
await conductor.prepare!(new AbortController().signal);
const lastUser = () => sent.at(-1)!.messages.at(-1).content as string;
const nextApproval = () => new Promise<ReturnType<typeof getPendingApprovals>[number]>(resolve => {
  const check = () => { const p = getPendingApprovals().find(a => a.provider === 'tai-local'); if (p) { off(); resolve(p); } };
  const off = subscribeApprovals(check); check();
});
let approvalsRaised = 0; const offCount = subscribeApprovals(() => { approvalsRaised = Math.max(approvalsRaised, getPendingApprovals().length); });
const settleTicks = (ms = 30) => new Promise(r => setTimeout(r, ms));

try {
  await provesAsync({ claim: undefined as never, id: 'v6888.s10z.f3.a_weather_question_reaches_the_brain_as_his_plain_words_with_no_card_no_evidence_and_no_weather_dispatch', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'qwenConductor.ts respond (the weather|temperature|forecast branch removed; every brain is wrapped by it, host.ts responderOf)' }, async () => {
    const logBefore = dispatchLog().length;
    let turn = 0;
    for (const said of ["What's the weather today?", "What's the temperature in the garden?", 'Will the forecast change?']) {
      const before = sent.length;
      const reply = await conductor.respond(said, { turnIndex: ++turn, currentTurnId: `wx-${turn}` });
      assert.equal(reply, 'Plain answer.');
      assert.equal(sent.length, before + 1, 'the base was asked once');
      assert.ok(lastUser().endsWith(`Ty asks: ${said}`), 'exactly the text he said (the base adds only its own clock line before it)'); assert.equal(lastUser().split('Ty asks:').length, 2);
      assert.doesNotMatch(lastUser(), /APPLICATION-RETRIEVED EVIDENCE/);
      assert.doesNotMatch(JSON.stringify(sent.at(-1)), /latitude|longitude|Open-Meteo|No weather retrieval was authorized/i);
      assert.equal(getPendingApprovals().length, 0, 'no approval pending');
    }
    assert.equal(approvalsRaised, 0, 'requestToolApproval was never called');
    assert.equal(externalFetches, 0, 'no Open-Meteo or any other network read');
    assert.equal(dispatchLog().slice(logBefore).filter(e => (e as { id?: string }).id === 'retrieval.weather' || /retrieval\.weather/.test(JSON.stringify(e))).length, 0, 'no retrieval.weather dispatch');
  });

  await provesAsync({ claim: undefined as never, id: 'v6888.s10z.f3.a_held_turn_is_not_made_to_wait_on_weather_words_but_the_other_branches_still_wait', evidence: ['production-behavior'], sourceRef: 'qwenConductor.ts respond: the context.hold wait names model advice and file search only' }, async () => {
    let release!: () => void, release2!: () => void; const hold = new Promise<void>(r => { release = r; });
    const hold2 = new Promise<void>(r => { release2 = r; });
    const before = sent.length;
    // A weather word under a hold: the conductor does not wait for the hold (the base is asked while it is still pending).
    const weather = conductor.respond("What's the weather today?", { turnIndex: 10, currentTurnId: 'wx-hold', hold });
    await settleTicks(60);
    assert.equal(sent.length, before + 1, 'the base was asked while the hold was still pending');
    // (The base itself, as ever, passes nothing back until the hold resolves; that is the hold rule for every turn, not the conductor's.)
    release(); assert.equal(await weather, 'Plain answer.'); assert.ok(lastUser().endsWith("Ty asks: What's the weather today?"));
    // The file-search branch is unchanged: it waits for the hold before it retrieves or asks anything.
    const afterWeather = sent.length;
    const files = conductor.respond('Find my Nashville session file', { turnIndex: 11, currentTurnId: 'wx-hold-2', hold: hold2 });
    await settleTicks(60);
    assert.equal(sent.length, afterWeather, 'file search waits on the hold');
    release2(); await files;
    assert.equal(sent.length, afterWeather + 1);
    assert.equal(getPendingApprovals().length, 0);
  });

  await provesAsync({ claim: undefined as never, id: 'v6888.s10z.f3.the_file_search_branch_still_raises_its_card', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'qwenConductor.ts file-search branch (unchanged) → requestToolApproval(tai_spotlight_search)' }, async () => {
    await nativeConsentArm('spotlight', { scopes: [folder], minutes: 5 });
    const answer = conductor.respond('Find my Nashville session file', { turnIndex: 12, currentTurnId: 'fs-1' });
    const card = await nextApproval();
    assert.equal(card.name, SPOTLIGHT_TOOL_ID); assert.deepEqual(card.args, { query: 'nashville', folders: [folder], limit: 20 });
    settleApproval(card.id, { approved: false, args: card.args }); await answer;
    assert.match(lastUser(), /declined this file search/);
    await nativeConsentDisarm('spotlight');
  });
} finally {
  offCount(); setNativeTransportForTests(null); await tai.native.shutdown();
  await new Promise<void>(r => server.close(() => r()));
}

// ── F6: the title in one pair of quotes ─────────────────────────────────────────────────────────────────────────────
proves({ claim: undefined as never, id: 'v6888.s10z.f6.quotedTitle_is_one_pair_of_curly_quotes_whatever_the_title_carries', evidence: 'production-behavior', sourceRef: 'senses/calendarDraft.ts quotedTitle' }, () => {
  for (const t of ['Pack', '“Pack”', '"Pack"', '‘Pack’', ' “Pack” ', "'Pack'", '““Pack””']) assert.equal(quotedTitle(t), '“Pack”', JSON.stringify(t));
  assert.equal(quotedTitle('Call “Sam” back'), '“Call “Sam” back”', 'quotes inside a title stay');
});

const preview = previewReminder({ title: 'Pack', due: new Date(2026, 10, 5, 20, 0), listId: 'list-1', list: 'Reminders' });
await provesAsync({ claim: undefined as never, id: 'v6888.s10z.f6.the_reminders_duplicate_line_says_the_title_once_in_one_pair_of_quotes', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'reminderCreate.ts proposeReminder (duplicate), with the duplicate guard\'s already-quoted title' }, async () => {
  const dispatch = (async () => ({ status: 'duplicate', reason: 'x', duplicate: { at: new Date(2026, 10, 4, 9, 0).getTime(), title: '“Pack”' } })) as never;
  const out = await proposeReminder(preview, { turnId: 't-dup' }, { dispatch });
  assert.equal(out.kind, 'not-made'); if (out.kind !== 'not-made') return;
  assert.equal(out.why, 'duplicate'); assert.equal(out.sentence.split('“Pack”').length - 1, 1, out.sentence); assert.doesNotMatch(out.sentence, /““|””/);
  assert.match(out.sentence, /^I didn’t make it again: “Pack” was already made on /);
  // The other sentences quote the title once too, even when it arrives quoted.
  const quotedPreview = { ...preview, title: '“Pack”' };
  const declined = await proposeReminder(quotedPreview, { turnId: 't-d2' }, { dispatch: (async () => ({ status: 'declined', reason: 'no' })) as never });
  assert.ok(declined.kind === 'not-made'); assert.doesNotMatch(declined.sentence, /““|””/); assert.match(declined.sentence, /“Pack”/);
  const refused = await proposeReminder(preview, { turnId: 't-d3' }, { dispatch: (async () => ({ status: 'refused', reason: 'Off.' })) as never });
  assert.ok(refused.kind === 'not-made'); assert.equal(refused.sentence, 'I didn’t make “Pack”: Off.');
});

await provesAsync({ claim: undefined as never, id: 'v6888.s10z.f6.the_calendars_duplicate_line_says_the_title_once_in_one_pair_of_quotes', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'calendarIntent.ts create (duplicate) via addEventFromWords' }, async () => {
  resetCalendarRequestsForTests();
  const dispatch = (async () => ({ status: 'duplicate', reason: 'x', duplicate: { at: new Date(2026, 10, 4, 9, 0).getTime(), title: '“Test event”' } })) as never;
  const r = await addEventFromWords('Please add a five-minute test event on November 5, 2026 at 2 PM.', { turnIndex: 1, currentTurnId: 'c-dup', sessionId: 's-f6' } as never, { now: () => new Date(2026, 10, 4, 10, 0), dispatch });
  assert.equal(r.made, false); assert.match(r.text, /^I didn’t add it again: you already have “Test event” from /);
  assert.equal(r.text.split('“Test event”').length - 1, 1, r.text); assert.doesNotMatch(r.text, /““|””/);
  resetCalendarRequestsForTests();
});

// ── F6: the dispatcher asks the duplicate guard before the card ────────────────────────────────────────────────────────
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
const inputs = (): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming', 'create', 'deleteCreated'], permission: { calendar: 'granted' } })] } } } as never,
  consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: true }] as never[] }, shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(), reserved: {}, navigator: true });
const args = { title: 'Pack', start: '2026-11-05T20:00:00Z', end: '2026-11-05T20:30:00Z', notes: '' };
const rig = () => {
  resetDispatcherForTests(); setDispatchInputsForTests(inputs);
  const trace: string[] = []; let ran = 0;
  registerCapabilityExecutor('sense.calendar.create', async () => { trace.push('exec'); ran++; return { value: { created: true, calendar: 'Home', eventId: `ev-${ran}` }, evidence: { created: true } }; });
  const approve = async (): Promise<ApprovalAnswer> => { trace.push('approve'); return { approved: true }; };
  return { trace, approve, ran: () => ran };
};
const base = { id: 'sense.calendar.create', args, requestedBy: 'owner-intent' as const };

await provesAsync({ claim: undefined as never, id: 'v6888.s10z.f6.a_duplicate_is_refused_before_he_is_shown_a_card', evidence: ['production-behavior'], sourceRef: 'capabilities/dispatch.ts step 3 (early duplicate guard when the run must ask)' }, async () => {
  const r = rig(); let asked = 0;
  setDuplicateGuard(() => { asked++; r.trace.push('guard'); return { at: new Date(2026, 10, 4, 9, 0).getTime(), title: '“Pack”' }; });
  const out = await dispatchCapability({ ...base, approve: r.approve });
  assert.equal(out.status, 'duplicate'); assert.match(out.reason, /^You already have “Pack” from .*\. Do it again\?$/);
  assert.deepEqual(r.trace, ['guard'], 'the approval was never asked and nothing ran'); assert.equal(asked, 1);
  // Always-ask caller on a run whose own policy would not ask is covered by the same condition; here a read never reaches the guard.
  const read = await dispatchCapability({ id: 'sense.calendar.read', requestedBy: 'owner-intent', exec: async () => ({ value: [] }) });
  assert.equal(read.status, 'ran'); assert.equal(asked, 1, 'a read is never asked');
});

await provesAsync({ claim: undefined as never, id: 'v6888.s10z.f6.a_miss_asks_the_guard_before_the_card_and_again_before_execution', evidence: ['production-behavior'], sourceRef: 'capabilities/dispatch.ts: guard, approval, guard, executor' }, async () => {
  const r = rig(); let asked = 0;
  setDuplicateGuard(() => { asked++; r.trace.push('guard'); return null; });
  const out = await dispatchCapability({ ...base, approve: r.approve });
  assert.equal(out.status, 'ran'); assert.deepEqual(r.trace, ['guard', 'approve', 'guard', 'exec']); assert.equal(asked, 2); assert.equal(r.ran(), 1);
  // A duplicate that appears while he was deciding is still stopped by the guard just before execution.
  const r2 = rig(); let n = 0;
  setDuplicateGuard(() => { n++; r2.trace.push('guard'); return n === 1 ? null : { at: new Date(2026, 10, 4, 9, 0).getTime(), title: '“Pack”' }; });
  const late = await dispatchCapability({ ...base, approve: r2.approve });
  assert.equal(late.status, 'duplicate'); assert.deepEqual(r2.trace, ['guard', 'approve', 'guard']); assert.equal(r2.ran(), 0, 'nothing ran');
});

await provesAsync({ claim: undefined as never, id: 'v6888.s10z.f6.duplicateConfirmed_asks_the_guard_never', evidence: ['production-behavior'], sourceRef: 'capabilities/dispatch.ts duplicateConfirmed' }, async () => {
  const r = rig(); let asked = 0;
  setDuplicateGuard(() => { asked++; return { at: Date.now(), title: '“Pack”' }; });
  const out = await dispatchCapability({ ...base, approve: r.approve, duplicateConfirmed: true });
  assert.equal(out.status, 'ran'); assert.equal(asked, 0); assert.deepEqual(r.trace, ['approve', 'exec']);
  setDuplicateGuard(null);
});

finishEvidenceSuite('v6.8.8.8 session 10Z Gate F — no weather card in conversation turns; the title in one pair of quotes; the duplicate guard before the card (real conductor and dispatcher; scripted Qwen; made-up data; $0)');
