// v6.8.8.9 session 5, Gate B (B1 to B4): the start brief delivers what he missed. The real standing/startBrief.ts, the real
// live.ts runStartBrief, the real triggers client and nextConversation.withTriggerNotices on a stand-in launcher that keeps
// the queued notices (consume removes one and records its basis), the real standing and activity clients on stand-in
// transports. The speech host is a stand-in. Made-up local day; the brief's clock is passed in. $0, no Mac, no model.
// Proves: a Say missed with LocAI closed (its queued notice and its missed run) is in the next start's brief once, is
// delivered when said (notice consumed, basis spoken) and then does not lead his next conversation; cut short (Stop) it is
// shown, not consumed, held from the conversation, and in the following brief again; a brief that cannot be said waits for
// the warm walk's ready; nothing missed writes one Activity row that says so and says nothing.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { runStartBrief, resetStartBriefForTests, forgetStandingPrefs, type StandingHost } from '../../src/utils/tai/standing/live';
import { startBriefShown, heldNotice, closeStartBrief, DELIVERED_KEY, LAST_OPEN_KEY } from '../../src/utils/tai/standing/startBrief';
import { withTriggerNotices } from '../../src/utils/tai/triggers/nextConversation';
import { setTriggersTransportForTests, type TriggerNotice } from '../../src/utils/tai/triggers/client';
import { setStandingTransportForTests } from '../../src/utils/tai/standing/client';
import { setActivityTransportForTests } from '../../src/utils/tai/activity/client';
import { resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import { __resetDiscoveriesForTests } from '../../src/utils/modelDiscovery';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import * as modelDiscovery from '../../src/utils/modelDiscovery';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const ID = (s: string) => `v6889.s5.b.${s}`;
const at = (h: number, m = 0) => new Date(2031, 0, 6, h, m).getTime();   // a made-up local day
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const READY = () => Promise.resolve();
console.warn = () => undefined;
const noModels = { freshDiscoveries: () => [] } as unknown as Pick<typeof modelDiscovery, 'freshDiscoveries'>;

/* ── the launcher's stand-ins ── */
type Run = { id: string; triggerId: string; name: string; scheduledFor: number; status: 'missed' | 'done' };
let notices: TriggerNotice[] = []; let runs: Run[] = []; let consumed: Array<{ id: string; basis?: string }> = []; let activity: Array<Record<string, any>> = [];
let prefsQuiet: { start: string; end: string } | null = null;
const notice = (id: string, triggerId: string, name: string, text: string): TriggerNotice => ({ id, triggerId, name, at: at(6), headline: name, text, kind: 'reminder' });
function rig(o: { notices?: TriggerNotice[]; runs?: Run[]; quiet?: { start: string; end: string } | null } = {}) {
  resetStartBriefForTests(); resetDispatcherForTests(); forgetStandingPrefs(); __resetDiscoveriesForTests(); localStorage.removeItem(DELIVERED_KEY); localStorage.setItem(LAST_OPEN_KEY, String(at(4)));
  notices = o.notices ?? []; runs = o.runs ?? []; consumed = []; activity = []; prefsQuiet = o.quiet ?? null;
  const ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;
  setTriggersTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace('/launcher/tai/triggers', ''), body = init?.body ? JSON.parse(String(init.body)) : null;
    if (path.startsWith('/notices?')) return ok({ notices });
    if (path === '/notices/consume') { consumed.push({ id: body.id, basis: body.basis }); notices = notices.filter(n => n.id !== body.id); return ok({ ok: true }); }
    if (path === '/notices/present') return ok({ ok: true });
    return ok({ triggers: [], pending: [], loadError: null, now: 0, runs: runs.map(r => ({ ...r, at: r.scheduledFor, finishedAt: null, summary: null, actions: [], delivered: {} })) });
  }) as typeof fetch);
  setStandingTransportForTests((async (url: string) => { const path = String(url).replace('/launcher/tai/standing/', ''); return path === 'prefs' ? ok({ seeApps: true, speakUp: 'important', quietHours: prefsQuiet }) : ok({}); }) as typeof fetch);
  setActivityTransportForTests((async (url: string, init?: RequestInit) => { if (init?.body) { const b = JSON.parse(String(init.body)); if (b.entry) activity.push(b.entry); return ok({ entry: b.entry }); } return ok({}); }) as typeof fetch);
}
const off = () => { setTriggersTransportForTests(null); setStandingTransportForTests(null); setActivityTransportForTests(null); resetDispatcherForTests(); resetStartBriefForTests(); forgetStandingPrefs(); __resetDiscoveriesForTests(); };
function hostOf(o: { live?: boolean; say?: (t: string) => Promise<string> } = {}) {
  const said: string[] = [];
  const host = { say: async (t: string) => { said.push(t); return o.say ? o.say(t) : 'spoken'; }, sayInConversation: async () => true, conversation: () => ({ live: !!o.live, replyActive: false, ownerSpeaking: false }), lastStopAt: () => null, openToday: () => undefined } as unknown as StandingHost;
  return { host, said };
}
const brain = { source: 'qwen-local', streaming: false, respond: async (t: string) => `brain: ${t}` } as unknown as TaiResponder;
const stretch = () => ({ notices: [notice('n1', 't-stretch', 'Stretch', 'Stretch your legs.')], runs: [{ id: 'r1', triggerId: 't-stretch', name: 'Stretch', scheduledFor: at(6), status: 'missed' as const }] });
const count = (s: string, w: string) => s.split(w).length - 1;
const NOW = at(10);

await provesAsync({ ...C, id: ID('a_say_missed_with_locai_closed_is_in_the_brief_once_said_consumed_and_never_leads_the_next_conversation'), sourceRef: 'standing/live.ts runStartBrief (notices + missed run covered by triggerId, deliver spoken) → triggers/client consumeTriggerNotice; nextConversation.withTriggerNotices' }, async () => {
  rig(stretch()); const h = hostOf();
  try {
    assert.equal(await runStartBrief(h.host, noModels, NOW, { ready: READY }), 'spoken');
    assert.equal(h.said.length, 1); assert.match(h.said[0]!, /^You missed Stretch\./); assert.equal(count(h.said[0]!, 'Stretch'), 1, 'the notice and its missed run are one item: said once, not twice');
    await sleep(30); assert.deepEqual(consumed, [{ id: 'n1', basis: 'spoken' }], 'heard, so the queued notice is consumed with basis spoken');
    assert.equal(startBriefShown(), null);
    const r = withTriggerNotices(brain, { refreshMs: 0, now: () => NOW });
    assert.equal(await r.respond('Hello TAI', { turnIndex: 1 } as TaiResponderContext), 'brain: Hello TAI', 'old behaviour: the same Say led his next conversation, days late; it is told once');
    assert.equal(await r.respond('what is 2 plus 2', { turnIndex: 1 } as TaiResponderContext), 'brain: what is 2 plus 2');
    // a new start: the missed run its notice covered is kept as delivered, so it is not told again
    resetStartBriefForTests(); localStorage.setItem(LAST_OPEN_KEY, String(at(4)));
    assert.equal(await runStartBrief(hostOf().host, noModels, NOW, { ready: READY }), 'none', 'what was told is not told again');
  } finally { off(); }
});

await provesAsync({ ...C, id: ID('a_brief_cut_short_is_shown_not_consumed_held_from_the_conversation_and_in_the_following_brief_again'), sourceRef: 'standing/live.ts runStartBrief (host.say stopped → showStartBrief holds), startBrief.heldNotice, nextConversation (heldNotice)' }, async () => {
  rig(stretch()); const cut = hostOf({ say: async () => 'stopped' });
  try {
    assert.equal(await runStartBrief(cut.host, noModels, NOW, { ready: READY }), 'shown', 'Stop: shown, not said');
    assert.equal(cut.said.length, 1); const s = startBriefShown(); assert.ok(s, 'the brief is shown'); assert.match(s!.text, /^You missed Stretch\./);
    await sleep(30); assert.deepEqual(consumed, [], 'not heard whole, so the notice is not consumed'); assert.equal(heldNotice('n1'), true, 'and the shown brief holds it');
    const r = withTriggerNotices(brain, { refreshMs: 0, now: () => NOW });
    assert.equal(await r.respond('Hello TAI', { turnIndex: 1 } as TaiResponderContext), 'brain: Hello TAI', 'while the brief is shown the conversation does not lead with it');
    assert.equal(notices.length, 1, 'still queued');
    // a new start without closing it: it is in the following brief again
    resetStartBriefForTests(); localStorage.setItem(LAST_OPEN_KEY, String(at(4))); assert.equal(heldNotice('n1'), false, 'a new start holds nothing');
    const next = hostOf();
    assert.equal(await runStartBrief(next.host, noModels, NOW, { ready: READY }), 'spoken'); assert.match(next.said[0]!, /^You missed Stretch\./, 'the following brief delivers it');
    await sleep(30); assert.deepEqual(consumed, [{ id: 'n1', basis: 'spoken' }]);
  } finally { off(); }
});

await provesAsync({ ...C, id: ID('a_brief_that_cannot_be_said_is_shown_until_closed_and_closing_it_consumes_with_text_shown'), sourceRef: 'standing/live.ts runStartBrief (live conversation / quiet hours → showStartBrief onClose → deliver text-shown); startBrief.closeStartBrief' }, async () => {
  for (const why of ['a conversation is live', 'quiet hours']) {
    rig({ ...stretch(), quiet: why === 'quiet hours' ? { start: '22:00', end: '08:00' } : null }); const h = hostOf({ live: why === 'a conversation is live' });
    const realNow = Date.now; Date.now = () => at(23, 30);   // quiet hours are read at the test's own time
    try {
      assert.equal(await runStartBrief(h.host, noModels, at(23, 30), { ready: READY }), 'shown', why); assert.deepEqual(h.said, [], `${why}: nothing said`);
    } finally { Date.now = realNow; }
    try {
      assert.ok(startBriefShown(), why); await sleep(30); assert.deepEqual(consumed, [], 'shown is not yet delivered');
      closeStartBrief(); await sleep(30);
      assert.equal(startBriefShown(), null); assert.deepEqual(consumed, [{ id: 'n1', basis: 'text-shown' }], `${why}: closing it consumes the notice with basis text-shown`);
      assert.equal(heldNotice('n1'), false, 'and releases it');
    } finally { off(); }
  }
});

await provesAsync({ ...C, id: ID('the_brief_waits_for_her_voice_to_be_ready_before_it_is_said'), sourceRef: 'standing/live.ts runStartBrief (await o.ready ?? warmWalkDone before host.say)' }, async () => {
  rig(stretch()); const h = hostOf(); let release: () => void = () => undefined; const ready = new Promise<void>(r => { release = r; });
  try {
    const p = runStartBrief(h.host, noModels, NOW, { ready: () => ready });
    await sleep(60); assert.deepEqual(h.said, [], 'her voice is not ready: nothing is said, so no Apple voice and no cut-off first words'); assert.equal(startBriefShown(), null);
    release(); assert.equal(await p, 'spoken'); assert.equal(h.said.length, 1);
  } finally { off(); }
});

await provesAsync({ ...C, id: ID('nothing_missed_writes_one_activity_row_that_says_so_and_says_nothing'), sourceRef: 'standing/live.ts runStartBrief → recordBriefRow (tia.start-brief, nothing to say)' }, async () => {
  rig({}); const h = hostOf();
  try {
    assert.equal(await runStartBrief(h.host, noModels, NOW, { ready: READY }), 'none'); assert.deepEqual(h.said, [], 'nothing is said'); assert.equal(startBriefShown(), null);
    assert.equal(activity.length, 1, 'one row per start'); assert.equal(activity[0]!.capabilityId, 'tia.start-brief'); assert.match(activity[0]!.title, /nothing to say/i); assert.match(activity[0]!.reason, /Nothing was missed/);
    assert.equal(await runStartBrief(h.host, noModels, NOW, { ready: READY }), 'none'); assert.equal(activity.length, 1, 'a second call in the same start writes no second row');
  } finally { off(); }
  rig(stretch()); const s = hostOf();
  try { await runStartBrief(s.host, noModels, NOW, { ready: READY }); assert.equal(activity.length, 1); assert.match(activity[0]!.title, /said/i); assert.equal(activity[0]!.evidence.items, 1, 'a said brief is its own row'); } finally { off(); }
});

finishEvidenceSuite('v6889-s5-gate-b');
