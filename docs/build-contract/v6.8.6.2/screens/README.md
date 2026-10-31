# v6.8.6.2 browser evidence — fixture data, owner acceptance pending

Real Chromium screenshots of the v6.8.6.2 surfaces in the running LocAI app, both themes at 1440 / 800 / 390 px.
`index.json` lists every image with its theme, width and surface, plus page errors and horizontal overflow per page (none).
Fixture data only: a dedicated fixture launcher (`fixture-launcher.mjs`: native, Shortcuts, calendar and TTS twins, temp
memory and Activity stores), never the owner's calendar, notes, shortcuts, memory or voices. These prove layout and wiring,
not macOS behavior or owner acceptance.

| Surface | Files | How |
|---|---|---|
| Turn verification chip: Verified; Unverified with its one line | `chip-verified-*`, `chip-unverified-*` | the real `TaiConversation` + `TaiVerificationChip` mounted in the running app page with a fixture session (a live TAI session cannot start in Linux Chromium) |
| Duplicate-guard question | `duplicate-ask-*` | same fixture-session mount |
| Shortcut tool-card questions; effect chip and "Add tool details" | `toolcard-questions-*`, `shortcuts-panel-*` | live Shortcuts panel (fixture folder) |
| What TAI can do (Let TAI decide, switches) | `capabilities-*` | live TAI Tuning area |
| TAI Activity (list, detail, undo asks first) | `activity-*` | live TAI Tuning area; entries made through the app's own dispatcher (fixture Notes save verified by the fixture "TAI Read Note", a duplicate stop, a fixture calendar event) |
| TAI memory: Verified badge | `memory-verified-*` | live memory panel (Diagnostics → TAI memory) |
| v6.8.6.2 Smoke (temporary), Round 2 | `smoke-panel-*` | live rail fold (removed at Gate H) |
| Check 6 event preview (nothing written until Create) | `smoke-check6-preview-*` | live rail fold, Prepare clicked (Gate S R1, CAL-01) |
| Conversations: retention and history in the rail's card style | `conversations-*` | live rail (Gate S R1, UX-01) |
| Reserved shortcuts: Installed / Missing / Not checked | `shortcuts-panel-*` | live panel; this fixture has every reserved shortcut, so all say Installed; Missing with its recipe is proved by the mounted test `v6862-tool-cards.tsx` (Gate S R1, UX-02) |

Not captured here: Track I's New Models multi-select and batch approval card (this rig has no discovery fixture; Track I's
mounted test `tests/model-discovery/batch-integration.tsx` covers them).

Re-run (fixture only):

1. `node docs/build-contract/v6.8.6.2/screens/fixture-launcher.mjs`
2. In another terminal: `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5179 --strictPort`
3. `node docs/build-contract/v6.8.6.2/screens/capture.cjs http://127.0.0.1:5179` (Playwright and Chromium preinstalled;
   `ONLY=dark-390` captures one combination)
4. Stop both servers afterwards.

Narrow windows: below 600 px, "What TAI can do" and "TAI Activity" use the voice studio's established rule (the navigation
column steps aside while the area is open). Other TAI Tuning areas keep the existing narrow-shell layout.
