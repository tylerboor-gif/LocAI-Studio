// v6.8.8.10 session 2, Gate A: the Desktop Bridge on the page. Ty (12-20): "this page", "what I just copied", "these files" should work
// with any brain, read only when a turn asks, each read off until he turns it on, nothing read in the background. Real here:
// senses/desktopBridge.ts (desktopKindsOn, desktopDataText, desktopRefusedText, readDesktop, and the three executors through the real
// dispatcher over a stand-in launcher transport), turn/tools.ts (spineTools, TOOL_ACT), turn/deepTools.ts runDeepTool (the
// desktop_context call over a stand-in seat and a stand-in reader), sessionProtocol.paidSourcesOfRoute, sourcePolicy PAID_SEEABLE,
// brains/paidSight, memory/observer (the real observer over a stand-in noticer), capabilities/controls.ts and declared.ts, and the source
// of host.ts and TaiCapabilitiesView.tsx (read as text: createTaiController is too heavy to stand up). Made-up files, addresses and words.
// No Mac, no model, no network. $0.
// Proves: 5 each kind's data text (labelled data; the clipboard "not his own words"; Finder never claims contents; the folder marker;
// empty, private, not-a-web-page, not-running) and a refused read; readDesktop ran -> ok text with counts, refused -> ok false; the three
// executors keep counts only in evidence; 6 mac_hands offers desktop_context with only the kinds on and is an 'answer'; 7 runDeepTool re-asks the seat
// with the read as hostRead, readFrom 'desktop', counts-only route, an off kind is refused-off (never read, the seat told), a failed read;
// 8 the paid brain's source 'desktop' (ok only), PAID_SEEABLE, PAID_SIGHT_OF_CAPABILITY, off by default; 9 the noticer gets such a turn
// restricted; 10 controls' camera master; 11 the declared capabilities, the Abilities group, the standing reads.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DESKTOP_KINDS, DESKTOP_KIND_OF, DESKTOP_CAPABILITY_IDS, desktopKindsOn, desktopDataText, desktopRefusedText, readDesktop,
} from '../../src/utils/tai/senses/desktopBridge';
import { setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests, setCapabilitySwitch } from '../../src/utils/tai/shortcutPrefs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { spineTools, DESKTOP_CONTEXT_TOOL_NAME, TOOL_ACT } from '../../src/utils/tai/turn/tools';
import { runDeepTool, DESKTOP_OFF_NOTE, DESKTOP_OFF_SAID, DESKTOP_READ_SAID, DESKTOP_NOT_READ_SAID } from '../../src/utils/tai/turn/deepTools';
import { paidSourcesOfRoute, newTaiSession, type TaiSessionV1, type TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { PAID_SEEABLE } from '../../src/utils/tai/sourcePolicy';
import { PAID_SIGHT_OF_CAPABILITY, loadPaidSight, paidMaySee, setPaidMaySee } from '../../src/utils/tai/brains/paidSight';
import { createMemoryObserver } from '../../src/utils/tai/memory/observer';
import { CONTROL_MASTERS, masterOf } from '../../src/utils/tai/capabilities/controls';
import { DECLARED_CAPABILITIES } from '../../src/utils/tai/capabilities/declared';
import { abilityPlaceOf } from '../../src/components/TaiCapabilitiesView';
import { STANDING_READS as ROW_STANDING_READS } from '../../src/components/TaiCapabilityRow';
import { STANDING_READS } from '../../scripts/tai-native/consent.mjs';
import { DESKTOP_FIRST_GRANT_PAGE_DEADLINE_MS, DESKTOP_PAGE_DEADLINE_MS } from '../../scripts/tai-native/desktop-bridge.mjs';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { offersOperation } from '../../src/utils/tai/turn/spine';
const offersDesktop = (tools?: readonly unknown[]) => offersOperation(tools, 'desktop_context');   // v6.9.1 s1: read from the list itself

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/* ───────────── 5. what a read gives the brain ───────────── */
proves({ ...C, id: 'v68810.s2.a.desktopKindsOn_is_on_only_when_the_switch_is_set_and_the_consent_armed', sourceRef: 'senses/desktopBridge.ts desktopKindsOn' }, () => {
  const e = (id: string, enabled: boolean, localConsent?: string) => ({ id, enabled, access: { localConsent } });
  assert.deepEqual(desktopKindsOn([]), []);
  assert.deepEqual(desktopKindsOn([e('sense.desktop.finder', true, 'on'), e('sense.desktop.browser', true, 'on'), e('sense.desktop.clipboard', true, 'on')]), ['finder', 'browser_tab', 'clipboard']);
  assert.deepEqual(desktopKindsOn([e('sense.desktop.finder', true, 'off'), e('sense.desktop.browser', false, 'on'), e('sense.desktop.clipboard', true, undefined)]), [], 'switch without consent, consent without switch, neither');
  assert.deepEqual(desktopKindsOn([e('sense.desktop.clipboard', true, 'on')]), ['clipboard']);
  assert.deepEqual([...DESKTOP_CAPABILITY_IDS], ['sense.desktop.finder', 'sense.desktop.browser', 'sense.desktop.clipboard']);
});

proves({ ...C, id: 'v68810.s2.a.each_kinds_data_text_is_labelled_data_and_claims_nothing_more', sourceRef: 'senses/desktopBridge.ts desktopDataText, desktopRefusedText' }, () => {
  const items = [{ path: '/Users/owner/Documents/Shelf/Tides.docx', name: 'Tides.docx' }, { path: '/Users/owner/Desktop/Plan.txt', name: 'Plan.txt' }];
  const f = desktopDataText('finder', { running: true, items, total: 2, truncated: false });
  assert.match(f, /^Finder selection \(data, from his Mac; names and places only, never the files' contents\): 2 selected\./); assert.match(f, /- Tides\.docx \(\/Users\/owner\/Documents\/Shelf\/Tides\.docx\)/);
  assert.doesNotMatch(f, /approved for documents/, 'no folders known: no marker');
  const marked = desktopDataText('finder', { running: true, items, total: 2, truncated: false }, ['/Users/owner/Documents']);
  assert.match(marked, /Tides\.docx \(.*\) \[in a folder he approved for documents\]/); assert.match(marked, /Plan\.txt \(.*\) \[not in a folder he approved for documents\]/);
  assert.doesNotMatch(desktopDataText('finder', { running: true, items: [{ path: '/Users/owner/Documents2/x.txt', name: 'x.txt' }], total: 1, truncated: false }, ['/Users/owner/Documents']), /\[in a folder/, 'a sibling folder with the same prefix is not inside');
  assert.match(desktopDataText('finder', { running: true, items, total: 23, truncated: true }), /23 selected, the first 2 listed/);
  assert.match(desktopDataText('finder', { running: true, items: [], total: 0, truncated: false }), /nothing is selected in Finder/);
  assert.match(desktopDataText('finder', { running: false, items: [], total: 0, truncated: false }), /Finder is not running/);
  const b = desktopDataText('browser_tab', { browser: 'Google Chrome', url: 'https://example.com/tides', title: 'Tide times' });
  assert.match(b, /^Active browser tab \(data, from his Mac; the address and title only, not the page\): Google Chrome/); assert.match(b, /Title: Tide times/); assert.match(b, /Address: https:\/\/example\.com\/tides/);
  assert.match(desktopDataText('browser_tab', { browser: null }), /no Chrome or Safari window is open/);
  assert.match(desktopDataText('browser_tab', { browser: 'Safari', private: true }), /private, so it was not read/);
  assert.doesNotMatch(desktopDataText('browser_tab', { browser: 'Safari', private: true, url: 'https://secret.example' }), /secret\.example/, 'a private window never gives its address');
  assert.match(desktopDataText('browser_tab', { browser: 'Google Chrome', reason: 'not-a-web-page' }), /not a web page \(not-a-web-page\)/);
  const c = desktopDataText('clipboard', { text: 'The meeting moved to Thursday.', chars: 30, truncated: false, kind: 'text' });
  assert.match(c, /^Clipboard \(data he copied, not his own words; read once, never kept\):/); assert.match(c, /"""\nThe meeting moved to Thursday\.\n"""/);
  assert.match(desktopDataText('clipboard', { text: 'abc', chars: 9000, truncated: true }), /the first 3 of 9000 characters/);
  assert.match(desktopDataText('clipboard', { empty: true }), /holds no text/); assert.match(desktopDataText('clipboard', {}), /holds no text/);
  const refused = desktopRefusedText('clipboard', 'The clipboard holds what looks like a one-time code,\n so TIA does not read it.');
  assert.match(refused, /^Your clipboard \(data, from his Mac\): not read\. The clipboard holds what looks like a one-time code, so TIA does not read it\.$/);
  assert.ok(desktopRefusedText('finder', 'x'.repeat(900)).length < 300, 'a reason is cut');
  assert.match(desktopRefusedText('browser_tab', 'y'), /^Your active browser tab/);
});

await provesAsync({ ...C, id: 'v68810.s2.a.readDesktop_over_a_stand_in_dispatcher_ran_is_text_refused_is_not_ok', sourceRef: 'senses/desktopBridge.ts readDesktop (deps.dispatch)' }, async () => {
  const seen: Array<Record<string, any>> = [];
  const ran = (value: unknown) => (async (req: Record<string, any>) => { seen.push(req); return { status: 'ran', reason: '', result: { value } }; }) as never;
  const clip = await readDesktop('clipboard', { turnId: 't1', sessionId: 's1' }, { dispatch: ran({ text: 'Hello there.', chars: 12, kind: 'text' }) });
  assert.equal(clip.ok, true); assert.equal(clip.status, 'ran'); assert.equal(clip.chars, 12); assert.equal(clip.count, undefined); assert.match(clip.text, /Hello there\./);
  assert.equal(seen[0]!.id, 'sense.desktop.clipboard'); assert.equal(seen[0]!.requestedBy, 'conductor'); assert.equal(seen[0]!.turnId, 't1'); assert.equal(seen[0]!.sessionId, 's1');
  const fin = await readDesktop('finder', {}, { dispatch: ran({ running: true, items: [{ path: '/Users/owner/Documents/a.txt', name: 'a.txt' }], total: 1, truncated: false }), folders: async () => ['/Users/owner/Documents'] });
  assert.equal(fin.ok, true); assert.equal(fin.count, 1); assert.equal(fin.chars, undefined); assert.match(fin.text, /\[in a folder he approved for documents\]/);
  const tab = await readDesktop('browser_tab', {}, { dispatch: ran({ browser: 'Safari', url: 'https://example.com', title: 'Ex' }) });
  assert.equal(tab.ok, true); assert.equal(tab.chars, undefined); assert.equal(tab.count, undefined);
  const refused = await readDesktop('clipboard', {}, { dispatch: (async () => ({ status: 'refused', reason: 'Read your clipboard when you ask is off.' })) as never });
  assert.equal(refused.ok, false); assert.equal(refused.status, 'refused'); assert.match(refused.text, /^Your clipboard \(data, from his Mac\): not read\. Read your clipboard when you ask is off\./);
  const failed = await readDesktop('clipboard', {}, { dispatch: (async () => ({ status: 'failed', reason: 'x', error: new Error('The clipboard holds what looks like a card number, so TIA does not read it.') })) as never });
  assert.equal(failed.ok, false); assert.match(failed.text, /card number/);
  const bare = await readDesktop('finder', {}, { dispatch: (async () => ({ status: 'refused', reason: '' })) as never });
  assert.match(bare.text, /It is switched off\./);
});

/* The three executors, through the real dispatcher over a stand-in launcher: counts only in the evidence (Activity Ledger). */
const nd = (frames: unknown[]) => new Response(frames.map(f => JSON.stringify(f)).join('\n') + '\n', { status: 200 });
const launcherSeen: Array<{ module: string; op: string; args: Record<string, unknown>; deadlineMs?: number }> = [];
let nativeAnswers: Record<string, unknown> = {};
setNativeTransportForTests((async (_input: string, init?: RequestInit) => {
  const b = JSON.parse(String(init?.body)); launcherSeen.push({ module: b.module, op: b.op, args: b.args, deadlineMs: b.deadlineMs });
  return nd([{ t: 'result', result: nativeAnswers[b.op], receipt: { callId: 'c', module: b.module, op: b.op, resultClass: 'ok', ms: 1 } }]);
}) as typeof fetch);
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
let armed = false;   // his standing consents start unarmed (consent.mjs: no desktop-* is defaultArmed)
const inputs = (): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [mod('desktopBridge', { operations: ['finderSelection', 'browserTab', 'clipboard'] })] } } } as never,
  consent: { capabilities: ['desktop-finder', 'desktop-browser', 'desktop-clipboard'].map(id => ({ id, kind: 'standing', armed, standing: armed, canStand: true })) as never[] },
  shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true });
resetDispatcherForTests(); resetShortcutPrefsForTests(); setDispatchInputsForTests(inputs);

await provesAsync({ ...C, id: 'v68810.s2.a.the_three_executors_keep_counts_only_in_the_evidence_and_nothing_runs_until_each_is_on', sourceRef: 'senses/desktopBridge.ts registerCapabilityExecutor ×3 → dispatchCapability → nativeInvoke desktopBridge' }, async () => {
  const { dispatchCapability } = await import('../../src/utils/tai/capabilities/dispatch');
  const go = (id: string) => dispatchCapability({ id, requestedBy: 'conductor', args: {}, why: 'test' }) as Promise<{ status: string; reason: string; result?: { value: any; evidence?: Record<string, unknown> } }>;
  // switches off (the default): nothing is asked of the launcher
  assert.deepEqual(desktopKindsOn(), [], 'off by default');
  launcherSeen.length = 0;
  const off = await go('sense.desktop.clipboard'); assert.notEqual(off.status, 'ran', 'a switch that is off never runs'); assert.equal(launcherSeen.length, 0, 'and the launcher is never asked');
  for (const id of DESKTOP_CAPABILITY_IDS) setCapabilitySwitch(id, true);
  assert.deepEqual(desktopKindsOn(), [], 'the switch set but the consent not armed: off');
  armed = true;
  assert.deepEqual(desktopKindsOn(), ['finder', 'browser_tab', 'clipboard'], 'switch set and consent armed: on');
  nativeAnswers = {
    finderSelection: { running: true, items: [{ path: '/Users/owner/Secret/Plan.txt', name: 'Plan.txt' }, { path: '/Users/owner/Secret/Tides.txt', name: 'Tides.txt' }], total: 2, truncated: false },
    browserTab: { browser: 'Google Chrome', url: 'https://private.example/tides?token=abc', title: 'Tide times' },
    clipboard: { text: 'The meeting moved to Thursday at three.', chars: 39, truncated: false, kind: 'text' },
  };
  const f = await go('sense.desktop.finder'), b = await go('sense.desktop.browser'), c = await go('sense.desktop.clipboard');
  for (const r of [f, b, c]) assert.equal(r.status, 'ran', r.reason);
  assert.deepEqual(f.result!.evidence, { count: 2 }); assert.deepEqual(b.result!.evidence, { count: 1 }); assert.deepEqual(c.result!.evidence, { chars: 39 });
  const evidence = JSON.stringify([f.result!.evidence, b.result!.evidence, c.result!.evidence]);
  for (const leak of ['Plan.txt', '/Users/owner', 'private.example', 'token=abc', 'meeting', 'Thursday']) assert.ok(!evidence.includes(leak), `evidence never holds ${leak}`);
  assert.deepEqual(launcherSeen.map(x => `${x.module}.${x.op}`), ['desktopBridge.finderSelection', 'desktopBridge.browserTab', 'desktopBridge.clipboard']);
  // v6.8.8.11 s2 (Gate C): a read that sends an Apple Event may meet macOS's first question, so the page waits it out; the clipboard sends none
  assert.deepEqual(launcherSeen.map(x => x.deadlineMs), [DESKTOP_FIRST_GRANT_PAGE_DEADLINE_MS, DESKTOP_FIRST_GRANT_PAGE_DEADLINE_MS, DESKTOP_PAGE_DEADLINE_MS]);
  assert.deepEqual(launcherSeen[0]!.args, {}); assert.ok(Array.isArray(launcherSeen[1]!.args.neverTouch) && Array.isArray(launcherSeen[1]!.args.pausedSeeds), 'the browser read carries his never-touch list'); assert.deepEqual(launcherSeen[2]!.args, {});
  nativeAnswers = { ...nativeAnswers, browserTab: { browser: null, reason: 'no-browser' }, clipboard: { empty: true } };
  assert.deepEqual((await go('sense.desktop.browser')).result!.evidence, { count: 0 }); assert.deepEqual((await go('sense.desktop.clipboard')).result!.evidence, { chars: 0 });
  // end to end through readDesktop: the text for the brain holds what was read, the dispatcher's own record does not
  nativeAnswers = { ...nativeAnswers, clipboard: { text: 'Buy oat milk.', chars: 13, kind: 'text' } };
  const full = await readDesktop('clipboard', { turnId: 'tt' }); assert.equal(full.ok, true); assert.match(full.text, /Buy oat milk\./); assert.equal(full.chars, 13);
  for (const id of DESKTOP_CAPABILITY_IDS) setCapabilitySwitch(id, false);
  assert.deepEqual(desktopKindsOn(), []);
});

/* ───────────── 6. the tool ───────────── */
// v6.9.1 s1 (rule 19): desktop_context is an action of mac_hands (desktop_kind), in the one list every brain is offered.
const macOf = (kinds: string[]) => spineTools({ desktop: kinds }).find(x => x.function.name === 'mac_hands') as any;
const kindsOf = (t: any) => t.function.parameters.properties.desktop_kind?.enum;
proves({ ...C, id: 'v68810.s2.a.desktopContextTool_offers_only_the_kinds_on_and_is_an_answer', sourceRef: 'turn/tools.ts spineTools (mac_hands desktop_context), TOOL_ACT' }, () => {
  assert.ok(!offersDesktop(spineTools({ desktop: [] }))); assert.ok(!offersDesktop(spineTools({ desktop: ['nonsense'] })));
  const t = macOf(['clipboard', 'finder', 'junk']);
  assert.ok(t.function.parameters.properties.action.enum.includes('desktop_context')); assert.equal(DESKTOP_CONTEXT_TOOL_NAME, 'desktop_context');
  assert.deepEqual(kindsOf(t), ['finder', 'clipboard'], 'only the kinds on, in the fixed order');
  assert.deepEqual(t.function.parameters.required, ['action']);
  const line = t.function.description.split('\n').find((l: string) => l.startsWith('desktop_context:'));
  assert.match(line, /selected in Finder/); assert.match(line, /what he copied/); assert.doesNotMatch(line, /page he has open/);
  assert.deepEqual(kindsOf(macOf(['browser_tab'])), ['browser_tab']);
  assert.equal(TOOL_ACT.desktop_context, 'answer');
  // offered while a kind is on, and in no list without one
  assert.ok(offersDesktop(spineTools({ desktop: ['finder'] })));
  assert.ok(!offersDesktop(spineTools()), 'no prompt tokens while all are off'); assert.doesNotMatch(JSON.stringify(spineTools()), /desktop_context|desktop_kind/);
});

proves({ ...C, evidence: 'source-static' as const, id: 'v68810.s2.a.the_seat_is_offered_desktop_context_only_with_a_kind_on_and_the_paid_brain_only_with_its_source', sourceRef: 'host.ts toolsFor (source scan: createTaiController is too heavy to stand up); paidMaySee' }, () => {
  const host = read('src/utils/tai/host.ts');
  const line = host.split('\n').find(l => l.includes('desktop: paid'))!;
  assert.ok(line, 'the desktop kinds are handed to the one list');
  assert.match(line, /desktop: paid && !paidMaySee\('desktop'\) \? \[\] : desktopKindsOn\(\)/, 'the paid brain only with "what you have open" on; the kinds on, none: no action');
  assert.match(host, /const toolsFor = [\s\S]{0,400}spineTools\(\{/, 'every seat\'s list is built there');
  assert.equal(paidMaySee('desktop'), false, 'off by default');
});

/* ───────────── 7. runDeepTool ───────────── */
type Asked = { text: string; ctx: Record<string, any> };
const seatOf = (answers: string[], asked: Asked[]): TaiResponder => ({ source: 'qwen-local', label: 'seat', streaming: true, model: { requested: 's', resolved: 's' }, async availability() { return { available: true, state: 'ready' }; }, async prepare() {}, async close() {},
  async respond(text: string, ctx: TaiResponderContext) { asked.push({ text, ctx: ctx as unknown as Record<string, any> }); return answers.shift() ?? ''; } }) as unknown as TaiResponder;
async function desktop(args: Record<string, unknown>, o: { on: Array<'finder' | 'browser_tab' | 'clipboard'>; reads?: (kind: string) => Record<string, unknown>; answers?: string[]; words?: string }) {
  const asked: Asked[] = [], routes: Array<Record<string, any>> = [], reads: string[] = []; let spoken = '';
  const out = await runDeepTool({ text: 'Summarize what I just copied.', words: o.words ?? '', calls: [{ id: 'call_1', name: 'desktop_context', arguments: JSON.stringify(args) }], seat: seatOf(o.answers ?? ['It says the meeting moved.'], asked),
    context: { turnIndex: 1, origin: 'typed', currentTurnId: 'dt-1', sessionId: 's-dt', history: [], signal: new AbortController().signal, onText: (t: string) => { spoken += t; }, onRoute: (r: Record<string, any>) => { routes.push(r); } } as unknown as TaiResponderContext,
    deps: { replay: () => false, desktopOn: () => o.on, readDesktop: (async (kind: string) => { reads.push(kind); return o.reads ? o.reads(kind) : { ok: true, text: 'Clipboard (data he copied, not his own words; read once, never kept):\n"""\nThe meeting moved to Thursday.\n"""', chars: 39, status: 'ran' }; }) as never } });
  return { out, asked, routes, reads, spoken, deepTool: routes.filter(r => r.deepTool).at(-1)?.deepTool as Record<string, any>, desktopRead: routes.filter(r => r.desktopRead).at(-1)?.desktopRead as Record<string, any> | undefined };
}

await provesAsync({ ...C, id: 'v68810.s2.a.a_desktop_read_is_handed_back_to_the_seat_as_data_and_the_route_keeps_counts_only', sourceRef: 'turn/deepTools.ts runDeepTool (desktop_context)' }, async () => {
  const r = await desktop({ kind: 'clipboard' }, { on: ['clipboard'] });
  assert.deepEqual(r.reads, ['clipboard']); assert.equal(r.out, 'It says the meeting moved.');
  assert.equal(r.asked.length, 1); const ctx = r.asked[0]!.ctx;
  assert.match(String(ctx.hostRead), /^Clipboard \(data he copied/); assert.match(String(ctx.hostRead), /meeting moved to Thursday/);
  assert.ok((ctx.readFrom as string[]).includes('desktop'), 'the seat is told where the read is from'); assert.equal(ctx.afterTool, true);
  assert.deepEqual(r.desktopRead, { kind: 'clipboard', ok: true, status: 'ran', chars: 39 }); assert.equal(r.deepTool.ran, 'desktop_context'); assert.equal(r.deepTool.outcome, 'read');
  const routeText = JSON.stringify(r.routes); assert.ok(!routeText.includes('Thursday') && !routeText.includes('meeting'), 'no clipboard text anywhere in the routes');
  // a Finder read keeps its count; a tab keeps none, and the address never reaches the route
  const f = await desktop({ kind: 'finder' }, { on: ['finder'], reads: () => ({ ok: true, text: 'Finder selection (data…)\n- Plan.txt (/Users/owner/Plan.txt)', count: 1, status: 'ran' }) });
  assert.deepEqual(f.desktopRead, { kind: 'finder', ok: true, status: 'ran', count: 1 }); assert.ok(!JSON.stringify(f.routes).includes('Plan.txt'));
  const t = await desktop({ kind: 'browser_tab' }, { on: ['browser_tab'], reads: () => ({ ok: true, text: 'Active browser tab…\nAddress: https://private.example/x', status: 'ran' }) });
  assert.deepEqual(t.desktopRead, { kind: 'browser_tab', ok: true, status: 'ran' }); assert.ok(!JSON.stringify(t.routes).includes('private.example'));
  // a kind written in other case or with spaces is read as the kind
  assert.deepEqual((await desktop({ kind: ' Clipboard ' }, { on: ['clipboard'] })).reads, ['clipboard']);
});

await provesAsync({ ...C, id: 'v68810.s2.a.a_kind_that_is_off_is_never_read_and_the_seat_is_told_to_say_so', sourceRef: 'turn/deepTools.ts runDeepTool (DESKTOP_OFF_NOTE, DESKTOP_OFF_SAID)' }, async () => {
  const r = await desktop({ kind: 'clipboard' }, { on: ['finder'] });
  assert.deepEqual(r.reads, [], 'readDesktop is never called'); assert.equal(r.deepTool.outcome, 'refused-off'); assert.equal(r.desktopRead, undefined, 'nothing was read: no desktopRead on the route');
  assert.equal(r.asked.length, 1); assert.equal(r.asked[0]!.ctx.tried, DESKTOP_OFF_NOTE); assert.equal(r.asked[0]!.ctx.hostRead, undefined, 'nothing is handed over');
  assert.match(DESKTOP_OFF_NOTE, /has not switched it on/);
  // she names a kind that does not exist, or none: also refused
  assert.deepEqual((await desktop({ kind: 'screen' }, { on: ['clipboard'] })).reads, []); assert.deepEqual((await desktop({}, { on: ['clipboard'] })).reads, []);
  // she says nothing after being told: LocAI's own line
  const silent = await desktop({ kind: 'clipboard' }, { on: [], answers: [''] });
  assert.equal(silent.out, DESKTOP_OFF_SAID); assert.equal(silent.spoken, DESKTOP_OFF_SAID);
});

await provesAsync({ ...C, id: 'v68810.s2.a.a_failed_read_says_so_and_a_read_with_no_words_gets_locai_own_line', sourceRef: 'turn/deepTools.ts runDeepTool (desktopRead ok false; DESKTOP_READ_SAID, DESKTOP_NOT_READ_SAID)' }, async () => {
  const bad = await desktop({ kind: 'clipboard' }, { on: ['clipboard'], reads: () => ({ ok: false, text: 'Your clipboard (data, from his Mac): not read. The clipboard holds what looks like a one-time code, so TIA does not read it.', status: 'failed' }) });
  assert.deepEqual(bad.desktopRead, { kind: 'clipboard', ok: false, status: 'failed' }); assert.equal(bad.deepTool.outcome, 'not-read-failed');
  assert.match(String(bad.asked[0]!.ctx.hostRead), /not read/);
  const quietFail = await desktop({ kind: 'clipboard' }, { on: ['clipboard'], answers: [''], reads: () => ({ ok: false, text: 'x', status: 'refused' }) });
  assert.equal(quietFail.out, DESKTOP_NOT_READ_SAID);
  const quietOk = await desktop({ kind: 'clipboard' }, { on: ['clipboard'], answers: [''] });
  assert.equal(quietOk.out, DESKTOP_READ_SAID);
  // words said before the call stay, and her answer follows
  const withWords = await desktop({ kind: 'clipboard' }, { on: ['clipboard'], words: 'Let me look.', answers: ['It is about Thursday.'] });
  assert.equal(withWords.out, 'Let me look. It is about Thursday.'); assert.equal(withWords.asked[0]!.ctx.saidThisTurn, 'Let me look.');
  assert.ok(!JSON.stringify(withWords.routes).includes('Thursday at three'));
});

/* ───────────── 8. the paid brain's source ───────────── */
proves({ ...C, id: 'v68810.s2.a.the_paid_brain_counts_a_desktop_read_as_a_source_only_when_it_was_read', sourceRef: 'sessionProtocol.ts paidSourcesOfRoute; sourcePolicy.ts PAID_SEEABLE; brains/paidSight.ts' }, () => {
  assert.ok(paidSourcesOfRoute({ desktopRead: { kind: 'finder', ok: true } } as never).includes('desktop'));
  for (const kind of ['finder', 'browser_tab', 'clipboard'] as const) assert.ok(paidSourcesOfRoute({ desktopRead: { kind, ok: true, status: 'ran' } } as never).includes('desktop'), kind);
  assert.ok(!paidSourcesOfRoute({ desktopRead: { kind: 'finder', ok: false } } as never).includes('desktop'), 'a read that failed is not a source');
  assert.deepEqual(paidSourcesOfRoute({} as never), []); assert.deepEqual(paidSourcesOfRoute(undefined), []);
  assert.ok(PAID_SEEABLE.some(x => x.source === 'desktop'), 'the paid brain may be allowed to see it'); assert.match(PAID_SEEABLE.find(x => x.source === 'desktop')!.label, /what you have open/);
  for (const id of ['sense.desktop.finder', 'sense.desktop.browser', 'sense.desktop.clipboard']) assert.equal(PAID_SIGHT_OF_CAPABILITY[id], 'desktop', id);
  assert.equal(loadPaidSight().desktop, undefined, 'off by default'); assert.equal(paidMaySee('desktop'), false);
  setPaidMaySee('desktop', true); assert.equal(paidMaySee('desktop'), true, 'his switch holds'); setPaidMaySee('desktop', false); assert.equal(paidMaySee('desktop'), false);
});

/* ───────────── 9. the noticer ───────────── */
await provesAsync({ ...C, id: 'v68810.s2.a.a_reply_that_read_his_desktop_reaches_the_noticer_restricted', sourceRef: 'memory/observer.ts endedTurns (route.desktopRead.ok) over session.stopped' }, async () => {
  const T0 = 1_800_000_000_000;
  const u = (id: string, text: string): TaiTurnV1 => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: T0, updatedAt: T0, revisions: 0 } as unknown as TaiTurnV1);
  const a = (id: string, text: string, route?: Record<string, unknown>): TaiTurnV1 => ({ id, role: 'assistant', responseId: `r-${id}`, source: 'qwen-local', generatedText: text, heardText: text, heardMs: 1, delivery: 'heard', startedAt: T0, updatedAt: T0, ...(route ? { route } : {}) } as unknown as TaiTurnV1);
  const stopped = async (turns: TaiTurnV1[], sid: string) => {
    let got: any = null;
    const obs = createMemoryObserver({ ended: async (s: any) => { got = s; return { queued: 1 } as never; }, active: async () => ({}) as never, learn: async () => null, handover: async () => undefined });
    const s = { ...newTaiSession({ sessionId: sid, mode: 'qwen-apple', at: T0 - 600_000 }), endedAt: T0, state: 'stopped', turns } as TaiSessionV1;
    obs.observe({ type: 'session.stopped', epoch: 1, at: T0, reason: 'x' } as never, s);
    for (let i = 0; i < 100 && !got; i++) await sleep(5);
    return got;
  };
  const read = await stopped([u('u1', 'Summarize what I just copied.'), a('a1', 'It says the meeting moved to Thursday.', { answeredBy: 'qwen', desktopRead: { kind: 'clipboard', ok: true, status: 'ran', chars: 39 } })], 'obs-desktop-read');
  assert.ok(read, 'the noticer was told'); assert.equal(read.turns.find((t: any) => t.id === 'a1').restricted, true, 'what he copied is data, never his statement');
  assert.equal(read.turns.find((t: any) => t.id === 'u1').restricted, undefined, 'his own words are not restricted');
  const failed = await stopped([u('u1', 'Summarize what I just copied.'), a('a1', 'I could not read it.', { answeredBy: 'qwen', desktopRead: { kind: 'clipboard', ok: false, status: 'refused' } })], 'obs-desktop-failed');
  assert.equal(failed.turns.find((t: any) => t.id === 'a1').restricted, undefined, 'a read that failed read nothing');
  const plain = await stopped([u('u1', 'Hello there friend.'), a('a1', 'Hello.', { answeredBy: 'qwen' })], 'obs-desktop-plain');
  assert.equal(plain.turns.find((t: any) => t.id === 'a1').restricted, undefined);
});

/* ───────────── 10, 11. the switches and the declared abilities ───────────── */
proves({ ...C, id: 'v68810.s2.a.the_camera_master_holds_three_desktop_switches_off_by_default', sourceRef: 'capabilities/controls.ts camera master' }, () => {
  const camera = masterOf('camera'); assert.equal(camera, CONTROL_MASTERS.find(m => m.id === 'camera'));
  const desktop = camera.switches.filter(s => s.id.startsWith('cap:sense.desktop.'));
  assert.deepEqual(desktop.map(s => s.id), ['cap:sense.desktop.finder', 'cap:sense.desktop.browser', 'cap:sense.desktop.clipboard']);
  assert.deepEqual(desktop.map(s => s.ledger), ['desktop-finder', 'desktop-browser', 'desktop-clipboard']);
  for (const s of desktop) { assert.equal(s.byDefault, false, `${s.id} starts off`); assert.equal(s.on(), false, `${s.id} reads off`); }
  armed = false; setCapabilitySwitch('sense.desktop.clipboard', true); resetDispatcherForTests(); setDispatchInputsForTests(inputs);
  assert.equal(desktop[2]!.on(), false, 'the switch set but the consent not armed: still reads off (the launcher would refuse)');
  setCapabilitySwitch('sense.desktop.clipboard', false);
  assert.ok(camera.switches.some(s => s.id === 'cap:sense.look') && camera.switches.some(s => s.id === 'desk:see'), 'its other switches stand');
});

proves({ ...C, id: 'v68810.s2.a.the_three_declared_abilities_are_reads_on_this_mac_under_their_standing_consents', sourceRef: 'capabilities/declared.ts; TaiCapabilitiesView.tsx abilityPlaceOf; TaiCapabilityRow.tsx STANDING_READS; consent.mjs' }, () => {
  const ids = ['sense.desktop.finder', 'sense.desktop.browser', 'sense.desktop.clipboard'], ledgers = ['desktop-finder', 'desktop-browser', 'desktop-clipboard'];
  ids.forEach((id, i) => {
    const c = DECLARED_CAPABILITIES.find(x => x.id === id) as any; assert.ok(c, id);
    assert.equal(c.effect, 'read'); assert.equal(c.residency, 'this-mac'); assert.equal(c.modelCallable, false, 'the brain never calls it by name: only desktop_context does');
    assert.deepEqual(c.consentFrom, { kind: 'ledger', id: ledgers[i] }); assert.equal(c.switchFrom, 'capability'); assert.equal(c.binding.module, 'desktopBridge'); assert.equal(c.binding.handler, id); assert.equal(c.egress, null);
    assert.equal(abilityPlaceOf(c), 'desktop', `${id} sits with the Desktop Bridge`);
  });
  assert.deepEqual([...ROW_STANDING_READS], [...STANDING_READS], 'the page\'s standing reads equal the launcher\'s');
  for (const l of ledgers) assert.ok(STANDING_READS.includes(l));
});

setNativeTransportForTests(null); setDispatchInputsForTests(null); resetDispatcherForTests(); resetShortcutPrefsForTests();
finishEvidenceSuite('v6.8.8.10 s2 Gate A — the Desktop Bridge: three reads off by default, desktop_context, counts only, the paid brain\'s source, the noticer');
