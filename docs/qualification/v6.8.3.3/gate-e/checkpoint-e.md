# v6.8.3.3 Checkpoint E — GOV-03 (#14) local model retirement

**Disposition: FIXED (deterministic) — OWNER removal disposition pending.** The owner accepted the temporary capability loss on 2026-10-11 (#14). No Governor or Qwen download was performed. No command ran on the owner's Mac.

## E1 · Historical audit / no resurrection

- `protocol.ts`: `RETIRED_CANDIDATES` is a **derived** registry. Laya is `retired · NOT QUALIFIED · 2026-10-12`, keyed by id **and** by adapter identity (adapter + model), so a copy under another id is retired too. `LAYA` keeps its identity constant for history.
- `store.ts`: a new lab holds only Luna. The v6.8.3 read-time migration that re-added Laya on **every** decode is removed. A lab that already stores Laya keeps the record byte-for-byte. Runs, grades and outcome links are untouched, and nothing is written at decode.
- No numeric Laya grade exists and none is invented. Luna's grades are never shown as Laya's (`attribution_mounted`).

## E2 · No fake local decision worker

- `previewAudition` and `runAudition` refuse a retired candidate (a saved preview included) before any request.
- `adapterFor(LAYA).decide` rejects. Its preview, forecast and answerable functions stay for read-only historical views.
- Decision Lab: the selector offers only active candidates. Candidates shows Laya as **Retired · NOT QUALIFIED** with the reason, alongside the **Local Governor worker** card ("No local Governor candidate is configured"; Start disabled with the reason; Stop still releases a LocAI-started worker). Compare is labelled "Laya (retired) ↔ Luna · historical comparison". Laya-specific copy was generalized.
- Supervisor (`locai-local-services.mjs`): no default model. Launch without `LOCAI_GOVERNOR_MODEL` returns 424 "No local Governor candidate is configured… Nothing was started"; status reports `candidate:'none', model:null`. Token/port ownership, owned-child stop, fixture runtime and the typed envelope are unchanged.
- Worker (`locai-governor-worker.py`): no default checkpoint. The `laya_mlx` runtime is kept as **retired adapter code** and only loads an explicitly configured model.

## E3 · Retire the Llama seat without removing Ollama

- Audit: no Llama-specific default or preset exists in source. Hub Ollama seats come from discovery.
- `localScribe` now also requires the model's own metadata to declare text completion. An absent model (stale `llama3.1:8b` seat) or an embedding/vision-only model is refused with **zero** local inference requests and no paid substitute.
- Hub Team: discovery lists only text-capable models. With none, it says "Local worker unavailable — no installed text model (…) No paid worker is substituted." "＋ Local Scribe" is disabled with that reason.
- A model installed later is discovered without code change (tested).
- Unchanged: Ollama launcher/status, `ollamaChat`, Hub role/resource types, zero-provider-charge accounting, old jobs and receipts that reference Llama, and the Governor scoring rubric. Failover replacements stay limited to seats already on the job, and the default is "Ask me".

## E4 · Owner-only removal package

`docs/V6_8_3_3_OWNER_LOCAL_MODEL_REMOVAL.md` contains exact checks first (`ollama list/ps`, worker port, `scan_cache_dir` for the exact repo), then exact-model removal only after confirmation, a never-delete list, recovery steps, and how the next candidate reuses the same seams. **Nothing was executed.**

## Tests executed

| File | Result |
|---|---|
| `tests/live-session/local-model-retirement.tsx` (new) | PASS 3/3 |
| `tests/live-session/laya-governor.ts`: the `audition_and_store` premise was **replaced** by `v6833.a.retired_candidate_and_history` (retired state + history compatibility + no resurrection); `launcher_worker_integration` now also covers "no candidate configured" | PASS 8/8 |
| `tests/live-session/laya-result-truth.tsx`: dispatch-fact semantics re-homed to the active candidate (same `runAudition` code, still $0); attribution uses a retained Laya run and asserts Laya is not selectable | PASS 6/6 |
| suites `mounted-ui` (40), `live-session` (8), `storage-integrity` governor (2), `provider-wire` governor (1) | PASS |
