// v6.8.3.1 G-01..G-04 — TAI stage (Test Lab home-screen prototype). $0: loopback launcher calls are stubbed; any
// non-launcher network call fails the proof. No microphone, no provider, no paid session.
import "../support/setup";
import { strict as assert } from "node:assert";
import React, { act } from "react";
import TestRenderer from "react-test-renderer";
import { TestLab } from "../../src/pages/TestLab";
import { TaiCompanion } from "../../src/components/tai/TaiCompanion";
import { BannerSlot } from "../../src/components/TipsSlot";
import { ensureProjectsLoaded, setProjects } from "../../src/utils/projectStore";
import { COMMANDS, type NavigationPlan } from "../../src/utils/testLab/commands";
import { provesAsync, finishEvidenceSuite } from "../support/evidence";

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
  assert.match(txt(centre), /Good (morning|afternoon|evening|night)/);
  assert.ok(centre.find((n) => n.props?.className === "tai-stage-frame"), "the stage sits in the centre column");
  assert.ok(centre.find((n) => n.props?.className === "taui-composer").find((n) => n.props?.id === "tl-command"), "one composer floats under the orb");
  const session = panel.find((n) => n.props?.["aria-label"] === "Voice and session");
  assert.ok(session.find((n) => n.props?.["aria-label"] === "Intelligence & Voice"), "transport choice lives in the session rail");
  // Quick destinations come from the real registry and only fill the composer.
  const dropdown = one("data-taui-destinations");
  const options = dropdown.findAllByType('option').filter(o => o.props.value);
  assert.deepEqual(options.map(o => o.props.value), COMMANDS.filter(c => c.resolver === 'destination').map(c => c.command));
  const chosen = options[0].props.value;
  await act(async () => dropdown.props.onChange({target:{value:chosen}})); await settle(10);
  assert.equal(r.root.find((n) => n.props?.id === "tl-command").props.value, chosen);
  assert.equal(nav.length, 0, "a destination choice only fills the composer");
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
  assert.equal(instance.props.active, false);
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
});

await provesAsync({ claim: ["v6831.tai.readiness_truthful", "v6831.tai.launcher_offline_not_unsupported", "v6831.tai.readiness_epoch_guard", "v6831.tai.readiness_reset_on_leave"], id: "v6831.g.readiness", evidence: ["production-mount", "production-behavior"], sourceRef: "TestLab.probe (seq guard) → appleSpeechAdapter.availability → READINESS_COPY" }, async () => {
  let active = true;
  const el = () => <TestLab active={active} onNavigate={async () => {}} />;
  await act(async () => { r = TestRenderer.create(el()); }); await settle(80);
  // Dead launcher → "Launcher offline", never "unsupported", Start disabled with the reason.
  launcher = () => Promise.reject(new TypeError("Failed to fetch"));
  await act(async () => one("data-tai-mode-selector").props.onChange({ target: { value: "apple-local" } })); await settle(40);
  assert.equal(one("data-tai-transport", "apple-local").props["data-tai-readiness"], "launcher-offline");
  assert.match(txt(one("data-readiness")), /Launcher offline.*npm run dev/);
  assert.equal(one("data-tai-session", "start").props.disabled, true);
  assert.match(txt(one("data-tai-start-why")), /launcher is not reachable/);
  // Epoch guard: a slow "ready" from an earlier check cannot overwrite a newer "offline".
  let releaseSlow!: () => void;
  launcher = () => new Promise((res) => { releaseSlow = () => res(new Response(JSON.stringify({ built: true, state: "stopped" }), { status: 200 })); });
  await act(async () => one("data-tai-mode-selector").props.onChange({ target: { value: "apple-local" } })); await settle(5);
  assert.equal(one("data-tai-transport", "apple-local").props["data-tai-readiness"], "checking", "a probe shows Checking first");
  launcher = () => Promise.reject(new TypeError("Failed to fetch"));
  await act(async () => one("data-tai-mode-selector").props.onChange({ target: { value: "apple-local" } })); await settle(20);
  await act(async () => releaseSlow()); await settle(20);
  assert.equal(one("data-tai-transport", "apple-local").props["data-tai-readiness"], "launcher-offline", "the stale earlier answer was discarded");
  // Recovered launcher → Ready, Start enabled.
  launcher = async () => new Response(JSON.stringify({ built: true, state: "stopped", freshness: "fresh" }), { status: 200 });
  await act(async () => one("data-tai-mode-selector").props.onChange({ target: { value: "apple-local" } })); await settle(30);
  assert.equal(one("data-tai-transport", "apple-local").props["data-tai-readiness"], "ready");
  assert.equal(one("data-tai-session", "start").props.disabled, false);
  // Leaving Test Lab forgets readiness; it is re-checked on return, never assumed.
  active = false; await act(async () => r.update(el())); await settle(20);
  active = true; await act(async () => r.update(el())); await settle(40);
  assert.equal(one("data-tai-transport", "apple-local").props["data-tai-readiness"], "unchecked");
  assert.equal(foreign, 0);
  await act(async () => r.unmount());
});

await provesAsync({ claim: ["v6831.tai.paid_consent_explicit", "v6831.tai.limit_change_clears_consent", "v6831.tai.compact_voice_pill"], id: "v6831.g.consent_and_voice", evidence: ["production-mount", "production-behavior"], sourceRef: "useTaiConversationParts consent row / caps / VoicePill" }, async () => {
  /* Healthy broker preflight (loopback, read-only); the speech helper stays unreachable. */
  launcher = (u) => u.startsWith("/launcher/tai/xai/broker-status") ? Promise.resolve(new Response(JSON.stringify({ ok: true, kind: "broker", keySource: "loopback-request", rateLimitedForMs: 0 }), { status: 200 })) : Promise.reject(new TypeError("Failed to fetch"));
  await mount();
  await act(async () => one("data-tai-mode-selector").props.onChange({ target: { value: "xai-realtime" } })); await settle(30);
  assert.equal(one("data-tai-session", "start").props.disabled, true);
  assert.match(txt(one("data-tai-start-why")), /Tick the approval/);
  const row = r.root.find((n) => typeof n.props?.className === "string" && n.props.className.startsWith("taui-consent-row"));
  assert.match(txt(row), /Approve one Grok voice session · up to 2 min · \$0\.08\/min · about \$0\.16 base · tools off/);
  await act(async () => one("data-tai-consent").props.onChange({ target: { checked: true } })); await settle(5);
  assert.equal(one("data-tai-session", "start").props.disabled, false);
  await act(async () => r.root.findAll((n) => typeof n.type === "string" && n.props["data-tai-cap"] === 5)[0].props.onClick()); await settle(5);
  assert.equal(one("data-tai-consent").props.checked, false, "changing the limit is not consent; approval clears");
  assert.equal(one("data-tai-session", "start").props.disabled, true);
  // Voice: inspect the selected Apple transport; unrelated voice menus do not crowd another mode.
  await act(async () => one("data-tai-mode-selector").props.onChange({ target: { value: "apple-local" } })); await settle(30);
  // Compact pill remains truthful when the Mac reports nothing more.
  const pill = r.root.findAll((n) => n.props?.["data-taui-voice"] === "apple-local")[0].find((n) => n.type === "button");
  assert.match(pill.props["aria-label"], /System default/);
  await act(async () => pill.props.onClick()); await settle(60);
  const list = r.root.find((n) => n.props?.role === "listbox" && /Apple fixture speech voices/.test(n.props["aria-label"] ?? ""));
  assert.match(txt(list), /System default/);
  assert.match(txt(list), /reported no other installed voices|Asking the Mac/);
  assert.equal(foreign, 0, "nothing paid or remote was contacted");
  await act(async () => r.unmount());
});

finishEvidenceSuite("v6.8.3.1 Gate G — TAI stage (owner visual acceptance pending)");
