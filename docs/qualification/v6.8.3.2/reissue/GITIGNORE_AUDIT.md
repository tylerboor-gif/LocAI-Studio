# v6.8.3.2 reissue — `.gitignore` security hardening audit

Purpose: prepare for an eventual PRIVATE GitHub repository. No remote was configured, contacted, pushed or published.
History was not rewritten. No file was deleted, relocated or untracked.

## Preserved exclusions (all original patterns still match)
`.locai/`, `.hub-backups/`, `.hub-roots.json`, `.scratch/`, `node_modules/` (both forms), `dist/`, `*.tsbuildinfo`, `__pycache__/`, `*.pyc`, `.DS_Store`, `.env`, `.env.local` — verified with `git check-ignore`. Duplicate lines were collapsed (identical meaning).

## Added (narrow, anchored where possible)
| Category | Patterns | Why |
|---|---|---|
| Credentials | `.env.*` (except `.env.example/.sample/.template`), `.grok/app-env.json`, `.grok/*.tmp`, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `id_rsa*`, `id_ed25519*`, `.npmrc`, `.netrc`, `credentials.json`, `service-account*.json` | `scripts/with-app-env.mjs` merges `.grok/app-env.json` into the process environment (provider keys) |
| Python envs | `.venv/`, `venv/`, `.python-version` | `scripts/dev-local.mjs` and the Laya governor resolve local venvs |
| Model weights / caches | `.cache/`, `.huggingface/`, `hf_cache/`, `.ollama/`, `models/**/*.{safetensors,gguf,bin,onnx,npz}`, `*.gguf`, `*.safetensors`, `mlx_models/` | `scripts/locai-governor-worker.py` downloads Hugging Face/MLX weights |
| Machine config | `.vscode/settings.json`, `.idea/`, `*.code-workspace`, `.swiftpm/`, `.build/`, `Thumbs.db` | local editor/Swift build state |
| Temporary artifacts | `/*.log` (ROOT ONLY), `npm-debug.log*`, `yarn-error.log*`, `.vite/`, `coverage/`, `*.tmp`, `*.swp` | `*.log` is deliberately NOT global: qualification logs under `docs/` are tracked evidence |

## Kept included (verified not ignored)
`.env.example`, `docs/qualification/**/*.log`, test fixtures (`tests/**/fixtures/*.json`), `scripts/*.py`, `.grok/skills/`, `package-lock.json`, `public/**`, all `src/**`.

## Tracked-file audit (`git ls-files`, 3,150+ files)
- `git ls-files -ci --exclude-standard` → **0** tracked files match any rule (nothing currently committed is affected).
- Secret scan of tracked content (OpenAI/Anthropic/xAI/AWS/GitHub/Google key shapes, private-key headers): one hit, `docs/archive/tests/v662-mission-control.ts` — a deliberately fake `sk-ABCDEF…123` used by a redaction test. Not a credential; left in place.
- `attachments/image.png` and `artifacts/*` are tracked owner material; unchanged.
- Reminder for the owner: `.gitignore` does not remove anything already committed, and does not erase Git history. Review the full-history bundle before any publication.

## Workflow checks
Repository discovery (`storage-integrity/repository-intelligence`), source contract, Hub contained self-build/profile and package hygiene were re-run after this change (see reissue report).
