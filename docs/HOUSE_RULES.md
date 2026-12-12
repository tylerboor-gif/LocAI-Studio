# LocAI house rules

These are the permanent rules every build inherits, starting with v6.8.6.4 (rule 14 added in v6.8.6.5, rule 15 in v6.8.7.1, rule 16 in v6.8.8, rules 17 and 18 in v6.8.8.2, rule 19 in v6.8.8.3, rule 20 in v6.8.8.4, rewritten in v6.8.8.5 session 2, its pushes and CI in v6.8.8.8 sessions 6 and 7B; rule 22 in v6.8.8.8 session 4, its line on what a model is sent in session 5). Where an older build-contract document or build plan disagrees with this page, this page wins. A new build plan can add rules here; it cannot quietly drop one.

1. **Nothing personal leaves the Mac without the owner's say-so.** That covers provider egress, GitHub posts and logs.
2. **Actions with side effects need approval, and the approval is bound to the exact action shown.** If the action changes after approval, the approval no longer applies.
3. **Pause and Stop really stop.** No queued work resumes behind the owner's back.
4. **TAI never claims he did something he didn't.** "Requested" is not "done."
5. **Never download, delete, or replace the owner's models or voices.** The owner runs model changes himself (see `locai-voice-setup.sh`).
6. **Read-only senses stay read-only.** Writing is a separate, approved capability.
7. **Tests protect promises TAI makes today.** Old layouts and old paperwork are not promises.
8. **Evidence images and run artifacts don't get committed to git.** They go to GitHub Actions artifacts (14-day retention) or stay on the Mac.
9. **UI uses the shared building blocks** (`docs/DESIGN_RULES.md`, from v6.8.6.4 Gate 5). No raw checkboxes, native dropdowns, or one-off card styles.
10. **Every build leaves `BUILD_STATE.md` and `RESUME.md` true.**
11. **One folder per build.** A build's plan, reports and owner notes live in `docs/build-contract/<version>/`. Nothing new goes in the `docs/` root. The existing root-level `V6_8_x` files are legacy; leave them be.
12. **`RESUME.md` stays short:** status, next steps, open questions and links. Finished gate reports move to the build's folder at close.
13. **No new paperwork tests.** Tests check behavior, not the wording of documents.
14. **The owner tests by pulling the dev branch in GitHub Desktop.** The candidate SHA is the branch tip. Never ask the owner to check out a commit or detach HEAD. Never push commits after naming the candidate SHA. If a fix is needed, name the new tip as the new candidate.
15. **Probe first.** For anything only a Mac can prove, ship the check that names the failing step before or with the code. A Mac-only fix is never issued without a receipt or check output naming its cause, and a corrective changes one thing.
16. **At each build's close, every older build folder and the closed build's superseded gate reports move to an archive branch named in the close report;** the build folder keeps its plan, its amendments, its last gate reports and its close report. A build folder stays under the hygiene limit. The allowlist only shrinks; nothing is added to it to fit a folder.
17. **Every builder pushes at the end of each gate or batch.**
18. **Sonnet subagents run tests, write test files and paperwork, and read CI; the builder writes code and reads back failures only.**
19. **A build that deletes or replaces code deletes or rewrites the tests pinned to it in the same gate, and lists each in TEST_DISPOSITION.md.**
20. **Testing (v6.8.8.5 session 2).** While coding: `npx tsc -b` and only the test files being written or changed. Before a push: `npx tsc -b`, `node scripts/preflight.mjs`, and the tests written or edited; the quick lane is not run in the container, the CI Mac is the lane. One code push per gate; paperwork after a green code tip goes up with `[skip ci]`, and "done" is the green run on the last code commit, named by SHA. A push made to learn something from the Mac runs nothing in the container beyond typecheck. A red run is read once and fixed from its output; no plain re-runs, and a failing test says why in its own message. No outer timeouts on a lane or a test run; a test's timeout is never raised to pass it. No test depends on today's date. **Pushes and CI (Ty, 12-11; v6.8.8.8 session 6):** every gate is pushed as soon as it is whole, so nothing is lost if a session dies; a gate's push carries `[skip ci]` unless its kickoff says it runs CI. "Done" for a gate is its push. A session's runs are the ones on the push before each pause and at its end; the CI Mac's lane plans from the branch's last run whose lane covered the branch, so skipped commits are covered. The builder never waits on a run: a `[skip ci]` push cancels nothing, so building and pushing go on while it runs. A red run is read once and fixed; its passes count, and its fix's run runs again what failed and what changed since (v6.8.8.8 session 7B).
21. **No bolted-on patches, in any development from now on (Ty, 12-06).** Each fix resolves the issue at its cause, improves TIA and lifts the experience as a whole. Where the cause is a model's behaviour, the fix is chosen by a measured run on Ty's Mac.
22. **A stand-in obeys the real gate (v6.8.8.8 session 4).** A stand-in for anything outside the page (LocAI Senses, the launcher's ledger, Apple's `decide`, a cloud) takes its allowed operations, kinds and limits from the same file the real thing reads; it may not hold its own list. A test that passes against a stand-in which the real gate would refuse is a defect in the test. The three faults that made this a rule, each green in CI and broken on Ty's Mac:
    - a number field sent to Apple's `decide`, which accepts only enum, boolean and string fields (v6.8.8.7 session 5; the kinds now live in `scripts/tai-native/apple-decide-kinds.mjs`);
    - a schema the tests' stand-in accepted and LocAI Senses refused;
    - `media.play`, `apps.openURL` and `apps.browsers`, added to LocAI Senses in v6.8.8.8 session 3 and listed by the stand-in Senses, refused by the launcher's ledger on a real Mac (the operations now live in `scripts/tai-native/native-operations.mjs`, which the ledger and every stand-in read).

    A claim about what a model is sent is proven on the request body at the engine's seam (the body the private cloud's fetch, a paid engine or the on-device session is handed, after every layer of the app's real turn path), never on the function that renders a part of it (v6.8.8.8 session 5). The fault that added this line: session 4 proved on `turn/deepHistory.ts` and in the probe that a deep brain is given what LocAI did as her earlier calls, while on Ty's Mac every request to Claude carried his messages only, because a wrapper outside every brain (`triggers/nextConversation.ts`) had already taken those turns out of the history.

## How the rules are used

- **Protected invariants.** Tests that guard security, money, privacy or the Governor (approval binding, Pause and Stop, action truth, standing consents, triggers) can be kept, rewritten or held. Deleting one needs the owner's own note on that test. See `docs/TEST_DISPOSITION.md`.
- **The probe kit follows rule 1.** It posts counts, timings, pass/fail and error codes only, shows the owner the exact post first, and asks for approval. See `docs/PROBE_KIT.md`.
- **When a plan and the code disagree,** the builder takes the safer reading and writes the question in `RESUME.md` under "Questions for Ty."
