# v6.9 "First Light", session 1: an 8-minute check on your Mac and iPhone

> **Two Mac apps are rebuilt: LocAI Voice and LocAI Senses.** macOS may ask again for the microphone and for Chrome; choose Allow. Nothing in this check costs money. This was the build's only Swift: sessions 2 to 4 change none.

## Before you start (2 minutes, most of it waiting)

1. Pull `claude/loving-wright-aojtfz` in GitHub Desktop and stop LocAI's launcher.
2. In LocAI's folder, rebuild and test the two apps:

```bash
npm run tai:native-check
```

3. Start the launcher and reload LocAI in Chrome. On the iPhone, open TIA and tap "App updated" if it is offered.

## The check

| Minute | Do | Expect |
|---|---|---|
| 1 | Ask TIA for something long out loud. While she talks, say two ordinary words, such as "the garage" | She stops, also when your words take two or three seconds to be recognised. Do it twice, then cough once while she talks: she goes on |
| 2 | Chrome: LocAI and a web page in the same window, LocAI's tab in front. Ask "what page do I have open?" | She names the page beside LocAI and says that it is not the one in front. (Needs "The tab in front" on, in Abilities) |
| 3 | Mac: TIA › Today. iPhone: Now | **Hub & Decisions** on the Mac and the number on the iPhone's **Today** pill are the same. The four parts under NEEDS YOU add up to its number. The line under Today says "even while LocAI is closed" if TIA Home is on |
| 4 | Mac, Today: **Archive** one old "smoke" job | It is gone from the list at once, and the iPhone's number goes down by one within a second or two. It is in the Hub's archive |
| 5 | iPhone: Today › Results › a result that waits | No Revise button; "Revise or reject on your Mac." Accept, Try it here and the files are there as before |
| 6 | iPhone: Today › Files | As before, with one line saying where pictures and a search inside files are turned on |
| 7 | Mac: Abilities › Permissions & Sources › Files she can read › **On your phone**: turn both on. iPhone: Files, open a picture; then look for a word that is only inside a document | The picture opens, with Share or save. The document is found and says "Your words are in it" |
| 8 | iPhone: Brains › Abilities › Files on your phone: turn the pictures off, then try to turn them on | Off at once, and the pictures are gone from Files. Turning on is refused: it is done at your Mac |

**If something is not right,** tell Claude the minute and what you saw. If the rebuild itself fails, send `.locai/native/report.json`.

## Know before you go on

- **"The tab in front" now looks further.** When Chrome's front tab is LocAI or no web page, she may read the address and title of your other Chrome windows and tabs, never a private window. Its card in Abilities says so. Turn it off there if you want none of that.
- **Archive or Dismiss.** A job that has run is archived, with everything it made. One that never ran cannot be archived, so its button says Dismiss: it leaves the list, stays in the Hub, and comes back if what it waits for changes.
- **A Hub job that only finished is not a decision.** It is under "While you were away" on both, and in no number.

## Status and links

- CI: green, [52028801433](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/52028801433) on `3d9e635b`. The commit after it changes only papers.
- Report: [GATE_S1](docs/build-contract/v6.9/GATE_S1.md). Plan, as you sent it: [PLAN](docs/build-contract/v6.9/PLAN.md). Kickoff: [SESSION_1](docs/build-contract/v6.9/SESSION_1.md). Gate by gate: [BUILD_STATE](BUILD_STATE.md).
- Not merged, no milestone grid: those are yours, at the build's end. `package.json` stays 6.8.8.14 until Gate Z.

## Continue here

Session 2: Generate on the iPhone (pictures from pictures, video, the full Redo, upload to the Gallery), a Roundtable with no window, "Distill to Build Plan". No Swift.

## Questions for Ty

None.
