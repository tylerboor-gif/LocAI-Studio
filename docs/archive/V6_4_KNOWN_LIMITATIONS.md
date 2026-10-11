# v6.4 known limitations

- **Pre-v6.4 mixed-provider history is attributed to the chat's origin.** Messages written before
  v6.4 carry no provenance. If a v6.1.2–v6.3.1 conversation was answered by several providers, all
  of its old replies show the provider that started it. New replies are exact.
- **Per-model spend starts at v6.4.** Older Project spend appears as "Before per-model tracking".
- **Layout is unverified in a browser** (see the handoff). The pinned-rail change places the rail
  explicitly in grid row 2 / column 3.
- **Project Home lists Roundtables launched from v6.4 onward**; earlier exports carry no
  `sourceProjectId`.
- **Artifact auto-registration** covers model-written Project files and transcripts saved to the
  Gallery. Images generated during Project turns are not registered (their Gallery ids are not
  returned to the workspace).
- **Authority controls live on Project Home only**; Account → Memory does not show them yet.
- **Chat limit now counts the whole Project.** `MAX_CHATS_PER_PROJECT` (50) previously counted one
  provider's chats; a merged Project already above 50 cannot add chats until some are deleted.
- **Global top-bar spend strip is unchanged**; the lifetime Project figure is the header chip.
- **The Context inspector's token figure is a tokenizer estimate**; Request Trace is the record.
- **`digest` requires a full `/memories/...` path** (pre-existing: the relative-name branch is
  unreachable behind the generic path check).
