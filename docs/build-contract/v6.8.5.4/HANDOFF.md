# v6.8.5.4 — qualification failure recovery

**QUALIFICATION FAILED / NOT RELEASED · OWNER ACCEPTED observations**

Original full run: 334 executed, 325 passed, 9 failed. Recovery is limited to stale contracts and current release metadata. Focused tests do not qualify the candidate; independent full requalification requires separate authorization. #53 OPEN/deferred; #56 OPEN/lint FAIL. See [original report](../../qualification/v6.8.5.4/FINAL_QUALIFICATION.md).

# v6.8.5.4 Refinement Pass — builder handoff

**BUILDER IMPLEMENTATION COMPLETE WITH DOCUMENTED HUB DEFERRAL / OWNER CANDIDATE REVIEW PENDING / GRID AND FINAL QUALIFICATION NOT RUN.**

The owner accepted Gate C on October 25 and directed completion of the remaining builder work, with an explicit stop before the test grid or final qualification. This is that stop. New header/stage/Mini presentation and Roundtable context are supplied for review; they are not silently marked owner-accepted.

## Frozen source

- Branch: `feat/v6.8.5.4-refinement`, from qualified main `d0d916d83069d12d6ed760fd1b15cea0585031ba`.
- Final source/test checkpoint: **`888bf8b76a53179fbc28caf633826f20a219b2fa`**.
- Git tree at that checkpoint: **`7f1b0194db2fe2f5caf00e6345cd6f1f1bd095e7`**.
- Builder source/test digest: **`2b1fdc25d0f402f203024339bcab88a856f6cdd65f702ab2e669a9d74f24a6cc`**, 1,293 tracked entries. [Exact file hashes and algorithm](gate-g/evidence/frozen-source-identity.json). This explicitly excludes docs/**, BUILD_STATE.md and RESUME.md; it is a reproducible builder digest, not an independent qualification or promotion identity. The script accepts HEAD and reads immutable Git blobs.
- All final focused reports record this SHA and **dirty=false**, before documentation-only closeout. Later handoff commits change only documentation. The full working-tree runner hash is separate and preserved in the reports.
- Package, lockfile and APP_VERSION remain **6.8.5.3**, as the plan requires until candidate acceptance and mechanical bump authorization. The explicit **6.8.5.4 regression manifest is prepared**, with all 17 permanent suites still blocking and five new regression files. No version, dependency, release-summary or historical qualification evidence was promoted.

Review checkpoints this turn: `b682a57` bounded lint; `e385706` final B presentation; `1ca8e61` Hub investigation/deferral; `eddc291` compact ticket context; `888bf8b` regression manifest. All source checkpoints were pushed. Final documentation closes the handoff on the same branch.

## Gate disposition and review

| Gate | Current outcome |
|---|---|
| S | Qualified baseline preserved; dedicated worktree/branch |
| A | Earlier owner-native acceptance retained, including bounded continuation and the requested “What's up?” wake cue. No new Linux acoustic acceptance claimed |
| B | Latest surgical correction implemented: two-line greeting/date on actual horizon centerline, 15-second cadence, visualization-only lift, more opaque Mini buttons. New owner review pending |
| C | **Owner checkpoint PASS this turn**. Shared Stop, slash discovery, fallback Stop, emergency route and diagnostics rehome retained |
| D | Compact linked-ticket context and truthful latest-reply attachment implemented and focused-verified; new owner visual review pending. Whole-room findings remain deferred under #63 |
| E | Bounded investigation documented; representative populated owner profile unavailable, cause unproven. **DEFERRED**, no speculative Hub patch |
| F | Current lint **325/205 → 321/205**, four errors removed. #25/#61/#24/#54 previous verification and authorized closures retained |
| G | Integration, focused checks, draft changelog, regression manifest, issue register and handoff complete to the requested pre-grid stop. Version bump/owner acceptance/independent qualification remain future stages |

[Full TAI light, 3440×1440](gate-b-refinement/screenshots/light-3440-tai-companion.png) · [Full dark](gate-b-refinement/screenshots/dark-3440-tai-companion.png) · [Mini light](gate-b-refinement/screenshots/light-mini.png) · [Mini dark](gate-b-refinement/screenshots/dark-mini.png).

[Roundtable compact](gate-d/screenshots/light-1440-collapsed.png) · [Roundtable narrow](gate-d/screenshots/dark-800-collapsed.png) · [Pending draft](gate-d/screenshots/light-pending.png).

B screenshots are actual software WebGL at Low quality selected through existing controls, with reduced motion; no default changed. Both themes/Companion/Tuning at 3440/1440/1100/800: zero measured header/stage center error and no overflow. Full visualization rises 16.147–30.882 px while the composer top and visualization frame dimensions change **0 px** in the controlled same-page before/after comparison. The reduced-motion stale painted ring is corrected by one redraw on invalidation, with no continuous animation. [B source/evidence/limits](gate-b-refinement/README.md).

Roundtable is 29.188 px collapsed in both themes at pane widths 574/234/206 px, with bounded expanded content. Actual browser handoff checks preserve an existing draft, keep the pending seed reachable after Unlink and append without sending. [D source/evidence/limits](gate-d/README.md). [Hub investigation](gate-e/README.md). [Maintenance](gate-f/README.md).

## Final focused checks on the clean frozen source

**10 selected files freshly executed / 10 PASS / 0 FAIL / 0 reused / 0 skipped / 0 unknown / 0 not run.** These are three narrowly filtered builder invocations, not a release grid or independent qualification. Version/typecheck/production build also PASS, exit 0.

```text
node scripts/run-suites.mjs --suite mounted-ui v6835-horizon-lifecycle v6853-horizon-phase-continuity v6854-test-lab-header v6854-ticket-context v6854-composer-safety v6853-tai-host-lifecycle v6853-d2-navigation roundtable-presentation-scope --no-cache --report-dir /workspace/artifacts/LocAI-v6854/frozen-mounted
# exit 0, 8/8 files PASS
node scripts/run-suites.mjs --suite storage-integrity v6854-sanitizers --no-cache --report-dir /workspace/artifacts/LocAI-v6854/frozen-storage
# exit 0, 1/1 PASS
node scripts/run-suites.mjs --suite bench-integrity permanent-suites --no-cache --report-dir /workspace/artifacts/LocAI-v6854/frozen-manifest
# exit 0, 1/1 PASS; registry validation, not execution of the 17-suite manifest
npm run build
# exit 0: version check, tsc -b, production Vite build
```

The [source changed-file inventory](gate-g/evidence/changed-source-files.txt) is frozen against the baseline. Raw per-file logs, commands, timings, summaries, exit receipts and build log: [gate-g/evidence](gate-g/evidence/). The original development build failure is preserved too: one missed shared App attachment callback returned void, and native ErrorOptions were outside the ES2020 type library. Both were corrected in product code, then the final clean source passed. Earlier browser exploration/harness failures and inherited narrow-layout limits are documented in B/D; they are not hidden behind these final focused passes.

## Cross-surface evidence and limits

| Contract | Evidence / practical limit |
|---|---|
| One app-wide TAI/controller/history through routes | Frozen host-lifecycle and navigation tests PASS; earlier Gate C mounted/browser receipts retained. No second host, session, composer or renderer introduced |
| Full/Mini Stop, drafts, slash routes and pending consent | Owner C PASS; frozen composer-safety scenarios PASS. No native microphone or provider is started by the browser fixtures |
| Native ambient/engaged truth, cue and follow-ups | Prior owner A acceptance and its native/adapter receipts retained; no subsequent native/voice/provider behavior edits in this turn |
| Header, tabs, real stage/horizon placement, Mini chrome | Current B actual-browser matrix + lifecycle/phase-continuity regressions PASS; Mac GPU review is owner-dependent |
| Surface Field, orb/ring proportions, Hex Tunnel and phases | Frame width/height unchanged; phase/lifecycle/navigation regressions PASS; shaders and phase integrators untouched |
| Camera/screen authority and egress | Existing look/controller paths unchanged; composer-safety mounts the real pending confirmation. Earlier C direct-look receipts retained, not counted as new final files |
| Roundtable data/export truth | Mounted actual latest-reply and durable Unlink checks PASS; shared presentation-scope regression PASS. Export path untouched; earlier #61 verification/closure retained |
| Hub history and economic readiness | No Hub/wallet/ledger/provider patch; source trace + empty diagnostic comparison only. Representative history benchmark deferred |
| Lint | Both full inventories exit 1; **321 errors / 205 warnings remain**. No whole-source lint PASS |

Swift simulations remain **NOT RUN** here: no Swift compiler. Prior owner native acceptance does not imply Linux native simulation PASS. The final runner environment probe reports **nested Node denied: EPERM** under the updated sandbox; the selected ten files and build still executed successfully. A future independent session must check its own required environment capabilities. Build retains existing chunk/dynamic-import warnings. No paid-provider, microphone, camera or screen capture was performed for this handoff.

## Issue register and external updates

| Issue | Disposition |
|---|---|
| #25 / #61 / #24 / #54 | Previously VERIFIED ALREADY FIXED and CLOSED under explicit owner authority; receipts preserved. No duplicate closure |
| #71 | New B correction implemented; stays OPEN pending newest owner visual review |
| #63 | Presentation corrected; whole-room findings still deferred, stays OPEN |
| #53 | Representative populated profile unavailable / cause unproven; stays OPEN |
| #56 | Four current lint errors corrected; remaining debt stays OPEN |

The additional GitHub status comments for #71/#63/#53/#56 are now **POSTED**, with all four issues retained OPEN. An initial automatic approval rejection found insufficient clear authorization; the owner then explicitly wrote “I authorize you to post/update git with your notes,” resolving that block. [Posted comment URLs/IDs and read-back states](gate-g/evidence/issue-updates-posted.json); [prepared text and authorization history](gate-g/evidence/issue-update-drafts.json). The branch push succeeded too. Prior #25/#61/#24/#54 verification closures remain untouched.

## Stop and continuation authority

**STOP HERE. Do not run the complete test grid or final qualification. Do not spawn an independent qualifier.** The owner explicitly requested this boundary.

The next owner action is review of the newest B/D candidate. After acceptance and authorization, mechanically bump package/lock/type version authorities to 6.8.5.4, update candidate identity/changelog, freeze that exact source SHA/tree/fingerprint and hand it to a **separately authorized independent qualification session**. Do not reuse this builder's focused counts as qualification. The later authorization to post issue comments covers those notes only; it does not authorize the grid or a version/release promotion.

No merge to main, release tag, public GitHub Release, packaged release or official RELEASE designation is authorized or performed. The qualified v6.8.5.3 baseline and all historical evidence remain recoverable and untouched.
