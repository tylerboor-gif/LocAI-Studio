# v6.8.7.2 Gate 7 — Close

Version 6.8.7.2 (`package.json`, `src/types.ts`, the Releases page). Candidate, NOT RELEASED, NOT QUALIFIED. No candidate
is named until Owner Checkpoint B is read. Reports in this folder: [GATE_0](GATE_0.md), [GATES_1_6](GATES_1_6.md), this
file.

## Probe stages

- `insights-a`: native builds, LocAI Browser checks (WebCrypto guard and no keychain item, takeover, parallel reads,
  fresh-answer time split), `apple-bridge`, exact Apple token count, one hardware sample, the four models' request shapes,
  the Evaluations package build, and a three-sample judged evaluation on Apple's model and on Qwen (`insights-evals`).
- `insights-b`: everything in `insights-a`, plus a quick check-up for both models, cancel mid-run, yield to a voice
  session (asks first), the summary route's sections, sample retention, live sampling stops when Health is hidden, no
  `ollama` in the launcher's health reply, exact counting on the Apple route.

## Hands-on list for Ty (Checkpoint B)

1. Open **Decision Lab**. It opens on **TAI's models › Overview**. Read the one sentence at the top: it should say how TAI
   is doing (or, on a fresh Mac, explain a check-up).
2. Press **Run a check-up**, Quick. Check that the time estimate shows before it starts. Let it finish. Overview's
   donut and Skills fill in, and each skill shows its engine as Apple Evaluations.
3. In **Skills**, open "Why it missed" on a skill with a failure and press **Open in the Workbench**; the prompt is filled in.
   Press **Ask both** and see Apple's and Qwen's answers side by side.
4. Start another check-up and press **Stop** partway. It says "Check-up stopped. Nothing more was run."
5. Talk to TAI for a few turns. Then open **Health**: speed per model, stalls, heat and memory move once a second. Switch
   to another tab and back; it doesn't run in the background.
6. Open **Turns**. Your turns are listed; open one to see what each model saw, rate it, and press **Add to test set**.
7. Open **Routing**: who answered what. Under "by kind of request", pin one kind to Qwen, ask TAI one such question, and
   see Qwen answer. Then set it back to the default.
8. Switch the lens to **Governor**. Its tabs are there without Routing or Apple probe; leave the Decision Lab and come back:
   it remembers the lens.
9. Hub › **Squad › New models**: clear the backlog (mark a few "Not for LocAI", Undo one). Recently added shows the four
   new models. Open one and follow it to **Proven** (it needs the one real reply you sent at Checkpoint A).
10. Send one message each to Fable 5.2, GPT-6.1 Terra, Gemini 4 Carbon and Gemini 4 Hydrogen on Interact; check the price
    shows before sending. The old TAI Diagnostics links open **Health**.

Then type "receipts are in".
