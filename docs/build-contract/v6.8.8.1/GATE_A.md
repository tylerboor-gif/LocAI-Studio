# v6.8.8.1 Gate A - report

**Gate.** Gate A: the SHARP runner, its setup command and its probe. Branch `claude/magical-cerf-war41e`. The candidate is the branch tip (house rule 14).

**Status: built and checked on Linux. The Swift compiles only on the sandbox Mac CI (the run is named after the push). Nothing is proven on Ty's Mac. NOT RELEASED · NOT QUALIFIED.**

The Core ML parts were not run anywhere yet. Where a line says "not proven", it was checked only by tests on Linux.

## Ty's check

**About 10 minutes. No spend.** The first scan may take up to a minute because the model compiles once.

1. GitHub Desktop › `claude/magical-cerf-war41e` › Pull origin. Quit LocAI and start it again.
2. In Terminal, in the LocAI-Studio folder: `node scripts/sharp-setup.mjs`. It copies from `~/sharp-test` if that matches, else downloads about 2.7 GB. It ends with the licence line.
3. Run `git rev-parse HEAD`, then `npm run probe -- --stage desk-scan-1 --sha <that SHA>`.
4. When the probe asks: LocAI › Hub › Test Lab › Desk Lab › Start (mark the corners if it asks), set the Iron Man down, take your hand away, point at it until its tag is selected, answer y.
5. Wait for both scans (about 15 s each; the first may take up to a minute). Say yes to posting the receipt.
6. Open both files from `~/Desktop/LocAI-scan-test` in the Splat Viewer you used before, tilt each, and tell the builder which looks better and how far each tilts before it breaks up.

**Stop rule (PLAN.md):** if both desk renders are clearly unusable (Ty's judgment), the builder stops after Gate B and waits. It does not build C or D on a bad input.

Ty's answers set four values in Gate C: the input method, (a) or (b); the decimation; `SHARP_TILT_DEG`; the `.ply` size limit.

**The probe deletes files by your request.** `desk-scan-1` empties `~/Desktop/LocAI-scan-test/` first, then copies the two `.ply` files there and deletes its own scratch copies. It is the one probe that writes and deletes files outside its outbox. You asked for it.

## Ty's check, 11-24

**Receipt.** `desk-scan-1` on `fefdce4c` was VALID: 4 pass, 0 fail, `SCANNED_BOTH`. It did not post: `state: blocked-privacy`, `HOME_PATH`.
- **Cause.** The `desk-scan` title in `scripts/probe/probe-list.json` contained a `~/Desktop` path. `scripts/probe/receipt.mjs` `privacyFindings` `HOME_PATH` matches it.
- **Fix.** The title now says "a LocAI-scan-test folder on the Desktop". The privacy check is unchanged. A probe-kit test now checks that every probe title passes the privacy check.

| | (a) cut-out on grey | (b) box with outline |
|---|---|---|
| SHARP time / wall time | 35,315 / 36,830 ms (compiled the model this run) | 13,137 / 13,431 ms |
| Load | 340 ms | 37 ms |
| Peak footprint / resident | 5,171 / 3,548 MB | 4,814 / 5,410 MB |
| Gaussians before / in mask / after | 1,179,648 / 1,179,648 / 589,824 | 1,179,648 / 321,976 / 160,988 |
| PLY bytes | 33,030,941 | 9,016,125 |
| Focal px (default) | 521 | 815.24 |
| Input px | 451 × 601 | 753 × 903 |

- Still frame: 1920 × 1080. Mac: macOS 27.2.1 (26B131), Apple M2 Pro. The setup command copied the model from `~/sharp-test` (every hash matched, 2.67 GB).
- **Ty's verdict:**
  - (b) is better. The cut is solid and the model holds up well "pushed on every axis".
  - (a)'s grey backdrop must not come onto the stage.
  - The object was a custom droid about 1 ft tall.
- **The planner's reading of the (b) file.** 160,988 Gaussians spanning about 21 × 28 × 25 cm (1st to 99th percentile). Those are plausible proportions for the droid, so the unprojection and the default focal length hold.
- **Camera limit.** The Iron Man (about 15" tall) could not be captured; the overhead camera's view of a tall object is its top. This goes in GATE_C.md and the help text ("tall things scan best lying down or held up"). Nothing is built for it.
- The stop rule did not trigger: Ty judged (b) good.

## What was built

### A1. LocAI Shape, the runner

Files: `scripts/tai-native/Shape/` (`ShapeMath.swift` is Foundation-only arithmetic, `ShapeRunner.swift` is the Core ML side, `main.swift`, `Info.plist`); `scripts/tai-native/shape.mjs` (`createShapeRunner`); `scripts/tai-native/build.mjs`; `scripts/tai-native/services.mjs`.

- **A fourth app.** `shape` is a fourth entry in `build.mjs` `APPS`. It is built, signed and reported like the others. Bundle id `local.locai.shape`.
- **No permissions.** `LSBackgroundOnly`, no usage keys, no connection to the broker.
- **One scan, then it exits.** The launcher starts it for one scan and it exits, so its memory is freed. It never runs inside LocAI Senses beside Qwen.
- **The job is a file.** It goes as a 0600 file in the supervisor's exchange directory, never in arguments.
- **Output.** A binary little-endian `.ply` in `.locai/tai/scans/` (0700 folder, 0600 file). It is written as `.partial` and renamed only when whole.
- **One JSON line** with: SHARP's own time, load time, wall time, peak memory footprint, peak resident size, Gaussian count before, inside the mask and after decimation, bytes, focal length and its source, and the input picture's size.
- **One scan at a time.** An flock on `.locai/tai/scans/.lock`, and the launcher refuses a second as busy.
- **Cancel keeps nothing.** Cancel kills the process and the launcher deletes the `.partial` and any file.
- **"Stopped".** A process that ends without its line (the system stopped it, usually for memory) is reported as "stopped".
- **Compile once.** The compiled model is cached in `.locai/models/sharp/compiled/sharp-<first 12 of the revision>.mlmodelc`. Only the first scan compiles.
- **Launcher routes** (`services.mjs`):
  - `GET /tai/native/shape/status`.
  - `POST /tai/native/shape/scan`: only while a Desk Lab run is on, with a per-use desk-lab grant. Closing the request cancels.
  - `POST /tai/native/shape/cancel`.
- **Scan inputs have one door.** The generic invoke route refuses `objectLift scanInputs`. Inputs only come through the scan route, which deletes them.
- **Written for LocAI.** The community runner `sharp.swift` in the model repo carries no licence (the repo's tag `apple-amlr` is the model licence). So no code was taken from it. Only the model's interface (input and output names) was read.
- **Conventions follow Apple's own ml-sharp code** (`src/sharp/cli/predict.py` `predict_image`; `src/sharp/utils/gaussians.py` `unproject_gaussians` and `save_ply`):
  - The picture is stretched to 1536 × 1536, values 0 to 1.
  - `disparity_factor` is focal px divided by picture width.
  - Gaussians are unprojected from the model's NDC space to metres.
  - The PLY uses ml-sharp's `save_ply` layout: 14 vertex floats, then extrinsic, intrinsic, image size, frame, disparity, colour space sRGB and version 1.5.0.
  - Colours are written as sRGB, so public viewers show them right.

### A2. Model setup is Ty's (house rule 5)

Files: `scripts/sharp-setup.mjs`; the pin is in `scripts/tai-native/sharp-model.mjs`.

- **Command:** `node scripts/sharp-setup.mjs`.
- **Pinned:** `pearsonkyle/Sharp-coreml` at revision `027bd3d77c7036746beabaa26d210d5ab467b85e`. Three files, each with size and sha256:

| File | Bytes | sha256 |
|---|---|---|
| `Manifest.json` | 617 | `e069711f53e3e1eff7e0df9d2b6b8a220c28d258448bfa418e8fc115c4ddf469` |
| `Data/com.apple.CoreML/model.mlmodel` | 938,769 | `6e2b156a2a72ad6f86da86b9100b13007b0d343bbd654fba8d65bee66553f2f1` |
| `Data/com.apple.CoreML/weights/weight.bin` | 2,672,576,384 | `b9b2b162a556856468c4602aa50676ccbf638b7eb714e807e403d6ac0fa99bce` |

- **Copy or download.** If `~/sharp-test/sharp.mlpackage` matches every hash, it is copied. Otherwise it downloads at that revision (about 2.7 GB) and checks every hash. A mismatch installs nothing.
- **It prints** the size and the licence line.
- **LocAI never downloads it.** With no model installed, the status says one line naming the setup command.
- **Where it lives.** `.locai/models/sharp/`, which is git-ignored. Never committed, bundled or shared.
- **Licence.** Apple's Machine Learning Research Model licence: research use only, not commercial. It fits LocAI as Ty's private tool.

### A3. Probe stage `desk-scan-1`

Files: `scripts/probe/probes/desk-scan.mjs`; listed in `scripts/probe/probe-list.json`.

- **Stage order:** the kit self-check, the launcher, the native builds (this builds LocAI Shape on his Mac), then `desk-scan`.
- **What Ty does:** starts the Desk Lab, sets the object down and selects it.
- **Which object.** The probe reads the selection's picture id from the Desk Lab's own `desk-select` row (this commit, the last ten minutes).
- **Two scans, decimation 0.5:**
  - (a) way `cutout`: the at-rest cut-out on a neutral grey (sRGB 128).
  - (b) way `context`: the object's box from the frame with a margin of a quarter of its longer side. It keeps only Gaussians whose centre projects inside the object's outline.
- **Files.** It empties `~/Desktop/LocAI-scan-test/` first (Ty asked), copies `a-cutout-on-grey.ply` and `b-box-with-outline.ply` there, then deletes its scratch copies.
- **Receipt: numbers and codes only.** Per scan letter a and b: ok, SHARP's time, wall time, load time, peak footprint MB, peak resident MB, Gaussians before / in mask / after, PLY bytes, focal px and whether it is the default, input picture width and height, and whether the model was compiled in that run. Plus the camera frame's width and height.
- **Codes:**
  - PASS: `SCANNED_BOTH`.
  - FAIL: `SCAN_A_<reason>` or `SCAN_B_<reason>`.
  - NOT RUN: `NO_MODEL`, `LOCAI_NOT_RUNNING`, `OWNER_CHECK_NEEDED`, `OWNER_SKIPPED`, `NO_OBJECT_SELECTED`, `NO_PICTURE_ID`.
- **Which render looks better** is Ty's to say in the session. It is never in the receipt.

### A4. The input picture

- The receipt reports the picture's pixel size (input width and height, and the camera frame's).
- **Focal length.** LocAI does not know the desk camera's field of view (cause 5). So SHARP's default is used, and the receipt says so (`aFocalDefault`, `bFocalDefault`). The default is Apple's: 30 mm on 35 mm film, over the picture itself.

## Causes, named from code

1. **The reference runner's files are stretched against depth.**
   - `sharp.swift` `savePLY` writes the model's `mean_vectors_3d_positions` as they come. The model returns them in its NDC space.
   - Apple's `predict_image` then calls `unproject_gaussians`. For a centred camera it scales x by width/(2·focal) and y by height/(2·focal), and re-decomposes each covariance.
   - With that runner's defaults (focal 1536 on a 1536-wide input), x and y come out twice as large against depth.
   - LocAI Shape does Apple's unprojection. Its files are in metres and keep the object's proportions when turned.
   - Ty's 11-23 files were made the old way.
2. **The input range.**
   - The model card says the image input is uint8 0-255.
   - The conversion script (`convert.py`, `ct.TensorType(name="image", ..., dtype=np.float32)`) and the traced forward pass take float32 0-1.
   - LocAI Shape sends float32 0-1.
3. **Input (b) needs the frame around the object, and desk memory did not keep it.**
   - `DeskPictures.Picture` (`scripts/tai-native/Senses/DeskVision.swift`) held only the cut-out PNG.
   - Now an at-rest find also keeps its own copy of the frame around the cut-out (at most 1024 px on the longer side, no encoding while the Desk Lab runs), and where the cut-out sat. Only the newest 8 objects keep it.
   - A new op, `objectLift scanInputs` (`ObjectLiftModule.swift`), writes either input into the exchange directory only when a scan asks. The mask is drawn from the cut-out's own transparency.
4. **The probe could not name the selected object.**
   - The `desk-select` row (`src/utils/tai/senses/deskWatch.ts` `select`, `deskProtocol.ts` `DeskRecords`) had the tag number but not the picture id desk memory uses.
   - It now carries `pictureId` (-1 when none).
5. **LocAI never learns the desk camera's field of view.**
   - `HandPoseModule.swift` sets no capture format, and nothing reads `videoFieldOfView`.
   - So the default focal length is used (A4).

## Measured on Linux (not the Mac)

- The unprojection and the PLY writer for 589,824 Gaussians took about 0.5 s and 0.13 s on the container.
- The PLY at 589,824 Gaussians is 33,030,941 bytes. That is exactly the size of the reference `test.ply` in the model repo at that count, so the layout is the same.
- The Core ML parts were not run anywhere yet. Time and memory on the Mac are what the probe measures.

## Tests

On Linux, `node --test`:
- `scripts/tai-native/shape.test.mjs`: 8 pass.
- `scripts/sharp-setup.test.mjs`: 9 pass.
- `scripts/probe/desk-scan.test.mjs`: 9 pass.

Swift arithmetic and the launcher routes:
- `tests/live-session/v6881-shape-math.ts` compiles `ShapeMath.swift` with a small harness and checks it against Apple's conventions (unprojection keeps D·Σ·D, mask, decimation, the PLY's layout and values, focal numbers). It ran here with a Linux Swift 6.1.2 toolchain the builder installed in the container: 6 proofs pass. Without a toolchain it reports NOT RUN; the sandbox Mac runs it too.
- `tests/live-session/v6881-shape-route.ts` checks the launcher routes with the Senses twin and a fake runner (inputs handed over and deleted, one file name back, grants, refusals): 3 proofs pass.

Updated:
- `tests/live-session/tai-native-build-stall.ts`: four bundles; LocAI Shape compiles its own sources only, no broker code.
- `tests/live-session/v6873-desk-watch.ts`: the `desk-select` row's `pictureId`.

Before the push:
- Typecheck passed. The touched tests passed. Repository hygiene OK; the probe kit's test 118 of 118.
- The quick lane (against `origin/main`: 32 changed files; E3 for `consent.mjs`, so 51 protected tests ran; E4 left 39 tests to the push) found two failures:
  - `tests/storage-integrity/v6863-launcher-boundary.ts`, "a committed build-contract document reads back: 400". Cause: it looks in the newest build folder for a file whose name contains `BUILD_PLAN`; this build's plan is `PLAN.md` (the plan asks for that name), so it asked for `…/v6.8.8.1/undefined`. Both readers of that document (`v6863-launcher-boundary.ts` and `tests/live-session/v6863-remote-tai.ts`) now also accept `PLAN.md`; the check itself (a committed document under the approved root reads back, 200) is unchanged. Both pass.
  - `tests/live-session/tai-senses.ts`: only because the builder's Linux Swift toolchain was set, which made a macOS-only NaturalLanguage simulation compile here. Without it the Swift parts report NOT RUN (needs macOS), as before; the sandbox Mac runs them.

After the push: sandbox Mac CI run https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/45306447923 compiled every native app, LocAI Shape included, and passed all 14 Swift-only test files. Its one failure was `tests/live-session/v686-macos27-readiness.ts`, which counted three native apps; it counts four from the Gate B TypeScript batch.

Per the plan's testing rule, the full selection was not run in the container.

## Questions for Ty

Each has the builder's default. It stays as built unless he says otherwise.

1. **The setup command.** It is `node scripts/sharp-setup.mjs` for now. An `npm run sharp:setup` alias changes `package.json`, which the quick lane treats as a broad change needing a milestone run. The alias is added at the close, with the version bump. Default: as said.
2. **Focal length.** The camera's field of view is unknown, so Apple's default (30 mm equivalent over the input picture) is used. Default: keep it unless the renders look flattened or stretched in depth.
3. **The context copy.** The margin is a quarter of the object's longer side. The copy is at most 1024 px on its longer side. The newest 8 objects keep one. Default: as built.
4. **The background for (a).** Mid grey. Default: as built.
5. **Compute units.** All (Neural Engine, GPU and CPU), as the reference runner. Default: as built.
6. **Units of the files.** LocAI Shape's files are in metres (Apple's unprojection), unlike his 11-23 files. Default: as built.

## Ty's answers

11-24.

1. **The setup command.** Yes. `npm run sharp:setup` is added at the close.
2. **Focal length.** Keep the default.
3. **The context copy.** Keep as built.
4. **The background for (a).** Moot. Way (a) is not used by Scan.
5. **Compute units.** Keep all.
6. **Units of the files.** Keep metres.

## What this gate does not do

- No Scan chip or voice command (Gate C).
- No 3D copy on the stage and no tickers (Gate D).
- Scratch scans are not yet deleted when the Desk Lab stops (Gate C5). The probe deletes its own.
- No npm alias yet (question 1).
- Nothing about how the renders look: that is Ty's call after step 6.
