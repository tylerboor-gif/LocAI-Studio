# LocAI v6.8.3 — TAI Session Contract (P0, frozen)

Status: **IMPLEMENTED · DETERMINISTIC PASS** (`tests/live-session/session-contract.ts`). Owner live evidence is tracked separately in `docs/V6_8_3_OWNER_SMOKE.md`.

## 1. Layering (owner-approved 2026-10-10)

| Layer | Responsibility | Code |
|---|---|---|
| TAI Companion | Visual presence, conversation interface, user interaction, real-time reactions | `src/components/tai/*` |
| TAI Session Controller | Conversation state, audio coordination, interruptions, adapter switching | `src/utils/tai/sessionController.ts`, `sessionProtocol.ts`, `audioCoordinator.ts` |
| TAI Adapters | Apple speech, Grok Realtime, deterministic fixture, future integrations | `src/utils/tai/*Adapter.ts`, `xaiRealtime*.ts` |
| LocAI Authority | Permissions, navigation, provider access, spending, execution | existing App/broker/navigation; Test Lab page callbacks |
| Test Lab | Hosts and exercises the complete system during v6.8.3 | `src/pages/TestLab.tsx` |

Test Lab hosts TAI; it is not TAI's brain. The controller imports nothing from React, Test Lab, navigation or brokers (enforced by `v683.p0.controller_no_host_authority`), so v6.9 can host it on Welcome without extraction. TAI visual components import only `sessionProtocol` (pure) in addition to the v6.8.1 allowlist. `v681.tai.contained_no_authority` is preserved.

```mermaid
flowchart LR
  subgraph Authority[LocAI Authority]
    NAV[navigation / prefill] --- SPEND[canonical pricing · ledger] --- PERM[permissions · egress]
  end
  subgraph Host[Test Lab host]
    COMPOSER[Composer controller]
  end
  subgraph Controller[TAI Session Controller]
    REDUCER[sessionProtocol reducer] --- AUDIO[AudioCoordinator: 1 mic · 1 speaker]
  end
  subgraph Adapters
    APPLE[Apple local · Swift helper] 
    GROK[xAI Realtime · ephemeral token]
    FIX[Fixture · rehearsal]
  end
  UI[TAI Companion · orb + transcript] -- reads state --> Controller
  UI -- typed callbacks --> Host
  Host -- start/stop/say/interrupt --> Controller
  Adapters -- facts with epoch --> Controller
  Controller -- observe --> BUS[(Test Lab event bus · observation only)]
  BUS --> UI
  Host -- explicit owner action only --> Authority
  GROK -. audio egress only after consent .-> XAI((api.x.ai))
  APPLE -. on-device .-> MAC((macOS Speech))
```

## 2. `TaiSessionV1`

Fields: `version` (1), `sessionId`, `mode` (`text | apple-local | xai-realtime | fixture`), adapter-scoped `voice`, `state` (`idle | requesting-permission | connecting | listening | transcribing | deciding | responding | speaking | interrupted | recovering | stopped | error`), monotonic `epoch`, `inputFormat`/`outputFormat` (channels, sample rate, encoding), `startedAt`/`endedAt`, `turns`, `activeResponseId`, `spend`, `privacy`, `error`, and `model` (requested vs resolved, Grok only).

User turns carry `source` (`typed | apple-transcribed | xai-transcribed | fixture-transcribed`), `recognizedOn` (`none | on-device | remote-provider`), `status` (`partial | final`) and `revisions`. Assistant turns separate `generatedText` from `heardText`/`heardMs` (with `heardBasis`: `synthesizer-reported-range` for Apple, `played-to-completion` or `proportional-estimate` for Grok, `text-shown` for text; none is validated audible delivery) and carry `delivery` (`generated | queued | playing | heard | interrupted | cancelled | text-only`) plus `cancelledRemotely`.

### Sample events (adapter → controller; the controller stamps `epoch`)

```json
{"type":"user.partial","turnId":"u7","text":"open the","source":"apple-transcribed","cumulative":true}
{"type":"user.partial","turnId":"u7","text":"open the hub","source":"apple-transcribed","cumulative":true}
{"type":"user.final","turnId":"u7","text":"Open the Hub.","source":"apple-transcribed"}
{"type":"response.started","responseId":"resp_01","source":"xai-realtime"}
{"type":"playback.progress","responseId":"resp_01","heardText":"The Hub has three","heardMs":900}
{"type":"interruption.detected","cause":"user-speech"}
{"type":"response.cancelled","responseId":"resp_01","remote":true}
{"type":"spend.updated","spend":{"kind":"xai-realtime-minute","ratePerMinuteUsd":0.08,"elapsedMs":60000,"estimateUsd":0.08,"confidence":"derived","toolsEnabled":[],"toolChargesUsd":0,"capMs":120000}}
```

### Observation facts (controller → Test Lab bus, via `testLabBridge.ts`)

`voice.session-state`, `voice.mic-started`, `voice.mic-stopped`, `voice.partial`, `voice.final`, `voice.playback-started`, `voice.playback-stopped`, `voice.interruption-detected`, `voice.response-cancelled`, `voice.session-error`, `voice.spend-updated`. Each carries `sessionId`, `via` (adapter) and `rehearsal` (true for the fixture). They are presentation facts: never commands, never persisted, never a provider transport. Spend facts are throttled to whole-cent changes.

## 3. Invariants and where they are proven

| # | Invariant | Mechanism | Test id |
|---|---|---|---|
| 1 | One microphone owner, one playback owner | `AudioCoordinator` tokens bound to adapter + epoch; acquire throws on conflict; stale tokens cannot release | `v683.p0.audio_ownership`, `v683.p0.controller_fixture_roundtrip` |
| 2 | Interruption idempotent; heard ≠ generated | reducer ignores repeated interruption and post-interruption text; `heardText` only from playback receipts | `v683.p0.heard_boundary` |
| 3 | Transcript provenance; cumulative partials replace | `user.partial` replaces text and increments `revisions`; finals cannot be reopened | `v683.p0.partials_replace_not_append` |
| 4 | No automatic execution | no event type navigates, sends, spends or enables tools; controller has no such callbacks | `v683.p0.controller_no_host_authority` |
| 5 | Opt-in sessions with visible state and stop | `start()` is the only entry; `stop()` always tears down capture, playback, transport, meter | `v683.p0.controller_fixture_roundtrip` |
| 6 | No fake fallback; text-only works | missing adapter throws; paid adapters need consent matching the disclosed rate, a finite cap and zero tools | `v683.p0.paid_gate_and_meter` |
| 7 | Stale events discarded | epoch check before reduction | `v683.p0.stale_epoch` |

## 4. Credential and spend threat model (Laya, Grok)

| Threat | Control |
|---|---|
| xAI API key reaches the browser bundle, URL or logs | Launcher uses XAI_API_KEY when configured; otherwise the existing browser-held LocAI key is POSTed to the loopback broker for one mint and not retained there. The socket receives only a 300 s ephemeral client secret via WebSocket subprotocol `xai-client-secret.<token>`; secrets are redacted from every log line |
| Another website calls the localhost secret broker | Launcher rejects non-loopback Host, foreign Origin and requests missing the static X-LocAI-Client: locai-app header (cross-site defense, not a secret or per-launch authentication token); POST only; size-capped |
| Paid session opens speculatively | Secret minted only inside `start('xai-realtime', {consent})` after explicit owner consent matching the disclosed $0.08/min base, finite cap, tools empty |
| Hidden reconnect costs / overlapping sessions | Controller serializes start/stop; reconnect is bounded and visible; a new epoch tears the old socket down first |
| UI cap mistaken for billing ceiling | Cap is enforced by LocAI stopping the session; disclosure states the provider invoice is not capped by the UI; spend is `derived` |
| Voice gaining tool authority | `tools: []` in `session.update`; consent with tools is rejected in v6.8.3 |
| Laya worker as an execution surface | Loopback-only, Host/Origin/custom-header guarded launcher and per-spawn-token authenticated worker, fixed `health/ready/decide/stop` verbs; validated bounded input; no shell, files, network egress or provider keys; `local_files_only` model load |
| Killing a user's process | Launcher stops only children it spawned (tracked PID + launch token); an occupied port is reported, never killed |
| Raw audio retention | Never persisted; transcripts live in memory only; `privacy.rawAudioPersisted` is the literal `false` |

## 5. Test hooks

`createFixtureAdapter({ timers, now, wordMs })` with `simulateUtterance(text)` drives the full machine without audio. `TaiSessionController` accepts injected `now`, `timers` and `newId`; `tickMeter()` advances spend deterministically. Fast dev check: `npm run test:suite live-session`.

## 6. Durable voice receipt

The host records one canonical Global Ledger row on paid connection teardown, keyed by session economic identity. Base cost remains derived and unsettled; it stores timing, rate/source, duration cap, consent and egress, tools disabled, and tool charge status. Meter ticks are observations only. Raw audio, transcript and credentials are excluded. Global Ledger sums include the derived base amount; this is not a provider invoice or provider credit ceiling. Failed pre-connect attempts produce no billable session row. Native abrupt process/browser termination can prevent a final receipt; no provider reconciliation is claimed.
