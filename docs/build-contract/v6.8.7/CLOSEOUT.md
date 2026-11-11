# v6.8.7 closeout

Status: **CLOSED FOR OWNER GRID · NOT RELEASED · NOT QUALIFIED.** Starting SHA: `b7256d228885c7a4e7714af640b32bedfdaff21b`.

## What closeout changed

- `src/types.ts`: `APP_VERSION` is `'6.8.7'` (one line).
- `package.json`, `package-lock.json`: version fields only, via `npm version 6.8.7 --no-git-tag-version`.
- `src/pages/Releases.tsx`: one new v6.8.7 entry above the 6.8.6.6 entry, including the two required sentences word for word. Its label, set by Ty: `Hands Pilot · Development baseline with exceptions · Owner smoke: exceptions recorded · Qualification in progress · Candidate, not released`.
- `RESUME.md`: status words, "What Ty does", "Owner-accepted exceptions", the `Receipt:` line, Gate 8 line (see Questions for Ty).
- `BUILD_STATE.md`: first status phrase changed; one closeout line added.
- `docs/build-contract/v6.8.7/CLOSEOUT.md`: this file.

No source behaviour changed. No test, fixture, `suites.ts`, workflow, `.swift` or `.py` file was edited.

## Check results

Dependencies were missing in this container (`node_modules` absent), so the first `npm run typecheck` printed 25,168 module-resolution errors (FAIL, environmental). After `npm ci --ignore-scripts` (no tracked file changed) each check was run once:

- `npm run typecheck`: PASS
- `npm run build`: PASS
- `node scripts/preflight.mjs`: PASS (`PREFLIGHT_METADATA_PASS`; native NOT_RUN; product_grid NOT_RUN)
- `npm run probe:test`: PASS (55 pass / 0 fail / 0 skipped)
- `npm run test:quick`: exit 1, FAIL. Selection E1 (package.json, package-lock.json, suites.ts, vite.config.ts), E4 (600 s > 240 s budget; 100 protected tests ran, 68 deferred) and 14 UNCOVERED files are reported as printed. The only failing assertions are 8 Swift tests reporting `NOT RUN: Swift toolchain missing: LOCAI_SWIFTC not set, and no swiftc on PATH` (expected in this container):
  - `v685.gate_d.senses_parses_browser_iso_dates` (tests/live-session/tai-senses.ts)
  - `v685.gate_d.vision_tiles_plan_and_merge` (tests/live-session/tai-senses.ts)
  - `v686.e.input_choice_sim` (tests/live-session/v686-mic.ts)
  - `v6861.f.swift_playback` (tests/live-session/v6861-tts-playback.ts)
  - `v685.m9.ambient_engine_scenarios` (tests/live-session/tai-ambient.ts)
  - `v6862.d.apple_tools_sim` (tests/live-session/v6862-apple-tools.ts)
  - `v6861.a.scribe_sim` (tests/live-session/v6861-scribe-capture.ts)
  - `v686.a.shortcuts_runner_sim` (tests/live-session/v686-shortcuts.ts)

First `test:quick` run (before the label change): the same 8, plus `release.current_ui_notes_render` (tests/mounted-ui/app-root.tsx): "owner.10.09: the current release heading exposes the owner-smoke disposition". After Ty's approved label change the second (final) run shows it PASS. That is two `test:quick` runs in total, the second approved by Ty.

Still saying 6.8.6.6 in files closeout may not edit: `src/utils/bench/suites.ts` line 382 (`version: '6.8.6.6'`) and line 362 (note text), plus historical comments and probe titles listed by the Step 3 grep.

## Questions for Ty

1. **RESUME.md sections missing.** The instructions name "Verified evidence", "Implemented / awaiting qualification" and "Resume next"; the finishing pass replaced them. Mapping used (approved): preserved "Third hands-b receipt", the quick-lane failures table and "Decisions recorded" word for word, with wrapped lines joined to fit under 70 lines (54 lines now).
2. **Removed from RESUME.md** (not copied here): the "Candidate SHA … code commit 2e9cb14" sentence (rewritten), "Owner next step", "Proposed exceptions for Ty" and "Checks on this candidate". Their old text is in git history at `b7256d22`.
3. **Gate 8 line.** The existing bullet became exactly "Gate 8 (real booking): DEFERRED / NOT RUN." and its "Supervision guard unchanged (refuses until owner input)." sentence was dropped. The Shortcut creation bullet is unchanged. Ty's exception list also mentions both topics in its own words.
4. **Release-note facts** came from the R3 corrective, "Decisions recorded" and Ty's accepted exceptions, because the named section is gone.
5. **BUILD_STATE.md** has no single top status line and its title already said 6.8.7: the first status phrase (line 18) was changed and the closeout line added under the title.
6. **Label change.** Ty approved replacing my first label with the one above after `release.current_ui_notes_render` failed; nothing else in the entry changed.
7. **Open from the finishing pass:** `tests/mounted-ui/tai-model-cards.tsx` is held and its assertion untouched; approve rewriting it or keep the hold?
8. **Version stragglers:** `suites.ts` still says 6.8.6.6 (see above). Not touched.

## Corrective reissue (owner-requested, after closeout 6097614a)

The grid's authority check refused the new status (`ENTRYPOINT_SCOPE`). Changed: `scripts/check-current-authority.py` (a v6.8.7 rule accepts `CLOSED FOR OWNER GRID` or `QUALIFICATION IN PROGRESS / NOT RELEASED`, and still requires `NOT RELEASED`, `NOT QUALIFIED` and development baseline `d6603f984cf3991a61c6c18b35b6b515eb170ab7`; four new negative controls), `docs/LocAI_START_HERE.md` (new v6.8.7 top section; older sections kept as history), and the candidate wording in `RESUME.md` and this file. No behaviour, test, workflow or `suites.ts` change. The candidate is the branch tip after this commit; closeout `6097614a` is superseded as candidate.
