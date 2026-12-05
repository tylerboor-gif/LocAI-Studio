# v6.8.8.6 "Errand": session 1 built, waiting on Ty (NOT RELEASED)

## Ty's steps (about 15 minutes in all; $0; about 6 private-cloud calls)

1. **Pull and restart (about 2 min; $0; 0 private-cloud calls).** GitHub Desktop: Fetch origin, then Pull origin on `claude/exciting-lovelace-bouhrn`. **No `npm install`**: `package.json` and `package-lock.json` are unchanged since `main`. Quit LocAI and start it again with `npm run dev`.
2. **`turn-1` with the Smart Turn trial on (about 8 min; $0; about 6 private-cloud calls with the Companion on Apple + Private Cloud, fewer on another brain).** Don't change any setting first; keep your normal microphone gain. In Terminal, in the LocAI-Studio folder:
   - `npm run turn:setup` (the first time only: about 8 MB from Hugging Face, checked against its pinned hash; afterwards it says it is already installed)
   - `npm run turn:trial -- on`
   - `npm run probe -- --stage turn-1 --sha $(git rev-parse HEAD)` (it rebuilds LocAI's Mac helpers, then asks you to start a **new** voice conversation and read six sentences from the screen)
   - `npm run turn:trial` (scores the recordings, prints five counts, deletes the recordings and turns the trial off). Paste the five lines into the chat.
3. **`notify-0` (about 2 min; $0; 0 private-cloud calls).** `npm run probe -- --stage notify-0 --sha $(git rev-parse HEAD)`. Answer `y`; if macOS asks whether LocAI Senses may send notifications, choose **Allow**; then answer whether "LocAI notification check" appeared.
4. **Look (about 3 min; $0; 0 private-cloud calls).**
   - **The rail** (TIA's settings, beside the stage): Working mode, Conversation style, the brain cards, the chosen card's parameters, the cost and privacy lines with Start, Conversations and history · Activity, Brains, How TIA is set up, one Tools section, then Wake phrases, Shortcuts, Readiness and usage. Each card's voice line names the voice that will speak.
   - **The big orb:** two lit neurons when something is waiting: warm for ideas, pale blue for changes and finished jobs, never side by side. Each has its own label and count; clicking one opens its own list.
   - **Mini TIA's orb:** no pill at 3 o'clock. The same two neurons as small dots; the label shows on hover or click and the list opens on click.
   - **Working:** in Hub › New models, press "Ask TIA to gather the facts" on a listed model (web pages and Apple's on-device model; no spend). The orb takes her purple "doing" look, and Mini says "Gathering the facts on …" until it ends. With no model listed, skip this one.

## Questions for Ty

Each gate report lists its own, with the default the build took: [GATE_0](docs/build-contract/v6.8.8.6/GATE_0.md), [GATE_R](docs/build-contract/v6.8.8.6/GATE_R.md), [GATE_V](docs/build-contract/v6.8.8.6/GATE_V.md).

## Status

- v6.8.8.6 "Errand" started 12-05 from `main` at `fbb8d939` (v6.8.8.5 "Intake", PR #124). Branch `claude/exciting-lovelace-bouhrn`. Plan: [PLAN](docs/build-contract/v6.8.8.6/PLAN.md); session 1's kickoff: [SESSION_1](docs/build-contract/v6.8.8.6/SESSION_1.md).
- Session 1 built Gate 0 (a CI lane that can be trusted), Gate R (her settings rail in Ty's order) and Gate V (she shows what she is doing). Gate by gate, and the CI Mac's run: [BUILD_STATE](BUILD_STATE.md).

## Carried

From v6.8.8.5: [CLOSEOUT](docs/build-contract/v6.8.8.5/CLOSEOUT.md), "Carried". The plan places them by session.

From session 1: `scripts/native-preflight.mjs` prints "Native components ready (unchanged source/platform stamps reused)" whether or not it built anything; it should say what it built (GATE_0, "The run that proved the session"). The CI Mac had 2–3 GiB free (GATE_0 Q3).

## Continue here

- Session 2 is a new session with its own kickoff. Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs`, and the tests you wrote or edited. Before the push meant to run CI: commit first, then `node scripts/preflight.mjs --runs-ci`. Never the quick lane in the container; the CI Mac is the lane.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.5/docs/build-contract
