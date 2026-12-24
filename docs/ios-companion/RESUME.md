# Pick up here

Design of TIA's iPhone app. Branch `design/tia-ios-companion`, from `main` at `8a6c6a45`. Pushes here start no CI (only `claude/**` and `locai/**` do). Not a build: no app code exists.

**Status, 12-23: rounds one and two are approved, calm and quick seats stay, bounce on by default (T16).** This pass adds the Roundtable, the Gallery, her brains' settings, First Light and the one-pair-of-ears rule, for his review. v6.8.8.12 (Hub) is closing with the three asks in it. v6.8.8.13 is TIA Home; connecting starts when it lands (T22).

| File | What it is |
|---|---|
| `HOW_IT_WORKS.md` | Plain English. Start here |
| `prototype/` | The tappable design, 26 moments. Live at https://claude.ai/artifact/GxuFgyN4MgyogWHD7egG86 (slug `81473080-dee3-461e-a066-64b1103dd5df`) |
| `TIA_HOME.md` | What moving her mind out of Chrome takes, measured |
| `APPLE_FRAMEWORKS.md` | What the iPhone and Watch give her |
| `CODEMAP.md` | Planned app, LocAI changes, questions for reviewers |
| `LINK_PROTOCOL.md` | The contract between phone and Mac |
| `DECISIONS.md` | The running record: Ty's rulings, D1 to D67, three open questions |
| `spikes/` | The experiments, ready to run again |
| `tests/` | Real taps through every flow: `first_round.py`, `second_round.py` `third_round.py` and `fourth_round.py`, which look for colliding or cut-off words on every screen (needs Playwright and Chrome) |

In the prototype: `tia.js` her body, `goo.js` the liquid, `studio.js` the composer, `rim.js` tables and brains, `gallery.js`, `film.js` First Light, `third.js` round three's moments, `more.js` round two's, `app.js` the first round and the shell, `art.js` the sample pictures, `samples.js` made-up words, `data.js` and `data2.js` generated from LocAI.

Next: his word on this round and on D66. When v6.8.8.13's kickoff is written, it carries D56 (one pair of ears), D67 (what works on day one) and `LINK_PROTOCOL.md`.
