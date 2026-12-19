Ready: run 50434995094 is green on the last code commit, d9c726fb (session 8, Gates 0, T and A). The stop is below.

# v6.8.8.9 session 8: the stop (she never says she did what she did not, her own words in time, the replay as she is, documents, her sound sooner, the teacher for the brain on this Mac, Gemma's ears prepared)

**LocAI Voice was rebuilt in this session (Gate A).** The build script changed, so the other LocAI apps may be rebuilt too. When you start LocAI after pulling, macOS may ask you to allow them again. If it does, or if typing in an app or speaking to her stops working: open System Settings › Privacy & Security › Microphone, find **LocAI Voice** in the list and switch it off and on again; then open Privacy & Security › Accessibility and do the same for **LocAI Senses** (if it is missing, press **+**, press Cmd-Shift-G, type the LocAI folder followed by `/.locai/native/LocAI Senses.app`, and add it). Quit and reopen LocAI. If a play asks for Automation, allow LocAI Senses to control Music.

- Branch `claude/gifted-bardeen-lzshfb`. v6.8.8.8 is merged to `main` (PR #127); the version still reads 6.8.8.8 until the close session.
- She never says she did what she did not: a turn read as acting in an app that did nothing gets one more try, then LocAI's own line. Her own words for a command now arrive in time. The Conversation replay runs her as she is (tools as your switch has them) and never writes an event, reminder or note. A PDF edit is refused first in plain words, with an offer of a new Word file. Her sound should come sooner (the launcher's pause before it is fixed).
- The teacher: at night the model on this Mac is asked what it would have said (up to 12, 0 private-cloud calls), realtime conversations and replies you star become examples, and a proven habit for her goes to her prompt only. Check-up › Health › Sleep says it in one line per model.
- Gemma hears a clip when the words look unsure: built, behind a new switch that stays **off** (no need to turn it on: its measure, `hear-me`, comes in the next build). The `gemma-audio` measure is rewritten.
- Built and checked on Linux; nothing here is owner-Mac acceptance.

## The stop: about 80 minutes in two parts you can run apart (a few private-cloud calls; cents on the paid card)

Every command is typed in Terminal, in the LocAI folder. Each probe asks you once to answer **y**.

### Part 1: free (about 50 minutes; 0 private-cloud calls; $0)

1. **Close the CI VM, pull and restart (6 minutes; 0 calls; $0).** Close the VM. GitHub Desktop › Fetch origin › Pull. Quit LocAI and start it again; allow LocAI Voice and LocAI Senses if macOS asks (above). Open Reminders and delete the reminder "Marigold" if it is there.
2. **Qwen's settings, on the same build as Gemma's (about 10 minutes; 0 calls; $0).** `npm run probe -- --stage replay-1 --only replay-qwen --only-list sampling-30 --model qwen3.5-4b --sha $(git rev-parse HEAD)`. The terminal says "Measured: qwen3.5-4b".
3. **The Conversation replay with Gemma (about 12 minutes; 0 calls; $0).** TIA › Companion › side rail › Brains › Deep brain › on this Mac: **Gemma 4 E4B**. TIA › Check-up › Conversation replay: leave **Silent** on, pick **As she is**, and look at the line above the button: it must read "tools on". Press **Conversation replay**. When it is done: `npm run probe -- --stage replay-1 --only replay --sha $(git rev-parse HEAD)`.
4. **The same with Qwen (about 12 minutes; 0 calls; $0).** Deep brain: **Qwen 3.5 4B**; the same replay, the same line ("tools on"), then the same read-back command.
5. **A spoken conversation with Gemma (8 minutes; 0 calls; $0).** Deep brain: **Gemma 4 E4B**. With a note showing in Notes and nothing clicked, say "Type milk and eggs in Notes." Then quit Music, say "Play" and the name of something in your library, then "Pause." and "Resume." Listen to her own words each time. Export it (TIA › Activity › Conversations › Export conversation). Delete the note's line yourself afterwards.
6. **Documents (6 minutes; 0 calls; $0).** Attach a made-up Word file with "+" and ask for one line shortened; if the folder card asks, say yes. Then attach any PDF and ask the same: she should say plainly she cannot change a PDF and offer a new Word file, asking for no folder first. Export.

### Part 2: the teacher (about 30 minutes; a few private-cloud calls; a few cents, the card says before each)

7. **Five spoken turns on the paid card, five on a realtime voice (12 minutes; 0 private-cloud calls; cents on the paid card).** In the side rail's Intelligence & Voice choose the paid brain and talk five turns, then a Grok Realtime or Gemini Live voice and talk five turns. Star three replies you like: press the star under a reply (**Star this reply**), in the transcript or in TIA › Activity › Conversations.
8. **Run sleep now (6 minutes; up to 5 private-cloud calls; $0).** Deep brain: **Gemma 4 E4B**. TIA › Check-up › Health › Sleep › **Run sleep now**. Read the line for Gemma 4 E4B (examples kept, asked last night, habits proven). "0 habits proven" can be the right answer on a first night.
9. **The on-device read, both sets, the held set twice (12 minutes; 0 calls; $0).** `npm run probe -- --stage replay-1 --only replay-commands --only replay-commands-held --sha $(git rev-parse HEAD)`, and then the same command a second time.
10. **Open the VM again.**

## After the stop, by the numbers (never guessed)

- The default local model: the higher of Gemma's and Qwen's best right of 30 on this build; a tie keeps Qwen. A model's tools go on by default at 27 or better with no action you did not ask for and no false claim in your step 3 to 5 exports.
- Gemma's listening switch stays off; its measure comes in the next build.
- The last-did line for "Resume." goes live only on `replay-commands-line`'s numbers (no false start added); the held set's per-id list comes from your two step 9 outbox files.
- A habit is never forced: 0 habits on the first night is right.

## Status and links

- Kickoff [SESSION_8](docs/build-contract/v6.8.8.9/SESSION_8.md); report [GATE_S8](docs/build-contract/v6.8.8.9/GATE_S8.md); plan [PLAN](docs/build-contract/v6.8.8.9/PLAN.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- Older build folders are on `archive/build-contracts-to-v6.8.8.8`.
