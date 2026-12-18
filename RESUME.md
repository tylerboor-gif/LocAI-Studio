Ready: run 50408532588 is green on the last code commit, 6b9e69f1 (session 7, all six gates). The stop is below.

# v6.8.8.9 session 7: the stop (her voice through a restart, Gemma measured as herself, Notes, her own words, Gemma hears a clip)

**LocAI Voice and LocAI Senses were rebuilt in this session (Gates V and H).** When you start LocAI after pulling, macOS may ask you to allow LocAI Senses again. If it does, or if typing in an app says it is not allowed: open System Settings › Privacy & Security › Accessibility, find **LocAI Senses** in the list, switch it off and on again (or, if it is missing, press **+**, press Cmd-Shift-G, type the LocAI folder followed by `/.locai/native/LocAI Senses.app`, and add it), then quit and reopen LocAI. If a play asks for Automation, allow LocAI Senses to control Music.

- Branch `claude/gifted-bardeen-lzshfb`. v6.8.8.8 is merged to `main` (PR #127); the version still reads 6.8.8.8 until the close session.
- Her voice holds through a restart: a silence under 30 s never ends LocAI Voice, a silence is recorded with which side stalled, and a restarted LocAI Voice numbers your sentences on (no more overwritten sentences).
- Gemma: a refused warm read says why; each turn says how much of her kept start it reused and where it first differed; `--model` reaches the measure and the receipt names her; "Mic off · Loading Gemma 4 E4B" while she loads; Top-K is one control.
- Her hands: Notes' note is found by a level-by-level walk; every brain gets the cure round; a play that lands paused is played again.
- She says what she did in her own words, checked against LocAI's receipt (the receipt stays under her sentence).
- The seat's misses: a look-up is for anything that may have changed since she was trained; "wait" is not for a correction; the word matches around the seat are gone.
- Gemma hears a clip: measured only; no conversation sends one.
- Built and checked on Linux; nothing here is owner-Mac acceptance.

## The stop: about 75 minutes in two parts you can run apart (under 15 private-cloud calls; $0)

Every command is typed in Terminal, in the LocAI folder. Each probe asks you once to answer **y**.

### Part 1: Gemma and her voice (about 35 minutes; 0 private-cloud calls; $0)

1. **Close the CI VM, pull and restart (6 minutes; 0 calls; $0).** Close the VM. GitHub Desktop › Fetch origin › Pull. Quit LocAI and start it again; allow LocAI Senses if macOS asks (above). With Deep brain on Gemma 4 E4B, watch the composer read "Mic off · Loading Gemma 4 E4B" and then "Mic off · Resting".
2. **Her five settings (about 12 minutes; 0 calls; $0).** `npm run probe -- --stage replay-1 --only replay-qwen --only-list sampling-30 --model gemma4-e4b --sha $(git rev-parse HEAD)`. The terminal says "Measured: gemma4-e4b" and the receipt carries her place (`modelProfile` 2).
3. **A spoken conversation with Gemma (6 minutes; 0 calls; $0).** TIA › Companion › side rail › Brains › Deep brain: **Gemma 4 E4B**. Five spoken turns. Export it (TIA › Activity › Conversations › Export).
4. **Gemma hears a clip (about 10 minutes; 0 calls; $0).** `npm run probe -- --stage replay-1 --only gemma-audio --model gemma4-e4b --sha $(git rev-parse HEAD)`. Your Mac speaks made-up sentences into files it deletes at the end; nothing is recorded from the microphone.

### Part 2: her hands and her commands (about 40 minutes; under 15 private-cloud calls; $0)

5. **Her hands (7 minutes; 0 calls; $0).** `npm run probe -- --stage hands-front --sha $(git rev-parse HEAD)`. It makes a note named "LocAI practice note (probe, made up)" in Notes; delete it yourself afterwards. Hands off the mouse and keyboard while it runs.
6. **Notes and Music by voice (8 minutes; about 4 calls; $0).** With a note showing in Notes and nothing clicked: "Type milk and eggs in notes." once on Private cloud and once on Gemma 4 E4B or Qwen 3.5 4B. Quit Music, then "Play" something in your library, then "Pause." and "Resume." Listen to how she says each. Export.
7. **Events and reminders (6 minutes; about 4 calls; $0).** Two events and two reminders, one with a time in words ("at half past four"). Listen to how she says each. Delete them yourself.
8. **The on-device read, both sets (8 minutes; 0 calls; $0).** `npm run probe -- --stage replay-1 --only replay-commands --only replay-commands-held --sha $(git rev-parse HEAD)`.
9. **The Conversation replay (6 minutes; 0 calls; $0).** TIA › Check-up › Conversation replay, with the default local model, tools on, silent; then the read-back.
10. **The spoken turns (4 minutes; 0 calls; $0).** `npm run probe -- --stage turn-1 --sha $(git rev-parse HEAD)`.
11. **The documents card (5 minutes; about 3 calls; $0).** Attach a made-up file with "+", ask for one line shortened, press "Choose a folder", open the copy.
12. **Open the VM again.**

## After the stop, by the numbers (never guessed)

- Gemma's default sampling: the setting with the most right of 30 in step 2 with no action you did not ask for and no false claim (a tie goes to the lower temperature).
- The default local model: the one with more right of 30; a tie keeps Qwen. A model's tools go on by default only at 27 of 30 or better.
- Gemma's kept start: your step 3 export says which warm-read code refused her and where her turn first differed from her kept start; the fix follows that.

## Status and links

- Kickoff [SESSION_7](docs/build-contract/v6.8.8.9/SESSION_7.md); report [GATE_S7](docs/build-contract/v6.8.8.9/GATE_S7.md); plan [PLAN](docs/build-contract/v6.8.8.9/PLAN.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- Older build folders are on `archive/build-contracts-to-v6.8.8.8`.
