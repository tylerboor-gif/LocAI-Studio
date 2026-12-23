// v6.8.8.9 session 9, Gate B follow-ups (B1, B2, B3) mounted: the two screens Lane K left to their own files. The real TaiToday ("Who answered
// today", in its side column) and the real TaiTranscriptHistory (Activity › Conversations: the brain chips under its head, each dot in its
// brain's tint), over stand-in records for five brains: Apple on this Mac, the private cloud, Qwen, Gemma and a paid model (Gemini 4 Hydrogen).
// Made-up turns and conversations, fixed made-up times (Today's clock is given; nothing reads the date the test runs on). No model, no network. $0.
// Proves:
//   B1  Today lists every brain of the one list (brains/brainList.ts) for today by Today's own clock; a brain whose turns were all yesterday shows its
//       name with no numbers. Conversations shows one row of brain chips (All and each brain, with the conversations it answered in); picking one
//       shows only the conversations that brain answered in.
//   B2  a conversation's dot wears its brain's own tint (brainHue): Gemma's is not Qwen's purple, a paid brain's is its provider's, not amber.
//   B3  a Gemma conversation never reads Qwen.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiToday, startOfDay } from '../../src/components/TaiToday';
import { TaiTranscriptHistory, brainIdOfName, conversationHue, conversationCounts } from '../../src/components/TaiTranscriptHistory';
import { createJobQueue } from '../../src/utils/tai/jobs/queue';
import { newTaiSession } from '../../src/utils/tai/sessionProtocol';
import { saveTaiTranscript, taiHistoryIndex, setTaiHistoryPreferences, deleteTaiTranscripts } from '../../src/utils/tai/transcriptStore';
import { resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import type { TaiTurnRecord } from '../../src/utils/tai/telemetry/types';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
globalThis.fetch = (async () => new Response('{}', { status: 404 })) as typeof fetch;
const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const q = (h: ParentNode, s: string) => h.querySelector(s) as HTMLElement | null;
const qa = (h: ParentNode, s: string) => [...h.querySelectorAll(s)] as HTMLElement[];
const text = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const mount = async (node: React.ReactNode, ms = 150) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(node)); await settle(ms);
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const click = async (el: Element | null, what = 'control present') => { assert.ok(el, what); await act(async () => { (el as HTMLElement).click(); }); await settle(60); };
resetPaidChoiceForTests();

/* ───── Today: "Who answered today" ───── */
const NOW = new Date(2026, 11, 5, 15, 0).getTime(), SOD = startOfDay(NOW), HOUR = 3_600_000;
const rec = (id: string, at: number, answeredBy: string, route: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  ({ turnId: id, sessionId: 's1', mode: 'qwen-apple', at, answeredBy, route: { answeredBy, tier: 'rules', ...route }, text: { prompt: `Made-up ask ${id}`, response: 'Made-up answer.' }, stages: {}, ...extra }) as unknown as TaiTurnRecord;
const RECORDS = [
  rec('t-apple-1', SOD + 1 * HOUR, 'apple', {}),
  rec('t-apple-2', SOD + 2 * HOUR, 'apple', {}),
  rec('t-pcc', SOD + 3 * HOUR, 'qwen', { deepBrain: 'pcc' }),
  rec('t-qwen', SOD + 4 * HOUR, 'qwen', { deepBrain: 'qwen' }, { localModel: 'qwen3.5-4b' }),
  rec('t-paid', SOD + 5 * HOUR, 'qwen', { deepBrain: 'paid', paidModel: 'gemini-4-hydrogen' }),
  rec('t-gemma-yesterday', SOD - 2 * HOUR, 'qwen', { deepBrain: 'qwen' }, { localModel: 'gemma4-e4b' }),   // yesterday's: not today's
];
const readTurns = async () => ({ turns: RECORDS as never[] });

await provesAsync({ ...C, id: 'v6889.s9.b1.today_shows_who_answered_today_every_brain_a_brain_with_nothing_today_by_name_alone', sourceRef: 'TaiToday.tsx (readTurns, dayStart) → insights/BrainRows.tsx BrainRows, brainsOfRecords' }, async () => {
  const m = await mount(<TaiToday queue={createJobQueue({ persist: () => undefined })} now={() => NOW} readTurns={readTurns} />);
  try {
    const pane = q(m.host, '[data-tai-today-brains]'); assert.ok(pane, 'the pane is on Today');
    // v6.8.8.11 Gate Z.0 (rule 19): it stands in the side column with his day, between Your day and Closed today (it stood right after the readouts).
    assert.ok(pane!.parentElement?.classList.contains('ui-page-side'), 'in the side column');
    assert.equal(pane!.previousElementSibling?.hasAttribute('data-tai-today-day'), true, 'after Your day'); assert.equal(pane!.nextElementSibling?.hasAttribute('data-tai-today-closed'), true, 'before Closed today');
    assert.match(text(q(pane!, 'h2, h3, h4')), /^Who answered today/);
    const rows = qa(pane!, '[data-brain-row]');
    assert.deepEqual(rows.map(r => r.getAttribute('data-brain-row')), ['apple', 'pcc', 'local:qwen3.5-4b', 'local:gemma4-e4b', 'paid:gemini-4-hydrogen'], 'every brain of the one list, in its order');
    const row = (id: string) => rows.find(r => r.getAttribute('data-brain-row') === id)!;
    const said = (id: string) => [text(q(row(id), '.ins-brain-row-name')), text(q(row(id), '.ins-brain-row-numbers'))];
    assert.deepEqual(said('apple'), ['Apple on this Mac', '2 turns'], 'two of Apple\'s turns today');
    assert.deepEqual(said('pcc'), ['Private cloud', '1 turn']); assert.deepEqual(said('local:qwen3.5-4b'), ['Qwen', '1 turn']);
    assert.deepEqual(said('paid:gemini-4-hydrogen'), ['Gemini 4 Hydrogen', '1 turn']);
    assert.equal(row('local:gemma4-e4b').getAttribute('data-brain-numbers'), 'no', 'Gemma answered only yesterday: no numbers today');
    assert.deepEqual(said('local:gemma4-e4b'), ['Gemma', ''], 'her name, no numbers'); assert.equal(text(q(row('local:gemma4-e4b'), '[data-brain-row-empty]')), 'Nothing today.');
    assert.equal(qa(pane!, '.ui-stacked-bars, [data-stacked-bars]').length, 0, 'never an empty chart');
    assert.doesNotMatch(text(row('local:gemma4-e4b')), /Qwen/, 'a Gemma row never reads Qwen');
    assert.equal(q(row('local:gemma4-e4b'), '.ui-dot')?.getAttribute('data-hue'), 'tint-gemma', 'in her own tint');
  } finally { await m.unmount(); }
});

/* ───── Activity › Conversations: the brain chips and each dot's tint ───── */
const AT = Date.UTC(2026, 10, 12, 15);
const assistant = (id: string, n: number, route: Record<string, unknown>) => ({ id: `${id}-a${n}`, role: 'assistant', responseId: `${id}-r${n}`, source: 'qwen-local', generatedText: 'Made-up answer.', route, startedAt: AT, updatedAt: AT });
const session = (id: string, words: string, routes: Array<Record<string, unknown>>) => ({ ...newTaiSession({ sessionId: id, mode: 'qwen-apple', at: AT }),
  turns: [{ id: `${id}-u`, role: 'user', source: 'typed', text: words, status: 'final', startedAt: AT, updatedAt: AT, revisions: [] }, ...routes.map((r, i) => assistant(id, i, r))] }) as never;
const APPLE = { answeredBy: 'apple' }, PCC = { answeredBy: 'qwen', deepBrain: 'pcc' }, QWEN = { answeredBy: 'qwen', deepBrain: 'qwen', localModel: 'qwen3.5-4b' };
const GEMMA = { answeredBy: 'qwen', deepBrain: 'qwen', localModel: 'gemma4-e4b' }, PAID = { answeredBy: 'qwen', deepBrain: 'paid', paidModel: 'Gemini 4 Hydrogen' };
const CONVERSATIONS: Array<[string, string, Array<Record<string, unknown>>]> = [
  ['c-apple', 'a made-up question about the tide', [APPLE]],
  ['c-pcc', 'a made-up plan for the studio move', [PCC]],
  ['c-qwen', 'a made-up sum about plums', [QWEN]],
  ['c-gemma', 'a made-up note about oolong tea', [GEMMA]],
  ['c-paid', 'a made-up essay outline', [PAID]],
];
const wipe = async () => { const i = await taiHistoryIndex(); if (i.entries.length) await deleteTaiTranscripts(i.entries.map(e => e.id)); };

proves({ ...C, evidence: 'production-behavior', id: 'v6889.s9.b2.a_conversations_brain_name_is_the_one_lists_brain_and_its_dot_wears_that_brains_tint', sourceRef: 'TaiTranscriptHistory.tsx brainIdOfName, conversationHue, conversationCounts' }, () => {
  assert.equal(brainIdOfName('Apple on device'), 'apple'); assert.equal(brainIdOfName('Private cloud'), 'pcc'); assert.equal(brainIdOfName('Cloud Pro'), 'cloud-pro');
  assert.equal(brainIdOfName('Qwen'), 'local:qwen3.5-4b'); assert.equal(brainIdOfName('Gemma'), 'local:gemma4-e4b');
  assert.equal(brainIdOfName('Gemini 4 Hydrogen'), 'paid:gemini-4-hydrogen', 'a paid model by its label'); assert.equal(brainIdOfName('gemini-4-hydrogen'), 'paid:gemini-4-hydrogen', 'or its id');
  assert.equal(brainIdOfName('Grok Realtime'), 'grok-realtime'); assert.equal(brainIdOfName('Gemini Live'), 'gemini-live');
  assert.equal(brainIdOfName('Private cloud read it; LocAI did it'), 'pcc', 'who read a turn LocAI did');
  assert.equal(brainIdOfName('A cloud model'), null); assert.equal(brainIdOfName(''), null);
  assert.equal(conversationHue({ brains: ['Gemma'] }), 'tint-gemma', 'Gemma is not Qwen\'s purple');
  assert.equal(conversationHue({ brains: ['Qwen'] }), 'tint-qwen');
  assert.equal(conversationHue({ brains: ['Gemini 4 Hydrogen'] }), 'tint-gemini', 'a paid brain wears its provider\'s tint, not amber');
  assert.equal(conversationHue({ brains: ['Grok Realtime'] }), 'tint-xai');
  assert.equal(conversationHue({ brains: ['Private cloud'] }), 'tint-apple'); assert.equal(conversationHue({ brains: ['Apple on device'] }), 'tint-apple');
  assert.equal(conversationHue({ brains: ['A cloud model'] }), 'cloud', 'a name no brain carries keeps the plain cloud hue'); assert.equal(conversationHue({}), 'unknown');
  assert.deepEqual(conversationCounts([{ brains: ['Gemma', 'Apple on device'] }, { brains: ['Gemma'] }, {}]), { 'local:gemma4-e4b': 2, apple: 1 }, 'a conversation counts once for each brain in it');
});

await provesAsync({ ...C, id: 'v6889.s9.b1.conversations_has_one_row_of_brain_chips_and_picking_one_shows_only_what_it_answered', sourceRef: 'TaiTranscriptHistory.tsx (BrainChips under the Conversations head; entries by brainIdOfName) ← transcriptStore brains' }, async () => {
  await wipe(); await setTaiHistoryPreferences({ enabled: true, maxSessions: 50, maxAgeDays: 0 });
  for (const [i, [id, words, routes]] of CONVERSATIONS.entries()) await saveTaiTranscript(session(id, words, routes), AT - i * 1000);
  const m = await mount(<TaiTranscriptHistory session={newTaiSession({ sessionId: 'now', mode: 'text', at: AT })} flush={async () => {}} />, 250);
  try {
    const chipsEl = q(m.host, '[data-tai-history] [data-brain-chips]'); assert.ok(chipsEl, 'the chips are on Conversations');
    const head = q(m.host, '[data-tai-history] .ui-surface-head'); assert.match(text(head), /^Conversations/);
    assert.equal(head?.nextElementSibling, chipsEl, 'right under its head');
    const chips = qa(chipsEl!, '[role="radio"]');
    assert.deepEqual(chips.map(c => text(c)), ['All5', 'Apple on this Mac1', 'Private cloud1', 'Qwen1', 'Gemma1', 'Gemini 4 Hydrogen1'], 'All and each brain with the conversations it answered in');
    const rows = () => qa(m.host, '.tai-history-list [data-tai-history-row]').map(r => r.getAttribute('data-tai-history-row'));
    assert.deepEqual(rows(), CONVERSATIONS.map(c => c[0]), 'All: every conversation');
    const dot = (id: string) => q(m.host, `[data-tai-history-row="${id}"] .ui-dot`)?.getAttribute('data-hue');
    assert.equal(dot('c-gemma'), 'tint-gemma'); assert.equal(dot('c-qwen'), 'tint-qwen'); assert.equal(dot('c-paid'), 'tint-gemini'); assert.equal(dot('c-apple'), 'tint-apple');
    assert.equal(text(q(m.host, '[data-tai-history-row="c-gemma"] [data-tai-history-brains]')), 'Gemma'); assert.doesNotMatch(text(q(m.host, '[data-tai-history-row="c-gemma"]')), /Qwen/, 'a Gemma conversation never reads Qwen');
    await click(chips.find(c => /^Gemma/.test(text(c))) ?? null, 'the Gemma chip');
    assert.deepEqual(rows(), ['c-gemma'], 'Gemma picked: only what she answered');
    await click(qa(m.host, '[data-brain-chips] [role="radio"]').find(c => /^Gemini 4 Hydrogen/.test(text(c))) ?? null, 'the paid chip');
    assert.deepEqual(rows(), ['c-paid'], 'the paid brain picked');
    await click(qa(m.host, '[data-brain-chips] [role="radio"]').find(c => /^All/.test(text(c))) ?? null, 'All');
    assert.deepEqual(rows(), CONVERSATIONS.map(c => c[0]), 'All again: every conversation');
  } finally { await m.unmount(); }
  // a conversation two brains answered counts once under All, and shows under each brain
  await saveTaiTranscript(session('c-mixed', 'a made-up question then a harder one', [GEMMA, APPLE]), AT + 1000);
  const m2 = await mount(<TaiTranscriptHistory session={newTaiSession({ sessionId: 'now', mode: 'text', at: AT })} flush={async () => {}} />, 250);
  try {
    const chips = qa(m2.host, '[data-brain-chips] [role="radio"]');
    assert.equal(text(chips[0]!), 'All6', 'six conversations, not seven');
    await click(chips.find(c => /^Gemma/.test(text(c))) ?? null, 'the Gemma chip');
    assert.deepEqual(qa(m2.host, '.tai-history-list [data-tai-history-row]').map(r => r.getAttribute('data-tai-history-row')), ['c-mixed', 'c-gemma'], 'Gemma: both conversations she answered in');
  } finally { await m2.unmount(); await wipe(); }
});

finishEvidenceSuite('v6889-s9-gate-b2-ui');
