# v6.9 "First Light", session 2: a 10-minute check on your Mac and iPhone

> **Zero Swift changed: no Mac app is rebuilt.** Minutes 1 to 4 and 6 to 8 cost a few cents at most; choose the cheapest model where you are asked. Session 1's own check is in [GATE_S1](docs/build-contract/v6.9/GATE_S1.md) if you have not done it.

## Before you start (1 minute)

1. Pull `claude/loving-wright-aojtfz` in GitHub Desktop, restart LocAI's launcher and reload LocAI in Chrome. Leave its tab open.
2. On the iPhone, open TIA and tap "App updated" if it is offered.

## The check

| Minute | Do | Expect |
|---|---|---|
| 1 | iPhone: Generate. Tap **Pictures** and **Video** above the makers, then pick a cheap picture maker | The pill above your words says **Text → Image**. The settings are one row that slides sideways; the composer does not climb |
| 2 | Tap **Add image**, choose a photo, write "make it evening", send | The pill turns to **Image → Image** by itself. The picture comes, and is in the Gallery on your Mac |
| 3 | iPhone: Gallery. Open a picture that was made from another one and tap **Redo**. Then open a **video** and tap **Redo** | Words, settings and the source picture are back. The clip brings its seconds and shape. Do not send the video unless you want to pay for it |
| 4 | On the redone picture, tap **Make it move**; then Redo it once more and tap **Change it** | The picture becomes the source. The pill says **Image → Video**, then **Image → Image**, and only makers that can do that are offered |
| 5 | iPhone: Gallery › **+ Add**. Choose a photo, write a line, **Add to Gallery** | "In your Gallery on your Mac" once it is there. On the Mac it is sharp and your line is its prompt. With the Gallery locked, Add says so and does nothing |
| 6 | Mac: open Roundtable and leave it there. iPhone: Interact › **Roundtable**, two cheap seats, one turn each. Ask something short | Each answer comes under its own name with its cost, and the table's total at the end. The same table appears on the Mac while they speak |
| 7 | Ask a second question on the phone and press **Stop** while the first seat speaks | What was said stays, and it says Stopped. On the Mac the table shows the same |
| 8 | Mac: TIA › Activity, open a real conversation, **Distill to Build Plan**. Look at who writes it and the cost, then **Write the plan** | The plan grows in the window. You may close the window; it goes on. If a turn carries your Mail, it says that this turn stays on your Mac |
| 9 | **Download .md**, then **Open in Hub › Build from a plan** | The file is in Downloads. The Hub opens a new job with the plan attached under "Build from a plan". **Nothing has started**; discard the draft if you do not want it |
| 10 | Abilities › Zero-egress on, then Distill once more, in Interact or Roundtable | Only the model on your Mac can be picked. It is free and takes some minutes; Stop works. Turn Zero-egress off again |

**If something is not right,** tell Claude the minute and what you saw.

## Know before you go on

- **The iPhone needs LocAI's tab awake on your Mac** for Generate, Interact, Roundtable and the Gallery, as before.
- **A Producer or project files stay at the Mac:** the ways to behave that need them are not offered on the phone.
- **Web search at a table from the phone:** a dollar limit can only hold what has an upper price, and a search has none. So the seat answers without it and says that it was left out, as on the Mac.
- **Read a distilled plan before you build from it.** At its end it lists the claims it left out because nobody said them, and files it names that nobody named.
- **Two older faults are gone:** a Producer who wrote two files in one answer lost the first, and a project sent to the Roundtable could be lost.

## Status and links

- CI: green, [52047515635](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/52047515635) on `92d77078`. The commit after it changes only papers.
- Report: [GATE_S2](docs/build-contract/v6.9/GATE_S2.md). Plan, as you sent it: [PLAN](docs/build-contract/v6.9/PLAN.md). Kickoff: [SESSION_2](docs/build-contract/v6.9/SESSION_2.md). Gate by gate: [BUILD_STATE](BUILD_STATE.md).
- Not merged, no milestone grid: those are yours, at the build's end. `package.json` stays 6.8.8.14 until Gate Z.

## Continue here

Session 3: the headers and view pills lined up on every LocAI page, and Test Bench progress bars that know how long a CI run of that size took before. No Swift. What sessions 1 and 2 left is under "Not done and not claimed" in their reports.

## Questions for Ty

None.
