// v6.8.3.1 G-01..G-04 — TAI stage (Test Lab home-screen prototype). $0: loopback launcher calls are stubbed; any
// non-launcher network call fails the proof. No microphone, no provider, no paid session.
import "../support/setup";
import { strict as assert } from "node:assert";
import React, { act } from "react";
import TestRenderer from "react-test-renderer";
import { createRoot } from "react-dom/client";
import { TestLab } from "../../src/pages/TestLab";
import { TaiCompanion } from "../../src/components/tai/TaiCompanion";
import { VoicePill } from "../../src/components/tai/TaiConversation";
import { BannerSlot } from "../../src/components/TipsSlot";
import { ensureProjectsLoaded, setProjects } from "../../src/utils/projectStore";
import { COMMANDS, type NavigationPlan } from "../../src/utils/testLab/commands";
import { fixtureTransportsEnabled, setFixtureTransports } from "../../src/utils/tai/voicePrefs";
import { provesAsync, finishEvidenceSuite } from "../support/evidence";
/* Gate E: one context-aware Start action lives in the composer mic; tests must exercise that published action. */
const startBlocked = (p: Record<string, unknown>) => p.disabled === true || p['aria-disabled'] === true;
const composerStart = () => r.root.findAll(n => n.props?.['data-composer-primary'] !== undefined && n.props?.['data-composer-action'] === 'start')[0];

let foreign = 0;
type Answer = (url: string) => Promise<Response>;
let launcher: Answer = () => Promise.reject(new TypeError("Failed to fetch"));
globalThis.fetch = (async (url: string) => {
  if (String(url).startsWith("/launcher/")) return launcher(String(url));
  foreign++; throw new Error(`unexpected network ${url}`);
}) as typeof fetch;
const settle = async (ms = 40) => { await act(async () => { await new Promise((r) => setTimeout(r, ms)); }); };
const txt = (n: TestRenderer.ReactTestInstance | string): string => (typeof n === "string" ? n : n.children.map(txt).join(""));
let r!: TestRenderer.ReactTestRenderer;
const all = (k: string, v?: string) => r.root.findAll((n) => typeof n.type === "string" && n.props[k] !== undefined && (v === undefined || n.props[k] === v));
const one = (k: string, v?: string) => all(k, v)[0];
const mount = async (props: Partial<React.ComponentProps<typeof TestLab>> = {}, nav: NavigationPlan[] = []) => {
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><TestLab onNavigate={async (p) => { nav.push(p); }} {...props} /></>); });
  await settle(80);
};
await ensureProjectsLoaded(); setProjects([]);

await provesAsync({ claim: ["v6831.taui.unboxed_stage", "v6831.taui.home_prototype_panes", "v6831.taui.stable_single_instance"], id: "v6831.g.stage_layout", evidence: ["production-mount"], sourceRef: "TestLab stageMode → TestLabShell immersive → TaiCompanion TaiStage (rails + centre)" }, async () => {
  const nav: NavigationPlan[] = [];
  await mount({}, nav);
  assert.ok(one("data-tl-immersive"), "TAI owns the canvas: immersive Test Lab layout");
  assert.equal(r.root.findAll((n) => n.props?.className === "pane-glass tl-experiments").length, 0, "no boxed details aside competing with TAI");
  const panel = r.root.find((n) => n.props?.className === "tai-panel" && n.props["data-taui"] !== undefined);
  const ctx = panel.find((n) => n.props?.["aria-label"] === "About this experiment");
  assert.match(txt(ctx), /home-screen prototype/i); assert.match(txt(ctx), /None · experiment only/); assert.match(txt(ctx), /not model internals/, "honesty note stays with the experiment context");
  const centre = panel.find((n) => n.props?.className === "taui-center");
  assert.doesNotMatch(txt(centre), /Good (morning|afternoon|evening|night)/, 'the floating greeting moved to the canonical header');
  const greeting = r.root.find(n => n.type === 'div' && n.props['data-test-lab-greeting'] !== undefined);
  assert.match(txt(greeting), /Good (morning|afternoon|evening|night)/);
  assert.ok(centre.find(n => n.props?.className === 'taui-status'), 'real session status remains associated with the stage');
  assert.ok(centre.find((n) => n.props?.className === "tai-stage-frame"), "the stage sits in the centre column");
  assert.ok(centre.find((n) => n.props?.className === "taui-composer").find((n) => n.props?.id === "tl-command"), "one composer floats under the orb");
  const session = panel.find((n) => n.props?.["aria-label"] === "Voice and session");
  assert.ok(session.find((n) => n.props?.["aria-label"] === "Intelligence & Voice"), "transport choice lives in the session rail");
  assert.equal(ctx.findAll(n => n.props['data-tai-tools'] !== undefined && typeof n.type === 'string').length,1);
  assert.equal(session.findAll(n => n.props['data-tai-tools'] !== undefined && typeof n.type === 'string').length,0);
  assert.equal(one('data-tai-streamer').props['aria-live'],'polite','central streamer is now the accessible live presentation');
  assert.equal(session.findAllByProps({'aria-label':'Conversation transcript'}).length,0,'owner retired the redundant rail history');
  assert.equal(one('data-tai-streamer').props['aria-label'],'Live conversation','transcript text remains available centrally');
  // The retired radial is not navigation. Real leave/return retains one TAI.
  assert.equal(all("data-tl-experiment", "radial-send-to").length, 0);
  const instance = r.root.findByType(TaiCompanion);
  await act(async () => r.update(<><BannerSlot /><TestLab active={false} onNavigate={async p => { nav.push(p); }} /></>)); await settle(40);
  assert.equal(r.root.findByType(TaiCompanion), instance);
  assert.equal(instance.props.active, true, "v6.8.5.3 Gate A: TAI persists outside Test Lab (as the Mini)");
  assert.equal(instance.props.stageVisible, false);
  assert.equal(r.root.findAll(n => n.props?.className === "tai-panel").length, 0);
  assert.equal(r.root.findAll(n => n.props?.id === "tl-command").length, 0);
  await act(async () => r.update(<><BannerSlot /><TestLab active onNavigate={async p => { nav.push(p); }} /></>)); await settle(40);
  assert.equal(r.root.findByType(TaiCompanion), instance);
  assert.ok(one("data-tl-immersive"));
  assert.equal(r.root.findAll(n => n.props?.id === "tl-command").length, 1);
  assert.equal(nav.length, 0);
  // The surviving archive/restore lifecycle still exercises the boxed layout.
  await act(async () => r.root.findAllByType('button').find(n => txt(n) === 'Archive')!.props.onClick()); await settle(40);
  assert.equal(all("data-tl-immersive").length, 0);
  assert.equal(r.root.findAll(n => n.props?.className === "pane-glass tl-experiments").length, 1);
  await act(async () => r.root.findAllByType('button').find(n => txt(n) === 'Restore experiment')!.props.onClick()); await settle(40);
  assert.ok(one("data-tl-immersive")); assert.equal(foreign, 0);
  await act(async () => r.unmount());

  // The Destinations menu is a real DOM portal; exercise it with the same DOM root used by the browser.
  const host = document.createElement("div"); document.body.append(host);
  const domRoot = createRoot(host);
  const priorWidth = Object.getOwnPropertyDescriptor(window, "innerWidth"), priorHeight = Object.getOwnPropertyDescriptor(window, "innerHeight");
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });
  try {
    await act(async () => domRoot.render(<TestLab onNavigate={async p => { nav.push(p); }} />)); await settle();
    const destinationsPill = host.querySelector<HTMLButtonElement>('button[data-composer-destinations]');
    assert.ok(destinationsPill, "the accessible Destinations pill is mounted");
    assert.equal(destinationsPill.getAttribute("aria-label"), "Destinations");
    assert.equal(destinationsPill.getAttribute("aria-expanded"), "false");
    destinationsPill.getBoundingClientRect = () => ({ left: 24, right: 132, top: 640, bottom: 680, width: 108, height: 40, x: 24, y: 640, toJSON() { return {}; } } as DOMRect);
    await act(async () => destinationsPill.click()); await settle();
    const menu = document.querySelector<HTMLElement>('[data-composer-destination-popup]');
    assert.ok(menu, "the Destinations pill opens its actual route menu");
    const dropdown = menu.querySelector<HTMLSelectElement>('select[data-taui-destinations]');
    assert.ok(dropdown, "the real accessible route selector is inside the menu");
    const options = Array.from(dropdown.options).filter(o => o.value);
    assert.deepEqual(options.map(o => o.value), COMMANDS.filter(c => c.resolver === 'destination').map(c => c.command));
    const chosen = options[0].value;
    await act(async () => {
      options[0].selected = true;
      dropdown.dispatchEvent(new (document.defaultView as any).Event("change", { bubbles: true }));
    }); await settle();
    assert.equal(host.querySelector<HTMLTextAreaElement>("#tl-command")?.value, chosen, "route selection fills the unsent composer draft");
    assert.equal(nav.length, 0, "route selection does not navigate");
    assert.equal(foreign, 0, "route selection makes no provider or network call");
  } finally {
    await act(async () => domRoot.unmount()); host.remove();
    if (priorWidth) Object.defineProperty(window, "innerWidth", priorWidth); else delete (window as any).innerWidth;
    if (priorHeight) Object.defineProperty(window, "innerHeight", priorHeight); else delete (window as any).innerHeight;
  }
});

await provesAsync({ claim: ["v6831.tai.readiness_truthful", "v6831.tai.launcher_offline_not_unsupported", "v6831.tai.readiness_epoch_guard", "v6831.tai.readiness_reset_on_leave"], id: "v6831.g.readiness", evidence: ["production-mount", "production-behavior"], sourceRef: "TAI Tuning diagnostic fixture opt-in → current transport/model control → composer Start action and readiness epoch guard" }, async () => {
  const priorFixtures = fixtureTransportsEnabled();
  setFixtureTransports(true); // apple-local is intentionally hidden in normal settings until Diagnostics enables it.
  let mounted = false;
  try {
  let active = true;
  const el = () => <TestLab active={active} onNavigate={async () => {}} />;
  await act(async () => { r = TestRenderer.create(el()); }); mounted = true; await settle(80);
  // Dead launcher → "Launcher offline", never "unsupported", and the current composer Start is blocked with the reason.
  launcher = () => Promise.reject(new TypeError("Failed to fetch"));
  await act(async () => one("data-tai-mode-option", "apple-local").props.onClick()); await settle(40);
  assert.equal(one("data-tai-transport", "apple-local").props["data-tai-readiness"], "launcher-offline");
  assert.match(txt(one("data-readiness")), /Launcher offline.*npm run dev/);
  assert.equal(startBlocked(composerStart().props), true);
  await act(async () => composerStart().props.onClick()); await settle(5);
  assert.match(txt(one("data-composer-start-note")), /launcher is not reachable/i, "the real composer Start explains the offline block");
  assert.equal(one("data-tai-session-state").props["data-tai-session-state"], "idle", "a blocked Start does not create a session");
  // Epoch guard: a slow "ready" from an earlier check cannot overwrite a newer "offline".
  let releaseSlow!: () => void;
  launcher = () => new Promise((res) => { releaseSlow = () => res(new Response(JSON.stringify({ built: true, state: "stopped" }), { status: 200 })); });
  await act(async () => one("data-tai-mode-option", "apple-local").props.onClick()); await settle(5);
  assert.equal(one("data-tai-transport", "apple-local").props["data-tai-readiness"], "checking", "a probe shows Checking first");
  launcher = () => Promise.reject(new TypeError("Failed to fetch"));
  await act(async () => one("data-tai-mode-option", "apple-local").props.onClick()); await settle(20);
  await act(async () => releaseSlow()); await settle(20);
  assert.equal(one("data-tai-transport", "apple-local").props["data-tai-readiness"], "launcher-offline", "the stale earlier answer was discarded");
  // Recovered launcher → Ready, Start enabled.
  launcher = async () => new Response(JSON.stringify({ built: true, state: "stopped", freshness: "fresh" }), { status: 200 });
  await act(async () => one("data-tai-mode-option", "apple-local").props.onClick()); await settle(30);
  assert.equal(one("data-tai-transport", "apple-local").props["data-tai-readiness"], "ready");
  assert.equal(startBlocked(composerStart().props), false, "the actual composer Start becomes available after readiness recovers");
  // Leaving Test Lab forgets readiness; it is re-checked on return, never assumed.
  active = false; await act(async () => r.update(el())); await settle(20);
  active = true; await act(async () => r.update(el())); await settle(40);
  assert.equal(one("data-tai-transport", "apple-local").props["data-tai-readiness"], "unchecked");
  assert.equal(foreign, 0);
  await act(async () => r.unmount()); mounted = false;
  } finally {
    if (mounted) await act(async () => r.unmount());
    setFixtureTransports(priorFixtures);
  }
});

await provesAsync({ claim: ["v6831.tai.paid_consent_explicit", "v6831.tai.limit_change_clears_consent", "v6831.tai.compact_voice_pill"], id: "v6831.g.consent_and_voice", evidence: ["production-mount", "production-behavior"], sourceRef: "TAI Tuning diagnostic fixture opt-in; paid consent/cap remains in real session rail; composer owns Start; VoicePill reports discovery truth" }, async () => {
  const priorFixtures = fixtureTransportsEnabled();
  setFixtureTransports(true);
  let mounted = false;
  let defaults: TestRenderer.ReactTestRenderer | undefined;
  try {
  /* Healthy broker preflight (loopback, read-only); the speech helper stays unreachable. */
  launcher = (u) => u.startsWith("/launcher/tai/xai/broker-status") ? Promise.resolve(new Response(JSON.stringify({ ok: true, kind: "broker", keySource: "loopback-request", rateLimitedForMs: 0 }), { status: 200 })) : Promise.reject(new TypeError("Failed to fetch"));
  await mount();
  mounted = true;
  await act(async () => one("data-tai-mode-option", "xai-realtime").props.onClick()); await settle(30);
  assert.equal(startBlocked(composerStart().props), true);
  assert.match(txt(one("data-tai-start-why")), /Approve the selected provider session above to enable Start/);
  const row = r.root.find((n) => typeof n.props?.className === "string" && n.props.className.startsWith("taui-consent-row"));
  assert.match(txt(row), /Approve one Grok voice session · up to 2 min · \$0\.08\/min · about \$0\.16 base · tools off/);
  await act(async () => one("data-tai-consent").props.onChange({ target: { checked: true } })); await settle(5);
  assert.equal(startBlocked(composerStart().props), false, "explicit approval enables the canonical composer Start action");
  await act(async () => r.root.findAll((n) => typeof n.type === "string" && n.props["data-tai-cap"] === 5)[0].props.onClick()); await settle(5);
  assert.equal(one("data-tai-consent").props.checked, false, "changing the limit is not consent; approval clears");
  assert.equal(startBlocked(one("data-tai-session", "start").props), true);
  // Voice: inspect the selected Apple transport; unrelated voice menus do not crowd another mode.
  await act(async () => one("data-tai-mode-option", "apple-local").props.onClick()); await settle(30);
  // Compact pill remains truthful when the Mac reports nothing more.
  const pill = r.root.findAll((n) => n.props?.["data-taui-voice"] === "apple-local")[0].find((n) => n.type === "button");
  assert.match(pill.props["aria-label"], /Voice · Choose…/, "an undiscovered roster does not imply a native default");
  assert.equal(pill.props["aria-expanded"], false, "the undiscovered voice pill is closed until explicitly opened");
  // The actual DOM portal, empty-roster copy, retry and keyboard lifecycle are exercised by tai-stabilization.tsx.
  assert.equal(foreign, 0, "nothing paid or remote was contacted");
  await act(async () => r.unmount()); mounted = false;
  await act(async () => { defaults = TestRenderer.create(<VoicePill label="Voice" mode="apple-local" voices={[]} onOpen={() => {}} onRefresh={() => {}} onPick={() => {}} compact />); });
  const defaultRenderer = defaults!;
  const verifiedDefault = defaultRenderer.root.findByType("button");
  assert.match(verifiedDefault.props["aria-label"], /Voice · System default/, "a discovered empty native roster truthfully exposes the system default");
  await act(async () => defaultRenderer.unmount());
  defaults = undefined;
  } finally {
    if (mounted) await act(async () => r.unmount());
    if (defaults) await act(async () => defaults!.unmount());
    setFixtureTransports(priorFixtures);
  }
});

finishEvidenceSuite("v6.8.3.1 Gate G — TAI stage (owner visual acceptance pending)");
