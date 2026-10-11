# v6.4.1 changelog — Provider Access Foundation

- Consolidated the global shell to Generate, Interact, Projects, Compare, Hub, Accounts, Forge and
  unComfy. Generate, Interact and Accounts select existing provider-native pages from the left rail;
  no universal transport or composer was introduced.
- Added a central Provider Connections registry and connection surface for xAI, OpenAI, Gemini,
  Anthropic, Kimi, DeepSeek, Z.ai and Alibaba. Existing credentials are recognized, locked providers
  remain visible, and LocAI may open with no cloud credential.
- Projects now open the last-active/recent conversation, keep Project Home outside the conversation
  list, persist turn Work Log evidence, and use the responder accent for the ready Send state.
- Hub's Kimi Responses path normalizes client function tools and omits unsupported hosted/invalid
  shapes. A blocked run remains in Run with its error, spend and explicit recovery actions. Completed
  stages are inspectable and downstream changes require Update Plan.
- Repaired the shared pinned/hover Settings rail, Hub Account canvas, Hub New Job visual language,
  Prompt Drawer treatment and acknowledgement of Hub attention.
- Replaced the ephemeral v6.4 and v6.2.1 regression bootstraps with a checked-in project-local
  bundler/runner and declared dev dependencies. `test:v64` now runs the preserved 26 v6.4 contracts
  followed by eight focused v6.4.1 contracts; `test:regression` runs all 12 offline regression groups.

No v6.4.2 provider transport, model-profile, recommendation or Lessons Learned work is included.
