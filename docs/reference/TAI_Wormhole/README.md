# TAI wormhole — destination moves (proposal)

`src/components/tai/wormhole/` is self-contained: `wormholeShader.ts` (tunnel GLSL) and `wormhole.ts`
(overlay canvas + `runWormhole()` director). The overlay exists only while a move runs.

Wire it where a destination change starts (topbar, Test Lab composer, mini TAI's composer):
- `tai`: geometry from TAI's host, `liftToStage`/`land` = TaiCompanion's existing FLIP moves,
  `handoff` = `scene.react({ kind: 'handoff', cluster })`, `pulse` = `scene.react({ kind: 'pulse', ... })`.
- `content`: the app chrome + page wrapper (not the backdrop, not TAI's homes).
- `swap()`: perform the route change. It runs only while the tunnel covers the viewport.
- `ready()`: resolve when the destination has painted its first useful frame (route `onReady`, data loaded).
  The tunnel holds until then, so slow routes show TAI travelling, never a blank frame.
- `landed(x, y)`: `emitImpulse(x, y, 1, IMPULSE_NAV)` — the Living Surface's existing route-change ripple.

`mockup/` is the harness page that drives it with the real TaiScene, Living Surface and V4 horizon.

## Update — horizon-led moves, hop navigation, way back to the stage
- `horizonBus.ts` gains `setHorizonBoost()`: a transient bend/drag/size/ring channel. Pass `horizon: { boost: setHorizonBoost }`
  to `runWormhole()`: the event horizon stays on through the move, winds the Living Surface hexes into a spiral during
  TAI's charge, and grows with the mouth as it opens. The tunnel interior only appears once the mouth opens.
- Keep the horizon published as `full` during a move (wherever TAI is) and return `null` from `stage()`, so the lensing
  isn't tapered to the stage column mid-flight.
- Quick moves use the hop: TAI pulses where he is and the tunnel opens out of his horizon; use it for topbar and
  provider tabs. Cinematic is for "TAI, take me to…" requests.
- Mini TAI needs a circular falloff in the dock (compact mode fades toward the canvas's square edges otherwise):
  see `.wh-tai[data-place="dock"]` in `mockup/wormhole.css`.
- Back to the big stage: a dock action, a mini-composer chip, double-click on mini TAI, and "back to TAI / stage /
  expand" in the composer. All run the cinematic move and land TAI on the Test Lab stage.

## Update — Eclipse style (default)
`runWormhole({ style: 'eclipse' | 'tunnel' })`. Eclipse is one gesture: TAI's dark grows from his horizon over the page
(accelerating in), holds with only TAI and a thin photon ring visible until the destination is ready, then closes back
into him (settling out) with the destination underneath. No rotation, streaks, rims or colour wash; the page only eases
back ~4%. Cinematic ≈ 2.6 s, quick ≈ 0.75 s. Tunnel keeps the previous hex-corridor version for comparison.
