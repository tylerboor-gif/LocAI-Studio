# v6.8.5.3 Gate E — Webcam lens, rehearsal retirement, ambient toggle

## 9.1 Webcam: TAI himself is the lens
Nothing is drawn over TAI's core any more. Removed from the camera look:
- in `horizonShader.ts`: the seven blades, the machined barrel, the etched focus ticks, the glass reflection and the inner lock ring;
- in `useTaiHorizon.ts`: the `iris()` presentation clip on the neural host (it is gone; nothing clips the core);
- in `dockRing.ts`: the Mini's blade outline (replaced by a tightened ring).

The new look is drawn by the photon ring and the honeycomb that already exist:

| Real stage (unchanged lifecycle) | What TAI shows |
|---|---|
| requested / selecting | The ring tightens by about 3 % and goes crisp. The honeycomb right around him softens (rack focus: wider, lower-contrast lines, line width and alpha only). A faint red/blue chromatic edge on the ring scales with the focus error. |
| capturing | Damped focus hunting, with no invented lock. The small green sensor tally sits **on the ring**, only during the native one-shot request. |
| capturing → holding (a capture really came back) | One shutter: the ring contracts a further 5 % over about 90 ms and releases over 160 ms. A short light flash on and just outside the ring. The honeycomb **snaps sharp** and the chromatic edge settles to zero. |
| examining | Tiny, slow, infrequent focus corrections (at most 0.05), no open/close cycle. |
| done / refused / cancelled / failed | Releases immediately; nothing lingers and there is no phantom sensor activity. |
| Reduced motion | A static tightened, crisp ring. No rack focus, contraction or flash. |

Notes:
- `VISION_PROFILES` and the stage binding are unchanged; per-stage `open` was replaced by `defocus`.
- New constants: `LENS_TIGHTEN` 0.03, `SHUTTER_CONTRACT` 0.05, `SHUTTER_IN_MS` 90, `SHUTTER_OUT_MS` 160.
- Screen-look visuals (frame, brackets, schematic regions, scan) are untouched.

**Evidence:** `gate-e/e-lens-*.png` (dark and light). These are headless SwiftShader frames from the real Test Lab: rest, requested, capturing (soft), shutter at 48 and 96 ms, holding (sharp), examining, done.
**Owner Mac:** one real webcam still analysis and one denial, on video.

## 9.2 Rehearsal retirement (owner correction 2026-10-23)
- **Retired:** the rehearsal buttons in TAI's settings rail, i.e. the "Rehearsal" and "Rehearsal · Apple voice" transport pills, which are the mislabeled/duplicate rehearsal transports. The rail keeps "Notes only".
- **Kept, by owner instruction:** the "Rehearse a reaction" section of the left experiment panel.
- **Fixtures preserved:**
  - The deterministic fixture transports (`fixture`, `apple-local`) remain for tests and diagnostics. TAI Tuning › Diagnostics has a "Deterministic fixture sessions" switch, off by default. Turning it on shows them in the rail as "Fixture (diagnostics)" / "Fixture · Apple voice (diagnostics)".
  - A saved preference for a fixture transport reads as Notes only while that switch is off.
  - Internal ids, adapters, `TRANSPORT_LABEL` and receipts are unchanged.
- The composer status reads "No provider call · Notes only" (or "· Fixture (diagnostics)").

## 9.3 Ambient listening is a toggle; "Always on" → "Background presence"
`TaiAlwaysOnPanel.tsx`:
- **Ambient listening** is a `gp-switch tn-switch` like the switch below it.
  - On arms it with the wake phrases and time; off disarms it.
  - It is disabled until a local voice option is chosen and no live session runs.
  - The wake phrases, "Hey Ty" and the minutes sit in a "Wake phrases and time" fold.
  - While armed, the switch shows what it listens for and until when.
- **Lifecycle unchanged:** it disarms when Test Lab is hidden, on timeout, at the end of the day and when LocAI closes (`useAmbientLifecycle` untouched).
- **"Always on" is now "Background presence"** (display copy only). The helper reads: "Keeps TAI's brain warm and lets him queue calendar reminders while LocAI is open. Does not listen: ambient listening is the switch above."
  - The ids, capability keys and launcher routes stay `always-on` / `alwaysOn`.
  - The `utils/tai/acceptance.ts` copy is updated.
- Two places named in the plan were deliberately **not** renamed:
  - **`HubRoleControls.tsx` "Always on" pill:** it describes a model whose *thinking* cannot be switched off (`th.state === 'always-on'`). It is not TAI's background layer, so renaming it would make it wrong.
  - **`pages/Releases.tsx`:** the mentions are historical v6.8.5 release notes. Gate F adds the 6.8.5.3 note instead of rewriting history.

## 9.4 Radial Send-To
Not rebuilt or changed. The attachment `+` (Gate P) feeds the same validated path. The owner smoke is in the checklist below.

## Tests (focused)
- `mounted-ui` (33 files, all `tai-*`, `v6835*`, `v684*`, `v6853*`): PASS.
  - Updated: `tai-vision-evidence` (the lens: tightening, rack focus, a 4–6 % shutter contraction over about 90 ms, sharp snap, tiny examining corrections, reduced motion static; no blades/barrel/ticks/glass/lock/clip) and `tai-always-on-panel` (the switch and Background presence).
  - Updated: `tai-model-cards` (no rehearsal transports in the rail; diagnostics shows the fixture).
  - These now turn on the diagnostics switch before using the fixture session: `tai-composer`, `tai-tuning-workspace`, `tai-vision-evidence`, `v6853-tai-host-lifecycle`.
- `live-session` (ambient, acceptance, senses, qwen-vision, v6853): see GATE-D2 run log.
- `tsc -b` clean. Both shaders compile in Chromium.

## Owner-Mac smoke (Gate E)
1. **Camera look:** ask "TAI, look through the camera". Expect a tightened, crisp ring, a soft honeycomb that snaps sharp on the shutter (one brief contraction and flash), the tally only during the capture, and nothing over the core. Then deny the camera permission once: expect an immediate release with no lingering effect.
2. **Test Lab rail:** there are no Rehearsal pills; "Rehearse a reaction" is still in the left panel.
3. **Ambient listening switch:** on (it listens for "Hey TAI"), off (it disarms); leave Test Lab and it disarms. "Background presence" toggles and says it does not listen.
4. **Radial Send-To:** drop an image (or use `+`), then the shared radial, then an eligible destination draft. Nothing is uploaded or spent.
