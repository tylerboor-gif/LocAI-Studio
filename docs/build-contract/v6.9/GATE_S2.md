# v6.9 session 2: gate report

**NOT RELEASED.** Built on Linux on `claude/loving-wright-aojtfz`, from `90de1f8b` (session 1). Kickoff: [SESSION_2](SESSION_2.md). Plan: [PLAN](PLAN.md). `package.json` stays 6.8.8.14. **Zero Swift changed**: no `.swift` file and not `scripts/tai-native/build.mjs`; no Mac app is rebuilt. No provider was called; $0.

**CI:** green on the second try, [52047515635](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/52047515635) on `92d77078`, 3 min 2 s, receipt valid (9 passed, 0 failed); 60 of 60 test files, measured from the first run. That one, [52045649339](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/52045649339) on `6962ede6`, passed 1,011 of 1,013 test files; the two it named are mended at their causes. The commit after the green one changes only papers.

## Item by item

| Item | State | Where |
|---|---|---|
| **0** The test race when a phone is refused while it still sends | DONE. It was not only the test; the server had two faults. It cut the line while the phone was sending, so the reason was lost (10 of 10 said 1006 where 1009 was meant): now it reads and drops the rest for a moment, then closes. And Zero-egress cut every line again at its next look, also one that was just being told that Zero-egress is on: now it cuts only what was asked before the door shut | `scripts/remote/ws-frame.mjs:129`, `scripts/remote/remote-tai.mjs:164`; `tests/support/linkClient.mjs:16`; ten runs in a row, 88 of 88 each |
| **A1** The mode stands in the composer; Add image; Pictures or Video | DONE. The mode is a button: it lists all five and says what each needs | `src/pocket/composer.ts:100`, `:257`; `src/pocket/offer.ts:36` |
| **A1** After Redo, the picture can be changed or made to move | DONE. Both hang from the picture itself | `src/pocket/composer.ts:253` |
| **Ty's note, during the session** The settings do not climb | DONE. One row on the composer that slides sideways; those out of sight are droplets on its edge | `src/pocket/composer.ts:165` |
| **A2** Redo for clips and with source pictures | DONE. A clip comes back with its seconds, resolution, shape and what to avoid; sources come as small copies and a name, and the Mac reads the originals when it makes | `src/utils/tai/link/worldsGallery.ts:43`, `:119`; `src/pocket/gallery.ts:138` |
| **A3** `gallery.add`: one of his own pictures into the Gallery | DONE. The lock is asked before the picture's place is given up; 3,072 px, no EXIF or place; said "added" only when it is there | `scripts/remote/tia-link.mjs:448`, `scripts/remote/link-look.mjs:17`, `worldsGallery.ts:137`, `src/pocket/camera.ts:9`, `src/pocket/worlds.tsx:43` |
| **B1** One Roundtable loop, one store | DONE. The page, his iPhone and a second LocAI tab write one list | `src/utils/roundtableRunner.ts:65`, `src/utils/roundtableStore.ts`, `src/components/RoundtableWorkspace.tsx:529` |
| **B2** A whole table live on the iPhone | DONE. Two or more seats, each answer under its name with its cost, Stop, the room's hard stop and target, the phone's day, and going on with the same table | `src/utils/tai/link/worldsTable.ts:87`, `src/utils/tai/link/composerMath.ts:71`, `src/pocket/composer.ts:272` |
| **C1** One distiller for the three conversations | DONE | `src/utils/distillBuildPlan.ts:44`, `:157`, `:214` |
| **C2** The button and one window | DONE | `src/components/DistillPlanModal.tsx`; `src/components/TaiTranscriptHistory.tsx:172`, `src/pages/Chat.tsx:2394`, `src/components/RoundtableWorkspace.tsx:721` |
| Tests, their registration, the codemap, RESUME's check | DONE; 0 design allowlist entries added | `src/utils/bench/suites.ts`, [TEST_DISPOSITION](../../TEST_DISPOSITION.md) "v6.9 session 2" |

## What was different from the kickoff, and why

- **Redo's sources travel as names, not pictures.** The phone gets a thumbnail and `{ id, index }`; the original never leaves the Mac for it.
- **An added picture is filed as LocAI files one it is given:** maker "local", $0, "from your iPhone", with his words or "Added from your iPhone" as its prompt. There was no older upload format to match.
- **A phone keeps a Producer and project files at the Mac.** Ways to behave that need either are not offered there.
- **The Roundtable's button has its name on it,** where the kickoff said compact: beside five icons a sixth would not be found.

## Gate C: what a distilled plan holds

1. Every turn of the conversation is in what the model reads, numbered, in its own words, with who said it. A reply he cut off counts as far as he heard it.
2. **A turn of TIA's that carries his Mail, calendar or another private source stays on the Mac** unless his switches let a paid brain see it. The model is told that a turn is there and not what it says; the window and the plan both say so. The model on his Mac reads everything.
3. A claim stands only if it names a turn of this conversation; that turn's own words stand beside it. The others are listed as left out, and so is every file that nobody named.
4. The machine-readable list at the end is written by LocAI, never by the model, and the whole is frozen by its SHA-256. With no claim that stands, the plan can be downloaded and the Hub's button says why it cannot take it.
5. A paid model shows about what it will cost first; what it cost is booked as "distill-plan", also when he stops it. The model on his Mac writes it part by part (it answers 768 tokens at a time), costs nothing and works with Zero-egress on.
6. Closing the window neither stops it nor loses it. Nothing is saved, sent or started: "Open in Hub › Build from a plan" opens a new job's page with the plan attached, and he starts it there.

## What two independent reviews and the new tests found, all fixed before the CI push

| Found | Now |
|---|---|
| **A Roundtable answer he had paid for could be lost** when LocAI was open in two tabs, or when the page read its list while an answer was being saved | A change is kept until it is stored, and is made again on what is stored at that moment, under a lock both tabs take. In five runs with two busy tabs nothing was lost |
| **His iPhone's Hard Stop did not hold a table that only warns.** A run quoted at $0.21 could have spent $2.40 | It is a second, strict ceiling over the whole answer, and a refusal names it |
| The warning at his target was never given | It stands under the answer on the phone while they go on, and in its end |
| A seat that was billed for thinking alone was told as "Not asked", $0 | It failed, with its cost and the true reason; a cost nobody reported is "not known" |
| A follow-up from the phone wrote over what he had set for that table at the Mac | A table he has touched at the Mac keeps his settings; the phone's choices hold for its own answer |
| Stop did nothing while Redo's source pictures were being read, and the picture was then made and paid for | Stop counts from the press |
| A table with one unpriced seat was held against his day at $0.25, whatever the others cost | At the known price and $0.25 more |
| Going on with a table on the phone in another way to behave sent the seats both ways | The phone's own way holds for its answer; words he wrote for that table himself stay |
| A web search that a spending limit kept out was not mentioned on the phone | The seat says "Left out under this turn's dollar ceiling: Web search" |
| **A plan that ran out of room was taken as a whole one** (GPT, Grok, DeepSeek and the model on his Mac each say it in another way) | It is gone on with, twice at most. If it is still not whole, he can read and download it and the Hub is not given it. DeepSeek's cut answers now also say so in a Roundtable and in the Hub |
| **Words in a conversation could take the place of LocAI's own list of claims,** if they read like another plan's | They are made plain text, and a plan whose frozen list is not exactly the one shown is refused |
| **"Allow it without a price" carried over to the next model** he chose with "Make it move" | It counts for one thing only |
| Text of the plan outside the asked-for headings was dropped without a word; "Not in Scope" was read as a goal | Every way of writing the headings is understood, and what stands outside them is kept |
| Send could go out while his photos were still being read, without them | It waits, and says "Reading it…" |
| A cost that nobody reported was said as nothing | "At least $X", or "not known" |
| A line break in a conversation's first message could make every plan of it unusable | A name is one plain line. TIA's never comes from a turn that stays on the Mac |
| A plan written on this Mac may hold his Mail, and nothing said so before the Hub got it | The window and the plan say so, and those turns are never quoted |
| "One T1 GPU" counted as turn 1 | Only `[T1]` does; `[T1-T3]` is three turns |
| A setting that was out of sight lost the keyboard's place when it slid into view | The place stays |
| Escape did not close the plan's window; a menu that opens over the page could not be used from the keyboard, anywhere in LocAI | Both do |
| CI: the Roundtable's page now led, through the plan's window, to TIA's own Mac tools in the import graph, which no Hub or Roundtable file may | The window names the few facts it reads of a model itself and imports none of TIA's |
| CI: "Copy" and "Download" in the plan are 18 px tall in the Mac's font, where the test excused 16 and 17 | They are 28 px there, and nothing is excused |

Known and left: in the light theme the shared primary and danger buttons read at 4.1 to 4.4 to 1 and the red notice at about 3.7, below the 4.5 that LocAI's own checks ask for on the phone; and "Copy" and "Download" on a code block are 16 to 18 px tall everywhere but in the plan's window. Both are older than this session and stand on every page, so they belong to session 3's sweep.

## Two older faults found on the way, both mended

- **A Producer who wrote twice in one answer lost the first file.** The page kept the list it had when the answer began. It reads the live one now.
- **A project sent to the Roundtable could be lost** when the Roundtable page saved its own older list over it. There is one list now.

## Tests

New: `tests/live-session/v69-s2-mobile-gen-and-gallery.ts`, `tests/live-session/v69-s2-roundtable-and-distill.ts`, `tests/mounted-ui/v69-s2-pocket-and-distill-ui.tsx`. Changed under house rule 19: each with its reason in [TEST_DISPOSITION](../../TEST_DISPOSITION.md). Deleted: none.

Run here on Node 24:

- `npx tsc -b`, `check:design` (no new allowlist entry), `check-no-artifacts`, `preflight --runs-ci`: pass. Boot check: 56 views, 0 problems.
- `node --test scripts/remote/*.test.mjs`: pass.
- Every test file `preflight` names under `PUSH_TEST_FILES`, the new and changed ones among them: pass.
- The built app in a real browser: a Roundtable was distilled by a stand-in for the model on his Mac, and the plan stood attached under "Build from a plan" in the Hub, with no job made.

## Not done and not claimed

Ty's Mac and a real iPhone; Safari and Tailscale; a real provider's answer, so also how good a plan each model writes; the milestone grid; the merge.
