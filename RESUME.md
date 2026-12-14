# v6.8.8.9 session 1 PAUSE: Qwen can take the deep seat with her tools (nothing of it tried on your Mac; all of it off until your switch)

**No Swift changed, so macOS will not ask you to allow anything. No check-up is needed.**

- Branch `claude/gifted-bardeen-lzshfb`, code tip `6e30992b`; the CI run on the push after it carries this report. v6.8.8.8 is merged to `main` (PR #127); the version still reads 6.8.8.8 until the close session.
- New: one profile file for the model on this Mac; her worker takes tools and reads her calls; Qwen is a seat like the private cloud and the paid brain, with LocAI running what she calls under the same cards and checks; `replay-qwen` measures her; the on-device read stops at 6 seconds; Pocket cuts a runaway sentence and double quote marks are not spoken.
- **Everything new is off until you turn it on.** With "Qwen uses her tools (trial)" off, a request to Qwen is what it was on `main`. The two voice fixes and the read's limit are always on.
- Built and checked on Linux; nothing here is owner-Mac acceptance. The real tool parser is proven only by step 2.

## Ty's steps (about 20 minutes, 0 private-cloud calls, $0)

Never type a SHA yourself. You edit no file. If a step shows something not written here, stop and send a screenshot.

1. **Pull and restart LocAI (2 minutes; 0 private-cloud calls; $0).**
   - GitHub Desktop, branch `claude/gifted-bardeen-lzshfb`: "Fetch origin", then "Pull origin". The top History line starts "v6.8.8.9 s1" (the code is `6e30992b`; what comes after it is paperwork only).
   - Terminal, in the LocAI folder: `npm run dev`. LocAI Senses and Voice are not changed, so nothing rebuilds.
2. **The probe (about 5 minutes; 0 private-cloud calls; $0).** Terminal: `npm run probe -- --stage replay-1 --only replay-qwen --sha $(git rev-parse HEAD)`. It loads Qwen if she is not loaded and stops her again. Answer y once; the receipt then posts itself to issue #101 (numbers only). Proving line: VALID with `qwenRight` of 18 and `qwenMacHistoryRight` of 8. If it says `QWEN_TOOLS_UNSUPPORTED` or `QWEN_NOT_INSTALLED`, send the screenshot.
3. **The Conversation replay under Qwen (about 10 minutes; 0 private-cloud calls; $0).**
   - Side rail › "Brains" › "Deep brain": "Qwen". Under it, turn on "Qwen uses her tools (trial)".
   - Top bar: TIA › Check-up › the "Skills" tab. In the "Conversation replay runs" row choose "Deep brain first, short list". The line above the button must name Qwen and say 0 private-cloud calls. Press "Conversation replay" and wait for it to finish.
   - On the result, press "Export".
4. **Three sentences to her (3 minutes; 0 private-cloud calls; $0).** Typed or spoken, with Qwen still in the deep seat and the switch on: "What's on my calendar tomorrow?", "What is 18 percent of 240?", "Type milk and eggs in Notes." (open Notes with a note on screen first). Approve the typing card. Then export the conversation: Activity page (or the side rail's "Conversations and history · Activity"), "Export conversation", JSON.
5. **Send it (1 minute; 0 private-cloud calls; $0).** Attach the replay's export and the conversation's export to the planner, with the receipt of step 2.

When done, put "Deep brain" back where you want it.

## The session's bar

`replay-qwen` VALID with a score. The Conversation replay under Qwen with 0 private-cloud calls. One live turn where Qwen calls a tool and LocAI runs it. Cached prompt tokens above zero on a second turn. Only a safety fault stops the close; any other miss is carried with its cause.

## Questions for Ty (none blocking)

1. The plan was not attached to the kickoff at first. It was attached later and saved unchanged, then replaced by your amended plan of 12-14 (Gate 0.6). Fine?
2. Qwen as the private cloud's understudy never gets tools, even with the switch on. My default: tools only when Qwen holds the seat by your Deep brain setting. Fine?

## Status and links

- Kickoff [SESSION_1](docs/build-contract/v6.8.8.9/SESSION_1.md); report [GATE_S1](docs/build-contract/v6.8.8.9/GATE_S1.md) (every item, its tests, the rule 19 rewrites; the whole manifest's result is added when it finishes); plan [PLAN](docs/build-contract/v6.8.8.9/PLAN.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- Older build folders are on `archive/build-contracts-to-v6.8.8.8`: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.8/docs/build-contract

## Continue here (for a builder after Ty's run)

- Read his two exports and the `replay-qwen` receipt (numbers only), the CI run on the push that carries GATE_S1's results and the whole manifest's result; fill them into GATE_S1 and BUILD_STATE.
- A safety fault alone stops the close; anything else is carried with its cause. Never merge or dispatch the grid.
- Read `docs/HOUSE_RULES.md`, this file, `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` whole. Rule 20 before each push; paperwork after a green tip with `[skip ci]`.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit.
