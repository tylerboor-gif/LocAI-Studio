# v6.8.5.3 Gate A — App-wide persistent TAI

## What changed
- **New `src/components/TaiAppHost.tsx`** — the one persistent TAI host, mounted once by `App.tsx` after `PreviewPane` (lazy chunk, outside every keep-alive page; positional `.app-shell` children unchanged). It owns what Test Lab used to own: session controller, transcript recorder + session evidence, memory observer, telemetry, look retention, tuning session, voices/transport preferences, readiness probes, ambient lifecycle, saved appearance, the Universal Composer state (one draft for full stage and Mini) and the single `TaiCompanion` (one `TaiScene`, one horizon canvas, the dock ring). It lives in the host layer, not `components/tai/` (containment test still holds: no transports/navigation inside `components/tai/`).
- **New `src/utils/tai/hostBridge.ts`** — plain store: Test Lab publishes where it is (`active`, selected tab, Tuning view, archived state, stage/tuning slot elements, rail elements, `requestView`); the host publishes back a start error, the context/owner-evaluation slot elements and a composer refresh.
- **`src/pages/TestLab.tsx`** — now a presentation: experiment records, lifecycle, plans. With `hostedTai` (App) it renders `display:contents` slots that the host portals the stage and TAI Tuning into, and portals its context/owner-evaluation panes into host slots. Standalone (tests/harness) it mounts the same `TaiAppHost` inline (`embedded`) — never a second host.
- **`TaiCompanion.tsx`** — `stageVisible` / `stageHost` props: the full stage renders only into Test Lab while Test Lab is visible; elsewhere the existing Mini (existing auto-dock/restore logic). Mini live state now also shows spend (`~$x est.` / `spend unknown`) for metered sessions.
- **`useTaiHorizon.ts` / `horizonCanvas.ts`** — the horizon canvas mounts once for TAI's lifetime (no longer re-created on tab/route selection) and **sleeps** (no RAF) while nothing is drawn, waking on any bus change.
- **`useTaiDock.ts`** — re-measures once after `locai:route-committed` (dispatched by the host per route change, one frame for layout to settle); also treats `alertdialog`/`aria-modal` as occupied (never cover a confirmation).

## Lifetime semantics (plan §5.4)
Navigation never stops/recreates a session; Mini appearing starts nothing. Close/Stop unchanged. Session ends on archive (`TAI unavailable`) or LocAI close. **Ambient still disarms when Test Lab is hidden** (host passes Test Lab visibility to `useAmbientLifecycle`). Readiness probes still reset on leaving Test Lab. Looks are still discarded on leaving Test Lab (Gate B revisits for cross-workspace capture).

## Tests
- NEW `tests/mounted-ui/v6853-tai-host-lifecycle.tsx` — PASS: cold start Mini on Hub with zero calls; full stage in Test Lab; fixture session + unsent draft; Projects/Hub/Generate/Gallery/Roundtable each with **1 TAI host, 1 TaiScene, 1 horizon-canvas mount**, Mini + live state + Stop; one route event per commit; Whisper summon shows the draft, Escape closes only it and returns focus; back in Test Lab same session and draft; **no accumulated window listeners**; ambient armed → leaving Test Lab disarms (`test-lab-hidden`) while TAI persists.
- `v6835-horizon-lifecycle` extended (canvas sleeps with nothing to draw; a bus change wakes it) — PASS.
- Deliberately updated for the new contract (old "leaving Test Lab stops TAI"): `tai-companion` (containment now = TaiAppHost is the only mounter; Mini outside Test Lab), `taui-stage`, `tai-composer` (`v683.c.leave_keeps_session_visible`), `tai-tuning-workspace` — PASS.
- All `mounted-ui` tai*/taui/test-lab/v6835/v684/app-root/radial files — PASS; `live-session/tai-ambient` — PASS; `tsc -b` clean.
- `gallery-radial-preview` fails only on `git show 94815e9…` (historical object absent in this shallow clone); unrelated to this change.

## Known limits
Mini placement across real Projects/Hub/Gallery/Roundtable/Generate/Decision Lab geometry is measured (`useTaiDock`), but real-layout acceptance needs the owner Mac. The new lint findings in `TaiAppHost.tsx` are the same React-compiler patterns moved verbatim from `TestLab.tsx` (11 → 12, the extra one removed).
