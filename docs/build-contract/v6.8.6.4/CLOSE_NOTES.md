# v6.8.6.4 close notes

Owner decisions and answers recorded at close (2026-11-07). The earlier owner answers (Laya source, second archive, continue to Stop B) are in the gate reports.

## Owner answers to "Questions for Ty"

1. **Audit register:** not needed for close; it comes with v6.8.6.5.
2. **Design pages:** approved.
3. **Voice licences:** the planner checked them against the source datasets.
   - VCTK voices: CC BY 4.0.
   - Jean (EARS): CC BY-NC 4.0. Non-commercial, which is fine for personal use.
   - Pocket TTS: CC BY 4.0 (from the earlier planner findings).
   - The owner sets `voiceLicensesVerified` in his manifest on his Mac. The builder did not verify these against Hugging Face (unreachable from the build container), so the code still ships "licence not yet verified" until the owner flips the flag.
4. **Mail summary:** the quote is enough for now; local-only summaries come in v6.8.6.6.
5. **Owner smoke notes:** everything working as intended.

## Held tests (owner-approved)

`tests/live-session/v6863-voice.ts` and `tests/mounted-ui/v6863-corrective-startup.tsx`: their Qwen saved-voice premise changed when the owner retired Qwen's voice at Stop B. Held, linked to the v6.8.6.6 Qwen cleanup. Both are in `HELD_TESTS` (`suites.ts`): run in the milestone lane, reported, not blocking. Note: the earlier milestone run (`18966c0`) failed both; `fa44b8d` then made them pass test-only by opting into the kept Qwen rollback path. They stay held on the owner's instruction until the v6.8.6.6 cleanup rewrites or removes them.

## Mail containment (Astra R64-04)

- A turn carries `mailDerived` when the host quotes mail. Any conversation holding such a turn is local-only: every cloud lane is blocked (Apple Private Cloud Compute, MacGPT, selected MacGPT, recipes), with one line: "This conversation includes mail, so I'm answering on this Mac only."
- Choke points: `withCloudLanes`, `createMacGptBrain`, `runCloudLane` (refuses whatever called it), `ownerShortcuts` recipes. Code: `src/utils/tai/mailContainment.ts`.
- Fixture: `tests/live-session/v6864-mail-containment.ts` puts a sentinel sentence in a mail-marked history, then runs non-Mail follow-ups through a mocked Shortcuts transport on every route. The sentinel and every request never reach it.
- **Wired to the reader:** `withReaders` (`senses/readers.ts`) marks the route `mailDerived` on any answer that carries mail (a list with messages, or a preview); the session reducer sets `mailDerived` on that assistant turn. Reminders and error answers don't taint. The end-to-end test runs the real reader, the real reducer and the cloud wrapper.
- **Outside this guard:** realtime cloud voice (Grok, Gemini) does not carry TAI history. Turn-level taint tracking beyond whole conversations is the fuller fix (v6.8.6.5).
- The plan's claim "no model ever reads a mail body" is narrowed: the host quotes the mail, local models may see that quote later, and cloud is blocked.
