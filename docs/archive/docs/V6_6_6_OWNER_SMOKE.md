# v6.6.6 corrective owner smokes — unrun by the builder

The builder runs no browser and makes no paid provider call. Run these against
the returned package in order; stop before F if any $0 smoke fails.

## A — Projects navigation ($0)

Open a Project with several conversations. Confirm only the current chat is in
the rail, the picker shows siblings on demand, and rename/archive/restore/delete
work. Delete must confirm; archive must not. At 50 chats, New chat is disabled
and the count remains truthful. Reload and verify the selected chat persists.

## B — Test Bench UI ($0)

Open Hub → Test Bench. In both themes confirm New Run, Runs and Report are
legible; cards wrap cleanly; focus/selected states are clear. Choose a baseline
ZIP and the corrective Markdown plan with their file controls. Confirm each
card shows name, size and shortened hash, choose Full Release, and start a run.

## C — contained repository/self-heal ($0 provider spend initially)

Create a Hub job from `tests/fixtures/LocAI-SelfHeal-Smoke.zip`. Confirm source
selection does not change Output, the source summary shows three files and a
fingerprint, and the job receives a contained code workspace. Approve its
offline verification profile; confirm the fixture fails, the contained copy is
repaired, verification passes, and a candidate ZIP is produced. Confirm the
original attached ZIP is unchanged.

## D — Audio Source ($0)

Attach a PCM WAV in Mission Control → Audio. Select a bounded range, materialize
it, and confirm the summary/path name the exact range. Clear/use whole file and
confirm the canonical source returns. Assign an unsupported worker and confirm
Run blocks without swapping the model.

## E — telemetry ($0 to inspect)

After ordinary successful turns in Interact, Projects and Roundtable, inspect
the Ledger/telemetry views. Each settled turn should have one joined outcome;
ordinary silence must not appear as strong quality evidence, and outcome
evidence must not add spend.

## F — guitar tablature canary (paid; last)

Use a short guitar WAV and a bounded range. Assign either an exact audio-badged
Gemini worker or **GPT Audio 1.5** in Hub/Squad. The scoped task must be marked
to consume audio. Run once and confirm a `tablature.md` artifact is produced
with source filename, selected start/end, materialized path, model and result.
Judge whether the provider actually understood the clip; musical accuracy was
not machine-certified by the builder.
