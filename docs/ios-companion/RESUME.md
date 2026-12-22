# Pick up here

Design of TIA's iPhone app. Branch `design/tia-ios-companion`, from `main` at `8a6c6a45`. Pushes here start no CI (only `claude/**` and `locai/**` do). Not a build: no app code exists.

**Status, 12-22, evening: round two is done and waiting for Ty's review.** Round one was approved ("exactly what I was thinking"). Round two adds Generate and Interact, his questions answered, and the background-process measurement.

| File | What it is |
|---|---|
| `HOW_IT_WORKS.md` | Plain English. Start here |
| `prototype/` | The tappable design, 19 moments. Live at https://claude.ai/artifact/GxuFgyN4MgyogWHD7egG86 (slug `81473080-dee3-461e-a066-64b1103dd5df`) |
| `TIA_HOME.md` | What moving her mind out of Chrome takes, measured |
| `APPLE_FRAMEWORKS.md` | What the iPhone and Watch give her |
| `CODEMAP.md` | Planned app, LocAI changes, questions for reviewers |
| `LINK_PROTOCOL.md` | The contract between phone and Mac |
| `DECISIONS.md` | The running record: Ty's rulings, D1 to D46, four open questions |
| `spikes/` | The experiments, ready to run again |
| `tests/` | Real taps through every flow: `python3 tests/second_round.py` (needs Playwright and Chrome; paths are at the top) |

In the prototype: `tia.js` her body, `goo.js` the liquid, `studio.js` the two worlds and the composer, `more.js` the other new moments, `app.js` the first round, `data.js` generated from LocAI, `art.js` the sample pictures.

Next, after his answers: tune the design, then lock it. The Hub build's kickoff should carry the three asks in `DECISIONS.md`.
