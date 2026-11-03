# v6.8.6.3 Stage 2 checkpoint T — Tailscale environment probe

**Status: PROBE DELIVERED · OWNER RESULTS PENDING.** This session has no access to the owner's Mac. Nothing below was observed on the owner's tailnet.

## Owner step (read-only, about 5 seconds)

```bash
bash scripts/remote/tailscale-probe.sh
```

It runs `tailscale version`, `tailscale status --json`, `tailscale serve status --json`, `tailscale funnel status --json`, and `lsof` on LocAI's ports. It only reads. It never enables Serve or Funnel, changes a setting or firewall rule, installs anything or logs in. Its output has no IPs, keys, node IDs or tokens; the device and tailnet names are shapes (`<device>.<tailnet>.ts.net`), and your login is only its domain. Read the output before you paste it back. Do not send credentials.

## What the probe establishes

| Fact | Field |
|---|---|
| Tailscale installed, version | `cli.found`, `cli.version` |
| Running and signed in | `daemon.backendState` (`Running`), `daemon.online` |
| This Mac is a user device, not tagged (identity headers are only for user devices) | `identity.selfTagged` |
| MagicDNS on, a `*.ts.net` name | `magicDNS.enabled`, `magicDNS.suffixIsTsNet` |
| HTTPS certificates enabled for the tailnet | `https.certDomainsPresent` |
| iPhone on the tailnet | `peers.iOSKnown`, `peers.iOSOnline` |
| Serve already configured, and to what | `serve.*` |
| No public Funnel | `funnel.anyFunnelOn` must be `false` |
| LocAI listens on loopback only | `locaiPorts` (`loopback` / `ALL-INTERFACES`) |

## Verified here (from the code, this branch)

| Fact | Basis |
|---|---|
| The launcher binds `127.0.0.1:8890` only | `scripts/dev-local.mjs` `server.listen(LAUNCHER_PORT, '127.0.0.1')` |
| The Vite dev server has no `host`, so it binds `localhost`; preview binds `127.0.0.1:8081` | `vite.config.ts` |
| The browser reaches the launcher through Vite's `/launcher` proxy (`changeOrigin: true`), so the launcher sees `Host: 127.0.0.1:8890` and the page's `Origin` | `vite.config.ts` `PROXY_TABLE` |
| Before D0, only `/governor/*` and `/tai/*` had a guard; the other launcher routes had no common ingress check | `scripts/dev-local.mjs` route table; `locai-local-services.mjs` |

## Assumptions (UNVERIFIED until the owner's report or a Serve test)

| Assumption | Status | Why LocAI does not depend on it |
|---|---|---|
| Serve proxies `https://<device>.<tailnet>.ts.net` to a loopback port on the Mac, so the request arrives from `127.0.0.1` | Tailscale documentation; **UNVERIFIED on this tailnet** | Remote TAI has its own loopback port (8891), opened only while Remote access is on, serving only the remote allowlist. Loopback arrival never means "the owner at the Mac" there. |
| Serve adds `Tailscale-User-Login` / `-Name` for requests from user devices, and strips a copy sent by the client | Tailscale documentation; **UNVERIFIED, safety-critical** | Every remote request also needs a LocAI device-pairing credential (a random secret issued once on the Mac, stored hashed, revocable). A forged identity header alone opens nothing. The header is checked against the configured owner login only as a second factor. |
| iPhone Safari over the tailnet `*.ts.net` HTTPS gets a secure context (dictation, optional audio) | **UNVERIFIED** | Remote v1 works as text. Spoken replies are optional and off by default |

## Blocker statement

Safety-critical item: **whether Serve strips a client-supplied `Tailscale-User-Login`** is unverified. LocAI's remote design does not rely on it (the pairing credential is required). It remains an owner check (D.7 in the Stage 2 handoff) before calling remote acceptance complete. **No remote exposure is enabled by this build:** Remote access is off by default, and the owner must turn it on and run `tailscale serve` themselves.
