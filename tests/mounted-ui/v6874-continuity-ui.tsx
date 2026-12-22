// v6.8.7.4 Gate 3 (D3) — TAI memory → TAI's note to himself (when it was written and by what; edit, pin, Rewrite now)
// mounted against the real launcher memory store, and the "Continuing from 2:14 pm" line with "Start fresh". $0, loopback
// only, no model.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import TestRenderer, { act } from 'react-test-renderer';
import { TaiHandoverNote, writtenLine } from '../../src/components/TaiHandoverNote';
import { TaiMemoryPanel } from '../../src/components/TaiMemoryPanel';
import { TaiThreadLine } from '../../src/components/TaiThreadLine';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setMemoryTransportForTests, handoverGet, memoryList } from '../../src/utils/tai/memory/client';
import { writeHandoverNote } from '../../src/utils/tai/memory/handoverNote';
import { prepareConversation, continuityView, resetContinuityForTests } from '../../src/utils/tai/memory/withHandoverNote';
import type { TaiSessionV1, TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiHistoryIndex, TaiTranscriptRecord } from '../../src/utils/tai/transcriptStore';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const text = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(text).join('');
const settle = (ms = 30) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : undefined), platform: 'linux' });
const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
const port = (server.address() as { port: number }).port;
const toLauncher = ((input: string, init?: RequestInit) => fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch;
setNativeTransportForTests(toLauncher); setMemoryTransportForTests(toLauncher);
const until = async (f: () => boolean, label: string) => { for (let i = 0; i < 200 && !f(); i++) await settle(25); assert.ok(f(), label); };
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const T0 = new Date(2026, 10, 14, 14, 14).getTime();

try {
  await provesAsync({ ...C, id: 'v6874.d3.memory_screen_note_written_by_edit_pin', sourceRef: 'TaiMemoryPanel → TaiHandoverNote → memory/client handover → /tai/memory/handover → createMemoryStore' }, async () => {
    const store = tai.memory() as { put: (m: Record<string, unknown>, o?: Record<string, unknown>) => unknown };
    store.put({ text: 'The owner mixes in Logic Pro.', kind: 'fact', source: 'owner', sourceRefs: [] });
    store.put({ text: 'The owner is building a projector mount for the desk.', kind: 'fact', source: 'tai-noticed', category: 'project', subject: 'projector', sourceRefs: ['turn:u1'] }, { by: 'noticer' });
    store.put({ text: 'Planned the projector mount on a ceiling arm.', kind: 'episode', source: 'tai-noticed', createdAt: T0 - 86_400_000, sourceRefs: ['transcript:s1', 'restricted:none'], importKey: 'episode:s1' }, { by: 'noticer' });
    await writeHandoverNote({ decide: null, now: () => T0 });

    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<TaiMemoryPanel />); });
    // v6.8.8.11 s5 (Gate C3, rule 19): her note sits under the Briefing Card, in the inspector pane
    await until(() => r.root.findAll(n => typeof n.type === 'string' && n.props['data-memory-list']).length === 1, 'panel read');
    await act(async () => { r.root.findAll(n => n.type === 'button' && n.props['data-tai-briefing-toggle'])[0]!.props.onClick(); });
    const note = () => r.root.findAll(n => typeof n.type === 'string' && n.props['data-tai-handover'])[0];
    await until(() => !!note() && r.root.findAll(n => typeof n.type === 'string' && n.props['data-tai-handover-written']).length > 0, 'the note is shown in TAI memory');
    const written = () => text(r.root.findAll(n => typeof n.type === 'string' && n.props['data-tai-handover-written'])[0]);
    assert.ok(written().startsWith(writtenLine({ writtenAt: T0, by: 'template' })), 'when it was written and by what');
    assert.match(written(), /plain template/);
    assert.match(text(note()), /About you/); assert.match(text(note()), /In progress/); assert.match(text(note()), /Lately/);
    assert.match(text(note()), /Logic Pro/);
    const mainList = text(r.root.findAll(n => typeof n.type === 'string' && n.props['data-memory-list'])[0]);
    assert.ok(!/Written|handover/i.test(mainList), 'the note is not listed as a memory');
    assert.equal((await memoryList()).length, 3, 'still three memories');

    // Pin the first About line: it is stored pinned and the note is marked as Ty's edit.
    const line = (attr: string) => r.root.findAll(n => n.type === 'button' && n.props[attr] && text(n) !== '')[0];
    await act(async () => { line('data-tai-handover-pin').props.onClick(); });
    await until(() => r.root.findAll(n => typeof n.type === 'string' && n.props['data-tai-handover-pinned']).length === 1, 'shown pinned');
    let stored = (await handoverGet())!;
    assert.equal(stored.sections.about[0]!.pinned, true); assert.equal(stored.by, 'owner-edit');
    assert.match(written(), /by you/, 'an owner edit is marked');

    // Edit the In progress line (a shared TextArea and Save).
    const edits = r.root.findAll(n => n.type === 'button' && n.props['data-tai-handover-edit']);
    await act(async () => { edits[1]!.props.onClick(); });
    const area = r.root.findAll(n => n.type === 'textarea')[0]!;
    await act(async () => { area.props.onChange({ target: { value: 'Finish the projector mount this weekend.' } }); });
    await act(async () => { r.root.findAll(n => n.type === 'button' && n.props['data-tai-handover-save'])[0]!.props.onClick(); });
    await until(() => /Finish the projector mount this weekend/.test(text(note())), 'the edit is shown');
    stored = (await handoverGet())!;
    assert.deepEqual(stored.sections.inProgress[0], { text: 'Finish the projector mount this weekend.', pinned: true, edited: true });

    // Rewrite now (template; no model here): pinned and edited lines survive verbatim.
    await act(async () => { r.root.findAll(n => n.type === 'button' && n.props['data-tai-handover-rewrite'])[0]!.props.onClick(); });
    await until(() => /plain template/.test(written()), 'rewritten');
    stored = (await handoverGet())!;
    assert.ok(stored.sections.inProgress.some(l => l.text === 'Finish the projector mount this weekend.'));
    assert.ok(stored.sections.about[0]!.pinned);
    assert.ok(!r.root.findAll(n => n.type === 'input' && n.props.type === 'checkbox').length, 'no raw checkboxes');
    r.unmount();
  });

  await provesAsync({ ...C, id: 'v6874.d3.continuing_from_line_and_start_fresh', sourceRef: 'TaiThreadLine → withHandoverNote prepareConversation/continuityView/startFresh' }, async () => {
    resetContinuityForTests();
    const ended = T0;
    const turns = [{ id: 'p1', role: 'user', source: 'typed', recognizedOn: 'none', text: 'Plan the mount', status: 'final', startedAt: ended, updatedAt: ended, revisions: 0 },
      { id: 'p2', role: 'assistant', responseId: 'r2', source: 'qwen-local', generatedText: 'A ceiling arm.', heardText: 'A ceiling arm.', heardMs: 1, delivery: 'heard', startedAt: ended, updatedAt: ended }] as TaiTurnV1[];
    const rec: TaiTranscriptRecord = { version: 1, retainedAt: ended, rawAudioPersisted: false, restrictionsKept: true, session: { sessionId: 'tai-prev', mode: 'qwen-apple', startedAt: ended - 1000, endedAt: ended, turns, state: 'stopped' } as TaiSessionV1 };
    prepareConversation('tai-now', 'qwen-apple', { now: () => ended + 2 * 3600_000, loadNote: async () => null, summary: async () => null,
      index: async () => ({ version: 1, preferences: { enabled: true, maxSessions: 20, maxAgeDays: 30 }, deletedIds: [], entries: [{ id: 'tai-prev', title: '', mode: 'qwen-apple', startedAt: ended, updatedAt: ended, bytes: 1, state: 'stopped' }] }) as TaiHistoryIndex,
      load: async () => rec });
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<TaiThreadLine session={{ sessionId: 'tai-now', mode: 'qwen-apple', state: 'listening' } as never} />); });
    const line = () => r.root.findAll(n => typeof n.type === 'string' && n.props['data-tai-thread'])[0];
    await until(() => line()?.props['data-tai-thread'] === 'continued', 'the line shows');
    assert.equal(text(line()).replace(/\s+/g, ' ').trim(), 'Continuing from 2:14 pm Start fresh');
    await act(async () => { r.root.findAll(n => n.type === 'button' && n.props['data-tai-start-fresh'])[0]!.props.onClick(); });
    await until(() => line()?.props['data-tai-thread'] === 'fresh', 'Start fresh');
    assert.equal(continuityView('tai-now')!.dropped, true);
    // A stopped or fresh conversation shows nothing.
    await act(async () => { r.update(<TaiThreadLine session={{ sessionId: 'tai-now', mode: 'qwen-apple', state: 'stopped' } as never} />); });
    assert.equal(r.root.findAll(n => typeof n.type === 'string' && n.props['data-tai-thread']).length, 0);
    r.unmount();
  });
} finally { server.close(); }

finishEvidenceSuite('v6.8.7.4 Gate 3 (D3) — TAI memory shows TAI\'s note (written when, by what; edit and pin) and the "Continuing from" line (real launcher memory store, loopback)');
