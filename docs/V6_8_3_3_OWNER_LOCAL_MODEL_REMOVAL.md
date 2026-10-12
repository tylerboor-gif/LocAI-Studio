# v6.8.3.3 — Owner-only local model removal (Laya and Llama)

**Nothing in this document has been run.** These are optional steps for **your Mac only**, run by you, after you confirm each one. The v6.8.3.3 build already retires both models from active use in LocAI without deleting anything, so leaving the weights on disk is safe. Delete only if you want the disk space back.

## What becomes unavailable (accepted by the owner on 2026-10-11)

| Capability | After v6.8.3.3 (weights still on disk) | After the optional removal |
|---|---|---|
| Decision Lab local Governor (Laya) | Not selectable. "No local Governor candidate is configured"; Start is disabled with the reason. | Same |
| Laya historical auditions, grades, outcome links | Readable (Results, Compare "historical comparison", Candidates → Retired · NOT QUALIFIED) | Same: history is stored in LocAI, not in the weights |
| Hub "Local Scribe" on `llama3.1:8b` | Still runs if you keep the model installed and select it | **Local worker unavailable**: no text model installed. LocAI never substitutes a paid worker. |
| Ollama itself, other Ollama models, Interact/Projects local chat | Unchanged | Unchanged |

## 1 · Llama 3.1 8B (Ollama)

Check first:
```sh
ollama --version
ollama list            # confirm the exact tag, e.g. llama3.1:8b
ollama ps              # is it loaded right now?
```
In LocAI, make sure no Hub job is **running** with a Local Scribe seat on that model. Old jobs, receipts and provenance that mention it stay intact either way.

Remove, only after confirming the tag above:
```sh
ollama stop llama3.1:8b     # only if `ollama ps` showed it loaded
ollama rm llama3.1:8b
ollama list                 # verify it is gone
```
Do **not** delete `~/.ollama` or uninstall Ollama. LocAI's Ollama integration stays, and a future text model appears in Hub → Team → "Discover / start Ollama" once installed.

Recover if wanted: `ollama pull llama3.1:8b`.

## 2 · Laya (MLX checkpoint `aac6fef/laya-typed-decisions-mlx`)

Check first:
1. In LocAI, open Decision Lab → Candidates → **Local Governor worker**. If it shows a running worker, press **Stop & release memory**.
2. Confirm nothing else holds the worker port (default 8893): `lsof -nP -iTCP:8893 -sTCP:LISTEN` should print nothing.
3. Find the **exact** cached repo and its size with the Governor interpreter (the same one LocAI used):
   ```sh
   ~/locai-governor/.venv/bin/python - <<'PY'
   from huggingface_hub import scan_cache_dir
   info = scan_cache_dir()
   for r in info.repos:
       if r.repo_id == "aac6fef/laya-typed-decisions-mlx":
           print(r.repo_id, r.size_on_disk_str, r.repo_path)
           for rev in r.revisions: print("  revision", rev.commit_hash, rev.size_on_disk_str)
   PY
   ```
   If your interpreter lives elsewhere, use the path shown in Decision Lab → Local Governor worker → Interpreter.

Remove **only that repo's revisions**, after reading the printed path and size:
```sh
~/locai-governor/.venv/bin/python - <<'PY'
from huggingface_hub import scan_cache_dir
info = scan_cache_dir()
repo = next(r for r in info.repos if r.repo_id == "aac6fef/laya-typed-decisions-mlx")
plan = info.delete_revisions(*[rev.commit_hash for rev in repo.revisions])
print("will free", plan.expected_freed_size_str)
plan.execute()
PY
```
Optional: `~/locai-governor/.venv/bin/pip uninstall laya-mlx` removes only the retired runtime package. Keep the `.venv`, since a future local candidate can reuse it.

Never do any of these:
- delete the whole Hugging Face cache (`~/.cache/huggingface`);
- delete the Governor `.venv`, LocAI's history/IndexedDB, or `~/.ollama`;
- delete anything a path search "looks like" without the scan output above.

Recover if wanted (history only; Laya stays retired in LocAI by design): `hf download aac6fef/laya-typed-decisions-mlx`.

## 3 · How the next local candidate slots in (#15, a separate build)

- **Governor**: a new `GovernorCandidate` plus a version-matched adapter in `src/utils/governor/adapter.ts`, qualified in Decision Lab. Then it is configured explicitly with `LOCAI_GOVERNOR_MODEL` in `.env`. It reuses the same supervised loopback worker (token, port ownership, owned-process stop, typed envelope). An arbitrary MLX model is **not** assumed compatible with the retired Laya adapter.
- **Hub local worker**: `ollama pull <model>`. Hub lists it only if its own metadata declares text completion. Pick it on a Local Scribe seat; zero provider charge.
