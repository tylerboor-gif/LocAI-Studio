# v6.8.6.3 — Stage 2 owner handoff (checkpoints V, C, M, T, D0, D)

> **Superseded (Nov 4): owner results are in.** D.1–D.4 and D.6–D.9 PASS; D.5 FUNCTIONAL FAIL (fixed in Stage 3 F0); D.10 owner-approved exception (persistent private Serve). Recorded in [PROGRESS.md](PROGRESS.md#stage-2-owner-live-acceptance-nov-4-2026). The current owner steps are in [STAGE3_HANDOFF.md](STAGE3_HANDOFF.md). This file is kept unchanged below as the Stage 2 record.

**STAGE 2 CANDIDATE / OWNER VALIDATION PENDING. QUALIFICATION IN PROGRESS / NOT RELEASED.** Branch `claude/elegant-bell-w7ohxz`. The builder is **STOPPED** here. Stage 3 (Gates F, G, H) is not started and not authorized. The temporary smoke panel stays.

- What changed, why, and what was run: [PROGRESS.md](PROGRESS.md) (sections "Stage 2 …"). Claims: [CLAIM_MATRIX.md](CLAIM_MATRIX.md). Tailscale facts: [TAILSCALE_PROBE.md](TAILSCALE_PROBE.md).
- Nothing in Stage 2 ran on your Mac, your iPhone, Metal/MLX or a macOS runner. Every PASS below is a Linux run of the production code, with fixtures where named.

## Before you start (Mac)

1. Pull the branch and restart LocAI the usual way (launcher + Vite).
2. Run `npm run tai:native-build` (VoiceModule.swift has still only ever been compiled on your Mac). If it fails, paste the last 30 lines.

## V — Qwen voice scheduling (about 10 minutes)

- **V.1 Fallback on** (your current setting, Daniel (Enhanced), 1,500 ms): have three replies of several sentences each, the first one right after LocAI starts.
  - **Pass:** every reply is complete and audible, in Qwen or wholly in Daniel. There is no Qwen → Daniel switch inside a reply, no session stuck "responding", and no `busy` in Diagnostics → TAI Diagnostics → Voice synthesis.
  - **Copy:** *Copy voice receipts*. The receipts should show `spoken by`, `stop took … ms`, and prefetches cancelled `reply-apple` after a fallback.
- **V.2 Fallback off:** two replies. **Pass:** later sentences speak in Qwen even if the first was held. Receipts show `yielded to queued` rather than a long queue wait.
- **V.3** Look for `cancelGranularity: codec-step` in a copied receipt. If it says `chunk`, mlx-audio on your Mac does not expose the per-step hook; tell me.
- **Carried from Stage 1 (only if V touches them):** R.3, A4.2 (gaps), A4.3 (speeds), A.2 (saved voice). The smoke panel's round 3 checks still run them.

## C — Test Lab navigation (about 5 minutes; also covers Stage 1's dark-theme parity)

- **C.1 Header:** TAI Companion · TAI Voice · What TAI can do · TAI Activity · TAI Diagnostics · Native capabilities, one selected. No TAI Tuning, Personality, Appearance, Senses or Intelligence pills. Each pill opens its page.
- **C.2 Widths:** at about 1440, 800 and 390 px wide, the pill row stays one line and scrolls sideways inside itself at narrow widths. The page never scrolls sideways. Check in **light and dark**, and with Reduce motion on (nothing animates).
- **C.3 Moved things:** Voice engines is in TAI Voice (no longer a siderail fold). Personality: siderail → *Conversation style*. Saved appearance: TAI Companion → left pane → *Visualization & advanced graphics* → *Saved appearance* (your saved look is still there). Native capabilities: in Test Lab. Decision Lab → Native capabilities shows *Open Native capabilities in Test Lab*, plus Apple probe and benchmarks.
- **C.4 Dark theme, Stage 1 carry-over:** in dark mode, the Ambient Listening card sits beneath Apple Cloud / Escalate automatically and matches the light-mode layout you approved.

## D0 — Launcher boundary (about 3 minutes)

- **D0.1** Use LocAI normally for a minute: Hub, Projects, Gallery, Test Bench, the GitHub page, Voice Studio, a TAI turn. **Pass:** nothing says "Missing LocAI client credential" or "loopback hosts only". If anything does, paste the page and the message. Older screens now send the credential automatically.
- **D0.2 (optional)** In Terminal: `curl -s http://127.0.0.1:8890/status`. **Pass:** `{"error":"Missing LocAI client credential.","boundary":"client"}`.

## T — Tailscale probe (read-only, about 1 minute)

- **T.1** `bash scripts/remote/tailscale-probe.sh`, then paste the output. It changes nothing.

## D — Remote TAI (about 20 minutes; Mac first, then iPhone)

Remote access is **off** until you turn it on. LocAI never changes Tailscale, so you run `tailscale serve` yourself. **VERIFY:** the exact `serve` syntax for your Tailscale version. The probe's `cli.version` tells us; `tailscale serve --help` confirms it.

1. **D.1 Mac:** Test Lab → Native capabilities → **Remote access**.
   - Enter your Tailscale login and press Save login.
   - Press **Turn on remote access**. You should see "On · listening on 127.0.0.1:8891 (loopback only)" and "This window answers: Yes".
2. **D.2 Mac:** `tailscale serve --bg --https=443 http://127.0.0.1:8891`, then `tailscale serve status`. **Never** `tailscale funnel`.
3. **D.3 iPhone, Wi-Fi off (cellular), Tailscale connected:** open `https://<your-mac>.<tailnet>.ts.net/remote/`.
   - On the Mac, press **Pair a device**. On the phone, enter the code and a device name.
   - **Pass:** the phone shows "Mac ready".
4. **D.4 Converse:** type a question, then dictate one with the keyboard microphone. **Pass:** replies arrive. TAI Activity on the phone and on the Mac shows remote items as "from <device>".
5. **D.5 Approval round trip:** from the phone, ask TAI to add a calendar event.
   - **Pass:** "Waiting for your approval" on the phone shows the exact title and time. Approve: the event is created once, and TAI Activity says approved by "owner on <device>".
   - Then ask again and Decline. **Pass:** nothing is created.
6. **D.6 Stop:** ask for something long and press **Stop**. **Pass:** TAI stops within a couple of seconds.
7. **D.7 Forged header (Mac Terminal, safety-critical, VERIFY):**
   - `curl -s -H 'Tailscale-User-Login: <your login>' https://<your-mac>.<tailnet>.ts.net/remote/api/state` from **another** tailnet device, or from the Mac through Serve. **Pass:** `"reason":"device"` (no credential, so it is refused).
   - `curl -s -H 'Tailscale-User-Login: someone@else' …` from a device signed in as you. **Pass:** refused. It is fine either way: LocAI requires the paired credential, and this tells us whether Serve overwrites the header.
8. **D.8 Look senses:** from the phone, ask TAI to look at your screen. **Pass:** refused ("off for requests from your phone").
9. **D.9 Revoke and kill:**
   - On the Mac, Remove the device. **Pass:** the phone falls back to "Pair this phone" on its next request.
   - Pair again. Then on the phone press **Turn off remote access**. **Pass:** the Mac shows "Off · turned off from a phone" and the page stops answering.
10. **D.10 Clean up (Gate S "Z"):** `tailscale serve --https=443 off`. Leave Remote access off unless you want it on. Remove test devices.

**Known limits of Remote v1 (by design, recorded):**

- **LocAI must be open on the Mac.** The relay runs in that window, where TAI's controller lives.
- **The Mac may also speak.** A remote turn is a typed turn in TAI's current session. If a voice session is running, TAI also speaks the reply on the Mac.
- **Phone speech is optional.** "Speak replies on this phone" uses the phone's own voices and is off by default.
- **One remote turn at a time.** While it runs, a turn typed at the Mac would also be treated as remote (same dispatcher context).

## M — Native preflight on GitHub (optional, your decision)

`workflow_dispatch` works only for workflow files on the default branch, and the first dispatch from this branch returned 404. To use it, land `.github/workflows/native-preflight-macos.yml` on `main` (that file alone; your choice, not done here). Then: Actions → *Native preflight (Apple Silicon macOS)* → Run workflow, with the candidate SHA.

## Stage 2 acceptance and qualification scoreboard

| Item | Built | Linux evidence | Owner / Mac evidence |
|---|---|---|---|
| V Qwen scheduling and cancellation | yes | `v6863-tts-scheduling` 5/5. Pre-fix service reproduces `busy` | **PENDING** V.1–V.3 |
| C Navigation | yes | `v6863-test-lab-nav` 3/3; 13 impacted files pass (R-11–R-15) | **PENDING** C.1–C.4 (no screenshots taken) |
| M macOS preflight | yes | YAML valid | **BLOCKED**: dispatch 404 until the file is on `main` |
| T Tailscale probe | yes | runs and degrades cleanly without Tailscale | **PENDING** T.1 report |
| D0 Launcher boundary | yes | `v6863-launcher-boundary` 7/7 on the real launcher | **PENDING** D0.1 |
| D Remote TAI | yes | `v6863-remote-tai` 10/10 on the real launcher, relay and dispatcher | **PENDING** D.1–D.10, including cellular and D.7 |
| Stage 1 carry-forwards | — | — | R.3, A4.2, A4.3, A.2, A3.1, one natural calendar and Projects read: **PENDING** |
| TEST-R3-01 (pre-existing since round 3) | — | `v6862-dispatch` and `v6863-reads` each fail one assertion, identically at `77ffbed`. Their expectations predate TOOLS-01 | **Owner decision:** authorize a bounded rewrite (recorded R-IDs), or keep as known |
| Release qualification | — | not run (by policy) | — |
| A4.1 strict | — | — | **FAILED** (kept). Owner-authorized Apple fallback is the operational criterion (D-25) |
