# v6.8.4.1 — checkpoint B

**DEVELOPMENT CHECKPOINT / OWNER MAC ACCEPTANCE PENDING / NOT QUALIFIED / NOT RELEASED.**

Source `17ccebc4fa212c5b41ff2511e3c82530210eb857`, tree `101a5fda61f753ce3c48bd652d68239092335fb5`, descends from exact qualified v6.8.4 baseline `c2669433193e2313464ae45b61180feda8bd6362`. [Changed source/test files](changed-files.txt), [identity](source-identity.json). Version identity is intentionally still 6.8.4 at this intermediate checkpoint; the approved final Gate F bumps the candidate to 6.8.4.1. The previous baseline remains untouched.

## Implemented A/B/F corrections

- **A1:** mode placement no longer resets the renderer on unrelated React commits. Resize is idempotent for identical layout/pixel ratio; a quality rebuild invalidates sizing. Owned FLIP animations cancel on replacement/cleanup. One host/context survives full/mini/restore.
- **A2:** the Test Lab dock measures navigation and the actual visible pinned rail panel, never a fixed sidebar width or the overlay/scrim zone. It reserves the mini sprite's visual overhang as well as the neural hit area. Workspace-constrained sizing and pin/resize repositioning share the same physical destination used by FLIP. This does not install global TAI or a global collision manager. Browser desktop ring starts at x=240, 16px beyond sidebar x=224; neural hit area starts x=259.
- **A3:** the compact frame budget retains its phase at non-divisor refresh rates. At simulated 144Hz the actual scene submits approximately 30fps without advancing simulation by duplicate elapsed time. Adaptive quality remains authoritative. This is a demonstrated pacing correction, **not proof that all Mac elevated-volatility stutter is fixed**.
- **A4:** Black point adjusts bounded shadow density as well as already-dark color in the existing shader and dock sprite. The neural renderer, ring luminosity and soft falloff are retained. Actual [0%](browser/black-point-0-light.png), [50%](browser/black-point-50-light.png), [100%](browser/black-point-100-light.png) screenshots show the difference; dark comparisons are alongside them. Appearance remains owner-pending.
- **B1:** temporary host-owned discovery adapters report loading, success/empty or errors independently, with retry/refresh. A failed helper is never cached as an empty roster. Voice enumeration no longer requires capture/transcriber availability; malformed roster is a visible error. Capture still requires the real transcriber. Existing native-ID refusal, system default and next-session-only selection are preserved.
- **B2/B3:** provisional `speechStarted` does not cancel output. Partial recognition remains visible; confirmed helper `bargeIn` reaches the existing shared controller. Real final recognition still invokes the existing response lifecycle; Stop, epoch cleanup, output ownership and generated/heard distinctions remain intact.
- **F / early C3:** model/transport precedes the corresponding voice selector, then readiness and session consent. Conversation style moves into a progressive disclosure after primary controls. Compact pills/selectors and existing composer buttons reuse LocAI tokens. Voice changes do not start/reconnect a session. No global composer redesign.

## Development verification

**13 unique affected files passed** across bounded uncached invocations: mounted `tai-companion`, `tai-stabilization`, `tai-composer`, `v6821-preview-quality`, `v6835-r11-presentation`, `v684-r1-settings`, `v6835-horizon-lifecycle`; live-session `apple-interruption-boundary`, `v684-r1-lifecycle`, `v684-qwen-conversation`, `apple-bridge`, `v6834-behavior-runtime`, `session-contract`. The last docking edit re-executed its two affected mounted files at the frozen source: **2/2 PASS**. The other receipts retain their exact earlier source identity; unchanged behavior is carried as development evidence, not re-labelled qualification of this commit.

Version verification, typecheck and production build all exit 0 at source `17ccebc…`, with a clean tree before/after. Build retains existing nonblocking chunk/dynamic-import advisories. No full grid or provider call. Complete per-file reports, logs and earlier failed iterations are in the checksummed development archive.

The original companion containment test rejected the initial hook placement/imports. Discovery was moved out of visual components into host utilities; its display-state type is in the pure protocol. The exact import allowlist admits only the new local geometry hook. The original no-network/no-broker/no-navigation checks remain intact and pass. Earlier failed test receipts are preserved.

Real Chromium/SwiftShader browser checks use the actual app, intercept loopback helper responses as explicitly labelled fixtures and block all provider/external routes. Final browser receipt records **6 idle samples**, zero canvas resets and identical canvas identity, measured ring margin, resize/unpin and restore. The harness console's fixed “10 idle samples” string is a reporting typo; the JSON's six recorded observations are the authority. No Mac GPU, installed voices, acoustic leakage or provider-live result is claimed. Baseline and unchanged-component screenshots captured before the final dock-only adjustment retain that provenance; final ring/desktop/narrow screenshots use frozen source.

## Owner checkpoint B smoke

1. Open Test Lab → TAI. Minimize and leave idle for at least one minute, then set elevated volatility. Watch for disappearance/stutter; pin/unpin navigation/settings and resize. Restore/minimize repeatedly and check the ring, hit area and warp remain aligned.
2. In full and mini modes, compare Black point 0/50/100 in light/dark. Confirm meaningful dark-region changes with the neural core and ring legible.
3. Choose Qwen + Apple in the rail. Open installed voices, select one, start, stop, select another and restart. Confirm the active voice label stays distinct from the next-session choice and the chosen voice is audible. A helper/discovery failure should show an error plus Retry, not an empty roster.
4. While TAI speaks, compare ordinary playback leakage with deliberate interruption. Check a partial recognition does not immediately stop speech; a real interruption does. Speak immediately after completion. Stop speaking and Stop session must always work. Interrupted turns retain actual heard text independently of generated text.
5. Check compact controls/voice popup keyboard arrows, Escape/focus return, narrow layouts and composer draft routing. No destination executes automatically.

Mac acceptance, sustained hardware/GPU behavior and audible/native voice identity remain pending. The accepted v6.8.4 observations are preserved as history; they are not declared owner-fixed here. C/D Gemini workflow/model qualification and E Hub work remain outstanding. Proceeding through approved gates does not authorize paid validation or independent full qualification.
