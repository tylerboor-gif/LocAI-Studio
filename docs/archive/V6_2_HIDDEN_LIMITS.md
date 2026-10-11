# LocAI v6.2 — Hidden Limits Inventory

The purpose of this file is to stop “invisible cap survived ten versions” regressions. Not every limit is bad; invisible, duplicated, or falsely described limits are.

| Area | Limit | Classification | v6.2 disposition |
|---|---:|---|---|
| Project file packer | 20,000 chars/file | Product/resource policy | Kept; `read_file` can continue by range. |
| Project file packer | 120,000 chars total | Product/resource policy | Kept and named. |
| Project context | >20 files defaults to index | Product/cost policy | Kept. |
| `read_file` | ~60,000 chars per call, line boundary | Resource policy | Kept; response names next range. |
| Project output | 32,768 tokens/request | Product policy | Kept for v6.2; UI now says it is LocAI's cap, not the model's maximum. |
| Project tool rounds | user setting | Product policy | Reaches all five provider senders in v6.2. |
| Projects (v6.2.1) | 50 shared projects / 50 chats per provider per project | Storage policy | Raised from 5; creation remains visible, disabled at capacity. |
| Roundtable storage (v6.2.1) | 50 tables / 50 sessions per table | Storage policy | Raised from 5; visible count and creation control. |
| Roundtable | 1–3 rounds | Product policy | Visible; unchanged. |
| Roundtable recent mode | 36 messages default | Product policy | Visible semantics; unchanged. |
| Roundtable output | 16,384 tokens/seat ceiling | Product policy | Existing policy; documented. |
| Roundtable tool rounds | 1–12, default 6 | Product policy | **Previously hidden 6; now visible/configurable.** |
| Roundtable Gemini history | hidden 12 messages | Historical artifact | **Removed.** |
| Roundtable file injection | up to 120k full chars replayed per seat/round | Historical/cost artifact | **Default removed.** Index/on-demand is default; full injection is explicit. |
| Hub parallel roles | 1–5 | Resource/product policy | Visible; hard budgets reserve atomically. |
| Hub log | latest 400 rows/job | Storage/UI policy | Kept. |
| Request Trace | 1,800 rows persisted; panel shows latest 250 | Privacy/storage/UI policy | New, explicit. Raw context is not stored. |
| Memory file | 128,000 chars/file | Storage policy | Kept. |
| Memory total | 2,000,000 chars | Storage policy | Kept. Does not mean those chars are free to send to a model. |
| In-memory generation history | 50 | Performance policy | Archive remains full in IndexedDB; unchanged. |
| Gateway retry | bounded transient retry | Reliability policy | Kept; every retry is separately traced/budgeted. |
| Gemini network retry/fallback | bounded retry/fallback | Provider reliability policy | Kept; retry/fallback is tagged rather than invisible. |
| Stream silence | 180 sec | Liveness policy | Kept. |
| Ollama launch probe | 30 sec | Local lifecycle policy | Kept; failure returns control to user. |
| Veo poll | 120 × 5 sec (~10 min) | Long-running operation policy | Kept; unresolved remote billing is marked unknown. |
| App image tool | max 4 outputs | Product/resource policy | Kept. |
| Semantic embedding text | prompt slice 2,000 chars/record | Search/index policy | Kept; cloud embedding requests are traced. |
| Repo browser search | 200 hits / 400-line default read | Developer-tool UI policy | Kept; not model inference. |

### Rule

A new inference-affecting cap must be either visible in the relevant UI or documented here with a reason. A downstream provider adapter may not silently add a stricter policy than the surface selected.

## v6.2.1 additional bounds

Preview: CSV 200 data rows × 50 columns, JSON 100 children per expanded node/depth 8, raw display 3,000 lines. Full download remains intact. Local Scribe: 12,000 input characters (including task/instructions/files), requested 8,192 context tokens and 1,024 output tokens, one Scribe at a time. No local model download or cloud fallback. Actual installed-model suitability requires a live smoke.
