// v6.8.8.13 session 1, the page's side of A2 (Desktop Bridge) and A3 (Media). Real here: senses/desktopBridge.ts (readDesktop,
// desktopDataText), mac/commands.ts (runMacCommands, the media executors, closeUncertainPlay) and the real dispatcher, over a
// stand-in launcher transport that answers from the stand-in LocAI Senses (fixture-senses.mjs, which reads desktop-bridge.mjs and
// media-limits.mjs: house rule 22). Made-up addresses and library. No Mac, no model, no network. $0.
// Proves: a page behind LocAI's own is told as such with its address; only LocAI open is said plainly with no address; a media
// app's unanswered macOS question reaches his line as what to do about it, for a play, a press and a named play that starts Music;
// the page's own deadline for play, control and state is the one from media-limits.mjs.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readDesktop, DESKTOP_CAPABILITY_IDS } from '../../src/utils/tai/senses/desktopBridge';
import { runMacCommands, closeUncertainPlay, resetMacCommandsForTests } from '../../src/utils/tai/mac/commands';
import type { MacCommand } from '../../src/utils/tai/mac/macCommand';
import { setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS, saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests, setCapabilitySwitch } from '../../src/utils/tai/shortcutPrefs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setActivityTransportForTests } from '../../src/utils/tai/activity/client';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import { createSensesTwins, FIXTURE_LIBRARY } from '../../scripts/tai-native/fixture-senses.mjs';
import { MEDIA_CONTROL_PAGE_DEADLINE_MS, MEDIA_PLAY_PAGE_DEADLINE_MS, MEDIA_STATE_PAGE_DEADLINE_MS, mediaPendingLine } from '../../scripts/tai-native/media-limits.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const HIT = FIXTURE_LIBRARY[0]!;

const behave = new Set<string>();
let twins = createSensesTwins({ behave });
const sent: Array<{ module: string; op: string; deadlineMs?: number }> = [];
const fresh = (...b: string[]) => { behave.clear(); for (const x of b) behave.add(x); twins = createSensesTwins({ behave }); sent.length = 0; resetMacCommandsForTests(); };
setNativeTransportForTests((async (_u: string, init?: RequestInit) => {
  const b = JSON.parse(String(init?.body)); sent.push({ module: b.module, op: b.op, deadlineMs: b.deadlineMs });
  const twin = (b.module === 'media' ? twins.media : twins.desktopBridge) as { invoke: (c: unknown) => void };
  const receipt = { callId: 'c', module: b.module, op: b.op, resultClass: 'ok', ms: 1 };
  const frame = await new Promise(resolve => twin.invoke({ op: b.op, args: b.args, finish: (result: unknown) => resolve({ t: 'result', result, receipt }), fail: (code: string, message: string) => resolve({ t: 'error', code, message }) }));
  return new Response(JSON.stringify(frame) + '\n', { status: 200 });
}) as typeof fetch);
setActivityTransportForTests((async (_u: string, init?: RequestInit) => { const b = JSON.parse(String(init?.body ?? '{}')); return new Response(JSON.stringify({ entry: { id: b.entryId ?? 'act-1' } }), { status: 200, headers: { 'Content-Type': 'application/json' } }); }) as typeof fetch);

const mod = (id: string, operations: string[]) => ({ id, version: '1', operations, readiness: 'ready', readinessReason: '', permission: 'not-required' });
resetDispatcherForTests(); resetShortcutPrefsForTests();
setDispatchInputsForTests((): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [mod('desktopBridge', ['finderSelection', 'browserTab', 'clipboard']), mod('media', ['control', 'play', 'library', 'state'])] } } } as never,
  consent: { capabilities: ['desktop-finder', 'desktop-browser', 'desktop-clipboard'].map(id => ({ id, kind: 'standing', armed: true, standing: true, canStand: true })) as never[] },
  shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true }));
for (const id of DESKTOP_CAPABILITY_IDS) setCapabilitySwitch(id, true);

/* ── A2: the page behind LocAI's own ── */
await provesAsync({ ...C, id: 'v68813.s1.a2.a_page_behind_locais_own_is_told_as_that_with_its_address', sourceRef: 'senses/desktopBridge.ts readDesktop, desktopDataText (behindLocAI); fixture-senses.mjs desktop-browser-locai' }, async () => {
  fresh('desktop-browser-locai');
  const r = await readDesktop('browser_tab');
  assert.equal(r.ok, true);
  assert.ok(r.text.includes('Google Chrome, the window behind LocAI\nTitle: Tide times for the week\nAddress: https://example.com/tides?day=1\n'), r.text);
  assert.ok(!/localhost|127\.0\.0\.1|LocAI itself|LocAI Studio/.test(r.text), r.text);
  fresh();
  const plain = await readDesktop('browser_tab');
  assert.ok(plain.text.includes('Address: https://example.com/tides?day=1') && !plain.text.includes('behind LocAI'), 'a page in front is not said to be behind anything');
});
await provesAsync({ ...C, id: 'v68813.s1.a2.only_locai_open_is_said_plainly_with_no_address', sourceRef: 'senses/desktopBridge.ts desktopDataText (reason locai-tab); fixture-senses.mjs desktop-browser-only-locai' }, async () => {
  fresh('desktop-browser-only-locai');
  const r = await readDesktop('browser_tab');
  assert.equal(r.ok, true);
  assert.equal(r.text, 'Active browser tab (data, from his Mac): his front Google Chrome tab is LocAI itself, the page he is talking to you in, and no other Google Chrome window or tab holds a web page. If he means another page, ask him to bring that tab to the front of its own window and ask again.');
});

/* ── v6.9 S1 (A2): a page beside LocAI, minimized, or behind a tools window ── */
await provesAsync({ ...C, id: 'v69.s1.a2.a_page_in_another_tab_or_window_is_told_as_where_it_was', sourceRef: 'senses/desktopBridge.ts readDesktop, desktopDataText foundWords, desktopWhy; fixture-senses.mjs desktop-browser-locai-tabs, -minimized, -utility' }, async () => {
  const CASES: Array<[string, string, Record<string, unknown>]> = [
    ['desktop-browser-locai-tabs', 'Google Chrome (LocAI is in front; this is the tab nearest to it, not one he has in front, and 2 more tabs hold pages: say which page you took)', { reason: 'other-tab', behindLocAI: true }],
    ['desktop-browser-minimized', 'Google Chrome (LocAI is in front; this page is in a minimized window)', { reason: 'minimized-window', behindLocAI: true }],
    ['desktop-browser-utility', 'Google Chrome, the window behind the one in front, which shows no web page', { reason: 'next-window' }],
  ];
  for (const [behaviour, where, codes] of CASES) {
    fresh(behaviour);
    const r = await readDesktop('browser_tab');
    assert.equal(r.ok, true, behaviour);
    assert.ok(r.text.includes(`${where}\nTitle: Tide times for the week\nAddress: https://example.com/tides?day=1\n`), r.text);
    assert.deepEqual(r.why, { browser: 'Google Chrome', ...codes }, `${behaviour}: codes only, never an address or a title`);
  }
});

/* ── A3: macOS's question, on his line ── */
const line = async (cmd: MacCommand) => {
  const routes: Array<Record<string, any>> = [];
  const said = await runMacCommands([cmd], { turnIndex: 1, currentTurnId: 'm-1', sessionId: 's-m', onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: () => {} } as unknown as TaiResponderContext, 'owner-intent');
  return { said, outcome: routes.at(-1)?.macCommand?.outcome as string };
};
const PLAY: Extract<MacCommand, { kind: 'play' }> = { kind: 'play', app: 'music', what: HIT.title, whatIs: 'song' };

await provesAsync({ ...C, id: 'v68813.s1.a3.an_unanswered_macos_question_reaches_his_line_and_is_not_done', sourceRef: 'mac/commands.ts runMacCommands; fixture-senses.mjs media-automation-pending; media-limits.mjs mediaPendingLine' }, async () => {
  for (const [cmd, name, b] of [[PLAY, 'Music', []], [PLAY, 'Music', ['music-not-running']], [{ kind: 'media', app: 'music', action: 'pause' }, 'Music', []], [{ kind: 'media', app: 'tv', action: 'play' }, 'TV', []], [{ kind: 'media', app: 'spotify', action: 'next' }, 'Spotify', []]] as Array<[MacCommand, string, string[]]>) {
    fresh('media-automation-pending', ...b);
    const r = await line(cmd);
    assert.ok(r.said.includes(`didn't happen: ${mediaPendingLine(name)}`), r.said);
    assert.notEqual(r.outcome, 'done'); assert.deepEqual([twins.media.pressed, twins.media.played], [[], []]);
  }
  // he chose Allow and asked again: it plays
  behave.delete('media-automation-pending');
  assert.match((await line(PLAY)).said, new RegExp(`^Playing “${HIT.title}”`));
});

await provesAsync({ ...C, id: 'v68813.s1.a3.the_page_waits_as_long_as_media_limits_says_for_play_control_and_state', sourceRef: 'mac/commands.ts media executors and closeUncertainPlay (deadlineMs)' }, async () => {
  fresh();
  await line(PLAY); await line({ kind: 'media', app: 'music', action: 'pause' });
  await closeUncertainPlay(PLAY, 'act-1', { wait: async () => {}, event: (async () => ({})) as never });
  assert.deepEqual(sent.filter(s => s.module === 'media').map(s => [s.op, s.deadlineMs]), [['play', MEDIA_PLAY_PAGE_DEADLINE_MS], ['control', MEDIA_CONTROL_PAGE_DEADLINE_MS], ['state', MEDIA_STATE_PAGE_DEADLINE_MS]]);
});

/* ── Gate 0.3: with Zero-egress on, what he names plays from his own library and is never looked up online ── */
await provesAsync({ ...C, id: 'v68813.s1.g03.zero_egress_plays_from_his_library_and_looks_nothing_up', sourceRef: 'mac/commands.ts mac.media.play executor and doneLine; MediaModule.swift playNamed (search: false), as fixture-senses.mjs answers it' }, async () => {
  const miss: MacCommand = { kind: 'play', app: 'music', what: 'Not In His Library', whatIs: 'song' };
  try {
    saveCloudPrefs({ zeroEgress: true });
    fresh(); assert.match((await line(PLAY)).said, new RegExp(`Playing “${HIT.title}”`));
    fresh(); assert.ok((await line(miss)).said.includes("I didn't find “Not In His Library” in your Music library, and with Zero-egress on I didn't look it up online."));
    fresh('media-hangs'); await line({ kind: 'media', app: 'music', action: 'pause' }); twins.media.automation.confirmed = ['com.apple.Music'];
    assert.ok((await line(PLAY)).said.includes("in time, and with Zero-egress on I didn't open Music's search."));
    fresh(); const spotify = (await line({ ...miss, app: 'spotify' } as MacCommand)).said; assert.ok(/Zero-egress is on/.test(spotify) && /In Spotify she can only look it up online/.test(spotify), spotify); assert.deepEqual(sent, [], 'Spotify is not asked at all');
    saveCloudPrefs({ zeroEgress: false });
    fresh(); assert.ok((await line(miss)).said.includes("so I opened Music's search for it."), 'off: as before');
  } finally { saveCloudPrefs({ zeroEgress: false }); }
});

setNativeTransportForTests(null); setActivityTransportForTests(null);
finishEvidenceSuite('v6.8.8.13 s1 — the page behind LocAI, and macOS\'s media question on his line');
