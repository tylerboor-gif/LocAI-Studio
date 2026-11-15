# v6.8.7.3 Gate 0: the four owed debts

This page covers the four debts carried into this build. The repository cleanup (D10) is reported separately. Each
section says what was wrong, what changed, how it is checked here, and what only your Mac can confirm. All four are
checked by one probe stage: `npm run probe -- --stage pickup-a --sha <sha>`. Start LocAI first, with Qwen running.

## 1. apple-bridge fails only on your Mac

**What was wrong.** The apple-bridge check (`v683.b.apple_end_to_end`) set up LocAI's services inside the LocAI folder
itself. On your Mac that folder holds your real `.locai` data: your stores and settings, with LocAI and LocAI Voice
already running against them. The other checks in the same file use a throwaway folder. So on your Mac this check
shared a folder with the live app. On a build machine the folder is empty, which is why it only failed for you.

**What changed.** The check now runs in its own throwaway folder. It can still see LocAI's scripts, but nothing it saves
goes into your folder. A guard watches every file write while it runs. If anything tries to write into your real
`.locai`, the write is blocked and the check fails with `REAL_STORE_WRITTEN` and the file's name. The check was kept,
not retired.

**How it is checked here.** The check passes on Linux and confirms that its services are running in the throwaway
folder. It also tries one write into the real stores on purpose and confirms the guard blocks it.

**What only your Mac can confirm.** That it now passes with LocAI and LocAI Voice running. Probe step
`insights-apple-bridge`. If it still fails, the receipt now says which step stopped, for example `WAIT_TAI_SPEAKING`
or `WAIT_MIC_GRANTED`, along with its last wait line. If that happens, the plan says to ask you for one pasted run of
the file instead of trying the receipt again.

## 2. The check-up is slow on Apple's model, and one sample had no judge score

**What was wrong.** On your Mac, three check-up samples took 214 seconds on Apple's model and 20 seconds on Qwen. Both
runs used the same harness and the same judge (Apple's model judges both). So building, starting and judging cost at
most about 20 seconds, and the rest of the time was Apple's own answers. LocAI asks Qwen for at most 400 tokens per
answer, but it set no limit for Apple. An answer could keep going until the model's memory for the conversation was
full, and then it failed. That also explains the missing judge score: the sample that failed produced no answer, so
there was nothing to judge, and nothing recorded why.

**What changed.**
- Apple's answers in the check-up now have the same 400-token limit as Qwen's. This is the one fix.
- Every check-up now records where its time goes: building the package, starting the test, and for each sample,
  opening the model, writing the answer and judging it. This is stored with the result and shown on the receipt.
- A sample with no judge score now always says why: the answer was refused or empty, the model call failed (with a
  short reason such as `answer-too-long`), the judge call failed, or the judge gave no score. If the check-up says
  nothing, LocAI marks the sample `not-reported` and the probe fails, so a blank never passes.
- The probe gives each phase its own time limit: 15 minutes to build and start (the first build compiles the package),
  then 150 seconds for the three samples. The reasoning: 400 tokens even at a slow 10 tokens a second is 40 seconds an
  answer, so about 120 seconds for three, plus the roughly 20 seconds the harness and judge took on Qwen. 150 seconds
  is also less than the 214 seconds the old run took, so if the runaway answer comes back the probe fails with
  `APPLE_RUN_TIMEOUT_SAMPLES` instead of passing slowly.

**How it is checked here.** Tests with a stand-in check-up confirm that the time split and the judge reasons are
stored and reported, that a sample with no reason fails, and that a slow phase fails with its own name. The Swift
changes can't be compiled on Linux. The sandbox Mac compiles the main part of the package, but not the part that uses
Apple's evaluation framework, which needs your Xcode.

**What only your Mac can confirm.** Probe step `evals-package-build` confirms the changed package compiles with your
Xcode. Probe step `insights-evals` confirms the three Apple samples now finish inside the limit, shows the time split
(`appleBuildMs`, `appleStartMs`, `appleGenerationMs`, `appleJudgeMs` and per sample `appleS1GenMs` and so on), and
gives the reason for any missing judge score (`appleJudgeMissing_…`). If Apple is still slow with the limit in place,
the per-sample times will show where the time goes.

## 3. Health shows misleading memory numbers

**What was wrong.** Health reported "free" memory, which read 171 MB on your 16 GB Mac under normal pressure. macOS
keeps almost nothing truly free on purpose. It fills spare memory with caches that it can hand back to apps at once.
Qwen showed 61 MB because the usual measure (resident size) doesn't count the graphics memory that holds Qwen's
weights.

**What changed.**
- Health now shows **memory available to apps**: free memory plus what macOS can reclaim at once. On a Mac this comes
  from `vm_stat`: free, inactive, speculative and purgeable pages. "Everything else on this Mac" is now based on
  memory actually in use.
- Qwen's figure now covers Qwen's whole process (and any process it starts), measured as its physical footprint. That's
  the same number Activity Monitor shows as Memory, read through `top`. If `top` can't read it, LocAI tries `vmmap`,
  and only then the old resident size. The sample records which method it used.

**How it is checked here.** The readers are tested on sample `vm_stat`, `ps`, `top` and `vmmap` output. The Health page
test checks the new "Memory available to apps" line and that the word "free" isn't used.

**What only your Mac can confirm.** That available memory looks sensible (several GB on an idle Mac, not a few hundred
MB) and that Qwen shows its real size (a few GB, not 61 MB). Probe step `insights-hardware-sample` reports `availableMb`,
`freeMb`, `qwenFootprintMb`, `qwenRssMb` and which method worked. It fails with `QWEN_FOOTPRINT_NOT_READ` if neither
`top` nor `vmmap` could read Qwen's footprint, and with `AVAILABLE_NOT_FROM_VM_STAT` if `vm_stat` couldn't be read.

## 4. Web answers report estimated token counts

**What was wrong.** There were two causes. First, the probe that reported this (`browse-fresh-answer`) always wrote
"not exact". It never actually checked. Second, the app really did fall back to estimates on web answers. A web answer
asks LocAI Senses to count eight pieces of text in one go: the instruction, your question and six passages. LocAI
Senses counts one piece at a time, about 0.2 seconds each on your Mac, but LocAI gave it only one second. Eight pieces
need about 1.4 to 2 seconds, so the count ran out of time and LocAI used an estimate.

**What changed.** On the web-answer path, LocAI now allows time in proportion to the number of pieces: 0.4 seconds
plus 0.3 seconds a piece, never more than 3 seconds. That's 2.8 seconds for a web answer. Other routes keep the
one-second limit, because they sit on the path of a spoken reply. The `browse-fresh-answer` probe now makes the real
count and reports what came back.

**How it is checked here.** A test runs the web answer's packing against a stand-in counter that works at your Mac's
measured speed. The counts come back exact with the new limit and fall back to estimates with the old one.

**What only your Mac can confirm.** That the real count finishes in time. Probe step `pickup-web-count` makes the same
count from fixed text, with no web access, and reports whether it was exact, how long it took (`countMs`) and whether
it would have fitted the old one-second limit (`fitsOldDeadline`).

**One thing left for another part of the build.** After answering, Apple's model records its own context summary for
the turn (`src/utils/tai/brains/appleBrain.ts`), and that still uses the one-second limit. That file belongs to the
routing work happening in parallel. It can use the same per-piece limit, and since it runs after the reply it would
not slow down speech.

## The `pickup-a` and `pickup-b` stages

`pickup-a` currently runs: kit self-check, launcher, native app builds, the check-up package build, apple-bridge in its
throwaway folder, the check-up with its time split, the hardware sample, and exact counting on the web-answer path.
Later gates add their steps (routing, cloud quota, barge-in, Say, memory, import) at the end. For now `pickup-b` lists
the same steps; the Desk Lab and replicator steps come later.
