## Checkpoint 3 — Ty's steps (about 45 minutes; at most $6 for the build, $2 a job; private-cloud calls: turn-1's about 6, plus TIA's fact gathering)

**Superseded (session 4, 12-01):** do not follow these steps. Ty's steps are now at the top of [GATE_F](GATE_F.md): build-1 first, the Neon job only after it passes.

1. Start the CI VM. Pull the branch in GitHub Desktop, then:

```bash
npm install
```

Restart LocAI.

2. Re-run turn-1 at your ORIGINAL gain. If you have not yet set "Lowest threshold" to 2 in TIA Tuning, set it first (it is your setting; no build changes it). Say sentence 6 over her (about 6 minutes).

```bash
npm run probe -- --stage turn-1 --sha $(git rev-parse HEAD)
```

What to look for: `echoTurnsAnswered` 0 and `echoTurnsRouted` 0. In the voice log, the new suppressed reasons `her-sound`, `her-words` and `her-audio-again`.

3. One time, if you did not do it at Checkpoint 2: add Actions: Read-only to the "LocAI publisher" token. On github.com go to your avatar, Settings, Developer settings, Personal access tokens, Fine-grained tokens, "LocAI publisher", Edit, Repository permissions, Actions, Read-only, then Update (at the bottom). Nothing is removed and nothing else changes. GitHub's log read for a red CI run uses the same permission.

4. The live Gemini 4 Neon job.
   1. Hub > Squad > New models > Gemini 4 Neon. Ask TIA to gather the facts (free).
   2. Check them against the planner's reading (PLAN.md, Gate D). Id `gemini-4-neon`. $3.00 input, $15.00 output and $0.15 cached input per million tokens. One 1,048,576-token window. 65,536 output tokens by default. Thinking low, medium, high (the default) and xhigh. "minimal" and a thinking budget are rejected.
   3. **Confirm** the price. **Mark ready**.
   4. Press **Integrate with the Hub**. The Hub's one box opens with: the ask; the acceptance lines (Neon's gaps in plain words, the completeness test last); the brief file attached; "LocAI's code" on; and the crew seat by seat. You can change any seat in place. Start wears the Lead's colour, and its estimate follows the crew.
   5. Press **Start**. It is a paid planning turn; its estimate is on the button.
   6. When the plan arrives, the Go button reads "Open the sheet · nothing is spent yet". Press it. The sheet opens. Read it: the commit and branch it builds on, what is left out, "Checked on your CI Mac", the limit.
   7. Set the limit to $2 and **Approve**. **macOS dialog 1** (the publishing grant) appears.
   8. Watch the thread: the plan, the writer turns, the push, the CI run on the VM (about 10 minutes when the VM is free), and the checker's read of the diff.
   9. When CI is green, press **Open draft PR**. **macOS dialog 2** appears.
   10. On github.com open the draft pull request and read the changed files. Press **Ready for review**, then **Merge pull request**. It merges into the build branch, not `main`.
   11. Pull in GitHub Desktop, restart LocAI, and send Gemini 4 Neon one message in Interact. The card reads Proven.
   12. Run:

```bash
npm run probe -- --stage hub-build --sha $(git rev-parse HEAD)
```

   13. Export the job's diagnostics and send them to the planner, pass or fail.

   If it fails: stop, export, send. At most three attempts ($6).
   **Passes when** a draft PR exists that you merged, CI was green on it, and the model has zero gaps.

   **What the two macOS dialogs will say.** Both come from `scripts/github/keychain.swift` (action `approve-publish`, called through `scripts/github/credentials.mjs`). Both have the same title, the same fixed text and the same two buttons. They differ in the scope listing below the text, which is the exact JSON that `publisher.mjs` builds.

   Title: "Approve this exact LocAI publishing step?"

   Text: "Only approve if YOU started this in LocAI. A worker or local script cannot grant consent. LocAI publishes only to its own job branch (locai/job-<id>, or locai/issue-<n>-job-<id> for a ticket) or opens a DRAFT pull request; it never merges, tags, force-pushes or touches main. Review the exact scope below."

   Buttons: "Approve exact step" and "Deny". The dialog times out after 120 seconds and counts as declined.

   Before this gate the fixed text said `locai/issue-*`, though a job with no ticket (this one) pushes `locai/job-<id>`; the builder corrected the sentence before the push (house rule 2: the approval is bound to what it shows). The scope below still names the exact branch: check it.

   **Dialog 1, the publishing grant** (`authorize`, line 312). The scope below the text is a scrolling box of this JSON: `kind: "publishing-grant"`; `repository: tylerboor-gif/LocAI-Studio`; `issue` (null for this job); `jobId`; `branch: locai/job-<id>`; `baseSHA` (the commit the job builds on); `lane: ci-verified`; `environmentId: null`; `allowedPaths`; `dependencyChanges` (false unless you granted it); `spendLimitUSD` (2); `egress`; `expiresAt`; `contractSHA256` and `contract`; `scripts`; `spendDisclaimer: "Declared metadata only: provider spend is governed by existing economic authority and approved Unknown exposure, not a hard billing cap enforced by this publisher."`; and `effect: "Automatic checkpoint commits to this one branch only. No merge, tag, force-push, delete or main-branch write."`

   **Dialog 2, the draft pull request** (`approvePR`, line 631). Scope: `kind: "draft-pull-request"`; `repository`; `issue` (null); `head: locai/job-<id>`; `headSHA`; `target` (the build branch) and `targetSHA`; `title`; `body` (it names the green CI run and any steps not run, and says "No ticket."); and `effect: "Opens or updates a DRAFT pull request. No merge or issue closure."`

5. Also look. (a) The Mini transcript has "Show less". (b) A math message renders (katex 0.19.1). (c) The New models page shows Carbon and Hydrogen NOT "Wired in". Their contract and profile disagree, which is a gap now. It is grandfathered and carried to .5.

6. Send the planner the results.

---

# v6.8.8.4 Gate D and D3 - integrated means zero gaps; the one box shows its crew: built

**Status: built on Linux with tests. Not proven on Ty's Mac or the CI VM.** Commits: `200218ed` (Gate D code), `7a903c86` (D3 on the shared Select, allowlist shrunk), `7ed17824` (tests, a per-seat fix, gap sentences).

## D1. One function that says what is missing

- `integrationGaps(provider, id)` in `src/utils/modelIntegration.ts` returns the gap list. `integrationReport` has the same list plus what it could not check. The same list drives the New models page, the job's acceptance lines and the completeness test.
- It is composed from existing functions: `exactContractFor` and `geminiExact`; `temperatureFor`, `effortFor` and `thinkingFor` with their `basis`; `pricingAuthorityFor`; `publishedTextPrices` against the price log (`PRICE_CHANGES`) for the restated price and the log row; `profileFor` against the contract; `modelSelectable` over six chat surfaces (Compare is the sixth); the hand-kept name lists (`FALLBACK_CHAT` and the like); and `REQUEST_SHAPE_TESTS` with the release manifests.
- Gaps: `no-exact-contract`, `control-on-family-rule:<control>`, `control-on-fallthrough:<control>`, `price-unresolved`, `price-restated-mismatch:<field>`, `no-price-log-row`, `contract-profile-disagree:<field>`, `not-selectable:<surface>`, `name-rule-missing:<file>`, `no-request-shape-test`, `test-not-registered`.
- **"Wired in" means zero gaps.** `REGISTRIES_TO_TOUCH` and `PROVEN_BY_TESTS` are retired. The registries a job touches (`registriesFor`) are derived from the gaps, and "Proven" from the gaps and `REQUEST_SHAPE_TESTS`.
- **Grandfather file:** `src/data/integrationGrandfather.ts`, **44 models** with the gaps each had on 2026-11-30. Shrink-only. There are 47 Hub models. Fable 5.2 and Terra have zero gaps. The third is an audio model, which is not a chat model. The test fails on a new gap, a new model with any gap, and a listed gap that is now closed (it says to remove it).
- **Real gaps it found and did not fix** (all listed, per the plan):
  - Carbon and Hydrogen: `contract-profile-disagree:functionCalling` and `:hostedWebSearch`. Their profile says `unknown`; their contract names the tools.
  - `price-restated-mismatch` on `claude-opus-5-5` (input, output) and on `grok-4.7` (cached-input, output).
  - A bare `gemini-4-neon` (not on a roster, so not grandfathered): `no-exact-contract`, `control-on-fallthrough:temperature`, `control-on-fallthrough:effort`, `price-unresolved`, `no-price-log-row`, `not-selectable` on all six chat surfaces, `name-rule-missing` for `src/utils/gemini.ts`, `modelCapabilities.ts` and `modelContract.ts`, and `no-request-shape-test`. That is the job's work.
- **Requirement changed: none.** Registering a test needs no edit under `scripts/`. `suites.ts` and `planIntent.ts` are under `src/utils/bench/`, and `TEST_DISPOSITION.md` is under `docs/`. All three are outside the dependency paths, so a model integration touches none.
- **Generative models** (image, video and the like) report `unchecked`. The function accepts them and claims nothing it cannot check. Their contract is .5.

## D2. "Integrate with the Hub"

- On a New models card at "Ready to wire in" the main button is "Integrate with the Hub". It opens the one box prefilled. It goes through the existing brief hand-off `requestBriefJob` with `review: true`, target LocAI's code. Nothing starts or stages until Start.
- The acceptance lines are the gaps in plain words (`gapSentence`), at most 12, with "the completeness test passes for this model" last and once. The surfaces are one line. The brief file (the confirmed packet facts and their sources) goes as the one attachment.
- "Download the brief" stays as the quiet secondary action. It starts no job. The main button is disabled when there is no Hub to hand the job to.
- The card moves to "Wired in" only when a build has zero gaps (detected, not declared).

## Gate D additions from Checkpoint 2

- **The crew sentence: which of the two was wrong.** The draft was wrong. For a repository job, start seats the Lead and the writers (`hubCiLane` `repositoryCrew`), and the diff is read by the first seat on another provider from the writer (`diffReviewer`; the Lead in Ty's crew). A "Gemini checks" seat is dropped by start, so the draft named a seat that never ran. The job card was right. `crewLine` now says, for example, "Claude leads, GPT builds; your CI Mac checks each change and Claude reads the diff". The provider-sandbox lane, a crew with no other-provider seat ("and no seat on another provider reads the diff yet") and a Lead that builds alone each have their own wording.
- **"No checks yet" was the checks row** (no check results yet), not a seat.
- **The base line has its own heading,** "What the job builds on". "Repository copy staged" is about the staging only. The base line states the counts when they are zero: "0 uncommitted and 0 untracked files in your folder are not part of it". It says "is" for one file, and "(nor N ignored)" when there are ignored files.
- **The Go label** on both Go buttons (the shell's and the plan reply's) reads "Open the sheet · nothing is spent yet" on a staged repository job whose sheet is not approved. It reads as before once the sheet is approved, the plan changes, or the job is an ordinary one.

## D3. The one box shows its crew

- The one box shows each seat with its provider and model. "Change" opens `HubSeatChooser`, the one chooser, shared. The Team editor's own provider and model fields moved to the same component. No second chooser was built.
- `HubSeatChooser` is on the shared Select. Native selects in it were a design-rule violation once moved (the allowlist shrank by one). Select options gained `disabled`, with the reason kept (a provider that is not connected shows why).
- Each seat follows the Lead's pick until you change that seat; a seat you changed keeps your choice.
- Start takes `--provider-accent` from the Lead's provider (`data-provider-accent`). Its estimate and the roles it sends follow the chosen crew.
- The job panel's crew line comes from `crewLine` (`data-jp-crew-line`).
- "Set it up by hand" is unchanged. "Integrate with the Hub" uses the same crew display.

## Tests

Full dispositions are in `docs/TEST_DISPOSITION.md` ("v6.8.8.4 Gate D").

**New.**
- `tests/exact-models/v6884-integration-gaps.ts` (`COMPLETENESS_TEST`): every roster model has zero gaps or exactly its grandfathered ones; a new gap, a new model with a gap, a closed gap still listed and a listed model not on the roster each fail; request-shape test files exist and are registered; Carbon and Hydrogen show their disagreement; a bare `gemini-4-neon` shows its gaps; Fable 5.2 and Terra have zero; `acceptanceLines` at most 12 with the completeness line last; `registriesFor` derives from gaps; a generative id reports `unchecked`.
- `tests/hub-execution/v6884-gate-d-hub.ts`: the base line as its own entry; `SHEET_FIRST_LABEL` cases; `repositoryCrew` and `diffReviewer` (other provider, read-only first, never a local model, `openai` and `gpt` one provider); the crew sentences; `crewLine`.
- `tests/mounted-ui/v6884-gate-d-box.tsx`: the crew seat by seat; "Change" and a disabled provider with its reason; Start's accent, estimate and roles; per-seat follow; "Integrate with the Hub" prefill and nothing started; both Go buttons; the job panel line; the Team editor on the shared Select.

**Rewritten under rule 19.**
- `tests/mounted-ui/v6872-new-models.tsx`: `PROVEN_BY_TESTS` and `REGISTRIES_TO_TOUCH` retired. Carbon and Hydrogen are not Wired in (before: all four were). Stage 3's action is "Integrate with the Hub" (was "Hand to a builder"). The brief's registries come from the gaps. `hand_to_builder_says_source_changes` became `integrate_with_the_hub_is_the_primary_brief_is_secondary`. Added `integration_job_is_a_review_request_on_locai`.
- `tests/hub-execution/v6884-gate-c-hub.ts` (the base line always states the counts; before: a clean folder said only the commit) and `v6884-gate-c-drive.ts` (the base line is a `base` event).
- `tests/mounted-ui/v6875-gate6a.tsx` (job defaults sit under the crew seats), `v6875-gate7-tabs.tsx` (a Team member's model is read from the shared Select), `hub-product-truth.tsx` (Provider and Model are `div.hub-field` around the shared Select), `v6884-gate-c-box.tsx` (fixture: the crew carries its `seats`).

**Before-state failures.** The new files fail on the code before `200218ed`: `modelIntegration.ts` and `HubSeatChooser` do not exist, and the Go label, base heading and crew sentence read as they did. The rewritten files fail on their old expectations as listed in `TEST_DISPOSITION.md`.

**Found by the test owner and fixed before push** (`7ed17824`):
- The per-seat follow bug: a seat you had changed was overwritten when you picked a new Lead, and an unchanged one did not follow.
- A crew with no seats threw.
- Gap sentences said "it's" where a name was meant; they now read cleanly.

## Known limits

- A repository job is size large, so its Go is the job card's (`GoInPlace`), not the plan reply's. Both carry the new label.
- The dialogs' fixed text said `locai/issue-*`; corrected in `scripts/github/keychain.swift` before the push (it names both job branches).
- Not proven on a Mac: the one box, the sheet and both dialogs on screen, the CI run on the VM, and a real model integration end to end.

## CI

- Sandbox CI run 46523424712 on `2167ac19` (Gates A6, D and D3 together): failed. Receipt VALID: 5 pass, 3 fail, 0 not run, 1 not applicable (`evals-package-build`, NEEDS_FULL_XCODE, the new status).
  - Typecheck (`tsc -b`) and, from it, the production build: `src/utils/modelIntegration.ts` line 143, `arg` possibly undefined. The builder's pre-push typecheck was `tsc --noEmit -p .`, which does not catch it; fixed in `acb4ac1d` and the pre-push check is now `npx tsc -b` (RESUME).
  - Quick lane (FAIL, E1, base 9c1c6295): two tests pinned to replaced code, rewritten under rule 19 (TEST_DISPOSITION): `tests/mounted-ui/tai-companion.tsx` (the Mini conversation may import the shared UI blocks, already asserted a pure view, for Show less) and `tests/planner-routing/decisioning-provenance.tsx` (Team's model field is the shared Select).
  - Swift-only tests, the native build, browser-sim and design lint passed.
- Sandbox CI run 46528411204 on `1d2655e6`: success. Receipt VALID: 7 pass, 0 fail, 1 not run (the quick lane's verdict, ESCALATED, code E1, three escalations; base 9c1c6295), 1 not applicable (`evals-package-build`, NEEDS_FULL_XCODE). Quick lane: 430 files, 430 passed, 0 failed, 13 deferred. Swift-only tests 16 of 16; browser-sim 32 of 32; typecheck, build, native build and design lint passed. https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/46528411204

## Questions for Ty

1. Carbon and Hydrogen now read below "Wired in" until their profile matches their contract (.5). OK? Default: yes.
2. The two price mismatches (Opus 5.5 and Grok 4.7) are listed, not fixed. Fix them in .5? Default: yes.

## Carried to .5 (additions)

- Carbon and Hydrogen's profile against their contract (Question 1).
- The Opus 5.5 and Grok 4.7 price mismatches (Question 2).
