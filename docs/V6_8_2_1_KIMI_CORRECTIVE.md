# v6.8.2.1 — Moonshot standalone-tool corrective (c3)

Date: 2026-10-09. Same-version corrective from the attached `LocAI-studio_v6.8.2.1-c2-final(2).zip`, upstream archive comment `579c6e0e974453c5166eadac2d40d4ad8cffb106`. Imported source is the first commit of the delivered history. No baseline restart, version bump, paid calls, release promotion, or unrelated redesign.

Disposition remains **BLOCKED** under the original 34-claim contract. Those IDs, their qualification projection, all inherited qualification logs, and pending owner visual/live checks are preserved. This corrective implements and deterministically qualifies the requested Kimi integration; it does not establish live-provider compatibility.

## Canonical implementation

| Capability / permission | Canonical capability and price ID | Model function | Endpoint | USD per call with data |
|---|---|---|---|---|
| Search Basic / `webSearch` | `kimi.search` | `moonshot_search` | `POST /v1/tools/search` | 0.002 |
| Search Pro / `webSearchPro` | `kimi.search_pro` | `moonshot_search_pro` | `POST /v1/tools/search_pro` | 0.003 |
| URL Fetch / `urlContext` | `kimi.fetch` | `moonshot_fetch` | `POST /v1/tools/fetch` | 0.002 |

`toolCapabilities.ts` is the existing canonical tool registry. Its three entries own provider identity, wire/schema, adapter, exact supported models, permissions, surfaces, active lifecycle, documented availability and execution constraints. `toolsFor`, `wireToolsFor`, the rails, Hub fitness and capability discovery project these entries. No parallel Moonshot capability catalog was added.

`servicePricing.ts` is the existing canonical service-price registry. Each entry owns its unit, billable-success condition, source URL, verification date and effective snapshot date. The provider publishes no start date; 2026-10-09 is explicitly the effective LocAI snapshot, not an invented provider launch date. The old private `KIMI_TOOL_PRICING` table is removed; the compatibility charge helper reads canonical prices and leaves unobservable charges unresolved.

The shared `serviceToolExecution.ts` dispatch path reads those authorities, validates parameters, checks explicit permission/surface eligibility, and invokes `inferenceFetch`. Search Basic is the existing Web toggle's default service. Search Pro and Fetch are separate opt-ins in existing tool settings; enabling Basic never authorizes either. Supported exact models: K3, K2.7 Code, K2.7 Code Highspeed and K2.6. No inference from unsupported model names.

Basic sends `text_query`, bounded `limit` and `timeout_seconds`, and optional `include_content`. Pro additionally supports up to five valid `sites` and a `time_window` with start/end in documented date formats. Fetch sends `url` using HTTP/HTTPS without embedded credentials. Responses preserve actual `search_results`/content/chunks or fetched `url`, `title` and `markdown` for Kimi's continuation. Retrieved data is identified as untrusted in tool definitions.

## Lifecycle and authority

Kimi uses documented Chat Completions function calling. The old `$web_search` builtin declaration, argument echo, unknown search fee injection, thinking suppression and paid Responses endpoint probing/fallback are removed. Other providers retain their existing routing.

The streaming parser preserves assistant content, `reasoning_content`, other continuation fields and complete function calls. It reconstructs indexed arguments across SSE frames and network chunks, including a final frame without a newline. Every call gets a result matching its original `tool_call_id`; Web and authorized application calls can coexist in the same batch. Missing/duplicate IDs and malformed arguments never trigger paid execution. Unavailable calls get explicit refusal results rather than disappearing from the continuation transcript.

Tool requests remain intermediate. Chat keeps its streaming state during the loop; Compare keeps Kimi busy until the whole promise finishes and adds both inference-hop and tool-service costs instead of overwriting earlier usage. A Kimi-only Compare session can now submit. Roundtable emits actual-use/withheld tool events and its economics disclosure distinguishes priced standalone services from unresolved hosted services. Chat, Compare, Roundtable, Projects and approved Hub workers share the same adapters and broker; Hub still requires approved role tool authority and overlapping job/role wallets.

Constraints: configured tool-round bound, at most 32 Kimi application/service proposals across a continuation, at most eight standalone paid dispatch attempts per action/model, up to 20 results, five Pro sites, a 30-second local deadline and a 2,000,000-byte response bound. Search request timeouts remain within the documented 1–60 seconds; LocAI's stricter local deadline may stop waiting sooner and retain billing uncertainty. Constraints never grant tools, network authority or Unknown spending permission.

Persistent invocation records claim an exact normalized operation before dispatch. Original call IDs and normalized request bytes are checked; concurrent identical operations share their result, completed operations reuse saved results, and interrupted/ambiguous operations refuse paid redispatch. The record remains durable across reload/resume even when no dollar ceiling is configured. A deliberately new owner action is a new identity; no automatic paid retry is installed. A crash between journal claim and dispatch conservatively refuses retry rather than risking a duplicate charge.

## Spending and inspection

Every standalone call reserves one canonical fee through the existing broker's atomic overlapping-budget admission. Basic/Pro HTTP 200 plus nonempty `search_results`, or Fetch HTTP 200 plus nonblank `markdown`, settle one fee. Empty content/results and established HTTP failures settle zero under the published billing rules. A lost socket, unreadable successful response, missing billing content field or oversized response leaves bounded per-call exposure; it never becomes a known charge or free call.

Receipts carry canonical tool/provider identity, invocation count, outcome, tool-call ID, charge or unresolved charge, source provenance and effective date. Service receipts have zero inference-token charges; inference receipts retain the model component. Existing request traces, durable budgets, aggregated conversation receipts and spending/ledger projections expose them. No successful reused invocation is charged a second time. Standalone tool failures do not mark the chat model unavailable.

Web available, authorized, actually used, empty, withheld and unresolved states are distinct. When a user requests browsing without permission, LocAI supplies an explicit unavailable event and tells Kimi to explain that no search occurred. An unaffordable selected tool is not advertised; execution admission also rechecks every wallet, covering races after advertisement. Unknown-spend settings are never upgraded.

Kimi K3's 5-minute and 1-hour cache-write prices are unchanged. Full Send's approved role ceilings, Roundtable continuation/cascade accounting and Hub delivery safeguards are preserved.

## Deterministic evidence and baseline comparison

All new tests exercise production dispatch, adapters, shared broker and durable storage with simulated network transports. They are not live Moonshot compatibility proof. Commands are reproducible after `npm ci --ignore-scripts --no-audit --no-fund`.

```bash
node scripts/run-suites.mjs --suite provider-wire moonshot-standalone-tools kimi-native-search current-native-tools cache-production-paths canonical-cost-authority v682-pricing-economics
node scripts/run-suites.mjs --suite pricing canonical-registry frontier-pricing service-prices
node scripts/run-suites.mjs --suite surface-parity moonshot-surface-integration control-coherence conversation-presentation-parity roundtable-stances
node scripts/run-suites.mjs --suite mounted-ui v6821-roundtable-kimi-web v6821-roundtable-conversation
node scripts/run-suites.mjs --suite planner-routing tool-recommendations capability-validation
node scripts/run-suites.mjs --suite bench-integrity v6821-claim-traceability suite
npm run build
```

| Requested regression | Permanent production-path coverage |
|---|---|
| 1. All three tools execute | `moonshot-standalone-tools`: `all_three_canonical_adapters`; mixed batch; surface sender tests |
| 2. Discovery and canonical prices | Canonical adapter test; `moonshot-surface-integration`: discovery, controls and economics; affected pricing regressions |
| 3. Permissions and exhausted budgets | `permission_and_budget_denial`; authorization checked for every overlapping wallet |
| 4. Reservations, settlement and receipts | Canonical adapter test observes live per-call holds and settled wallets; real Hub job/role receipt; mounted Compare charges |
| 5. Empty/error/ambiguous billing | `empty_errors_and_ambiguous_billing`, including HTTP 503, blank Fetch, malformed 200 and lost socket |
| 6. Multiple and mixed calls | Four-call Basic + application + Pro + Fetch production continuation |
| 7. Reasoning and full continuation | Mixed batch and `network_chunk_reconstruction_and_complete_continuation_fields` |
| 8. Streamed arguments | Out-of-order indexed fragments, seven-byte network chunks and final frame without newline |
| 9. Duplicate/retry protection | Concurrent, retry/resume, changed arguments under the same ID and interrupted durable claim |
| 10. Substantive answer after search | Mixed batch, mounted five-seat Roundtable and actual Compare/Projects/Hub senders |
| 11. Requested but unauthorized Web | `unauthorized_web_and_bounded_loop`, explicit events and refused-call continuation |
| 12. Later Roundtable seats after bounded uncertainty | Five-seat replay with missing Kimi inference usage and unobservable search billing; GLM and Claude still answer |
| 13. K3 cache-write accounting | Replay retains the owner's 10,752 cache-write-token receipt per hop; canonical pricing/cache regressions |
| 14. Other providers and surfaces | Current native tool wires, canonical-cost/cache production paths, mixed-provider Roundtable, shared surface parity and real Hub/Projects/Compare execution |

`qualification/v6.8.2.1-c3/owner-sequence.baseline.log` runs the same mounted replay against the untouched attached baseline using a detached imported-source worktree. It fails all four new Web assertions: zero standalone calls; with Web requested, Kimi delivers only its preamble. The baseline already contains c2's peer-cascade fix, so GLM/Claude succeeding there is preserved evidence, not a newly claimed cascade failure. Corrected normal and uncertainty variants make one actual adapter search, return a substantive Kimi answer and allow both subsequent seats to answer. Historical owner-failure/c2 comparison logs remain unchanged.

The 16 permanent suite definitions remain release blocking. The attached c2's final full-grid PASS at `f4edbdb` is carried forward verbatim (`v6.8.2.1-c2-logs/summary.txt`). Only new/affected files were rechecked for c3: **no new whole-grid run is claimed**. The production build passes for this corrective tree. `qualification/v6.8.2.1-c3/qualification.json` maps preserved suite evidence and fresh delta logs.

## Owner acceptance — pending

After the previously required free visual review, run one bounded live Roundtable with **Grok → GPT → Kimi → GLM → Claude**. Enable Search Basic on Kimi only; leave Pro/Fetch off unless deliberately testing them. Keep a hard table ceiling and the existing output allowance. Leave Unknown price/tool-spend permissions off. Ask Kimi explicitly to search for a current public fact and explain a sourced answer.

Accept only if its receipt proves at least one actual standalone Search Basic invocation, a substantive answer follows, the search fee is visible separately from inference (one billable Basic call is $0.002), and GLM/Claude subsequently answer when eligible. Capture the request trace, usage/charge receipt and transcript; a preamble, model assertion of search, simulated response or zero-fee empty response does not prove this smoke. Stop at the bound; do not automatically retry uncertain calls. This smoke was not run during implementation. The broader original owner visual/live/native smokes remain pending; **do not declare RELEASE from these deterministic checks**.

## Official documentation consulted

Index: https://platform.kimi.ai/docs/llms.txt. Retrieved the actual Markdown contents on 2026-10-09, not just index descriptions:

- Tool Use: https://platform.kimi.ai/docs/guide/use-kimi-api-to-complete-tool-calls.md
- Web Search: https://platform.kimi.ai/docs/guide/use-web-search.md
- Web Search practices: https://platform.kimi.ai/docs/guide/best-practices-for-web-search.md
- Basic API: https://platform.kimi.ai/docs/api/tools-search.md
- Pro API: https://platform.kimi.ai/docs/api/tools-search-pro.md
- Fetch API: https://platform.kimi.ai/docs/api/tools-fetch.md
- Service pricing and legacy retirement: https://platform.kimi.ai/docs/pricing/websearch.md
- API overview: https://platform.kimi.ai/docs/api/overview.md
- Chat API/continuation fields: https://platform.kimi.ai/docs/api/chat.md

Content digests and retrieved byte lengths are in `qualification/v6.8.2.1-c3/documentation-provenance.json`. No paid endpoint was contacted.
