# LocAI v6.8.6.3 Gate H handoff

**ENGINEERING CLOSED / NOT FULLY QUALIFIED / KNOWN EXCEPTIONS.** Frozen Gate H candidate: `40277d3e50455393a65d4c16815afd56a9dd6c45` (tree `daac0c54a2a94742cd60b678832f120f5ce87b55`; source fingerprint `885edeefdc2bc468c709b73369d04acf179ab3821315a4b217f67f1d6b75756e`). Version remains 6.8.6.3. No release, tag, merge, or full qualification is represented.

## Candidate and bounded checks

Branch `chore/v6.8.6.3-gate-h-closure`, based on corrective source `e9fe385f268bbacf168fc70cf97a039ec44a8c6e`. The work removes the temporary Stage 1–3 smoke panel, its runner, microphone event hold, fixture identity bypass and CSS. Pure receipt classifiers moved to test support. Existing cloud preference isolation and transport interception remain test-only seams because the round-two safety test still consumes them. Historical smoke receipts remain intact. Detailed delta and outcomes: `GATE_H_CLOSURE.md`.

Typecheck, production build and selected UI/session/claim tests are the only verification in this gate. The final independent Linux qualification grid has not been run. GitHub-hosted macOS compiler evidence and owner Mac/device observations remain distinct. No one check grants formal release qualification.

## Reach work and accepted evidence

Reach delivered governed per-capability serialization and durable action records; fail-closed cloud settings and Zero-egress; Qwen cancellation handling; voice readiness/receipts; standing read consent; host-first reads and date guard; remote TAI pairing and approval; triggers with missed-while-closed runs skipped; truthful action lifecycle; workspace scrolling and arrangement controls; and active-session Mini controls. Prior focused passes and owner observations remain in the versioned progress records and receipts. The owner accepted continued development with known debt, not a release claim.

## Known exceptions and next build

- #96 carries prior-session calendar deletion target/provenance, the gated automation editor, weather-answer contamination, weather-consent presentation, malformed morning brief, and related safety-preserving UX repairs.
- #88 macOS visible notification banners remain unresolved. #87 real spoken barge-in remains failed/unverified where observed.
- QwenTTS strict first-sentence check A4.1 remains FAILED; Apple fallback is not Qwen success. Owner acoustic, MLX/GPU and device checks are not established by cloud fixtures.
- Remote-origin glyph was visually rejected; Mini Restore/Move/Close icon treatment is deferred. F.6 daily Shortcut credential revocation remains deferred.
- #97 is the future opt-in, SHA-bound Mac smoke probe. Kokoro evaluation belongs to v6.8.6.4; no TTS backend/model migration was done here.

## Invariants and owner decisions

No broad authority-policy changes. Read consents remain owner-controlled and local; create/send/delete remain per-use governed actions; configure changes LocAI settings only. Private Tailscale Serve and working Shortcuts are preserved; Funnel remains prohibited. Triggers execute through the dispatcher, and runs missed while LocAI is closed are skipped. D-25 through D-36 are preserved in `PROGRESS.md` and summarized in `OWNER_DECISIONS.md`.

## Independent qualification

The independent reviewer must qualify this exact SHA under `QUALIFIER_RUNBOOK.md`, retrieve actual job artifacts, and reconcile Linux automation, GitHub macOS compiler results, existing owner-device observations, and known failures separately. Do not run qualification from this builder handoff, change policy to manufacture green results, merge, tag, release, bump version, start Gate H follow-on work, Kokoro, Knowing, or #97 implementation.

**Final status:** engineering closure is complete; final independent qualification is pending. The owner accepted continued development with documented known defects and deferred requirements. This candidate is not represented as a fully qualified release.
