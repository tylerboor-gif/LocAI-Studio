# v6.8.8.11 session 2: your 10-minute Mac check

## Before you start

1. Pull `claude/beautiful-dijkstra-5j1qyg` in GitHub Desktop and restart LocAI's launcher. **Until it restarts, Save appearance refuses the new sliders and voice previews do not answer.**
2. The first start rebuilds all four of LocAI's Mac apps, once. Let it finish. macOS may ask for permissions again; no later session of this build changes Swift.
3. Cost: about $0.001 in all (two clips). 0 private-cloud calls.

## The check

| Minutes | Do | Expect |
|---|---|---|
| 1 to 4 | TIA › Companion › Visuals. In the preview, play **Handover note**, **Check-up running**, then **Dreaming** (one loop is 28 s) | Amber on Projects; an emerald sweep; then her light sinks, colours cross her while her shape shifts, and she settles to indigo |
| | While Dreaming plays, move the three **Dreaming** sliders, then **Save appearance** | Each changes her at once. The line says Saved |
| 4 to 6 | TIA › Voice › **Cloud voice previews**: play one Gemini voice, then the same again. The same for one Grok voice | The first play takes a few seconds and names its price. The second plays at once and reads "Cached on this Mac · $0" |
| 6 to 9 | Abilities › This Mac: with Finder and the browser tab on, press **Test permission** on each | macOS asks. Take your time (up to 28 s) and choose Allow; the card says allowed. An app that is closed is not asked |
| 9 to 10 | Ask her "what files do I have selected?" | A quick answer, no question from macOS |

If it runs tonight: while sleep runs, the stage's node and Mini both read **Dreaming**.

## Status and links

- Branch `claude/beautiful-dijkstra-5j1qyg`. Not released. Not merged.
- CI: [50974692110](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/50974692110) on `31501cfd` is green (1 min 50 s). The large run before it, [50972852047](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/50972852047) on `f0bc8d93`, passed 437 of 438 files and all 24 Swift tests; the one red was a test's own fault, fixed.
- Report [GATE_S2](docs/build-contract/v6.8.8.11/GATE_S2.md); plan [PLAN](docs/build-contract/v6.8.8.11/PLAN.md); gate by gate [BUILD_STATE](BUILD_STATE.md).

## Now: session 3 (in progress)

Kickoff [SESSION_3](docs/build-contract/v6.8.8.11/SESSION_3.md), from `4e736c90`. No Swift. Its gates go up with `[skip ci]`; one CI run at its close.

## Ty's rulings (12-22, at session 2's close)

1. Grok Realtime moves to `grok-voice-3.0` (same $0.08 a minute) with all 28 built-in voices: session 3, Gate 0.
2. Music, TV and Spotify's first-permission timeouts (`MediaModule.swift`): v6.9. No Swift in sessions 3 to 5.
3. Voice previews with Cloud voice sessions off (only Zero-egress gates them): kept as built.

## For the milestone grid at the end of the build

E1 (broad change) from session 1: `tests/support/evidence.ts`, `scripts/run-bundled-test.mjs`, `src/utils/bench/suites.ts`. You dispatch the grid once, at the build's end.

## Questions for Ty

None open.
