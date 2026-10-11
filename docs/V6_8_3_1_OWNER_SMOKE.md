# LocAI v6.8.3.1 — owner smoke sheet

Vocabulary: OWNER-LIVE-PASS / FAIL / PENDING. Builder tests never stand in for these. Never paste API keys.
Start: `npm ci` then `npm run dev` (macOS 26+, Apple Silicon for Apple voice and Laya).

| ID | Steps | Pass looks like | Cost |
|---|---|---|---|
| O-01 | Test Lab → TAI → Local Apple voice → Start. Talk, talk over TAI, Stop speaking, Stop session. Switch Rehearsal ↔ Apple ↔ Type a few times. | Launcher never dies (Terminal shows no unhandled `EPIPE`); readiness reads Checking → Ready (or Helper building once); no hidden microphone. | Free |
| O-02 | Start Apple voice, navigate to another space while the mic is on, return. | Mic stopped on leaving; readiness re-checked on return; no phantom listening. | Free |
| O-03 | Decision Lab → Laya → run one small case. Then view Overview, Results and Compare for Laya and Luna. | Either a real answered decision, or an explicit UNSUPPORTED with the size reason. Luna's grade is never shown as Laya's. Laya stays NOT QUALIFIED unless a real answered, graded decision exists. | Free (local) |
| O-04 | Open the existing Tesseract job → Inspect files, Verification, Lineage. | Panels open with real content; failed verifier checks stay FAIL; categories shown; a truthful next step. | Free |
| O-05 | Open saved Gemini Search conversations in Interact, Projects and Roundtable. | Search chips/sources sit inside the right Gemini reply. (Compare is deferred.) | Free |
| O-06 | Hub at maximized and a narrow window: open a task near the top of a long board; open Add Role; scroll an artifact. **Send screenshots + window sizes for D-01.** | Task Inspector opens in view; controls usable. Scroll behaviour recorded for D-01. | Free |
| O-07 | New model → Learn & Integrate → in Interact/Projects/Roundtable use the draft → Send to Hub. | Compact receipt, exact model ID in the Hub Model Integration draft, nothing auto-runs. | Free |
| O-08 | Only if you opt in: Grok voice, 1 minute, tools off, explicit approval. | Real connection, speech, barge-in, stop; derived (not settled) cost label; no automatic reconnect. | Paid (~$0.08/min base; re-verify rate) |
| O-09 | Tools → Local Apple voice pill. | Real installed voices listed, or a truthful "no other installed voices". | Free |
| SW | `npm run tai:speech:swift6-check` | Paste the output; warnings are recorded, not assumed fixed. | Free |
