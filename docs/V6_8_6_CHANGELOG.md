# v6.8.6 — Apple Cloud, Shortcuts & Senses Parity

**Candidate · QUALIFICATION IN PROGRESS (not started) · NOT RELEASED**

## In plain English

- **TAI can think harder in the cloud, when you ask.** Say "think harder" (or ask something deep) and TAI hands the question to Apple's Private Cloud Compute through your **TAI Cloud** shortcut. Ask him to "use ChatGPT" and he uses Apple's ChatGPT integration through **TAI ChatGPT**, or you can pick the **MacGPT** card.
  - He says so out loud ("Let me think on that one.").
  - He shows a calm blue **deliberating** look.
  - Every answer carries a receipt: where it went, what was included, how long it took. Pictures never go to a cloud lane.
- **Your own shortcuts.** TAI finds the shortcuts in your **TAI** folder. Each one is **Not approved**, **Ask first** or **Run freely**, and TAI only runs what you approve. He can also draft a shortcut *recipe* for you, with an **Open in Shortcuts** button.
- **Pick TAI's microphone.** The new **Mic** pill lets TAI listen through your iPhone or another input without changing your Mac's own setting. If your chosen microphone is already your Mac's input, TAI uses it the way that already works. If it's missing, TAI says so, uses the system default for now, and goes back to your choice when it returns. There is also an **echo-cancellation test** you can switch on.
- **Look through your iPhone.** "Look at my phone" can use Desk View or the iPhone Mirroring window; if both are there, TAI asks which.
- **Ready for macOS 27.** LocAI notices an OS or Xcode upgrade and rebuilds its helper apps, warning that macOS may ask for permissions again.
- **Mini composer.** When space is tight, the Voice and Mic pills become icons.

## Owner-Mac smoke (Gate S, three rounds)

The temporary smoke panel ran 14 checks on the owner's Mac (macOS 26.5.2). Results are committed under `docs/build-contract/v6.8.6/smoke/`.

- **Apple Cloud:** answered "PCC test complete." in 2.4 s.
- **MacGPT:** answered in 1.8 s.
- **Passed:** cancel, escalation, failure handling, deliberating look (owner Pass), Desk View (owner Pass), echo A/B, microphones, context fallback, retained state.

Fixed during the smoke rounds:
- RTF lane answers;
- the iPhone microphone start;
- the escalation check's criterion;
- the Mini composer overflow.

**Owner-Mac verified after round 3:** iPhone Mirroring (the owner confirmed it on `25b203c`).

**iPhone microphone (rounds 4–5).**
- On the owner's Mac, TAI talks through the iPhone microphone when the iPhone is macOS's input and TAI is on System default (round 4: 21 recognition results).
- Choosing the iPhone explicitly in TAI captured nothing. The device bound correctly, but its 48 kHz hardware rate met a node left at 44.1 kHz, so no audio arrived.
- Round 5 changes:
  - choosing the iPhone when it is already the Mac's input uses that proven path;
  - an explicit choice gets a fresh, rate-aligned and validated capture graph;
  - TAI only reports audio "streaming" once real audio reaches the recognizer;
  - one bounded recovery, then a plain "no audio" message;
  - your microphone choice is kept through a fallback.
- **Owner-Mac VERIFY:** the explicit (non-default) iPhone route is Linux-checked only.

## For engineers

- **LocAI Senses `shortcuts` module:** `ShortcutsRunner.swift`, Foundation only, Linux-simulated (sim A1–A22).
  - Run, list, open and cancel, with a 1 s heartbeat, a deadline, and SIGTERM then SIGKILL.
  - One run at a time; typed outcomes; RTF converted to plain text.
- **TS:** `senses/shortcuts.ts`; cloud lanes `brains/cloudLane.ts` (`withCloudLanes`), `cloudPrompt.ts` (24k budget, scrub, no sensory payloads), `cloudIntents.ts`; owner shortcuts `ownerShortcuts.ts` and `shortcutIntents.ts`.
- **Session protocol:** the `deliberating` state; `TaiCloudRoute` receipts.
- **LocAI Voice:**
  - `inputs`, plus `start(inputUID, voiceProcessing)`. Decisions are in `InputChoice.swift` (sim E1–E8); CoreAudio adapters in `AudioInputs.swift`.
  - The configuration observer is kept by token and settles instead of stopping.
  - The converter follows the device's format.
  - An `input-silent` watchdog reports a microphone that sends no audio.
- **LocAI Senses look:**
  - Desk View and the named iPhone Mirroring target.
  - `ScreenGeometry.swift` (sim G1–G5): the Mirroring window is captured as display+including, cropped.
- **Build stamp:** records the macOS build, SDK and compiler; `-D LOCAI_SDK_27` applies only for SDK 27 or later.
- **Tests:** nine new focused files, listed in the 6.8.6 release manifest. All 17 permanent suites remain blocking.
- **Version authorities:** 6.8.6.

The full grid and independent qualification have **not** run. No merge, tag, release or paid call.
