# TIA Link: the contract between the phone and Home

Draft 4, 2026-12-23. For reviewers and builders. One channel, used by the iPhone now and by the Chrome page once TIA Home exists. Nothing here is built.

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

**Still there?** Both sides send `ping` and answer `pong` as ordinary messages, since a web page can't send WebSocket's own. No answer in time means the line is dead: close it, reconnect, resume from `lastSeq`. The phone also checks at once when its screen wakes or its network changes. Speech that arrived while the screen was off is shown, never blurted.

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
| `needs` `.cleared` | **New.** One event for anything waiting on Ty: kind, urgency, a short line, a link to the exact thing | Approvals, `hubShell.ts:200` `needsYou`, triggers, bookings |
| `composer` | The composer contract, below | Capability and price tables |
| `review` | A finished job's review card, below | `hub.ts` artifacts, `interactiveArtifact.ts` |
| `make.progress` `make.done` | A picture or film growing, then its preview ticket and receipt | Generate pages |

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
| `make` | provider, model, values, prompt, attached pictures, the price he was shown | Home checks the values against today's contract and refuses if the price rose |
| `ask` | provider, model, values, text, attachments | Same |
| `voice.start` `voice.sound` `voice.end` | Free app only: short pieces of sound, in order | They enter the Mac's recogniser where its own microphone does (`Voice/VoiceModule.swift:1109`). Never stored |
| `file.find` `file.open` | A name; then a result's id | Home answers with a ticket, never a path |
| `verdict` | jobId, artifactId, revision, contentHash, accept / revise / reject, words | Signed. Refused if the revision has moved on |

## Approvals

1. Home sends the request with every field that will be used. It may wait for hours. When he opens it, the phone asks for a fresh `challenge`; Home checks the terms again and returns one that lasts two minutes and works once.
2. The phone draws the sheet **from those fields** and computes the digest itself: SHA-256 over the canonical JSON of `{requestId, capabilityId, arguments, terms, page, control, shown, challenge}`. `shown` is the exact text on the sheet, written by the phone from the fields. Text from a model is never shown as the terms. What he sees is what he signs.
3. Hold, then Face ID, then the consent key signs the digest.
4. Home checks the signature, that nobody else settled it, and that the challenge is its own, unused and in time. For a web page it reads the page again. Any difference voids the yes and sends a new request.
5. One claim. A second is refused.

Low-stakes creates (a calendar event with no guests, a reminder) take a tap and the device key.

Today LocAI refuses paying on a web page outright (`browser/commitRules.ts`), and Ty presses Pay himself. This design carries the v6.9 goal; it doesn't change that rule. Ty decides when it does.

## The composer contract

The phone knows no models. Home sends this on connect and whenever a table changes:

```jsonc
{ "world": "generate", "contract": "sha256…",
  "providers": [{ "id": "xai", "name": "Grok", "accent": ["#f5f5f5", "#0a0a0a"],
    "models": [{ "id": "grok-imagine-image-2.0", "name": "Imagine Image 2.0", "kind": "image", "refs": 5,
      "controls": [
        { "id": "ratio", "name": "Aspect", "type": "ratio", "values": ["auto", "1:1", "16:9"], "default": "auto" },
        { "id": "count", "name": "Images", "type": "choice", "values": [1, 2, 3, 4, 6, 8, 10], "default": 1 } ],
      "price": { "unit": "image", "table": { "2K/low": 0.06 } } }] }] }
```

- Six kinds of control cover everything LocAI has today: `ratio`, `choice`, `slide`, `switch`, `many`, `text`. A kind the phone doesn't know is left out, and the phone says so.
- Every `make` or `ask` names the contract it was drawn from. If the table has changed, Home sends the new one and the phone regrows.
- The phone's price is for show. Home's is the one that counts.

## The Roundtable

The composer contract also carries the room: LocAI's presets with what each needs, the settings that belong to everybody, and per seat what that model takes. The phone sends one `table.start` with the seats, their settings, the room, the question and the price he was shown. Home checks all of it against today's contract.

| Home sends | When |
|---|---|
| `table.turn {seat, state}` | Someone starts thinking, or takes the floor |
| `table.words` | Their words, in order |
| `table.spent` | After each turn, from the same ledger the Mac uses |
| `table.floor {verdicts, ready}` | It's his turn. `ready` when the room says it's ready for the Hub |

A phone that drops off doesn't stop a table. It asks for what it missed by turn number, like every other stream.

## The Gallery

`gallery.days` gives the days, counts and shapes, so the wall and the spine are laid out before any picture arrives. `gallery.thumbs` sends small copies for what's on screen. `gallery.open` sends one full picture. `gallery.redo {id}` returns a ready composer state (provider, model, values, prompt, and a note if anything had to change) and sends nothing to a provider. `gallery.find {words}` returns ids. If the Gallery is locked on the Mac, all of these wait for his face.

## First Light

The film needs three facts, and they are ordinary link events: the socket opened, the key was accepted, and `hello` arrived with his day. There's no message made for the film.

## Files

`file.open` returns `{ ticket, name, type, bytes, pages, preview }`. The preview is a small picture of page one, sent with the answer. The bytes come from `GET /link/v1/file/<ticket>` in ranges: one device, one file, ten minutes. Never a path. Home checks the folder's permission again when the ticket is used, and writes one Activity line.

## The review card

```jsonc
{ "jobId": "…", "artifactId": "…", "revision": 2, "contentHash": "sha256…", "kind": "interactive-web",
  "line": "Bigger, and it rounds up now.", "checks": { "passed": 7, "of": 7, "notes": [] },
  "workers": [], "spentUsd": 0.45, "actions": ["accept", "revise", "reject"], "body": { "ticket": "…" } }
```

A web result opens from its own single-use address, `GET /link/v1/run/<ticket>`, inside a frame with `sandbox="allow-scripts allow-forms"`. The answer carries this header:

```
Content-Security-Policy: sandbox allow-scripts allow-forms; default-src 'none'; script-src 'unsafe-inline';
  style-src 'unsafe-inline'; img-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'
```

The rules are the ones LocAI uses today (`interactiveArtifact.ts:132`), plus `sandbox` in the header, which gives the app no origin even if its address is opened directly. **Don't load it as text (`srcdoc`):** it would inherit the phone page's own lock and not run. Checked in Chrome; Safari still to do. Never add `allow-same-origin`.

## Alerts

One `needs` event feeds every device. The free Home Screen app receives it by Web Push, the native app through Apple's service. Both arrive sealed.

Home sends straight to Apple's push service with a key kept in the Mac's Keychain. The visible text is always "TIA needs your yes" or "TIA has something for you". The real content is encrypted with a key from pairing and opened by the app's notification extension on the phone, so Apple carries it but can't read it. Lock-screen progress uses only fixed phrases.

Home sends nothing while he's active at the Mac, during quiet hours, or twice for the same thing. Answering anywhere withdraws it everywhere.

## The travel pack

Sent on connect and refreshed at most every 15 minutes: core memories, her note, seven days of calendar, the last 20 turns, timers. Mail, Reminders, Contacts and the Shelf are left out unless Ty turns them on. Stored with iOS's strongest file protection, excluded from backup, wiped on unpair. The phone never edits it.

## Whose ears (D56)

Home keeps one record: `{ears: mac | phone, since, input}`. Only the holder's sound reaches her recogniser.

| Step | What happens |
|---|---|
| `voice.start` | Home looks first. Nobody listening: `voice.go`, and the phone opens its microphone. The Mac is listening, or this iPhone is a live input for any app on the Mac: `voice.busy {owner, input}`, and the phone's microphone stays shut |
| `voice.start {take: true}` | Only after he taps "Talk here instead". Home pauses the Mac's listening, keeps its input choice untouched, then sends `voice.go` |
| `voice.sound` | Goes in as its own stream. It's never published as an audio device |
| `voice.end`, or five seconds with no sound message | Home gives the ears back to the Mac, as they were |

Home never sets the default input, never picks another microphone on the phone's account, and never treats a paused Continuity microphone as lost while the phone has the ears. Her voice plays on the device that has the ears.

**Six checks on Ty's own hardware, before this ships:** (1) iPhone is the Mac's microphone, open the app and read: after locking it again, the Mac still hears him. (2) Same, then talk in the app: it asks first, and the Mac hears him again afterwards. (3) Close the app mid-sentence. (4) Turn Tailscale off mid-sentence. (5) A FaceTime call on the Mac is using the iPhone's microphone: the app won't take it without asking. (6) The app open and untouched for ten minutes: the microphone light never comes on.

## Failure rules

- Never show a held request as done.
- Never retry anything that may have run. Ask Home by `id`.
- Every refusal has a code and a sentence Ty can read.
- Off, revoked and Zero-egress are checked when a message arrives **and** again before acting.

## How it's kept honest

The message shapes live in one schema file in this repository. TypeScript and Swift types are generated from it. A set of recorded sessions is replayed through both sides in tests, so a change on one side fails the other's check before it ships.
