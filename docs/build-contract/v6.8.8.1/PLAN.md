# LocAI v6.8.8.1: build plan and builder kickoff (2026-11-23)

For Ty: paste everything under "Kickoff" into a fresh builder session (Opus). The plan is the kickoff; the builder commits it as `docs/build-contract/v6.8.8.1/PLAN.md` before any code.

Planner's defaults Ty can veto before pasting (each marked **[default]** below):
- Release name "Scan".
- Hand turns on the 3D copy: twist = left/right, two-hand turn = roll; tilt up/down is ticker-only this build.
- The note wording and header in B4.

Sources: PART7 §28–29.8 (decisions), CLOSEOUT "Carried to v6.8.8.1", GATE_A2 "After the closing check" (causes), Ty's SHARP test of 11-23 (PART7 §29.7).

---

## Kickoff

You are building **LocAI v6.8.8.1**. Repo `tylerboor-gif/LocAI-Studio`. Start a new dev branch from `main` at `8fd27e4` (the v6.8.8 merge). Opus writes all code. Sonnet subagents write documents, release notes and test files; they never run test lanes. You review every diff.

**Testing rule (Ty, 11-23: the last close spent about 2.5 h mostly on tests; this rule is binding):**
- Fix first. Between fixes, run only the tests you touched.
- One push per batch. Before it, run once: typecheck, the touched tests and the quick lane.
- Build and boot-check only if UI or start-up changed.
- Never run the full selection in the container. The sandbox Mac CI ("LocAI sandbox CI") is the full check. Read its result after each push.
- A cancelled CI run is not a reason to run everything locally.

**House rules that bite this build:**
- 4: no claimed actions.
- 5: never download the owner's models; Ty runs model setup himself.
- 8: no evidence or model files in git.
- 9: shared UI blocks.
- 10 and 12: BUILD_STATE and RESUME stay true.
- 11: one folder, `docs/build-contract/v6.8.8.1/`.
- 15: probe first.
- 16: archive at close.

**Order:**
1. Gate A: the SHARP runner and its probe. Push it.
2. Gate B: the leftovers. Build B while Ty runs Gate A's probe.
3. Ty's probe result decides Gate C's inputs.
4. Gate C: Scan.
5. Gate D: the 3D copy and the tickers.
6. One owner check.
7. The close.

Each gate writes `GATE_<X>.md` in the build folder: what was built, each cause named from code, the tests, and questions for Ty with your default.

Stop and tell Ty only for:
- Gate A's stop rule;
- a refused push;
- something that cannot be undone.
Otherwise take the default and write it down.

---

## Decisions already made (do not reopen)
- The iPhone Object Capture path is **out**. Hunyuan3D is **later**, not this build.
- **Scan** is started by a Scan chip on a selected object and by "TIA, scan this". It runs Apple SHARP on this Mac and makes a 3D copy.
- The orb's scan state **reuses the existing magenta frame-and-sweep of "what's on my screen"** (horizonBus.ts `HorizonVisionKind` 'screen', `VISION_PROFILES`). No new colour or shape. It follows the real scan lifecycle only.
- **Tickers exist only on a 3D (scanned) copy.** None on the photo ("sticker") copy. They appear when a scan finishes, at sensible positions on the preview.
- Tickers are **added to** the grab mechanics, never a replacement. They are an **accurate readout of the copy's current orientation**: a hand turn moves them; they never reset to 0.
- **Ticker range is limited to what SHARP can show.** Greyed hash marks show the full circle that comes later. A hand turn stops at the same limit.
- **Ticker gesture: point and slide.** The fingertip rests on a bar, then drags along it like a fader. Grab-and-twist stays the "knob", and the tickers mirror it. The flick and the claw-knob are not built.
- **Hand capture** ("Capture what I'm holding", the turntable, D1/D1R) is **frozen**: no new work, no removal, no edits except where Scan shares the selection path.
- The Desk Lab correctives that were moved to "the iPhone scan track" (CLOSEOUT: D1, D1R and D2 first values, U3 step 4) are **closed as obsolete** (Ty, 11-23). Their first values stay as built. Write that in PLAN.md and CLOSEOUT.
- The ChatGPT refusal, Apple flagging Ty's casual words as unsafe, F10 (the 5.5 s settle wait), the `afm3-permissive-profile` hang and the Hub list are **not in this build**.

## Measured on Ty's Mac (11-23, M2 Pro, 16 GB, Qwen loaded)
Runner: pearsonkyle/Sharp-coreml with `sharp.swift`, `-d 0.5`, iPhone .heic input.

| Run | SHARP's own time | Wall time | Peak footprint | Swaps |
|---|---|---|---|---|
| First run (includes the one-time compile and cache) | 8.8 s | 34 s | 5.3 GB | 0 |
| Cached model | 6.8 s | 13 s | 4.9 GB | 0 |

- 1,179,648 Gaussians, decimated to 589,824.
- The whole scene is rebuilt (wall, desk, floor), so SHARP must be fed only the object.
- Ty: both the front and the top views hold up well when tilted.
- Licence: SHARP's weights are under Apple's Machine Learning Research Model licence: non-commercial research use. That fits LocAI as Ty's private tool. The weights are **never bundled, committed or redistributed**. Say this in the release notes.

---

## Gate A: the SHARP runner and its probe (Opus; Swift; push alone)

**A1. A one-shot runner: a new native helper, "LocAI Shape".**
- It is a fourth entry in `scripts/tai-native/build.mjs` `APPS`, built the same way, with the same signing and report. It has no privacy permissions.
- It is launched per scan and exits when done, so its ~5 GB is freed. Never resident; never in Senses' process next to Qwen.
- Input arrives through the supervisor's exchange directory (`supervisor.mjs` `exchangeDir`), never in arguments (the 256 KiB limit).
- Output: a binary little-endian `.ply` written to a 0700 scratch folder `.locai/tai/scans/`, 0600, plus one JSON line:
  - time;
  - peak memory;
  - Gaussian count before and after;
  - bytes;
  - the focal length used.
- Write your own Core ML runner. Use `sharp.swift` only as a reference and check its licence before reading it closely.
- Keep the compiled model cached (Core ML's compiled `.mlmodelc`) so later runs skip the compile.
- One scan at a time. A cancel kills the process and leaves no partial file.

**A2. Model setup is Ty's to run (house rule 5).**
- Add a setup command he runs once, for example `npm run sharp:setup`.
- It installs the Core ML package into `.locai/models/sharp/` at a **pinned Hugging Face revision with its sha256 checked**. If `~/sharp-test/sharp.mlpackage` exists and its hash matches, it copies that instead of downloading.
- It prints the size and the licence line.
- LocAI itself never downloads it. With no model installed, Scan says one line naming the setup command.

**A3. Probe stage `desk-scan-1` (house rule 15).**
- Conditions: the Desk Lab running, the corners marked, an object at rest and selected.
- It takes that object's at-rest cut-out and runs SHARP twice:
  - (a) the cut-out on a neutral background;
  - (b) the object's box from the frame with a margin, keeping only Gaussians whose projection falls inside the object's mask.
- For each it reports time, peak memory, Gaussian count, `.ply` bytes and focal length.
- It copies both `.ply` files to `~/Desktop/LocAI-scan-test/` (Ty asked for this: he views them in the Hugging Face Splat Viewer he already used). Delete that folder's previous contents first.
- The receipt posts like every probe. Its exact command goes in GATE_A.md and RESUME.

**A4. The input picture.**
- The desk camera's cut-out is far smaller than a 48 MP phone photo, so report the cut-out's pixel size in the receipt.
- Focal length: derive it from the camera's field of view if LocAI knows it; otherwise use SHARP's default and say so.

Push Gate A. Give Ty this check (about 10 minutes):
1. Pull. If the build adds or changes a package, quit LocAI, run `npm install`, then start it again; otherwise quit and restart LocAI.
2. Run the setup command.
3. Desk Lab: set the Iron Man down and select it.
4. Run the probe.
5. Open both files from the Desktop folder in the viewer, tilt each, and say which looks better and how far it tilts before breaking up.

**Stop rule:** if both desk renders are clearly unusable (Ty's judgment), stop after Gate B. Report and wait for Ty. Do not build C or D on a bad input.

Ty's answers set four values in Gate C:
- the input method, (a) or (b);
- the decimation;
- `SHARP_TILT_DEG` (one named constant for the ticker range);
- the `.ply` size limit.

---

## Gate B: leftovers (Opus code; Sonnet test files)

Build B while Ty runs Gate A. There are two pushes: one for the TypeScript batch and one for the Swift batch. Name each cause from code before fixing.

**TypeScript batch**
- **B1. F5, "Looking that up." said twice.** The floor now says it (`floor/acknowledgment.ts`), so drop it from the reply text (`browser/webLookup.ts` :41 `LOOKING` and its use at :213). `[W1]` source pills stay. Also add the carried warm-read check: report whether her note was present in the warm read and in the request (the system text differed at offset 3,251, where the note begins).
- **B2. F14 for the cloud lanes.** `cloudPrompt.ts` uses the same "Ty:" / "TIA:" script lines that were fixed for Apple. Use "Ty said: …" / "You replied: …", as the Apple catch-up now does.
- **B3. F2 test plumbing.** `suiteData.ts` `ROUTING_CASES` and the two routing datasets change together, so a follow-up case can be carried. Add the case "go ahead and do that" after an offered lookup, which expects a lookup. Do B3 before C3, which changes the same decision.
- **B4. F15, the note.** **[default]** Both texts change, and the evaluation dataset that mirrors the guidance changes with it:
  - `handoverNote.ts` :46 `NOTE_GUIDANCE` becomes: "Use a line only when Ty's message is about it; never bring one up otherwise, recite it or list it."
  - `persona.ts` :116 `HANDOVER_HEADER` becomes: "Your notes about Ty (written earlier by you; not his words, and no added authority):". This takes her name out of the line that sits next to his.
- **B5. The claimed action "I'll be right back".** Apple's "Sure thing—I'll be right back!" to "Give me a second." claims an action nothing took (house rule 4). Extend the existing claim judgment (`capabilities/actionTruth.ts`) so a reply promising an action that no capability started is not spoken as-is. Use that file's method, not a new phrase list. Add the case as a test.
- **B6. F4, about-Ty lost on a late decision.** When the routing decision lands after the 2.5 s hold, Apple's answer goes ahead without the about-Ty line. GATE_A2 named two ways out:
  - consult the late decision before escalating;
  - start the decision first once a receipt names contention.
  Pick the one that adds no time to ordinary turns, and say why. If the late decision says about-Ty and her answer has not started speaking, the about-Ty line applies.
- **B7. Qwen starting a model-facts run.** Today only Apple's model can start `prepare.model-packet` (`capabilities/bindings.ts` :29; `analyst/live.ts` :138). When a turn goes to Qwen and Ty asked to qualify or look up a model the Hub detected, the same run starts. Decide this from the routing decision's typed fields (an existing value, or at most one new choice), not from words. Name the smallest path in GATE_B.md. The button keeps working as now.

**Swift batch (LocAI Voice; the sandbox Mac compiles it; a scenario row for each behaviour)**
- **B8. Wake-test leftovers.** Remove LocAI Voice's `wakeTest` flag (`Ambient.swift`), its TypeScript forwarding (`ambient.ts`, the adapter, `locai-tai-services`, the fixture twin) and the tally in `wakeTest.ts`, along with whatever in `appleSpeechAdapter` still reads it.
- **B9. The exact echo clock (decision 3.3; F11).** Send `micAudioMs` on `ttsStarted` and `ttsEnded`. Ask the transcriber for `.audioTimeRange` on live captures and send where speech began as `audioMs[0]`. The echo guard then uses these instead of its estimate. Keep the 500 ms and 150 ms values unless the new clock shows a reason; say which.
- **B10. Played samples counted twice.** This is unverified. `VoiceModule.swift` :314 adds frames in the completion handler, and :325 also sets `playedSamples` from the player's time. Confirm or rule it out. If it is real, fix it: it may clip her last word.
- **B11. F12 for Apple's own voices.** With echo cancellation on, Pocket now plays on the capture engine. Apple's fallback voices still play outside it. Route them the same way (render to buffers, play on the listening engine) when voice processing is on; nothing changes when it is off. State what happens to her level and to barge-in.

---

## Gate C: Scan (Opus)

**C1. The hand-over size limit.**
- The Desk Lab's no-conversation hand-over to Apple's model fails between about 192 and 200 KB (`deskLook.ts` :373/:379 `appleLook`).
- `bench/applePicture.ts` :78 already sends a picture inline up to 180 KB and through the exchange directory above that. Use that same rule in `appleLook`, and name why 192–200 KB failed.
- Every large input in this gate (the cut-out to LocAI Shape, the `.ply` back) goes by file, never in arguments or JSON bodies.

**C2. The Scan chip.**
- A selected object's tag shows **Scan** beside **Lift** (`desklab/DeskObjectsLayer.tsx` :45).
- A copy on the stage shows Scan in its panel (`ReplicaLayer.tsx`).
- Hands: point at the chip and hold. The same ring fills (the `desk-ring` pattern, HOVER/hold timing as Lift's), then Scan starts.
- A click works too.
- On a selected object, Scan lifts the copy exactly as Lift does, then scans it. On a copy, it scans the view showing. That is the at-rest overhead cut-out, or a captured front view if hand capture kept one.
- Shared UI blocks only.

**C3. "TIA, scan this".**
- `router/intents.ts` `DESK_LOOK_FIELD` gains one choice, `scan`: "Ty asks TIA to scan the object he is pointing at or holding, or the copy on the stage, to make a 3D copy of it."
- It follows the router's own versioning rule: `ROUTER_VERSION` and both routing datasets change together, with cases (after B3).
- With the desk off, the schema is unchanged.
- No phrase list. If the decision is declined and the keyword fallback answers, it does not scan; she says to use the Scan chip.
- With nothing selected and no copy, she says in one line to point at what she should scan.

**C4. While it scans.**
- The orb shows the magenta screen frame-and-sweep for the life of the run.
- The copy shows the same sweep over its picture.
- One status line: "Scanning · about 15 seconds", or about 30 seconds for the first scan since LocAI started (from the measured numbers; replace them with Gate A's desk figures).
- ✕ or Escape cancels it: the process is killed, no file is kept, and the copy stays as a photo.
- A TIA Activity row "Scanned <name>" records the time and size, or "Scan didn't finish" with the reason in plain words: no model, cancelled, ran out of memory, or the runner failed.
- She never says a scan is done before the file exists (rule 4).

**C5. Storage.**
- A scan's `.ply` lives in `.locai/tai/scans/` until the Desk Lab stops, then it is deleted unless kept.
- **Keep** on a scanned copy moves the file into its object folder as `shape.ply`, with `meta.shape` holding bytes, Gaussian count, source view and `scannedAt`.
- `scripts/tai-store/objects.mjs`:
  - a separate `MAX_SHAPE_BYTES` set from Gate A's sizes (the 12 MB picture cap is unchanged);
  - a PLY header check (magic line `ply`, `binary_little_endian`, a vertex count);
  - the move is done on the Mac, not through the browser;
  - a guarded GET serves a kept or scratch shape to the stage.
- Never in git; 0600 files in 0700 folders.
- Deleting an object deletes its shape. "Clear all" clears shapes.

---

## Gate D: the 3D copy and the tickers (Opus)

**D1. The 3D copy on the stage.**
- Add Spark (`@sparkjsdev/spark`, MIT; 2.4.0 on npm today; peer `three >=0.180`; LocAI has 0.186.1). Pin it.
- When a scan finishes, a WebGL layer draws the splat where the copy sits on the stage, at the copy's position and scale. The photo copy hides under it.
- Existing gestures act on the 3D copy unchanged:
  - grab moves it;
  - two hands resize it (the ENLARGE/SHRINK/RETURN rules hold);
  - shelf, shove and dismiss work as now.
- Measure the frame rate with the hand tracker running. If it drops below what the photo copy gets, decimate more (one constant) and say what you chose.
- The mirror toggle applies.

**D2. Orientation: one source of truth.**
- A 3D copy has `orientation { yaw, pitch, roll }` in degrees, in `replicaStage.ts`.
- Every input writes it through one function that clamps yaw and pitch to ±`SHARP_TILT_DEG` (Gate A's measure). Roll is free (an in-plane turn shows nothing new).
- The tickers and the 3D layer only read it.
- **[default]** Hands:
  - a one-hand wrist twist turns yaw, as the turntable does now;
  - a two-hand turn turns roll;
  - pitch is ticker-only in this build;
  - Flip and "Turn over" are not offered on a 3D copy (the back does not exist).
- A hand turn at the limit stops there; it does not wrap.

**D3. The tickers.**
- They appear only on a 3D copy, fading in when the scan finishes. Layout:
  - yaw: a horizontal bar under the copy;
  - pitch: a vertical bar beside it;
  - roll: a small wheel at a corner.
- Each shows its value as a small number in degrees.
- Each sits outside the copy's reach ring, so reaching for a ticker never starts a grab, and follows the copy when it moves. They stay inside the stage.
- Yaw and pitch show the full ±180° as greyed hash marks, with the usable ±`SHARP_TILT_DEG` live and bright. Roll is live all the way round.
- **Point and slide:**
  - a pointing fingertip that rests on a bar for HOVER_MS engages it (it highlights);
  - while engaged, the fingertip's position along the bar sets the value, clamped;
  - changing hand shape or leaving the bar's zone releases it, and the value stays.
- Mouse drag and arrow keys work too.
- A grab-twist moves the yaw ticker live. They never jump to 0 or reset on show, hide, shelf or return.
- Scenario tests cover:
  - engage, slide, clamp and release;
  - a grab-twist updating the readout;
  - no grab started from a ticker zone;
  - values surviving a shelf round trip.

**D4. Help text.** One added paragraph in `REPLICA_HELP` (DeskLab.tsx :49) for Scan and the tickers. The capture paragraph is unchanged.

---

## Ty's owner check (written once, in CLOSEOUT, at the top; total time first)
On the branch tip.
1. Pull. If the build adds or changes a package, quit LocAI, run `npm install`, then start it again; otherwise quit and restart LocAI.
2. **Scan by chip.** Desk Lab: set the Iron Man down and select it. Point at Scan and hold. The orb and the copy sweep magenta, then the 3D copy appears with three tickers. Then:
   - slide yaw and pitch with a pointing finger; they stop at the bright range;
   - grab and twist, and yaw follows;
   - shelf it and bring it back: the values hold;
   - press Keep, then restart LocAI: the kept object still has its 3D copy.
3. **Scan by voice.** In a conversation with the Desk Lab on: select an object and say "TIA, scan this". Also try it with nothing selected (one line back). Then press Escape during a scan: it is cancelled and the photo copy stays.
4. **Leftovers, typed:**
   - a lookup question ("Looking that up" heard once, not in the text);
   - "Give me a second." (no "I'll be right back");
   - "Can you look up GPT-6.2 Astra's facts?", with Qwen answering, starts the model-facts run.
5. **Echo, run a again:**
   - Conditions: Yeti as the Mac's input, the mic pill Blue Yeti, echo cancellation on, usual speakers, Pocket voice.
   - Two turns, with 5 s of silence after each reply.
   - Export the calibration report while live, and the conversation after.
   - Her replies never come back as his turn; her last word is not clipped.
6. The Qwen check-up after the last prompt change (Hub › Decision Lab › TIA's models › Overview › "Run a check-up").
Give each step's conditions and the files to export.

## The close (you orchestrate; Sonnet writes; you review every diff)
1. **Version 6.8.8.1, "Scan"** **[default]**:
   - `package.json` and `src/types.ts` APP_VERSION (`scripts/check-version.mjs`);
   - `capabilities/declared.ts` provenance if it follows;
   - the release-notes entry in `src/pages/Releases.tsx` in the v6.8.8 form: what was built, in plain words, its exceptions and SHARP's licence line;
   - `bench/planIntent.ts` declarations as before.
2. **CLOSEOUT.md:** Ty's results; each gate's state; answers to questions (defaults marked); the carried list (at least the items "not in this build" above, plus anything carried from B or D with its cause).
3. **House rule 16:**
   - push `archive/build-contracts-to-v6.8.8.1` at the commit before the move, and confirm it with `git ls-remote`;
   - then remove `docs/build-contract/v6.8.8/` and v6.8.8.1's superseded gate reports, keeping PLAN.md, CLOSEOUT.md and the last gate report;
   - `grid-modernization` stays;
   - the launcher-boundary test already finds the newest build's plan (`currentBuildFolder`).
4. BUILD_STATE, RESUME and AGENTS.md true. One PR to `main`, described in plain words for Ty, with the merge steps he used last time; the merge steps start with: quit LocAI, run `npm install` (this build added a package), start it again.

## Builder's record

Committed as the plan on branch `claude/magical-cerf-war41e` from `main` at `8fd27e4` on 2026-11-24 (the plan is dated 2026-11-23).

The Desk Lab correctives moved to the iPhone scan track in v6.8.8 (CLOSEOUT: D1, D1R and D2 first values, U3 step 4) are closed as obsolete by Ty on 11-23; their first values stay as built.

## Changes after Gates A and B (Ty, 11-24)

Where the 11-24 kickoff differs from this plan, the kickoff wins:

- **Gate C input.** Way (b) only (`objectLift scanInputs` context). Scan never uses way (a). The probe keeps both, for comparison.
- **Values.** Decimation 0.5. `MAX_SHAPE_BYTES` 40 MB. `SHARP_TILT_DEG` 45: yaw and pitch are live within ±45°, greyed hash marks run to ±180°, roll is free. It is one named constant; Ty may change it after trying it.
- **Status line.** "Scanning · about 15 seconds". For the first scan after the setup command, while the model compiles: "Scanning · the first scan takes up to a minute". This replaces C4's "about 30 seconds for the first scan since LocAI started".
- **What Scan scans.** The selected object's at-rest picture, by way (b). Hand-captured views are not scanned (hand capture is frozen). If the object has no context copy (only the newest 8 keep one), one line: "Set it down again and take your hand away so I can scan it." This replaces C2's "or a captured front view".
- **B5 redone.** Her words are never rewritten for a promise. `NOTHING_STARTED` is removed. `promisesAction` only records (route field `promiseNotStarted`: "Promised '<verb>'; nothing started on this turn."). The CLAIM check (`NOTHING_DONE`) is unchanged.
- **Owner check, step 4.** The "Give me a second." line becomes: her reply is unchanged, and a "promised, nothing started" record appears only if she promised something.
- **The close.** Adds the `npm run sharp:setup` alias. The release notes mention the model setup command and SHARP's licence line. CLOSEOUT carries the Gate A and B answers, B5's redo and the camera limit.
- **Camera limit.** Tall objects (the Iron Man, about 15") cannot be captured; the overhead camera sees their top. Noted in GATE_C.md and in the help text ("tall things scan best lying down or held up"). Nothing is built for it.
- **Receipt fix.** The desk-scan probe title no longer names a home path. The receipt's HOME_PATH privacy check blocked the post. The privacy check is unchanged.

## Changes after Ty's owner check, part 1 (11-24)

Ty ran part of the owner check on `3f1c5a53`. Eight decisions follow; where they differ from this plan, they win:

- **Decimation 1.** `SCAN_DECIMATE` is 1: every Gaussian is kept after the trim. (This replaces 0.5 above.)
- **Spray trimmed.** The front-surface rule drops Gaussians more than 3% of their depth behind the nearest surface the camera saw.
- **The 3D copy lands on its photo.** The camera is SHARP's own, and the canvas shows the photo's window.
- **Pin the controls.** A switch in the Camera column keeps the tickers still while the copy is moved.
- **Mini's orb morphs.** During a scan her ring takes the reading-my-screen box shape.
- **Capture button gone.** Hand capture stays frozen; the C key stays until Ty says otherwise.
- **Error boundary and on-demand 3D layer.** A missing package blanks only the 3D copy.
- **Help line.** "Scans work best with the object lying down, face up, or held up." Plus a line on what the measuring switch draws.
- **The npm install rule.** When a build adds or changes a package, the owner check's first step is: quit LocAI, run `npm install`, start it again.
