# v6.8.5.4 Gate S — baseline and acceptance matrix

Baseline: GitHub main resolved 2026-10-24 America/New_York to d0d916d83069d12d6ed760fd1b15cea0585031ba, exactly the requested merge. Qualified b869676 is an ancestor; `git diff b869676 origin/main -- src scripts tests package.json package-lock.json` is empty. Qualified fingerprint: 5fbce0aa009673f8bad75eaa075fa0ed132b929a48cf97998dd7e2234e3dc36e. Version remains 6.8.5.3.

Isolated worktree `/workspace/LocAI-v6854`, branch `feat/v6.8.5.4-refinement`. Read BUILD_STATE, RESUME, Gate F recovery and handoff, E reissue/amendments and owner receipts. Historical promotion-pending copy predates PR #72 merge; preserved rather than rewritten. Read current issues/comments #71/#63/#53/#56/#25/#61/#24/#54 (external read snapshots under `/workspace/artifacts/LocAI-v6854`).

| Gate | Source inventory | Focused acceptance / disposition |
|---|---|---|
| A | Voice/Ambient.swift, VoiceModule.swift, appleSpeechAdapter.ts, ambient store, useTaiHorizon | Native simulation + adapter playback/lifecycle/consent tests; stop for real Mac wake/follow-ups/timeout |
| B | TestLabShell, LocalSurfaceHeader, TipsSlot, WelcomeLauncher, TaiCompanion, header/stage CSS | One publisher, sibling navigation/greeting, 7 s cadence; owner visual stop |
| C | LabComposer, TaiCompanion, Tuning/Diagnostics | Reachable Stop before duplicate removal, slash discovery, draft/route truth; owner Full/Mini stop |
| D | HandoffBanner, RoundtableWorkspace | Compact ticket context; latest-reply scope; #63 remains open for synthesis |
| E | HubWorkspace, hub.ts, hubStartupMetrics | Representative measured RCA; no speculative optimization or owner-history changes |
| F | ESLint inventory, EvidenceDisclosure, export, Roundtable editor, TAI rail | Bounded lint; owner says verification items user-verified: close #25/#61/#24/#54 only after corresponding source/test checks pass (overrides plan default no automatic closure) |
| G | Current handoff and release records | Owner candidate acceptance before version bump; separate qualification authorization |

No full grid, native hardware acceptance, provider calls, merge, tag, release or financial changes. Preserve all historical evidence. First required checkpoint stop is Gate A; subsequent implementation resumes after owner native speech smoke.
