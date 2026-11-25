// v6.8.8.2 Gate E1–E2 (and the page side of Gate D), mounted: the pill at the orb's rim says what is open; the drawer lists
// the sleep pass's changes (Why, Undo, Keep) and the ideas (Why with evidence, Do it, Later, Dismiss) above this
// conversation's transcript; Later snoozes until the next conversation; a click away closes it; Health's Sleep line.
// Real components; the launcher is a stand-in transport, the findings store an in-memory backing. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiDelivery, pillLabel, ribbonLines, changePitch } from '../../src/components/TaiDelivery';
import { setAnalystBackingForTests, writeFinding, findingsNow, reopenSnoozed, loadAnalyst } from '../../src/utils/tai/analyst/store';
import { setSleepTransportForTests, sleepLine, noteAfterSleep, type SleepChange, type SleepStatus } from '../../src/utils/tai/sleep/client';
import type { Finding } from '../../src/utils/tai/analyst/finding';
import type { TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6882.gate_e' as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const at2am = new Date(2026, 10, 25, 2, 10).getTime();
const change = (o: Partial<SleepChange> = {}): SleepChange => ({ id: 'chg-1', at: at2am, passId: 'p', stepId: 's', step: 'merge-duplicate', kind: 'memory-retire', memoryId: 'm2', keptId: 'm1', reason: 'The same as another memory, which stays.', text: 'Ty prefers Logic to Ableton for mixing.', ...o });
const idea = (o: Partial<Finding> = {}): Finding => ({ id: 'f-1', subject: 'cleanup', kind: 'housekeeping', code: 'stale-branch', title: 'Three old branches can go.', summary: 'They were merged weeks ago.', evidence: [{ kind: 'commit', ref: 'abc' }, { kind: 'issue', ref: '12' }], createdAt: 1, state: 'open', actions: ['dismiss', 'file-as-ticket'], ...o });
const session = (turns: Array<{ role: 'user' | 'assistant'; text: string }>): TaiSessionV1 => ({ sessionId: 'sess-1', state: 'listening', mode: 'qwen-apple', activeResponseId: null,
  turns: turns.map((t, i) => t.role === 'user' ? { id: `u${i}`, role: 'user', text: t.text, source: 'typed' } : { id: `a${i}`, role: 'assistant', responseId: `r${i}`, generatedText: t.text, heardText: t.text, delivery: 'completed' }) } as unknown as TaiSessionV1);

proves({ ...C, id: 'v6882.e1.pill_words', sourceRef: 'components/TaiDelivery.tsx pillLabel' }, () => {
  assert.equal(pillLabel({ changes: 2, ideas: 0, jobs: 0, overnight: true }), '2 changes overnight');
  assert.equal(pillLabel({ changes: 1, ideas: 1, jobs: 0, overnight: false }), '1 change while you were away · 1 idea');
  assert.equal(pillLabel({ changes: 0, ideas: 0, jobs: 1, overnight: false }), '1 job finished');
  assert.equal(pillLabel({ changes: 0, ideas: 0, jobs: 0, overnight: true }), null, 'no pill means nothing is open');
  const s = session([{ role: 'user', text: 'What did you change?' }, { role: 'assistant', text: 'I tidied one memory.' }]);
  assert.deepEqual(ribbonLines(s), { you: 'What did you change?', tia: 'I tidied one memory.' });
  const p = changePitch(change());
  assert.match(p.pitch, /tidied away “Ty prefers Logic/); assert.match(p.why, /same as another memory.*1 piece of evidence/);
  assert.match(changePitch(change({ kind: 'memory-demote', keptId: null, evidence: { turnIds: ['t1', 't2'] } })).pitch, /fade unless it comes up again/);
});

await provesAsync({ ...C, id: 'v6882.e2.drawer_items_undo_later_dismiss_transcript', sourceRef: 'TaiDelivery.tsx; analyst/store.ts snoozeFinding/reopenSnoozed; sleep/client.ts' }, async () => {
  let saved: string | null = null;
  setAnalystBackingForTests({ load: async () => saved, save: async t => { saved = t; } });
  await loadAnalyst(); await writeFinding(idea());
  const calls: string[] = []; let changes = [change()];
  setSleepTransportForTests(async (url, init) => {
    const u = String(url); calls.push(`${init?.method ?? 'GET'} ${u}`);
    if (u.includes('/changes')) return new Response(JSON.stringify({ changes }));
    if (u.endsWith('/undo')) { changes = []; return new Response(JSON.stringify({ ok: true })); }
    return new Response(JSON.stringify({ ok: true }));
  });
  // The Mini orb's box (jsdom has no layout).
  const dock = document.createElement('div'); dock.setAttribute('data-tai-dock', ''); const orb = document.createElement('div'); orb.className = 'tai-dock-orb';
  orb.getBoundingClientRect = () => ({ left: 100, top: 100, width: 60, height: 60, right: 160, bottom: 160, x: 100, y: 100, toJSON: () => ({}) }) as DOMRect;
  dock.append(orb); document.body.append(dock);
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const s = session([{ role: 'user', text: 'Morning.' }, { role: 'assistant', text: 'Morning, Ty.' }]);
  await act(async () => root.render(<TaiDelivery session={s} firstReadMs={0} />));
  await settle(80);
  const pill = document.querySelector<HTMLButtonElement>('[data-tai-open-pill]');
  assert.ok(pill, 'a pill when something is open'); assert.equal(pill!.textContent, '1 change overnight · 1 idea'); assert.equal(pill!.dataset.anchor, 'mini');
  assert.ok(document.querySelector('[data-tai-ribbon]'), 'the ribbon under the mini orb');
  await act(async () => pill!.click());
  const drawer = document.querySelector('[data-tai-drawer]');
  assert.ok(drawer);
  const items = drawer!.querySelector('[data-tai-drawer-items]')!, transcript = drawer!.querySelector('[data-tai-drawer-transcript]')!;
  assert.ok(items.compareDocumentPosition(transcript) & 4 /* following */, 'open items first, the transcript below');
  assert.match(transcript.textContent ?? '', /Morning, Ty\./);
  assert.match(drawer!.querySelector('[data-tai-drawer-idea]')!.textContent ?? '', /Why: They were merged weeks ago\. \(2 pieces of evidence\)/);
  // Later: gone from the open list until the next conversation.
  await act(async () => drawer!.querySelector<HTMLButtonElement>('[data-drawer-later]')!.click()); await settle();
  assert.equal(findingsNow()[0].state, 'snoozed');
  assert.equal(await reopenSnoozed(Date.now() + 1), 1); assert.equal(findingsNow()[0].state, 'open', 'back at the next conversation');
  // Undo on the sleep change.
  await act(async () => document.querySelector<HTMLButtonElement>('[data-drawer-undo]')!.click()); await settle();
  assert.ok(calls.some(c => c.startsWith('POST') && c.endsWith('/undo')));
  assert.match(document.querySelector('[data-drawer-said]')?.textContent ?? '', /Undone/);
  // A click elsewhere closes it.
  await act(async () => { host.dispatchEvent(new (document.defaultView as unknown as { Event: typeof Event }).Event('pointerdown', { bubbles: true })); });
  assert.equal(document.querySelector('[data-tai-drawer]'), null);
  await act(async () => root.unmount()); host.remove(); dock.remove();
  setSleepTransportForTests(null); setAnalystBackingForTests(null);
});

await provesAsync({ ...C, id: 'v6882.d.health_line_and_note_after_sleep', sourceRef: 'sleep/client.ts sleepLine, noteAfterSleep' }, async () => {
  const base: SleepStatus = { state: 'idle', paused: false, idleWork: true, mayRunNow: false, why: 'not-yet', lastRunAt: 0, lastFinishedAt: Date.now() - 3 * 3_600_000,
    lastPass: { passId: 'p', steps: 7, changes: 3, undone: 1 }, open: null, lastYield: null, unseen: 2, noteDue: true, window: { startHour: 1, endHour: 6, quietMinutes: 30, everyHours: 4 } };
  assert.equal(sleepLine(base), 'Sleep: last ran 3 h ago, 7 steps, 3 changes (1 undone) · next after 30 quiet minutes or overnight.');
  assert.match(sleepLine({ ...base, paused: true }), /paused by you/);
  assert.match(sleepLine({ ...base, idleWork: false }), /“Idle work” is off/);
  assert.match(sleepLine({ ...base, open: { passId: 'p', steps: 9, done: 4 } }), /4 of 9 steps done; it carries on later/);
  const posted: string[] = [];
  setSleepTransportForTests(async (url, init) => { posted.push(`${init?.method ?? 'GET'} ${url}`); return new Response(JSON.stringify(String(url).endsWith('/status') ? base : { ok: true })); });
  assert.equal(await noteAfterSleep(async () => ({ by: 'apple-model' })), 'written');
  assert.ok(posted.some(p => p === 'POST /launcher/tai/sleep/note-done'), 'marked done only once the note is written');
  posted.length = 0;
  assert.equal(await noteAfterSleep(async () => null), 'not-written'); assert.ok(!posted.some(p => p.includes('note-done')));
  setSleepTransportForTests(null);
});

finishEvidenceSuite('v6.8.8.2 Gates D and E (page): the open-items pill, the Mini TIA drawer and ribbon, Later, the sleep pass\'s Undo, Health\'s Sleep line');
