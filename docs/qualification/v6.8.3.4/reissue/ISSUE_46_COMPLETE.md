# Issue #46 — complete retrieved corrective authority

Retrieved 2026-10-13 using authenticated GitHub API after published network configuration. Owner session directive authorizes implementation; historical intake statements retain their original chronology.

https://github.com/tylerboor-gif/LocAI-Studio/issues/46

## v6.8.3.4 owner-smoke corrective intake — item 1 of a running owner review (2026-10-13)
**Status: REPORTED BY OWNER / NOT YET CODE-DIAGNOSED / NO FIX AUTHORIZED YET.** Owner is evaluating `feat/v6.8.3.4-capability-tai-radial-hub`, latest reviewed branch checkpoint `3b19c62e0de99859b271f2d364d578cb6c63de11` (candidate currently CANDIDATE/BLOCKED due separate economics historical snapshot qualification). The owner is sending more smoke observations in subsequent messages. **Append later observations to this same intake issue as separately numbered comments** and keep exact owner wording/intent. Do not silently broaden into new design.

### Gallery Radial Send-To — owner observation #1

**Owner verdict:** "**almost perfect**"; approved existing shared radial visual/interaction design is LOCKED, **do not redesign it**. Image preview at top is already positioned correctly; screenshot was taken while scrolling downward within the Gallery entry.

**1A. Placement/layout** (visual/interaction defect)
- Reposition the **existing Radial Send-To dial** to sit **below the Favorites button and Collections area/chips**, integrated in the Gallery entry's content flow.
- Retain image/artwork preview at the top, original metadata, original image bytes/source/provenance, inline prompts/notes/date editor and footer. Do not place or detach the radial above the Favorite/Collections controls; do not anchor it over/through them.
- In the supplied owner screenshot, the radial appears high in the viewport with a thick black vertical arrow/line leading to a large outlined circle that overlays the legacy provider action rows. **Investigate what is actually rendered** rather than guessing whether this belongs to pointer direction, overlay/CSS, or an accidental preview artifact. Any arrow must truthfully indicate an active hovered/focused route or be removed under the existing #19 acceptance rule; no misleading static geometry.

**1B. Promote remaining legacy actions into the existing radial, then remove duplicate Gallery button groups**
- Owner instruction: "**Any buttons left over from the old array should be added to the new radial dial in their respective provider area except the legacy local Forge/unComfy buttons, they can be retired.**"
- Visible remaining old provider groups in owner screenshot:
  - **xAI:** Edit Session, Reference Set, Redo X.
  - **GPT/OpenAI:** Redo GPT.
  - **LOCAL:** unComfy i2i, unComfy inpaint, Forge i2i, Forge inpaint — explicitly **retire from the Gallery Send-To UI**, **do not silently remove underlying local service infrastructure, saved jobs, historical receipts, model weights or other-workspace controls** without separately approved retirement scope.
- Builder to inventory actual current Gallery actions/provider mappings in source, including any legacy actions not visible in this scrolled screenshot, and make an explicit `old action → radial provider/slot/destination → existing draft handler` matrix. Preserve only genuine model/provider-supported options and existing underlying handlers. Do not invent a provider route or coerce unsupported functionality into another action.
- No automatic send/upload/generation/spend from hovering or selecting: route into existing **unsent** draft/slot semantics and explicit execution authorization. Ensure keyboard/pointer/touch and state cancellation behavior. Remove/retire the duplicated provider button array once corresponding qualified radial routes exist; no regressions in Gallery footer actions, Favorites, multi-Collections or edits.

**1C. Restore Alibaba and Z.ai provider accent tints** (regression)
- The **Alibaba and Z.ai** wedges in the newly promoted radial appear washed-out grey/near-white; the owner says provider tints were corrected in the preceding accepted build and have regressed.
- Restore the **canonical brand/provider-specific accent token** previously approved in v6.8.3.3, using shared radial/provider styling rather than guessed new colors or local overrides.
- Verify hover, selected, idle and disabled/unsupported states: if a provider is genuinely unavailable, reflect that state legibly while preserving recognizable provider identity, rather than using lost tint as an ambiguous proxy for availability.
- Regression test both providers in dark/light themes and full/compact/wrapped or narrow gallery layouts, with actual eligibility cases.

### Evidence and root-cause discipline
- Owner screenshot: **"Screenshot 2026-10-13 at 9.34.06 AM.png"**, shared in ChatGPT owner-review conversation. **Not attached to this GitHub issue** (no unverified GitHub attachment claims). Shows top radial, redacted/red obscured collection region, existing xAI/GPT/LOCAL old action rows, radial overlapping those rows, and washed-out Alibaba/Z.ai sectors. The red blocks in the image should not be interpreted as an intended UI color or bug without owner confirmation.
- Link upstream graduation requirements: [#19](https://github.com/tylerboor-gif/LocAI-Studio/issues/19); same shared radial engine must be preserved for future TAI image-drop [#33](https://github.com/tylerboor-gif/LocAI-Studio/issues/33). The current candidate's [owner smoke checklist](https://github.com/tylerboor-gif/LocAI-Studio/blob/feat/v6.8.3.4-capability-tai-radial-hub/docs/V6_8_3_4_OWNER_SMOKE.md) is not an owner acceptance claim.
- **Do not combine this user-facing smoke issue with the separate current historical economics qualification failure**. Current v6.8.3.4 remains CANDIDATE/BLOCKED; retain source/economic evidence and don't rerun the full suite or merge a candidate based on this note alone.

### Correction acceptance (when separately authorized)
1. Radial is below Favorite/Collections in real production Gallery, artwork remains top; no layout overlap at screenshot scroll state.
2. All still-supported previous provider actions preserved through correct shared radial route + real unsent handler; duplicates gone; explicitly retired Forge/unComfy *Gallery controls* absent without unintended infrastructure/data deletion.
3. Alibaba and Z.ai true canonical accent tints visibly restored without erasing disabled semantics; light/dark and narrow cases proven.
4. Targeted mounted-ui/actual browser checks with screenshot and keyboard/pointer focus evidence; no automatic paid calls; owner visual re-smoke required.
5. **No change to locked radial architecture/overall design** or production TAI drop feature. No official RELEASE claim from targeted testing.

### Intake status
- **Reported items:** 1A placement; 1B legacy action migration with specified local-control retirement; 1C provider tint regression.
- **Further owner notes:** pending, add as chronological comments here.
- This ticket documents observations for a *later bounded corrective pass*; do not launch fixes until owner explicitly instructs.


---

https://github.com/tylerboor-gif/LocAI-Studio/issues/46#issuecomment-6146991661 · 2026-10-13T13:46:01Z

## Owner smoke observation #2 — Hub re-entry opens an empty Board instead of existing Stage 1 draft (2026-10-13)

**Classification:** LONG-STANDING/PRE-EXISTING UX/navigation defect, **not introduced by v6.8.3.4**. Owner observes it while reviewing v6.8.3.4 but expressly says it predates this build. **REPORTED / SOURCE RCA PENDING / NO FIX AUTHORIZED YET.** This is a separate Hub navigation/state issue; do not conflate with #4 inspector overlap or #3 full-height/scroll ownership.

### Owner's observed flow and expected behavior

- There is an **existing selected draft job** (screenshot shows **“Untitled job”**, status **Draft**, listed under **Active**).
- When owner **closes/navigates away from Mission Control** and then **opens Hub/Mission Control again**, the screen lands on a large **empty Board**: Board view selected, all role/status lanes empty, “No roles yet — build the crew on Team,” “No tasks yet. Press Plan,” but the draft job remains selected in the left list.
- The expected re-entry destination is the **Stage 1 “Job identity & goal” / Create Job draft setup** for that currently selected unfinished job, as shown in owner's second screenshot, with Project, Job name, Goal, preset, crew, sources/context, run setup, and other draft values visible. Do not make the owner rediscover/re-open the draft configuration each time they revisit Hub.
- **Screenshots:** owner uploaded two 2026-10-13 Mac screenshots in the ChatGPT owner-smoke thread: (1) blank Board shown on re-entry, (2) expected Stage 1 draft setup. These screenshots have **not** been uploaded to GitHub from this note.

### Correction contract for later authorized bounded pass

1. Reproduce with a **persisted incomplete draft job selected**, leave Hub through other navigation or close Mission Control tab, then return. Differentiate an intentional Board selection for a planned job from accidental/default blank Board for a draft.
2. Source-trace **Hub re-entry routing, persisted job selection, stage/view-mode state and draft hydration**, including whether the new-job editor is a transient modal and how it is restored. The screenshots establish the **symptom, not the root cause**.
3. Prefer returning to the appropriate existing **Stage 1 draft editor** for an unplanned/incomplete draft, preserving user-entered data and no duplicate job creation. Confirm expected behavior for fresh jobs, intentionally viewed planned jobs, already-running/settled jobs, no active jobs, and switching between jobs; do not force completed jobs into creation stage.
4. No auto Plan, crew creation, dispatch, provider calls, spend, or authority change on navigation. Existing draft remains exactly the same job ID.
5. Add targeted navigation/session persistence regressions and real-browser before/after owner smoke. Preserve Hub stage flow, Escape/close, deep links/back navigation and existing Mission Control/Work Queue semantics. Investigate state ownership instead of relying on CSS changes.
6. If intended “restore last visited tab” semantics conflict with draft-first behavior, surface the trade-off to owner for decision **before changing workflow defaults**.

**Relevant issues:** owner intake [#46](https://github.com/tylerboor-gif/LocAI-Studio/issues/46); structurally separate from layout [#3](https://github.com/tylerboor-gif/LocAI-Studio/issues/3) and inspector collision [#4](https://github.com/tylerboor-gif/LocAI-Studio/issues/4).

**Intake summary:** #1 Gallery radial placement/actions/tints; **#2 Hub draft re-entry**, reported as pre-existing. Additional owner smoke notes to follow. Keep accumulating observations; no fixes initiated and v6.8.3.4 remains CANDIDATE/BLOCKED pending separate economics qualification correction plus owner acceptance.

---

https://github.com/tylerboor-gif/LocAI-Studio/issues/46#issuecomment-6147127334 · 2026-10-13T13:52:35Z

## Owner smoke observations #3 and #4 — Test Lab Radial preview retirement / TAI image drop clarification (2026-10-13)

**Classification:** #3 new requested graduation cleanup; #4 owner expectation / scheduling clarification, **not a newly introduced v6.8.3.4 regression**. No code changes or new feature authorization via this comment. Preserve the original approved **Radial Send-To design**—do not redesign or clone it.

### #3: Obsolete Test Lab “Radial Send To” navigation tab still visible
- Owner screenshot of v6.8.3.4 Test Lab shows top tabs **TAI Companion** and **Radial Send To** even though the Gallery radial has been promoted into real production Gallery.
- Owner instruction: **“test graduated = no more test lab space”**. Once production Gallery passes correction and acceptance, remove the now-redundant **Test Lab Radial Send To top navigation tab and Gallery-specific rehearsal stage**, including corresponding obsolete showcase navigation; ensure no leftover blank tab, stale route or confusing entry point.
- **Important source/acceptance distinction:** the approved v6.8.3.4 contract originally kept the Test Lab preview *until owner acceptance of production Gallery*. The owner has now stated the desired final cleanup, but current Gallery still has #1 owner corrections (placement, legacy buttons, Alibaba/Z.ai tints). Therefore **retain the reference only as long as needed for parity/owner validation**, then remove from Test Lab after the corrected real Gallery is accepted. Do not prematurely remove the test harness/evidence needed for final correction, or delete the shared `RadialSendTo` engine, route contracts, provenance/qualification tests or historical receipts.
- TAI Companion stays available in Test Lab; its own future shared-radial *drag-drop launcher* is separate issue #33.

### #4: Owner expected image drag/drop on TAI's main stage now
- Owner asks whether **dropping an image on TAI's central stage should already launch the same existing radial with the image thumbnail at its center**. Screenshot indicates that behavior remains in the old Radial Send To Test Lab rehearsal, **not on TAI Companion stage**.
- Preserve accurate roadmap: [#33](https://github.com/tylerboor-gif/LocAI-Studio/issues/33) was **explicitly excluded from v6.8.3.4**, with owner-required implementation in a contained **pre-v6.8.4 follow-up** alongside (separately gated) #43 event-horizon design/implementation. **Do not falsely call #33 done**, and do not treat the old Radial rehearsal's DnD as TAI drag/drop.
- Shared radial and source-slot/eligibility/draft-only contracts already approved: TAI's dropped valid PNG/JPEG/WebP is condensed as **radial center**, versus Gallery's **neutral center**; no automatic upload/send/generation/spend; reject invalid files; keyboard/file-picker alternative; no duplicate renderer/routing infrastructure.
- **Design intent:** retiring obsolete `Radial Send To` Test Lab tab must not remove the shared radial component needed for #33; migrate any genuine reusable code into the canonical component/route layer rather than retaining an obsolete navigation stage to keep it alive.

### Voice visualization smoke guidance requested by owner
- The v6.8.3.4 implementation claims the **same grounded renderer for both Local Apple Speech and paid Grok Realtime**, but owner-live verification is pending [#30](https://github.com/tylerboor-gif/LocAI-Studio/issues/30)/[#31](https://github.com/tylerboor-gif/LocAI-Studio/issues/31). Test **Local Apple voice first**: select transport in existing Voice & Session right rail, check readiness, explicitly Start session, authorize Mac microphone, observe actual red mic-on central neural field, say a short utterance, listen to Apple's disclosed fixture/acknowledgment TTS, observe distinct bounded speaking-active effect, Stop/interrupt, verify red and speaking cues clear in full and mini. Rehearsal (no audio)/type-only cannot prove live mic or playback. Grok needs separate explicit owner consent/cap and incurs vendor-minute charges; zero paid smoke so far. No issue closure from tests alone.

**Running intake:** #1 Gallery placement/remaining provider controls/tints; #2 pre-existing Hub draft reentry; #3 remove obsolete Lab Radial tab **after real Gallery acceptance**; #4 TAI image-drop expected but correctly scheduled for pre-v6.8.4 (not current regression). Keep additional owner observations here as new sequential comments; don't change the immutable build contract retroactively or silently promote this blocked candidate.

---

https://github.com/tylerboor-gif/LocAI-Studio/issues/46#issuecomment-6147511525 · 2026-10-13T14:11:49Z

2026-10-13 owner acceptance checkpoint: TAI Local Apple Speech neural visualization PASSED on the owner's Mac. Real microphone listening showed the red neural accent; actual Apple TTS playback showed a distinct speaking animation. Owner accepted the current visuals without requesting corrective rework. More expressive playback-based pulses/ripples are a future event-horizon design enhancement tracked in #43, not a v6.8.3.4 defect. Grok Realtime live/paid smoke remains pending; Apple speech still uses a fixture response, not local LLM conversation. No code change authorized.

---

https://github.com/tylerboor-gif/LocAI-Studio/issues/46#issuecomment-6148018755 · 2026-10-13T14:36:08Z

## Owner-smoke #6/#7 — RCA VERIFIED, corrective REISSUE intake (2026-10-13)

**Planning / diagnosis only. No code, paid provider test, qualification rerun, PR integration or reissue authorization by this comment.** Source reviewed at `feat/v6.8.3.4-capability-tai-radial-hub` commit `3b19c62e0de99859b271f2d364d578cb6c63de11`; vendor documentation rechecked on 2026-10-13.

### #6 — Interact historical assistant model labels mutate when selected model changes (PRE-EXISTING)
**Owner-observed:** switching the selected model in a conversation changes the model name displayed above previously generated assistant replies. Historical attribution should remain true while the live selector changes normally.

**Source RCA, CONFIRMED:**
- `src/pages/Chat.tsx` assistant message header near lines 1858–1871 renders **`{config.model}`** for *every* assistant bubble. `config.model` is the mutable selected model for the next request; it isn't per-message provenance.
- `src/types.ts` `ChatMessage` (~540–600) has no durable `responseModel` or equivalent immutable exact-model attribution. `src/pages/Chat.tsx` assistant creation (~1348–1355) records no effective model. `useInteractConversation` / `conversationStore` persist `ChatMessage[]`, so switching/reopening can't reliably reconstruct what each historical reply used.
- Actual dispatch `Chat.tsx` (~1399–1405) can resolve `diagnosisResolvedRef.current?.model || config.model`. **Capture the exact effective dispatch/served model, not merely the old selector value**, especially for adaptive routing/aliases; distinguish requested vs provider-reported resolved/served identity when available.
- Existing receipt/cost attribution and turn/tool records must stay intact. Historical message lacking trustworthy provenance should show **legacy / model unverified** or use an actually reliable stored trace; do NOT backfill all older messages from mutable `config.model`.

**Corrective direction:** backward-compatible optional turn-level `requestedModel`, `effectiveModel` (and reported resolved model when verified), with speaker/provider if needed; capture once at real dispatch, preserve through stream/continuations, IndexedDB load/save, exports/imports, and model switching. UI reply header renders saved turn provenance, while right-side selector **continues to control future sends**. No rewriting historical messages or false invoice/model attribution. Test old conversations, same-chat Opus→Haiku→Opus changes, history reload, streaming mid-switch and adaptive route, multi-hop tools.

### #7 — Haiku 5.5 effort / temperature / tool capability gaps (v6.8.3.4 INTAKE REGRESSION)
**Owner-observed:** only Medium is available, temperature appears, tools appear unsupported. **Verified first-party:** https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-haiku-5-5 and https://platform.claude.com/docs/en/models/haiku-5-5/whats-new-haiku-5-5 , https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide , https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool .

**Source RCA, CONFIRMED:**
- `src/data/exactModelContracts.ts` Haiku record (~109–129) hardcodes **`efforts: ['medium']`**, `functionCalling: 'unknown'`, `hostedTools: 'unknown'` and outdated restrictions. `src/utils/modelCapabilities.ts` projects exactly those limited efforts to the rail, `ChatConfigPanel.tsx` renders just one rung.
- `src/utils/anthropic.ts` (~517–523) **throws** on non-medium effort, disabled thinking or any tool flag; (~773–775) suppresses `output_config.effort` for the model; (~793–795) special-cases its tool definitions. `src/utils/appTools.ts` supportsTools checks exact functionCalling and returns false for unknown; `src/utils/toolCapabilities.ts` rejects every hosted tool when `hostedTools === 'unknown'`. This is an intentional overly narrow evidence gate, not a demonstrated vendor limitation.
- Anthropic documents `low, medium, high, xhigh, max`; defaults medium; thinking adaptive on by default, `thinking:{type:'disabled'}` permitted at high or below. `temperature`, `top_p`, `top_k` must be omitted. **Tool use is supported**; first-party explicitly lists tool search, browser use, current code execution/tool APIs with exact version/transport limits. **Do not assume every provider tool fits every LocAI transport or credential.**
- `ChatConfigPanel.tsx` (~699–741) renders a disabled Temperature slider for all non-OpenAI providers even when `temperatureFor` says unsupported. The Anthropic sender already omits it (`temperatureFor`); this is a misleading **visual** control, not proof of illegal temperature on the request wire.

**Corrective direction:** source-and-version qualified five-rung effort selector with proper internal `extra` → vendor `xhigh`, correct effective `output_config.effort` serialization (medium can use documented default where appropriate); model-specific thinking Off allowed at low/medium/high and disallowed at xhigh/max; *no manual budget tokens*. Remove/hide temperature for Haiku instead of displaying meaningless disabled value; preserve other models. Reclassify function calling and each eligible tool by actual vendor **and existing LocAI wire/handler/consent**. Test tool specs, tool-use loop/approval, server/client tool versions, unsupported combinations, failure/unknown receipt and actual on-wire body, including negative cases. No unsolicited provider spending; provider-live still owner pending.

**Critical parity invariant:** #45 model intake contract applies; record dated official sources, actual supported/unsupported model-tool matrix in each eligible surface, no silent stubs. Do not weaken deterministic spending/permission authority just because Haiku can make tool calls.

### Separate open verification / release disposition
- **Grok Imagine Video 1.5 Lite** owner T2V/I2V live/capability/financial smoke has **NOT been performed yet**. Owner plans to test it next; **leave open** and wait before freezing the corrective list. Do not mark provider-live PASS.
- The separate prior historical-economics snapshot grid failure (222/223) still requires careful bounded RCA, preserving the original frozen economic truth. No new full grid until source fixes and owner-smoke intake are complete.
- Owner requests **flexible build contracts, not literal dogma**: builders may propose evidence-backed deviations with rationale/owner approval; safety, financial authority, historical provenance and no implicit spending remain safeguards. Do not let wording like 'MUST' cause blind reimplementation or misinterpretation.
- Accumulate additional owner notes here; no change to locked Radial Send-To design or accepted Apple speech visuals.

---

https://github.com/tylerboor-gif/LocAI-Studio/issues/46#issuecomment-6149045384 · 2026-10-13T15:26:52Z

## Owner smoke #8–#11 (2026-10-13) — Grok voice visual PASS, session/voice options RCA, Gallery route handoff, Imagine Lite PASS, Haiku hold

**Source examined:** v6.8.3.4 feature branch `3b19c62e0de99859b271f2d364d578cb6c63de11`; owner personally exercised actual Grok Realtime and Imagine Video Lite on Mac. **The issue remains OPEN for a later corrective reissue. No code/fixes/full grid/merge authorized by this intake.**

### #8 GROK REALTIME: Owner visual **PASS**
Owner screenshot shows `SPEAKING`, actual xAI microphone-on/egress label, xAI transcript and playback, vivid pink neural core/cyan live speaking changes. **Owner verdict: PASS — same visual direction and future richer speaking ripple enhancement as accepted Apple path** (#30/#31/#43). Scope = Mac owner voice visualization/session smoke, not every paid-provider tool or accounting assertion. Prior Apple local visual PASS unaffected. Retain future stronger playback-driven ripple under #43, not retroactive failure.

**Voice roster defect, verified RCA:** `src/utils/tai/xaiRealtimeAdapter.ts` `voices()` at ~211 returns **only** `[{id:'eve',label:'Eve (xAI)'}]`; `src/pages/TestLab.tsx` `loadVoices` actually calls this adapter, so no other options can ever appear. Official xAI Realtime-compatible voice examples: **Ara, Eve, Leo, Rex, Sal** (https://docs.x.ai/developers/rest-api-reference/inference/voice and https://docs.x.ai/cookbook/examples/voice-agent-phone). LocAI already has `src/utils/xaiVoices.ts` `listVoices(apiKey)` which fetches `GET /v1/tts/voices` plus custom voice list for other xAI capabilities. **Do not assume every TTS/custom voice is automatically valid in Realtime; qualify exact Realtime compatibility and account eligibility** and reuse existing roster plumbing where appropriate. Voice preference must apply only when owner starts the next authorized session; switching UI preference must NOT reconnect or charge.

**Session timer: implemented, visibility opportunity rather than new stop bug:** `src/components/tai/TaiConversation.tsx` offers owner-consented session duration **1, 2, 5 minutes**, displays elapsed/cap (`0:27 of 1:00` in screenshot), estimated derived base cost, and says limit stops locally; `src/utils/tai/sessionController.ts` `tickMeter` checks per second from actual connection time and calls `stop('duration cap reached')` when elapsed >= selected cap. User asked whether limit auto-stops and requests easier-to-see timer. **LocAI timer/cap is client-enforced, not a provider invoice hard cap;** verify real-Mac automatic closure at 1 minute in bounded tests without new paid calls absent owner consent. Consider clearly visible countdown near stage header/Stop when future composer alignment is implemented; reuse same canonical spend state, no duplicate meter.

### #9 FUTURE TAI composer UX — move recording Start/Stop controls
Owner future-state decision: **recording session start/stop affordances should move into the canonical Universal Composer**, rather than remaining solely in Test Lab Voice & Session rail. Stage status/privacy/hot-mic and always-available emergency STOP remain readable/operable when composer collapsed or mini; actual sessionController and consent/cap policy stay canonical. Design/refinement under [#37](https://github.com/tylerboor-gif/LocAI-Studio/issues/37), not an immediate v6.8.3.4 corrective mandate unless owner separately chooses. No implicit auto-connect/spend.

### #10 GALLERY: SOURCE RCA CONFIRMED — radial selection does not itself invoke real destination callback
Owner explicitly finds **Gallery radial buttons don't hand the saved original image to the destination**; old button array used to have working handlers. Verified:
- `src/components/RadialSendTo.tsx` `choose()` (~245–250) **only builds `RehearsalReceipt` and `setReceipt(r)`**; no real callback, navigation or image transfer.
- `RadialSendTo.tsx` (~336–341) exposes separate **`Open unsent draft`** button when `host.onOpenDraft` is present.
- `src/pages/Gallery.tsx` (~1118–1142) provides real `openGalleryDraft(receipt)` callback, validates saved Gallery ID and eligible route, then calls **existing `onAttachToChat(uri,provider,...)`, `onSendToI2I`, `onSendToI2V`, `onSendToMulti`, `onSendToR2V`, `onSendToVideoComposer`, `onSendToGptEdit`, `onSendToGeminiEdit`, `onSendToVeo`** as route permits. All of that is wired only to `onOpenDraft` in Gallery (~2253–2259). The legacy buttons (~2340–2414) include further **`onOpenEditSession/onStartEditSession`**, Reference Set local assignment and **`onRedo/onRedoGpt`**, which are not in current `galleryHandler` route map.
- RCA: **the Test Lab two-step rehearsal receipt was promoted into Gallery without completing its production user's single-destination handoff**. This explains click-observed no-navigation. Exact behavior of the SECOND `Open unsent draft` action is not owner-smoked yet, so do not claim it fails or passes independently.
- **Corrective direction:** Reuse exact existing Gallery→App callbacks and the same Radial engine, map missing supported legacy actions into provider-specific destinations (#1B), retire ONLY specified Forge/unComfy Gallery controls; selecting an eligible radial destination after necessary model/source-slot choices should visibly open the correct **unsent draft with original image attached**, no provider call/spend. If an explicit confirmation remains needed for a sensitive operation, name it clearly and do not hide it behind “rehearsal” UI. Keep invalid/ineligible destinations honestly blocked. Test true image-byte identity, source slot, selected provider, editor-prefill, current scheme, keyboard/pointer, model eligibility, failure and no automatic billable call. No radial visual redesign. See [#19](https://github.com/tylerboor-gif/LocAI-Studio/issues/19).

### #11 GROK IMAGINE VIDEO 1.5 LITE: owner live successful smoke
Owner reports **video generated successfully**, real transport worked, and **displayed pricing appears correct**. Record as **OWNER SMOKE PASS for successful T2V/I2V model transport and one actual generation (specific mode/resolution/duration not yet supplied)**, **not a claim that every mode or price tier was live tested**. Do NOT assert a reconciled xAI invoice, true settled price, tier matrix or Universal Model Intake #45 complete from this single owner statement. Mark live transport verified; financial invoice/actual vs derived still separate. User previously deferred test; that earlier PENDING is now superseded by this successful smoke.

### Haiku 5.5 paid smoke: explicitly DEFERRED until settings corrected
Owner will NOT run further Haiku 5.5 paid transport/call testing until documented effort, tool, thinking and temperature UI defects are corrected (see preceding #46 + [#45](https://github.com/tylerboor-gif/LocAI-Studio/issues/45)). This must not be misreported as an access denial or an owner's failure to complete smoke. Earlier UI text-generation appearance is not proof that full Haiku behavior/tool calls are correct.

**Disposition:** Grok Realtime visual **OWNER PASS**; Grok Imagine Lite **ONE successful owner-paid video generation PASS** (pricing UI plausible, invoice not proven); Gallery route handoff **RCA CONFIRMED / correction required**; Grok additional voices **missing / RCA CONFIRMED**; timer and client auto-cap **SOURCE VERIFIED, owner cap-stop test not proven**; Universal Composer mic controls **future direction**; Haiku further paid smoke **on hold pending fixes**. Overall v6.8.3.4 **CANDIDATE/BLOCKED** incl economics 222/223 and owner corrective backlog. Keep collecting owner findings.

---

https://github.com/tylerboor-gif/LocAI-Studio/issues/46#issuecomment-6149204814 · 2026-10-13T15:34:54Z

## Owner smoke addendum #12 — Hub inspector overlap OWNER PASS; Grok timer visibility request (2026-10-13)

**Hub popovers/inspectors no longer overlap: FIXED / OWNER PASS.** Owner explicitly accepted observed behavior. Issue [#4](https://github.com/tylerboor-gif/LocAI-Studio/issues/4) updated with evidence. **Exclude #4 from corrective rework** unless a fresh regression is reproduced. This does not change the separately source-confirmed Hub draft-reentry bug (below).

**Grok timer:** Owner initially missed the elapsed/cap text in the narrow rail and explicitly agrees it should be **more visible**, ideally a clear countdown/elapsed progress near the TAI stage and Stop control, while retaining exact session consent limit and accurate base-cost/confidence label. `src/components/tai/TaiConversation.tsx` already presents `elapsed of cap` (owner screenshot showed `0:27 of 1:00`). `src/utils/tai/sessionController.ts` checks the owner-consented cap each meter tick and invokes stop at limit. **This is presentation/UX legibility debt, not evidence of a missing timer or confirmed failure of auto-stop**. Reuse the existing controller/meter, never introduce another clock or claim the vendor enforces a hard invoice ceiling. Prove time progression, reconnect/session epoch reset, manual stop and auto-stop via deterministic fake clocks; owner-paid replay is optional separately consented.

**Hub draft re-entry source RCA (bounded additional review):** `src/components/HubWorkspace.tsx` initializes `view='board'`, `composing=false`, `draftId=null`. Hydration can restore `activeId` only; composer rendering requires `composing || noJobs || !job`. Thus an existing unplanned draft can be selected on return while showing blank Board (matching screenshot). `selectJob(id)` explicitly sets `composing(false)` even when selecting a never-run draft. `setPreRunStage(null);setView('board')` also runs on activeId changes. **Corrective direction:** restore Stage 1 composer from the selected job's true unfinished/draft phase and preserved job ID when entering Hub or choosing that draft; do not force planned/executed jobs back to draft; allow deliberate Board for other stages. No duplicate job/new local record, no auto-plan, no spend; source hydrate/selection/state regression + owner Mac smoke.

**Now accepted (preserve, don't rework):** Apple mic/listening/speaking visuals PASS, Grok Realtime vocal visualization PASS, Hub task popovers PASS, one successful Imagine Video Lite owner generation PASS. Haiku paid smoke is deliberately deferred until source-verified capability/control defects are fixed. Full build is still CANDIDATE/BLOCKED with historical economics 222/223 and open owner corrections.

**Follow-up pre-v6.8.4 ONLY (not this reissue):** TAI drop #33, visually mocked/owner-approved event horizon #43, and universal composer migration of voice Start/Stop #37. The graduated Gallery radial visual design stays locked.

---

https://github.com/tylerboor-gif/LocAI-Studio/issues/46#issuecomment-6149231957 · 2026-10-13T15:36:20Z

## v6.8.3.4 SURGICAL CORRECTIVE REISSUE — consolidated owner/technical scope (planning recommendation, 2026-10-13)

**Use the existing issue and branch; do not create another master roadmap or v6.8.3.4 feature plan.** Current candidate `feat/v6.8.3.4-capability-tai-radial-hub` @ `3b19c62e0de99859b271f2d364d578cb6c63de11`, owner smoke notes and dated RCA in this issue. **Preserve all passing source, receipts, test evidence, qualified v6.8.3.3 baseline and Git history. NO production edits are authorized by this documentation comment itself.** Owner values flexible, evidence-based implementation, but permissions, true finances, historical attribution and release honesty retain their actual guards.

### Correction list, priority + known source RCA

**P0-1 Gallery radial: finish production graduation** (#19). `RadialSendTo.choose()` currently builds a `RehearsalReceipt` and does not navigate; separate `Open unsent draft` calls `Gallery.openGalleryDraft`. Restore original saved image to real destination **unsent editor/draft upon destination+needed slot/model selection**, using existing `Gallery` callbacks, not a second radial engine or mock receipt. Move dial below Favorites/Collections; preserve artwork top and originals. Inventory every old working Gallery button and map supported Edit Session/Reference Set/Redo X/Redo GPT/vision chat/other valid actions into respective radial semantics, avoiding unsupported routes; retire **only Forge/unComfy Gallery buttons** and duplicated provider actions after real parity. Reference Set is local collection management, not an invented xAI network operation. Restore approved Alibaba/Z.ai provider accent tokens across disabled/eligible states. Arrow true-to-pointer or remove if misleading. Explicit action only; no generated request or paid call on selection. Preserve full image identity, note/date pencil, Favorites/multi-Collections and footer. Mounted/browser/source-slot, missing handler and historical persistence tests, real owner re-smoke.

**P0-2 Haiku 5.5 actual parity (#39/#45).** Exact model record artificially limits `medium` and marks tool availability `unknown`; `anthropic.ts` rejects non-medium and tool flags; current UI leaves misleading temperature slider. Official vendor doc permits `low/medium/high/xhigh/max` adaptive effort, with thinking-off restrictions and correct vendor wire; no temperature/top-p/top-k. Implement supported efforts and legal cases, hide temperature, qualify actual eligible function/tools across real transport/permission/serialized wire and UI surfaces instead of family-wide assumption. Do NOT auto-enable all hosted tools. Source-date model/pricing/receipts/real selectors. **Owner declines further paid Haiku smoke until repaired**, then can authorize bounded live test.

**P1-3 Interact immutable per-message model identity** (pre-existing). `Chat.tsx` historical reply bubble shows mutable `config.model`; `ChatMessage` lacks durable effective model. Capture and persist real per-turn requested/effective/provider-served model (distinguish when available), use on each historical bubble across switching/reopen/exports; live selector remains next-send-only. Legacy unverified messages do NOT get fabricated attribution.

**P1-4 Hub existing draft re-entry** (pre-existing). `HubWorkspace.tsx` initializes Board view, `composing=false/draftId=null`, hydrates selected `activeId` only, `selectJob` suppresses composing. Restore Stage 1 draft editor for selected unfinished job on re-entry/selection using its same stored ID and fields; deliberate planned/executed Board remains respected. No duplicate draft, no auto Plan/dispatch/spend.

**P1-5 Grok Realtime voice choices.** `xaiRealtimeAdapter.voices()` hardcodes `eve`. Verify published **Realtime-supported** voice roster/account/version; expose real eligible options and apply preference to next manually started, separately consented connection only. Existing xAI TTS 28-voice roster is a potential reuse seam but **not proof all voices are supported by Realtime**. Test chosen voice serialization, invalid voice and session fallback.

**P2-6 Grok session timer visibility.** Timer and cap exist: `TaiConversation` shows elapsed/cap; `sessionController.tickMeter` stops on cap per 1s tick. Improve prominently visible elapsed/remaining and selected cap near TAI stage/Stop, with privacy + derived base-cost truth; single canonical timer only. Fake-clock/epoch/manual-stop/cap-stop tests; no unapproved live session. This is UI legibility, **not** a new billing authority.

**P2-7 Retire obsolete Test Lab Radial Send To tab** once corrected Gallery production parity/owner acceptance established; preserve shared engine, qualifications and future TAI drop reuse (#33). Do not delete prematurely if still needed for owner regression/review.

**P0-8 Historical economics full-grid assertion.** Existing 222/223 clean full run failed on old golden pricing inventory including a newly added Haiku; frozen old economic snapshot remains immutable. Source RCA old list-vs-expanded model test scope. Test original roster against historic frozen data + independently test new model pricing/capability/receipts. Do not update goldens or weaken economic assertions to green the grid. This is a separate test-contract correction, NOT a license to change settled receipt history.

### Already accepted — preserve, do NOT redo
- **Hub task popovers overlapping: FIXED, OWNER PASS** [#4](https://github.com/tylerboor-gif/LocAI-Studio/issues/4), 2026-10-13.
- **Apple Speech mic + speaking visual OWNER PASS; Grok Realtime mic + speaking visual OWNER PASS.** Further ripples / event-horizon is future #43, not a defect.
- **One actual Grok Imagine Video 1.5 Lite video generated, owner PASS**, displayed price plausible. Not blanket proof of every combination or final invoice; do not repeat paid smoke automatically.
- **Radial visual design locked**. No new dial. Leave production **v6.8.3.3 baseline** untouched.

### Exclusions / timing
- TAI image drop on TAI stage #33, concept-1/event-horizon visual further mockup approval #43, moving Start/Stop into final Universal Composer #37: later pre-v6.8.4 design/feature work, not corrective v6.8.3.4 reissue. No local LLM/Governor installation, new financial authority, unsupported automatic paid tests, broad Hub redesign, provider-billing claims.

### Execution/qualification
1. Builder first verify actual branch/head, inspect these source RCAs and flag any disagreement or outcome better served with alternate implementation. Provide short proposed deltas; preserve already-passed gates, don't blind-copy any recommendation.
2. Work in a **new corrective branch from the frozen v6.8.3.4 candidate**, with durable Git checkpoints separated by Gallery, model/Interact, Hub/voice UX and historical-economics qualification; targeted tests and captured browser evidence per scope. No version bump (surgical same-version reissue unless owner changes decision).
3. Freeze final corrected source; version/type/build; **one** complete uncached grid after all corrections and owner re-smoke as appropriate, not one full grid per gate. Stop and give precise blocker/failed evidence if not all mandatory checks pass; don't hide/rewrite prior 222/223 result or call owner-pending provider smoke PASS.
4. Deliver source SHA, PR/branch, corrected matrix/receipt audit, test evidence, owner-check menu, updated *existing* `BUILD_STATE`, `RESUME`, issue status, changelog, and clear **CANDIDATE/BLOCKED vs qualified/owner accepted vs RELEASE** distinction. Do not merge/promo without required owner gates.

**This issue is the running acceptance/correction handoff for Sol.** Append further smoke findings in place; the canonical Constitution remains in `docs/architecture/LOCAI_PROJECT_STATE_AND_DIRECTION.md` on the default branch, not an alternate planning file.

---

https://github.com/tylerboor-gif/LocAI-Studio/issues/46#issuecomment-6149351721 · 2026-10-13T15:42:34Z

## Owner clarification — Haiku 5.5 provider pricing & estimator parity are part of the corrective acceptance (2026-10-13)

Owner asks explicitly: **“Will Haiku have all its provider pricing included so it can honestly contribute to estimators?”** **YES — this is a required outcome of the v6.8.3.4 corrective reissue**, not merely a decorative pricing-page update. Do not mark Haiku corrected/qualified if any eligible request pathway uses a silently incomplete quote. The owner still declines new paid Haiku tests until settings/tools are repaired.

**Source audit at candidate `3b19c62`:** `src/data/exactModelContracts.ts` *already stores* official short/long tier input/output, 5m cache-write, 1h cache-write, cache-read and Batch 50%-input/output published terms. `src/utils/exactPricing.ts` applies long-context threshold and per-class rates, and `src/utils/anthropic.ts` has a Haiku exact-pricing branch. `src/utils/inferenceBroker.ts` already distinguishes known reservations, unresolved hosted-tool exposure and actual/derived/unknown settlements. This is not proof that every eligible UI estimate, preflight, export, tool fee and postflight receipt uses those rates correctly. The rejected full-grid historical economics census is a SEPARATE test-comparison problem and must not mask genuine pricing defects.

**Official vendor evidence, re-read 2026-10-13:**
- https://platform.claude.com/docs/en/models/haiku-5-5/overview
- https://platform.claude.com/docs/en/about-claude/pricing
- Per 1M tokens for prompt <=100,000 total input: **input $0.10 / output $0.50; 5m cache write $0.125; 1h cache write $0.20; cache read $0.01.**
- For prompt >100,000 input INCLUDING cache reads/writes, **WHOLE request**: **input $0.50 / output $2.50; 5m write $0.625; 1h write $1.00; cache read $0.05.** Assert 100,000 vs 100,001 boundary, *not just marginal tokens* and conservative treatment of uncertain input counts.
- Batch **50% off input/output** is published, but only represent/apply to requests via a genuinely qualified supported Batch workflow. No 50% discount in standard preflight, and no unverified cache+Batch discount assumption.
- **Tools:** tool definitions/results/system overhead consume tokens; server tools may have separate usage charges. The public API currently lists Anthropic web search **$10/1000 searches ($0.01/search)** in addition to model tokens. Actual eligible tools (search, code execution and others), separately billed dimensions and their exact provider pricing/usage must be scoped, source-linked, and reported in forecasts, spend admission, receipts and Ledger. Reuse `src/utils/servicePricing.ts` and canonical tool exposure/permission handling; do NOT interpret model support as universal tool entitlement. Unpredictable call count/unverified billing remains clearly **UNKNOWN** requiring existing owner approval, rather than $0.
- Token estimation needs to acknowledge Haiku's newer tokenizer (~30% more tokens than Haiku 4.5 for many texts); provider usage/token-count proof overrides heuristics when actually returned, and uncertainty must be visibly represented.

**Builder acceptance witnesses:** matrix of standard short/long, five-minute and one-hour prompt caching, cache hits, Batch visibility/eligibility, legal effort modes, each qualified tool with direct or separately billed charges, all eligible surfaces (Interact, Projects, Compare/Roundtable, Hub when applicable), canonical Accounts provider pricing, estimate/preflight/budget reservation, sent wire, returned usage, exports/history/Global Ledger and stable historical pricing snapshots. Test deterministic threshold, mixed-cache, thinking/tool-token, high-output, missing-usage, rejected tool, timeout and no-call behaviors. No fees invented or $0 unknowns, and no unsupported provider API call. Allow the builder to propose a better verified implementation pattern; enforce economic truth and user consent, not a rigid code recipe.

**Existing issue coverage:** #45 is the standing universal intake contract; this comment makes the **Haiku-specific correction and cross-surface estimator proof** explicit in the v6.8.3.4 reissue. **No paid live test or source change authorized by this comment.**
