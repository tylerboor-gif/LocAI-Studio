# Gate E — Hub first-entry investigation

**DEFERRED — REQUIRES REPRESENTATIVE OWNER PROFILE. No Hub performance patch.** This closes the bounded builder investigation with an explicit evidence limit; it does not close #53 or claim the owner symptom fixed.

The current GitHub #53 body was re-read October 25. Its owner disposition remains OPEN / OWNER-DEFERRED, with no representative current Mac trace or attached profile in the issue/comments. The original 8.96-second recording is not an eight-second JavaScript stall. No copy of the owner's populated history is available in this workspace. No real history was cleared, imported, truncated or otherwise changed.

## Source trace and uncertainty

HubWorkspace requests the existing job, project, preset and ledger stores. ensureJobsLoaded reads/decodes/normalizes jobs, constructs job/role wallet references, hydrates strict sequential groups of 32 before readiness publication, projects economics once, then flushes ledger projections. The existing bounded hubStartupMetrics phases and first-useful-frame callback remain unchanged. Previous 35-job synthetic tests protect wallet-before-ready ordering; they are historical contract coverage, not representative current performance proof and were not counted as a new measured owner profile.

Decode, wallet waves, initial projection, repeated publication and rendering remain plausible suspects. No representative causal bottleneck has been identified. **No financial readiness shortcut, hydration reordering, provider/ledger change or viewport redesign was made.** Same-profile before/after improvement is inapplicable because no patch was justified.

## Available diagnostic comparison

A disposable **empty Linux Chromium/software-renderer profile**, five fresh contexts and one warm return per context, exercised the actual navigation. Instrumentation lives only in the browser harness: captured click request; first observed Hub DOM insertion (a proxy, not a React effect mount timestamp); committed visible root; first empty-list publication; double-rAF opportunity; existing startup phase scalars; bounded Long Tasks and >50 ms frame gaps. Every profile has zero jobs and zero wallet references. The first list is the empty-state placeholder, not a populated history publication. Warm samples retain the original startup metrics; they do not claim a second hydration.

| Click-relative event | Cold median [range], ms | Warm median [range], ms |
|---|---:|---:|
| Visible workspace arrival | 298.5 [110.2–431.4] | 213.4 [167.5–285.2] |
| Empty list publication | 352.1 [133.9–524.2] | 213.4 [167.5–285.2] |
| Double-rAF opportunity | 1868.4 [1413.0–3777.7] | 316.1 [208.3–427.8] |

Observed cold Long Tasks reached 2708 ms and frame gaps 1816.6 ms; warm maxima were 288 / 299.9 ms. These are whole-browser-thread observations with no stack attribution. This software graphics/dev-server environment was also doing builder/browser work; these samples are **not a clean representative benchmark**, paint-completion measurement, Mac regression or cause attribution. The large variation itself prevents a defensible optimization claim. They establish that empty-phase timings must not be confused with total UI entry or populated-history work. All raw phase samples, mount/navigation timestamps, Long Tasks and gaps are preserved in [empty-warm.json](evidence/empty-warm.json); [summary](evidence/summary.json) records medians, ranges and per-sample maxima. No provider/native generation, launcher POSTs or page errors occurred. Harness exit 0.

## Future continuation, without blocking this bounded build

On a **copy** of a representative populated owner profile and an empty comparison on the same Mac/browser/source: record job/task/wallet/ledger counts without private contents; navigation, actual component mount, job decode, wallet and projection phases, first populated-list publication and useful frame; collect attributed Long Tasks/frame gaps; repeat cold/warm samples with other builder work stopped. Preserve economic readiness, history and evidence. If a repeatable avoidable bottleneck is isolated, propose one narrow patch and measure the same profile before/after. Otherwise retain MONITOR/DEFERRED. #53 and independently parked #3 remain open; #43 remains separately owner-accepted.
