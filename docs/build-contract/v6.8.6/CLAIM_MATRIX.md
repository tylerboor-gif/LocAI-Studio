# v6.8.6 — claim matrix

Each v6.8.6 claim, the focused test files that prove it (Linux simulation, fixture, or source-static), and its owner-Mac evidence from Gate S (`smoke/round-*.json`) or the remaining checklist (`OWNER_MAC_SMOKE.md`). Test claim ids appear in each `proves(...)` call. "fixture only" means no owner-Mac evidence was required by the plan.

| Claim | What it means | Test evidence | Owner-Mac evidence |
|---|---|---|---|
| `v686.shortcuts_runner` | LocAI Senses runs shortcuts: heartbeat, deadline, cancel, one at a time, typed failures, RTF → text | v686-shortcuts.ts (sim A1–A22, twin) | Checks 2, 5, 6, 14 PASS (rounds 1–2) |
| `v686.apple_cloud_lane` | Apple Cloud (PCC) through the TAI Cloud shortcut | v686-shortcuts.ts, v686-cloud-lanes.ts | Check 3 PASS round 2 (2.4 s) |
| `v686.macgpt_selected` | MacGPT card / TAI ChatGPT lane | v686-cloud-lanes.ts | Check 4 PASS round 2 (1.8 s) |
| `v686.cloud_lanes` | Lane wrapper: explicit and automatic escalation through the real router | v686-cloud-lanes.ts | Check 7 PASS round 3 |
| `v686.cloud_triggers` | Escalation phrases and the auto-escalate preference | v686-cloud-lanes.ts | OWNER_MAC_SMOKE items 1, 3 |
| `v686.cloud_receipts` | Receipt fields: destination, inclusion flags, timing | v686-cloud-lanes.ts | Check 7 PASS round 3 |
| `v686.cloud_data_policy` | No pixels to cloud lanes; prompt budget and scrub | v686-cloud-lanes.ts | fixture only |
| `v686.cloud_fallback` | Typed lane failures fall back locally, plainly | v686-cloud-lanes.ts | Check 5 PASS (typed failure) |
| `v686.cloud_speech` | Honest spoken disclosure for cloud turns | v686-cloud-lanes.ts | OWNER_MAC_SMOKE item 1 |
| `v686.deliberating_state` | Deliberating visual state and footer label | v686-deliberating.tsx | Check 8 owner PASS round 2 |
| `v686.hot_mic_precedence` | Hot-mic marker stays visible in every state | v686-deliberating.tsx | Check 8 owner PASS round 2 |
| `v686.spoken_bridge` | Bridge line after 1.5 s | v686-deliberating.tsx | OWNER_MAC_SMOKE item 1 |
| `v686.owner_shortcuts` | Discovery from the TAI folder; run by voice | v686-owner-shortcuts.ts | OWNER_MAC_SMOKE item 4 |
| `v686.shortcut_approval` | Approval enforced at execution (Not approved / Ask first / Run freely) | v686-owner-shortcuts.ts, v686-shortcuts.ts | OWNER_MAC_SMOKE item 4 |
| `v686.shortcut_recipes` | Recipe card + Open in Shortcuts | v686-owner-shortcuts.ts | OWNER_MAC_SMOKE item 5 |
| `v686.synced_shortcuts` | iPhone-synced shortcuts appear; iPhone-only actions fail with their own message | v686-owner-shortcuts.ts | fixture only |
| `v686.tai_only_boundary` | Hub/Roundtable/build-crew/tool-loop never reach shortcuts | v686-shortcuts-boundary.ts | source-static |
| `v686.mic_picker` | Microphone picker, iPhone mic, route resolution (preferred-is-default / explicit), fresh validated graph, kept preference, bounded recovery, input-silent | v686-mic.ts (sim E1–E15) | Default-matched iPhone route: owner conversation PASS (round 4, 21 results). Explicit iPhone route: OWNER-MAC VERIFY (round-5 fix) |
| `v686.echo_test` | Echo-cancellation test and blocked combinations | v686-mic.ts | Check 10 PASS round 1 |
| `v686.iphone_senses` | Desk View; "look at my phone" asks which | v686-iphone-senses.ts | Check 11 owner PASS; OWNER_MAC_SMOKE item 6 |
| `v686.iphone_mirroring` | iPhone Mirroring as a look-only target | v686-iphone-senses.ts (sim G1–G5) | Owner PASS on `25b203c` (round-3 fix) |
| `v686.macos27_readiness` | Build stamp, rebuild on OS/SDK change, LOCAI_SDK_27 flag, context fallback | v686-macos27-readiness.ts | Check 1, 13 PASS |
| `v686.closeout` | Temporary smoke panel removed; evidence kept | v686-closeout.ts | — |

All nine focused files are listed in the 6.8.6 release manifest (`src/utils/bench/suites.ts`). The 17 permanent suites remain release-blocking.
