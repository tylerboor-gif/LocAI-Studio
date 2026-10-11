# LocAI v6.8.3.1 — P0 source audit & baseline ledger

## Baseline freeze
| Fact | Value |
|---|---|
| Owner ZIP | `LocAI-studio_v6_8_3-final.zip`, SHA-256 `f81dec31d5f8f25fdcafea3272f62296e1983e95a17b0636c13405b832c50ea5` |
| Source root | `LocAI-studio_v6.8.3/`; `package.json` `6.8.3`; 2,688 files (a stray `dist/` is present but git-ignored) |
| Builder baseline commit | deterministic `c9df0e6` (tag `baseline-v6.8.3`), clean tree; work branch `v6.8.3.1` |
| Dependencies | `npm ci --ignore-scripts` from the shipped `package-lock.json` (onnxruntime-node postinstall needs nuget.org, blocked in the builder sandbox; unrelated to the app) |
| Delivered state | `BUILD_STATE.md`: CANDIDATE / BLOCKED — OWNER PENDING. Not promoted. |
| Prior grid truth | v6.8.3 final report: full grid had three release-metadata failures before focused reruns. Not restated as fully green. |

## Owner direction for this build (2026-10-11)
1. **Start with TAI unbound (G-01..G-04)** as the largest lift, designed as a *prototype of the future home screen* inside Test Lab (bounded; no v6.9 Welcome migration, no new authority).
2. **Skip anything to do with the Compare space** (marked for broader modernization). GEM-01's Compare data-path omission is therefore `DEFERRED—OWNER-APPROVED`; GEM-01 is fixed for every other source-confirmed Gemini host (Interact, Projects, Roundtable, and any other found).
3. Otherwise execute the approved plan; no re-audit of vetted seams.

## Locus reconciliation (addendum → this checkout)
| Issue | Addendum locus | Final-source check | Drift |
|---|---|---|---|
| INFRA-01 | `locai-tai-services.mjs:75-79,114-132,167-173,182` | `subscriber.write` :78, `helper.stdin.write` :121, shutdown write :128/:182, backlog `res.write` :171; **no `'error'` listener on stdin/stdout/stderr/subscriber** | none |
| DL-03b | `audition.ts:44-74,105-153` | every preview case initialized `status: "interrupted"` :74; `break` on blocked :144 | none |
| DL-01 | `DecisionLab.tsx:94-170` | `latest = lab.runs.at(-1)` :142 | none |
| DL-02 | `DecisionLab.tsx:613-665` | raw `kind !== "unsupported"` count :628 | none |
| HU (inspector) | `HubWorkspace.tsx:1224-1227` | `{inspector && project && (` :1224 | none |
| HU (task popover) | `16-hub.css:150-153` | `.hub-task-inspector { position:absolute; right:0; bottom:0 }` :151 | none |
| GEM-01 | Chat :2039 / Project :1275 / Roundtable :1206 | `ConversationEvidence` / tool-proof rendered as a sibling of the bubble in all three | none |
| NM | `App.tsx:3898` | `<QualificationDraftPanel …>` always mounted :3898 | none |
| DL-03a | `laya.ts:150-155` | generic "Try compact scope" regardless of scope :152 | none |

## Unproven causal links (reproduce narrowly; never assert)
- **INFRA-01 exact crashing write**: unproven. Reproduce with fault injection (helper exits before `command`/`shutdown`; subscriber socket closes mid-replay/live).
- **Hub height/scroll root**: likely mixed scroll owners (16-hub `.hub-main overflow:hidden` vs 55 `overflow-y:auto`); browser measurement pending.
- **Apple voice list showing only System default**: enumeration vs bridge vs UI cache not separated yet.
- **Grok 502**: downstream of launcher death until a broker preflight shows otherwise.

## Work order
1. G-01..G-04 TAI stage + TAI-side readiness truth (A-03) — owner-requested start.
2. Gate A: INFRA-01 stream lifecycle, A-02 broker taxonomy, A-04 Swift sendability, DL-01/02/03a/03b. → inline bundle.
3. Gate B: HU standalone inspector, task popover placement, NM duplicate panel/handoff, C-03 naming, C-04 attention, C-02 evidence categories (surgical, evidence-driven).
4. Gate C: GEM-01 (Interact, Projects, Roundtable + any other non-Compare host), Hub scroll owners, Roundtable compactness. → inline bundle.
5. Gate D: targeted regressions → one full grid → docs/version 6.8.3.1 → ZIP + bundle.
