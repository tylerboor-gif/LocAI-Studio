"""v6.8.8.9 s7 Gate A — explicit fixture injected into the PRODUCTION HTTP worker (scripts/locai-qwen-worker.py serve()).

It is the tools fixture (every behaviour kept) plus a generate that takes `audio=(bytes, seconds)` as MlxRuntime.generate does.
The load's clip proof is the PRODUCTION `MlxRuntime.probe_audio` run on this fixture: the profile (env LOCAI_LOCAL_MODEL, read by
the worker's `_P`) decides whether features.audio is enabled, so a profile without `audio` reports it off.
Every generate call is appended as one line to the file LOCAI_FIXTURE_LOG (when set): {"audio": seconds|null, "bytes": n|null,
"last": the last message's text}. A turn with a clip answers with the seconds it received, so a test sees the clip arrived.
Never selectable by the app.
"""
import importlib.util
import json
import os
from pathlib import Path

_spec = importlib.util.spec_from_file_location("qwen_tools_fixture", Path(__file__).with_name("qwen-worker-tools-fixture.py"))
base = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(base)
worker = base.worker


class AudioFixture(base.ToolsFixture):
    def probe_audio(self):
        worker.MlxRuntime.probe_audio(self)   # the production check, on this fixture's generate

    def generate(self, messages, max_tokens, cancel, image=None, sampling=None, keep=(), tools=None, audio=None, _abort=None, _apc=None):
        log = os.environ.get("LOCAI_FIXTURE_LOG")
        if log and messages[-1]["content"] != "What do you hear? One word.":   # the load's own proof is not a turn
            with open(log, "a", encoding="utf-8") as f:
                f.write(json.dumps({"audio": audio[1] if audio else None, "bytes": len(audio[0]) if audio else None, "last": messages[-1]["content"]}) + "\n")
        if audio is None:
            yield from super().generate(messages, max_tokens, cancel, image=image, sampling=sampling, keep=keep, tools=tools)
            return
        yield {"type": "context", "promptTokens": 10, "droppedMessages": 0}
        yield {"type": "text", "text": f"Heard {audio[1]} s."}
        yield {"type": "metrics", "outputTokens": 3, "promptTokens": 10, "cachedPromptTokens": 0, "audioSeconds": audio[1], "fixture": True}


if __name__ == "__main__":
    worker.serve(os.environ["LOCAI_WORKER_TOKEN"], os.environ["LOCAI_QWEN_MODEL_PATH"], int(os.environ.get("LOCAI_WORKER_PORT", "0")), AudioFixture)
