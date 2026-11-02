"""v6.8.6.3 Gate A — explicit fixture injected into the PRODUCTION HTTP worker (scripts/locai-qwen-worker.py serve()).

It behaves like a runtime whose prefill-abort probe passed: prefill is a series of chunks (0.25 s each) and a cancellation
is noticed at the next chunk boundary, exactly where mlx-vlm 0.7.8 iterates the prompt cache. Decode yields one piece per
0.05 s and checks the cancellation per piece. Never selectable by the app.
Prompts: "__long__" = 8 prefill chunks then a long decode; "__stuck__" = a prefill that ignores cancellation (a stuck
worker); "__crash__" = the process exits; anything else = 2 chunks and a short reply.
"""
import importlib.util
import os
import time
from pathlib import Path

spec = importlib.util.spec_from_file_location("qwen_worker", Path(__file__).parents[2] / "scripts/locai-qwen-worker.py")
worker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(worker)

CHUNK_S = 0.25


# The smoke-panel dry run (tests/live-session/v6863-smoke-panel.ts) drives the PRODUCTION browser responder, which refuses a
# fixture identity (correctly). Only that test sets LOCAI_TEST_PRODUCTION_SHAPED_IDENTITY so the responder accepts this
# test double; nothing in src/ or scripts/ reads the variable.
_SHAPED = os.environ.get("LOCAI_TEST_PRODUCTION_SHAPED_IDENTITY") == "1"


class PrefillFixture:
    identity = ({"id": worker.MODEL, "runtime": "mlx-vlm", "runtimeVersion": "0.7.8", "configSha256": "f" * 64, "fixture": False, "contextTokens": worker.CONTEXT_TOKENS}
                if _SHAPED else {"id": worker.MODEL, "runtime": "fixture", "runtimeVersion": "test-only", "fixture": True, "contextTokens": worker.CONTEXT_TOKENS})
    features = {"prefillAbort": {"enabled": True, "reason": "fixture"}, "prefixCache": {"enabled": False, "reason": "fixture"}}

    def __init__(self, path):
        pass

    def self_check(self):
        pass

    def generate(self, messages, max_tokens, cancel, image=None, sampling=None):
        text = messages[-1]["content"]
        if text == "__crash__":
            os._exit(9)
        long = text == "__long__" or "in at least eight sentences" in text   # the smoke A.1 prompt asks for a long answer
        chunks = 8 if long else 2
        yield {"type": "context", "promptTokens": chunks * 512, "droppedMessages": 0}
        cache = worker.CancelAwareCache([object()], cancel)
        try:
            for _ in range(chunks):
                time.sleep(CHUNK_S)
                if text == "__stuck__":
                    time.sleep(30)   # never reaches a chunk boundary in time
                [c for c in cache]   # the chunk boundary: raises once cancelled (as mlx-vlm's iteration does)
        except worker.PrefillCancelled:
            return
        yield {"type": "phase", "phase": "decode"}
        pieces = 40 if long else 3
        for i in range(pieces):
            if cancel.is_set():
                break
            yield {"type": "text", "text": f"Fixture sentence {i + 1}. "}   # real sentence boundaries, so speech plays sentence by sentence
            time.sleep(0.05)
        yield {"type": "metrics", "outputTokens": pieces, "promptTokens": chunks * 512, "cachedPromptTokens": 0, "fixture": True}


if __name__ == "__main__":
    worker.serve(os.environ["LOCAI_WORKER_TOKEN"], os.environ["LOCAI_QWEN_MODEL_PATH"], int(os.environ.get("LOCAI_WORKER_PORT", "0")), PrefillFixture)
