// v6.8.3 Gate C — Universal Composer inside the TAI Companion. $0: no provider, no network, no microphone.
import "../support/setup";
import { setFixtureTransports } from "../../src/utils/tai/voicePrefs";
import { strict as assert } from "node:assert";
import React, { act } from "react";
import TestRenderer from "react-test-renderer";
import { TestLab } from "../../src/pages/TestLab";
import { ensureProjectsLoaded, setProjects } from "../../src/utils/projectStore";
import { idbGetStrict, idbPutStrict } from "../../src/utils/idb";
import { loadExperiments, saveExperiment, EXPERIMENTS } from "../../src/utils/testLab/experiments";
import { subscribeTestLabEvents, __resetTestLabEventsForTests } from "../../src/utils/testLab/events";
import type { NavigationPlan } from "../../src/utils/testLab/commands";
import { provesAsync, finishEvidenceSuite } from "../support/evidence";
import { saveRealtimePrefs } from "../../src/utils/tai/realtimePrefs";
/* v6.8.5.3 Gate E reissue (C): Start lives in the composer's mic (aria-disabled while blocked, so a click can explain); the rail keeps a disabled button only without a composer. */
const startBlocked = (p: Record<string, unknown>) => p.disabled === true || p['aria-disabled'] === true;

let network = 0;
/* v6.8.3.1 A-02: picking Grok runs a read-only LOOPBACK broker preflight (never xAI); answer it as a healthy broker.
   Every other request — and anything that could reach a provider — still counts as forbidden network. */
globalThis.fetch = (async (u: string) => { if (String(u).startsWith("/launcher/tai/xai/broker-status")) return new Response(JSON.stringify({ ok: true, kind: "broker", keySource: "loopback-request", rateLimitedForMs: 0 }), { status: 200 }); if (/^\/launcher\/tai\/(remote|link|triggers|standing\/notify\/clicks|native\/status|standing\/bookings|standing\/timers|native\/consent|pocket\/(voices|trace))(\/|\?|$)/.test(String(u))) throw new Error("launcher not running in this fixture"); /* v6.8.6.4: the persistent host's loopback remote/trigger polls are not sends */ /* v6.8.8.6 session 3 Gate N: the page's notification-click poll (loopback, ids only) is not a send */ /* v6.8.8.6 session 5B: the host's loopback reads at mount (R8 build status, G2 bookings), not sends */  /* v6.8.8.7 s4: + his timers (C1) and the consent ledger read for his Hey TIA yes (D3): loopback reads, nothing sent */ network++; throw new Error("no network in Gate C fixtures"); }) as typeof fetch;
const settle = async (ms = 40) => { await act(async () => { await new Promise((r) => setTimeout(r, ms)); }); };
const txt = (n: TestRenderer.ReactTestInstance | string): string => (typeof n === "string" ? n : n.children.map(txt).join(""));
let r!: TestRenderer.ReactTestRenderer;
const byData = (k: string, v?: string) => r.root.findAll((n) => typeof n.type === "string" && n.props[k] !== undefined && (v === undefined || n.props[k] === v))[0];
const composer = () => r.root.find((n) => n.type === "textarea" && n.props.id === "tl-command");
const type = async (s: string) => { await act(async () => composer().props.onChange({ target: { value: s } })); await settle(10); };
const enter = async () => { await act(async () => composer().props.onKeyDown({ key: "Enter", preventDefault() {} })); await settle(); };
const transcript = () => txt(r.root.findByProps({ "aria-label": "Live conversation" }));
/* v6.8.6.4 rewrite: since v6.8.6.3 U.3 a live session shows exactly one stop control — "Stop reply" (stop-reply) while TAI
   is answering, "End session" (stop) otherwise. The promise is unchanged: a live session always offers a way to stop. */
const stopControl = () => byData("data-tai-session", "stop") ?? byData("data-tai-session", "stop-reply");
const endSession = async () => {
  for (let n = 0; n < 50 && !byData("data-tai-session", "stop"); n++) { const reply = byData("data-tai-session", "stop-reply"); if (reply) await act(async () => reply.props.onClick()); await settle(20); }
  await act(async () => byData("data-tai-session", "stop").props.onClick()); await settle(40);
};

await ensureProjectsLoaded(); setProjects([]);
/* A legacy Composer evaluation saved by v6.8.2.x must survive the tab's retirement byte-for-byte. */
const legacy = { id: "universal-composer", status: "owner-tested", note: "Slash nav felt fast; keep the chooser.", updatedAt: 1791000000000 };
await idbPutStrict("test-lab:experiments:v1", JSON.stringify([{ id: "tai-companion", status: "experiment", note: "", updatedAt: 0 }, { id: "radial-send-to", status: "experiment", note: "", updatedAt: 0 }, legacy]));

await provesAsync({ claim: ["v683.composer.one_surface", "v683.composer.navigate_prefill_never_send", "v683.composer.plain_text_is_conversation", "v683.composer.no_duplicate_tab"], id: "v683.c.one_surface", evidence: ["production-mount", "production-behavior"], sourceRef: "TestLab → useLabComposer/LabComposer slot → TaiCompanion → TaiConversation" }, async () => {
  __resetTestLabEventsForTests();
  const nav: NavigationPlan[] = [];
  await act(async () => { r = TestRenderer.create(<TestLab onNavigate={async (p) => { nav.push(p); }} />); });
  await settle(80);
  assert.deepEqual(EXPERIMENTS.map((e) => e.id), ["tai-companion"], "only the surviving TAI tab; no retired radial or standalone Composer tab");
  assert.equal(r.root.findAll((n) => n.props?.className === "tai-panel").length, 1, "TAI is the default experiment");
  assert.ok(r.root.findAll((n) => n.props?.className === "tai-panel")[0].find((n) => n.props?.id === "tl-command"), "the composer lives inside TAI");
  await type("What should I work on next?");
  assert.ok(byData("data-composer-mode", "conversation"), "plain text is a conversation turn, not a command");
  await enter();
  assert.match(transcript(), /What should I work on next\?/);
  assert.match(transcript(), /typed/);
  const status=byData('data-composer-live-status');
  assert.ok(status,'existing composer publishes the current status');
  assert.equal(status.props['data-tai-mic'],'off');
  assert.match(txt(status),/Resting/);
  assert.match(status.props.title,/Typing only · microphone off/);
  assert.doesNotMatch(txt(status),/Thinking|Listening|Mic on/);
  assert.equal(nav.length, 0, "conversation never navigates");
  await type("/generate-xAI a quiet forest");
  await enter();
  assert.equal(nav.length, 1); assert.equal(nav[0].prompt, "a quiet forest", "slash commands prefill an unsent draft");
  assert.deepEqual((await loadExperiments()).find(e => e.id === "radial-send-to"), { id: "radial-send-to", status: "experiment", note: "", updatedAt: 0 }, "retired radial evaluation remains readable");
  assert.equal(network, 0);
  await act(async () => r.unmount());
});

await provesAsync({ claim: ["v683.composer.rehearsal_conversation", "v683.composer.truthful_orb_events", "v683.composer.stop_always_visible"], id: "v683.c.rehearsal_session", evidence: ["production-mount", "production-behavior"], sourceRef: "TaiConversation transport → TestLab startSession → TaiSessionController(fixture) → testLabObserver" }, async () => {
  __resetTestLabEventsForTests();
  const facts: Array<{ type: string; rehearsal?: boolean }> = [];
  const off = subscribeTestLabEvents((e) => facts.push(e.event as never));
  await act(async () => { r = TestRenderer.create(<TestLab onNavigate={async () => {}} />); });
  await settle(80);
  await act(async () => setFixtureTransports(true)); await settle(10);   // v6.8.5.3 Gate E: fixtures are a diagnostics switch
  await act(async () => byData("data-tai-mode-option", "fixture").props.onClick()); await settle(10);
  assert.match(txt(byData("data-tai-disclosure", "fixture")), /No cost/);
  await act(async () => byData("data-tai-session", "start").props.onClick()); await settle(60);
  assert.ok(stopControl(), "a live session always shows a stop control");
  await type("Tell me about the Hub"); await enter();
  for(let n=0;n<50&&!/Fixture reply 1/.test(transcript());n++)await settle(20);
  assert.match(transcript(), /Fixture reply 1/); assert.match(transcript(), /fixture dialogue/);
  assert.ok(facts.some((f) => f.type === "voice.final") && facts.filter((f) => f.type.startsWith("voice.")).every((f) => f.rehearsal), "orb facts are real session events, labelled rehearsal");
  await endSession();
  assert.ok(!stopControl(), "End session ends the session");
  off(); assert.equal(network, 0);
  await act(async () => r.unmount());
});

await provesAsync({ claim: ["v683.composer.paid_consent_ui", "v683.composer.no_speculative_paid_connection"], id: "v683.c.grok_consent", evidence: ["production-mount", "production-behavior"], sourceRef: "TaiConversation paid disclosure ← xAI adapter disclosure ← canonical service price" }, async () => {
  await act(async () => { r = TestRenderer.create(<TestLab onNavigate={async () => {}} />); });
  await settle(80);
  await act(async () => byData("data-tai-mode-option", "xai-realtime").props.onClick()); await settle(60);
  const disclosure = txt(byData("data-tai-disclosure", "xai-realtime"));
  assert.match(disclosure, /Paid session/); assert.match(disclosure, /\$0\.08 per session minute/); assert.match(disclosure, /her tools only with Tools in cloud voice sessions on in Controls/);   // v6.8.8.10 s3 (Gate B), rule 19: tools are no longer "OFF" outright; they follow his Tools in cloud voice sessions switch
  // v6.8.8.10 s3 (A3), rule 19: the per-session approval switch is gone; his standing "Cloud voice sessions" switch (Controls) is the approval.
  assert.equal(startBlocked(byData("data-tai-session", "start").props), true, "no paid start while the standing switch is off");
  await act(async () => { saveRealtimePrefs({ voices: true }); }); await settle(10);
  assert.equal(startBlocked(byData("data-tai-session", "start").props), false);
  assert.match(txt(r.root.findByProps({ "aria-label": "Paid session consent" })), /about \$0\.16 base/, "default 2-minute cap ≈ $0.16 base");
  assert.equal(network, 0, "choosing Grok with the switch on opened nothing; only Start would");
  saveRealtimePrefs({ voices: false });
  await act(async () => r.unmount());
});

await provesAsync({ claim: ["v683.composer.legacy_notes_preserved", "v683.composer.no_history_rewrite"], id: "v683.c.legacy_composer", evidence: ["production-mount", "production-behavior"], sourceRef: "experiments decode (visible + legacy) → TIA page shows no lifecycle panel → saveExperiment keeps the legacy record" }, async () => {
  await act(async () => { r = TestRenderer.create(<TestLab onNavigate={async () => {}} />); });
  await settle(80);
  /* v6.8.8.3 Gate B: the retired Composer evaluation is out of the UI (no experiment lifecycle is shown). Its saved record is untouched. */
  assert.equal(byData("data-legacy-composer"), undefined, "the retired Composer evaluation is no longer shown");
  assert.doesNotMatch(txt(r.root), /Slash nav felt fast/);
  const tai = (await loadExperiments()).find((x) => x.id === "tai-companion")!;
  await saveExperiment({ ...tai, note: "TAI note" }, "owner-tested");
  const stored = JSON.parse(String(await idbGetStrict("test-lab:experiments:v1"))) as Array<{ id: string }>;
  assert.deepEqual(stored.find((x) => x.id === "universal-composer"), legacy, "saving TAI never rewrites the legacy record");
  await act(async () => r.unmount());
});

/* v6.8.5.3 Gate A (owner plan §5.4) supersedes the v6.8.3 rule: navigation no longer ends an approved session. TAI
   persists app-wide with his visible mic/egress state and Stop; Close/Stop still end it, and leaving Test Lab still
   disarms ambient listening (tests/mounted-ui/v6853-tai-host-lifecycle.tsx). */
await provesAsync({ claim: "v683.composer.leaving_ends_session", id: "v683.c.leave_keeps_session_visible", evidence: ["production-mount", "production-behavior"], sourceRef: "TaiAppHost owns the controller; TestLab active=false → Mini dock with live state + Stop" }, async () => {
  let active = true;
  const el = () => <TestLab active={active} onNavigate={async () => {}} />;
  await act(async () => { r = TestRenderer.create(el()); });
  await settle(80);
  await act(async () => setFixtureTransports(true)); await settle(10);   // v6.8.5.3 Gate E: fixtures are a diagnostics switch
  // v6.8.8.11 s5 (Gate B, rule 19): the rehearsal transports wait under "More brains".
  if (!r.root.findAll(n => typeof n.type === "string" && n.props["data-tai-mode-option"] === "fixture").length) { await act(async () => r.root.find(n => typeof n.type === "string" && n.props["data-tai-more-brains"] !== undefined).props.onClick()); await settle(10); }
  await act(async () => byData("data-tai-mode-option", "fixture").props.onClick()); await settle(10);
  await act(async () => byData("data-tai-session", "start").props.onClick()); await settle(60);
  assert.ok(stopControl());
  active = false; await act(async () => r.update(el())); await settle(60);
  const live = r.root.findAll(n => n.props?.["data-tai-dock-live"] !== undefined && typeof n.type === "string");
  assert.equal(live.length, 1, "away from Test Lab the session stays visible on the Mini");
  assert.ok(r.root.findAll(n => n.type === "button" && ["end-session", "stop-reply"].includes(n.props["data-tai-action"])).length === 1, "with its one stop control (End session or Stop reply) in the Mini controls");
  active = true; await act(async () => r.update(el())); await settle(80);
  assert.ok(stopControl(), "returning finds the same session, not a new one");
  await endSession();
  assert.ok(!stopControl(), "End session still ends it");
  await act(async () => r.unmount());
});

finishEvidenceSuite("v6.8.3 Gate C — Composer inside TAI (mounted; owner visual acceptance pending)");
