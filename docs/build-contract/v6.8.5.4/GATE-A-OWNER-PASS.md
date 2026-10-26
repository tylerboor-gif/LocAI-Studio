# Gate A owner acceptance and wake acknowledgement

Owner reports native Mac test successful, accepts Gate A and authorizes continuing v6.8.5.4. Additional owner request: say “What's up?” when waking from ambient into engaged listening.

The added acknowledgement uses the same selected native voice and speakSegment playback path, once per native engagement epoch. It is identified as a built-in local-echo turn, makes no model request, and does not satisfy playback completion for the actual question. A wake-plus-question waits for acknowledgement audio before answering. Ordinary engaged follow-ups and duplicate state events do not repeat it. Stop aborts the existing session path.

Focused `v6854-ambient-continuation`, `tai-ambient`, `v6853-speech-turn-integrity`: 3/3 PASS (exit 0), plus typecheck PASS. Both streaming and complete responses test acknowledgement ordering, exact text, no model call and no duplicate acknowledgment. External evidence: /workspace/artifacts/LocAI-v6854/wake-ack. Native acoustics for this small addition remain owner-pending; prior Gate A conversation acceptance is preserved.

Next: Gate B canonical header and stage. The build plan still requires visual review of that checkpoint before control consolidation.
