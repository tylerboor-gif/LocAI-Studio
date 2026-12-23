// v6.8.7.2 D1 — the Decision Lab opens on "TAI's models"; the lens control switches to the Governor, which no longer has
// Routing or Apple probe tabs; the lens and tab are remembered; a deep link from elsewhere opens its tab. Mounted with the
// real page and the real header slot; the launcher is scripted (no network).
import "../support/setup";
import { strict as assert } from "node:assert";
import { act } from "react";
import TestRenderer from "react-test-renderer";
import { DecisionLab } from "../../src/pages/DecisionLab";
import { TiaCheckup } from "../../src/pages/TiaCheckup";
import { BannerSlot } from "../../src/components/TipsSlot";
import { governorContext } from "../support/governorFixtures";
import { setInsightsTransportForTests } from "../../src/utils/tai/insights/client";
import { labPageFor, loadLabView, peekPendingLabView, requestLabView, takePendingLabView } from "../../src/utils/tai/insights/labNav";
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

await provesAsync({ claim: ["v6872.d1.lenses"], id: "v6872.g4.lens.default_switch_remember_and_deep_link", evidence: "production-mount", sourceRef: "pages/TiaCheckup → TaiModelsLens (her three views, v6.8.8.11 s5); pages/DecisionLab (the Governor only); insights/labNav pending requests" }, async () => {
  // v6.8.8.3 Gate B: "TIA's models" is TIA › Check-up; the Decision Lab is the Governor alone, with no lens control.
  localStorage.clear();
  setInsightsTransportForTests(transport);
  const prevFetch = globalThis.fetch; globalThis.fetch = transport;
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><TiaCheckup active /></>); });
  await settle();
  const tabs = () => r.root.findAll((n) => n.type === "button" && n.props?.role === "tab").map((b) => text(b));
  const lensControls = () => r.root.findAll((n) => n.props?.role === "radiogroup" && n.props?.["aria-label"] === "Lens");
  assert.deepEqual(tabs(), ["Scoreboard", "System & Spend", "Lab"]);
  assert.equal(lensControls().length, 0, "Check-up has no lens control");
  assert.ok(r.root.findAll((n) => n.props?.["data-ins-overview"] !== undefined).length, "the Scoreboard shows");
  assert.match(text(r.root.find((n) => n.props?.["data-ins-overview"] !== undefined)), /How is TIA doing\?/, "before any data: one card explaining a check-up");
  assert.ok(reads.some((u) => u.includes("/tai/insights/summary?range=7d")), "the summary is read when the page opens");
  assert.equal(loadLabView().lens, "tai", "while it shows, the saved view is hers (an old Decision Lab bookmark comes back here)");

  // A request for one of her tabs (the retired TAI Diagnostics view) is taken here, and the tab is remembered.
  await act(async () => { requestLabView("tai-diagnostics"); });
  await settle();
  assert.ok(r.root.findAll((n) => n.props?.["data-ins-tab"] === "health").length, "System & Spend is open");
  assert.equal(peekPendingLabView(), null, "the request was taken");
  assert.equal(loadLabView().tab, "health");
  await act(async () => { requestLabView("workbench"); });
  await settle();
  const inWorkbench = () => !!r.root.findAll((n) => n.props?.["data-ins-tab"] === "lab").length && !!r.root.findAll((n) => n.props?.["data-ins-lab"] === "workbench").length;
  assert.ok(inWorkbench(), "an old Workbench link opens the Lab on it");

  // A Governor request is not hers: it is left for the Decision Lab, and her tab does not change.
  await act(async () => { requestLabView("governor"); });
  await settle();
  assert.equal(peekPendingLabView()?.lens, "governor", "the Governor request is left waiting");
  assert.ok(inWorkbench(), "her view did not move");
  assert.equal(labPageFor(peekPendingLabView()), "hub-decision-lab");
  takePendingLabView();
  await act(async () => r.unmount());

  // A request made before she mounts is taken on mount.
  requestLabView({ lens: "tai", tab: "skills" });
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><TiaCheckup active /></>); });
  await settle(); await settle();
  assert.ok(r.root.findAll((n) => n.props?.["data-ins-tab"] === "scoreboard").length, "a waiting request for skills opens the Scoreboard on mount");
  assert.equal(peekPendingLabView(), null);
  await act(async () => r.unmount());

  // The Decision Lab is the Governor alone: its own tabs, no lens control, no TIA's-models switch.
  localStorage.clear();
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><DecisionLab active apiKey="fixture-only" context={governorContext} /></>); });
  await settle(); await settle();
  const governorTabs = tabs();
  assert.ok(governorTabs.includes("Cases") && governorTabs.includes("Preferences"), `Governor tabs: ${governorTabs.join(", ")}`);
  assert.ok(!governorTabs.includes("Routing") && !governorTabs.includes("Apple probe") && !governorTabs.includes("Health"), "Routing, Apple probe and Health are in Check-up");
  assert.equal(lensControls().length, 0, "the Decision Lab has no lens control");
  assert.equal(r.root.findAll((n) => n.type === "button" && text(n) === "TIA's models").length, 0);
  assert.equal(loadLabView().lens, "governor", "the Decision Lab remembers that it is the Governor (a saved Decision Lab page stays here)");
  await act(async () => r.unmount());
  setInsightsTransportForTests(null); globalThis.fetch = prevFetch;
});

// v6.8.7.3: the Routing tab's "Who answered" bar names every colour it draws: one legend entry per answerer, in words.
await provesAsync({ claim: ["v6872.d1.lenses"], id: "v6873.routing.who_answered_legend", evidence: "production-mount", sourceRef: "pages/TiaCheckup › Lab › Routing → RoutingLab Who answered → Legend" }, async () => {
  localStorage.clear();
  const routing = { ...summary.routing };
  Object.assign(summary.routing, { apple: 6, appleAssisted: 2, qwen: 3, web: 1, cloud: 1 }); summary.turns = 13;
  setInsightsTransportForTests(transport);
  const prevFetch = globalThis.fetch; globalThis.fetch = transport;
  let r!: TestRenderer.ReactTestRenderer;
  try {
    await act(async () => { r = TestRenderer.create(<><BannerSlot /><TiaCheckup active /></>); });
    await settle();
    await act(async () => r.root.find((n) => n.type === "button" && n.props?.role === "tab" && text(n) === "Lab").props.onClick());
    await settle(); await settle();
    await act(async () => r.root.find((n) => n.type === "button" && n.props?.role === "tab" && text(n) === "Routing").props.onClick());
    await settle(); await settle();
    const who = r.root.find((n) => n.type === "section" && n.props?.["data-routing-who"] !== undefined);
    const plotted = who.findAll((n) => n.type === "span" && typeof n.props?.["data-series"] === "string").map((n) => n.props["data-series"] as string);
    assert.deepEqual(plotted, ["apple", "apple-assisted", "qwen", "looked", "sent"], "five answerers drawn in the bar");
    const legend = new Map(who.findAll((n) => n.type === "li" && typeof n.props?.["data-legend-series"] === "string")
      .map((li) => [li.props["data-legend-series"] as string, text(li.find((n) => n.props?.className === "ui-legend-label"))]));
    for (const s of plotted) assert.ok(legend.get(s), `colour "${s}" is named in the legend`);
    assert.deepEqual([...legend.values()], ["Apple directly", "Apple-assisted", "Qwen", "Looked up on the web", "Sent to TAI Cloud"]);
    for (const li of who.findAll((n) => n.type === "li" && n.props?.["data-legend-series"] !== undefined)) {
      const mark = li.find((n) => typeof n.props?.className === "string" && n.props.className.startsWith("ui-legend-mark"));
      assert.equal(mark.props["aria-hidden"], "true", "the colour mark only repeats what the words say");
      assert.match(mark.props.className, new RegExp(`is-(green|green-accent|accent|amber|neutral)$`), "each mark carries the bar segment's own colour");
    }
    const qwen = who.find((n) => n.type === "li" && n.props?.["data-legend-series"] === "qwen");
    assert.deepEqual([text(qwen.find((n) => n.props?.className === "ui-legend-value")), text(qwen.find((n) => n.props?.className === "ui-legend-detail"))], ["3", "23%"], "count and share sit beside the name");
  } finally {
    await act(async () => r?.unmount());
    Object.assign(summary.routing, routing); summary.turns = 0;
    setInsightsTransportForTests(null); globalThis.fetch = prevFetch;
  }
});

finishEvidenceSuite("v6.8.7.2 — the Decision Lab's lenses");
