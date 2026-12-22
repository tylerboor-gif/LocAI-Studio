# Pick up here

Design of TIA's iPhone app. Branch `design/tia-ios-companion`, from `main` at `8a6c6a45`. Pushes here start no CI (only `claude/**` and `locai/**` do). Not a build: no app code exists.

**Status, 12-22, night: rounds one and two are approved ("a really solid design").** This pass adds calm mode and quick seats for his review, folds in a second opinion (D47 to D55), and fixes the panel he found. The build order is settled: v6.8.8.11, the Hub build with three small asks, TIA Home, the free Home Screen app, v6.9.

| File | What it is |
|---|---|
| `HOW_IT_WORKS.md` | Plain English. Start here |
| `prototype/` | The tappable design, 20 moments. Live at https://claude.ai/artifact/GxuFgyN4MgyogWHD7egG86 (slug `81473080-dee3-461e-a066-64b1103dd5df`) |
| `TIA_HOME.md` | What moving her mind out of Chrome takes, measured |
| `APPLE_FRAMEWORKS.md` | What the iPhone and Watch give her |
| `CODEMAP.md` | Planned app, LocAI changes, questions for reviewers |
| `LINK_PROTOCOL.md` | The contract between phone and Mac |
| `DECISIONS.md` | The running record: Ty's rulings, D1 to D55, two open questions |
| `spikes/` | The experiments, ready to run again |
| `tests/` | Real taps through every flow: `first_round.py`, `second_round.py` and `third_round.py`, which looks for colliding or cut-off words on every screen (needs Playwright and Chrome) |

In the prototype: `tia.js` her body, `goo.js` the liquid, `studio.js` the two worlds and the composer, `more.js` the other new moments, `app.js` the first round, `data.js` generated from LocAI, `art.js` the sample pictures.

Next: his word on calm and quick seats, then lock the design. **The Hub build's kickoff carries the three asks in `DECISIONS.md` [T13].**
