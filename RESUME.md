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

## Next: session 3

Eyes and context (PLAN, item 3), from this branch's tip. No Swift.

## For the milestone grid at the end of the build

E1 (broad change) from session 1: `tests/support/evidence.ts`, `scripts/run-bundled-test.mjs`, `src/utils/bench/suites.ts`. You dispatch the grid once, at the build's end.

## Questions for Ty

1. **Grok's voice model.** LocAI connects with `grok-voice-think-fast-2.0`. xAI's pages on 12-22 name `grok-voice-3.0` as current (`grok-voice-latest` points to it), call `grok-voice-2.0` deprecated, and do not list ours. If Grok Realtime still connects for you, nothing is urgent. Should session 3 move it to `grok-voice-3.0`? The listed price is the same, $0.08 a minute.
2. **Music, TV and Spotify have the same first-question fault** (their scripts end at 10 s, `MediaModule.swift`). It needs Swift, and this session was the build's one Swift change. If you have already allowed them, you will not see it. Leave it for v6.9?
3. **Voice previews and Cloud voice sessions.** A preview plays with that switch off: your kickoff named only Zero-egress as its gate. Keep it so?
