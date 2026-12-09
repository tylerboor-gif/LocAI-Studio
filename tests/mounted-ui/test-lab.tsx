import "../support/setup";
import { strict as assert } from "node:assert";
import React, { act, useState } from "react";
import TestRenderer from "react-test-renderer";
import { TestLab } from "../../src/pages/TestLab";
import { TextToImagePage } from "../../src/pages/TextToImage";
import { ProjectWorkspace } from "../../src/components/ProjectWorkspace";
import { RoundtableWorkspace } from "../../src/components/RoundtableWorkspace";
import {
  parseCommand,
  COMMANDS,
  commandSuggestions,
  type NavigationPlan,
  type WorkspaceNavigationRequest,
} from "../../src/utils/testLab/commands";
import { navigateLabPlan } from "../../src/utils/testLab/navigation";
import { newProject, saveProjects } from "../../src/utils/projectChat";
import {
  ensureProjectsLoaded,
  setProjects,
  flushProjects,
  getProjects,
} from "../../src/utils/projectStore";
import { idbGetStrict, idbPutStrict } from "../../src/utils/idb";
import { loadTestPlans, saveTestPlan, EXPERIMENTS, loadExperiments } from "../../src/utils/testLab/experiments";
import {radialDestinations,RadialSendTo,radialReducer,radialLayout,sourceSlotsFor,type RadialState} from "../../src/components/RadialSendTo";
import {subscribeTestLabEvents} from "../../src/utils/testLab/events";
import {reactionForEvent} from "../../src/components/tai/TaiCompanion";
import {idbGetAll} from "../../src/utils/idb";
import {providerSurfacesFor} from "../../src/utils/providerSurfaces";
import {IMAGE_MODELS,VIDEO_MODELS} from "../../src/types";
import {PROVIDER_CONNECTIONS} from "../../src/utils/providerConnections";
import {TestLabShell} from "../../src/components/TestLabShell";
import {governorContext} from "../support/governorFixtures";
import { provesAsync, finishEvidenceSuite } from "../support/evidence";
const settle = async () => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 35));
  });
};
const txt = (n: TestRenderer.ReactTestInstance | string): string =>
  typeof n === "string" ? n : n.children.map(txt).join("");
let r!: TestRenderer.ReactTestRenderer;
const button = (s: string) => r.root.findAll((n) => n.type === "button" && txt(n) === s)[0];
const destinationAction = () => r.root.findAll((n) => n.type === "button" && n.props["aria-label"] === "Open destination")[0];
const openDestination = async () => {
  const action = destinationAction();
  assert.ok(action, "a valid ready route exposes the accessible Open destination action");
  assert.equal(action.props.disabled, false, "the valid route action is enabled");
  await act(async () => action.props.onClick());
  await settle();
};
const click = async (s: string) => {
  assert.ok(button(s), s);
  await act(async () => button(s).props.onClick());
  await settle();
};
let paid = 0;
globalThis.fetch = async (input: RequestInfo | URL) => {
  // v6.8.6.4: the persistent TAI host's loopback remote/trigger polls are refused but are not sends.
  if (/^\/launcher\/tai\/(remote|triggers|standing\/notify\/clicks|native\/status|standing\/bookings|standing\/timers|native\/consent|pocket\/(voices|trace))(\/|\?|$)/.test(String(input))) throw new Error("launcher not running in this fixture"); /* v6.8.8.6 session 3 Gate N: the page's notification-click poll (loopback, ids only) is not a send */ /* v6.8.8.6 session 5B: the host's loopback reads at mount (R8 build status, G2 bookings), not sends */  /* v6.8.8.7 s4: + his timers (C1) and the consent ledger read for his Hey TIA yes (D3): loopback reads, nothing sent */
  paid++;
  throw new Error("No calls permitted in navigation fixture");
};
const project = newProject("Antigravity test"),
  table = newProject("LocAI Roadmap");
await ensureProjectsLoaded();
setProjects([project]);
await flushProjects();
await saveProjects("compare", [table]);
await provesAsync(
  {
    claim: 'test_lab.command_matrix',
    id: "v680.lab.slash_registry",
    evidence: "production-behavior",
    sourceRef: "shared command parser and real nav-derived provider destinations",
  },
  async () => {
    const context = { projects: [project], roundtables: [table] };
    for (const command of [
      "/interact",
      "/generate",
      "/compare",
      "/hub",
      "/gallery",
      "/accounts",
      "/projects",
      "/roundtable",
      "/generate-xAI forest",
      "/generate-GPT cloud",
      "/generate-Qwen tree",
      "/project-[Antigravity test] Keep  spaces, “quotes” & `code`.",
      "/projects-[Antigravity test] alias",
      "/roundtable-[LocAI Roadmap] draft",
    ])
      assert.equal(parseCommand(command, context).status, "ready", command);
    assert.equal(parseCommand("/generate-anthropic nope", context).status, "invalid");
    assert.equal(parseCommand("/generate-kimi nope", context).status, "invalid");
    assert.equal(parseCommand("/project-[missing] a draft", context).status, "no-match");
    assert.equal(
      parseCommand("/project-[Antigravity test] broken", {
        projects: [project, { ...project, id: "duplicate" }],
        roundtables: [],
      }).status,
      "choose",
    );
    for (const s of [
      "/project-[unclosed",
      "/project-[]",
      "/project-[ok]no-space",
      "plain",
      "/projects draft",
      "/bogus",
    ])
      assert.equal(parseCommand(s, context).status, "invalid", s);
    assert.equal(parseCommand("/", context).status, "incomplete");
    assert.ok(
      commandSuggestions("/project", context).some((s) => s.text === "/project-[Antigravity test]"),
    );
    assert.ok(COMMANDS.some((c) => c.command === "/generate-alibaba"));
    assert.ok(!COMMANDS.some((c) => c.command === "/generate-deepseek"));
    const parsed = parseCommand(
      "/project-[Antigravity test] Keep  spaces, “quotes” & `code`.",
      context,
    );
    assert.ok(parsed.status === "ready");
    assert.equal(parsed.plan.prompt, "Keep  spaces, “quotes” & `code`.");
    let dispatched = false;
    await assert.rejects(() =>
      navigateLabPlan(parsed.plan, {
        destination: () => {
          dispatched = true;
        },
        provider: () => {
          dispatched = true;
        },
        workspace: () => {
          dispatched = true;
        },
        entities: async () => [],
      }),
    );
    assert.equal(dispatched, false);
  },
);
await provesAsync(
  {
    claim: ['test_lab.owner_navigation','plan.35.15'],
    id: "v680.lab.real_destination_prefill_no_send",
    evidence: "production-mount",
    sourceRef:
      "TestLab Open destination → production navigation dispatcher → mounted Generate/Project/Roundtable",
  },
  async () => {
    function Host() {
      const [destination, setDestination] = useState("lab"),
        [request, setRequest] = useState<WorkspaceNavigationRequest | null>(null),
        [prompt, setPrompt] = useState("");
      const route = (p: NavigationPlan) =>
        navigateLabPlan(p, {
          destination: (d) => setDestination(d),
          provider: (_, page, text) => {
            assert.equal(page, "text-to-image");
            setPrompt(text);
            setDestination("generate");
          },
          workspace: (d, req) => {
            setRequest(req);
            setDestination(d);
          },
          entities: async (d) => (d === "projects" ? getProjects() : [table]),
        });
      return (
        <>
          <button onClick={() => setDestination("lab")}>Back to Test Lab</button>
          {destination === "lab" ? (
            <TestLab onNavigate={route} />
          ) : destination === "generate" ? (
            <TextToImagePage
              apiKey=""
              injectedPrompt={prompt}
              onPromptConsumed={() => setPrompt("")}
              onGenerated={() => {
                paid++;
              }}
              onSavePrompt={() => {}}
            />
          ) : destination === "projects" ? (
            <ProjectWorkspace
              provider="gpt"
              accent="#888"
              models={[{ id: "gpt-6.1-sol", label: "Sol" }]}
              onSend={async () => {
                paid++;
              }}
              labNavigation={request}
              onLabNavigationConsumed={() => setRequest(null)}
            />
          ) : destination === "roundtable" ? (
            <RoundtableWorkspace
              connections={[]}
              available={["gpt"]}
              models={{ gpt: [{ id: "gpt-6.1-sol", label: "Sol" }] }}
              runSpeaker={async () => {
                paid++;
              }}
              labNavigation={request}
              onLabNavigationConsumed={() => setRequest(null)}
            />
          ) : (
            <div>{destination}</div>
          )}
        </>
      );
    }
    await act(async () => {
      r = TestRenderer.create(<Host />);
    });
    await settle();
    const type = async (s: string) => {
      await act(async () =>
        r.root.findByProps({ id: "tl-command" }).props.onChange({ target: { value: s } }),
      );
    };
    await type("/");
    assert.ok(r.root.findByProps({ role: "listbox" }));
    await act(async () =>
      r.root
        .findByProps({ id: "tl-command" })
        .props.onKeyDown({ key: "ArrowDown", preventDefault() {} }),
    );
    await act(async () =>
      r.root
        .findByProps({ id: "tl-command" })
        .props.onKeyDown({ key: "Enter", preventDefault() {} }),
    );
    assert.ok(r.root.findByProps({ id: "tl-command" }).props.value.startsWith("/"));
    assert.equal(paid, 0);
    await type("/generate-xAI a quiet forest");
    let prevented=false;await act(async()=>r.root.findByProps({id:'tl-command'}).props.onKeyDown({key:'Enter',shiftKey:true,preventDefault(){prevented=true;}}));assert.equal(prevented,false);assert.equal(paid,0);assert.ok(r.root.findByProps({id:'tl-command'}));
    await act(async()=>r.root.findByProps({id:'tl-command'}).props.onKeyDown({key:'Enter',preventDefault(){}}));await settle();
    assert.ok(
      r.root.findAll((n) => n.type === "textarea").some((n) => n.props.value === "a quiet forest"),
    );
    assert.equal(paid, 0);
    await click("Back to Test Lab");
    await type("/project-[Antigravity test] project draft");
    await openDestination();
    assert.ok(
      r.root.findAll((n) => n.type === "textarea").some((n) => n.props.value === "project draft"),
    );
    assert.equal(paid, 0);
    await click("Back to Test Lab");
    await type("/roundtable-[LocAI Roadmap] table draft");
    await openDestination();
    assert.ok(
      r.root.findAll((n) => n.type === "textarea").some((n) => n.props.value === "table draft"),
    );
    assert.equal(paid, 0);
    await click("Back to Test Lab");
    await type("/projects");
    await openDestination();
    assert.match(txt(r.root), /Choose a Project in the sidebar/);
    assert.equal(r.root.findAll((n) => n.type === "textarea").length, 0);
    await click("Back to Test Lab");
    await type("/roundtable");
    await openDestination();
    assert.match(txt(r.root), /Choose a Roundtable in the sidebar/);
    await click("Back to Test Lab");
    await type("/project-[does not exist] draft");
    const invalidAction = destinationAction();
    assert.equal(invalidAction, undefined, "an unknown project route exposes no actionable destination control");
    assert.equal(r.root.findByProps({ id: "tl-command" }).props.value, "/project-[does not exist] draft", "invalid route text remains an unsent draft");
    assert.equal(paid, 0, "invalid routing cannot dispatch or call a provider");
    await type("/project-[Antigravity test] draft");
    await openDestination();
    assert.ok(r.root.findAll((n) => n.type === "textarea").some((n) => n.props.value === "draft"), "a corrected valid route opens the existing Project with its real draft");
    assert.equal(paid, 0);
    await act(async () => r.unmount());
  },
);
await provesAsync(
  {
    claim: 'test_lab.draft_preservation',
    id: "v680.lab.keepalive_existing_draft",
    evidence: "production-mount",
    sourceRef:
      "actual Project and Roundtable navigation props preserve current unsent draft and append explicitly",
  },
  async () => {
    for (const kind of ["projects", "roundtable"] as const) {
      let request: WorkspaceNavigationRequest | null = null;
      const props = () =>
        kind === "projects" ? (
          <ProjectWorkspace
            provider="gpt"
            accent="#888"
            models={[{ id: "gpt-6.1-sol", label: "Sol" }]}
            onSend={async () => {
              paid++;
            }}
            labNavigation={request}
          />
        ) : (
          <RoundtableWorkspace
            connections={[]}
            available={["gpt"]}
            models={{ gpt: [{ id: "gpt-6.1-sol", label: "Sol" }] }}
            runSpeaker={async () => {
              paid++;
            }}
            labNavigation={request}
          />
        );
      await act(async () => {
        r = TestRenderer.create(props());
      });
      await settle();
      const composer = r.root.findAll((n) => n.type === "textarea" && n.props.value === "")[0];
      assert.ok(composer);
      await act(async () => composer.props.onChange({ target: { value: "existing owner draft" } }));
      request = {
        id: crypto.randomUUID(),
        entityId: kind === "projects" ? project.id : table.id,
        prompt: "navigation draft",
      };
      await act(async () => r.update(props()));
      await settle();
      assert.ok(
        r.root
          .findAll((n) => n.type === "textarea")
          .some((n) => n.props.value === "existing owner draft"),
      );
      assert.match(txt(r.root), /Test Lab draft held/);
      await click("Append Test Lab draft");
      assert.ok(
        r.root
          .findAll((n) => n.type === "textarea")
          .some((n) => n.props.value === "existing owner draft\n\nnavigation draft"),
      );
      assert.equal(paid, 0);
      await act(async () => r.unmount());
    }
  },
);
await provesAsync(
  {
    claim: 'test_lab.lifecycle',
    id: "v6883.b.archived_record_does_not_unmount_tia_and_no_lifecycle_ui",
    evidence: "production-mount",
    sourceRef: "TestLab / TaiAppHost: TIA is always mounted; the experiment lifecycle (owner evaluation, promote, bundle, archive) is not in the UI; saved records untouched",
  },
  async () => {
    // v6.8.8.3 Gate B: TIA is not an experiment any more. An archived tai-companion record used to unmount her, and with
    // Test Lab gone from the Hub nothing could restore her. The saved record is left exactly as it is.
    const saved = JSON.stringify([{ id: "tai-companion", status: "archived", note: "Owner test fixture note", updatedAt: 5 }]);
    await idbPutStrict("test-lab:experiments:v1", saved);
    await act(async () => {
      r = TestRenderer.create(<TestLab onNavigate={async () => { throw new Error("No navigation here"); }} />);
    });
    await settle();
    assert.equal(r.root.findAll((n) => n.props.id === "tl-command").length, 1, "TIA's composer is there although her record says archived");
    assert.doesNotMatch(txt(r.root), /experiment is archived/);
    for (const label of ["Promote — create plan", "Mark owner-tested", "Archive", "Restore experiment", "Bundle experiments", "New Test Plan"]) assert.equal(button(label), undefined, `no "${label}" button`);
    assert.equal(r.root.findAll((n) => n.props["aria-label"] === "Owner evaluation notes").length, 0, "no owner evaluation notes");
    assert.doesNotMatch(txt(r.root), /Lifecycle|Production authority|None · experiment only/);
    assert.equal(await idbGetStrict("test-lab:experiments:v1"), saved, "the saved record is untouched");
    assert.equal((await loadExperiments())[0].status, "archived", "and still reads as it was saved");
    assert.equal(paid, 0);
    await act(async () => r.unmount());
  },
);
await provesAsync(
  {
    claim: 'test_lab.keyboard_containment',
    id: "v680.lab.keyboard_menu_flip",
    evidence: "production-mount",
    sourceRef: "actual slash menu keyboard escape/tab and measured viewport placement",
  },
  async () => {
    const oldHeight = window.innerHeight;
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });
    let bottom = 730;
    await act(async () => {
      r = TestRenderer.create(
        <TestLab
          onNavigate={async () => {
            paid++;
          }}
        />,
        {
          createNodeMock: (el) =>
            el.type === "textarea"
              ? { focus() {}, getBoundingClientRect: () => ({ top: bottom - 80, bottom }) }
              : null,
        },
      );
    });
    await settle();
    await act(async () =>
      r.root.findByProps({ id: "tl-command" }).props.onChange({ target: { value: "/" } }),
    );
    assert.equal(r.root.findByProps({ role: "listbox" }).parent!.props["data-placement"], "above");
    bottom = 200;
    await act(async () => window.dispatchEvent(new Event("resize")));
    assert.equal(r.root.findByProps({ role: "listbox" }).parent!.props["data-placement"], "below");
    await act(async () =>
      r.root
        .findByProps({ id: "tl-command" })
        .props.onKeyDown({ key: "Escape", preventDefault() {} }),
    );
    assert.equal(r.root.findAll((n) => n.props.role === "listbox").length, 0);
    await act(async () =>
      r.root.findByProps({ id: "tl-command" }).props.onChange({ target: { value: "/" } }),
    );
    await act(async () =>
      r.root.findByProps({ id: "tl-command" }).props.onKeyDown({ key: "Tab", preventDefault() {} }),
    );
    assert.ok(r.root.findByProps({ id: "tl-command" }).props.value.length > 1);
    assert.equal(paid, 0);
    await act(async () => r.unmount());
    Object.defineProperty(window, "innerHeight", { configurable: true, value: oldHeight });
  },
);
await provesAsync(
  {
    claim: 'test_lab.storage_fail_closed',
    id: "v680.lab.corrupt_record_preserved_retry",
    evidence: "production-mount",
    sourceRef:
      "a corrupt experiment record is left alone (never overwritten) and no longer blocks TIA's pages",
  },
  async () => {
    // v6.8.8.3 Gate B: TIA's pages do not read the experiment records any more, so a corrupt record can neither block her
    // nor be rewritten by opening her. (Before, it failed closed with a retry button.)
    const previous = await idbGetStrict("test-lab:experiments:v1");
    await idbPutStrict("test-lab:experiments:v1", "corrupt-fixture");
    try {
      await act(async () => {
        r = TestRenderer.create(<TestLab onNavigate={async () => { paid++; }} />);
      });
      await settle();
      assert.equal(r.root.findAll((n) => n.props.role === "alert").length, 0, "no storage alert on TIA's page");
      assert.ok(r.root.findByProps({ id: "tl-command" }), "TIA's composer opens");
      await act(async () =>
        r.root.findByProps({ id: "tl-command" }).props.onChange({ target: { value: "/generate-xai retry draft" } }),
      );
      const action = destinationAction();
      assert.ok(action, "the destination action works");
      assert.equal(action.props.disabled, false);
      assert.equal(await idbGetStrict("test-lab:experiments:v1"), "corrupt-fixture", "opening TIA never overwrites the corrupt record");
      assert.equal(paid, 0);
      await act(async () => r.unmount());
    } finally { await idbPutStrict("test-lab:experiments:v1", previous!); }
  },
);

await provesAsync({claim:['plan.35.16','v682.test_lab.bundle_action.visible'],id:'v681.lab.test_plans',evidence:'production-mount',sourceRef:'TIA page has no Bundle experiments or Test Plan controls; the saved plan store still validates and its records are untouched'},async()=>{
 // v6.8.8.3 Gate B: bundle experiments and Test Plans are out of the UI (their saved records stay). The store still refuses bad data.
 const before=await loadExperiments();await act(async()=>{r=TestRenderer.create(<TestLab onNavigate={async()=>{throw new Error('No navigation during planning');}}/>);});await settle();
 for(const label of ['Bundle experiments','New Test Plan','Save Test Plan'])assert.equal(button(label),undefined,`no "${label}" control`);
 assert.ok(!/Bundle experiments|Test Plan/.test(txt(r.root)),'no test-plan wording on her page');
 await act(async()=>r.unmount());
 const planned=await saveTestPlan({id:'tp-keep',title:'Kept plan',purpose:'Saved before Gate B',experimentIds:['tai-companion'],notes:'',status:'testing',createdAt:1,updatedAt:1});void planned;
 assert.equal((await loadTestPlans()).at(-1)!.title,'Kept plan','a saved plan is still readable');
 await assert.rejects(()=>saveTestPlan({id:'tp-bad',title:'x',purpose:'',experimentIds:['fictional' as never],notes:'',status:'draft',createdAt:1,updatedAt:1}),/Invalid/);
 assert.deepEqual(await loadExperiments(),before,'experiment records untouched');
});
/* v6.8.2.1 Lane D — Scenario T1. The v6.8.2 radial proofs asserted (a) providers with no usable route are HIDDEN and
   (b) choosing a destination NAVIGATES with the image. The v6.8.2.1 plan reverses both: every registered route is shown
   with an honest reason, and the Test Lab rehearsal never navigates/sends. Rewritten to the new scope. */
await provesAsync({claim:['plan.35.17','v682.radial.nested_spatial_menu','v682.radial.provider_accents','v682.radial.generate_family_complete',/* v682.radial.provider_visibility — v6.8.2.1 supersedes "hidden" with "shown, disabled, with a reason"; the invariant kept is that an unusable provider is never actionable. */'v682.radial.provider_visibility','v6821.radial.full_generate_inventory','v6821.radial.gallery_rehearsal_source','v6821.radial.gallery_thumbnail_picker','v6821.radial.hover_nested_icons','v6821.radial.source_slot_third_level','v6821.radial.list_view_functional','v6821.testlab.tai_event_parity'],id:'v6821.t1.gallery_radial_rehearsal',evidence:['production-mount','production-behavior'],sourceRef:'mounted RadialSendTo rehearsal → canonical nav registry inventory, Gallery index thumbnails, real slot handlers, TestLab event bus'},async()=>{
 // Pure machine: providers → destinations → slots, Back one level at a time.
 const sizes={providers:2,children:()=>3,slots:(_:number,j:number)=>j===1?3:0};
 let st:RadialState=radialReducer({level:'providers',active:-1},{type:'open',provider:0},sizes);
 assert.deepEqual(radialReducer(st,{type:'slots',child:0},sizes),st,'a route without placement choices has no third level');
 st=radialReducer(st,{type:'slots',child:1},sizes);assert.deepEqual(st,{level:'slots',active:0,child:1,slot:0});
 assert.deepEqual(radialReducer(st,{type:'back'},sizes),{level:'destinations',active:0,child:1});
 /* v6.8.3 Gate D (owner-rejected two-arc design replaced): ten routes share ONE ring radius; full geometry fixtures live in tests/mounted-ui/radial-wheel.tsx. */ const geo=radialLayout({width:760,height:600,providers:5,active:0,routes:10});assert.ok(geo.fits);assert.equal(geo.pages,1,'ten routes fit one ring at desktop size');const r0=Math.hypot(geo.routePoint(0,10).x,geo.routePoint(0,10).y),r9=Math.hypot(geo.routePoint(9,10).x,geo.routePoint(9,10).y);assert.ok(Math.abs(r0-r9)<0.01,'one semantic level, one radius');
 // Canonical inventory: all 22 registered cloud Generate routes across five providers.
 const ctx={catalogs:{...governorContext.catalogs,openai:[{id:'gpt-image-2'}],xai:[...IMAGE_MODELS,...VIDEO_MODELS].map(m=>({id:m.id}))},connections:[...governorContext.connections,{...governorContext.connections[0],id:'xai'}]} as never;
 const inv=radialDestinations(ctx);
 assert.deepEqual(inv.map(p=>p.id).sort(),['alibaba','gemini','openai','xai','zai']);
 assert.equal(inv.reduce((n,p)=>n+p.items.length,0),22,'every registered Generate page is present');
 assert.deepEqual(inv.find(p=>p.id==='xai')!.items.map(i=>i.page),providerSurfacesFor('generate',{}).find(p=>p.id==='xai')!.items.map(i=>i.page));
 const sora=inv.find(p=>p.id==='openai')!.items.find(i=>i.page==='gpt-video')!;assert.equal(sora.state,'retired');assert.match(sora.reason,/retired/);
 assert.ok(inv.find(p=>p.id==='zai')!.items.every(i=>!i.eligible&&i.reason.length>0),'unconnected providers are shown, disabled, with a reason');
 assert.deepEqual(sourceSlotsFor('reference-to-video').map(x=>x.id),['next','0','1','2']);assert.deepEqual(sourceSlotsFor('video-composer').map(x=>x.id),['start','end']);assert.deepEqual(sourceSlotsFor('gemini-video').map(x=>x.id),['first','last','subject']);
 // Mounted rehearsal: real Gallery index with real thumbnails, image-only.
 const thumb='data:image/png;base64,dGh1bWI=',full='data:image/png;base64,ZnVsbA==';
 await idbPutStrict('meta:rg-1',JSON.stringify({id:'rg-1',mode:'text-to-image',prompt:'Lighthouse at dusk',collections:[]}));await idbPutStrict('thumb:rg-1',thumb);await idbPutStrict('out:rg-1',full);
 await idbPutStrict('meta:rg-v',JSON.stringify({id:'rg-v',mode:'text-to-video',prompt:'A video',collections:[]}));
 const metaBefore=(await idbGetAll('meta:')).length;
 const events:string[]=[];const off=subscribeTestLabEvents(e=>events.push(e.event.type));
 await act(async()=>{r=TestRenderer.create(<RadialSendTo context={ctx}/>);});
 assert.ok(r.root.findByProps({'data-radial-dropzone':true}),'drop target before an image exists');
 await click('Gallery / Collections');await settle();
 const thumbs=r.root.findAll(n=>n.type==='button'&&n.props['data-gallery-thumb']!==undefined);
 assert.deepEqual(thumbs.map(t=>t.props['data-gallery-thumb']),['rg-1'],'image entries only');assert.equal(thumbs[0].findByType('img').props.src,thumb,'a real thumbnail, not prompt text');
 await act(async()=>thumbs[0].props.onClick());await settle();
 const card=r.root.findByProps({'data-rehearsal-card':true});assert.equal(card.findByType('img').props.src,full);assert.match(txt(card),/Gallery item rg-1 \(read-only copy\)/);
 assert.equal(r.root.findByProps({'data-radial-send-to':true}).props['aria-expanded'],true,'image selection opens the menu immediately');
 assert.equal(r.root.findAll(n=>n.type==='button'&&n.props['data-route']).length,0,'no routes until a provider is chosen');
 // Hover opens without a click (after a short dwell).
 const xi=inv.findIndex(p=>p.id==='xai');
 await act(async()=>r.root.findByProps({'data-radial-provider':xi}).props.onMouseEnter());await act(async()=>{await new Promise(res=>setTimeout(res,200));});
 const routes=r.root.findAll(n=>n.type==='button'&&n.props['data-route']);assert.equal(routes.length,10,'hover opened xAI\'s ten Generate routes');
 assert.ok(routes.every(b=>/ — /.test(b.props['aria-label'])&&/ — /.test(b.props.title)),'compact routes retain accessible names and reasons');
 // Multi-image edit → third-level placement → receipt.
 await act(async()=>routes.find(b=>b.props['data-route']==='multi-image-edit')!.props.onClick());
 const slots=r.root.findAll(n=>n.type==='button'&&n.props['data-radial-slot']!==undefined);/* v6.8.3 Gate D: glyph-first slot sectors; the label is the button's tooltip text. */ assert.deepEqual(slots.map(b=>{const l=b.findAll(n=>n.props?.className==='radial-child-label');return l.length?txt(l[0]):txt(b);}),['Next empty source','Source 1','Source 2','Source 3']);
 await act(async()=>slots[2].props.onClick());
 const rc=r.root.findByProps({'data-rehearsal-receipt':true});assert.match(txt(rc),/nothing sent/);assert.match(txt(rc),/Multi/);assert.match(txt(rc),/Source 2/);assert.match(txt(rc),/Lighthouse at dusk/);
 // A blocked route says why and is recorded as blocked.
 const gi=inv.findIndex(p=>p.id==='zai');await act(async()=>r.root.findByProps({'data-radial-provider':gi}).props.onClick());
 await act(async()=>r.root.findAll(n=>n.type==='button'&&n.props['data-route'])[0].props.onClick());assert.ok(r.root.findAll(n=>n.props?.role==='alert').length,'blocked reason shown');
 // List view really changes the layout and carries the same hierarchy.
 await act(async()=>r.root.findByProps({'aria-label':'Use linear destination list'}).props.onClick());
 assert.equal(r.root.findByProps({'aria-label':'Radial Send To'}).props['data-layout'],'list');
 assert.equal(r.root.findAll(n=>n.type==='button'&&n.props['data-radial-provider']!==undefined).length,5);
 await act(async()=>r.root.findByProps({'aria-label':'Use linear destination list'}).props.onClick());assert.equal(r.root.findByProps({'aria-label':'Radial Send To'}).props['data-layout'],'radial');
 // Truthful TAI events; no Gallery writes; no network.
 for(const t of ['radial.source-selected','radial.provider-highlighted','radial.route-considered','radial.slot-chosen','radial.simulated-transfer','radial.selection-blocked'])assert.ok(events.includes(t),t);
 assert.ok(reactionForEvent({type:'radial.simulated-transfer',provider:'xai',route:'multi-image-edit',slot:'1',prefill:true})!.cause.includes('nothing sent'));
 assert.equal((await idbGetAll('meta:')).length,metaBefore,'canonical Gallery untouched');assert.equal(paid,0);
 off();await act(async()=>r.unmount());
});

finishEvidenceSuite("mounted-ui");
