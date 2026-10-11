# LocAI Studio v6.2.1 — handoff

Built from Ty's v6.2 ZIP on 9 September 2026. This is the complete next-version tree, with compiled `dist/`, source, lockfile and updated docs. The original ZIP and synced project references were not modified. Git is not required.

## Run and test

Extract the whole folder and use your usual LocAI launcher (`npm ci`, then `npm run dev` for a fresh folder). Use the same browser profile and local URL/port as v6.2 to retain that browser's archive and keys. The compiled `dist/` is included, but opening its HTML directly does not provide the launcher/API proxies. Existing machine-specific launcher settings should remain on your machine; this ZIP contains no runtime data or credentials.

## What changed

- **Recovery:** all eight direct Chat/Code mounts use separate recovery keys. Messages, unsent text, configuration, draft image/file attachments, readable previously attached sources and transcript selection recover from a separate IndexedDB database. Streaming replies recover as interrupted; no request is resent automatically. Reset clears that conversation and its attachments. Navigation survives a refresh in the same tab. This is current-session recovery, not a new saved-chat sidebar or archive backup.
- **Navigation and Gallery:** KeepAlive mounts a page on first visit, keeps it mounted afterward, and skips unrelated parent updates while hidden. Internal state and background work continue. Gallery uses one batched metadata read and measures its viewport again on activation. The optional refresh key also correctly loads on first visit when absent.
- **Projects and Roundtable:** Projects has an Account page and New Chat above Answering. Limits are 50 shared Projects, 50 chats per answering provider per Project, 50 Roundtables and 50 sessions per Roundtable. Creation controls stay visible at capacity. These are storage capacities, not message/token/spending limits. Existing stores are not trimmed.
- **Models and tools:** new/unset Grok text defaults use 4.6 across direct Chat/Code, Compare, Projects, Roundtable and Hub. Explicit stored selections are preserved. Roundtable materializes the effective selection so its picker, rail and request agree. The existing exact-model capability registry is preserved: Grok 4.5 does not gain 4.6's Extra rung. Both Project and Roundtable compatible senders now pass the client-tool callback on Chat Completions, as well as retaining the Responses continuation path. This addresses tools missing from the actual request; it does not execute arbitrary JSON printed as prose.
- **Preview:** one host remembers separate targets per page/Project/Roundtable session/Hub job, and hides the target on Welcome. HTML/SVG render without scripts or external resources in a sandbox. CSV handles quoted fields/newlines; JSON expands progressively. Raw view, revision selection and complete-source downloads remain available. CSV display is limited to 200 data rows and 50 columns, JSON to 100 children per expanded node and depth 8, source display to 3,000 lines; download preserves the source. Interactive HTML scripts intentionally do not run. Existing Roundtable file cards remain; they were already present in v6.2.
- **Hub:** Tips render outside clipped view containers. A configured single worker can use the existing free direct-plan path without a Lead; progress readiness reflects that. Accepted work can resume to finish the job. A local-only Hub does not require a cloud key.
- **Local Scribe:** an optional installed Ollama model can draft a Hub task using selected files and project/task instructions. No model download, cloud fallback, app tools or direct file writes. One Scribe inference at a time, 12,000-character input bound, requested 8,192-token context/1,024-token output, `keep_alive: 0`, $0 API receipt and mandatory review. Diagnostics are separate from the Scribe queue. A large/unsuitable model still consumes local resources; actual model suitability and context handling need the live smoke below. Mac launcher failures now surface; Windows Ollama launch support was not added in this release.

## Verified here

- Full TypeScript check, version consistency and production Vite build pass.
- **12 offline regression groups pass**, including five budget scenarios: recovery/reset, interrupted requests, retained hidden state/background updates, scoped previews, quoted CSV and script-free HTML, exact-model controls, four surface/dialect tool loops with parallel replies and both usage callbacks, offline Ollama behavior, Scribe serialization/cancellation/unavailable model.
- Tests use isolated fake storage and mocked provider responses. No paid model calls and no user's archive were used. Sources and built assets are checked for the new wiring. Package integrity and file hashes are checked after packaging.
- Build warnings remain: large main JavaScript bundle and an ineffective dynamic import of the already-shared IndexedDB helper. These are not compilation failures. KeepAlive improvements do not eliminate initial bundle download/parse cost.

## Remaining smokes — Ty will run these

1. **Reload recovery (free):** type a distinctive draft and attach a small file/image in Chat and Code. Navigate away/back, then refresh. Confirm transcript, settings, draft and attachments return. Reset, refresh again, and confirm the old content stays cleared. A stopped/interrupted turn must not auto-send.
2. **Navigation/Gallery (free):** repeat the provider-to-provider chain with your 5.5k archive; type immediately on arrival. Gallery should show thumbnails before scrolling and still open an old item. Note any sticky typing or silent reload. Crash cause has not been proven; the release adds recovery and reduces avoidable work.
3. **Project/seat correctness (small paid call):** on a fresh Roundtable compare rail/picker defaults, then select Grok 4.5 and 4.6 and check the effort rungs. Run the small file-read/boat-name task in Projects and Roundtable. Check actual file-tool activity and trace totals, not just a model's claim. Existing configured models must stay selected.
4. **Preview and navigation (free):** open HTML/SVG, CSV, JSON and an existing file card. Switch provider/Project/Roundtable session/Hub job and return. Confirm the pane belongs to its origin, full-source download works, and Tips appear in each Hub view. Check New Chat placement and Projects Account.
5. **Hub/local Scribe:** create a single-worker job and check free Plan readiness; check an older Lead job too. Select an installed small Ollama model, give it a short task/small selected source, run, inspect the $0 receipt and draft, Accept, then resume to completion. Try Stop and offline/unavailable model; there must be no cloud fallback or direct write.

## Confidence and limits

The code compiles and the named offline regressions pass. Browser access was blocked because its required security policy could not be verified; no browser-policy workaround was used. Visual layout, real Chrome responsiveness, actual provider behavior, hardware/model performance, Windows and crash reproduction were not verified here. Ty explicitly accepted the remaining smoke tests. This handoff does not claim those results passed.

Recovery is a best-effort checkpoint (messages about every 500 ms, composer fields after 400 ms of quiet plus lifecycle flushes), not guaranteed preservation of the last keystroke during a process crash. Browser storage clearing/quota failures still matter; recovery failures show a notice. Recovery stores are separate from archive exports. Refresh restores conversations; it does not restart work or restore every generative workflow. The dollar/turn control is still not a global replacement for token, tool-round, history, file or storage limits.

## Resume for the next build

Start from this complete v6.2.1 folder. Read this file, `LocAI_START_HERE.md`, and Ty's new smoke results. Preserve the existing UI, per-model differences and transparent cost receipts. Investigate any remaining sticky navigation with real profiling before attempting broader rendering or bundle changes. Future work: durable multi-chat library only if wanted, broader local-resource scheduling, and richer Hub/Project workflows after live results. Do not redo these changes or treat historical v6.2 limitations as current test results.
