// v6.8.3.3 Gate D — #29 Grok paid terms stay fully present and visible in the narrow Voice & Session rail (only the
// long rate citation is a disclosure); #32 the radial falloff applies to the visual layer, not to interactive chrome.
// $0: no provider, no network, no microphone. Pixel geometry is browser evidence (docs/qualification/v6.8.3.3/gate-d).
import "../support/setup";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { act } from "react";
import TestRenderer from "react-test-renderer";
import { TestLab } from "../../src/pages/TestLab";
import { ensureProjectsLoaded, setProjects } from "../../src/utils/projectStore";
import { provesAsync, provesStatic, finishEvidenceSuite } from "../support/evidence";
import { saveRealtimePrefs } from "../../src/utils/tai/realtimePrefs";
/* v6.8.5.3 Gate E reissue (C): Start lives in the composer's mic (aria-disabled while blocked, so a click can explain); the rail keeps a disabled button only without a composer. */
const startBlocked = (p: Record<string, unknown>) => p.disabled === true || p['aria-disabled'] === true;

let network = 0;
globalThis.fetch = (async (u: string) => { if (String(u).startsWith("/launcher/tai/xai/broker-status")) return new Response(JSON.stringify({ ok: true, kind: "broker", keySource: "loopback-request", rateLimitedForMs: 0 }), { status: 200 }); if (/^\/launcher\/tai\/(remote|link|triggers|standing\/notify\/clicks|native\/status|standing\/bookings|standing\/timers|native\/consent|pocket\/(voices|trace))(\/|\?|$)/.test(String(u))) throw new Error("launcher not running in this fixture"); /* v6.8.6.4: the persistent host's loopback remote/trigger polls are not sends */ /* v6.8.8.6 session 3 Gate N: the page's notification-click poll (loopback, ids only) is not a send */ /* v6.8.8.6 session 5B: the host's loopback reads at mount (R8 build status, G2 bookings), not sends */  /* v6.8.8.7 s4: + his timers (C1) and the consent ledger read for his Hey TIA yes (D3): loopback reads, nothing sent */ network++; throw new Error("no network"); }) as typeof fetch;
const settle = async (ms = 40) => { await act(async () => { await new Promise((r) => setTimeout(r, ms)); }); };
const txt = (n: TestRenderer.ReactTestInstance | string): string => (typeof n === "string" ? n : n.children.map(txt).join(""));
let r!: TestRenderer.ReactTestRenderer;
const byData = (k: string, v?: string) => r.root.findAll((n) => typeof n.type === "string" && n.props[k] !== undefined && (v === undefined || String(n.props[k]) === v))[0];
/** Text that is NOT inside a closed <details> body (what a reader sees without expanding anything). */
const visibleText = (n: TestRenderer.ReactTestInstance | string, inClosed = false): string => {
  if (typeof n === "string") return inClosed ? "" : n;
  if (n.type === "details" && !n.props.open) return n.children.map((c) => (typeof c !== "string" && c.type === "summary" ? visibleText(c, inClosed) : visibleText(c, true))).join("");
  return n.children.map((c) => visibleText(c, inClosed)).join("");
};
await ensureProjectsLoaded(); setProjects([]);

await provesAsync({ claim: ["v6833.tai.grok_terms_legible", "v6831.tai.paid_consent_explicit", "v6831.tai.limit_change_clears_consent"], id: "v6833.d.grok_rail_terms_visible", evidence: ["production-mount", "production-behavior"], sourceRef: "TaiConversation session panel (Voice & Session rail)" }, async () => {
  await act(async () => { r = TestRenderer.create(<TestLab onNavigate={async () => {}} />); });
  await settle(80);
  await act(async () => byData("data-tai-mode-option", "xai-realtime").props.onClick()); await settle(60);
  const panel = byData("data-tai-disclosure", "xai-realtime");
  const shown = visibleText(panel);
  // v6.8.8.10 s3 (A3), rule 19: the per-session approval switch is gone; the standing "Cloud voice sessions" switch (Controls) is the
  // approval. The terms stay visible beside it, Start stays blocked and says why while it is off, and connects (the same consent built) when on.
  for (const must of [/Paid session/, /\$0\.08 per session minute/, /her tools only with Tools in cloud voice sessions on in Controls/, /sent to xAI/, /xAI's invoice is not capped by LocAI/, /Turn on Cloud voice sessions under Abilities › Overview › Spending money/])
    assert.match(shown, must, `visible without expanding: ${must}`);
  assert.ok(!/Approve one Grok voice session/.test(shown), "no per-session approval box any more");
  assert.equal(byData("data-tai-consent").props["data-tai-consent"], "off");
  // Only the long citation is folded, and its text is still in the tree.
  const src = byData("data-tai-rate-source"); assert.ok(src, "rate source disclosure"); assert.match(txt(src), /Rate source/);
  assert.equal(startBlocked(byData("data-tai-session", "start").props), true, "no paid start while the standing switch is off");
  await act(async () => { saveRealtimePrefs({ voices: true }); }); await settle(20);
  assert.equal(byData("data-tai-consent").props["data-tai-consent"], "standing");
  assert.match(visibleText(byData("data-tai-disclosure", "xai-realtime")), /Start connects one Grok voice session · up to 2 min · \$0\.08\/min · about \$0\.16 base/);
  assert.equal(startBlocked(byData("data-tai-session", "start").props), false, "the standing switch on: Start is allowed");
  await act(async () => byData("data-tai-cap", "5").props.onClick()); await settle(10);
  assert.equal(byData("data-tai-consent").props["data-tai-consent"], "standing", "changing the cap needs no new approval");
  assert.match(visibleText(byData("data-tai-disclosure", "xai-realtime")), /up to 5 min · \$0\.08\/min · about \$0\.40 base/);
  await act(async () => { saveRealtimePrefs({ voices: false }); }); await settle(20);
  assert.equal(startBlocked(byData("data-tai-session", "start").props), true, "off again: blocked again");
  assert.equal(network, 0, "nothing was sent");
  await act(async () => r.unmount());
});

provesStatic({ claim: ["v6833.tai.chrome_not_masked", "v6833.tai.rail_track_bounded"], id: "v6833.d.mask_scope_and_rail_track", sourceRef: "59-v6832-reissue.css" }, () => {
  const css = readFileSync("src/styles/59-v6832-reissue.css", "utf8");
  const frame = css.match(/\.tai-panel\[data-taui\] \.tai-stage-frame \{[^}]*\}/)![0];
  assert.match(frame, /mask-image: none/, "the stage frame (parent of the hover card and controls) is not masked");
  assert.match(css, /\.tai-stage-frame \.tai-host,\s*\n\.tai-panel\[data-taui\] \.tai-stage-frame \.tai-fallback > svg \{[^}]*mask-image: radial-gradient\(circle closest-side/, "the same falloff applies to the renderer / fallback visual only");
  assert.match(css, /\.taui-rail \{ grid-template-columns: minmax\(0, 1fr\); \}/, "the rail track cannot grow past the rail");
});
finishEvidenceSuite("v6.8.3.3 Gate D — Grok rail terms legible, consent intact, falloff on the visual layer only · $0");
