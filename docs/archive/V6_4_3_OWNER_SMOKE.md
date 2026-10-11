# v6.4.3 — owner smoke card

> Superseded for the corrective build by `V6_4_3_1_OWNER_SMOKE.md`.

Six checks, in order. Each later one depends on the earlier passing, so stop
where it stops. Run `npm run dev` (the job workspace and repo bridge need the
launcher).

### 1. Qwen text — proves same-origin Alibaba transport
Interact → Qwen → Chat. Ask anything short.
- **Expect:** an answer. The page is Qwen-coloured, badged Qwen, with Qwen tips.
- **If it fails:** open Accounts → Alibaba → Diagnostics and read *request base*.
  It should be `/alibaba-api/ap-northeast-1/<your workspace>`. A 401 means the
  key itself; a 403 means the key's Access Scope or IP allowlist — the error now
  says which, and neither means the model is unavailable.

### 2. DeepSeek project tool — proves the Responses continuation loop
Projects → a project with a source file → answer with DeepSeek → ask it to read
that file and quote a line.
- **Expect:** it reads and answers. Work Log shows the turn with its provider
  call count.
- **Previously:** it stopped after requesting the tool.

### 3. GLM-Image, one standard call — proves the gateway/retry path
Generate → Z.ai → Text → Image. Quality **standard** (faster than hd).
- **Expect:** an image, archived to the Gallery.
- **If 502:** the error now names the endpoint family, HTTP status, provider
  request id and whether a retry already happened. That distinguishes a dropped
  socket from a schema problem — which last time it could not.

### 4. Qwen Image, one output — only if (1) passed
Generate → Qwen → Image. One reference slot shows; a second appears once filled.
- **Watch for:** the asset archive step. The Alibaba result-host allowlist is the
  **least-verified part of this release**. If archiving fails it will name the
  host and say it needs a proxy entry — send me that host and it is a one-line fix.

### 5. Wan, 2s / 480P / audio off — only if (4) archived
Generate → Qwen → Video. Duration slider runs 2–30s.
- **Expect:** the model row offers both Wan models; a preview pill sits by the
  header. Try first-frame **and** a reference image together: it should refuse
  before submitting, not after a two-minute wait.

### 6. Free UI tour — no API spend
- Switch Interact to GPT, then go to Generate: **Generate should be where you
  left it**, not on GPT.
- Click a provider row once: it should navigate, not just expand.
- Pin the settings rail and open Gallery: it should reach the bottom with no
  translucent strip.
- Hub → Team: creative models should **not** be offered as roles.
- Lessons Learned: still empty until a Hub job completes — that is correct, not a
  bug. Ordinary chat deliberately records no task outcome.

**Not covered by any automated gate:** every live provider call, all layout, the
Alibaba asset hosts, and the workspace runner against a real project.
