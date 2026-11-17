# v6.8.7.4 Gate 5 — TAI knows his Mac

**Linux-verified only; nothing here is proven on Ty's Mac.** Built on corrective round 3
([report](CORRECTIVES_ROUND_3.md)).

## What was built

| Part | What it does | Where |
|---|---|---|
| The Mac sense | One reading, read only: the five apps using the most memory and the most processor (by name; an app's helper processes count as the app), memory pressure, swap in use, free disk, power and battery, heat. Public commands only (`ps`, `sysctl vm.swapusage`, `pmset -g batt`, the disk's free space, the health sampler); no `sudo`. It stays on this Mac and goes to no cloud. | `scripts/tai-standing/macSense.mjs` |
| The setting | "Let TAI see which apps are running", a `Toggle`, on by default. Off: no app is named anywhere (the reading, what TAI is told, Health), and TAI cannot offer to quit an app. Kept in `.locai/tai/preferences/standing.json`. | `scripts/tai-standing/service.mjs`, `src/components/insights/WhatsRunning.tsx` |
| Health › "What's running" | The reading as a card: the numbers, and with the setting on the top five apps by memory and by processor, LocAI's own parts marked. Read when shown and on "Read again"; no timer. The old card of LocAI's own processes is now called "LocAI's own parts". | `WhatsRunning.tsx`, `InsightsHealth.tsx` |
| "Why is my Mac slow?" | A question about how the Mac is doing (a request, not a mention) is answered from one reading, read by LocAI first and handed to the model like the calendar. The model is told to answer from the reading only, and never to say it quit or changed anything. | `src/utils/tai/standing/macTurn.ts` |
| Quitting an app (a Commit) | "Quit Safari": TAI asks every time and names the app ("Quit Safari? It will close the way its own Quit does, and it may ask you to save first. Say yes to quit it."). The launcher binds the approval to that one app for a minute, one use. Only a plain yes on the next turn of the same conversation quits it; "no" or anything else drops it (and anything else is answered as itself). The quit is the app's own Quit (AppleScript, the name passed as an argument), never by force. "Quit" is said only when the app is really gone; otherwise "still open, it may be asking you to save". The Finder and LocAI's own parts are never offered. | `scripts/tai-standing/quitApp.mjs`, `macTurn.ts` |
| The memory governor | From macOS's memory pressure. **Warning:** TAI's own heavy work waits (the heartbeat's jobs: the handover note, memory noticing, the brief) and so does a check-up nobody asked for. **Critical:** also his own idle voice model is unloaded (nothing deleted; it loads again when needed), and he says so once per spell on the board, naming the largest apps when the setting allows. Every act is counted. | `scripts/tai-standing/governor.mjs`, `jobs/queue.ts` (`mayStartIdle`), `evals.mjs` |

## Where it differs from the plan, and why

- **The governor never holds a conversation turn, Qwen's warm read, or anything Ty asked for or set up.** Ty's receipts
  show memory pressure "warning" on about half of all turns (76 of 149 in a week); holding those would stall TAI's own
  conversation. It counts how often it acts (`acts`: warning, critical, idle work held, check-ups held, parts released,
  notices; turns held and warm reads held are always 0).
- **Check-ups:** only a check-up nobody asked for waits. One Ty starts (from Health, or a probe) runs as before, so his
  `onit` check-ups are never stalled by pressure. See "Questions for Ty".
- **"Releasing idle parts"** is the voice model only in this build (when nothing is speaking and "Keep TAI ready" is off).
  Qwen is not unloaded: it is part of the conversation path.
- TAI's spoken yes is the approval for a quit (bound in the launcher to the app named, for one minute). There is no
  separate card.

## Verified on Linux, and not

New tests: `scripts/tai-standing/standing.test.mjs` (6), `tests/live-session/v6874-gate5.ts` (4),
`tests/mounted-ui/v6874-whats-running.tsx` (3). Run: see [RESUME](../../../RESUME.md) › Escalations.

**Only a Mac can prove:** the real `ps`, `sysctl`, `pmset` and statfs readings; that an app really quits through its own
Quit; the governor under real pressure; what "critical" frees.
