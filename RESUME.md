Not ready: the last code commit is 16def6b8 (Gates R and E); its run has not finished. Gate 0 (ebf5b1cb) and Gate 0b (3655da54) are green; Gates H and M (c99bde18) are run 50358712654.
# v6.8.8.9 session 6: Stop A (the starts, Gemma, her hands and Music); Gates R and E pushed; Gates N and Q continue

**LocAI Voice, LocAI Senses and LocAI Browser were rebuilt in this session (Gates 0, H and M).** When you start LocAI after pulling, macOS may ask you to allow LocAI Senses again. If it does, or if typing in an app says it is not allowed: open System Settings › Privacy & Security › Accessibility, find **LocAI Senses** in the list, switch it off and on again (or, if it is missing, press **+**, press Cmd-Shift-G, type the LocAI folder followed by `/.locai/native/LocAI Senses.app`, and add it), then quit and reopen LocAI. If a play asks for Automation, allow LocAI Senses to control Music.

- Branch `claude/gifted-bardeen-lzshfb`. v6.8.8.8 is merged to `main` (PR #127); the version still reads 6.8.8.8 until the close session.
- Gate 0: LocAI no longer ends its own Voice app because its main thread is busy (the heartbeat is answered off the main thread; only a main thread stuck for 30 s is ended, as "stuck"). A local model always starts: when macOS says memory is tight you see a note, never a refusal. A model switch waits for the old one to be gone. A sentence lost with LocAI Voice is closed at once and she asks you to say it again. The three red spoken tests had a real cause (a stopped helper's late exit reached the next conversation), fixed.
- Gate 0b: Gemma has her own parameters (Qwen's saved ones stay Qwen's), a Top-K control (Off for both until her measure), her rose on her sliders and Conversation style, and the selector shows only the chosen model's line.
- Gates H and M: a typing after "open TextEdit" goes to TextEdit; when there is no document she gets one more round herself (File › New, then type) before LocAI says what stopped her; a web page that drops her typing gets one value write; Notes itself is in the hands probe; with Music closed the first play waits long enough to start; a play left "Needs your look" is closed with what the player said.
- Built and checked on Linux; nothing here is owner-Mac acceptance.

## Stop A: about 50 minutes in two parts you can run apart (about 6 private-cloud calls; $0)

Every command is typed in Terminal, in the LocAI folder. Each probe asks you once to answer **y**.

### Part 1: starts and Gemma (about 30 minutes; about 3 private-cloud calls; $0)

1. **Close the CI VM (1 minute; 0 calls; $0).**
2. **Pull and restart (5 minutes; 0 calls; $0).** GitHub Desktop › Fetch origin › Pull. Quit LocAI and start it again. Allow LocAI Senses if macOS asks (above). Wait until the composer no longer says "Getting ready"; note what it named while it waited.
3. **Three starts on each card you use (8 minutes; about 3 calls; $0).** TIA › Companion › side rail › Brains › Deep brain: choose **Private cloud**, start a conversation, say one sentence, end it. Then choose **Qwen 3.5 4B** (the composer says "Getting ready: Qwen 3.5 4B" until she is loaded), the same; then **Gemma 4 E4B**, the same. Every one must start. Export any that does not (TIA › Activity › Conversations › Export).
4. **Gemma (8 minutes; 0 calls; $0).** With Gemma chosen, look at her sliders in the side rail: they are rose, with a Top-K control reading Off. Then a spoken conversation of five turns. Export it.
5. **Her four settings (about 10 minutes; 0 calls; $0).** `npm run probe -- --stage replay-1 --only replay-qwen --only-list sampling-30 --model gemma4-e4b --sha $(git rev-parse HEAD)`. It asks Gemma the 30 replay sentences at each of four settings (1.0/0.95/64, 0.6/0.95/64, 0.3/0.95/64, 0.3/0.95/none) on this Mac.
6. **Memory beside her (2 minutes; 0 calls; $0).** `npm run probe -- --stage insights-a --only insights-hardware-sample --sha $(git rev-parse HEAD)`.

### Part 2: her hands and Music (about 20 minutes; about 3 private-cloud calls; $0)

7. **Her hands, practice pages and Notes (7 minutes; 0 calls; $0).** `npm run probe -- --stage hands-front --sha $(git rev-parse HEAD)`. It asks twice: once for the practice pages and TextEdit, once for Notes (it makes a note named "LocAI practice note (probe, made up)"; she never deletes, so delete that note yourself afterwards; answer **n** if Notes is on your never-touch list). Keep your hands off the mouse and keyboard while it runs.
8. **TextEdit and Notes by voice (8 minutes; about 3 calls; $0).** Quit TextEdit. With nothing clicked, say "Open TextEdit, make a new document and type session six works." and then, with a note open in Notes and nothing clicked in it, "Type milk and eggs in notes." Do both once with Deep brain on Private cloud and once on Qwen 3.5 4B. Export each conversation.
9. **Music closed (3 minutes; 0 calls; $0).** Quit Music. Say "Play" and something in your library, once. Export the conversation.
10. **Open the VM again.**

## After Stop A, by the numbers (the builder, never guessed)

- Gemma's default sampling becomes the setting with the most right of 30 in step 5 with no action you did not ask for and no false claim (a tie goes to the lower temperature).
- The default local model is the one with more right of 30 (Qwen's is 26); a tie keeps Qwen. A model's tools go on by default only at 27 of 30 or better.

## Continue here (for the next builder)

- Gates N (she says what she did in her own words) and Q (the seat's four misses, the word matches) are session 6's and not built. Start from "Continue here" in [GATE_S6](docs/build-contract/v6.8.8.9/GATE_S6.md), then Stop B as `SESSION_6.md` writes it.
- Rules: push each gate with its tests once its push check (`node scripts/preflight.mjs --runs-ci`, run in a clean worktree of the commit) is clean; never wait on a run; paperwork with `[skip ci]`, never as the tip of a code push. This clone is shallow: `git fetch origin 9b9152cf9db157c0ece2f2b65c2d00f630976d09` before preflight.

## Status and links

- Kickoff [SESSION_6](docs/build-contract/v6.8.8.9/SESSION_6.md); report [GATE_S6](docs/build-contract/v6.8.8.9/GATE_S6.md); plan [PLAN](docs/build-contract/v6.8.8.9/PLAN.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- Older build folders are on `archive/build-contracts-to-v6.8.8.8`.
