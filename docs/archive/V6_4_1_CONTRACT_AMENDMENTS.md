# v6.4.1 contract amendments

1. Provider availability is central account state. Navigation reads connection state; it does not
   own or duplicate credentials.
2. LocAI may open with zero cloud providers connected. Locked provider branches remain discoverable
   and lead to Connections. Disconnecting a provider never deletes history, presets, Projects or jobs.
3. Generate and Interact are provider hierarchies over proven native pages, not universal request
   schemas. Accounts likewise selects intact provider-specific account experiences.
4. Single-provider surfaces use the selected responder's identity. Compare and Hub derive a split
   identity from their actual configured/active roster; absent providers are not painted as participants.
5. Project Home is project-level navigation. Selecting a Project opens its remembered or most recent
   conversation by default, while Project Home stays directly reachable.
6. Work Log rows captured during a Project turn are durable message evidence and render again after
   navigation. Cross-chat remains manifest plus on-demand `read_project_chat`; no full sibling-chat
   injection was added.
7. A failed Hub run remains a run. Retry, editing and returning to Plan are explicit user actions;
   changed inputs mark the existing plan stale and require Update Plan before another run.
8. Ollama discovery on Hub mount is status-only. Starting/discovering a local model requires the
   existing explicit control.

Scope, spend and architecture rules in LocAI documentation are default engineering guardrails, not
immutable laws. A narrow exception requires current implementation/provider evidence, the smallest
safe change, and an update to the affected truth document; it is not permission for wider refactoring.
