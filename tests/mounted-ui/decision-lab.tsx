import "../support/setup";
import { strict as assert } from "node:assert";
import React, { act } from "react";
import TestRenderer from "react-test-renderer";
import { DecisionLab } from "../../src/pages/DecisionLab";
import { BannerSlot } from "../../src/components/TipsSlot";
import { getLabState, resetLabProjectionForTests, loadLab } from "../../src/utils/governor/store";
import { governorContext, decisionFixture } from "../support/governorFixtures";
import { provesAsync, provesStatic, finishEvidenceSuite } from "../support/evidence";
import { readFileSync } from "node:fs";
import { getLedger } from "../../src/utils/ledger";
import { until } from "../support/fixtures";
import { switchByLabel, chooseOption } from "../support/uiBlocks";
import { saveLabView } from "../../src/utils/tai/insights/labNav";
// The Decision Lab opens on TAI's models, and the Governor remembers its last tab: every mount starts on the Governor overview.
const openGovernor = () => saveLabView({ lens: "governor", tab: "overview" });
type N = TestRenderer.ReactTestInstance;
const text = (n: N | string): string => (typeof n === "string" ? n : n.children.map(text).join(""));
const settle = async () => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 30));
  });
};
let r!: TestRenderer.ReactTestRenderer,
  calls = 0;
const button = (label: string) =>
  r.root.findAll((n) => n.type === "button" && text(n) === label)[0];
const click = async (label: string) => {
  assert.ok(button(label), `actual button: ${label}`);
  await act(async () => button(label).props.onClick());
  await settle();
};
await provesAsync(
  {
    claim: ['decision_lab.owner_flow','plan.35.11','plan.35.12','plan.35.13'],
    id: "v680.lab.mounted_preview_run_grade_reload",
    evidence: "production-mount",
    sourceRef:
      "DecisionLab actual case selection → preview → approve → production Luna adapter → local grade → reload",
  },
  async () => {
    let releaseResponse!:()=>void;const responseReady=new Promise<void>(resolve=>{releaseResponse=resolve;});
    globalThis.fetch = async (input, init) => {
      calls++;
      assert.equal(input, "/openai/v1/decisions");
      const body = JSON.parse(String(init!.body)),
        run = getLabState().runs.at(-1)!;
      /* v6.8.1 §30 — exactly the recorded candidate projection leaves the machine, never the snapshot. */
      assert.deepEqual(body.input, JSON.stringify(run.results[0].projection!.payload));
      assert.ok(!body.input.includes(run.results[0].snapshot.id), "canonical snapshot identity is not sent");
      assert.ok(!/"executions"\s*:\s*\[\s*\{/.test(body.input), "no raw telemetry rows are sent");
      assert.ok(!body.input.includes("fixture-only"));
      await responseReady;
      return new Response(JSON.stringify(decisionFixture(run.results[0].questions)));
    };
    await act(async () => {
      openGovernor();
      r = TestRenderer.create(
        <><BannerSlot /><DecisionLab active apiKey="fixture-only" context={governorContext} /></>,
      );
    });
    await settle();
    assert.equal(calls, 0);
    assert.match(text(r.root), /No .*auditions yet/ /* v6.8.3.1 DL-01: the empty state names the selected candidate */);
    assert.equal(r.root.findAll((n) => n.type === "tr").length, 26);
    const check = switchByLabel(r.root, "Select Quick question");
    await act(async () => check.props.onClick());
    await click("Preview audition");
    assert.equal(calls, 0);
    assert.ok(r.root.findAll(n=>n.type==='article' && n.props?.className==='dl-evidence-summary').length);
    assert.match(text(r.root),/Candidate will consider/);assert.match(text(r.root),/Advanced evidence/);const disclosure=r.root.findAll(n=>n.type==='button'&&text(n).includes('Advanced evidence'))[0];assert.equal(disclosure.props['aria-expanded'],false);assert.equal(text(disclosure).startsWith('▸'),true);await act(async()=>disclosure.props.onClick());assert.equal(disclosure.props['aria-expanded'],true);assert.equal(text(disclosure).startsWith('▾'),true);assert.ok(disclosure.props['aria-controls']);await act(async()=>disclosure.props.onClick());assert.equal(disclosure.props['aria-expanded'],false);
    assert.ok(!r.root.findAll(n=>n.type==='details'&&n.props.open).length,'wire/debug is collapsed');
    assert.ok(
      button("Approve evidence and run").props.disabled,
      "strict unknown output policy blocks owner approval",
    );
    assert.match(text(r.root), /no hard provider cap/);
    const exposure = switchByLabel(r.root, "Approve unknown output exposure (no hard provider cap)");
    assert.equal(exposure.props["aria-checked"], false);
    await act(async () => exposure.props.onClick());
    await settle();
    assert.ok(!button("Approve evidence and run"), "changing config invalidates old preview");
    await click("Preview selected cases");
    assert.equal(button("Approve evidence and run").props.disabled, false);
    const before = getLedger().length;
    await click("Approve evidence and run");
    await act(async()=>until(()=>calls===1,'real Luna sender dispatch with held response'));
    assert.equal(calls,1);assert.equal(getLabState().runs.at(-1)?.status,'running');
    assert.equal(r.root.findAll(n=>n.type==='article'&&n.props?.className==='dl-evidence-summary').length,1,'approved preview remains visible across run persistence refreshes');
    await act(async()=>releaseResponse());
    await act(async () => until(
      () => getLabState().runs.at(-1)?.status === "completed",
      "mounted approval to finish the durable production audition",
    ));
    const deadline=Date.now()+4000;
    while(!button('Looks good')){assert.ok(Date.now()<deadline,'actual mounted Results must become available after durable outcome linkage');await settle();}
    assert.equal(calls, 1);
    assert.equal(getLedger().length, before + 1);
    assert.match(text(r.root), /Audition results/);assert.match(text(r.root),/Interface and quality/);assert.match(text(r.root),/locai-interface-quality\/1/);
    /* v6.8.2 Lane C — per-decision review opens from the explicit "Something's wrong" action, not a caret. */
    for (const b of r.root.findAll((n) => n.type === "button" && text(n) === "Something's wrong")) await act(async () => b.props.onClick());
    await settle();
    assert.match(text(r.root), /Native distribution/);
    await chooseOption(r.root, "Grade route", "Wrong", act);
    await chooseOption(r.root, "Correction category route", "route", act);
    const note = r.root.findByProps({ "aria-label": "Note route" });
    await act(async () => note.props.onChange({ target: { value: "Local owner rationale" } }));
    await click("Save local grade");
    await act(async () => until(
      () => getLabState().evaluations[0]?.grade === "Wrong" &&
        getLabState().evaluations[0]?.note === "Local owner rationale",
      "mounted grade action to persist the owner evaluation",
    ));
    assert.equal(getLabState().evaluations[0].grade, "Wrong");
    await click("Looks good");await act(async()=>until(()=>getLabState().evaluations.length===getLabState().runs.at(-1)!.results[0].answers.filter(a=>!a.refused&&!a.unsupported&&a.kind!=='unsupported').length,'case fast grade'));
    assert.equal(getLabState().evaluations[0].grade,"Wrong");assert.equal(getLabState().evaluations[0].correctionCategory,"route");
    assert.equal(getLabState().evaluations[0].note,"Local owner rationale",'fast grade preserves already graded exceptions');
    await click("Evaluations");assert.match(text(r.root),/Local evaluations/);assert.equal(r.root.findAll(n=>n.props?.className==='dl-result').length,0,'dashboard is not Results again');
    await click("Results");
    assert.equal(calls, 1, "grading does not train / send");
    await act(async () => r.unmount());
    resetLabProjectionForTests();
    await loadLab();
    await act(async () => {
      openGovernor();
      r = TestRenderer.create(
        <><BannerSlot /><DecisionLab active apiKey="fixture-only" context={governorContext} /></>,
      );
    });
    await settle();
    assert.match(text(r.root), /86%/);
    await click("Results");
    assert.match(text(r.root), /Saved · Wrong/);
    assert.equal(
      r.root.findByProps({ "aria-label": "Note route" }).props.value,
      "Local owner rationale",
    );
    await act(async () => r.unmount());
  },
);
await provesAsync(
  {
    claim: 'decision_lab.cases',
    id: "v680.lab.mounted_inspector_filters_clone",
    evidence: "production-mount",
    sourceRef: "DecisionLab case inspector / filters / synthetic clone",
  },
  async () => {
    await act(async () => {
      openGovernor();
      r = TestRenderer.create(
        <><BannerSlot /><DecisionLab active apiKey="fixture-only" context={governorContext} /></>,
      );
    });
    await settle();
    await click("Quick question");
    assert.match(text(r.root), /1 eligible models/);
    const inspector = r.root.findAll(
      (n) => n.type === "div" && n.props?.className === "dl-inspector",
    )[0];
    assert.match(text(inspector), /Eligibility, exclusions/);
    await click("Create what-if");
    assert.ok(
      getLabState().cases.some((c) => c.source === "what-if" && c.parentId === "seed-v1-1"),
    );
    assert.match(text(r.root), /Quick question · outage/);
    assert.equal(calls, 1);
    const search = r.root.findByProps({ "aria-label": "Search cases" });
    await act(async () => search.props.onChange({ target: { value: "no such case" } }));
    assert.match(text(r.root), /No matching retained cases/);
    await act(async () => r.unmount());
  },
);
provesStatic(
  {
    claim: ['decision_lab.composition','plan.35.19','v682.decision_lab.controls.consistent'],
    id: "v680.lab.route_style_contract",
    sourceRef: "nav / App / CSS source composition (not owner visual acceptance)",
  },
  () => {
    const css = readFileSync("src/styles/48-v680-labs.css", "utf8"),
      app = readFileSync("src/App.tsx", "utf8"),
      nav = readFileSync("src/nav.ts", "utf8");
    assert.match(nav, /label: 'Labs'/);
    assert.match(nav, /page: 'hub-decision-lab'/);
    assert.match(app, /KeepAlive show=\{page === 'hub-decision-lab'\}/);
    assert.match(css, /color-mix\(in srgb,\s*var\(--bg2\) 42%,\s*transparent\)/);
    assert.match(css, /@media\s*\(max-width:\s*720px\)/);
    assert.match(css, /:focus-visible/);
    assert.match(css, /prefers-reduced-motion/);
    const product=readFileSync('src/styles/52-v681-product.css','utf8');
    /* v6.8.2 Lane B — one shared workspace-shell contract replaces per-route selectors. */const app682=readFileSync('src/App.tsx','utf8'),shell682=readFileSync('src/styles/53-v682.css','utf8');for(const route of ['hub-decision-lab','about-locai','hub'])assert.ok(new RegExp(`WORKSPACE_FILL_PAGES[^\\n]*'${route}'`).test(app682),route);/* v6.8.8.3 Gate B: TIA's pages replace hub-test-lab; all of them fill the window. */assert.match(app682,/WORKSPACE_FILL_PAGES[^\n]*\.\.\.TIA_PAGES\.map\(p => p\.page\)/);assert.match(shell682,/data-workspace="fill"\] > \.main-content/);assert.match(shell682,/min-height: 32px/);assert.match(shell682,/max-width: 260px/);
    /* v6.8.2 Lane A: the body sticky headers were removed in favour of the canonical page header. */assert.ok(!readFileSync('src/pages/DecisionLab.tsx','utf8').includes('className="dl-header"'));assert.match(product,/prefers-reduced-motion/);assert.ok(readFileSync('src/index.css','utf8').includes('52-v681-product.css'));
    assert.match(css, /\.dl-table-scroll\s*\{[\s\S]*?overflow:\s*auto/);
  },
);
await provesAsync({claim:['v682.decision_lab.preferences.explained','v682.decision_lab.preferences.retention_copy','v682.decision_lab.progressive_disclosure','v682.ui.disclosure_rule'],id:'v682.preferences.owner_controls',evidence:'production-mount',sourceRef:'DecisionLab Preferences real policy cards and confirmed local label clear'},async()=>{
 openGovernor();
 await act(async()=>{r=TestRenderer.create(<><BannerSlot/><DecisionLab active apiKey="fixture" context={governorContext}/></>);});await settle();await click('Preferences');
 const content=text(r.root);for(const phrase of ['How should the Governor optimize?','When should it spend more?','Clear retained routing labels','does not delete chats'])assert.ok(content.includes(phrase),phrase);
 const clear=button('Clear retained routing labels');assert.ok(clear);assert.equal(r.root.findAll(n=>n.props?.['data-confirm-clear-labels']).length,0,'first click cannot erase');
 await click('Clear retained routing labels');assert.ok(button('Yes, clear labels'));await click('Cancel');assert.equal(r.root.findAll(n=>n.props?.['data-confirm-clear-labels']).length,0);
 await click('Clear retained routing labels');await click('Yes, clear labels');assert.match(text(r.root),/Retained routing labels cleared/);
 assert.equal(r.root.findAll(n=>n.type==='details'&&n.findAll(c=>c.type==='button'&&c.props['data-clear-routing-labels']).length).length,0,'core action is not hidden by a caret');
 await act(async()=>r.unmount());
});
finishEvidenceSuite("v6.8.0 Decision Lab mounted owner flow / composition");
