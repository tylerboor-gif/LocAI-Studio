# LocAI Studio v6.4.0 — Handoff

## Confidence, and what was not checked (read this first)

**High confidence** in data-model, context, spend and memory behaviour: they are exercised by a
deterministic suite that renders the real `ProjectWorkspace` with a fake sender and drives the
production memory command, and every pre-existing suite still passes.

**Verified:** `npm run typecheck` (clean) · `npm run build` (`check-version: 6.4.0 ✓`) · `test:v64`
26/26 · `test:v631` 17/17 · Imagine wire 7/7 · xAI Files · Veo wire 3/3 · v6.2.1 offline regression
(12 groups). Key strings confirmed in the built bundle, not just source. Full output:
`docs/V6_4_TEST_RESULTS.txt`.

**Not checked:** no browser was opened and no paid provider was called. Every *layout* claim —
Reference Builder bounds and header, settings-rail top/bottom, Project Home layout, loader
appearance, the Projects top-bar glyph ring, pill controls — is verified at source/CSS level only.
ESLint was not run. Live providers were not observed routing `read_project_chat`; the sender
routing is generic and source-confirmed, and the rendered test exercises the workspace handler.

**Assumed:** Hub jobs normally run with `readAll` true (parent Project + Core visible). A job set to
job-private now reads only its own tier, which matches the v6.1 intent.

## What shipped

**A — carried v6.3.1 regressions.** One generated image, one automatic download: `ResultStage`
requires an immutable `resultId` minted at completion and claims through the same global
`claimAutoDownload` Edit Session uses (3 of 3 pages that built render-time metadata fixed; 5 of 5
call sites pass an id). The loader is a seven-bar equaliser in the provider accent with reduced-motion
and Calm fallbacks; provider percentages still show only when reported. Browser-default controls
restyled (9 controls across GPT Image, Gemini Image, Account widgets, Reference Builder). One
`DurationControl` replaces three copies and Video Composer's bare slider (4 of 4 surfaces, 1–15s,
6s default). Reference Builder has a real Upload mode (tray only there), a bounded workspace with
independently scrolling rail and canvas, a restored candidate grid and a non-wrapping header.

**B/C — model-neutral Projects with permanent provenance.** Every conversation is listed and any
configured provider can continue it (the "other models' chats, read-only" path is gone: 0
references remain). Each assistant reply is stamped with the provider, model and label that
answered; history renders from that stamp, legacy replies fall back to the chat's origin. Switching
Answering changes only the identity chip, composer and live turn. The Projects space shares the
multi-provider backdrop; its top-bar glyph is a five-provider split whose ring follows the responder.

**D — spend.** The header shows `Project $x` (lifetime, all models) with a provider/model breakdown.
Spend is written through the store's functional updater — the old code re-read one stale
`project.spend` per paid hop and kept only the last hop of a multi-hop turn. Ledger rows gain
optional `projectId` and `model` (5 of 5 App spend writers).

**E — source authority.** Pin / On demand / Off per source. Pinned bodies ride every turn under the
existing 20k/120k budgets; on-demand sources appear in a manifest (name, kind, size, hash, and a
140-character preview only for sources of 2,000+ characters); Off sources are neither listed nor
readable. "Full on first turn" and "Re-read project files" are retired, so a new chat costs the same
as an old one. `read_file` states lines shown, total, the 60,000-character limit, that there is no
line limit, and the exact next call. The rail lists every retrieval limit; the Budget slider is
labelled "Memory read cap … chars — memory entries only".

**F — cross-chat.** Off: other conversations are invisible. On: an index (title, id, activity, models,
last line) plus `read_project_chat`, which returns attributed messages in 60k pieces and logs to the
Work Log.

**G/H — memory.** Read boundary fixed: a Project reads its own tier and Core, never another Project;
a Hub run reads its own tier, its parent Project and Core; Chat is unchanged. Authority metadata
(observation, digest, proposal, contested, decision, accepted, superseded): models may set only
observation/proposal/contested; a model editing a user-approved entry returns it to proposal. In
Project chats only, models cannot write, delete or rename outside the Project scope, and `promote`
records a request instead of copying. Digests store `source_name` + `source_hash`; the manifest
compares against the live hash of that source, so only the changed source's digest goes STALE.

**I/J/K/L/M.** Project Home (objective, conversations, sources, knowledge with authority actions and
stale/promotion badges, decisions, artifacts, Roundtable/Hub runs, spend, activity). Artifacts are
references (file name, Gallery id), registered for model-written files and saved transcripts;
removing one never deletes the asset. Roundtables launched from a Project record
`sourceProjectId`. The shared settings rail measures the real top bar and, pinned, is placed in the
content row reaching the bottom with only its body scrolling. The composer's Context chip opens an
inspector built from the same functions the send path uses.

## Your browser / provider smoke checklist

1. Grok Text → Image, single image: after it lands, type in the prompt, visit another page and
   return. Exactly one file in Downloads.
2. Reference Builder: This collection / All images show thumbnails and no tray; Upload shows the
   tray. A long Reference Set list scrolls inside the left rail only; a long name truncates beside Build.
3. Open an existing Project: Home appears. Open a chat another model started, answer with Grok,
   then switch Answering to Gemini: old bubbles keep their colours and badges; the spend chip total
   does not reset.
4. Files pane: set a source to Pin, On demand, Off; the Context chip counts follow. Ask the model to
   read a large source and check its answer cites line ranges.
5. Cross-chat on: ask about another conversation; a `read_project_chat` row appears in the Work Log.
6. Ask a model to "record this as a decision": Project Home shows a proposal; Accept it.
7. Pin the settings rail in Projects and another space: top under the bar, reaches the bottom,
   body scrolls.
8. Run a Hub job from a Project: it still reads that Project's memory.
