# v6.8.8.6 "Errand": session 6 Gate H built, waiting on Ty (NOT RELEASED)

## Ty's steps (about 30 minutes, estimates, none measured on your Mac; $0 unless you pay; 0 private-cloud calls)

1. **Pull and restart (about 6 min; $0; 0 private-cloud calls).** GitHub Desktop: Fetch origin, then Pull origin on `claude/exciting-lovelace-bouhrn`. If it asks about your two local one-line changes (the query writer set to `pcc` in `src/utils/tai/browser/queryWriter.ts` and the act arrangement set to `own-call` in `src/utils/tai/router/intents.ts`), discard them; the next session (Gate C) makes both live by measurement. **No `npm install`**: `package.json` and `package-lock.json` are unchanged. LocAI Browser is rebuilt on start, since its page scripts and commit rules changed.
   ```bash
   npm run dev
   ```
2. **site-0 (about 1 min; $0; 0 private-cloud calls).** It now opens ParkRDU's booking page (https://parkrdu.com/RaleighDurhamBooking/) signed out, lists its controls and presses nothing.
   ```bash
   npm run probe -- --stage site-0 --sha $(git rev-parse HEAD)
   ```
3. **practice-1 (about 6 min; $0; 0 private-cloud calls).** It should pass 4 of 4.
   ```bash
   npm run probe -- --stage practice-1 --sha $(git rev-parse HEAD)
   ```
4. **Checkpoint 1 again, on the practice site (about 6 min; $0; 0 private-cloud calls).** Press **Start an errand** beside the composer and say "Book parking for my Chicago trip on the practice site, Central lot." When she asks, give a made-up plate on the step card. Expect a step card for the plate before it is typed, then the exact-terms card as a popover beside the stage (the stage and composer do not move). Say "Yes". She should say "Reserved for $40.50. Confirmation PRACTICE-4471, read from the page." The popover closes when her reply ends and the errand stays on Today.
5. **Checkpoint 2, on ParkRDU, watching her browser (about 15 min; $0 unless you pay; 0 private-cloud calls).** Press **Start an errand** and say "Book parking at RDU for my Chicago trip, Central lot." (Calendar: "Chicago December Monthly Trip", Mon Dec 14 to Thu Dec 17, 2026. Confirm the days she reads, Tuesday instead of Monday if that still stands, and the times when she asks.) At each ask-first step she says what she is about to press and why; answer each yourself. If the page asks for your name, email, phone or plate, the card asks and shows each before she types it. If it asks you to sign in, sign in yourself in her browser window (the "Keep me signed in" toggle stays off unless you turn it on) and press "I've signed in"; a guest path is taken without asking. At payment she stops and shows you the page: pay yourself in her window and press "I've paid", or press "Stop here". Either way the steps she took are kept as ParkRDU's playbook, and sleep practises it on a made-up copy that night. Send the receipts as before.

Nothing else.

## Questions for Ty

Each gate report lists its own, with the default taken: [GATE_H6](docs/build-contract/v6.8.8.6/GATE_H6.md) (1 to 12), [GATE_R2](docs/build-contract/v6.8.8.6/GATE_R2.md) (1 to 13), [GATE_G](docs/build-contract/v6.8.8.6/GATE_G.md) (1 to 10). Session 5A: [GATE_K](docs/build-contract/v6.8.8.6/GATE_K.md), [GATE_F](docs/build-contract/v6.8.8.6/GATE_F.md). Earlier: [GATE_4B](docs/build-contract/v6.8.8.6/GATE_4B.md), [GATE_S](docs/build-contract/v6.8.8.6/GATE_S.md), [GATE_D](docs/build-contract/v6.8.8.6/GATE_D.md), [GATE_E](docs/build-contract/v6.8.8.6/GATE_E.md), [GATE_M](docs/build-contract/v6.8.8.6/GATE_M.md), [GATE_T](docs/build-contract/v6.8.8.6/GATE_T.md), [GATE_N](docs/build-contract/v6.8.8.6/GATE_N.md), [GATE_C](docs/build-contract/v6.8.8.6/GATE_C.md), [GATE_H](docs/build-contract/v6.8.8.6/GATE_H.md), [GATE_A](docs/build-contract/v6.8.8.6/GATE_A.md), [GATE_B](docs/build-contract/v6.8.8.6/GATE_B.md), [GATE_2B](docs/build-contract/v6.8.8.6/GATE_2B.md).

## Status

- v6.8.8.6 "Errand" started 12-05 from `main` at `fbb8d939`. Branch `claude/exciting-lovelace-bouhrn`. Plan: [PLAN](docs/build-contract/v6.8.8.6/PLAN.md); this session's kickoff: [SESSION_6](docs/build-contract/v6.8.8.6/SESSION_6.md).
- Session 6 built Gate H (real pages): [GATE_H6](docs/build-contract/v6.8.8.6/GATE_H6.md). Gates C and Z are the next fresh session from SESSION_6.md. Gate by gate: [BUILD_STATE](BUILD_STATE.md).
- CI: see [BUILD_STATE](BUILD_STATE.md), session 6.

## Carried

- From v6.8.8.5: [CLOSEOUT](docs/build-contract/v6.8.8.5/CLOSEOUT.md), "Carried". The plan places them by session.
- From session 2B: `memory/handoverNote.ts` `IN_PROGRESS_CATEGORIES` treats every commitment as in progress (GATE_2B, item 5); `changePitch` assumes a lesson has `fields` (GATE_2B, item 1).
- Not built: habits and failed practice steps in the heavy step (friction only); nothing fills the `reference` evidence source; Vision's table reading has no page that calls it (GATE_F, question 11); ParkRDU past its first page is learned from Checkpoint 2.
- Measured by Ty's run, not yet known: the request, act, identity and query winners (route-1); why Apple answers who it is with Apple's identity (route-1's identity part).
- Not verified on Linux: the Swift (`BrowserModule.swift`, `BrowserCryptoKey.swift`) compiles first on the CI Mac, real WebKit and the kept per-site store, Apple's typed terms and step reads on a real page, the popover on Ty's screen.

## Continue here

- Gates C and Z of SESSION_6.md are the next fresh session from the same kickoff. Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs`, and the tests you wrote or edited. Before the push meant to run CI: commit first, then `node scripts/preflight.mjs --runs-ci`. Never the quick lane in the container; the CI Mac is the lane.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.5/docs/build-contract
