"""Explicit fixture injected into the production HTTP worker; never selectable by the app."""
import importlib.util
import os
import sys
import time
from pathlib import Path

spec = importlib.util.spec_from_file_location("qwen_worker", Path(__file__).parents[2] / "scripts/locai-qwen-worker.py")
worker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(worker)


class Fixture:
    identity = {"id": worker.MODEL, "runtime": "fixture", "runtimeVersion": "test-only", "fixture": True, "contextTokens": worker.CONTEXT_TOKENS}
    def __init__(self, _path): pass
    def self_check(self): pass
    def generate(self, messages, max_tokens, cancel):
        text = messages[-1]["content"]
        if text == "__crash__": os._exit(7)
        if text == "__hang__": time.sleep(10)
        if text == "__error__": raise ValueError("fixture inference error")
        yield {"type": "context", "promptTokens": sum(len(m["content"]) for m in messages), "droppedMessages": 0}
        for piece in ["Explicit ", "fixture ", "reply."]:
            if cancel.is_set(): break
            yield {"type": "text", "text": piece}
            time.sleep(0.3 if text == "__slow__" else 0.01)
        yield {"type": "metrics", "outputTokens": 3, "promptTokens": 10, "fixture": True}


if __name__ == "__main__":
    worker.serve(os.environ["LOCAI_WORKER_TOKEN"], os.environ["LOCAI_QWEN_MODEL_PATH"], int(os.environ.get("LOCAI_WORKER_PORT", "0")), Fixture)
