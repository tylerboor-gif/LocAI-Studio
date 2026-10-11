## v6.2.1 update — 9 September 2026

v6.2.1: typecheck, production build, version check and 12 offline regression groups PASS. Both Project/RT × Responses/Completions combinations cover parallel tools, continuation and usage callbacks. Browser/live provider/local model matrix remains unverified and handed to Ty. Test source and reproduction instructions: `tests/`. Full scope: [handoff](V6_2_1_HANDOFF.md).

---

# LocAI v6.2 — Test Matrix

## Environment limitation at build time

The build sandbox could not resolve `registry.npmjs.org` (`EAI_AGAIN`) and the supplied source ZIP intentionally did not contain `node_modules`. Therefore a dependency-backed `npm ci`, full `tsc -b`, and Vite production build could not honestly be claimed server-side.

This is a **test-environment limitation**, not a green build. The user-side gate below is required before v6.2 is called locally proven.

## Completed server-side checks

| Gate | Result | Evidence |
|---|---|---|
| Original v6.1.2.1 preserved | PASS | Work performed in separate v6.2 Git tree; baseline commit retained. |
| Full TS/TSX parse + isolated-module transpile | PASS | 207 non-declaration TS/TSX files across the project tree, 0 syntax/isolated-module errors using TypeScript 5.8.3 compiler API. |
| New non-UI runtime strict typecheck | PASS | Broker, trace, fake provider, Ollama, API/provider adapters, embeddings, pricing, project/roundtable utilities. One Gemini `null`/`undefined` defect was found and fixed, then gate passed. |
| Dependency-shimmed full `src/` typecheck | PASS | Full application source checked with local React/external-package shims because npm registry access was unavailable. This pass caught and fixed an xAI voice-preview estimate identifier typo before release. It is an additional static safety net, not a substitute for the real dependency-backed local gate. |
| Deterministic spend-integrity harness | PASS 5/5 | Fan-out, unknown-price block, hard ceiling, atomic parallel reservation, estimate→actual reconciliation. |

The Node execution prints an expected IndexedDB warning because browser storage does not exist in Node; the harness intentionally falls back to in-memory trace state and all five broker/budget assertions pass. The in-app Diagnostics runner executes in the browser and has IndexedDB.
| Paid frontier provider calls | NOT RUN | Deliberate: corrective build should not use paid API calls as debugger. |
| Ollama real inference | NOT RUN SERVER-SIDE | Ollama is installed on Ty's Mac, not this build server. Adapter/launcher path requires local smoke. |
| Full `npm ci` | BLOCKED BY SANDBOX DNS | `EAI_AGAIN registry.npmjs.org`. |
| `npm run typecheck` | REQUIRES LOCAL DEPENDENCIES | Run locally after extraction. |
| `npm run build` | REQUIRES LOCAL DEPENDENCIES | Run locally after extraction. |

## Required first local gate

From the v6.2 folder:

```bash
npm ci
npm run typecheck
npm run build
```

If the existing local install is already present and `npm ci` would unnecessarily replace it, `npm install` followed by the two gates is acceptable; the important result is a clean TypeScript + Vite build using the lockfile/dependency set on the user's machine.

## $0 app smoke

1. Start LocAI normally.
2. Account → Diagnostics → Request Trace.
3. Run **$0 integrity self-test**.
4. Expect all five checks PASS.
5. Ollama Diagnostics → Probe/Start → select installed model → smoke test.
6. Expect `$0 API` receipt with prompt/output token counts.

## Minimal paid verification after $0 gates

Use one tiny chat turn per provider, no files/tools first. Compare LocAI trace/receipt with provider console. Then test one bounded Project file read, one two-seat/one-round Roundtable, and a one-worker Hub direct job. Expensive multi-agent tests are last, not first.
