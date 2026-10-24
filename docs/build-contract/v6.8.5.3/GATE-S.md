# v6.8.5.3 Gate S — Horizon hex stutter

**Baseline:** `main` = `ce0b5b3264392e0ddf9538130f63b6ff3d632959` (tree `05bc2af8b553811c98ce6cb9098712ab99d7c79c`). Development branch `claude/sharp-hopper-0ryj1s` (session-assigned; stands in for the plan's `feat/v6.8.5.3-first-walk`).

## Root cause (confirmed, not re-litigated)
1. `useTaiHorizon.ts` published energy from a 250 ms `setInterval`, rounded to 1/50 → 4 Hz staircase; each publish set `dirty` + `notify()` (anchor re-measure).
2. `horizonShader.ts` `sin(u_time * u_osc)` with `u_osc` depending on energy → each step teleported the swirl phase by `uptime × Δosc`.
3. `cos(atan(..) - u_time * u_beam + 0.6)` with state-dependent `u_beam` → beam jumped at state changes.

**Confirm step:** the new test evaluates the old `time × speed` formula on the same staircase at 10,000 s uptime and asserts it jumps (> 0.15 rad swirl, > 1 rad beam). The fixed phases stay < 0.035 rad per frame.

## Change
- `horizonBus.ts`: `sim.E` (energy eased at rate 10/s, read per frame from `HorizonSource.energy()`), `sim.oscPhase` / `sim.beamPhase` integrated `+= dt × speed`, wrapped mod 2π, frozen under reduced motion. New uniforms `oscPhase`, `beamPhase`. Energy-only `publish` no longer sets `dirty` or notifies.
- `horizonShader.ts` / `horizonCanvas.ts`: `sin(u_oscPhase)` and `- u_beamPhase + 0.6`; `u_osc`/`u_beam` removed from the shader and upload list (values kept in `HorizonUniforms` for diagnostics).
- `taiScene.ts`: allocation-free `energyLevel()` getter. `useTaiHorizon.ts`: 250 ms poll removed; source exposes `energy()` (0 when TAI is not running). HUD keeps its rounded `stats().energy` text.
- Surface Field, its shader and watchdog untouched.

## Tests
- NEW `tests/mounted-ui/v6853-horizon-phase-continuity.ts` — PASS (300 s @ 60 fps staircase + state changes; identical at 0 s and 10,000 s uptime; energy publishes never re-measure or notify; reduced motion freezes phases).
- Affected: `v6835-horizon-lifecycle`, `tai-stabilization`, `tai-companion`, `tai-vision-evidence` (mounted-ui), `tai-ambient` (live-session) — PASS. `tsc -b` clean.

## Known limits
Owner-Mac recording + Appendix A analysis (no 4/8 Hz peak; volatile jitter within 15% of calm) is pending. If a 4 Hz component survives, next suspect per plan is the remaining `dirty`/`notify` anchor re-measure on non-geometry publishes.
