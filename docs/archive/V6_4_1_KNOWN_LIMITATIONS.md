# v6.4.1 known limitations

- DeepSeek, Z.ai and Alibaba appear in Connections as locked foundation entries only. Their transports,
  model profiles, pricing and provider-native surfaces are v6.4.2 work.
- Connection Save records the credential locally but does not make a paid/test provider request. A
  provider/config error is therefore learned by the first user-initiated request or existing diagnostics.
- Compare's internal creative layout remains the proven v6.4 surface. The consolidated topbar reports
  configured responders; live per-mode request eligibility remains provider-native.
- Browser layout and real-provider behavior were not smoke-tested by the builder. The user owns that
  validation after handoff.
- The broad historical lint backlog remains outside the release gate.
- Existing v6.4 limitations in `docs/V6_4_KNOWN_LIMITATIONS.md` remain unless the changelog explicitly
  says otherwise.
