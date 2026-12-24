// v6.8.8.10 session 5, Gate Z0.5 (a, b) and Z0.6 (pure): a Say waits about as long as its sentence takes and then says
// `unconfirmed`; the start brief counts that as said (once per start, no card, notice consumed, its Activity row says why);
// the stage's status corner takes only foreground work. Real: sayAloud.ts, standing/live.ts runStartBrief, the triggers,
// standing and activity clients on stand-in transports, TaiJobs.tsx. Stand-ins: the LocAI Voice bridge and a timer that
// records its delays. Made-up local day. $0, no Mac, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { sayAloud, sayWaitMs, sayingNow, resetSayForTests, SAY_WAIT_MAX_MS } from '../../src/utils/tai/triggers/sayAloud';
import { speakable } from '../../src/utils/tai/speakable';
import type { SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { runStartBrief, resetStartBriefForTests, forgetStandingPrefs, type StandingHost } from '../../src/utils/tai/standing/live';
import { startBriefShown, DELIVERED_KEY, LAST_OPEN_KEY } from '../../src/utils/tai/standing/startBrief';
import { setTriggersTransportForTests, type TriggerNotice } from '../../src/utils/tai/triggers/client';
import { setStandingTransportForTests } from '../../src/utils/tai/standing/client';
import { setActivityTransportForTests } from '../../src/utils/tai/activity/client';
import { resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import { __resetDiscoveriesForTests } from '../../src/utils/modelDiscovery';
import type * as modelDiscovery from '../../src/utils/modelDiscovery';
import { doingNow, foregroundJobs, TaiDoingLine } from '../../src/components/TaiJobs';
import { createJobQueue } from '../../src/utils/tai/jobs/queue';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const ID = (s: string) => `v68810.z0.${s}`;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
console.warn = () => undefined;

/* A LocAI Voice that takes the sentence and never reports its end. */
function mute() {
  const commands: Array<Record<string, any>> = [];
  const bridge: SpeechBridge = {
    async get() { return { ok: true, status: 200, body: { state: 'running', subscribed: false } }; },
    async events() {},
    async post(path, body: any) { commands.push({ path, ...(body ?? {}) }); return { ok: true, status: 202, body: { ok: true } }; },
  };
  return { bridge, commands };
}
/* Records every timer of five seconds or more (only a Say's deadline is that long here) and lets it pass at once. */
async function withShortDeadlines<T>(run: (asked: number[]) => Promise<T>): Promise<T> {
  const real = globalThis.setTimeout, asked: number[] = [];
  (globalThis as { setTimeout: unknown }).setTimeout = ((f: () => void, ms?: number, ...a: unknown[]) => { if ((ms ?? 0) >= 5000) { asked.push(ms!); return real(f, 5, ...a); } return real(f, ms, ...a); }) as typeof setTimeout;
  try { return await run(asked); } finally { (globalThis as { setTimeout: unknown }).setTimeout = real; }
}

await provesAsync({ ...C, id: ID('a_say_with_no_end_reported_waits_about_as_long_as_its_sentence_then_is_unconfirmed'), sourceRef: 'triggers/sayAloud.ts sayWaitMs, sayAloud deadline' }, async () => {
  const short = 'Stretch your legs.', long = 'A much longer line. '.repeat(20);
  assert.ok(sayWaitMs(short) < 10_000 && sayWaitMs(short) > 5_000, `a short sentence: seconds, not a minute (${sayWaitMs(short)})`);
  assert.ok(sayWaitMs(long) > sayWaitMs(short), 'a longer sentence is given longer');
  assert.equal(sayWaitMs('x'.repeat(5000)), SAY_WAIT_MAX_MS); assert.equal(SAY_WAIT_MAX_MS, 60_000, 'never past a minute');
  for (const text of [short, long]) {
    resetSayForTests(); const v = mute();
    const [r, asked] = await withShortDeadlines(async asked => [await sayAloud(text, { id: 'a', name: 'TIA' }, { bridge: v.bridge, voiceId: () => null }), asked] as const);
    assert.equal(r.outcome, 'unconfirmed');
    assert.deepEqual(asked, [sayWaitMs(speakable(text).text)], 'the wait for its end is the sentence\'s own');
    assert.equal(sayingNow(), null, 'the "is saying" line is cleared');
  }
  resetSayForTests(); const v = mute();
  const asked = await withShortDeadlines(async asked => { await sayAloud(short, { id: 'b', name: 'TIA' }, { bridge: v.bridge, voiceId: () => null, speakTimeoutMs: 7_000 }); return asked; });
  assert.deepEqual(asked, [7_000], 'a caller\'s own deadline still wins');
});

/* ── the launcher's stand-ins ── */
const at = (h: number) => new Date(2031, 0, 6, h).getTime();
let notices: TriggerNotice[] = [], consumed: Array<{ id: string; basis?: string }> = [], activity: Array<Record<string, any>> = [];
const off = () => { setTriggersTransportForTests(null); setStandingTransportForTests(null); setActivityTransportForTests(null); resetDispatcherForTests(); resetStartBriefForTests(); forgetStandingPrefs(); __resetDiscoveriesForTests(); };
function rig() {
  resetStartBriefForTests(); resetDispatcherForTests(); forgetStandingPrefs(); __resetDiscoveriesForTests(); localStorage.removeItem(DELIVERED_KEY); localStorage.setItem(LAST_OPEN_KEY, String(at(4)));
  notices = [{ id: 'n1', triggerId: 't1', name: 'Stretch', at: at(6), headline: 'Stretch', text: 'Stretch your legs.', kind: 'reminder' }]; consumed = []; activity = [];
  const ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
  setTriggersTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace('/launcher/tai/triggers', ''), body = init?.body ? JSON.parse(String(init.body)) : null;
    if (path.startsWith('/notices?')) return ok({ notices });
    if (path === '/notices/consume') { consumed.push({ id: body.id, basis: body.basis }); notices = notices.filter(n => n.id !== body.id); }
    return ok({ ok: true, triggers: [], pending: [], loadError: null, now: 0, runs: [] });
  }) as typeof fetch);
  setStandingTransportForTests((async (url: string) => ok(String(url).endsWith('prefs') ? { seeApps: true, speakUp: 'important', quietHours: null } : {})) as typeof fetch);
  setActivityTransportForTests((async (_u: string, init?: RequestInit) => { if (init?.body) { const b = JSON.parse(String(init.body)); if (b.entry) activity.push(b.entry); return ok({ entry: b.entry }); } return ok({}); }) as typeof fetch);
}
const hostOf = (outcome: string) => {
  const said: string[] = [];
  const host = { say: async (t: string) => { said.push(t); return outcome; }, sayInConversation: async () => true, conversation: () => ({ live: false, replyActive: false, ownerSpeaking: false }), lastStopAt: () => null, openToday: () => undefined } as unknown as StandingHost;
  return { host, said };
};
const noModels = { freshDiscoveries: () => [] } as unknown as Pick<typeof modelDiscovery, 'freshDiscoveries'>;
const READY = () => Promise.resolve();

await provesAsync({ ...C, id: ID('an_unconfirmed_start_brief_counts_as_said_once_no_card_notice_consumed_and_the_row_says_why'), sourceRef: 'standing/live.ts runStartBrief (unconfirmed counts as said)' }, async () => {
  try {
    rig(); const heard = hostOf('spoken');
    assert.equal(await runStartBrief(heard.host, noModels, at(10), { ready: READY }), 'spoken'); await sleep(30);
    const heardWhy = activity[0]!.reason as string; off();
    rig(); const h = hostOf('unconfirmed');
    assert.equal(await runStartBrief(h.host, noModels, at(10), { ready: READY }), 'spoken'); await sleep(30);
    assert.equal(h.said.length, 1); assert.equal(startBriefShown(), null, 'not shown again as a card');
    assert.deepEqual(consumed, [{ id: 'n1', basis: 'spoken' }], 'delivered once, as spoken');
    assert.equal(activity.length, 1); assert.equal(activity[0]!.evidence.outcome, 'spoken');
    assert.ok(activity[0]!.reason && activity[0]!.reason !== heardWhy, 'the row says why it counts as said although no end was reported');
    assert.equal(await runStartBrief(h.host, noModels, at(10), { ready: READY }), 'none', 'once per start of LocAI');
    assert.equal(h.said.length, 1); assert.equal(activity.length, 1); assert.equal(consumed.length, 1);
  } finally { off(); }
});

const spanText = async (node: React.ReactNode) => {
  const el = document.createElement('div'); document.body.append(el); const root = createRoot(el);
  await act(async () => { root.render(node); });
  const out = el.querySelector('[data-tai-doing]')?.textContent ?? null;
  await act(async () => root.unmount()); el.remove(); return out;
};

await provesAsync({ ...C, id: ID('the_stage_corner_takes_foreground_work_only_never_a_queued_waiting_or_background_job'), sourceRef: 'components/TaiJobs.tsx foregroundJobs, TaiDoingLine foreground' }, async () => {
  const q = createJobQueue();
  q.mirror({ id: 'hub-note', kind: 'hub', title: 'My note for next time', state: 'queued', progress: 'Waiting until the Mac is idle', createdAt: Date.now(), hub: { jobId: 'note' } });
  q.mirror({ id: 'hub-wait', kind: 'hub', title: 'Coin flip', state: 'waiting-on-you', progress: '', createdAt: Date.now(), hub: { jobId: 'wait' } });
  q.mirror({ id: 'hub-run', kind: 'hub', title: 'Background crew', state: 'running', progress: 'Working.', createdAt: Date.now(), hub: { jobId: 'run' } });
  assert.equal(q.jobs().length, 3);
  assert.deepEqual(foregroundJobs(q.jobs()), []);
  assert.ok(doingNow(q.jobs()), 'Mini TIA\'s line still has something to say');
  assert.ok(await spanText(React.createElement(TaiDoingLine, { queue: q })), 'the normal line shows the board');
  assert.equal(await spanText(React.createElement(TaiDoingLine, { queue: q, foreground: true, afterMs: 0 })), null, 'nothing on the stage');
  let release!: () => void;
  const look = q.submit({ kind: 'web-lookup', title: 'Looking up the weather', origin: 'conversation', heavy: true, inTurn: true }, () => new Promise<void>(r => { release = r; }));
  await sleep(20);
  assert.deepEqual(foregroundJobs(q.jobs()).map(j => j.title), ['Looking up the weather']);
  const shown = await spanText(React.createElement(TaiDoingLine, { queue: q, foreground: true, afterMs: 0 }));
  assert.ok(shown?.startsWith('Looking up the weather'), `the turn's own lookup is on the stage: ${shown}`);
  assert.ok(!shown!.includes('more'), 'and it counts no background work');
  release(); await look.done;
});

finishEvidenceSuite('v68810-z0-stage-brief');
