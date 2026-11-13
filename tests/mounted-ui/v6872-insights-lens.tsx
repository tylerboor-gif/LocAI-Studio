// v6.8.7.2 D1 — the Decision Lab opens on "TAI's models"; the lens control switches to the Governor, which no longer has
// Routing or Apple probe tabs; the lens and tab are remembered; a deep link from elsewhere opens its tab. Mounted with the
// real page and the real header slot; the launcher is scripted (no network).
import "../support/setup";
import { strict as assert } from "node:assert";
import { act } from "react";
import TestRenderer from "react-test-renderer";
import { DecisionLab } from "../../src/pages/DecisionLab";
import { BannerSlot } from "../../src/components/TipsSlot";
import { governorContext } from "../support/governorFixtures";
import { setInsightsTransportForTests } from "../../src/utils/tai/insights/client";
import { loadLabView, requestLabView } from "../../src/utils/tai/insights/labNav";
import { provesAsync, finishEvidenceSuite } from "../support/evidence";

type N = TestRenderer.ReactTestInstance;
const text = (n: N | string): string => (typeof n === "string" ? n : n.children.map(text).join(""));
const settle = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 40)); }); };
const NOW = Date.UTC(2026, 10, 13, 12);
const summary = { generatedAt: NOW, range: "7d", since: NOW - 7 * 86_400_000, turns: 0, byIntent: {},
  models: { apple: { turns: 0, lastUsed: null, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] }, qwen: { turns: 0, lastUsed: null, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] } },
  routing: { apple: 0, appleAssisted: 0, qwen: 0, web: 0, cloud: 0, none: 0 }, skills: [], lastCheckup: null, hardware: [], retentionDays: 90 };
const reads: string[] = [];
const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { "content-type": "application/json" } });
const transport = (async (input: RequestInfo | URL) => {
  const u = String(input); reads.push(u);
  if (u.includes("/tai/insights/summary")) return json(summary);
  if (u.includes("/tai/insights/health")) return json({ at: NOW, memoryPressure: "normal", thermalState: "nominal", lowPowerMode: false, totalMemBytes: 1, freeMemBytes: 1, otherBytes: 0, processes: {} });
  if (u.includes("/tai/evals/status")) return json({ engine: "fixture", ready: true, firstRun: false, running: null });
  if (u.includes("/tai/evals/list")) return json({ skills: [], subjects: {}, estimates: { quick: 120_000, full: 900_000 } });
  return new Response(JSON.stringify({ error: "not in this fixture" }), { status: 404 });
}) as typeof fetch;

await provesAsync({ claim: ["v6872.d1.lenses"], id: "v6872.g4.lens.default_switch_remember_and_deep_link", evidence: "production-mount", sourceRef: "pages/DecisionLab → Segmented lens → TaiModelsLens / GovernorLab; insights/labNav" }, async () => {
  localStorage.clear();
  setInsightsTransportForTests(transport);
  const prevFetch = globalThis.fetch; globalThis.fetch = transport;
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><DecisionLab active apiKey="fixture-only" context={governorContext} /></>); });
  await settle();
  const lens = () => r.root.find((n) => n.props?.role === "radiogroup" && n.props?.["aria-label"] === "Lens");
  const tabs = () => r.root.findAll((n) => n.type === "button" && n.props?.role === "tab").map((b) => text(b));
  assert.equal(lens().findAll((n) => n.props?.["aria-checked"] === true).map(text)[0], "TAI's models", "TAI's models is the default lens");
  assert.deepEqual(tabs(), ["Overview", "Health", "Skills", "Routing", "Turns", "Workbench"]);
  assert.ok(r.root.findAll((n) => n.props?.["data-ins-overview"] !== undefined).length, "the Overview shows");
  assert.match(text(r.root.find((n) => n.props?.["data-ins-overview"] !== undefined)), /How is TAI doing\?/, "before any data: one card explaining a check-up");
  assert.ok(reads.some((u) => u.includes("/tai/insights/summary?range=7d")), "the summary is read when the lens opens");

  // The lens control switches to the Governor: its own tabs, without Routing and Apple probe.
  await act(async () => lens().findAll((n) => n.type === "button" && text(n) === "Governor")[0].props.onClick());
  await settle(); await settle();
  const governorTabs = tabs();
  assert.ok(governorTabs.includes("Cases") && governorTabs.includes("Preferences"), `Governor tabs: ${governorTabs.join(", ")}`);
  assert.ok(!governorTabs.includes("Routing") && !governorTabs.includes("Apple probe"), "Routing and Apple probe moved to TAI's models");
  assert.equal(loadLabView().lens, "governor", "the lens is remembered per browser");

  // A deep link from elsewhere (the retired TAI Diagnostics view) opens TAI's models › Health.
  await act(async () => { requestLabView("tai-diagnostics"); });
  await settle();
  assert.equal(lens().findAll((n) => n.props?.["aria-checked"] === true).map(text)[0], "TAI's models");
  assert.ok(r.root.findAll((n) => n.props?.["data-ins-tab"] === "health").length, "Health is open");
  await act(async () => r.unmount());
  setInsightsTransportForTests(null); globalThis.fetch = prevFetch;
});

finishEvidenceSuite("v6.8.7.2 — the Decision Lab's lenses");
