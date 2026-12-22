# TIA Link: the contract between the phone and Home

Draft 1, 2026-12-22. For reviewers and builders. One channel, used by the iPhone now and by the Chrome page once TIA Home exists. Nothing here is built.

## Where it lives

`wss://<mac>.<tailnet>.ts.net/link/v1` → Tailscale Serve → `127.0.0.1:8891`, the remote listener that already exists (`scripts/remote/remote-tai.mjs`). The main launcher on 8890 keeps refusing anything forwarded (`scripts/launcher-boundary.mjs`). Funnel stays refused.

To prove first: that Serve carries a long WebSocket and still sets `Tailscale-User-Login`. If not, fall back to server-sent events plus POST with the same messages.

## Who may connect

Two factors, both required:
1. `Tailscale-User-Login` equals the owner's login (as today).
2. The phone signs Home's random challenge with its **device key**. This replaces today's bearer token.

Pairing makes two P-256 keys inside the Secure Enclave; neither can be exported.

| Key | Unlocks with | Signs |
|---|---|---|
| Device key | Phone unlocked | Each connection |
| Consent key | Face ID, every time, voided if the enrolled face changes | Approvals that send, delete or spend |

Pairing: Home shows a code (address, one-time secret, Home's public key). Both sides derive three words from the exchange and show them. Ty confirms they match. At most 8 devices, 5 minutes, 5 tries, as today.

## The envelope

```jsonc
// Home → phone
{ "v": 1, "seq": 48213, "epoch": "h-01J…", "type": "response.delta", "at": 1797950000000, "body": { … } }
// phone → Home
{ "v": 1, "id": "01JG…", "type": "say", "at": 1797950000000, "tz": "America/New_York", "body": { … } }
```

- `seq` only rises. The phone stores the last one it applied.
- `epoch` changes when Home restarts. A new epoch means a fresh snapshot.
- `id` is made by the phone and never reused. Home keeps each id and its result for 7 days, so a resend returns the first result and runs nothing.

## Connecting

```
phone  hello     { protocol:{min,max}, app, device, tz, lastSeq, epoch }
home   challenge { nonce }
phone  proof     { signature }
home   welcome   { protocol, home:{version, epoch}, features[], resume: "delta" | "snapshot" }
home   snapshot  { thread, today, approvals, visual, floor, brains, controls }     (only when needed)
```

No shared protocol version: Home answers `upgrade { who: "app" | "home", losing: [...] }` and serves what both understand. It never guesses.

## Home → phone

Names follow LocAI's own reducer (`src/utils/tai/sessionProtocol.ts:843`) wherever one exists.

| Event | Carries | Source today |
|---|---|---|
| `visual` | One of her state names, already worked out | `taiModel.ts:49` |
| `turn.user` | Text, partial or final, which device | `user.partial`, `user.final`, `user.typed` |
| `response.started` `.delta` `.thought` `.route` `.completed` `.cancelled` | Streaming text, thought, who answered, sources | Same names |
| `response.sentence` | A finished sentence, numbered, ready to speak | **New.** The cut exists in `speechSegments.ts:18` but isn't an event |
| `floor` | Which device holds the voice | **New** |
| `approval.asked` `.settled` | The exact terms; who answered | `remote-tai.mjs`, `triggers.mjs`, `booking.mjs`, one bus instead of three |
| `today` `errand` `memory` `sleep` | What changed, not the whole list | Launcher stores |
| `brains` `controls` | Choices, availability, cost words | `brainList.ts`, `controls.ts` |
| `notice` | Something she wants to say | `speakUp.ts` |

## Phone → Home

| Intent | Body | Rule |
|---|---|---|
| `say` | text, via (voice, typed, siri, share), attachments | Max 4,000 characters, as today |
| `heard` | responseId, characters heard, why it ended | Sent on every barge-in, so memory holds what he heard |
| `stop` | responseId | Stops that one reply. Not the Mac's |
| `floor.take` | | "Bring it here" |
| `look` | sha256, width, height, destination | The picture follows as one upload to `/link/v1/look/<id>`, at most 6 MiB, into the existing single-use slot |
| `approve` / `decline` | requestId, digest, signature | See below |
| `brain.pick` `control.set` `memory.edit` `memory.remove` `sleep.undo` `errand.close` | | Home applies it and echoes the change to every window |
| `voice.token` | provider, model | A single-use realtime pass, minted as today |
| `voice.tool` | call id, name, arguments | Tools for Grok or Gemini Live still run at Home |
| `handover` | The away transcript and held requests | On reconnect |

## Approvals

1. Home sends the request with every field that will be used, and an expiry.
2. The phone draws the sheet **from those fields** and computes the digest itself: SHA-256 over the canonical JSON of `{requestId, capabilityId, arguments, terms, page, control, expiresAt}`. What he sees is what he signs.
3. Hold, then Face ID, then the consent key signs the digest.
4. Home checks the signature, that nobody else settled it, and that it hasn't expired. For a web page it reads the page again. Any difference voids the yes and sends a new request.
5. One claim. A second is refused.

Low-stakes creates (a calendar event with no guests, a reminder) take a tap and the device key.

Today LocAI refuses paying on a web page outright (`browser/commitRules.ts`), and Ty presses Pay himself. This design carries the v6.9 goal; it doesn't change that rule. Ty decides when it does.

## Alerts

Home sends straight to Apple's push service with a key kept in the Mac's Keychain. The visible text is always "TIA needs your yes" or "TIA has something for you". The real content is encrypted with a key from pairing and opened by the app's notification extension on the phone, so Apple carries it but can't read it. Lock-screen progress uses only fixed phrases.

Home sends nothing while he's active at the Mac, during quiet hours, or twice for the same thing. Answering anywhere withdraws it everywhere.

## The travel pack

Sent on connect and refreshed at most every 15 minutes: core memories, her note, seven days of calendar, the last 20 turns, timers. Mail, Reminders, Contacts and the Shelf are left out unless Ty turns them on. Stored with iOS's strongest file protection, excluded from backup, wiped on unpair. The phone never edits it.

## Failure rules

- Never show a held request as done.
- Never retry anything that may have run. Ask Home by `id`.
- Every refusal has a code and a sentence Ty can read.
- Off, revoked and Zero-egress are checked when a message arrives **and** again before acting.

## How it's kept honest

The message shapes live in one schema file in this repository. TypeScript and Swift types are generated from it. A set of recorded sessions is replayed through both sides in tests, so a change on one side fails the other's check before it ships.
