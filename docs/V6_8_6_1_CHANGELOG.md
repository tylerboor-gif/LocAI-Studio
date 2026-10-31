# LocAI 6.8.6.1 — Scribe Mode, Minutes Delivery & TAI Voice Pilot

**Candidate, not released. Independent qualification has not run.**

## In plain English

- **TAI takes minutes.** Say "TAI, take minutes" (or tap Take minutes). TAI stops conversing and listens. He shows a calm
  scribing state and a TRANSCRIBING row in the conversation, and the composer shows the elapsed time, the word count and the
  last line heard. Say "TAI, that's a wrap" to stop, "TAI, cancel minutes" then "yes, discard" to throw it away, or "TAI, are
  you still taking minutes?" for a status line. The phrases work the way Apple's recognizer actually writes TAI's name
  ("Thai", "Ty", "tie").
- **Minutes you can trust.** Rolling notes are written during the meeting (Apple on-device first, local Qwen second). When
  it ends, local Qwen writes the minutes: a short summary, decisions, action items and open questions, with times. An action
  item gets an owner only if that name was said aloud taking the work, and a date only if one was said. With no model
  available, the minutes quote the transcript's own sentences instead. An optional Apple Cloud pass may reword them but
  never add, drop or re-own an item.
- **Where they go.** One minutes pill in the conversation opens the minutes window, which offers Copy, Send to Apple Notes
  (your "TAI Save to Notes" shortcut), Export .md and Change project. The Markdown is saved in a LocAI Project ("Meetings"
  by default).
- **The raw transcript stays private.** It is kept in TAI's own storage on this Mac for 30 days by default (owner setting),
  then removed with a visible note on the minutes. The minutes window's **Full transcript** shows it with times, plus Copy
  and Export. Minutes, Projects, Hub and Gallery never expire.
- **TAI can speak in a voice you design.** A local Qwen3-TTS pilot (mlx-audio 0.5.9 in its own managed runtime). Voice
  Calibration's voice studio has presets, Design a voice, Import a reference clip, Clone and lock, and Preview. The voice
  menu offers Apple, Qwen3-TTS or Both. Barge-in still works, and if Qwen3-TTS is slow (over 1.5 s to first audio) or fails,
  Apple speaks that sentence instead.
- **Set up from the app.** The voice engine installs once, after your approval, with a progress display. Installed model
  weights are found where they are (symlinked or elsewhere) and never redownloaded.

## Owner-Mac smoke fixes (Gate S, three rounds)

- Installed voice models were hidden by an over-strict cache check; Preview gave up before trying, and long previews
  overflowed one native call. All three are fixed (Preview speaks).
- "Thai take minutes" and "Ty, that's a wrap" were not recognized as commands. Both are fixed, and the stop phrase can
  also end a longer sentence.
- The minutes were empty: Qwen's final pass was refused (it asked for more than the worker's 768-token limit), and
  rolling intervals depended on a recognizer clock. Both fixed; refusal reasons are kept on the minutes.
- The scribing visual looked frozen, then chunky. It now animates at the normal resting cadence and pulses when it hears
  speech.
- The minutes moved from a large card in the conversation to one pill. The full transcript opens inline in the minutes
  window. A power test never writes minutes.

## Not claimed

Real-Mac meetings of 20+ minutes, conversation in the new voice, engine switching and reduced motion are owner-Mac
items (`docs/build-contract/v6.8.6.1/OWNER_MAC_SMOKE.md`). Cloud evidence is Linux simulation and fixtures only.
