// v6.8.6.1 Gate D — delivery through the real launcher and the fixture LocAI Senses Shortcuts twin (fixture
// `shortcuts` command, not Apple's). The minutes project (created if missing) holds the Markdown as a project file that
// reaches the project's context; moving minutes to another project moves the file; "TAI Save to Notes" is a reserved lane:
// missing → the pill's reason, present → a copy is sent, owner/general runs of it are refused, it is never listed among
// approvable shortcuts, the Notes lane cannot run anything else, auto-send (default off) works, and "send the minutes
// to Notes" is an explicit request handled by the host. $0, loopback only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { NOTES_SHORTCUT, runShortcut, ShortcutRunError } from '../../src/utils/tai/senses/shortcuts';
import { discoverTaiShortcuts } from '../../src/utils/tai/ownerShortcuts';
import { loadShortcutPrefs } from '../../src/utils/tai/shortcutPrefs';
import { deliverMinutes, moveMinutes, notesReadiness, sendMinutesToNotes, minutesRecords, resetMinutesDeliveryForTests } from '../../src/utils/tai/scribe/minutesDelivery';
import { withScribe, resetScribeForTests } from '../../src/utils/tai/scribe/scribeSession';
import { saveMinutesPrefs, resetMinutesPrefsForTests } from '../../src/utils/tai/scribe/scribePrefs';
import { assembleMinutes, minutesMarkdown } from '../../src/utils/tai/scribe/minutes';
import { ensureProjectsLoaded, getProjects, __resetProjectsForTests } from '../../src/utils/projectStore';
import { buildSystemPrompt, resolveContextFiles } from '../../src/utils/projectChat';
import type { TaiResponder } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const realFetch = globalThis.fetch;
async function launcher(behave = '') {
  const env: Record<string, string> = { LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'broker', LOCAI_TAI_NATIVE_FIXTURE: '1', ...(behave ? { LOCAI_TAI_NATIVE_FIXTURE_BEHAVE: behave } : {}) };
  const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => env[k] });
  const server = createServer(async (req, res) => { const json = (code: number, body: unknown) => { if (!res.headersSent) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); } res.end(JSON.stringify(body)); }; if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {}); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  setNativeTransportForTests(((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch);
  return { close: async () => { setNativeTransportForTests(null); await services.tai?.native.shutdown(); services.shutdown(); await new Promise<void>(r => server.close(() => r())); } };
}
const T0 = Date.parse('2026-10-28T14:00:00Z');
const seg = (seq: number, text: string) => ({ seq, kind: 'speech' as const, text, audioStartSec: seq, audioEndSec: seq + 1, wallStart: T0 + seq * 1000, wallEnd: T0 + seq * 1000 + 900 });
const minutesFor = (id: string, title: string) => assembleMinutes({ draft: { summary: 'The team met. Dana owns the draft. Shipping is Monday.', decisions: ['Ship on Monday'], openQuestions: [], actionItems: [{ what: 'Send the draft', who: 'Dana', when: 'by Friday', at: 1 }] },
  segments: [seg(1, 'Dana will send the draft by Friday.')], meetingId: id, title, startedAt: T0, endedAt: T0 + 1800_000, mic: null,
  provenance: { rolling: { brain: 'apple', notes: 1, failures: 0 }, final: 'qwen', brains: ['Qwen (final minutes)'], cloudPolish: 'off', notes: [], transcriptId: id, transcriptRetentionDays: 30, generatedAt: T0 } });
const reset = () => { resetMinutesDeliveryForTests(); __resetProjectsForTests(); resetMinutesPrefsForTests(); resetScribeForTests(); };

let L = await launcher();
try {
  await provesAsync({ claim: ['v6861.minutes_delivery'], id: 'v6861.d.project_home_and_context', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'deliverMinutes → saveMinutesToProject (projectStore.setProjects) → buildSystemPrompt/resolveContextFiles; moveMinutes' }, async () => {
    reset();
    const r = await deliverMinutes(minutesFor('mtg-1', 'Design review'), { sessionId: 's1' });
    assert.equal(r.projectName, 'Meetings');
    await ensureProjectsLoaded();
    const meetings = getProjects().find(p => p.name === 'Meetings')!;
    assert.equal(meetings.files.length, 1); assert.equal(meetings.chats.length, 1, 'created through the existing project path (newProject)');
    assert.ok(resolveContextFiles(meetings).some(f => f.id === r.fileId), 'the minutes file is in the project’s context set');
    assert.ok(buildSystemPrompt(meetings, undefined, { filesMode: 'full' }).includes('Send the draft — Dana · by Friday'), 'and its text reaches the project’s context');
    const moved = await moveMinutes(r.id, 'Board');
    assert.equal(moved?.projectName, 'Board');
    assert.equal(getProjects().find(p => p.name === 'Meetings')!.files.length, 0, 'moved, not copied');
    assert.equal(getProjects().find(p => p.name === 'Board')!.files.length, 1);
    assert.equal(minutesRecords()[0].projectName, 'Board');
  });

  await provesAsync({ claim: ['v6861.notes_lane'], id: 'v6861.d.notes_missing_is_said', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'notesReadiness → senses.shortcuts.list (fixture) → missing; sendMinutesToNotes → missing' }, async () => {
    const ready = await notesReadiness(true);
    assert.equal(ready.ready, false); assert.equal(ready.reason, 'Set up “TAI Save to Notes” to enable');
    const sent = await sendMinutesToNotes(minutesRecords()[0].id);
    assert.equal(sent.outcome, 'missing'); assert.match(sent.text, /recipe is in TIA’s Shortcuts panel/);
  });
} finally { await L.close(); }

L = await launcher('notes-shortcut');
try {
  await provesAsync({ claim: ['v6861.notes_lane'], id: 'v6861.d.notes_lane_reserved_and_sends', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'runShortcut auth kinds (notes / owner) + discoverTaiShortcuts + sendMinutesToNotes + auto-send + withScribe "send the minutes to Notes"' }, async () => {
    reset();
    const r = await deliverMinutes(minutesFor('mtg-2', 'Budget sync'));
    assert.equal((await notesReadiness(true)).ready, true);
    // Reserved: never approvable, never run as an owner tool, and the Notes lane runs only its own shortcut.
    await discoverTaiShortcuts();
    assert.ok(!loadShortcutPrefs().shortcuts.some(s => s.name === NOTES_SHORTCUT), 'not listed among general approvals');
    await assert.rejects(runShortcut(NOTES_SHORTCUT, 'x', { auth: { kind: 'owner' } }), (e: unknown) => e instanceof ShortcutRunError && /minutes lane/.test(e.message));
    await assert.rejects(runShortcut('Morning Brief', 'x', { auth: { kind: 'notes' } }), (e: unknown) => e instanceof ShortcutRunError && /only “TAI Save to Notes”/.test(e.message));
    const sent = await sendMinutesToNotes(r.id);
    assert.equal(sent.outcome, 'sent'); assert.equal(minutesRecords().find(x => x.id === r.id)?.notes?.outcome, 'sent');
    // Auto-send (owner setting, default off).
    saveMinutesPrefs({ autoSendToNotes: true });
    const auto = await deliverMinutes(minutesFor('mtg-3', 'Standup'));
    assert.equal(minutesRecords().find(x => x.id === auto.id)?.notes?.outcome, 'sent', 'sent automatically when the owner turned it on');
    // An explicit request in conversation: the host does it, never a brain.
    let brain = 0;
    const responder = withScribe({ source: 'qwen-local', label: 'b', async respond() { brain++; return 'no'; } } as TaiResponder);
    let said = '';
    const reply = await responder.respond('TAI, send the minutes to Notes', { onText: (t: string) => { said = t; } } as never);
    assert.equal(reply, 'Sent the minutes to Notes.'); assert.equal(said, reply); assert.equal(brain, 0);
    assert.match(minutesMarkdown(minutesFor('x', 'Title line')).split('\n')[0], /^# Title line$/, 'the note’s title comes from the first line');
  });
} finally { await L.close(); }

finishEvidenceSuite('v6861-minutes-delivery');
