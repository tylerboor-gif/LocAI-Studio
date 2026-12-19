// v6.8.8.9 session 8 (Gate T, T5 and T8), mounted: the star on a reply (the transcript sheet) and one line per student in
// Check-up › Health › Sleep. Real StarReply, real toggleFavorite/starReply/keepExample; the teacher seat's responder and the
// launcher are stand-ins (made-up data, $0). The star keeps the example through the launcher's `teacher` call.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiTranscriptSheet } from '../../src/components/TaiTranscriptHistory';
import { SleepHealth } from '../../src/components/SleepHealth';
import { newTaiSession, reduceTaiSession, type TaiSessionV1, type TaiSessionEvent } from '../../src/utils/tai/sessionProtocol';
import { setTeacherSeat } from '../../src/utils/tai/teacher/seat';
import { resetFavoritesForTests } from '../../src/utils/tai/teacher/favorites';
import { setSleepTransportForTests, studentLine, type SleepStatus } from '../../src/utils/tai/sleep/client';
import type { TaiResponder } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const click = async (el: Element | null | undefined) => { assert.ok(el, 'element to click'); await act(async () => { const e = document.createEvent('Event'); e.initEvent('click', true, true); el!.dispatchEvent(e); }); await settle(60); };
const ev = (s: TaiSessionV1, e: TaiSessionEvent) => reduceTaiSession(s, { ...e, epoch: s.epoch } as TaiSessionEvent);
function conversation(): TaiSessionV1 {
  let s: TaiSessionV1 = { ...newTaiSession({ sessionId: 'star-1', mode: 'qwen-text', at: 1 }), state: 'listening' } as TaiSessionV1;
  s = ev(s, { type: 'user.final', at: 2, turnId: 'u1', text: 'What is on my list today?', source: 'typed' } as TaiSessionEvent);
  s = ev(s, { type: 'response.started', at: 3, responseId: 'r1', source: 'qwen-local' } as TaiSessionEvent);
  s = ev(s, { type: 'response.route', at: 4, responseId: 'r1', route: { answeredBy: 'qwen', deepBrain: 'qwen', tier: 'rules', routeMs: 12 } } as TaiSessionEvent);
  s = ev(s, { type: 'response.generated', at: 5, responseId: 'r1', text: 'Two things: the dentist and the rent.', cumulative: false } as TaiSessionEvent);
  s = ev(s, { type: 'response.completed', at: 6, responseId: 'r1', audible: false } as TaiSessionEvent);
  return { ...s, state: 'stopped' } as TaiSessionV1;
}
const session = conversation();
const replyId = session.turns.find(t => t.role === 'assistant')!.id;
const posted: Array<{ path: string; body: any }> = [];
const status = (o: Partial<SleepStatus> = {}): SleepStatus => ({ state: 'idle', paused: false, idleWork: true, mayRunNow: true, why: 'asked', lastRunAt: null, lastFinishedAt: null, lastPass: null, open: null, lastYield: null, unseen: 0, noteDue: false, window: { startHour: 1, endHour: 6, quietMinutes: 30, everyHours: 4 }, ...o } as SleepStatus);
setSleepTransportForTests(async (url, init) => {
  const path = String(url).replace('/launcher/tai/sleep/', '');
  if (init?.method === 'POST') { posted.push({ path, body: JSON.parse(String(init.body)) }); return new Response(JSON.stringify(path === 'teacher-forget' ? { ok: true, removed: 1 } : { ok: true })); }
  if (path.startsWith('status')) return new Response(JSON.stringify(status({ students: [
    { student: 'local', key: 'gemma4-e4b', label: 'Gemma 4 E4B', examples: { total: 14, paid: 6, pcc: 3, realtime: 4, favorite: 1, lesson: 0 }, askedLastNight: 9, habitsProven: 0 },
    { student: 'pcc', examples: { total: 1, paid: 1, pcc: 0, realtime: 0, favorite: 0, lesson: 0 }, askedLastNight: 0, habitsProven: 1 }] })));
  if (path.startsWith('history')) return new Response(JSON.stringify({ days: 1, watchTurns: 25, passes: [] }));
  return new Response(JSON.stringify({}), { status: 404 });
});
// A stand-in private-cloud responder honouring the dry seam: hands the request it would build, sends nothing.
const pcc = { respond: async (text: string, c: { requestOnly?: (r: unknown) => void }) => { c.requestOnly?.({ messages: [{ role: 'user', content: text }] }); return ''; } } as unknown as TaiResponder;
setTeacherSeat({ pcc, paid: pcc, toolsFor: () => null });
resetFavoritesForTests();

const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
try {
  await act(async () => { root.render(<TaiTranscriptSheet record={null} session={session} onClose={() => {}} />); await settle(); });
  const star = () => document.querySelector<HTMLButtonElement>('[data-tai-favorite]');

  await provesAsync({ ...C, id: 'v6889.s8.t5.the_star_is_on_her_reply_and_not_on_his_turn', sourceRef: 'TaiTranscriptHistory.tsx StarReply' }, async () => {
    assert.equal(document.querySelectorAll('[data-tai-favorite]').length, 1);
    const turns = [...document.querySelectorAll('ol.tai-transcript > li')];
    assert.equal(turns[0].querySelector('[data-tai-favorite]'), null, 'none on his turn');
    assert.ok(turns[1].querySelector('[data-tai-favorite]'), 'one on hers');
  });

  await provesAsync({ ...C, id: 'v6889.s8.t5.off_reads_star_this_reply_and_pressing_keeps_it_through_the_launcher_then_it_reads_on_and_again_removes_it', sourceRef: 'StarReply.tsx; favorites.ts toggleFavorite; realtime.ts starReply/unstarReply' }, async () => {
    const off = star()!;
    assert.equal(off.getAttribute('aria-label'), 'Star this reply'); assert.equal(off.getAttribute('aria-pressed'), 'false'); assert.equal(off.getAttribute('data-tai-favorite'), 'off');
    const offSvg = off.innerHTML;
    await click(off);
    const kept = posted.filter(p => p.path === 'teacher');
    assert.equal(kept.length, 1, 'one example kept'); assert.equal(kept[0].body.askedTurnId, 'u1'); assert.equal(kept[0].body.favorite, true); assert.equal(kept[0].body.reference.text, 'Two things: the dentist and the rent.');
    const on = star()!;
    assert.equal(on.getAttribute('aria-label'), 'Unstar this reply'); assert.equal(on.getAttribute('aria-pressed'), 'true'); assert.equal(on.getAttribute('data-tai-favorite'), 'on'); assert.equal(on.disabled, false);
    assert.notEqual(on.innerHTML, offSvg, 'the glyph differs (filled), not colour alone'); assert.match(on.innerHTML, /fill="currentColor"/); assert.match(offSvg, /fill="none"/);
    await click(on);
    assert.deepEqual(posted.filter(p => p.path === 'teacher-forget').map(p => p.body), [{ askedTurnId: 'u1' }]);
    assert.equal(star()!.getAttribute('aria-pressed'), 'false');
  });
  await act(async () => root.unmount());

  await provesAsync({ ...C, id: 'v6889.s8.t8.health_sleep_shows_one_line_per_student', sourceRef: 'SleepHealth.tsx data-tai-sleep-student; sleep/client.ts studentLine' }, async () => {
    const root2 = createRoot(host);
    await act(async () => root2.render(<SleepHealth />)); await settle(80);
    const lines = [...host.querySelectorAll('[data-tai-sleep-student]')];
    assert.deepEqual(lines.map(l => l.getAttribute('data-tai-sleep-student')), ['local', 'pcc']);
    assert.equal(lines[0].textContent, 'Gemma 4 E4B: 14 examples kept (6 paid, 3 private cloud, 4 realtime, 1 favorite) · 9 asked last night · 0 habits proven');
    assert.equal(lines[1].textContent, 'Private cloud: 1 example kept (1 paid) · 0 asked last night · 1 habit proven');
    assert.equal(lines[0].textContent, studentLine({ student: 'local', label: 'Gemma 4 E4B', examples: { total: 14, paid: 6, pcc: 3, realtime: 4, favorite: 1, lesson: 0 }, askedLastNight: 9, habitsProven: 0 }));
    await act(async () => root2.unmount());
  });
} finally { host.remove(); setSleepTransportForTests(null); setTeacherSeat(null); resetFavoritesForTests(); }
finishEvidenceSuite('v6.8.8.9 s8 Gate T: the star and the student lines');
