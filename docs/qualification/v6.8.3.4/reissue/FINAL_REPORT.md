# v6.8.3.4 surgical corrective reissue — qualification report

**Current disposition: OWNER ACCEPTED / SOURCE QUALIFIED / READY FOR BASELINE INTEGRATION · NOT MERGED.** Exact qualified source `ed82ddbb90a212ddf349037ec09c942440652879` (Git tree `301129446fc9b35c4ba0657615f1101c10782d22`). The one uncached complete release grid passed **223/223 across 17 suites**, with zero reused, skipped, failed, unknown or not-run tests. Version check, typecheck, production build, the directly affected claim-integrity test and mounted Haiku tool-presentation test passed. The checkout was clean before and after. [Complete run evidence](final-declaration-qualification/README.md). No paid calls, merge or release tag.

## Claim declaration RCA and verification

The earlier failure on `eb3a2865a83ca6ea5f27b9e060132318997ecbac` found a legitimate per-suite registration gap. `conversation.tools.shared_disclosure` already exists in the frozen qualification plan and `surface-parity` declaration. The new mounted regression emits it from `tests/mounted-ui/conversation-navigation.tsx` and proves ChatPage → Haiku SSE/tool loop → shared response-bubble renderer, identity/status, expandable bounded output, local success/denial, export, persistence/reload and no resend. The missing declaration was justified, so it was added to `SUITE_INTENT['mounted-ui']`; the same regression file was added to the v6.8.3.4 `newRegressions` manifest list. Both focused tests passed before the full grid. No application code, test assertion, price, financial authority, dependency, or historical receipt changed. The full claim inventory guard remains intact.

Owner reports all remaining v6.8.3.4 application smokes accepted after Mac review. The prior failed 223/222/1 receipt and 223/220/3 receipt are preserved unchanged in their distinct archives. Deterministic tests do not imply provider-live/billing acceptance. This checkpoint recommends baseline integration and stops before merging.

Complete [issue #46 chronology](ISSUE_46_COMPLETE.md) was retrieved after published access restoration. Direct official vendor review on 2026-10-13 supersedes only the specific old unknown capability facts, not historical evidence. [Vendor captures](vendor/manifest.json) and [targeted receipts](targeted/summary.json) retain exact source evidence.

## Source RCA and corrections

| Workstream | Verified root cause / exact seams | Corrective behavior and boundaries |
|---|---|---|
| Gallery routing/layout/tints | `src/components/RadialSendTo.tsx` chose a rehearsal receipt rather than invoking the host. `src/pages/Gallery.tsx` placed the dial above management controls, omitted action handlers and retained legacy arrays. Accepted unavailable/color CSS in `src/styles/49-v680-test-lab.css` was scoped to the preview. | Explicit route/slot selection invokes the revalidated existing draft callback immediately; failures remain visible. Favorites/Collections precede the dial. All supported legacy actions migrate into the existing sectors; local Reference Set stays local. Clip actions reuse their real draft handlers. Alibaba edit/video and Z.ai video bind existing App injected-source consumers; Anthropic vision attaches through the existing ChatPage input seam. Canonical accents and disabled styling extend to production. No radial redesign or automatic provider operation. |
| Haiku effort/thinking/sampling/tools | `src/data/exactModelContracts.ts`, `src/utils/providerProfiles.ts`, `modelCapabilities.ts`, `interactCapabilities.ts`, `hubModelContract.ts`, `toolCapabilities.ts`, `anthropic.ts` retained initial evidence gates; `ChatConfigPanel.tsx` displayed a meaningless temperature slider. | Five legal effort values, `extra`→`xhigh`, medium default, Off only low/medium/high, no manual budget/sampling. Targeted function and versioned search/fetch/code/tool-search scenarios pass; server tool-search blocks replay unchanged. **Final capped client-tool round preserves the signed tool prefix and is covered by deterministic regression through the local execution bound.** Computer/browser toolsets remain gated because replay/hidden-definition bounds are unqualified; MCP roster binding, explicit-cache minimum, Batch execution, structured output and Fast Mode remain honestly restricted. |
| Haiku pricing/receipts | Published tiers/cache classes were already canonical. New tool exposure revealed duplicate search reservation and incomplete runtime/search totals. | Existing token rates and whole-request 100000/100001 cache-inclusive boundary stay unchanged. Bound includes search fee once; reported count charges $0.01/search. Missing/invalid search count and standalone unobserved runtime keep aggregate Unknown with known subtotal. Current Search **or** Fetch waives code runtime, scoped to verified Haiku. Existing broker/consent/Hard Stop and Ledger authority preserved. Code/search tools may still need existing Unknown-exposure authorization; no fabricated zero. Published Batch rates remain rate-only, not a standard-send discount. |
| Interact attribution | `src/pages/Chat.tsx` rendered mutable `config.model`; `src/types.ts` message records lacked model provenance. | Optional requested/effective/verified-served/provider fields captured at actual dispatch, preserved through approved continuations and existing durable message/export architecture. Resolved served identity is used only from trustworthy settled trace evidence. History/export/save metadata uses response provenance; legacy missing identity is unverified, never backfilled from the selector. |
| Hub draft return | `src/components/HubWorkspace.tsx` initialized Board/non-composing, restored only selected ID, and suppressed composing on job selection. | Eligible never-run, unplanned draft reopens Stage 1 using the same ID and saved fields. Explicit planned/executed views remain intact; no duplicate job, crew creation, Plan or spend. Existing accepted inspector ownership code retained. |
| Grok voices | `src/utils/tai/xaiRealtimeAdapter.ts` returned Eve only. | Five published standard Realtime voices Ara/Eve/Leo/Rex/Sal; genuine IDs serialized at next explicit authorized start. Invalid IDs rejected before secret mint. No inheritance of unqualified TTS/custom inventory or reconnect on preference change. Account entitlement remains provider-live pending. |
| Grok timer | `src/components/tai/TaiConversation.tsx` hid elapsed/cap in fine inline text. | Prominent remaining/elapsed/approved-cap near stage status and Stop, styled in `src/styles/56-v683.css`, entirely derived from the unchanged session controller meter. Clear client-stop versus invoice-ceiling disclosure. No second clock or financial policy. |
| Lab retirement | `src/pages/TestLab.tsx` and `src/utils/testLab/experiments.ts` retained graduated radial navigation. | Obsolete tab/showcase removed under current owner directive; saved evaluation records remain legacy-readable. Shared radial, preview regression harness and historical evidence retained. TAI Companion remains. The owner has accepted all remaining application smokes, including production Gallery routing. Provider-live billing acceptance is separate and was not exercised. |
| Economics snapshot | `tests/support/economicsBattery.ts` compared expanded current inventory with frozen historical rows. | `tests/provider-wire/economics-optimization-off.ts` supplies frozen model IDs/order; missing incumbent still errors; every optimizer state retains full historical comparison. New Haiku rates separately asserted across optimization/fault states. Golden SHA-256 remains `d1edb5af09de2ef563ec1247901d7cc6e14937a5c7592f18be60efd3b3fb1757`. No frozen pricing/economic record changed. |

Gallery favorite persistence regression also exposed stale **UI list** membership after canonical favorite writes. The touched entry's local record/detail now follows `favoriteMembership`; canonical storage architecture is unchanged.

## Old action → existing radial handler matrix

| Original action | Sector / route | Existing consumer |
|---|---|---|
| Image→Image, Image→Video | xAI original destinations | `onSendToI2I`, `onSendToI2V` |
| Multi-image, Reference→Video | xAI original destinations / indexed slots | `onSendToMulti`, `onSendToR2V` |
| Composer frame | xAI / start or end | `onSendToVideoComposer` |
| GPT Edit, Gemini Edit | OpenAI/Gemini original destinations | `onSendToGptEdit`, `onSendToGeminiEdit` |
| Veo first/last/asset reference | Gemini / qualified source slots | `onSendToVeo` |
| Edit Session / Open Session | xAI / `gallery:edit-session` | Existing local lineage seed/open callbacks |
| Reference Set | xAI namespace / `gallery:reference-set` | Existing local collection/role editor; no upload |
| Redo X (historically could restore another origin) | Actual original cloud sector / `gallery:redo` | `onRedo` restores original workflow/settings/sources; truthful label |
| Redo GPT | OpenAI / `gallery:redo-gpt` | `onRedoGpt` |
| Capture Frame / Continue clip | xAI / `gallery:capture`, `gallery:continue` | Existing exact-clip capture/extension draft callbacks |
| Continue in Veo | Gemini / `gallery:continue-veo` | Existing local last-frame capture → first-frame unsent draft |
| Qualified vision Chat | Existing eligible provider sector | Existing unsent ChatPage image consumer; source metadata preserved |
| Alibaba edit/video, Z.ai video | Existing registered Generate destinations | Existing App injected image + prompt state, existing pages/adapters |
| Forge/unComfy Gallery controls / local redo | Retired from Gallery only | Services, other workspace controls, jobs, weights, receipts untouched |

Hover never invokes an action. Slot selection precedes handoff when required. A vision route uses an eligible exact registry model and the target draft remains editable before Send. Unsupported routes/handlers remain blocked. Footers, notes, prompt/display date, original generation timestamp, bytes and financial provenance remain.

## Verification and limits

Targeted development receipts show **22 distinct files executed / 22 passed / 0 failed**, uncached; do not add repeated development runs to these counts. Development failures and fixture/path corrections are described in the targeted summary. These checks are not final qualification. Independent review identified the Haiku capped-round compatibility defect, which was corrected before the terminal grid. No blanket tool-loop or provider-live acceptance claim.

Browser evidence: [Gallery comparison](visual/before/gallery-1440-dark.png) versus [corrected Gallery](visual/gallery-1440-dark.png), responsive [420 light](visual/gallery-420-light.png), [Haiku controls](visual/haiku-controls-1200-dark.png), [Grok countdown/voices](visual/grok-countdown-voices-480-light.png), and [Hub draft return](visual/hub-draft-reentry-1200-dark.png). Actual production components use isolated fixtures; Gallery browser destination is a callback spy, complemented by actual App→Gallery→Interact mounted routing. Grok timer is explicitly labeled deterministic event replay, not hardware/live audio. Browser provider calls: zero. Owner screenshot was not attached to the issue; reported black arrow could not be independently matched to an actual static arrow in current source or browser capture. No speculative geometry redesign was performed.

The same-byte image/draft and archive assertions pass; original display/provenance timestamps remain distinct. Accepted Apple/Grok neural renderer files and controller cap/meter are unchanged. The known frozen historical economics failure is repaired through inventory scope, not price rewriting.

## Previous terminal qualification attempt — historical source 5ce1cb3

The earlier attempted source, 223/220/3 result and its retired-tab failures are preserved exactly in the [previous final-grid report](final-grid/README.md). That result applies only to SHA 5ce1cb3ef1b3f43e5b3e478712fc11ee11d8d203. It is historical and was not overwritten or relabeled.

## Historical Haiku signed-prefix finding — corrected in the current source

At the historical source 5ce1cb3, a final read-only review found `src/utils/anthropic.ts:675–678` excluded client tool definitions on the final `maxToolRounds` iteration while signed thinking and prior tool blocks remained replayed in the appended conversation. [Official migration capture](vendor/haiku-migration.txt) documents the immutable-prefix constraint under enforced binding. The current source corrects this by preserving tool definitions through the capped final round and retaining the existing local execution bound.

**Verified historical finding:** the capped replay path could mutate preceding tool definitions. The deterministic regression added before this terminal grid verifies the definitions stay stable on the final capped round and that no execution occurs beyond the local bound. This is deterministic compatibility evidence only; provider-live acceptance and the owner account’s enforcement configuration remain unverified. No paid validation or speculative API behavior was introduced.

No merge, retry, tag or RELEASE claim. The qualification passed at the exact source recorded above; this report stops before baseline integration. No further engineering or qualification run is recommended for this candidate.

**Disposition:** owner application-smoke acceptance and deterministic source qualification are complete. Baseline integration is the next authorized step. No paid provider-live/billing claim is made; no official RELEASE or merge has occurred. One successful owner Lite generation is preserved, without claiming every mode/tier/invoice. No new paid test is authorized by this report. Tesseract accepted exceptions, Global Ledger, v6.8.3.3 integrated baseline and all previous receipts remain intact. No official RELEASE or merge.
