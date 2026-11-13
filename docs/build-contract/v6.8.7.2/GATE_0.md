# v6.8.7.2 Gate 0 — Ground

Base: `main` at `1033685ba3f80160417e8ba742660066788e2977`. Inputs: Ty's `ci` and `browse-b` receipts on `5ccacf9a`
(#101, comments 6834730110 and 6834815334). ci: 8 pass / 2 fail. browse-b: 11 pass / 2 fail.

## Pre-flight and SDK dump

`sandbox-ci.yml` gains two steps that never fail the job. One builds the plan's one-test package and runs `swift test`,
printing `LOCAI EVALUATIONS PREFLIGHT: PASS|FAIL` and `xcode-select -p`. The other prints the public interface of
`Evaluations` and the Foundation Models language-model excerpts between `LOCAI SDK DUMP` markers. The results go at the
top of `RESUME.md` when the first run reports.

## v6.8.7.1 leftovers (probe first, one cause each)

| # | Receipt | Cause found | Change |
|---|---|---|---|
| 1 | `browser-sim-mac` · `WEBCRYPTO_HOOK_MISSING` (`storesAttached 0`, `storesMissingHook 1`, `keyRequests 2`) | On macOS 27.2.1 the data-store hook (`_setDelegate:`) is gone. WebKit still asked twice, so the second route (the navigation-delegate method, answered from memory) works. The check failed because it required the hook. Whether a keychain item was also created was never measured. | The check now reports requests per route (`keyRequestsStoreDelegate`, `keyRequestsNavigation`), which private selectors exist, and whether a "LocAI Browser WebCrypto Master Key" item exists before and after the run. It checks existence only, with `security find-generic-password` without `-g`/`-w`, so the secret is never read. **Pass:** an in-memory route answered, the page stored its key, and no keychain item exists. An item left by an earlier build fails as `KEYCHAIN_ITEM_FROM_EARLIER`, with advice to delete it. If WebKit still creates an item, `KEYCHAIN_ITEM_CREATED` names it, and the next corrective is the guard (pages can't persist keys). |
| 2 | `browse-takeover` · `WRONG_CODE` (`STEP_NOT_PAUSED`; "stale-observation … (unknown-observation)"; 5 clicks reached the launcher) | After the pause, LocAI Browser checked staleness in a fixed order. The look had left the app's three-slot observation cache, so "unknown-observation" was reported before owner input was compared. | Owner input during the pause now wins over every other reason, in the app and in its twin. The twin now also keeps only three looks, as the app does. A twin test reproduces Ty's exact receipt without the fix and passes with it. |
| 3 | `browse-fresh-answer`: three parallel pages all partial at ~12.7 s | Hypothesis: hidden readers are not in a window, so WebKit never reports "finished loading" for them, while their text arrived in about a second. | Probe and fix together. After commit, the reader watches `document.readyState` and reads on "complete", or on "interactive" held for 1.5 s, as well as on `didFinish`. Each page reports `readOn` (`did-finish`, `ready-complete`, `dom-interactive`, `deadline`) and `readyState`, so the next receipt confirms the cause or names another. |
| 4 | `qwenFirstWordsMs` 15,511 (3.9 s and 7.9 s on earlier tips) | Not yet measured: the probe timed the whole generate call only. Likely a longer prompt, since more pages are now read (partial reads arrived in v6.8.7.1.3). | The probe now reports `qwenStartedMs` (queue), `qwenPromptTokens`, `qwenPrefillMs`, `qwenPrefillTokensPerSec` and `promptChars`. A regression fix waits for these numbers. |

## Carried debt: apple-bridge

Ty's receipt carried only "timed out: TAI". v6.8.7.1.1 added the session state and last events to the timeout message, but
the probe read the wait from the assertion line after it had been cut to 200 characters. The quick lane now takes the wait
line (up to 400 characters) from the full output (`timedOutWait`, `test-verdict.mjs`), so the next `ci` or `insights-a`
receipt shows where the turn stopped. The test already runs on its fixture helper on every platform (`LOCAI_TAI_SPEECH_FIXTURE`
selects both the speech fixture and the native fixture broker), and its assertions and timeouts are unchanged.

## Exact token counts (D10)

LocAI Senses gains `appleModel.countTokens`, with up to 64 texts per call. It uses `SystemLanguageModel.tokenCount(for:)`
on the macOS 27 SDK and returns `unsupported` without it. `context/appleCounts.ts` asks once per pack for every text the
packer counts, then packs with those counts. Apple-route packs (Apple brain, web lookup, Shelf) now use it. Anything it
can't count keeps the labelled estimate. The fixture twin returns `unsupported` unless a test asks it to count.

## Ollama (D13)

See [OLLAMA_INVENTORY](OLLAMA_INVENTORY.md).

## Blocks (D14)

`Verdict`, `Meter`, `Trend`, `Donut`, `Tabs` and `Segmented` are in `src/components/ui`, styled only in
`78-ui-blocks.css`. Each works in both themes, has keyboard and screen-reader support, eases in once, and honours reduced
motion. The mounted test is `tests/mounted-ui/v6872-insight-blocks.tsx`.

## Quick lane (Linux, `4d5c669` plus the evals path fix)

- 25 always-on and 215 change-impact tests. E4 deferred 85 to the milestone run.
- 24 files failed on the first run. 22 of them came from one cause: tests that bundle the launcher couldn't find
  `evals/skills.json` next to the bundle. The evals service now reads the package from the launcher's root, on first use.
  On re-run, 21 of those pass.
- `tai-senses` is NOT RUN here (no Swift toolchain), so it counts as a failure. The sandbox Mac covers it.
- `gallery-radial-preview` reads commit `94815e99`, which this shallow clone lacks. It fails the same way without this
  build's changes (environment).
- `apple-bridge` passes on Linux, as before.
- `v6821-contained-profile` failed only while files were being edited (dirty tree). It passes on the clean tree.
