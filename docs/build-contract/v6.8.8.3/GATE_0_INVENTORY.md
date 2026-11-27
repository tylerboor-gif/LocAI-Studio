# v6.8.8.3 Gate 0 · code inventory (at 7ada15d6)

Written on Linux from code, read-only, on `main` at `7ada15d6`. Counts are counted (see How counted at the end); nothing was run in a browser. Paths are relative to `src/` unless they say otherwise.

## 1. TIA's pages

### 1.1 Which pages exist

**Hub › Test Lab** (nav entry `nav.ts:126`, page `pages/TestLab.tsx`, shell `components/TestLabShell.tsx`). The header tab list is `TEST_LAB_TABS = [...EXPERIMENTS, ...TAI_SETTINGS_VIEWS]` (`pages/TestLab.tsx:30`). That gives 8 tabs (1 experiment + 7 settings views):

| # | Tab (label as written) | id | Defined | Rendered by |
|---|---|---|---|---|
| 1 | TIA Companion | `tai-companion` | `utils/testLab/experiments.ts:5-12` | the persistent host stage: `components/TaiAppHost.tsx:700-792` -> `components/tai/TaiCompanion.tsx`, `components/tai/TaiConversation.tsx`, `components/LabComposer.tsx`; lifecycle block `pages/TestLab.tsx:129-211` |
| 2 | Today | `tai-today` | `utils/tai/hostBridge.ts:15` | `TaiToday` (`TaiAppHost.tsx:804`) |
| 3 | TIA Voice | `tai-voice` | `hostBridge.ts:16` | `VoiceCalibration` in `components/TaiTuningWorkspace.tsx:93-` + `voiceEngines`/`voiceDelivery` props (`TaiAppHost.tsx:794-803`) |
| 4 | What TIA can do | `tai-capabilities` | `hostBridge.ts:17` | `TaiCapabilitiesWorkspace` (`TaiAppHost.tsx:806`); internal raw-pill switch Discover capabilities / Automations / Shelf (`TaiCapabilitiesWorkspace.tsx:10-11`) |
| 5 | TIA Activity | `tai-activity` | `hostBridge.ts:18` | `TaiBoard` of Conversations / Actions & inspector / TIA memory (`TaiAppHost.tsx:807-816`) |
| 6 | What TIA may do without asking | `tai-allowed` | `hostBridge.ts:19` | `TaiAllowed` (`TaiAppHost.tsx:805`) |
| 7 | Native capabilities | `tai-native` | `hostBridge.ts:20` | `TaiRemoteAccessPanel` + `NativeCapabilitiesLab` (`TaiAppHost.tsx:818`) |
| 8 | Desk Lab | `tai-desk-lab` | `hostBridge.ts:22` | `DeskLab` (`TaiAppHost.tsx:819`) |

The retired `tai-diagnostics`, `tai-tuning`, `tai-personality`, `tai-appearance` ids are not tabs (`hostBridge.ts:27`, `:42`). Two legacy experiments are never shown as tabs (`experiments.ts:14-17`).

**Decision Lab › "TIA's models" lens** (`LENSES`, `utils/tai/insights/labNav.ts:14`; lens control is the shared `Segmented`, `pages/DecisionLab.tsx:1129`; lens body `components/insights/TaiModelsLens.tsx`). 6 tabs, `TAI_TABS` `labNav.ts:9-12`: Overview, Health, Skills, Routing, Turns, Workbench. Tab bodies are `components/insights/Insights{Overview,Health,Skills,Routing,Turns,Workbench}.tsx` (`TaiModelsLens.tsx:38-45`).

### 1.2 Header component

| Surface | Header used | file:line |
|---|---|---|
| All 8 Test Lab tabs | `LocalSurfaceHeader` (title "Test Lab", label "Test Lab experiments", tabs = raw `<button role="tab">`, readout `TestLabGreeting`). The component renders nothing itself; it publishes into the page-header banner (`usePublishBanner`) | `components/TestLabShell.tsx:32-38` (tab button `:34`); `components/LocalSurfaceHeader.tsx:17-20`; banner mounted at `App.tsx:3997` |
| TIA Companion (extra, in body) | `<div className="tl-title"><h2>` + "Prototype" chip when not in stage mode; in stage mode `taui-eyebrow`/`taui-title` context block | `pages/TestLab.tsx:236-239`; `:120-126` |
| Today, What TIA can do, TIA Activity, What TIA may do without asking, Native capabilities, Desk Lab (extra, in body) | `<header className="ttune-head">` with eyebrow "Test Lab · TIA settings", `<h2>`, lede. Not `LocalSurfaceHeader`, not a shared ui block | `components/TaiTuningWorkspace.tsx:62-68` (`:62`) |
| TIA Voice (extra, in body) | `<header className="ttune-head">` with eyebrow "Test Lab · TIA Voice" | `components/TaiTuningWorkspace.tsx:167-170` |
| All 6 Decision Lab tabs | `LocalSurfaceHeader` (title "Decision Lab", label "TIA's models views", `lead={lens}`), tabs = raw `<button role="tab">` | `components/insights/TaiModelsLens.tsx:49-53` (tab button `:51`) |

Header tab selected style (raw `button.on` in `.local-surface-tabs`): `styles/40-v6666.css:98` (accent 12% over `--bg-panel`, accent 45% border).

### 1.3 Table (page x control counts)

Columns: **Button p/s/q/d** = shared `<Button>` with literal variant primary / secondary (explicit or default) / quiet / danger. **IconBtn** = shared `<IconButton>`. **Button computed** = shared `<Button variant={expression}>` (variant decided at run time; listed in refs). **raw btn** = raw `<button>`. **Toggle** = shared `<Toggle>`. **CapSwitch** = `<CapabilitySwitch>` (a wrapper whose body is a shared `Toggle`, `components/CapabilitySwitch.tsx`), counted separately. **raw chk** = `type="checkbox"` (shared Toggle replaces checkboxes, so there is no "shared checkbox"). **white** = literal `#fff`/`white`/`bg-white`/`rgb(255,255,255)` in the page's TSX. **ttune-card** = use of the `.ttune-card` class, a non-`Surface` card whose CSS fill is near-white (`styles/68-tai-native.css:102` `background: var(--bg-panel)` = `rgba(255,255,255,.88)` in light, `styles/00-tokens.css:14`; inside `.tai-workspace` it is `color-mix(--bg2 93%)`, `styles/76-tai-workspaces.css:19`, `#f7f7f8` = `--bg2`, `00-tokens.css:9`). **other opaque** = other non-`Surface` classes whose CSS fill is solid or >=90% `--bg2` / `--bg-panel` (list per cell below). **raw sel** = native `<select>`. **details/summary** = native `<details>` / `<summary>`.

| Page | Button p/s/q/d | IconBtn | Button computed | raw btn | Toggle | CapSwitch | raw chk | white | ttune-card | other opaque | raw sel | details / summary |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Test Lab › TIA Companion | 1 / 0 / 2 / 0 | 3 | 0 | 127 | 2 | 5 | 4 | 0 | 0 | 2 | 7 | 20 / 20 |
| Test Lab › Today | 1 / 3 / 7 / 0 | 0 | 1 | 4 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 / 0 |
| Test Lab › TIA Voice | 0 / 1 / 5 / 0 | 0 | 1 | 15 | 2 | 1 | 0 | 0 | 8 | 10 | 0 | 4 / 4 |
| Test Lab › What TIA can do | 7 / 8 / 12 / 3 | 0 | 1 | 23 | 17 | 3 | 0 | 0 | 5 | 2 | 2 | 0 / 0 |
| Test Lab › TIA Activity | 10 / 11 / 21 / 6 | 0 | 2 | 24 | 4 | 1 | 0 | 0 | 0 | 4 | 2 | 1 / 1 |
| Test Lab › What TIA may do without asking | 0 / 0 / 1 / 0 | 0 | 0 | 4 | 6 | 0 | 0 | 0 | 0 | 1 | 0 | 0 / 0 |
| Test Lab › Native capabilities | 6 / 6 / 10 / 4 | 0 | 0 | 9 | 4 | 0 | 0 | 0 | 0 | 2 | 0 | 0 / 0 |
| Test Lab › Desk Lab | 3 / 8 / 29 / 4 | 0 | 2 | 0 | 7 | 0 | 0 | 0 | 0 | 1 | 0 | 0 / 0 |
| Decision Lab › TIA's models › Overview | 1 / 0 / 3 / 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 / 0 |
| Decision Lab › TIA's models › Health | 2 / 6 / 12 / 0 | 0 | 0 | 0 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 / 0 |
| Decision Lab › TIA's models › Skills | 1 / 2 / 2 / 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 / 0 |
| Decision Lab › TIA's models › Routing | 0 / 1 / 3 / 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 / 0 |
| Decision Lab › TIA's models › Turns | 1 / 5 / 3 / 3 | 0 | 0 | 4 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 / 0 |
| Decision Lab › TIA's models › Workbench | 3 / 2 / 5 / 0 | 0 | 1 | 0 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 / 0 |
| (Test Lab frame, shared by all 8 tabs) | 0 / 0 / 0 / 0 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 / 0 |
| (Decision Lab lens frame, shared by 6 tabs) | 0 / 0 / 0 / 0 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 / 0 |
| (Usage rail beside Test Lab, separate from tabs) | 0 / 0 / 1 / 0 | 0 | 0 | 12 | 0 | 0 | 0 | 0 | 0 | 0 | 2 | 2 / 2 |

Rows in parentheses are shared frames and are not tab pages. Surface (the shared card) is used on every page; its counts are not in the table. Shared `Select`, `Disclosure`, `Segmented`, `Surface` are not asked for here and are not tabulated (shared `Segmented` is listed in 1.4).

Counts cover the whole component tree that the page renders, including views that are not visible at once: What TIA can do holds three internal views (Discover capabilities, Automations, Shelf), and several pieces sit behind folds, sheets, popovers (TestPlans sheet, minutes viewer, scribe pane) or open only on a condition. Companion also includes the lifecycle block (`pages/TestLab.tsx`). Shared sub-components are counted on every page that renders them (TaiJobs on Today and Activity; the `TaiTriggerApprovals` function on Capabilities and Activity; `TaiWorkspaceFrame` on the six `ttune` pages).

### 1.4 Segmented controls whose selected style differs from the shared one

Shared style: `Segmented`/`Tabs` in `components/ui/index.tsx:366,387`; selected = `.ui-segment.is-selected` (`styles/78-ui-blocks.css:523`: `--ui-glass-1` fill, glass border, inset highlight) and, with `fill`, `.ui-segmented.is-fill .ui-segment.is-selected` (`78-ui-blocks.css:529`: accent 12% over `--bg-panel`, accent 45% border).

Differing selected styles found (selector, then what differs):
- `.local-surface-tabs button.on` (`40-v6666.css:98`): accent 12% over `--bg-panel`, accent 45% border, no shadow, 9px radius, 11.5px text. Same fill formula as `is-fill`, but a separate rule and a separate (non-`ui-segment`) button. Used by the header tabs: `TestLabShell.tsx:34` (8 tabs), `TaiModelsLens.tsx:51` (6 tabs).
- `.locai-pill.on` / `[aria-pressed=true]` / `[aria-checked=true]` (`53-v682.css:16-17`): accent 14% over `--bg-panel`, accent 45% border, a drop shadow; pill-shaped (999px). Used by raw radio groups: Companion `TaiConversation.tsx:318,321` (`locai-pill-group`), `TaiModelSettings.tsx:75-77`, `TaiVisionEvidence.tsx:158` (Companion and Capabilities); Voice `TaiTuningWorkspace.tsx:382-383` ("Talking over TIA"); Capabilities `TaiCapabilitiesWorkspace.tsx:11` (the Discover / Automations / Shelf switch, also under `.tai-workbench-tabs [aria-pressed=true]`, `76-tai-workspaces.css:34`: accent text and border, accent 10% over `--bg2`), `TaiMinutes.tsx:218` (`locai-pill tai-pill-tertiary` radiogroup).
- `btn btn-primary` vs `btn btn-ghost` as the selected/unselected pair (solid primary fill, `01-base.css:380`): Companion `TaiCompanion.tsx:682-684` (Render quality), `TaiConversation.tsx:332,341-342` (Google duration, Session limit), `TaiPersonalityPanel.tsx:22-24` (Communication style; reached from Companion `TaiAppHost.tsx:772`).
- `.taui-model-card.on>.taui-model-pick` (`70-v6852-tai-models.css:20`): solid card-accent fill with white text. Companion `TaiConversation.tsx:307-313` ("Intelligence & Voice" radio cards).
- `.ttune-chip.is-on` (`68-tai-native.css:163`): solid accent fill with accent-contrast text. Voice `TaiTuningWorkspace.tsx:203-205`.
- Shared `Button` used as a tab/segment pair (`variant` primary when selected, quiet otherwise): Activity `TaiActionsWorkspace.tsx:13-15` ("Activity history" / "Parking simulation"); Capabilities `TaiTriggersPanel.tsx:162` (Days, `aria-pressed`); DL Workbench `PictureCompare.tsx:17`.
- Raw list-selection buttons (`aria-pressed`) in a list, not a segmented control: `TaiTriggersPanel.tsx:102`; `desklab/DeskObjectsLayer.tsx:59`, `ReplicaLayer.tsx:155` (Magnifier toggle).

Shared `Segmented` in use (selected style = shared): Companion `TaiWorkingMode.tsx:33`; Voice `TaiPocketVoices.tsx:82`; Capabilities `TaiTriggersPanel.tsx:180`; DL lens control `pages/DecisionLab.tsx:1129`; DL Turns `InsightsTurns.tsx:232`; DL Workbench `ApplePictureTrial.tsx:74`. Pages with no segmented control of either kind found: Today, What TIA may do without asking, Native capabilities, Desk Lab, DL Overview, Health, Skills, Routing (grep for `aria-pressed|aria-selected|role="tab"|role="radio"|<Segmented` over their files).

`.taui-model-pick` unselected/other-state rules and `.tai-seg` (`51-v681-tai.css:70`) were not examined in full; not established whether `.tai-seg` is rendered on any TIA page.

### 1.5 References per non-zero cell (cap 15 per cell)

All refs are `file:line` under `src/`. "and N more" = further matches.

- **Test Lab › TIA Companion** · Button primary (1): `components/tai/TaiImageDrop.tsx:89`
- **Test Lab › TIA Companion** · Button quiet (2): `components/TaiSetupCard.tsx:63` `components/TaiThreadLine.tsx:24`
- **Test Lab › TIA Companion** · IconButton (3): `components/tai/TaiCompanion.tsx:886` `components/tai/TaiCompanion.tsx:887` `components/tai/TaiCompanion.tsx:888`
- **Test Lab › TIA Companion** · raw <button> (127): `pages/TestLab.tsx:142` `pages/TestLab.tsx:149` `pages/TestLab.tsx:156` `pages/TestLab.tsx:168` `pages/TestLab.tsx:177` `pages/TestLab.tsx:193` `pages/TestLab.tsx:216` `pages/TestLab.tsx:254` `pages/TestLab.tsx:273` `components/TestPlans.tsx:25` `components/TestPlans.tsx:29` `components/TestPlans.tsx:30` `components/TestPlans.tsx:43` `components/tai/TaiCompanion.tsx:535` `components/tai/TaiCompanion.tsx:621` and 112 more
- **Test Lab › TIA Companion** · Toggle (2): `components/tai/TaiConversation.tsx:365` `components/TaiModelSettings.tsx:81`
- **Test Lab › TIA Companion** · CapabilitySwitch (wraps Toggle) (5): `components/tai/TaiCompanion.tsx:692` `components/tai/TaiCompanion.tsx:695` `components/TaiAlwaysOnPanel.tsx:43` `components/TaiVisionEvidence.tsx:164` `components/TaiVisionEvidence.tsx:181`
- **Test Lab › TIA Companion** · raw checkbox (4): `components/TestPlans.tsx:38` `components/tai/TaiConversation.tsx:345` `components/tai/TaiConversation.tsx:366` `components/TaiRetrievalApprovals.tsx:25`
- **Test Lab › TIA Companion** · other near-opaque classes (2): `components/TaiMinutes.tsx:90` `components/TaiMinutes.tsx:203`
- **Test Lab › TIA Companion** · raw <select> (7): `components/TestPlans.tsx:41` `components/tai/TaiCompanion.tsx:705` `components/tai/TaiCompanion.tsx:722` `components/RadialSendTo.tsx:342` `components/RadialSendTo.tsx:377` `components/TaiVisionEvidence.tsx:160` `components/TaiVisionEvidence.tsx:161`
- **Test Lab › TIA Companion** · <details> (20): `pages/TestLab.tsx:190` `pages/TestLab.tsx:213` `components/tai/TaiCompanion.tsx:703` `components/tai/TaiCompanion.tsx:818` `components/tai/TaiCompanion.tsx:923` `components/tai/TaiCompanion.tsx:939` `components/tai/TaiCompanion.tsx:943` `components/tai/TaiCompanion.tsx:944` `components/tai/TaiCompanion.tsx:945` `components/tai/TaiConversation.tsx:350` `components/tai/TaiConversation.tsx:372` `components/tai/TaiConversation.tsx:392` `components/tai/TaiConversation.tsx:412` `components/tai/TaiConversation.tsx:414` `components/tai/TaiConversation.tsx:439` and 5 more
- **Test Lab › TIA Companion** · <summary> (20): `pages/TestLab.tsx:191` `pages/TestLab.tsx:214` `components/tai/TaiCompanion.tsx:704` `components/tai/TaiCompanion.tsx:818` `components/tai/TaiCompanion.tsx:923` `components/tai/TaiCompanion.tsx:939` `components/tai/TaiCompanion.tsx:943` `components/tai/TaiCompanion.tsx:944` `components/tai/TaiCompanion.tsx:945` `components/tai/TaiConversation.tsx:350` `components/tai/TaiConversation.tsx:372` `components/tai/TaiConversation.tsx:392` `components/tai/TaiConversation.tsx:412` `components/tai/TaiConversation.tsx:414` `components/tai/TaiConversation.tsx:439` and 5 more
- **Test Lab › TIA Companion** · other card-styled class `pane-glass` (1): `components/TestPlans.tsx:22`
- **Test Lab › TIA Companion** · other card-styled class `radial-gallery-card` (1): `components/RadialSendTo.tsx:364`
- **Test Lab › TIA Companion** · other card-styled class `tai-vision-sheet` (1): `components/TaiVisionEvidence.tsx:146`
- **Test Lab › TIA Companion** · other card-styled class `taui-minutes-card` (2): `components/TaiMinutes.tsx:119` `components/TaiMinutes.tsx:127`
- **Test Lab › TIA Companion** · other card-styled class `tl-plan-sheet` (1): `components/TestPlans.tsx:22`
- **Test Lab › TIA Companion** · other card-styled class `toolcard` (2): `components/TaiRetrievalApprovals.tsx:15` `components/TaiRetrievalApprovals.tsx:22`
- **Test Lab › Today** · Button primary (1): `components/TaiToday.tsx:82`
- **Test Lab › Today** · Button secondary (3): `components/TaiToday.tsx:54` `components/TaiJobs.tsx:64` `components/TaiJobs.tsx:67`
- **Test Lab › Today** · Button quiet (7): `components/TaiToday.tsx:71` `components/TaiToday.tsx:83` `components/TaiToday.tsx:115` `components/TaiJobs.tsx:65` `components/TaiJobs.tsx:66` `components/TaiJobs.tsx:68` `components/TaiJobs.tsx:69`
- **Test Lab › Today** · Button variant computed (1): `components/TaiToday.tsx:144`
- **Test Lab › Today** · raw <button> (4): `components/TaiWorkspaceFrame.tsx:20` `components/TaiWorkspaceFrame.tsx:25` `components/TaiWorkspaceFrame.tsx:25` `components/TaiWorkspaceFrame.tsx:25`
- **Test Lab › Today** · other near-opaque classes (1): `components/TaiTuningWorkspace.tsx:62`
- **Test Lab › TIA Voice** · Button secondary (1): `components/TaiVoiceDelivery.tsx:35`
- **Test Lab › TIA Voice** · Button quiet (5): `components/TaiVoiceEngines.tsx:17` `components/TaiVoiceDelivery.tsx:33` `components/TaiPocketVoices.tsx:53` `components/TaiPocketVoices.tsx:59` `components/TaiPocketVoices.tsx:71`
- **Test Lab › TIA Voice** · Button variant computed (1): `components/TaiPocketVoices.tsx:72`
- **Test Lab › TIA Voice** · raw <button> (15): `components/TaiTuningWorkspace.tsx:205` `components/TaiTuningWorkspace.tsx:212` `components/TaiTuningWorkspace.tsx:225` `components/TaiTuningWorkspace.tsx:226` `components/TaiTuningWorkspace.tsx:227` `components/TaiTuningWorkspace.tsx:228` `components/TaiTuningWorkspace.tsx:229` `components/TaiTuningWorkspace.tsx:258` `components/TaiTuningWorkspace.tsx:383` `components/TaiWorkspaceFrame.tsx:20` `components/TaiWorkspaceFrame.tsx:25` `components/TaiWorkspaceFrame.tsx:25` `components/TaiWorkspaceFrame.tsx:25` `components/TaiReliabilityCard.tsx:116` `components/TaiReliabilityCard.tsx:119`
- **Test Lab › TIA Voice** · Toggle (2): `components/TaiVoiceEngines.tsx:19` `components/TaiVoiceDelivery.tsx:42`
- **Test Lab › TIA Voice** · CapabilitySwitch (wraps Toggle) (1): `components/TaiAppHost.tsx:800`
- **Test Lab › TIA Voice** · ttune-card (8): `components/TaiTuningWorkspace.tsx:192` `components/TaiTuningWorkspace.tsx:218` `components/TaiTuningWorkspace.tsx:293` `components/TaiTuningWorkspace.tsx:379` `components/TaiReliabilityCard.tsx:73` `components/TaiAppHost.tsx:795` `components/TaiAppHost.tsx:797` `components/TaiAppHost.tsx:798`
- **Test Lab › TIA Voice** · other near-opaque classes (10): `components/TaiTuningWorkspace.tsx:167` `components/TaiTuningWorkspace.tsx:181` `components/TaiTuningWorkspace.tsx:182` `components/TaiTuningWorkspace.tsx:183` `components/TaiTuningWorkspace.tsx:184` `components/TaiTuningWorkspace.tsx:174` `components/TaiTuningWorkspace.tsx:345` `components/TaiTuningWorkspace.tsx:362` `components/TaiTuningWorkspace.tsx:197` `components/TaiTuningWorkspace.tsx:257`
- **Test Lab › TIA Voice** · <details> (4): `components/TaiTuningWorkspace.tsx:268` `components/TaiTuningWorkspace.tsx:388` `components/TaiReliabilityCard.tsx:97` `components/TaiReliabilityCard.tsx:114`
- **Test Lab › TIA Voice** · <summary> (4): `components/TaiTuningWorkspace.tsx:269` `components/TaiTuningWorkspace.tsx:388` `components/TaiReliabilityCard.tsx:97` `components/TaiReliabilityCard.tsx:114`
- **Test Lab › TIA Voice** · other card-styled class `ttune-diag-card` (1): `components/TaiReliabilityCard.tsx:73`
- **Test Lab › What TIA can do** · Button primary (7): `components/TaiCapabilitiesView.tsx:104` `components/TaiShelfPanel.tsx:63` `components/TaiTriggersPanel.tsx:94` `components/TaiTriggersPanel.tsx:98` `components/TaiTriggersPanel.tsx:113` `components/TaiTriggersPanel.tsx:199` `components/TaiTriggersPanel.tsx:218`
- **Test Lab › What TIA can do** · Button secondary (8): `components/TaiCapabilitiesView.tsx:156` `components/TaiCapabilityRow.tsx:91` `components/TaiReadersPanel.tsx:80` `components/TaiShelfPanel.tsx:50` `components/TaiShelfPanel.tsx:88` `components/TaiTriggersPanel.tsx:112` `components/TaiTriggersPanel.tsx:114` `components/TaiTriggersPanel.tsx:218`
- **Test Lab › What TIA can do** · Button quiet (12): `components/TaiCapabilitiesView.tsx:92` `components/TaiCapabilitiesView.tsx:106` `components/TaiCapabilitiesView.tsx:117` `components/TaiCapabilitiesView.tsx:157` `components/TaiReadersPanel.tsx:73` `components/TaiShelfPanel.tsx:63` `components/TaiShelfPanel.tsx:87` `components/TaiShelfPanel.tsx:88` `components/TaiShelfPanel.tsx:109` `components/TaiTriggersPanel.tsx:105` `components/TaiTriggersPanel.tsx:116` `components/TaiTriggersPanel.tsx:199`
- **Test Lab › What TIA can do** · Button danger (3): `components/TaiShelfPanel.tsx:89` `components/TaiTriggersPanel.tsx:116` `components/TaiTriggersPanel.tsx:117`
- **Test Lab › What TIA can do** · Button variant computed (1): `components/TaiTriggersPanel.tsx:162`
- **Test Lab › What TIA can do** · raw <button> (23): `components/TaiCapabilitiesWorkspace.tsx:11` `components/TaiCapabilitiesWorkspace.tsx:11` `components/TaiCapabilitiesWorkspace.tsx:11` `components/TaiTriggersPanel.tsx:102` `components/TaiMinutes.tsx:218` `components/TaiMinutes.tsx:223` `components/TaiMinutes.tsx:224` `components/TaiWorkspaceFrame.tsx:20` `components/TaiWorkspaceFrame.tsx:25` `components/TaiWorkspaceFrame.tsx:25` `components/TaiWorkspaceFrame.tsx:25` `components/TaiWorkspaceFrame.tsx:42` `components/TaiWorkspaceFrame.tsx:42` `components/TaiVisionEvidence.tsx:54` `components/TaiVisionEvidence.tsx:143` and 8 more
- **Test Lab › What TIA can do** · Toggle (17): `components/TaiCapabilitiesView.tsx:93` `components/TaiCapabilitiesView.tsx:123` `components/TaiCapabilitiesView.tsx:162` `components/TaiReadersPanel.tsx:77` `components/TaiReadersPanel.tsx:82` `components/TaiReadersPanel.tsx:84` `components/TaiReadersPanel.tsx:90` `components/TaiReadersPanel.tsx:97` `components/TaiReadersPanel.tsx:103` `components/TaiTriggersPanel.tsx:173` `components/TaiTriggersPanel.tsx:175` `components/TaiTriggersPanel.tsx:190` `components/TaiTriggersPanel.tsx:193` `components/TaiTriggersPanel.tsx:194` `components/TaiTriggersPanel.tsx:195` and 2 more
- **Test Lab › What TIA can do** · CapabilitySwitch (wraps Toggle) (3): `components/TaiVisionEvidence.tsx:49` `components/TaiVisionEvidence.tsx:164` `components/TaiVisionEvidence.tsx:181`
- **Test Lab › What TIA can do** · ttune-card (5): `components/TaiCapabilitiesView.tsx:77` `components/TaiCapabilitiesView.tsx:113` `components/TaiAppHost.tsx:806` `components/TaiVisionEvidence.tsx:47` `components/TaiVisionEvidence.tsx:52`
- **Test Lab › What TIA can do** · other near-opaque classes (2): `components/TaiTriggersPanel.tsx:95` `components/TaiTuningWorkspace.tsx:62`
- **Test Lab › What TIA can do** · raw <select> (2): `components/TaiVisionEvidence.tsx:160` `components/TaiVisionEvidence.tsx:161`
- **Test Lab › What TIA can do** · other card-styled class `tai-folders-sheet` (1): `components/TaiCapabilitiesView.tsx:100`
- **Test Lab › What TIA can do** · other card-styled class `tai-vision-sheet` (1): `components/TaiVisionEvidence.tsx:146`
- **Test Lab › What TIA can do** · other card-styled class `ttune-diag-card` (2): `components/TaiVisionEvidence.tsx:47` `components/TaiVisionEvidence.tsx:52`
- **Test Lab › TIA Activity** · Button primary (10): `components/TaiTriggersPanel.tsx:218` `components/HandsPilotLab.tsx:89` `components/HandsPilotLab.tsx:114` `components/HandsPilotLab.tsx:115` `components/HandsPilotLab.tsx:116` `components/HandsPilotLab.tsx:117` `components/HandsPilotLab.tsx:118` `components/TaiMemoryPanel.tsx:91` `components/TaiMemoryPanel.tsx:112` `components/TaiHandoverNote.tsx:51`
- **Test Lab › TIA Activity** · Button secondary (11): `components/TaiJobs.tsx:64` `components/TaiJobs.tsx:67` `components/TaiTriggersPanel.tsx:218` `components/HandsPilotLab.tsx:124` `components/HandsPilotLab.tsx:130` `components/HandsPilotLab.tsx:131` `components/TaiMemoryPanel.tsx:85` `components/TaiMemoryPanel.tsx:161` `components/TaiMemoryPanel.tsx:168` `components/TripPreparation.tsx:42` `components/TripPreparation.tsx:53`
- **Test Lab › TIA Activity** · Button quiet (21): `components/TaiActivityLedger.tsx:128` `components/TaiActivityLedger.tsx:136` `components/TaiActivityLedger.tsx:137` `components/TaiActivityLedger.tsx:138` `components/TaiActivityLedger.tsx:169` `components/TaiJobs.tsx:65` `components/TaiJobs.tsx:66` `components/TaiJobs.tsx:68` `components/TaiJobs.tsx:69` `components/HandsPilotLab.tsx:73` `components/HandsPilotLab.tsx:90` `components/HandsPilotLab.tsx:125` `components/TaiMemoryPanel.tsx:81` `components/TaiMemoryPanel.tsx:92` `components/TaiMemoryPanel.tsx:104` and 6 more
- **Test Lab › TIA Activity** · Button danger (6): `components/HandsPilotLab.tsx:72` `components/TaiMemoryPanel.tsx:105` `components/TaiMemoryPanel.tsx:122` `components/TaiMemoryPanel.tsx:141` `components/TaiMemoryPanel.tsx:146` `components/TripPreparation.tsx:42`
- **Test Lab › TIA Activity** · Button variant computed (2): `components/TaiActionsWorkspace.tsx:14` `components/TaiActionsWorkspace.tsx:15`
- **Test Lab › TIA Activity** · raw <button> (24): `components/TaiTranscriptHistory.tsx:27` `components/TaiTranscriptHistory.tsx:31` `components/TaiTranscriptHistory.tsx:40` `components/TaiTranscriptHistory.tsx:40` `components/TaiTranscriptHistory.tsx:40` `components/TaiTranscriptHistory.tsx:42` `components/TaiTranscriptHistory.tsx:42` `components/TaiTranscriptHistory.tsx:42` `components/TaiTranscriptHistory.tsx:87` `components/TaiTranscriptHistory.tsx:91` `components/TaiActivityLedger.tsx:120` `components/TaiActivityLedger.tsx:123` `components/TaiActivityLedger.tsx:123` `components/TaiActivityLedger.tsx:124` `components/TaiActivityLedger.tsx:142` and 9 more
- **Test Lab › TIA Activity** · Toggle (4): `components/HandsPilotLab.tsx:86` `components/HandsPilotLab.tsx:128` `components/TaiMemoryPanel.tsx:159` `components/TripPreparation.tsx:52`
- **Test Lab › TIA Activity** · CapabilitySwitch (wraps Toggle) (1): `components/TaiTranscriptHistory.tsx:36`
- **Test Lab › TIA Activity** · other near-opaque classes (4): `components/TaiAppHost.tsx:808` `components/TaiAppHost.tsx:812` `components/TaiAppHost.tsx:815` `components/TaiTuningWorkspace.tsx:62`
- **Test Lab › TIA Activity** · raw <select> (2): `components/TaiTranscriptHistory.tsx:37` `components/TaiTranscriptHistory.tsx:38`
- **Test Lab › TIA Activity** · <details> (1): `components/TaiTranscriptHistory.tsx:35`
- **Test Lab › TIA Activity** · <summary> (1): `components/TaiTranscriptHistory.tsx:35`
- **Test Lab › TIA Activity** · other card-styled class `tai-transcript-sheet` (1): `components/TaiTranscriptHistory.tsx:80`
- **Test Lab › What TIA may do without asking** · Button quiet (1): `components/TaiAllowed.tsx:78`
- **Test Lab › What TIA may do without asking** · raw <button> (4): `components/TaiWorkspaceFrame.tsx:20` `components/TaiWorkspaceFrame.tsx:25` `components/TaiWorkspaceFrame.tsx:25` `components/TaiWorkspaceFrame.tsx:25`
- **Test Lab › What TIA may do without asking** · Toggle (6): `components/TaiAllowed.tsx:70` `components/TaiAllowed.tsx:72` `components/TaiAllowed.tsx:74` `components/TaiAllowed.tsx:76` `components/TaiAllowed.tsx:87` `components/TaiAllowed.tsx:93`
- **Test Lab › What TIA may do without asking** · other near-opaque classes (1): `components/TaiTuningWorkspace.tsx:62`
- **Test Lab › Native capabilities** · Button primary (6): `components/TaiRemoteAccessPanel.tsx:51` `components/NativeCapabilitiesLab.tsx:112` `components/NativeCapabilitiesLab.tsx:116` `components/HandsWindowInspection.tsx:71` `components/HandsWindowInspection.tsx:75` `components/NativeHandsRehearsal.tsx:21`
- **Test Lab › Native capabilities** · Button secondary (6): `components/TaiRemoteAccessPanel.tsx:43` `components/NativeCapabilitiesLab.tsx:105` `components/NativeCapabilitiesLab.tsx:113` `components/NativeCapabilitiesLab.tsx:117` `components/NativeCapabilitiesLab.tsx:120` `components/HandsWindowInspection.tsx:75`
- **Test Lab › Native capabilities** · Button quiet (10): `components/TaiRemoteAccessPanel.tsx:35` `components/NativeCapabilitiesLab.tsx:33` `components/NativeCapabilitiesLab.tsx:84` `components/NativeCapabilitiesLab.tsx:123` `components/NativeCapabilitiesLab.tsx:124` `components/NativeCapabilitiesLab.tsx:144` `components/NativeCapabilitiesLab.tsx:151` `components/HandsWindowInspection.tsx:71` `components/HandsWindowInspection.tsx:75` `components/LookSourcesSettings.tsx:47`
- **Test Lab › Native capabilities** · Button danger (4): `components/TaiRemoteAccessPanel.tsx:56` `components/NativeCapabilitiesLab.tsx:104` `components/HandsWindowInspection.tsx:75` `components/NativeHandsRehearsal.tsx:21`
- **Test Lab › Native capabilities** · raw <button> (9): `components/CalendarPreviewCard.tsx:35` `components/CalendarPreviewCard.tsx:37` `components/CalendarPreviewCard.tsx:37` `components/TaiWorkspaceFrame.tsx:20` `components/TaiWorkspaceFrame.tsx:25` `components/TaiWorkspaceFrame.tsx:25` `components/TaiWorkspaceFrame.tsx:25` `components/TaiWorkspaceFrame.tsx:42` `components/TaiWorkspaceFrame.tsx:42`
- **Test Lab › Native capabilities** · Toggle (4): `components/TaiRemoteAccessPanel.tsx:40` `components/TaiRemoteAccessPanel.tsx:45` `components/CalendarPreviewCard.tsx:34` `components/HandsWindowInspection.tsx:73`
- **Test Lab › Native capabilities** · other near-opaque classes (2): `components/CalendarPreviewCard.tsx:29` `components/TaiTuningWorkspace.tsx:62`
- **Test Lab › Desk Lab** · Button primary (3): `components/DeskLab.tsx:428` `components/desklab/DeskObjectsLayer.tsx:26` `components/desklab/DeskObjectsLayer.tsx:62`
- **Test Lab › Desk Lab** · Button secondary (8): `components/DeskLab.tsx:126` `components/DeskLab.tsx:398` `components/DeskLab.tsx:437` `components/DeskLab.tsx:438` `components/desklab/KeptObjects.tsx:28` `components/desklab/KeptObjects.tsx:30` `components/desklab/ReplicaLayer.tsx:167` `components/desklab/ReplicaLayer.tsx:168`
- **Test Lab › Desk Lab** · Button quiet (29): `components/DeskLab.tsx:374` `components/DeskLab.tsx:408` `components/DeskLab.tsx:429` `components/DeskLab.tsx:439` `components/DeskLab.tsx:440` `components/desklab/DeskObjectsLayer.tsx:59` `components/desklab/DeskObjectsLayer.tsx:60` `components/desklab/KeptObjects.tsx:29` `components/desklab/KeptObjects.tsx:59` `components/desklab/KeptObjects.tsx:60` `components/desklab/KeptObjects.tsx:69` `components/desklab/ReplicaLayer.tsx:99` `components/desklab/ReplicaLayer.tsx:102` `components/desklab/ReplicaLayer.tsx:103` `components/desklab/ReplicaLayer.tsx:118` and 14 more
- **Test Lab › Desk Lab** · Button danger (4): `components/DeskLab.tsx:126` `components/DeskLab.tsx:427` `components/desklab/KeptObjects.tsx:64` `components/desklab/KeptObjects.tsx:68`
- **Test Lab › Desk Lab** · Button variant computed (2): `components/DeskLab.tsx:407` `components/desklab/ReplicaLayer.tsx:157`
- **Test Lab › Desk Lab** · Toggle (7): `components/DeskLab.tsx:411` `components/DeskLab.tsx:418` `components/DeskLab.tsx:419` `components/DeskLab.tsx:422` `components/DeskLab.tsx:423` `components/DeskLab.tsx:425` `components/DeskLab.tsx:443`
- **Test Lab › Desk Lab** · other near-opaque classes (1): `components/TaiTuningWorkspace.tsx:62`
- **Decision Lab › TIA's models › Overview** · Button primary (1): `components/insights/InsightsOverview.tsx:33`
- **Decision Lab › TIA's models › Overview** · Button quiet (3): `components/insights/InsightsOverview.tsx:36` `components/insights/InsightsOverview.tsx:63` `components/insights/InsightsOverview.tsx:78`
- **Decision Lab › TIA's models › Health** · Button primary (2): `components/TaiPerfPanel.tsx:39` `components/TaiNativeRail.tsx:145`
- **Decision Lab › TIA's models › Health** · Button secondary (6): `components/insights/InsightsHealth.tsx:319` `components/insights/FeelsFast.tsx:79` `components/insights/FeelsFast.tsx:80` `components/TaiPerfPanel.tsx:58` `components/TaiNativeRail.tsx:95` `components/TaiNativeRail.tsx:132`
- **Decision Lab › TIA's models › Health** · Button quiet (12): `components/insights/InsightsHealth.tsx:242` `components/insights/FeelsFast.tsx:81` `components/insights/FeelsFast.tsx:82` `components/insights/WhatsRunning.tsx:56` `components/SleepHealth.tsx:26` `components/SleepHealth.tsx:27` `components/TaiPerfPanel.tsx:40` `components/TaiPerfPanel.tsx:63` `components/TaiNativeRail.tsx:35` `components/TaiNativeRail.tsx:69` `components/TaiNativeRail.tsx:96` `components/TaiNativeRail.tsx:146`
- **Decision Lab › TIA's models › Health** · Toggle (2): `components/insights/WhatsRunning.tsx:90` `components/TaiPerfPanel.tsx:36`
- **Decision Lab › TIA's models › Skills** · Button primary (1): `components/insights/InsightsSkills.tsx:74`
- **Decision Lab › TIA's models › Skills** · Button secondary (2): `components/insights/InsightsSkills.tsx:75` `components/insights/InsightsSkills.tsx:77`
- **Decision Lab › TIA's models › Skills** · Button quiet (2): `components/insights/InsightsSkills.tsx:44` `components/insights/InsightsSkills.tsx:80`
- **Decision Lab › TIA's models › Routing** · Button secondary (1): `components/RoutingLab.tsx:115`
- **Decision Lab › TIA's models › Routing** · Button quiet (3): `components/RoutingLab.tsx:116` `components/RoutingLab.tsx:127` `components/RoutingLab.tsx:134`
- **Decision Lab › TIA's models › Turns** · Button primary (1): `components/insights/InsightsTurns.tsx:238`
- **Decision Lab › TIA's models › Turns** · Button secondary (5): `components/insights/InsightsTurns.tsx:188` `components/insights/TelemetryData.tsx:30` `components/insights/TelemetryData.tsx:31` `components/insights/TelemetryData.tsx:32` `components/insights/TelemetryData.tsx:33`
- **Decision Lab › TIA's models › Turns** · Button quiet (3): `components/insights/InsightsTurns.tsx:100` `components/insights/TelemetryData.tsx:44` `components/ModelSawPanel.tsx:27`
- **Decision Lab › TIA's models › Turns** · Button danger (3): `components/insights/TelemetryData.tsx:36` `components/insights/TelemetryData.tsx:37` `components/insights/TelemetryData.tsx:43`
- **Decision Lab › TIA's models › Turns** · raw <button> (4): `components/TaiTranscriptHistory.tsx:87` `components/TaiTranscriptHistory.tsx:91` `components/ExportButton.tsx:111` `components/ExportButton.tsx:171`
- **Decision Lab › TIA's models › Turns** · Toggle (5): `components/insights/InsightsTurns.tsx:123` `components/insights/InsightsTurns.tsx:124` `components/insights/InsightsTurns.tsx:125` `components/insights/InsightsTurns.tsx:126` `components/ModelSawPanel.tsx:48`
- **Decision Lab › TIA's models › Turns** · other card-styled class `tai-transcript-sheet` (1): `components/TaiTranscriptHistory.tsx:80`
- **Decision Lab › TIA's models › Workbench** · Button primary (3): `components/insights/InsightsWorkbench.tsx:113` `components/insights/ApplePictureTrial.tsx:88` `components/insights/PictureCompare.tsx:63`
- **Decision Lab › TIA's models › Workbench** · Button secondary (2): `components/insights/InsightsWorkbench.tsx:114` `components/insights/InsightsWorkbench.tsx:130`
- **Decision Lab › TIA's models › Workbench** · Button quiet (5): `components/insights/InsightsWorkbench.tsx:115` `components/insights/ApplePictureTrial.tsx:75` `components/insights/ApplePictureTrial.tsx:89` `components/insights/PictureCompare.tsx:64` `components/insights/PictureCompare.tsx:65`
- **Decision Lab › TIA's models › Workbench** · Button variant computed (1): `components/insights/PictureCompare.tsx:17`
- **Decision Lab › TIA's models › Workbench** · Toggle (2): `components/insights/InsightsWorkbench.tsx:142` `components/insights/InsightsWorkbench.tsx:143`
- **(Test Lab frame, shared by all 8 tabs)** · raw <button> (1): `components/TestLabShell.tsx:34`
- **(Test Lab frame, shared by all 8 tabs)** · other card-styled class `pane-glass` (2): `components/TestLabShell.tsx:43` `components/TestLabShell.tsx:56`
- **(Decision Lab lens frame, shared by 6 tabs)** · raw <button> (1): `components/insights/TaiModelsLens.tsx:51`
- **(Usage rail beside Test Lab, separate from tabs)** · Button quiet (1): `components/TaiNativeRail.tsx:178`
- **(Usage rail beside Test Lab, separate from tabs)** · raw <button> (12): `components/TaiShortcutsPanel.tsx:44` `components/TaiShortcutsPanel.tsx:63` `components/TaiShortcutsPanel.tsx:63` `components/TaiShortcutsPanel.tsx:82` `components/TaiShortcutsPanel.tsx:83` `components/TaiShortcutsPanel.tsx:101` `components/TaiShortcutsPanel.tsx:109` `components/TaiShortcutsPanel.tsx:112` `components/TaiShortcutsPanel.tsx:113` `components/TaiShortcutsPanel.tsx:116` `components/TaiShortcutsPanel.tsx:117` `components/TaiReadinessCheck.tsx:25`
- **(Usage rail beside Test Lab, separate from tabs)** · raw <select> (2): `components/TaiShortcutsPanel.tsx:55` `components/TaiShortcutsPanel.tsx:59`
- **(Usage rail beside Test Lab, separate from tabs)** · <details> (2): `components/TaiSessionUsage.tsx:18` `components/TaiShortcutsPanel.tsx:97`
- **(Usage rail beside Test Lab, separate from tabs)** · <summary> (2): `components/TaiSessionUsage.tsx:18` `components/TaiShortcutsPanel.tsx:97`

### 1.6 Notes and things not established

- **Opaque white cards.** Zero literal white in any scanned TSX (the one `white` text hit, `TaiMinutes.tsx:12`, is a comment). The cards that are near-white are CSS-defined: `.ttune-card` (see column definition), `.ttune-head` (`68-tai-native.css:81`, `--bg-panel` .88), `.tai-activity-col` (`76-tai-workspaces.css:127`, solid `--bg2`), `.ncl-preview` (`68-tai-native.css:59`, solid `--bg2`), `.ttune-banner` (`:98`), `.ttune-status>div` (`:90`), `.ttune-count-grid>div` (`:129`), `.ttune-tag` (`:146`), `.ttune-questions li` (`:160`) (all solid `--bg2`), `.taui-scribe-pane` (`73-v6861-scribe-voice.css:21`, `--bg2` 92%) and `.taui-minutes-viewer` (`:61`, `--bg2` 95%). `--bg2` is `#f7f7f8` in light (`00-tokens.css:9`), so "opaque white" here means near-white, not `#fff`. Edit-mode-only classes (`.tai-workspace-customize`, `.tai-panel-arrange`) and `.taui-composer` (overridden to 48% by `66-v6842-r1.css:17`) are not counted. I did not render the pages; I did not check the dark-theme values. Not established whether a later CSS file overrides `.ttune-card` below 88% on a given page.
- **Other card-styled classes** (neither `Surface` nor the classes above): in the refs list as "other card-styled class". `pane-glass` (`TestLabShell.tsx:43,56`, `49-v680-test-lab.css:71` 40% `--bg2`, translucent), `toolcard` (`05-canvas-notes.css:271`, solid `--bg2`), `tai-vision-sheet`, `tai-folders-sheet`, `tai-transcript-sheet`, `tl-plan-sheet`, `radial-gallery-card` (`53-v682.css:168`, 60% `--bg2`), `taui-minutes-card` (`73-v6861-scribe-voice.css:44`, 50%), `ttune-diag-card`. Their fills were read only for those cited; the rest not read.
- **Inline `boxShadow`+`borderRadius` card** (the lint's other trigger): `ExportButton.tsx:167` (a fixed popover with solid `--bg2`), used by DL Turns (`InsightsTurns.tsx:168`) and Activity (`TaiTranscriptHistory.tsx:24`); not a card.
- **Scope choices.** Companion count covers `pages/TestLab.tsx`, `TestPlans`, `tai/TaiCompanion`, `tai/TaiConversation`, `tai/TaiImageDrop`, `LabComposer`, `RadialSendTo`, `TaiModelSettings`, `TaiSetupCard`, `TaiWorkingMode`, `TaiRetrievalApprovals`, `TaiThreadLine`, `TaiPersonalityPanel`, `TaiAlwaysOnPanel`, `TaiMinutes.tsx` lines 24-210, `TaiVisionEvidence.tsx` lines 59-68 and 78-198, and `TaiAppHost.tsx` lines 700-792. Mini TIA (`TaiDelivery`, `TaiSayingNow`) is app-wide and excluded. Not established which of Companion's 127 raw buttons render at once (stage vs docked, live vs idle). Capabilities uses `TaiVisionEvidence.tsx` lines 46-58 and 69-198 (the `diagnostics` branch). Activity uses `TaiTranscriptHistory`, `TaiActionsWorkspace`, `TaiActivityLedger`, `TaiJobs`, `TaiTriggerApprovals` (`TaiTriggersPanel.tsx:204-`), `HandsPilotLab`, `TaiMemoryPanel`, `TaiHandoverNote`, `TaiWorkspaceFrame`, `TaiAppHost.tsx:807-818`. `HubSheet` (`HubMissionControlUI.tsx`, 16 raw buttons) is imported by `TaiTranscriptHistory`/`TaiVisionEvidence` but only the sheet wrapper is used; its buttons are not counted. `TripPreparation.tsx` is included (rendered by `HandsPilotLab.tsx:135`, which `TaiActionsWorkspace.tsx:23` renders).
- **Usage rail** (`TaiSessionUsage`, `TaiShortcutsPanel`, `TaiReadinessReport`, `TaiRailStatus`, mounted by `TaiAppHost.tsx:731` into `usageRailEl`, `App.tsx:4737`) sits beside Test Lab for every tab; it is a separate row, not part of any tab's counts.
- DL Health also renders `AcceptancePanel`, `NativeAppsPanel`, `StallPanel` (`TaiNativeRail.tsx:23-152`), `TaiPerfPanel`, `SleepHealth`, `FeelsFast`, `WhatsRunning`; DL Turns includes `TaiTranscriptSheet` (`TaiTranscriptHistory.tsx:77-93`), `TelemetryData`, `ModelSawPanel`. No raw checkbox, raw select or details were found in the Decision Lab files scanned.


## 2. Routes and saved navigation

No URL hash, query string, `history.pushState`, `postMessage` or `window.location` is used for Test Lab, Decision Lab or Mini TIA. App.tsx has no `location.hash`/`URLSearchParams`/`pushState` (grepped App.tsx and main.tsx: only unrelated `history.find` matches). Navigation is in-memory module stores plus two storage keys plus one sessionStorage page key. "Host bridge" here is `src/utils/tai/hostBridge.ts` (plain mutable stores, hostBridge.ts:1-9), not a postMessage channel.

### 2a. Page ids (the app's route layer)

| id/key | kind | where defined | where read/written |
|---|---|---|---|
| `hub-test-lab` | page id (`Page` union) | App.tsx:307; label App.tsx:395; nav entry nav.ts:126 (group "Labs", label "Test Lab") | mount `KeepAlive show={page==='hub-test-lab'}` App.tsx:4735-4741; `WORKSPACE_FILL_PAGES` App.tsx:93; rail gate App.tsx:3411; rail spend slot App.tsx:5349; page ternary App.tsx:5611; `data-page` CSS 49-v680-test-lab.css:2,9, 76-tai-workspaces.css:172; `TaiAppHost route={page}` App.tsx:5686; `destinationFor` -> 'hub' via `startsWith('hub-')` globalNavigation.ts:41; subscription `navigateRef.current('hub-test-lab')` App.tsx:3396 |
| `hub-decision-lab` | page id | App.tsx:306; label App.tsx:394; nav entry nav.ts:125 | mount App.tsx:4742-4747; `WORKSPACE_FILL_PAGES` App.tsx:93; rail hidden App.tsx:3411; `subscribeLabView(() => navigate('hub-decision-lab'))` App.tsx:3393; `onOpenTestLabView` passes `requestTestLabView(view); navigate('hub-test-lab')` App.tsx:4746 |
| `locai-navigation-v1` | sessionStorage key, JSON `{page, space, welcome}` | read App.tsx:463 (`lastNavigation`, via `canonicalNavigation` globalNavigation.ts:62); written App.tsx:2176 | stores `page:'hub-test-lab'` / `'hub-decision-lab'` verbatim. `canonicalNavigation` remaps only `forge/comfy` pages and `compare-projects` (globalNavigation.ts:62-65); it has no entry for either lab. Used as a fixture key by tests/mounted-ui/app-root.tsx:240,310, scripts/diagnostics/tai-lifecycle.mjs:27, scripts/qualification/v687-desk-visual.mjs:238 |

### 2b. Test Lab (inside `hub-test-lab`)

| id/key | kind | where defined | where read/written |
|---|---|---|---|
| `tai-companion` | view id (the only `EXPERIMENTS` entry; name "TIA Companion") | experiments.ts:5-12 | initial `selected` default `EXPERIMENTS[0].id` TestLab.tsx:53; stage/selected facts TestLab.tsx:93,95; legacy panel TestLab.tsx:212; `resolveTestLabView` accepts it hostBridge.ts:30; tab list `TEST_LAB_TABS = [...EXPERIMENTS, ...TAI_SETTINGS_VIEWS]` TestLab.tsx:26 |
| `tai-today` | view id (area `today`) | hostBridge.ts:15 | requested by `openToday` TaiAppHost.tsx:386 |
| `tai-voice` | view id (area `voice`) | hostBridge.ts:16 | target of 3 retired ids (2c) |
| `tai-capabilities` | view id (area `capabilities`) | hostBridge.ts:17 | requested TaiAppHost.tsx:745, 805 |
| `tai-activity` | view id (area `activity`) | hostBridge.ts:18 | requested TaiAppHost.tsx:503, 506, 771 |
| `tai-allowed` | view id (area `allowed`) | hostBridge.ts:19 | no `requestView('tai-allowed')` call found by grep |
| `tai-native` | view id (area `native`) | hostBridge.ts:20 | `requestTestLabView('tai-native')` InsightsHealth.tsx:319 (the only cross-page "Open in Test Lab" caller found) |
| `tai-desk-lab` | view id (area `desk-lab`) | hostBridge.ts:22 | no request call found by grep |
| `test-lab:view:v1` | localStorage key, plain string id | hostBridge.ts:36 | read `loadTestLabView` hostBridge.ts:37 (passes through `resolveTestLabView`, so a retired id is mapped on load); written `saveTestLabView` hostBridge.ts:38, called by `useEffect` TestLab.tsx:73 and by `requestTestLabView` hostBridge.ts:44 |
| pending view (in-memory) | module var `pendingView` | hostBridge.ts:40 | set `requestTestLabView` hostBridge.ts:41-45 (notifies `testLabListeners` hostBridge.ts:46-47); taken by `takeRequestedTestLabView` hostBridge.ts:50, called TestLab.tsx:77 on becoming active |
| `facts.requestView` | callback in `TaiTestLabFacts` | hostBridge.ts:69; set TestLab.tsx:88-92, 95 | invoked by TaiAppHost.tsx:386,503,506,745,771,805; switches the selected tab without changing the page |
| `experiment.changed` | event (`TestLabEvent`) | events.ts:17 | emitted TestLab.tsx:78,91,232 |
| `test-lab:experiments:v1` | IndexedDB key (`idbGetStrict`/`idbAtomicUpdate`), JSON of `ExperimentRecord[]` | experiments.ts:29 | read experiments.ts:61; written experiments.ts:98-100. Holds records for `tai-companion` plus legacy ids `radial-send-to`, `universal-composer` (LEGACY_EXPERIMENTS experiments.ts:14-17, KNOWN_IDS :19). `mergedInto`/`retiredIn` on those two are read nowhere outside experiments.ts (grep): they are not a redirect |
| `[data-tl-experiment=<id>]`, `data-tl-view=<id>` | DOM attributes on the tab buttons and `<main>` | TestLabShell.tsx:35, 57 | styling `76-tai-workspaces.css:5`; `useTaiDock.ts:233` queries `.test-lab [data-tl-scroll]` |

Tabs are rendered by `LocalSurfaceHeader surface="test-lab"` (TestLabShell.tsx:32-38) into the page header row; `[data-page-header-nav="test-lab"]` is queried by TestLabGreeting.tsx:11.

### 2c. Existing redirect maps (every entry)

`hostBridge.ts` `RETIRED_VIEWS` (hostBridge.ts:27), applied by `resolveTestLabView` (hostBridge.ts:28-32). 3 entries:

| from | to |
|---|---|
| `tai-tuning` | `tai-voice` |
| `tai-personality` | `tai-voice` |
| `tai-appearance` | `tai-voice` |

Non-map redirect in the same file: `isRetiredDiagnostics(id)` = `id === 'tai-diagnostics'` (hostBridge.ts:49); `requestTestLabView` sends it to `requestLabView(id)` instead of Test Lab (hostBridge.ts:42). Unknown ids resolve to `null` and the caller keeps its default (hostBridge.ts:25 comment, :31).

`insights/labNav.ts` `resolveLabLink` (labNav.ts:31-41), input lower-cased (:33). 13 input strings, 4 distinct targets plus 1 passthrough rule:

| input (lower-case) | -> lens / tab | line |
|---|---|---|
| `tai-diagnostics` | tai / health | labNav.ts:34 |
| `diagnostics` | tai / health | labNav.ts:34 |
| `health` | tai / health | labNav.ts:34 |
| `routing` | tai / routing | labNav.ts:35 |
| `apple probe` | tai / workbench | labNav.ts:36 |
| `apple-probe` | tai / workbench | labNav.ts:36 |
| `benchmarks` | tai / workbench | labNav.ts:36 |
| `workbench` | tai / workbench | labNav.ts:36 |
| any `TaiTab` id (`overview`,`health`,`skills`,`routing`,`turns`,`workbench`) | tai / that tab | labNav.ts:37 via `isTab` :17 |
| `governor` | governor / overview | labNav.ts:38 |
| anything else or empty | `null` (no navigation) | labNav.ts:32,39 |

### 2d. Decision Lab, "TIA's models" lens

| id/key | kind | where defined | where read/written |
|---|---|---|---|
| `tai` (lens; label "TIA's models") | lens id (`Lens`) | labNav.ts:8,14; `LENSES` labNav.ts:15; default `DEFAULT = {lens:'tai', tab:'overview'}` labNav.ts:19 | `Segmented` DecisionLab.tsx:1129; renders `TaiModelsLens` DecisionLab.tsx:1132 |
| `governor` (lens) | lens id | labNav.ts:8,15 | DecisionLab.tsx:1130-1131 |
| `overview`,`health`,`skills`,`routing`,`turns`,`workbench` | tab ids (`TaiTab`, `TAI_TABS`) | labNav.ts:9-13 | `TaiModelsLens` TaiModelsLens.tsx:9,22,39,50 (`data-ins-tab`) |
| `locai:decision-lab:view:v1` | localStorage key, JSON `{lens, tab, governorTab?}` (model/prompt are not saved) | labNav.ts:19 (`KEY`) | read `loadLabView` labNav.ts:20-26 (bad `tab` falls back to `overview`); written `saveLabView` labNav.ts:27-29, called by `requestLabView` labNav.ts:50 and `change()` DecisionLab.tsx:1128 |
| pending lab view (in-memory) | module var `pending`; `requestLabView`, `takePendingLabView`, `subscribeLabView` | labNav.ts:46-55 | `requestLabView('overview')` TaiAppHost.tsx:505 (`openModelHealth`, the only caller outside hostBridge); hostBridge.ts:42 (for `tai-diagnostics`); consumed DecisionLab.tsx:1125,1127; App navigates App.tsx:3393 |
| `governorTab` | string, Governor lens sub-tab (opaque mode id) | labNav.ts:23,27 | DecisionLab.tsx:1131 (`initialMode`, `onMode`) |
| `onOpenTestLabView` | prop (Decision Lab -> App) | DecisionLab.tsx:116,1123 | declared in 2 places, passed App.tsx:4746; `grep -rn onOpenTestLabView src` returns 3 lines, none is a call inside Decision Lab, so it is wired but has no caller |

### 2e. Mini TIA's expand (`TaiCompanion.tsx`, `mode === 'expanded'`)

| id/key | kind | where defined | where read/written |
|---|---|---|---|
| `'expanded'` | value of `TaiMode = 'full' \| 'expanded' \| 'minimized' \| 'closed'` | TaiCompanion.tsx:41 | set by the Expand button `data-tai-action="expand"` TaiCompanion.tsx:641 and by `restore` when no stage is selected TaiCompanion.tsx:610; overlay rendered `mode==='expanded'` TaiCompanion.tsx:834-835 (`.tai-overlay`, `aria-label="TIA expanded"`); host moved to `overlayRef` TaiCompanion.tsx:486; Escape returns to `full` (if Test Lab stage is selected) or `minimized` TaiCompanion.tsx:586-592; desk-presence minimise/restore remembers it TaiCompanion.tsx:374-375; text TaiCompanion.tsx:799 |
| `session.mode` | in-memory module var (not storage), initial `'full'`, "session-scoped presentation memory" | TaiCompanion.tsx:44-45 | read `useState<TaiMode>(session.mode)` TaiCompanion.tsx:241; written `setMode` TaiCompanion.tsx:370; reset `__resetTaiSessionForTests` :61. Lost on page reload; there is no localStorage/sessionStorage key for the mode |
| Open-composer event `locai:tai-open-composer` | window event | deliveryBus.ts:32-33 (`OPEN_MINI_COMPOSER`) | listened TaiCompanion.tsx:323; dispatched by `requestMiniComposer` from TaiDelivery.tsx:236 |
| `setMiniConversationOpen` | in-memory bus flag | deliveryBus.ts:29 | TaiMiniConversation.tsx:21,23; TaiDelivery.tsx:236 |

No route id, URL, or saved key names the expanded state. Other TIA preference keys exist (`locai:tai:*`, `locai.tai.*`, `locai:test-lab:tai:behavior:v1`; list by grep in `src/utils/tai/**`, imported by `browserTaiPrefs` prefsStore.ts:39-48), but none of those I read stores a view, tab or mode; I did not open every one (`src/utils/tai/*` has ~35 such keys). Not established: whether any of them encodes a tab (grep found none named view/mode/tab/dock/expand).

Other mentions found that are text only, not routes: acceptance.ts, qwenConductor.ts, capabilities/resolve.ts and Releases.tsx refer to "Test Lab -> Native capabilities" and "Decision Lab > TAI's models > Health" as prose. TIA slash commands do not target either lab: `COMMANDS` is built from `GLOBAL_DESTINATIONS` minus forge/comfy (commands.ts:27-35), and `navigateLabPlan` calls only `destination`/`provider`/`workspace` (navigation.ts:16-50). The router regex `locai-help` mentions "decision lab"/"test lab" as intent words (router.ts:86).


## 3. Duplicates D1–D12

Paths under `src/`. "UI label" is the text as written in code. "Planner" = the planner's count; "Found" = what I counted at this commit. "Same store" means both places read and write the same preference.

| D | Planner | Found | Still exists | Note |
|---|---|---|---|---|
| D1 folders she may search | x3 | 2 editors of one setting; 3 if the Shelf is counted | yes | count differs (see below) |
| D2 quiet hours | x2 | 2 | yes | matches; two different stores |
| D3 trigger approvals | x2 | 2 (one component mounted twice) | yes | matches |
| D4 Hub jobs live and ended | not given | 2 (one component mounted twice) | yes | |
| D5 Hub job limits | x2 | 2 rows, on 1 page | yes | count matches only if the two dollar rows are the "2"; only one place found |
| D6 private cloud control, status, quota | x4 | 5 places (7 mount sites) | yes | count differs |
| D7 model tests in Native capabilities | not given | 4 button sites in 3 blocks | yes | |
| D8 desk and vision permissions | x4 | 6 places | yes | count differs |
| D9 What TIA can do vs may do without asking | not given | 4 overlapping rows | yes | |
| D10 spend | x6 | 7 places that show or set spend/cost/limits | partly | count differs; planner's six not identifiable |
| D11 working mode | card + chips | 2 (card row + segmented) | yes | matches |
| D12 Conversations list | not given | 2 headings in one panel + 1 link + 1 other list | yes | |

### D1 Folders she may search (planner x3)

Found two editors for the same setting (Find files, consent id `spotlight`, folder scopes held by LocAI's consent ledger), plus a third, different folder list (the Shelf).
1. **What TIA can do** (Test Lab › tai-capabilities › Discover): button `Change folders` (`components/TaiCapabilitiesView.tsx:92`, `data-tai-folders-change`); sheet with `aria-label` "Folders TIA may search" (`TaiCapabilitiesView.tsx:100,102`), text area one folder per line, buttons Save/Cancel (`:104,:106`). The same sheet is reused for "The folder TIA may save into" (`saveFolder`, `:83,:100-102`), a separate setting.
2. **Native capabilities**: `SettingRow label="Folders TIA may search" help="One per line."` with a `TextArea` (`components/NativeCapabilitiesLab.tsx:108-110`), buttons "Keep on until I turn it off" / "Turn on for today" (`:112-113`); the card also shows "N folder(s) chosen" (`:121`).
3. **Shelf** (inside What TIA can do, the Shelf view, `TaiCapabilitiesWorkspace.tsx:10`): "Shelf" `SurfaceHead` "Folders of your own documents that TIA can read and cite..." (`components/TaiShelfPanel.tsx:40`) and "Add a folder" (`:47`). It is a different store and purpose (documents read and cited, not file-name search), so I count it as related, not the same setting.
Count: 2 for the Find-files folders (planner 3); 3 only if the Shelf is included. Not established: whether the planner's third was the Shelf or a place I could not find (a grep for `Folders TIA`, `folders she`, `search roots`, `searchable folders` over `src/` returned only items 1 and 2).

### D2 Quiet hours (planner x2): found 2
1. **What TIA may do without asking**: `Quiet hours` toggle (`components/TaiAllowed.tsx:86-87`), plus `From and until` time fields "Quiet from" / "Quiet until" (`:88-90`); store `standingPrefsSave({ quietHours })` (`:59`, `utils/tai/standing/client.ts:17`).
2. **What TIA can do › Automations** (per automation editor): `Not during my quiet time` toggle (`components/TaiTriggersPanel.tsx:173`) and `Quiet time` with "Quiet from" / "Quiet until" fields (`:174`); store is the automation's own `quietHours` (`TaiTriggersPanel.tsx:38`, `utils/tai/triggers/client.ts:10`).
Different stores (global speak-up preference vs per automation).

### D3 Trigger approvals (planner x2): found 2
One component `TaiTriggerApprovals` (`components/TaiTriggersPanel.tsx:204`, heading "Waiting for your approval" `:215`, button "Approve and run" `:218`), mounted:
1. in What TIA can do › Automations, the selected automation's detail: `TaiTriggersPanel.tsx:119` (filtered by `triggerId`);
2. in TIA Activity › Actions & inspector › "Activity history": `components/TaiActionsWorkspace.tsx:20` (all triggers, no filter).
`TaiTriggerSaid` ("Said by your automations", `TaiTriggersPanel.tsx:125`) is a different list.

### D4 Hub jobs live and ended: found 2 mount sites of one component
`TaiJobs` (`components/TaiJobs.tsx:47`), `SurfaceHead title="What TIA is working on"` (`:51`):
1. Today: `<TaiJobs />` (`components/TaiToday.tsx:91`): only jobs still open (`onToday`, `TaiJobs.tsx:45`: drops Hub rows that ended, Ty-cancelled, "Got it", quietly ended).
2. TIA Activity › Actions & inspector: `<TaiJobs history />` (`components/TaiActionsWorkspace.tsx:20`; comment `:18`): every job, including the ones Today dropped.
Related, not a list: the dock count `TaiJobsBadge` (`TaiJobs.tsx:97`) and the doing line `TaiDoingLine` (`TaiAppHost.tsx:736-737`).

### D5 Hub job limits (planner x2): found 2 rows, one page
On What TIA may do without asking: `Hub jobs: limit per job` (`components/TaiAllowed.tsx:79-80`, field aria-label "Hub jobs: dollars per job") and `Hub jobs: limit per day` (`:81-82`), one store (`utils/tai/controls/limits.ts:13,26`). No second place in TIA's pages sets these two limits (grep `perJobUsd|perDayUsd` over `src/` only hits `TaiAllowed.tsx` and `limits.ts`). Related but different setting, in the Hub, not TIA's pages: `Job ceiling $` in the Hub job settings sheet (`components/HubJobSettings.tsx:122`). If the planner's "x2" means two places, only one found.

### D6 The private cloud's control, status and quota (planner x4): found 5 places, 7 mount sites
- **Control (the Deep brain choice)**: `Deep brain` `Select` (`components/TaiModelSettings.tsx:100-102`, shown for the `qwen-apple` card, `:46`) in the Companion's model settings.
- **Control pointer**: "Apple’s private cloud" row on What TIA may do without asking, a read-only chip "Deep brain · Private cloud/Qwen" (`TaiAllowed.tsx:67-68`); "Apple’s private cloud" field label + pointer text in the Companion's model settings for the other local cards (`components/TaiCloudLanes.tsx:47-48`, mounted `TaiModelSettings.tsx:51`).
- **Control (global)**: `Zero-egress` toggle (blocks Apple Cloud among others) in What TIA can do (`components/TaiCapabilitiesView.tsx:160-162`).
- **Status**: `Apple's private cloud (fm serve)` card with state line, route line, `Restart fm serve` (`components/NativeCapabilitiesLab.tsx:28-33`, `PccServeCard` `:21`, shown in the "Model & integration tests" block `:141`); `PrivateCloudToday` ("Private cloud today: …", `components/PrivateCloudToday.tsx:11`) mounted at `NativeCapabilitiesLab.tsx:31` and `components/insights/InsightsHealth.tsx:294`.
- **Quota**: `PccQuotaLine` ("Apple's private cloud: checking how much is left…", `components/PccQuotaLine.tsx:10`) mounted 4 times: `TaiCloudLanes.tsx:49`, `TaiModelSettings.tsx:103`, `components/RoutingLab.tsx:76` (Decision Lab › Routing "The rule in force"), `InsightsHealth.tsx:293` (Decision Lab › Health "Apple Intelligence" card, `:291-292`).
Places (distinct surfaces): Companion model settings (Deep brain + quota, one panel), Allowed (pointer), Native (status), DL Health (quota + status), DL Routing (quota) = 5; with Capabilities' Zero-egress, 6. `PccQuotaLine` alone is x4 mounts; `PrivateCloudToday` x2. The planner's 4 matches the 4 `PccQuotaLine` mounts; the "control, status, quota" spread is wider.
Also exists, not a duplicate display: `Check-up · Private cloud` button in DL Skills (`InsightsSkills.tsx:76-79`).

### D7 Model tests left in Native capabilities: found
On Native capabilities (`components/NativeCapabilitiesLab.tsx`):
- Per-sense `Run smoke` (`:123`, `SMOKES` `:38-41`: vision-text, screen-capture, language, calendar-read, calendar-create, spotlight = 6 senses) and `Run micro-bench` (`:124`, `MICRO_BENCHES` at `utils/tai/senses/microbench.ts:25`: vision-text, language, spotlight, calendar-read, apple-model = 5 benches; 4 per-sense + 1 below).
- Block "Model & integration tests" (title `:139`, heading `:140`) holding: `PccServeCard` (`:141`, see D6), `Apple model` micro-bench card with `Run micro-bench` (`:143-146`), `Compose test` card with fields "Question" / "Image" and `Run compose test` (`:148-153`).
- Camera note "The camera smoke runs from Test Lab → Acceptance (Mac loop C)." (`:127`).
Button sites: 4 (`:123`, `:124`, `:144`, `:151`). Model tests that live elsewhere: DL Workbench (`insights/InsightsWorkbench.tsx`), DL Skills check-up (`InsightsSkills.tsx:76-79`), DL Health "Speed pass" (`InsightsHealth.tsx:266`, `TaiPerfPanel`), Companion's "Preview as" / "Play tunnel" graphics previews (`tai/TaiCompanion.tsx:722`).

### D8 Desk and vision permissions (planner x4): found 6 places
1. **What TIA may do without asking** › `Looking at the desk` (toggle, label constant `DESK_SEE_LABEL` = "Let TIA see the desk while the Desk Lab is on", `utils/tai/senses/deskSense.ts:36`) (`components/TaiAllowed.tsx:69-70`).
2. **Desk Lab** › the same switch, same label (`components/DeskLab.tsx:419`, `deskSeeAllowed` `:220`). Same store as 1.
3. **What TIA can do** › capability rows "Look at your screen or camera" (`sense.look`, `utils/tai/capabilities/declared.ts:150`) and "Look at your desk" (`sense.desk.look`, `:156`) rendered by `TaiCapabilitiesView` (`:84-115`). Not established: the exact control each row shows.
4. **Native capabilities** › sense cards "Text in images", "Screen capture", "Camera source" (`utils/tai/senses/capabilities.ts:9-11`) with "macOS permission" and "Your go-ahead" lines (`NativeCapabilitiesLab.tsx:96-97`), `Turn off` / `Keep this on` / `Turn on for today` (`:103-117`).
5. **Native capabilities** › `Where TIA looks` with `Desk look camera`, `Camera for other looks`, `Display` (`components/LookSourcesSettings.tsx:45,48,51,54`, mounted `NativeCapabilitiesLab.tsx:137`).
6. **What TIA can do** › `Vision Preferences` card (`components/TaiVisionEvidence.tsx:47-50`: "Save look images with the conversation" switch, `PreferredSourcesSummary` `:69`) and `Vision Diagnostics` (`:52`).
Also: the one-time look confirmation `Confirm TIA look` (`components/TaiLookConsent.tsx:13`, Companion), the `Selected-window inspection` panel (`NativeCapabilitiesLab.tsx:139`, `components/HandsWindowInspection.tsx`).
Count: 6 places (planner 4); items 1+2 are one preference in two places.

### D9 "What TIA can do" against "What TIA may do without asking"
Both are Test Lab tabs (`hostBridge.ts:17,19`). Rows of "may do without asking" (`components/TaiAllowed.tsx`): Apple’s private cloud `:67`, Looking at the desk `:69`, Seeing running apps `:71`, Reading your calendar `:73`, Reading your reminders `:75`, Counting your new email `:77`, Hub jobs: limit per job `:79`, per day `:81`, Speaking up `:84`, Quiet hours `:86`, From and until `:88`, Idle work `:92`. Overlap with What TIA can do:
- Reminders: Allowed `:75-76` toggle (`reading('reminders-read')`) and What TIA can do `Read your reminders` toggle (`components/TaiReadersPanel.tsx:75-77`).
- Calendar: Allowed `:73-74` toggle and What TIA can do capability row "Read your calendar" (`declared.ts:108`, rendered by `TaiCapabilitiesView`; `calendar-read` is not in `TOP_LIST_LEDGERS`, `TaiCapabilityRow.tsx:21`, so it is in the lower list) and the Native capabilities calendar card.
- Mail: Allowed `:77-78` shows On/Off and a `Choose accounts` button that opens What TIA can do (`onOpenReaders`, `TaiAppHost.tsx:805`); account choice lives at `TaiReadersPanel.tsx:84`.
- Desk: Allowed `:69` and capability row "Look at your desk" (`declared.ts:156`).
Allowed-only (no row found in What TIA can do): Seeing running apps, Speaking up, Idle work, Hub job limits. Stated purpose of Allowed: "each bound to the setting that already exists (never a copy of it)" (`TaiAllowed.tsx:1-5`). Count: 4 overlapping rows.

### D10 Spend (planner x6): found 7 places that show or set spend, cost or limits
1. Companion › "TIA session usage" (`components/TaiSessionUsage.tsx:12`): mounted in the usage rail (`TaiAppHost.tsx:731`) and, when no rail, in the fold "Session usage & diagnostics" (`tai/TaiConversation.tsx:412`, `TaiAppHost.tsx:769`). Two mount sites.
2. Companion › model card cost and rate lines, "Rate source" / "Pricing source" folds (`TaiConversation.tsx:350,372`), "Google advisory target" `$` field (`:361`), "Session limit" (`:341`), countdown "approved limit" (`:298-300`).
3. What TIA may do without asking › Hub job dollar limits (`TaiAllowed.tsx:79-82`, D5).
4. What TIA can do › per-capability cost text (`$0`, `$0 to LocAI · daily limit applies`, `Billed`, `Cost unknown`, `components/TaiCapabilityRow.tsx:39`) and effect word "Spends" (`:36`).
5. TIA Activity › Actions › Effect filter value "spend" (`components/TaiActivityLedger.tsx:131`) and "Global Ledger receipts" / "No model cost" line (`:120`).
6. What TIA can do › Automations › "Permissions & execution" text "No microphone, screen, camera or spending" (`TaiTriggersPanel.tsx:99`).
7. Decision Lab › Turns › "Usage receipt for this request" (`components/ModelSawPanel.tsx:41`).
Not established: which six the planner meant. The Hub's own spend controls (`HubJobSettings.tsx:122`) are outside TIA's pages.

### D11 Working mode (card plus chips): found 2
1. Card: `CapabilityCard label="How TIA is set up"` with row `Working mode` (`components/TaiSetupCard.tsx:54`, card `:59-66`; text from `workingModeLine` `:39`).
2. Chips: `SettingRow label="Working mode"` with shared `Segmented` (fill, 4 columns, label "Working mode"), choices Auto, Conversation, Review sources, Planning, Inspection, Execution, Verification (`components/TaiWorkingMode.tsx:32-34`, `utils/tai/workingMode.ts:3-8`).
Both are rendered one after the other in the Companion's "TIA · intelligence & session" panel (`tai/TaiCompanion.tsx:932`: `{setup}{workingMode}`), passed from `TaiAppHost.tsx:744-745`. Same store (`loadWorkingMode`).

### D12 The Conversations list
1. TIA Activity › Conversations panel: heading `Conversations` (`components/TaiAppHost.tsx:809`, with "What you and TIA said, kept in this browser under your retention settings...") wrapping `TaiTranscriptHistory`, which renders its own heading `Conversations` and "N retained locally" (`components/TaiTranscriptHistory.tsx:26`). Two headings for one list.
2. Companion: pill link "Conversations and history · TIA Activity" (`TaiAppHost.tsx:771`, shown via `historyPanel`, `tai/TaiConversation.tsx:331`). A link, not a list.
3. Decision Lab › Turns opens a conversation sheet, `TaiTranscriptSheet` (`insights/InsightsTurns.tsx:167`), the same sheet component used by Activity (`TaiTranscriptHistory.tsx:34`), with the turns table (`InsightsTurns.tsx:136`).
4. Outside TIA: Projects has a `Conversations` list (`components/ProjectPanels.tsx:173`), not TIA's.


## 4. Provider Account pages

Mechanism common to all: each page is a `WidgetBoard` (WidgetBoard.tsx:117) with a `storageKey`; render order = `layout.order` (WidgetBoard.tsx:210), which is the saved per-browser order first, then any new ids in declared order (`reconcileWidgetLayout` WidgetBoard.tsx:104-114). Grid: 12 columns >=1500px, 8 at 1100-1499px, 1 below (WidgetBoard.tsx:65-71), `gridAutoFlow:'dense'` (WidgetBoard.tsx:208), so visual order can differ from declared order when spans differ. Orders below are the declared (default) order. "Folded" means a `<details>` (`AccountDiagnostics` AccountSection.tsx:16-18). The shared four widgets come from `providerOperatorWidgets` (ProviderOperatorWidgets.tsx:31-33): `billing-reconciliation` (span 6), `connection-readiness` (6), `provider-models-pricing` (6), then `provider-diagnostics` (6) for every provider except `anthropic`.

Shared widget content: Billing & reconciliation = owner-entered console snapshots vs provider-API funds (ProviderFinance.tsx:11-19); Connection & readiness = ProviderOperatorWidgets.tsx:14-19 (credential saved flag, Manage connection link, per-environment execution readiness); Models/capabilities/pricing = :20-25; Catalog diagnostics = :26-30 (the raw-catalog list is inside a folded `AccountDiagnostics`, :29).

Page ids: xAI `account` (`AccountPage`, App.tsx:5156), `gpt-account` (:4528), `gemini-account` (:4549), `claude-account` (:5008), `kimi-account` (:5029), `deepseek-account`/`zai-account`/`alibaba-account` (one `ProviderAccountPage` loop, App.tsx:4902-4912). ACCOUNTS set globalNavigation.ts:33-34.

Spine: (1) Connection & readiness · (2) Models, capabilities, pricing · (3) Spend · (4) Work log · (5) the provider's own section · (6) Diagnostics and API console, folded.

### xAI — `src/pages/Account.tsx`, board `locai-acct-layout-xai-v2` (Account.tsx:299-300), 9 widgets

| # | widget id (title) | span | file:line | spine slot |
|---|---|---|---|---|
| 1 | `billing-reconciliation` Billing & reconciliation | 6 | ProviderOperatorWidgets.tsx:32 | none by name; nearest (3) |
| 2 | `connection-readiness` | 6 | :32 | (1) |
| 3 | `provider-models-pricing` | 6 | :32 | (2) |
| 4 | `provider-diagnostics` Catalog diagnostics (folded inside) | 6 | :32 | (6) partly |
| 5 | `api-console` | 12 | Account.tsx:303 | (6); not folded (AccountSection, ApiConsole.tsx:26) |
| 6 | `provider-balance` Available prepaid credit | 6 | Account.tsx:304 | none by name; nearest (3) |
| 7 | `provider-spend` Provider spend | 6 | Account.tsx:305 | (3) |
| 8 | `team` Team management (key, credit, monthly limit, usage chart, invoice preview, API keys, accessible models/endpoints folded: Account.tsx:306-478; sub-sections at ~345,346,369,377,400,451) | 6 | Account.tsx:306-478 | (5) |
| 9 | `work-log` | 6 | Account.tsx:479-481 | (4) |
| - | `extraWidgets` spread | - | Account.tsx:486 | App passes none (no `extraWidgets` in App.tsx) |

### GPT / OpenAI — `src/pages/GptAccount.tsx`, board `locai-acct-layout-gpt-v2` (:86-87), 9 widgets

| # | widget id | span | file:line | spine slot |
|---|---|---|---|---|
| 1-4 | billing-reconciliation, connection-readiness, provider-models-pricing, provider-diagnostics | 6 each | GptAccount.tsx:89 -> ProviderOperatorWidgets.tsx:32 | none by name / (1) / (2) / (6) |
| 5 | `provider-balance` Available balance (unsupported: "Balance is not exposed by the supported API") | 6 | :90 | none by name; nearest (3) |
| 6 | `spend-ledger` Spend | 6 | :98-110 | (3) |
| 7 | `tokenizer` Tokenizer (local o200k token counter, estimate controls; `TokenizerCard` :27-71) | 6 | :111 | (5) |
| 8 | `api-console` | 12 | :114-115 | (6); not folded |
| 9 | `work-log` | 6 | :116-118 | (4) |

### Gemini — `src/pages/GeminiAccount.tsx`, board `locai-acct-layout-gemini-v2` (:31), 9 widgets

| # | widget id | span | file:line | spine slot |
|---|---|---|---|---|
| 1-4 | operator four | 6 each | :33 -> ProviderOperatorWidgets.tsx:32 | as above |
| 5 | `gemini-live-profiles` TAI Live · Free / Paid accounts | 12 | :34 (`GeminiLiveProfileManager`) | (5) |
| 6 | `spend-ledger` Provider spend | 6 | :35 | (3) |
| 7 | `provider-balance` Available balance | 6 | :36 | none by name; nearest (3) |
| 8 | `api-console` | 12 | :41-42 | (6); not folded |
| 9 | `work-log` | 6 | :43-45 | (4) |

### Kimi — `src/pages/KimiAccount.tsx`, board `locai-acct-layout-kimi-v2` (:13), 8 widgets

| # | widget id | span | file:line | spine slot |
|---|---|---|---|---|
| 1-4 | operator four | 6 each | :14 -> ProviderOperatorWidgets.tsx:32 | as above |
| 5 | `provider-balance` Balance / Billing (live `fetchKimiBalance`, :10-12) | 6 | :15 | none by name; nearest (3) |
| 6 | `spend-ledger` Provider spend | 6 | :16 | (3) |
| 7 | `api-console` | 12 | :17 | (6); not folded |
| 8 | `work-log` titled "Activity / Request Trace" | 6 | :18 | (4) |

Kimi has no widget for spine slot (5) (nothing of its own; the balance is the closest provider-specific item).

### Anthropic — `src/pages/ClaudeAccount.tsx`, board `locai-acct-layout-claude-v2` (:33), 8 widgets

`providerOperatorWidgets('anthropic', ...)` omits `provider-diagnostics` (ProviderOperatorWidgets.tsx:32 ternary), so the page adds its own copy.

| # | widget id | span | file:line | spine slot |
|---|---|---|---|---|
| 1-3 | billing-reconciliation, connection-readiness, provider-models-pricing | 6 each | :35 -> ProviderOperatorWidgets.tsx:32 | none by name / (1) / (2) |
| 4 | `provider-balance` Available balance (unsupported) | 6 | :36 | none by name; nearest (3) |
| 5 | `spend-ledger` Provider spend | 6 | :38 | (3) |
| 6 | `provider-diagnostics` Catalog diagnostics (`AccountSection` with `catalogProblem` / model count, :39) | 6 | :39 | (6) |
| 7 | `api-console` | 12 | :40-41 | (6); not folded |
| 8 | `work-log` | 6 | :42-44 | (4) |

No slot (5) widget.

### DeepSeek, Z.ai (GLM), Alibaba (Qwen) — `src/pages/ProviderAccount.tsx`, board `locai-acct-layout-${provider}-v1` (:105)

One component for all three. Above the board: a header `<h2>{spaceLabel} Account</h2>` with a `money(spend)` "recorded" count from the ledger (ProviderAccount.tsx:94-103). Widgets, declared order:

| # | widget id | span | file:line | spine slot |
|---|---|---|---|---|
| 1 | `billing-reconciliation` | 6 | :106 | none by name; nearest (3) |
| 2 | `regional-profiles` (Alibaba only; `AlibabaProfileManager`) | 12 | :107 | (5) |
| 3 | `connection-readiness` (status, settings, Alibaba resolution list, last validation) | 6 | :108-144 | (1) |
| 4 | `provider-spend` Provider spend (ledger total, plain number, no session/all-time split) | 6 | :145-151 | (3) |
| 5 | `connection-diagnostics` Connection Diagnostics (folded `AccountDiagnostics`) | 12 | :152-170 | (6), folded |
| 6 | `models-and-pricing` Models / capabilities / pricing | 12 | :171-183 | (2) |
| 7 | `provider-balance` Balance / Billing (not for Alibaba; DeepSeek live `DeepSeekBalance`, Z.ai unsupported) | 6 | :184 | none by name; nearest (3) |
| 8 | `api-console` | 12 | :185 | (6); not folded |
| 9 | `work-log` titled "Activity / Request Trace" | 6 | :186 | (4) |

These pages do not use `providerOperatorWidgets`; they carry their own copies of readiness, models, diagnostics. No `catalog diagnostics` widget (`ProviderCatalogDiagnostics` not used here).

### Cross-page summary (facts)

- Widgets that fit no spine slot by name: `billing-reconciliation` (all 8 pages, ProviderFinance.tsx:19) and `provider-balance` (all pages except Alibaba: xAI :304, GPT :90, Gemini :36, Kimi :15, Claude :36, DeepSeek/Z.ai ProviderAccount.tsx:184). Both are funds/money views; nearest slot is (3) Spend. Also `tokenizer` (GPT) and `gemini-live-profiles` (Gemini), `team` (xAI), `regional-profiles` (Alibaba) are slot (5) candidates (provider's own).
- Slot (5) absent: Kimi, Anthropic, DeepSeek, Z.ai.
- Slot (4) present on all 8 (title "Work log" on xAI/GPT/Gemini/Claude; "Activity / Request Trace" on Kimi and ProviderAccount pages).
- Slot (6) folded: only the raw-catalog list inside Catalog diagnostics (ProviderOperatorWidgets.tsx:29), and ProviderAccount's `connection-diagnostics` (:152). `api-console` is never folded on any page (`ApiConsole` uses `AccountSection`, ApiConsole.tsx:26-41).
- Slot (3): split into several widgets on every page (`spend-ledger`/`provider-spend` + `provider-balance` + `billing-reconciliation`); xAI passes `allTime={[]}` (Account.tsx:305), others pass session and all-time chips (GPT :98-110).
- Same board per provider is user-reorderable and persisted (`locai-acct-layout-<id>-v2`; `-v1` for the three ProviderAccount providers), so the declared order above is not guaranteed to be the order a given browser shows (WidgetBoard.tsx:82-90,104-114,149).
- Other account pages found that are not provider pages: `HubAccount.tsx` (Squad, `hub-account`), `ProjectsAccount.tsx`, `CompareAccount.tsx`, `Account.tsx` is xAI. Not inventoried widget by widget.


## 5. The big stage's scrolling

"Big stage" = Test Lab with `tai-companion` selected, TIA in mode `full`: `TestLab.tsx` sets `immersive={stageMode || tuningView}` (TestLab.tsx:225) so `TestLabShell` renders `<main class="tl-workspace tl-stage-host" data-tl-scroll data-tl-view="tai-companion">` (TestLabShell.tsx:54-60). TIA's `TaiStage` `<section class="tai-panel" data-taui>` is portaled into `[data-tai-stage-slot]` (a `display:contents` div, TestLab.tsx:287-288) inside that `<main>` (TaiCompanion.tsx:821-824, 936).

**Scroll owner: `main.tl-workspace.tl-stage-host[data-tl-scroll]`.** `.test-lab .tl-workspace[data-tl-scroll]{overflow-y:auto;overflow-x:hidden;scrollbar-gutter:stable;...}` (76-tai-workspaces.css:4; the comment at :2-3 says "the pane is now the one scroll owner"). It beats `.tl-stage-host{overflow:hidden}` (58-v6832.css:28) on specificity. Other overflow:auto elements inside the panel (not the page-level owner): `.taui-rail{overflow:auto}` (58-v6832.css:30), `.taui-conversation{max-height:45vh;overflow:auto}` (58-v6832.css:33), `.tai-streamer` (62-v684-tai-context.css:47).

**Height chain, outermost first** (page `hub-test-lab`, `data-workspace="fill"` set at App.tsx:3681 because of App.tsx:93):

| # | element | rule | file:line |
|---|---|---|---|
| 1 | `html, body, #root` | `height:100%` | 00-tokens.css:85 |
| 2 | `.app-shell` (App.tsx:3637) | `display:grid; grid-template-rows:52px 1fr; height:100vh; overflow:hidden` (rows restated `var(--topbar-h,52px) 1fr` 19-v642.css:53). **Bounded: 100vh** | 01-base.css:3,23-26 |
| 3 | `main.main-content` (App.tsx:3987) | base `overflow-y:auto; display:flex; flex-direction:column; min-height:0; padding:28px 32px 48px` (01-base.css:165-175); for fill pages `display:flex; flex-direction:column; min-height:0; overflow:hidden; padding-bottom:0` (53-v682.css:50); also 49-v680-test-lab.css:2-8. **Bounded** (grid row 2, `min-height:0`) | as listed |
| 3a | `StudioPageHeader` (sibling inside main, App.tsx:3997) | `> :not([data-page-mount]) {flex:none}` | 53-v682.css:51 |
| 4 | `div[data-page-mount="hub-test-lab"]` (KeepAlive `fill`) | inline `display:flex; flex-direction:column; flex:1; minHeight:0; minWidth:0; width:100%` (CrashGuard.tsx:164-171); CSS `flex:1 1 0; min-height:0; display:flex; flex-direction:column; overflow:hidden` when `aria-hidden="false"` (53-v682.css:52; also 49-v680-test-lab.css:9-12). **Bounded** | |
| 5 | `Suspense`/`CrashGuard` | render children directly, no wrapper (CrashGuard.tsx:58) | |
| 6 | `section.test-lab[data-workspace-root][data-workspace-scroll]` (TestLabShell.tsx:31) | base `flex:1; min-height:0; height:100%; overflow:auto; padding:18px 22px 28px` (49-v680-test-lab.css:13-20); `[data-workspace-root]{flex:1 1 0; min-height:0; height:auto; max-height:100%}` (53-v682.css:53); `[data-workspace-scroll]{overflow-y:auto}` (53-v682.css:54); then for the immersive pane `display:flex; flex-direction:column; overflow:hidden; padding:8px 16px 12px; min-height:0` (76-tai-workspaces.css:172, specificity higher than 53). Net `overflow:hidden`. **Bounded** | |
| 7 | `div.tl-layout.tl-immersive` | `display:grid; flex:1; min-height:0; grid-template-columns:minmax(0,1fr); grid-template-rows:minmax(0,1fr); align-items:stretch` (76-tai-workspaces.css:173; same again under `min-width:1181px and min-height:640px` 58-v6832.css:26-27). **Bounded** | |
| 8 | `main.tl-workspace.tl-stage-host[data-tl-scroll]` | grid item in a `minmax(0,1fr)` row; `padding:0; border:0` (57-v6831.css:6); `overflow-y:auto` (76-tai-workspaces.css:4). **Bounded: this is the scroll owner** | |
| 9 | `section.tai-panel[data-taui]` | `height:100%; min-height:0; grid-template-columns:minmax(180px,230px) minmax(0,1fr) minmax(220px,280px)` only at `min-width:1181px and min-height:640px` (58-v6832.css:25,29); **floor:** `.test-lab .tl-workspace[data-tl-scroll][data-tl-view="tai-companion"]>.tai-panel{min-height:560px}` (76-tai-workspaces.css:5), higher specificity than 58:29's `min-height:0`. At `max-width:1180px` or `max-height:639px`: `.tai-panel[data-taui]{height:auto}` (58-v6832.css:51-52). At `max-width:1000px`: `.taui-center{min-height:640px}` (71-v6852-void.css:133) | |

**Where the chain breaks.** By static reading of every rule above, no ancestor of the scroll owner lacks a bounded height: each of rows 1-8 has a definite height, and `main.tl-workspace` is bounded by the `minmax(0,1fr)` grid row (76-tai-workspaces.css:173). The first element without a bounded height is a descendant: `.tai-panel` (row 9), because (a) it carries a hard floor of `min-height:560px` (76-tai-workspaces.css:5) that beats the `min-height:0` of the bounded layout (58-v6832.css:29), and (b) in the narrow/short regime (`max-width:1180px`, `max-height:639px`) it is `height:auto` (58-v6832.css:52) with `.taui-center` at 640px minimum at `max-width:1000px` (71-v6852-void.css:133). When the available height of `main.tl-workspace` is below the panel's floor/auto height, the content overflows and the `overflow-y:auto` on row 8 scrolls. Available height of row 8 = 100vh - 52px topbar - main-content top padding (28px declared at 01-base.css:169, not confirmed it survives later studio overrides) - page-header height - 8px/12px `.test-lab` padding (76-tai-workspaces.css:172).

Not established: the numeric viewport height at which scrolling starts (page-header height not measured), and whether the U6 report was in the bounded regime or the narrow regime. I did not run a browser (Chrome exists at /usr/bin/google-chrome, no Playwright) and did not run the app; this is a static CSS-cascade trace only. U6 itself is one line in the closeout (docs/build-contract/v6.8.8.2/CLOSEOUT.md:153, PLAN.md:202: "the stage scrolls ... noted for the next build, not fixed") with no cause recorded.

Also: `useTaiDock.ts:233` measures `.test-lab [data-tl-scroll]` when placing the Mini.


## 6. Dead code and its blast radius

Base: `main` 7ada15d6. Paths relative to repo root. `App.tsx` = `src/App.tsx`.

### 6.0 Facts that frame all four

- `uiMode` is a constant: `const uiMode: 'studio' | 'ty' = 'studio';` (App.tsx:1991). Comment says Ty Mode retired in v4.2 (App.tsx:1985-1990).
- `xaiWelcomeVisible` is a constant: `const xaiWelcomeVisible = false;` (App.tsx:3419).
- `showWelcome` (separate legacy flag) is still live state: `useState(true)` (App.tsx:1983); set at 1751, 1953, 2673, 2899, 2921, 2931, 2939, 3072.
- Forge: `SPACES.forge.retired: true` (src/spaces.ts:316-318). `canonicalNavigation` rewrites any saved `forge`/`comfy` space or `forge-*`/`comfy-*` page to `retired-local` in hub (src/globalNavigation.ts:63), applied to `sessionStorage['locai-navigation-v1']` (App.tsx:463). `navigate()` does the same for `forge-*`/`comfy-*` (App.tsx:2885). The `retired-local` page renders "Forge / unComfy are retired" (App.tsx:4734).
- `runSpaceTransition` calls `setPage(...)` directly (App.tsx:1749-1750), not `navigate()`, so it does not pass the redirect at 2885. Whether any UI path still reaches `runSpaceTransition('forge', ...)`: not established (I did not trace every caller; `handleSendToForgeI2I`/`Inpaint` at App.tsx:3144-3145 do call it and are passed to Gallery at App.tsx:5072; the test at tests/mounted-ui/v6834-gallery-production.tsx:56 asserts no Forge i2i / inpaint button renders).

### 6.1 Forge

**Defining files (lines):** src/utils/forge.ts 700; src/pages/ForgeImage.tsx 492; src/components/ForgeSettings.tsx 483; src/pages/ForgeBackend.tsx 230; src/pages/ForgeSeedLab.tsx 135. Total 2,040.

**First ring (importers of the five files), all in App.tsx only:**

| Imported | Import line |
|---|---|
| ForgeImagePage | App.tsx:157 |
| ForgeBackendPage | App.tsx:176 |
| ForgeSettings | App.tsx:177 |
| utils/forge (pingForge, fetchCatalog, refreshCatalog, parseLoras, fetchModules, getActiveModules, DEFAULT_FORGE_STATE, EMPTY_CATALOG, inferArch, ARCH_DEFAULTS, forgeStateFromInfotext, types ForgeUIState, ForgeCatalog) | App.tsx:178-182 |
| ForgeSeedLabPage | App.tsx:201 |

No other file in src/, tests/ or scripts/ imports any of the five (grep of `from '...forge'`, `ForgeSettings`, `ForgeBackend`, `ForgeImage`, `ForgeSeedLab`; zero hits outside App.tsx and the Forge files themselves, which import each other: ForgeImage.tsx:13-17, ForgeSeedLab.tsx:4, ForgeBackend.tsx:4, ForgeSettings.tsx:2-4).

**App.tsx references (162 lines match /forge/i; grouped):**

| What | Lines |
|---|---|
| `Page` union members `forge-seedlab`, `forge-txt2img`, `forge-img2img`, `forge-inpaint`, `forge-backend` | 314, 322-325 |
| page-label / rail-tab tables | 400, 408-411 |
| state: forgeConnected/Checking/Refreshing/Catalog/Modules/State/Prompt/Negative, probedRef, patchForge, checkForge, refreshForge, setForgePromptSmart | 819-902 |
| GPU lock with unComfy: `activeLocal`, `claimLocal`, `localLockedOut`, `releaseAndClaim` (`/forge/sdapi/v1/unload-checkpoint`) | 1666-1692 |
| switchSpace / runSpaceTransition arms | 1758-1760, 1849-1850, 1954 |
| history "Recreate" routing | 2864-2874, 3000-3029 |
| `navigate` redirect to retired-local | 2885 |
| send-to handlers | 3144-3145 |
| `gpuHolder`, offline map, prompt routing | 3200-3201, 3370-3372, 3456-3460 |
| prompt-shelf Forge/Comfy handling | 3532-3616 |
| top bar lock text | 3711-3712 |
| mounts: ForgeImagePage x3 (txt2img, img2img, inpaint), ForgeSeedLabPage, ForgeBackendPage | 4303-4341, 4430-4439 |
| unComfy page props that mention Forge (`forgeBusy`, `onOpenForge`, `forgeConnected`, `onUnloadForge`) | 4383-4384, 4426-4427 |
| shared Backend wrapper (`comfy-backend` or `forge-backend`) | 4388-4393 |
| rail settings panel `<ForgeSettings>` | 5431-5443 |

**Other src files naming Forge (match counts, case-insensitive, excluding Forge files, App.tsx, Releases.tsx):** spaces.ts 17, styles/01-base.css 15, TaiMemoryPanel.tsx 11, promptScope.ts 9, comfy.ts 9, ComfyImage.tsx 9, ComfyBackend.tsx 8, nav.ts 8, objectIntents.ts 7, Gallery.tsx 7, objectDesk.ts 6, memory/client.ts 5, then 4 or fewer in ~70 more files (full list: `grep -rIniE forge src`). Many are the word in prose/comment (e.g. "forget" is not counted separately here; the 4-or-fewer files were not each classified).
Structural ones: spaces.ts:25 (`SpaceId` includes 'forge'), :95-101 (tint), :316-327 (the retired entry); nav.ts:236-244 (forge nav list), :296, :343 (`forge-backend` in acceptsPrompt exclusion list); globalNavigation.ts:3, 42, 63; historyRouting.ts:8, 24, 34; promptScope.ts:126-129, 157, 204-206; StudioTopBar.tsx:69, 97, 119, 132; StudioSidebar.tsx:48, 185; WelcomeLauncher.tsx:9, 44, 80 (references only; not touched); types.ts:14-16 (`LOCAL_PROMPT_MODE`), :79, :464; LaunchBackendButton.tsx:10, 14 (`which: 'comfy' | 'forge'`); SeedLab.tsx:9; seedLab.ts:126-129 (`forgeAxes`); surface/tier.ts:32, surface/renderer.ts:35 (comments).

**Stored keys / settings / routes / server:**
- localStorage `grok-studio-forge-root` (forge.ts:205, `FORGE_ROOT_KEY`); `grok-studio-forge-presets` (forge.ts:607, 622, 652).
- localStorage `grok-studio-active-local` (comfy.ts:268 `ACTIVE_LOCAL_KEY`; read/written App.tsx:1675, 1679): stores 'comfy' | 'forge'. Shared with unComfy.
- Dev proxy `/forge` to Forge (vite.config.ts:144-146); fetch base `FORGE_BASE = '/forge'` (forge.ts:13); `proxyPrefix="/forge"` (ForgeBackend.tsx:226).
- Launcher routes: `/launch/forge` (scripts/dev-local.mjs:1145-1150), `startForge()` (:306), status `forge:` field (:929), AUTOSTART/LOCAL_BACKEND forge (:68, 295, 1168), port 7860 (:62).
- History records carry `provider: 'forge'` (App.tsx:2869, 3000; historyRouting.ts:24); saved prompt modes `forge-txt2img` etc. are normalised to `local-image` (types.ts:14-17; App.tsx:3537).

**CSS only Forge uses:** 01-base.css:855 (`[data-space="forge"] .gallery-card:hover`), :902 and :907 (`.space-tab[data-tab="forge"]`), :965-976 (`[data-space="forge"]` accent block, `.topbar` border, `canvas` touch-action); 09-backdrop.css:133 (`.app-shell[data-space="forge"]`); 13-welcome.css:200-203 (`[data-wl-hover="forge"]`). The Forge page files use no `forge-` class names (grep `forge-[a-z]` in src/styles returns only the attribute selectors above). Whether components used by the Forge pages (MaskCanvas, ApiConsole, ResultPanel, SourcePanel, ReferencePicker, GptTips, LoadingOverlay, CollectionSlot, PromptDrawerChip, imported at ForgeImage.tsx:2-12, ForgeBackend.tsx:1-3) are used elsewhere: not established (not each checked).

**Tests / scripts touching Forge:**
- tests/mounted-ui/about-locai.tsx:41-44: asserts `SPACES.forge.retired === true`, `canonicalNavigation({space:'forge',page:'forge-txt2img'})` is `{space:'hub',page:'retired-local'}`, and `existsSync('src/pages/ForgeImage.tsx')` and `ComfyImage.tsx` (line 44). This test fails if ForgeImage.tsx is deleted.
- tests/mounted-ui/v6834-gallery-production.tsx:56: no "Forge i2i / Forge inpaint" buttons render.
- tests/storage-integrity/v6863-launcher-boundary.ts:77, 105: `/launch/forge` returns 403 for non-owner (server route, not UI).
- scripts/probe/insights.test.mjs:115: stubbed status `{ comfy: false, forge: false, ... }`.
- scripts/design-rules-allowlist.json:9, 44: `src/components/ForgeSettings.tsx` listed (counts 4 and 9).
- No test imports forge.ts, ForgeImage, ForgeBackend, ForgeSeedLab or ForgeSettings.

**What breaks if removed (first ring):** App.tsx fails to compile at imports 157, 176, 177, 178-182, 201 and every use in the table above (the `Page` union members, state at 819-902, mounts at 4303-4341 and 4430-4439, rail panel 5431-5443, handlers 3144-3145). tests/mounted-ui/about-locai.tsx:44 fails on `existsSync`. Shared with unComfy (would need splitting, not deleting): `ACTIVE_LOCAL_KEY`/`claimLocal`/`localLockedOut`/`releaseAndClaim` (App.tsx:1666-1692), `gpuHolder` (3200) passed to StudioTopBar (3699) and WelcomeLauncher (4028), `LaunchBackendButton` `which` prop (ComfyBackend and ForgeBackend), ComfyImage.tsx:48-50, 362-371 (`forgeBusy`, `onOpenForge`), ComfyBackend.tsx:18-19, 145-155 (`forgeConnected`, `onUnloadForge`), shared `SeedLab` component and `seedLab.ts` (`forgeAxes` is Forge-only at :129), `LOCAL_PROMPT_MODE` (types.ts:14-17), the shared backend wrapper (App.tsx:4388-4393), and `retired-local` page (App.tsx:4734). unComfy itself: nothing listed for deletion.

### 6.2 The 'ty' chrome (`uiMode`)

**Definition:** App.tsx:1985-1991 (one line; no file).
**Reads of `uiMode` (18 lines in src, App.tsx unless noted):** 1985, 1991 (def), 3471, 3511, 3514, 3515, 3633, 3644 (`data-ui={uiMode}`), 3674, 3684, 3974 (comment), 3996, 4004, 4022, 5342, 5344, 5619 (comment); Releases.tsx:1820 (release-note text).
Branches that can only run when `uiMode !== 'studio'` (dead):
- 3471 else arm: `(showWelcome && activeSpace === 'xai') || page === 'gpt-home' || ...`
- 3511-3515 `scopeFilter`/`scopeLabelFor`/`scopeControls` fallbacks
- 3633 `shelf: uiMode === 'studio' ? promptShelf : null` (null arm)
- 3674 last `return showRail ? 'on' : 'off'`
- 4004 `{uiMode !== 'studio' && isConversationSurface(page) && <div className="studio-pagehead">...}`
- 5342/5344 `studio={...}` prop to `StudioRailHost`, and `hide={uiMode === 'studio' && ...}`
**The 'ty' value:** appears only in the type at App.tsx:1991 and the comment at 1985. No stored key, route or setting carries it (no localStorage/sessionStorage read of a ui mode; grep `uiMode` in tests/ and scripts/: 0 hits). `data-ui="ty"` appears in no CSS (all 16 distinct selector files use `data-ui="studio"`: 03-studio-chrome.css 31 lines, 29-v662.css 16, 12-nav.css 15, 04-contrast-depth.css 6, 43-v672.css 3, 10-surface.css 2, 25-v648.css 1, 36-v6661.css 1).
**Components with a `studio` prop / "Ty Mode" comments:** `StudioRailHost` takes `studio: boolean` (src/components/StudioRail.tsx:164-165; comment :158-167); comments only at SettingsRail.tsx:138, PromptLibrary.tsx:20, PromptDrawer.tsx:22, 95, nav.ts:10, App.tsx:213, 03-studio-chrome.css:4, 267, 282.
**Tests:** none reference `uiMode` or `data-ui`, except scripts/qualification/fixtures/v6863-test-lab-acceptance.tsx:64 (a fixture shell that sets `data-ui` on its own `.app-shell`; value not read beyond the match).
**CSS that only 'ty' uses:** none found; `data-ui="studio"` rules are the live ones.
**What breaks if removed:** the dead arms above (compiler-visible via the `'ty'` literal type), `StudioRailHost`'s `studio` prop (StudioRail.tsx:164-165 default behaviour), and the fixture at scripts/qualification/fixtures/v6863-test-lab-acceptance.tsx:64 only if it relies on the attribute name. Shared with unComfy: no.

### 6.3 xAI Welcome overlay (`xaiWelcomeVisible`)

**Defining:** the flag, App.tsx:3419 (`= false`); the overlay mount, App.tsx:5100-5105 (`{xaiWelcomeVisible && <div className="home-overlay"><HomePage .../></div>}`); component `HomePage` in src/pages/Home.tsx (275 lines; exports at its top-level; imports `idb`, `types`: Home.tsx:1-4).
**References:** App.tsx:81 (import HomePage), 2766 (`handleManualExport`), 2811 (`triggerImportHistory`), 2918-2926 (`navigateFromHome`, used only by the overlay), 2931 (`goHome` sets `setShowWelcome(true)` for xAI), 3419, 3666 (comment), 3672 (`|| (xaiWelcomeVisible && activeSpace === 'xai')` in the `onHome` data-rail guard), 3987 (`welcome-active` className), 5100-5102. `Releases.tsx` mentions (release-note text). `showWelcome`/`setShowWelcome` (1983 and eight setters) feed only `onWelcome` else-arm (3471) and `goHome`; they do not control the overlay while `xaiWelcomeVisible` is `false`.
**Stored keys:** none by the overlay. `Home.tsx` reads IndexedDB `thumb:` keys (Home.tsx:72, 76, 94 via `idbKeys`/`idbGet`).
**CSS only the overlay uses:** 01-base.css:751-765 (`.home-overlay`, `.home-overlay.fading`), :771-773 (`.main-content.welcome-active .floating-command-bar`), 02-system-v34.css:230-232 (`.main-content.welcome-active .chat-composer-shell`), 01-base.css:777-~860 (`.hero-orb`, `@keyframes orbBreathe`, `.hero-wordmark`, `@keyframes wordmarkSheen`, `.hero-greeting`, `@keyframes greetIn`; used only by Home.tsx:166-172), `.welcome-card` (01-base.css:819-822; no TSX uses the class; `welcome-card` in App.tsx:497 and useStorage.ts:175 is comment text), `.collage-tile` and `@keyframes tileIn` (01-base.css:861-865; used by Home.tsx:154 and GptHome.tsx:121, so shared with the GPT home page).
**Tests:** none (no test file names `HomePage`, `home-overlay`, `welcome-active` or `xaiWelcomeVisible`; tests/mounted-ui/about-locai.tsx:7 tests `WelcomeLauncher`, which is out of scope and not touched).
**What breaks if removed:** App.tsx:81, 2918-2926 (navigateFromHome), 3419, 3672, 3987, 5100-5105; `.collage-tile` CSS must stay while GptHome exists. `handleManualExport`/`triggerImportHistory` are also used elsewhere (App.tsx:3904, 5055, 4523-4524, 4544-4545), so they stay.

### 6.4 GPT, Gemini, Kimi `-home` pages

| Page | File (lines) | Export | Mount in App.tsx | Import |
|---|---|---|---|---|
| gpt-home | src/pages/GptHome.tsx (179) | `GptHomePage` (:40) | 4520-4525+ (`KeepAlive`, props onImportHistory/onExport) | 183 |
| gemini-home | src/pages/GeminiHome.tsx (182) | `GeminiHome` (:35) | 4538-4545+ | 146 |
| kimi-home | src/pages/KimiHome.tsx (226) | `KimiHome` (:72) | 5025-5026 (`apiKey={kimiKey}`, `onNavigate` sets `setKimiChatInput`) | 205 |

**Other references to the three route names:**
- `Page` union: App.tsx:275 (kimi-home), 320 (gpt-home), 332 (gemini-home); label table 364, 406, 418.
- `onWelcome` else-arm: App.tsx:3471; `onHome` rail guard: App.tsx:3653.
- src/spaces.ts: `home: 'gpt-home'` :140, `'gemini-home'` :160, `'kimi-home'` :180 (consumed by `goHome`, App.tsx:2929; spaces.ts:10 comment).
- src/nav.ts: nav items "Welcome" at :77 (gpt), :92 (gemini), :139 (kimi); `acceptsPrompt` exclusion :343-344.
- src/globalNavigation.ts:27 (`INTERACT` set includes all three).
- scripts/design-rules-allowlist.json:108-109 (`GeminiHome.tsx: 1`, `GptHome.tsx: 1`).
- Stored: these route names can sit in `sessionStorage['locai-navigation-v1']` (App.tsx:463; canonicalNavigation does not rewrite them).
**Stored keys by the pages:** GptHome/GeminiHome read IndexedDB `meta:` and `thumb:<id>` (GptHome.tsx:58, 63, 75; GeminiHome.tsx:49, 54, 70). KimiHome calls `loadProjects('kimi')` (KimiHome.tsx:79) and `fetchKimiBalance` (:105); no storage key of its own.
**CSS only they use:** none found; the pages use inline styles (21, 21, 29 `style=` occurrences) plus shared classes `btn`, `card`, `card-title`, and `collage-tile` (GptHome.tsx:121; shared with Home.tsx).
**Tests:** none reference `gpt-home`, `gemini-home`, `kimi-home`, `GptHome`, `GeminiHome` or `KimiHome` (grep of tests/ and scripts/: 0 hits).
**What breaks if removed (first ring):** App.tsx imports 146, 183, 205 and mounts; three `Page` union members and label entries; spaces.ts `home` values (would make `goHome` fall to `setShowWelcome(true)`, App.tsx:2931); three nav.ts "Welcome" items; globalNavigation.ts:27; a stored `gpt-home`/`gemini-home`/`kimi-home` page in sessionStorage would have no mount. `WelcomeLauncher` references: none of these three pages (not touched).

---


## 7. The top-bar spend chip

**Render site.** `div.total-spend` inside `div.topbar-right` in `<header className="topbar">` (App.tsx:3769-3770; header closes :3938). It is outside `StudioTopBar` (that component receives no spend props; `grep -i spend StudioTopBar.tsx` returned nothing) and is rendered in both chrome modes (`uiMode` is the constant `'studio'`, App.tsx:1991). The figure is "Session: <strong>…" at App.tsx:3877-3894. Branches:
- compare/roundtable: a row of per-provider chips (App.tsx:3838-3876) built from `sessionSpend`, `gptSessionSpend`, `geminiSessionSpend`, and keyed `kimi/claude/deepseek/zai/alibaba` session spends.
- otherwise: `formatCost(activeSpace === 'gpt' ? gptSessionSpend : 'gemini' ? geminiSessionSpend : 'kimi' ? kimiSessionSpend : 'claude' ? claudeSessionSpend : 'deepseek' ? deepseekSessionSpend : 'zai' ? zaiSessionSpend : 'alibaba' ? alibabaSessionSpend : sessionSpend)` (App.tsx:3885-3893). `activeSpace === 'hub'` (also `projects`, `xai`, forge, comfy) falls to the final `sessionSpend`.
- Reset button `↺` zeros the matching counter (App.tsx:3811-3826; hub falls to `resetSpend()` at :3826).
- `sessionSpend` is xAI's counter: `useHistory()` returns `sessionSpend, addSpend, resetSpend` (App.tsx:609; useStorage.ts:487-493, "clears only on page reload"); it is fed by `onSpend` (App.tsx:2259-2268) via `addSpend(amount)`.
- A separate per-space table (the rail's `studioSpend`, App.tsx:3255-3296) returns `money(0)` for hub (App.tsx:3294 fallback `[{label: spaceConfig(activeSpace).label, value: money(0)}]`); the Hub rail already overrides it with `HubRailSpend` (App.tsx:5349).

**What the Hub does with spend today (why the chip shows the wrong number).** The Hub's per-provider spend bumps the provider session counters, not a Hub counter: `deps.onSpend(role.provider, delta)` (hub.ts:3437) -> `hubEngine.onSpend` (App.tsx:2634-2654), a table `{xai: onSpend, gpt: addGptSpend, gemini: addGeminiSpend, kimi: addKimiSpend, anthropic: addClaudeSpend}` called with `{ledger:false}` (App.tsx:2652). deepseek/zai/alibaba have no entry there (App.tsx:2641-2651 comment). So in the Hub space the chip reads the xAI counter, which contains Hub xAI roles plus any other xAI spend, and omits Hub spend on other providers.

**Where Hub job spend is recorded (per job; there is no per-session Hub total).**
1. Spend broker/wallet: durable per-job wallet id `hub:<jobId>:job`. `economicSnapshot(ref)` returns `settledKnownUsd`, `activeReservationUsd`, `unresolvedCount`, `requests[]` (durableBudget.ts:111-122, type :38-50); `subscribeBudgets` (durableBudget.ts:79). Admission/settlement is in `src/utils/inferenceBroker.ts` (`BudgetRef` :22, `budgetSnapshot` :125, `settleInferenceResponse` :420).
2. Projection onto the job: hub.ts:1546-1559 sets `job.totalUsd = economy.settledKnownUsd`, `job.spendByRole`, `task.spendUsd`; `HubJob.totalUsd` declared hub.ts:706, init hub.ts:1485; `totalUsd` is in `HISTORY_WRITABLE` hub.ts:1667. Job store: `getJobs()` hub.ts:1646, `subscribeJobs()` hub.ts:1647, hook `useJobs` (used in HubGlobalLedger.tsx:2, hub.ts:1693).
3. Ledger rows: `recordLedger({space:'hub', provider, model, usd, jobId, roleId, taskId, ...})` at hub.ts:3440 and `projectLedgerReceipt({... space:'hub' ...})` at hub.ts:1552; `LedgerRow` (ledger.ts:15-58) has `space`, `jobId`, `roleId`, `taskId`, `at`, `usd`, billing; no session id field (grep of ledger.ts for sessionId found none). Store API: `getLedger()` ledger.ts:105, `subscribeLedger()` ledger.ts:101, `sumLedger(filter)` ledger.ts:196, ring size 4000 (`RING` ledger.ts:93), loaded by `ensureLedgerLoaded` ledger.ts:107 (hot tail of earlier runs, so rows are not limited to this app run).
4. Truth/label helpers: `jobSpendTruth(job)` -> `{knownUsd, unresolved, receipts, kind}` (hubSpendTruth.ts, uses `economicSnapshot` first), `spendTruthLabel(truth)` (hubSpendTruth.ts, near line 60).

**Existing Hub-side reader to mirror.** `HubRailSpend` (HubRailSpend.tsx:12-33) shows one job's settled amount: `useSyncExternalStore(subscribeOpenHubJob, getOpenHubJob)` + `useSyncExternalStore(subscribeJobs, getJobs)` -> `spendTruthLabel(jobSpendTruth(job))`. The open job id store is `hubOpenJob.ts` (`setOpenHubJob`/`getOpenHubJob`/`subscribeOpenHubJob`, hubOpenJob.ts:8-18), written by HubWorkspace.tsx:486-487 (`openForRail`; `setOpenHubJob(null)` on unmount). It is mounted only in the settings rail (App.tsx:5349) when `activeSpace==='hub'` and not on `hub-test-lab`.

**What the chip would need to read (facts, not a recommendation).** The chip's branch at App.tsx:3877-3893 is a plain ternary over React state in `App()`; it has no Hub case and no subscription to the Hub stores. Available sources, each with its subscribe function: (a) `getOpenHubJob()`+`getJobs()` for the open job (`subscribeOpenHubJob`, `subscribeJobs`), as `HubRailSpend` does; (b) `getJobs()` summed over `job.totalUsd` for all jobs (all-time per job, not per app session); (c) `getLedger()` filtered `space==='hub'` and `at >=` an app-start time (`subscribeLedger`), because rows carry no session id and no app-start timestamp constant was found (grep for SESSION_START/appStartedAt/bootAt found no app-level one). Not established: which of (a)-(c) is "the Hub's spend for the session"; no existing per-app-session Hub accumulator exists in the code I read.

Related (carried item): CLOSEOUT.md:156 "The Hub top-bar spend chip falls through to xAI's sessionSpend".


## 8. Habits' route to the prompts

### 8.1 `learnedNow()`

- Defined: src/utils/tai/telemetry/client.ts:113, `export const learnedNow = () => lastLearned;`. `lastLearned` initial `{ lessons: null, fit: null }` (client.ts:110); set only in `routingRulesForRouter` (client.ts:111: `getJson('rules?changes=0').then(r => { lastLearned = { lessons: r?.lessons ?? null, fit: r?.fit ?? null }; return r; })`) and `setLearnedForTests` (client.ts:114). Type: `RoutingRules.lessons?: { rev; text }`, `fit?: { minScore: number | null }` (client.ts:105-106).
- Every read (3 call sites, 2 files, plus the import):

| Site | What it reads |
|---|---|
| src/utils/tai/router/router.ts:70 | `learnedNow().lessons?.text ?? null` into `decisionRequest(...)` for Apple's typed routing decision |
| src/utils/tai/router/router.ts:171 | `learnedNow().lessons?.rev ?? 0` recorded as `lessonsRev` on the decision record |
| src/utils/tai/memory/withMemory.ts:104 | `learnedNow().fit?.minScore ?? null` into `fitHits(...)` for recall |

- Imports: router.ts:13, withMemory.ts:19. No read in persona.ts, qwenPrompt.ts, qwenResponder.ts, appleBrain.ts, cloudPrompt.ts, deepSeat.ts or hybridBrain.ts (grep `learnedNow|lessons` over src/utils/tai/brains, persona.ts, qwenResponder.ts: 0 hits).

### 8.2 The sleep pass's lessons slice and recall fit: where they reach

Server side (scripts/):
- `routerExtras()` (scripts/tai-store/sleep.mjs:665): `{ lessons: { rev: l.rev, text: lessonsSlice(l.lessons).text }, fit: { minScore: st.fit?.minScore ?? null } }`.
- Wired into the telemetry store: scripts/locai-tai-services.mjs:181 (`routerExtras: () => sleep?.routerExtras?.() ?? {}`); the telemetry store spreads it into `rules()` output (scripts/tai-store/telemetry.mjs:363-366); default `routerExtras = () => ({})` (telemetry.mjs:80).
- `lessonsSlice(lessons, cap = LESSONS_CAP_CHARS)` (scripts/tai-store/sleepLearn.mjs:244-253): header `"Learned from Ty's own turns (examples, not rules):"`; proven lessons first, then newest; a lesson whose line would exceed the cap is skipped; empty string when none kept. Line form: `Example: "<text>" → field: value, ...` (sleepLearn.mjs:242).
- Constants (sleepLearn.mjs:17-30): `FIT = { minUsed: 10, quantile: 0.25, floor: 0.2, ceiling: 0.6 }`; `LESSONS_CAP_CHARS = 600`; `LESSON_TEXT_CHARS = 140`; `LESSONS_PER_NIGHT = 3`; `WATCH_TURNS = 25`; `WATCH_MIN_TURNS = 15`; `WATCH_BASE_DAYS = 7`. `minScore` = quantile 0.25 of used-memory scores clamped to [0.2, 0.6], null when fewer than 10 used (sleepLearn.mjs:58).

Client side:
- Router: `decisionRequest(deskFact, hub, lessons, exchange)` builds `base = (deskFact ? deskRouterInstructions(deskFact) : ROUTER_INSTRUCTIONS) + (lessons ? "\n" + lessons : "")` (router.ts:54-56); the hub wrapper `hubRouterInstructions(base, hub.fact)` goes around it when `hub` is set (router.ts:58). The result is the `instructions` of Apple's typed decision (`appleDecide`, router.ts:67-72; deadline 8000 ms, router.ts:70). Lessons are appended after the router instructions; the only cap is the server's 600 chars.
- Recall: `fitHits(hits, minScore)` (withMemory.ts:37-40): returns all hits when `minScore` is null or not finite; else keeps `h.memory.source === 'tai-verified' || h.score >= minScore`. Applied in `recallFor` after the calendar-action filter (withMemory.ts:104); result `fit: { minScore, dropped }` (withMemory.ts:117; typed withMemory.ts:32-33, sessionProtocol.ts:426-427).
- Refresh timing: `learnedNow()` holds what the router's last rules read returned (`routingRulesForRouter`, router.ts:157 default `getRules`). Recall uses that same cached value; there is no separate fetch for recall.

### 8.3 Deep seat's instructions (persona.ts, qwenResponder.ts)

The deep seat is Qwen (local) or Apple's private cloud (fm serve) through the same `createQwenResponder` (`transport: 'qwen-local' | 'pcc'`, qwenResponder.ts:179-181, 193); PCC uses `PCC_DEEP_MANIFEST` (brains/manifests.ts:42; `persona: 'full'` inherited from 'apple-cloud', manifests.ts:18). Qwen manifest persona is `'full'`.

**System message** = `qwenSystemLayers` (src/utils/tai/qwenPrompt.ts:18-23) = `personaFor(brain, behaviorText, fixed capability facts, handoverNote)` (persona.ts:171-172) = `renderPersona('full', ...)` (persona.ts:150-168). Order for 'full' (persona.ts:157-163):

| # | Layer | Part | Source | Cap today |
|---|---|---|---|---|
| 1 | FIXED | identity | `TAI_PERSONA.identity` (persona.ts, `part('identity')`; locked) | none (fixed text) |
| 2 | FIXED | truthfulness (+ `NO_MARKUP_LINE` unless residency `on-device-launcher`) | persona.ts:160, 118 | none |
| 3 | FIXED | conversation | `part('conversation')` | none |
| 4 | FIXED | brain facts + capability facts (fixed only; `lc.unavailable` is turn text) | `brainFacts` (persona.ts:87-115), `splitCapabilityFacts` (:134-136) | none |
| 5 | FIXED | boundaries | `TAI_REQUIRED_BOUNDARIES` (behaviorContract.ts:14) | none |
| 6 | SLOW | personality (owner-editable) | `part('personality')` | `PERSONA_PART_LIMIT = 1200` (persona.ts:74, applied :80) |
| 7 | SLOW | `"Ty's style:\n" + overlay` | `behaviorSnapshot(...)` (behaviorContract.ts:10-14) | `TAI_BEHAVIOR_LIMIT = 4000` (behaviorContract.ts:1); full overlay (no compact cut) |
| 8 | SLOW | handover note (`HANDOVER_HEADER` + note) | `handoverNote` | Qwen form `QWEN_NOTE_CHARS = 350*4 = 1400` (handoverNote.ts:41, `renderNote` :155) |

FIXED and SLOW are joined by blank lines (persona.ts:165-167). Prompt-layer bounds asserted by test: fixed layer 3,000 characters, fixed+slow 3,400 (tests/live-session/v6874-prompt-layers.ts:30, `FIXED_BOUND = 3000, FIXED_SLOW_BOUND = 3400`); source comments quote the same (persona.ts, `truthfulness` comment). Spoken style is not in the 'full' persona (only 'compact' and 'realtime-voice' carry it, persona.ts:162-163).

**Per-turn message (the final user message)** built at qwenResponder.ts:429-430:
`[trailing interrupted note, turn note, memory (context.memory.full.text), host data] joined by "\n\n"` then `"\n\n" + "Ty asks: " + words` (`QWEN_OWNER_LABEL`, :143).
Turn note = `qwenTurnNote` (qwenResponder.ts:167-171): header `QWEN_TURN_NOTE_HEADER` (persona.ts:130), then parts in order (empty omitted): working guidance (not for 'conversation'), `now`, turn capability facts (`lc.unavailable` + `context.capabilities`), look instruction, host read, `CONTINUED_TURN_LINE`, `spoken` (`spokenStyleLine()`, persona.ts:117; 1200-char part cap), `ABOUT_TY_TURN_LINE`, `QWEN_CURRENT_FACTS_LINE`.
Messages array = `[system, ...prior history, final user]` (qwenResponder.ts:431).

**Budgets by part (as written):**

| Part | Budget | File:line |
|---|---|---|
| Qwen window | 16,384 tokens (`QWEN_CONTEXT_TOKENS`) | context/budget.ts:28 |
| Shares | task 0.08, passages 0.45, memory 0.08, history 0.15, output 0.15; `MIN_OUTPUT_TOKENS = 512`; `CHARS_PER_TOKEN = 3` | budget.ts:24-26 |
| History | `sliceChars('qwen','history')` = floor(16384*0.15)=2457 tokens*3 = 7,371 chars (`QWEN_HISTORY_BUDGET_CHARS`, comment states 7,371); when over, trimmed whole turns to `QWEN_HISTORY_TRIM_TO = 0.7` of it; Apple's `assist-summary` kept first | qwenResponder.ts:43, 140, 120-126 |
| Memory (full) | `MEMORY_BUDGETS.full` = `{ chars: sliceChars('qwen','memory'), items: 12 }` = floor(16384*0.08)=1310 tokens*3 = 3,930 chars, 12 items | memory/packer.ts:11-14 |
| Handover note | 1,400 chars | handoverNote.ts:41 |
| Request bound | 64 messages or 230 KiB of JSON; oldest turns dropped while over | qwenResponder.ts:446-449 |
| Recall query | `limit: 12` hits per search | withMemory.ts:99 |
| Lessons / fit | not read here (see 8.1) | - |

PCC picture lead (separate path): `PCC_PICTURE_LEAD` (qwenResponder.ts:52). Check-up builder mirroring the live layout: `deepSeatCheckupTurn` (qwenResponder.ts:153-159).

### 8.4 Apple's light instructions (appleBrain.ts around 574)

At session open (`openNow`, appleBrain.ts:556-): `persona = personaFor(manifest, behaviorText, facts (light: without 'lc.tools'), note)` with the Apple manifest (`persona: 'compact'`); `instructionText = appleInstructions(persona.text)` (:575); when the tool session asks for profiles, `lightPersona` is the same call and `lightInstructions = appleLightInstructions(lightPersona.text)` (:574).
- `appleInstructions(p)` = `p + "\n\n" + APPLE_IDENTITY_LINE` (appleBrain.ts:100; line at :98).
- `appleLightInstructions(p)` = `appleInstructions(p) + "\n\n" + NO_TOOLS_NEEDED_LINE` (appleBrain.ts:102; line text at :87: 'Answer directly. No tools are needed for this.').
- Compact persona order (persona.ts:155-156, 161-162): FIXED = identity, brain+capability facts joined by a space, `compactBoundaries`; SLOW = personality, spokenStyle, `"Ty's style: " + overlay.slice(0, COMPACT_OVERLAY_LIMIT)`, handover note. Capability facts for Apple: `compactCapabilityFacts` (capabilities/personaFacts.ts:20-), the tool line lists at most 5 titles (`.slice(0, 5)`, personaFacts.ts:27); comment says at most 6 short lines (appleBrain.ts:558).
- Caps: personality/spoken style 1,200 each (persona.ts:74, 80); overlay 500 (`COMPACT_OVERLAY_LIMIT`, persona.ts:76); handover note Apple form `APPLE_NOTE_CHARS = 120*4 = 480` (handoverNote.ts:41, `renderCompactNote` :169). A note already used by an answered session is kept (`s.answered ? s.note : wantedNote`, appleBrain.ts:566).
- Per-turn prompt for a light turn: `appleLightPrompt` (appleBrain.ts:242-244): parts in order catchUp, dateLine, notNow, hostRead, memory, hostData, working, continued line, about-Ty line, Apple exit line; then `Ty says: <text>`; empty parts omitted (called at :436). Budgets: catch-up `APPLE_CATCH_UP = { maxTurns: 8, maxChars: sliceChars('apple','history') }` (:142; single older line cut to 600, :184); memory `MEMORY_BUDGETS.compact` = `{ chars: sliceChars('apple','memory'), items: 5 }` (packer.ts:11-14), per-line cut 360 chars (packer.ts:65), episode 420 (:74), core memory 280 (:87); summary input `APPLE_SUMMARY_MAX_CHARS = 20_000` (:144). Apple window `appleContextTokens()` = runtime-reported or 4096 (appleContext.ts:7, 13); at 4096 tokens: memory floor(4096*0.08)=327 tokens*3 = 981 chars, history floor(4096*0.15)=614*3 = 1,842 chars; prompt budget `applePromptBudgetChars` = floor((tokens-512)*3*0.8) (appleContext.ts:15). The comment in budget.ts:6 says 8K on macOS 27; the code reads the runtime value, so the actual number on a given Mac: not established from Linux.
- Router decision session for Apple: `decisionRequest` (router.ts:54-59), section 8.2.

### 8.5 Gap, stated from code

Habits (sleep-pass outputs) reach: (a) Apple's routing decision instructions (lessons text, up to 600 chars, router.ts:56, 70); (b) recall (a score floor, withMemory.ts:104); (c) routing pins incl. `deep` (telemetry.mjs setPin; router.ts:215 text); (d) the handover note's about-Ty lines (sleep.mjs:353-361, which `handoverPut` writes; the note then enters the deep seat's SLOW layer at 1,400 chars and Apple's at 480). No habit text is appended to the deep seat's or Apple's answer instructions: persona.ts/qwenResponder.ts/appleBrain.ts never call `learnedNow()` and `renderPersona` has no lessons input (`LayeredPersonaInputs` = persona inputs + `handoverNote`, persona.ts:148).

---


## 9. Practice

### 9.1 `pilot.demonstrate()` (src/utils/tai/hands/pilot.ts:176-188)

Class `HandsPilot` (pilot.ts:73-). `demonstrate(ownerHandoff = false)`: returns if already running (`automatic`); loops at most 5 iterations (`for (let i = 0; i < 5; i++)`); each iteration: stop if phase is not `planning` or page is `payment` or `confirmation`; stop if page is `login`/`captcha` and `ownerHandoff` is false; else `continueSimulation(ownerHandoff)` and reset `ownerHandoff = false`. On error while the epoch is unchanged: `pause(...)`, presence `failed`, record `denied`, rethrow.
Per-step transition is a fixed table in `continueSimulation` (pilot.ts:~154): `{ search: 'results', results: 'options', options: scenario === 'owner-handoff' ? 'login' : 'payment', login: 'captcha', captcha: 'payment' }`. Each step: `inspect(page, terms)` (observe), record `observed`, `proposed`, wait 450 ms (`waitVisible`), `validateTag(observed.id, 1, 'press', ownerHandoff)`, `surface.advance(proof)` (click `#parking-next`), record `dispatch`, then `inspect(next)`; if next is `payment`, `propose()`; then publish detail/activity and record `step`.

| Page | Button label (surface.ts:11) | demonstrate() does | Stops/handoff |
|---|---|---|---|
| search | Find parking | click to `results` | - |
| results | Choose this lot | click to `options` | - |
| options | Review booking | click to `payment` (standard, lost-confirmation) or `login` (owner-handoff) | - |
| login | Owner sign-in handoff | click to `captcha` only if `ownerHandoff` true | else returns; text: "TIA never types a password" |
| captcha | Owner CAPTCHA handoff | click to `payment` only if `ownerHandoff` true | else returns; "TIA will not solve it" |
| payment | Submit dummy booking | nothing; `propose()` has run; waits | needs `approveSimulation(shown)` (pilot.ts:~212), a separate method, not `demonstrate` |
| confirmation | Dummy confirmation | nothing | terminal; `verifyMail`, `reconcile` are separate |

Callers: HandsPilotLab.tsx:114 (resume: `resumeSimulation()` then `demonstrate()`), :118 (continue button: `demonstrate(page === 'login' || page === 'captcha')`); test tests/live-session/v687-hands-pilot.ts:143, 146. Only consumer in src: components/HandsPilotLab.tsx (created through `createParkingRehearsal`, pilot.ts:348; HandsPilotLab.tsx:20).
Separate scripted flow: the native rehearsal `NATIVE_DUMMY_PLAN` = 5 fixed steps (type "Vehicle note (dummy)" = "DUMMY-VEHICLE"; select "Covered"; scroll "Review dummy request"; press "Review dummy request"; press "Confirm simulation"), run in order by `for (let index = 0; index < NATIVE_DUMMY_PLAN.length; index++)` (src/utils/tai/hands/nativeExecution.ts:~75-91; `observe()` is called before each step at :89).

### 9.2 `surface.reset` (src/utils/tai/hands/surface.ts)

- Signature: `reset(page: PilotPage, terms: ParkingTerms, scenario: PilotScenario): void` (surface.ts:5, interface `ParkingSurface` :4-11).
- `PilotPage` = `'search' | 'results' | 'options' | 'login' | 'captcha' | 'payment' | 'confirmation'` (pilot.ts:21). `PilotScenario` = `'standard' | 'owner-handoff' | 'lost-confirmation'` (pilot.ts:18).
- `ParkingTerms` = `{ site, airport, lot, arrival, departure, timezone, vehicle, options: string[], amountMinor, feesMinor, currency, materialTerms }` (pilot.ts:13-16); default `DUMMY_PARKING` (pilot.ts:33-37).
- DOM implementation `reset(next, terms, selected) { scenario = selected; render(next, terms); }` (surface.ts, in `createDOMParkingSurface`): stores the scenario, clears, renders the page heading from `LABELS`, a `dl` of `detailRows(terms)`, a "Dummy data only" note, and one `#parking-next` button (none on `confirmation`). The scenario only changes the `options` transition (login vs payment). `lost-confirmation` is read at pilot.ts:~362 (`execute`) to throw a simulated timeout after submit, not by the surface.
- Callers of `reset`: pilot.ts:83 (`bindSurface`: `reset(t.page ?? 'search', t.terms ?? DUMMY_PARKING, t.scenario ?? 'standard')`), `startSimulation` (`reset('search', terms, scenario)`), `changeCovered` (`reset('options', terms, ...)`), `changePrice` (`reset(t.page ?? 'payment', ..., ...)`).
- Other surface members: `observe(page, terms)`, `validate(proof)`, `advance(proof)`, `clear()`, `confirm(id)` (surface.ts:6-10).

### 9.3 What exists vs what is missing for a playbook or the model to choose the next step

Exists (from code):
- Next step is chosen from a fixed table keyed by current page (`next` Record in `continueSimulation`, pilot.ts:~154; the surface's own `transitions` Record, surface.ts in `render`'s click handler; `demonstrate` loop bound 5). One button per page; the surface renders exactly one `#parking-next` (surface.ts, `render`).
- An observation is produced and passed on: `inspect()` builds `PilotObservation { id, at, revision, window, page, terms, surface?, tags }` (pilot.ts:15, 233-239 region) and stores it on the task; `observation()` accepts it for 30 s (`deps.now() - o.at > 30000`, pilot.ts:~245). `tags` is a hard-coded single entry `[{ id: 1, action: 'press', secure: page === 'login' || page === 'captcha' }]` (pilot.ts, `inspect`). `validateTag(observationId, tag, action, ownerHandoff)` checks that tag (pilot.ts:~249-254).
- Typed action vocabulary exists as a type only: `tags[].action: 'press' | 'type' | 'select' | 'scroll'` (pilot.ts:15). The DOM surface implements only press (`advance` clicks `#parking-next`).
- The native rehearsal has an ordered typed step list (`NATIVE_DUMMY_PLAN`, operation in type/select/scroll/press, with role and label) and a window observation type with controls (`WindowObservation.controls`, observation.ts:7-30), but the list is a fixed `as const` array walked by index.
- No model call exists in the pilot or surface: pilot.ts and surface.ts import no brain, router or responder (grep for model/apple/qwen/decide/typed in pilot.ts and surface.ts returns only the `HandsPresence` import path `taiModel`).

Missing, named from code:
1. No channel from observation to a chooser: `continueSimulation` never reads `observation.tags` or `terms` to pick a step; it indexes `next[page]`. `demonstrate` passes only `ownerHandoff`, not the observation.
2. No typed choice object: there is no type for "chosen action" (target tag, operation, value) returned by anything; `validateTag` is called with the constants `1, 'press'` (pilot.ts, in `continueSimulation`).
3. Observation carries one control: the surface exposes one button per page, so there is nothing to choose among on the DOM surface (`tags` length 1). Real multi-control observations exist only in `WindowObservation` (observation.ts) for the native path.
4. `reset(page, terms, scenario)` takes a start page and a three-value scenario; there is no way to pass a goal, a set of allowed steps, a variant of page content or a randomized/branching layout (the transitions table is closed over inside `render`).
5. No playbook object: the word "playbook" does not occur in src/, scripts/, docs/ (case-insensitive grep: 0 files). No stored sequence, no step record that compares an intended and observed result beyond the host's `record(kind, task)` events (`PilotRecordKind` includes 'observed', 'proposed', 'dispatch', 'step', pilot.ts:20).
6. No reward/outcome back-channel to habits: practice results reach only action records and Hands activity (`record`, `emitHandsEvent`); no call from pilot.ts into telemetry decision records, the sleep pass, or `learnedNow` (no import of those modules in pilot.ts:1-10).
7. Approval boundary is by design host-controlled: `demonstrate` never approves; `approveSimulation(shown)` is a separate method that requires the owner's click (HandsPilotLab.tsx:117). A model choosing steps would, per the code, still stop at `payment` and at `login`/`captcha` unless `ownerHandoff` is passed.

---


## How counted

### Items 1 and 3
- Pages: the Test Lab tab list from `pages/TestLab.tsx:30` (`EXPERIMENTS` in `utils/testLab/experiments.ts:5` + `TAI_SETTINGS_VIEWS` in `utils/tai/hostBridge.ts:13-23`); the Decision Lab lens from `labNav.ts`. For each tab I followed the host wiring (`components/TaiAppHost.tsx:700-819`, `TaiTuningWorkspace.tsx`) and the import graph to build the file set listed in 1.6; for shared files I used line ranges where only part belongs to the page.
- Counts: a Python tag scanner (`scratchpad/scan.py`, brace/quote-aware) found each JSX tag (`<Button`, `<IconButton`, `<button`, `<Toggle`, `<CapabilitySwitch`, `<select`, `<details`, `<summary`) and read the literal `variant="…"`; a `variant={…}` expression is counted as "computed". Checkboxes: `type="checkbox"`. White: regex `#fff|#ffffff|\bwhite\b|bg-white|rgb(255,255,255)`. Card classes: token match on lines containing `className`. Comment-only lines were dropped, plus one manual drop (`TestPlans.tsx:5`, a comment). Cross-checks: `grep -o "<Button\b"` and `grep -o "<button\b"` per file agreed with the scanner on DeskLab, NativeCapabilitiesLab, TaiTriggersPanel, TaiConversation, LabComposer, TaiToday. Each `<details>`, `<select>`, `type="checkbox"` and computed-variant hit was read on its line.
- CSS: fills were read by grep and a rule parser over `styles/*.css`; line numbers cited are from the files themselves.
- Duplicates: found by grep for the UI labels, then reading each hit and its mount site. Planner counts are given as received; where my count differs it is marked.
- Not run: no browser, no rendering, no tests. Which controls render together at one moment, and dark-theme values, are not established.

### Items 2, 4, 5 and 7
- Redirect entries: counted by reading `RETIRED_VIEWS` (hostBridge.ts:27, 3 keys) and each `if` in `resolveLabLink` (labNav.ts:34-38): 8 literal strings in :34-36, the `isTab` rule :37 (6 tab ids), `governor` :38 = 13 literal strings + the 6-id passthrough; `TAI_SETTINGS_VIEWS` has 7 ids (hostBridge.ts:14-22), plus `tai-companion` = 8 Test Lab view ids.
- Storage keys: found by `grep -rnE "localStorage|sessionStorage"` over pages/components/tai files and `grep -rnoE` over `src` for `locai[:.]tai[:.]*`, `test-lab:*`, `locai:decision-lab:*`; three keys name these places (`locai-navigation-v1`, `test-lab:view:v1`, `locai:decision-lab:view:v1`) plus the IndexedDB key `test-lab:experiments:v1`.
- Widget counts per page: counted from the `widgets=[...]` arrays: xAI 9, GPT 9, Gemini 9, Kimi 8, Claude 8 (operator widgets are 3 on Anthropic, 4 elsewhere). ProviderAccount.tsx: 9 for DeepSeek and Z.ai (`provider-balance` present, `regional-profiles` absent); Alibaba 9 (`regional-profiles` present, `provider-balance` absent). Spans from `defaultSpan`.
- CSS chain: read from the files at the cited lines; specificity ordering was reasoned by hand (not computed by a tool). No browser run.
- Not read whole: `src/utils/hub.ts` (grep and ranges only: 1540-1562, 3436-3441), `HubWorkspace.tsx` (grep only), `App.tsx` (ranges only). Docs marked stale were not used. Working-tree changes in scripts/ and hybridBrain.ts were ignored.

### Items 6, 8 and 9
- Line counts: `wc -l` on the named files. Importers: `grep -rIn "from '...<module>'" src tests scripts`; both single-quote import forms and `import(...)`; zero dynamic imports of Forge files found.
- "162" Forge lines in App.tsx: `grep -nE "[Ff]orge" src/App.tsx | wc -l` equivalent (the listing printed 162 lines at the time; the per-file counts for other src files come from `grep -rIniE forge src | awk` by file, case-insensitive, so they include prose and comment hits).
- `uiMode` 18 lines: `grep -rIn "uiMode" src tests scripts --include=*.ts --include=*.tsx --include=*.mjs --include=*.js | wc -l` = 18 (17 in App.tsx, 1 in Releases.tsx).
- `data-ui="studio"` CSS lines: `grep -rIc` per file in src/styles (nonzero files listed in 6.2).
- Tests: grep over tests/ and scripts/ (`.ts .tsx .mjs .json`) for the names listed; hits only where stated.
- Budget arithmetic in 8.3/8.4 is mine from the constants as written (floor(window*share)*3); marked where the runtime value is unknown (Apple window).
- Not established: whether any live UI path reaches `runSpaceTransition('forge', ...)`; whether components shared by Forge pages (MaskCanvas, ApiConsole, etc.) are used outside Forge; actual Apple window on a given Mac; the per-file meaning of the 4-or-fewer Forge mentions in ~70 src files; line numbers marked with `~` (pilot.ts continueSimulation/approveSimulation/observation, nativeExecution loop) were read from sed ranges and may be off by a few lines.
- Not touched: `WelcomeLauncher` (references only: WelcomeLauncher.tsx:9, 44, 80; tests/mounted-ui/about-locai.tsx:7, 21). `docs/LocAI_ARCHITECTURE.md`, `LocAI_CODEMAP.md`, `architecture/LOCAI_PROJECT_STATE_AND_DIRECTION.md` not used.
