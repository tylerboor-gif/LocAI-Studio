# Owner-Mac round 4 (on `5a6f1ca`), as reported by the owner and summarised by the planner

The owner ran the restored check 9 with echo cancellation off. The full JSON was not pasted into the builder session; the evidence below is the planner's summary in the round-5 corrective instruction (2026-10-27), recorded verbatim in substance.

| Capture route | Raw tap buffers | PCM frames delivered | Recognition results |
|---|---:|---:|---:|
| System default, with the iPhone selected as the input in macOS | 67 | 107,148 | 21 |
| Explicit iPhone selection in TAI | 0 | 0 | 0 |
| Explicit USB microphone | 65 | 103,884 | 8 |

- **Working route.** System default, with the iPhone as macOS's input: 44.1 kHz mono input and output formats. The owner held a real conversation with TAI through the iPhone microphone this way. The engine-bound device appeared under a different redacted alias from the explicitly selected iPhone, which may be a system-managed route; the alias does not prove it was another physical microphone.
- **Failing route.** The iPhone selected explicitly in TAI:
  - the requested and engine-bound UIDs were the iPhone's at selection, preparation and start;
  - the hardware input format was 48 kHz mono, and the input node's output format was 44.1 kHz mono;
  - there was one configuration change and restart, with no recovery;
  - zero raw tap callbacks, no converter, no frames and no results;
  - the `input-silent` watchdog fired.
- **Also verified by the owner:** macOS System Settings → Sound → Input registers speech from the iPhone microphone directly.
- **Planner conclusion:** the hardware, the Continuity connection, the recognizer and TAI's conversation pipeline all work. The defect is in LocAI's explicit device-selection and capture-initialisation route.
