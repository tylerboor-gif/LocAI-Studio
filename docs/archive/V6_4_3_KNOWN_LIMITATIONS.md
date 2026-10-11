# v6.4.3 — Known limitations

## Nothing here was verified against a live provider
No paid call, no browser smoke, no automated UI run. Every layout claim is
source/CSS level; every transport is proven by request-shape fixtures rather
than a real response. The owner smoke card lists what needs a real call.

## Creative rates remain Unknown
GLM-Image per image, CogVideoX video, Qwen Image `qima_*` tiers and Wan
per-second output are still unconfirmed. Each is modelled with a known metering
*basis* and a null rate, so creative generations appear in the ledger as
**unpriced — never as $0**. No broad pricing pass was run, per the frozen scope.

## Qwen3.8 hosted Web Search availability is still `unknown`
Carried from v6.4.2. First-party sources conflicted, including a Web Search
capability page that does not list `qwen3.8-flash` at all. `unknown` fails every
hard capability requirement, so nothing selects Qwen for a search task; it renders
as "Not yet verified", never "Not supported".

## Alibaba result-host guessing was removed in v6.4.3.1
Qwen Image and Wan now archive only an exact HTTPS result URL observed in their
authenticated Alibaba poll. The grant is same-origin, short-lived and one-use;
an arbitrary URL on the same host is refused. No Tokyo hostname, bucket pattern
or `*.aliyuncs.com` wildcard is trusted. Live owner smoke is still required.

## Wan 3.0 is in preview
Alibaba marks both Wan 3.0 models preview. Behaviour, parameters and availability
may change. Shown as a lifecycle pill on the video page.

## Streaming is not implemented for the new providers
DeepSeek is one-shot by design in this release — the Responses event sequence was
not retrieved, and guessing it would have been worse than waiting. The UI states
this rather than showing streaming language over a non-streaming call. Z.ai and
Alibaba inherit the shared dialect's streaming.

## Worker verification gap was closed in v6.4.3.1
Supported checks declared by ordinary worker tasks now run at their completion /
review boundary. A review-gated task stores the result and emits its single
outcome on acceptance; a non-gated task emits at completion. No declaration
still means no verifier claim. Cancellation, timeout and unavailable scripts are
inconclusive/abandoned evidence, not quality failures.

## Hub remains an execution substrate
The isolated workspace, safe script runner, dependencies, task telemetry and
declared verification are production-wired. A passed declared artifact check
registers that exact workspace path in the existing Project artifact registry.
LocAI does not yet discover arbitrary outputs, render a generalized artifact
runtime, generate Workplans or self-heal/replan failed work.

## The job workspace needs the local launcher
Workspace file tools and the check runner are served by `scripts/dev-local.mjs`,
so they require `npm run dev`. Under `vite preview` alone the bridge is absent and
the client says so plainly rather than failing as a code fault.

## `/repo/*` still contains by string prefix, not realpath
The older repository bridge's `repoRel` comment claims `resolve()` follows
symlinks; it does not. The v6.4.3 job workspace does realpath containment
correctly. The repo bridge is gated by explicit human approval per write, so this
is not an open hole, but the two should share one containment helper. Recorded in
`FOLLOWUPS.md`; deliberately not rewritten in this release.

## Roundtable stance presets replace the editable base
A selected stance supersedes the system prompt shown in the panel, so that text is
normally never sent. Pre-existing, documented in `docs/V6_4_3_PROMPT_CONTRACT.md`,
and out of scope to change here.

## Incumbent context limits stay absent
§21 composes incumbent profiles from this app's own registries, which do not
record context windows. Those fields are left empty rather than defaulted —
Unknown still means Unknown.
