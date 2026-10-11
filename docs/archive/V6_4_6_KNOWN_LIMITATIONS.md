# LocAI v6.4.6 known limitations

- DOCX preview is a safe semantic rendering, not Microsoft Word layout fidelity. Tracked changes, comments, embedded objects and advanced section geometry are not reconstructed. Macros are preserved in the original and never executed.
- PDF extraction has page-level locators but no OCR. A scanned/image-only PDF remains a valid preserved Project source with an explicit `no-text` warning.
- Deep Work v1 is deterministic structure, chunks, hashes and lexical search. Optional local semantic Project indexing is deferred; Gallery's existing vector namespace is unchanged.
- Derived Deep Work material is an observation, not canonical Project truth. Source hash/provenance and stale state are retained.
- Hub deterministic checks validate declared facts only. They do not replace human review and do not autonomously repair/replan.
- The lowercase `behold` benchmark is configured but not run by the build engineer because it uses provider calls. Its visual quality remains owner-reviewed even when structural checks pass.
- Workspace script output is captured at completion rather than streamed. Unpriced executions remain Unknown and are counted separately; they never become `$0`.
- Existing provider/runtime limitations in `V6_4_5_KNOWN_LIMITATIONS.md` remain in force. No creative transport was refactored in v6.4.6.
