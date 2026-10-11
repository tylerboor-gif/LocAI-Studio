# Audit of corrective-2 (Roundtable Kimi cascade) — 2026-10-08

Method: re-read every changed line; adversarial probes through the real broker/durable budget; faithful replays of the
live turn's shape; each fix proven necessary by reverting it alone; affected suites rerun.

## Findings

| # | Finding | Severity | Status |
|---|---|---|---|
| A1 | Kimi K3 cache-write pricing: correct per the owner-supplied first-party table; field semantics confirmed from the live receipt (UI fresh = input − cached − cache-write ⇒ prompt_tokens 10,907 includes the 10,752 writes) | — | Verified |
| A2 | Bounded-after-withholding: correct; transmitted Kimi body has no hosted tools; necessity proven by revert | — | Verified |
| A3 | **My own retry guard ("no silent re-send after ambiguity") was keyed on provider+model**, so it also refused a seat's legitimate tool-loop continuation whenever hop 1's usage was unreported (probe: hop 2 REFUSED) | High | **Fixed**: keyed on the transmitted-body fingerprint; identical re-sends still refused (new provider-wire test) |
| A4 | **My first replay was not faithful**: one Kimi hop, while the live seat shows a preamble AND its own "Not sent" (a second Kimi request was attempted) | High | **Fixed**: replay now covers the two-hop shape |
| A5 | **Sender/broker disagreement**: when the broker WITHHOLDS Kimi's Web, the sender still ran Kimi's `$web_search` echo protocol and marked the hop with an unknown search fee | High | **Fixed**: the broker reports withheld tools on the Response; the sender never echoes or bills a withheld search |
| A6 | Failure classification: budget refusals no longer say "check your key"; real 401s unchanged | — | Verified |

## Still open (not fixed here)

1. **Pre-existing Hub regression in the uploaded reissue**: `providerExecution.ts` refuses ANY second execution under the same
   action key once one completed ("Completed action identity differs…"). Four Hub execution tests fail on the untouched upload
   (managed-session delta, Antigravity round-trip, Anthropic code reuse, large mount). This plausibly breaks legitimate
   multi-step Hub execution. Highest-priority item before trusting the Hub.
2. Mounted-ui `app-root.tsx` (release label) and `draft-header-pill.tsx` (tooltip) fail on the untouched upload.
3. Providers whose cap/reasoning semantics are UNVERIFIED (Gemini, xAI, Z.ai, DeepSeek, Alibaba): an unreported or partly
   unpriced request still creates unbounded exposure that stops later seats under one shared ceiling. If any of them ever
   reports cache-write tokens, its receipt becomes Unknown (no cache-write rate). Low likelihood, not proven either way.
4. With Web withheld, Kimi may answer with only a preamble ("I'll check…") because it cannot search — honest, but weak.
   Kimi's search fee is actually documented ($0.002–0.003/call, 2-hop bound), so it could be admitted as a bounded known cost
   instead of being withheld. Not done (design change).

All replays use fixture responses; live behaviour of the real Kimi API on these paths remains owner smoke 1.

## Follow-up (same day) — "still open" items 1 and 2 resolved

**Item 1 was mis-stated in the first audit.** Investigation: Hub executions use `actionId = hub-<job>` with a per-task scope;
Projects and Roundtable use a per-turn action. The reissue's guard (a completed delivery binds its scope + action: identical
re-invocation reuses the saved output, a different request under the same action is refused) is a deliberate
no-paid-re-run protection and is CONSISTENT with how production issues follow-ups (Hub repairs are separate task scopes).
The four failing tests were stale: they modelled follow-up turns by re-using one action id. A first attempt to change the
production guard was reverted. Fix = the tests now issue follow-ups under a new action and the same scope (so session /
environment reuse is still proven), and assert that an identical re-invocation dispatches nothing.
Product question for the owner (unchanged behaviour): re-running the SAME Hub task after it already delivered is refused
with "inspect saved output" — use a repair/new task to run it again.

**Item 2:** the draft-pill test still expected "Estimated cost" after the reissue deliberately relabelled it "Planning
projection" (assertion aligned); the release-notes test caught that the reissue had DROPPED the truthful "live/native smoke
remain pending · Self-Build remains unearned" line — restored in the product, test unchanged.

**Grid at f4edbdb:** all 16 permanent suites + production build PASS (`docs/qualification/v6.8.2.1-c2-logs/summary.txt`).
Items 3 (unverified cap semantics for 5 providers) and 4 (Kimi search could be a bounded known cost) remain open.
