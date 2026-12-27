# v6.9 session 2: gate report

**NOT RELEASED.** Built on Linux on `claude/loving-wright-aojtfz`, from `90de1f8b` (session 1). Kickoff: [SESSION_2](SESSION_2.md). Plan: [PLAN](PLAN.md). `package.json` stays 6.8.8.14. **Zero Swift changed**: no `.swift` file and not `scripts/tai-native/build.mjs`; no Mac app is rebuilt. No provider was called; $0.

**CI:** CI_LINE

## Item by item

| Item | State | Where |
|---|---|---|
| **0** The test race when a phone is refused while it still sends | DONE. It was not only the test: the server cut the line while the phone was sending, so the reason was lost (10 of 10 said 1006 where 1009 was meant). Now it reads and drops the rest for a moment, then closes | `scripts/remote/ws-frame.mjs:129`; `tests/support/linkClient.mjs:16`; ten runs in a row, 87 of 87 each |
| **A1** The mode stands in the composer; Add image; Pictures or Video | DONE. The mode is a button: it lists all five and says what each needs | `src/pocket/composer.ts:99`, `:256`; `src/pocket/offer.ts:36` |
| **A1** After Redo, the picture can be changed or made to move | DONE. Both hang from the picture itself | `src/pocket/composer.ts:252` |
| **Ty's note, during the session** The settings do not climb | DONE. One row that slides sideways under the words; those out of sight are droplets on its edge | `src/pocket/composer.ts:164` |
| **A2** Redo for clips and with source pictures | DONE. A clip comes back with its seconds, resolution, shape and what to avoid; sources come as small copies and a name, and the Mac reads the originals when it makes | `src/utils/tai/link/worldsGallery.ts:43`, `:119`; `src/pocket/gallery.ts:138` |
| **A3** `gallery.add`: one of his own pictures into the Gallery | DONE. The lock is asked before the picture's place is given up; 3,072 px, no EXIF or place; said "added" only when it is there | `scripts/remote/tia-link.mjs:448`, `scripts/remote/link-look.mjs:17`, `worldsGallery.ts:137`, `src/pocket/camera.ts:9`, `src/pocket/worlds.tsx:43` |
| **B1** One Roundtable loop, one store | DONE. The page, his iPhone and a second LocAI tab write one list | `src/utils/roundtableRunner.ts:65`, `src/utils/roundtableStore.ts`, `src/components/RoundtableWorkspace.tsx:529` |
| **B2** A whole table live on the iPhone | DONE. Two or more seats, each answer under its name with its cost, Stop, the room's hard stop and target, the phone's day, and going on with the same table | `src/utils/tai/link/worldsTable.ts:79`, `src/utils/tai/link/composerMath.ts:71`, `src/pocket/composer.ts:271` |
| **C1** One distiller for the three conversations | DONE | `src/utils/distillBuildPlan.ts:43`, `:135`, `:186` |
| **C2** The button and one window | DONE | `src/components/DistillPlanModal.tsx`; `src/components/TaiTranscriptHistory.tsx:172`, `src/pages/Chat.tsx:2394`, `src/components/RoundtableWorkspace.tsx:721` |
| Tests, their registration, the codemap, RESUME's check | DONE | `src/utils/bench/suites.ts`, [TEST_DISPOSITION](../../TEST_DISPOSITION.md) "v6.9 session 2" |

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

REVIEW_SECTION
## Two older faults found on the way, both mended

- **A Producer who wrote twice in one answer lost the first file.** The page kept the list it had when the answer began. It reads the live one now.
- **A project sent to the Roundtable could be lost** when the Roundtable page saved its own older list over it. There is one list now.

## Tests

New: `tests/live-session/v69-s2-mobile-gen-and-gallery.ts`, `tests/live-session/v69-s2-roundtable-and-distill.ts`, `tests/mounted-ui/v69-s2-pocket-and-distill-ui.tsx`. Changed under house rule 19: each with its reason in [TEST_DISPOSITION](../../TEST_DISPOSITION.md). Deleted: none.

Run here on Node 24:

- `npx tsc -b`, `check:design` (no new allowlist entry), `check-no-artifacts`, `preflight --runs-ci`: pass. Boot check: 56 views, 0 problems.
- `node --test scripts/remote/*.test.mjs`: pass.
- The new files, every changed test file, and the 56 test files that name the Roundtable page, the transcript page or their styles: pass.
- The built app in a real browser: a Roundtable was distilled by a stand-in for the model on his Mac, and the plan stood attached under "Build from a plan" in the Hub, with no job made.

## Not done and not claimed

Ty's Mac and a real iPhone; Safari and Tailscale; a real provider's answer, so also how good a plan each model writes; the milestone grid; the merge.
