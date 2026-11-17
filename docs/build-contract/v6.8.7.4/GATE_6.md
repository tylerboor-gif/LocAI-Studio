# v6.8.7.4 Gate 6 — The standing layer

**Linux-verified only; nothing here is proven on Ty's Mac.** Built on Gate 5 ([report](GATE_5.md)).
It runs only while LocAI is open, and Today says so.

## What was built

| Part | What it does | Where |
|---|---|---|
| The heartbeat | A beat at start-up, on waking from sleep (a one-minute tick that arrives much later than a minute), and every 15 minutes. Its state is kept on disk by the launcher, so after a restart or a sleep the first beat catches up from the last one. | `src/utils/tai/standing/heartbeat.ts`, `scripts/tai-standing/state.mjs` |
| Each beat | Reads cheaply: what's next today (calendar), reminders due today, new Mail since the last beat, job states, open loops, the Mac sense. Every read goes through the ordinary capability path, so Ty's switches and consents decide; a read that is off is skipped. **No model is woken**: every line comes from a fixed template. | `standing/beat.ts`, `standing/live.ts` |
| Mail | Only mail since the marker (the newest message already counted: a date, never content); the first read ever counts only today's. Only a count reaches the board ("3 new emails since 2:14 pm"); the launcher refuses any other Mail line. Nothing of Mail goes to memory, the private cloud, a notification or speech. | `beat.ts`, `state.mjs` (`MAIL_COUNT_LINE`) |
| Heavy idle work | TAI's own heavy work (the handover note, memory noticing, building the brief) runs only with no conversation, the Mac idle two minutes, memory pressure normal, and on power or above 30% battery; and only while "Idle work" is on. Turns, warm reads and what Ty asked for are never held. | `standing/client.ts` (`heavyIdleAllowed`), `service.mjs` (`idle`), `jobs/queue.ts` |
| Open loops | What, who owes it (TAI or Ty), where it came from: TAI's own promises (a job he is doing), commitments noticed in Ty's words (memory noticing's "commitment"), and jobs a restart interrupted. They close when the job finishes or Ty presses Done. | `standing/board.ts` |
| Suggestions | At most three, one tap to accept or dismiss, from a fixed table, each using a capability that exists: quit a big app under memory pressure (it still asks for a yes), run an interrupted job again, mark an old loop done. A kind dismissed twice is not offered for a week. | `board.ts` (`SUGGESTION_RULES`), `live.ts` |
| Today | The first view in TAI's area (not a new top-level space): "only while LocAI is open" and when it last checked, today's brief on demand (the morning brief's sections), what is still open, suggestions, what TAI is working on (the jobs board), and "Since last time" with why each note was made. | `src/components/TaiToday.tsx` |
| Speaking up | Off / Important only (default) / Chatty, plus quiet hours. Important is exactly: a reminder or Say Ty set; a job he asked for finishing while he is at the Mac; something due within ten minutes. Chatty adds suggestions and "Since last time" when he comes back. Never while taking minutes; never over Ty or TAI's reply (it waits, as a job's delivery does, then goes to the board); Stop stops it and a line queued before a Stop is dropped. Everything else goes to the board and a notification that opens Today (never Mail text). The board notes why he spoke. | `standing/speakUp.ts`, `live.ts`, `TaiAppHost.tsx` |
| What TAI may do without asking | One page, each row the existing setting (not a copy): Apple's private cloud, looking at the desk, seeing running apps, reading calendar, reminders and Mail for the brief, speaking up (with quiet hours), idle work. | `src/components/TaiAllowed.tsx` |

## Where it differs from the plan, and why

- **The beat runs in LocAI's page, not in the launcher.** The governed reads (switches, consents, the capability path) live
  in the page, and "only while LocAI is open" is then literally true. The launcher keeps its state on disk and the idle
  check (Mac idle time, power, the governor).
- **The start-up beat comes 30 seconds after LocAI opens.** Round 2's promise stands: TAI appearing reads nothing from the
  launcher (the browser's few connections are kept for the conversation). The idle-work switch is read then too.
- **The Mac's mute cannot be read in this build** (no audio-output read exists in LocAI's native apps). So "if the Mac is
  muted, notify instead" is not built: every line that is not spoken goes to the board and a notification, and every
  spoken line is also noted on the board.
- **Quiet hours** existed only per automation, so this is a new one-line setting under Speaking up (off until Ty sets it).
- **Ty's own Say automations** keep speaking when Speaking up is Off (his instruction outranks the general setting); they now
  wait for him and for TAI's reply, and a Stop drops them. See "Questions for Ty".
- **"Idle work"** had no setting; it is a new switch (on by default).
- Notifications use the browser's notification permission (the one Automations already asks for); clicking one opens Today.

## Verified on Linux, and not

New tests: `tests/live-session/v6874-gate6.ts` (heartbeat with a fake clock: start-up, timer, sleep, restart; speaking up;
open loops and suggestions; one beat's Mail and due-soon), `scripts/tai-standing/standing.test.mjs` (the state file),
`tests/mounted-ui/v6874-today.tsx` (5), `tests/mounted-ui/v6874-allowed.tsx` (5). Three tests' expected list of TAI's views gained
Today and the permissions page (`tai-tuning-workspace`, `v6863-test-lab-nav`, `tai-companion`); no assertion was loosened. Runs: [RESUME](../../../RESUME.md) › Escalations.

**Only a Mac can prove:** a real wake from sleep seen as a clock jump; the real reads under Ty's consents; that a spoken
line never lands over him; that a notification opens Today.
