# v6.8.4.1 — checkpoint D

**ENGINEERING CHECKPOINT / OWNER ACCEPTANCE PENDING / NOT INDEPENDENTLY QUALIFIED / NOT RELEASED.**

Frozen C/D source: `9fb614ebc1a91e90a76e8b936beaa35d73996fbd`, tree `2feb7452eb839ffec2fed0d621e4667d85294df7`. [Changed files since B](changed-files.txt); [1,031-entry non-documentation manifest](source-manifest.json), fingerprint `0988b9443fd5d0c1ecc7a897c84374d6bb5ab3a04bff03bac8f6668b2ed43605`. Descends from Gate B and the exact qualified v6.8.4 baseline. Final version bump remains Gate F; this intermediate source consistently identifies 6.8.4. Stable baseline and historical receipts remain unchanged.

## Source-supported workflow correction

The owner identified the **settings siderail** as the originating surface. Its actual source controls are Check readiness and Start; literal Test/Execute/provider-response controls were not located. Therefore the original live sequence is not claimed reproduced. Confirmed seams: a newly selected provider could still show a previous session's diagnostics; the selected idle mode was not an inert persisted preference; and post-terminal readiness was not explicitly refreshed. Unknown Google billing correctly required Advisory but the actionable explanation/control was buried in advanced settings.

`TaiConversation.tsx` now scopes live facts to their actual mode, scopes fresh approval to exact mode/profile revision/voice/terms, resets Hard Stop on provider or revision change, consumes consent at Start, and offers an explicit provider-specific **Choose Advisory** action. No silent posture change, presumed zero invoice, financial bypass, automatic reconnect, or new credential authority. `TestLab.tsx` refreshes readiness after stop/error while the active TAI host is mounted. `voicePrefs.ts` persists only a whitelisted inert mode; reload never restores approval. Voice selection remains directly under Intelligence & Voice, with per-transport next-session identity and a separate active-session label. Refresh is outside the listbox; arrow navigation, Escape and focus return preserve shared behavior.

## Deterministic acceptance matrix

| Path | Evidence / result | Limits |
|---|---|---|
| Qwen → Free → Paid → Grok → Free | Actual mounted rail, canonical adapter disclosures, exact approvals, no cross-provider consent; PASS | Scripted readiness; no provider or microphone session |
| Free → Stop → Free | Second Start eligible after fresh applicable approval, no unrelated backtracking; PASS | Original owner-live sequence still needs re-smoke |
| Provider/profile change and reload | Hard Stop/fresh consent; inert mode/voice preference only; PASS | Saved profile entitlement remains unverified |
| Free vs Paid | Independent credential/profile/privacy terms; previous usage labelled separately; PASS | Published Free eligibility does not prove project entitlement or invoice zero |
| Voice popup | Actual application light/dark, desktop/narrow, roster/Escape; PASS | No voice playback or Mac native discovery claim |
| Argon exact transport/config | Existing v1beta Interactions; low/medium/high, default medium, standard 65,536 including thinking; PASS | Deterministic compatibility, not provider-live acceptance |
| Argon eligible surfaces | Real Interact, Projects, Roundtable, Hub, Compare facades; shared inline tool bubbles/status/output; durable reload/export; PASS | Fixture HTTP only; no fabricated provider outcomes |
| Argon hosted tools | Search/code/URL/file/maps definitions, signed function-result replay; existing Computer Use safety/approval/screenshot loop; PASS | Preview Computer Use remains owner-controlled, no unattended desktop permission |
| Argon negative cases | Known Free credential, explicit Free tier, malformed identity/credential, effective sampling, explicit cache, Live, image/video generation, unauthorized functions, insufficient admission; refused before HTTP | Paid key is owner-declared, not provider-verified entitlement |
| Argon estimates/settlement/history | Canonical resolver/registry/date provenance; actual implicit hits, thinking-inclusive output, actual resolved model and Unknown variant; PASS | Unknown PDF/media/tool quantities remain Unknown, never zero |

## Exact model and pricing authority

Official pages were fetched successfully on **2026-10-15** and archived in [Gate 0](../gate-0/README.md). Exact `gemini-4-argon` is Paid API text-output/multimodal-input, unified 1,048,576 context. No new provider client or default-model change. Canonical facts feed existing profiles/capabilities/transport; prices remain in the existing Gemini price table → registry/resolver. Before the evidence date, this new contract is Unknown; frozen historical rows and qualification evidence are untouched.

| Period | Input / MTok | Output / MTok incl. thinking | Actual implicit cached input / MTok |
|---|---:|---:|---:|
| Through 2026-11-30 | $2 | $10 | $0.10 |
| From 2026-12-01 | $4 | $20 | $0.20 |

No API Free tier, explicit cache, native image/video/audio generation or Live. Existing TAI local responder/native Live registry does not acquire Argon; text intelligence on Hub/other Gemini surfaces uses their existing sender. Audio/image/video/PDF inputs use existing content serialization; multimodal economics are not inferred from text token rates. Unknown usage/tool queries or an unpriced served variant remain Unknown in the canonical receipt. Legacy direct image/video/text entrypoints refuse Argon where inappropriate.

### Bounded long-decode proposal — explicitly unsupported

Google's >65,536 output mode requires `background:true`, retained provider state, queued/in-progress retrieval, cancellation and all output hops. The existing text engine has synchronous signed continuation; the separate creative bounded-poll helper is not a durable text lifecycle. Adding this safely needs a retained operation identity bound to existing action/budget authority, persisted pending/cancel states, bounded poll/timeout/recovery, per-hop cumulative usage reconciliation and honest partial-output presentation. No independent scheduler or invisible polling was introduced. Requests for background or >65,536 are refused and the UI discloses that limit. Batch/Flex/Priority and unverified image-search are not exposed for Argon. This is a documented partial capability, **not full long-decode support**; owner review must not mistake unified context for supported synchronous output.

## Checks and evidence

[Archived development evidence](development-evidence.tar.gz) contains original development failures and corrections, per-file logs/reports, browser harness and final clean-source checks. At frozen `9fb614e`: **5/5 selected files PASS**, 0 reuse/skips/failures/unknown/not-run; version, typecheck and production build PASS; clean before and after each check. The runner prints 17 suite headings for this positional selection; only five files ran. This is not a Full Release grid.

Earlier impacted checks passed at their recorded development trees: incumbent Gemini pricing, Interactions engine, surface transport/Project Ledger, native Live fixtures, budget/transport/native-tools/role-parameters boundaries, TAI containment/legibility/settings/stability. They are carried as earlier engineering evidence, not falsely relabelled final-SHA qualification. Build retains existing dynamic-import warnings. New claims and regressions are registered in the permanent infrastructure; no runner or frozen financial fixtures changed.

[Browser receipt](browser/receipt.json): actual application with isolated fake credentials, scripted local readiness/catalog GETs, all provider traffic blocked; **zero provider POSTs and zero page errors**. Start/Send were not clicked. [Free voice placement](browser/gemini-live-free-voice-near-model-light.png), [Paid](browser/gemini-live-paid-ready-light.png), [narrow](browser/free-narrow-dark.png), [Argon settings](browser/argon-exact-settings-dark.png). Browser visual review is not owner acceptance.

## Owner checkpoint D smoke

1. In the settings siderail, switch Qwen → Free → Paid → Grok → Free; check terms, voice, mode, profile and stale diagnostics. Change a voice: next-session only, no reconnect.
2. With an already separately authorized Free session, stop and prepare another Free session without leaving the rail. Check readiness, explicitly choose Advisory when required, review Unknown exposure and grant fresh exact-profile consent. Report any remaining need to backtrack or manipulate unrelated provider settings.
3. Reload/change profiles: previous approval must not return. Paid and Grok must not inherit Free terms or approval.
4. Inspect Argon exact settings/rates on supported surfaces without sending a paid request. Standard output is capped at 65,536 including thinking; background, Live and native generation are unavailable.

No paid validation is authorized. Mac/GPU/microphone/installed voice acceptance from B remains pending. Proceeding to the approved bounded Hub work does not reopen #3, financial authority or accepted renderer design.
