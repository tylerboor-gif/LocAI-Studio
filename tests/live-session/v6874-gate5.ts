// v6.8.7.4 Gate 5 (D5) — TAI knows his Mac, page side: "why is my Mac slow?" is answered from one reading of the Mac
// sense; quitting an app asks first, names the app, is bound to it and needs a plain yes; the memory governor holds only
// TAI's own heavy work (never a turn, never Ty's jobs). Real wrappers and queue with a scripted launcher. $0, no Mac.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { withMacSense, macQuestion, quitRequest, resetMacTurnForTests, MAC_READ_INSTRUCTION } from '../../src/utils/tai/standing/macTurn';
import { setStandingTransportForTests, governorAllowsIdle } from '../../src/utils/tai/standing/client';
import { createJobQueue } from '../../src/utils/tai/jobs/queue';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

proves({ ...C, id: 'v6874.g5.mac_questions_and_quit_requests_are_requests_not_mentions', sourceRef: 'standing/macTurn.macQuestion / quitRequest' }, () => {
  for (const t of ['Why is my Mac so slow?', "why's my computer running slow", "What's using all my memory?", 'Which apps are using the most memory', 'How is my Mac doing?']) assert.ok(macQuestion(t), t);
  for (const t of ['My Mac was slow yesterday but it is fine now', 'I bought a new Mac', 'memory is a funny thing', 'Is the coffee machine slow?']) assert.ok(!macQuestion(t), t);
  assert.equal(quitRequest('Quit Safari'), 'Safari'); assert.equal(quitRequest('Can you quit Google Chrome please?'), 'Google Chrome');
  for (const t of ['I want to quit my job', 'quit it', 'Should I quit smoking?', 'never quit']) assert.equal(quitRequest(t), null, t);
});

type Call = { path: string; body: unknown };
function rig(answers: Record<string, unknown>) {
  const calls: Call[] = [];
  setStandingTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input).replace('/launcher/tai/standing/', ''); const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ path, body });
    const a = answers[path.split('?')[0]!]; const v = typeof a === 'function' ? (a as (b: unknown) => unknown)(body) : a;
    return Response.json(v ?? { error: 'no' }, { status: v ? 200 : 404 });
  }) as typeof fetch);
  resetMacTurnForTests();
  const seen: Array<{ text: string; hostRead?: string }> = [];
  const inner = { source: 'qwen-apple', label: 'x', respond: async (t: string, c: TaiResponderContext) => { seen.push({ text: t, hostRead: c.hostRead }); return `model: ${t}`; } } as unknown as TaiResponder;
  const r = withMacSense(inner);
  const routes: Array<Record<string, unknown>> = [];
  const ctx = (sessionId = 's1'): TaiResponderContext => ({ turnIndex: 1, currentTurnId: `t${Math.random()}`, sessionId, origin: 'active-speech', onRoute: x => routes.push(x as never) });
  return { r, seen, calls, routes, ctx };
}

await provesAsync({ ...C, id: 'v6874.g5.why_is_my_mac_slow_is_answered_from_one_reading', sourceRef: 'standing/macTurn.withMacSense → GET /tai/standing/mac → context.hostRead' }, async () => {
  const { r, seen, calls, routes, ctx } = rig({ mac: { ms: 40, seeApps: true, memoryPressure: 'warning', topByMemory: [{ name: 'Google Chrome' }], text: 'This Mac right now:\n- memory pressure: warning\n- using the most memory: Google Chrome 3.0 GB' } });
  assert.equal(await r.respond('Why is my Mac so slow?', ctx()), 'model: Why is my Mac so slow?');
  assert.deepEqual(calls.map(c => c.path), ['mac'], 'one reading, before the model');
  assert.match(seen[0]!.hostRead!, /Google Chrome 3\.0 GB/); assert.ok(seen[0]!.hostRead!.endsWith(MAC_READ_INSTRUCTION));
  assert.match(MAC_READ_INSTRUCTION, /never say you quit/);
  assert.equal(routes[0]!.read, 'host-first');
  await r.respond('Tell me a joke', ctx()); assert.equal(calls.length, 1, 'other turns read nothing');
});

await provesAsync({ ...C, id: 'v6874.g5.quitting_asks_first_names_the_app_and_needs_a_plain_yes', sourceRef: 'standing/macTurn.withMacSense → quit/ask → (yes) quit/confirm | (anything else) quit/decline' }, async () => {
  // Yes: quit exactly the app shown, and say so only when it is really gone.
  let x = rig({ 'quit/ask': { ok: true, approvalId: 'quit-1', app: 'Safari', expiresAt: Date.now() + 60_000 }, 'quit/confirm': { ok: true, app: 'Safari', quit: true } });
  assert.match(await x.r.respond('Quit Safari', x.ctx()), /^Quit Safari\? .*Say yes to quit it\.$/);
  assert.deepEqual(x.calls.map(c => c.path), ['quit/ask'], 'asking quits nothing');
  assert.equal(await x.r.respond('yes', x.ctx()), 'Safari has quit.');
  assert.deepEqual(x.calls.at(-1), { path: 'quit/confirm', body: { approvalId: 'quit-1', app: 'Safari' } }, 'the approval and the app it was given for');
  assert.equal(x.seen.length, 0, 'no model was involved');
  // Still open (it asked to save): never "quit".
  x = rig({ 'quit/ask': { ok: true, approvalId: 'quit-2', app: 'Pages', expiresAt: Date.now() + 60_000 }, 'quit/confirm': { ok: true, app: 'Pages', quit: false, stillOpen: true } });
  await x.r.respond('Quit Pages', x.ctx()); assert.match(await x.r.respond('Go ahead', x.ctx()), /still open/);
  // No: declined, nothing quit.
  x = rig({ 'quit/ask': { ok: true, approvalId: 'quit-3', app: 'Safari', expiresAt: Date.now() + 60_000 }, 'quit/decline': { ok: true } });
  await x.r.respond('Quit Safari', x.ctx()); assert.equal(await x.r.respond('No', x.ctx()), "Okay, I'll leave Safari open.");
  assert.deepEqual(x.calls.map(c => c.path), ['quit/ask', 'quit/decline']);
  // Anything else: declined, and that sentence is answered as itself.
  x = rig({ 'quit/ask': { ok: true, approvalId: 'quit-4', app: 'Safari', expiresAt: Date.now() + 60_000 }, 'quit/decline': { ok: true } });
  await x.r.respond('Quit Safari', x.ctx()); assert.equal(await x.r.respond('What time is it in Tokyo?', x.ctx()), 'model: What time is it in Tokyo?');
  assert.ok(!x.calls.some(c => c.path === 'quit/confirm')); await sleep(5); assert.ok(x.calls.some(c => c.path === 'quit/decline'));
  // A yes in another conversation, or too late, quits nothing.
  x = rig({ 'quit/ask': { ok: true, approvalId: 'quit-5', app: 'Safari', expiresAt: Date.now() + 60_000 }, 'quit/decline': { ok: true } });
  await x.r.respond('Quit Safari', x.ctx('s1')); assert.equal(await x.r.respond('yes', x.ctx('s2')), 'model: yes'); assert.ok(!x.calls.some(c => c.path === 'quit/confirm'));
  // Protected, hidden, ambiguous, not running.
  for (const [answer, line] of [[{ ok: false, code: 'protected', app: 'Finder' }, 'I never quit the Finder.'], [{ ok: false, code: 'protected', app: 'LocAI Voice' }, "I won't quit LocAI Voice: it is part of LocAI."],
    [{ ok: false, code: 'which-app', candidates: ['Notes', 'Notes Helper'] }, 'Which one: Notes, Notes Helper?'], [{ ok: false, code: 'not-running' }, "Numbers isn't running."]] as const) {
    x = rig({ 'quit/ask': answer }); assert.equal(await x.r.respond(answer.code === 'not-running' ? 'Quit Numbers' : 'Quit Finder', x.ctx()), line);
  }
});

await provesAsync({ ...C, id: 'v6874.g5.the_governor_holds_only_tais_own_heavy_work', sourceRef: 'jobs/queue.createJobQueue mayStartIdle (heartbeat origin only) ← standing/client.governorAllowsIdle' }, async () => {
  let allow = false; const ran: string[] = [];
  const q = createJobQueue({ mayStartIdle: () => allow, persist: () => undefined });
  const run = (name: string) => async () => { ran.push(name); return name; };
  void q.submit({ kind: 'note', title: 'Handover note', origin: 'heartbeat', heavy: true }, run('note')).done.catch(() => undefined);
  void q.submit({ kind: 'lookup', title: 'Look it up', origin: 'conversation', heavy: true }, run('ty')).done.catch(() => undefined);
  await sleep(1700);
  assert.deepEqual(ran, ['ty'], 'what Ty asked for runs under pressure; TAI\'s own heavy work waits');
  allow = true; await sleep(30);
  // (the queue looks again within IDLE_HELD_RECHECK_MS; here the next submit pumps it)
  void q.submit({ kind: 'x', title: 'light', origin: 'heartbeat', heavy: false }, run('light')).done.catch(() => undefined);
  await sleep(1700);
  assert.ok(ran.includes('light'), 'light work is never held');
  // The client's answer: unknown (no reading yet) and normal allow; warning and critical hold.
  let level = 'warning';
  setStandingTransportForTests((async () => Response.json({ level, since: 0, readAt: 0, acts: {} })) as typeof fetch);
  assert.equal(governorAllowsIdle(), true, 'not read yet: nothing is held'); await sleep(10);
  assert.equal(governorAllowsIdle(), false, 'warning: held');
  level = 'normal'; setStandingTransportForTests((async () => Response.json({ level, since: 0, readAt: 0, acts: {} })) as typeof fetch);
  governorAllowsIdle(); await sleep(10); assert.equal(governorAllowsIdle(), true);
  setStandingTransportForTests(null);
});

finishEvidenceSuite('v6.8.7.4 Gate 5 — TAI knows his Mac: the Mac sense, quitting with a yes, the memory governor');
