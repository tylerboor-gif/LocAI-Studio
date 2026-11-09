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
    def __init__(self, path):
        # v6.8.5.1: a model directory named *novision* stands for a runtime whose vision readiness check fails.
        self.vision_works = "novision" not in str(path)
    def self_check(self): pass
    def generate(self, messages, max_tokens, cancel, image=None, sampling=None, keep=()):
        text = messages[-1]["content"]
        if text == "__crash__": os._exit(7)
        if text == "__hang__": time.sleep(10)
        if text == "__error__": raise ValueError("fixture inference error")
        context = {"type": "context", "promptTokens": sum(len(m["content"]) for m in messages), "droppedMessages": 0}
        pieces = ["Explicit ", "fixture ", "reply."]
        if image is not None:
            # The production worker decoded and validated these pixels; the fixture reports only their scalar facts.
            _pil, facts = image
            context.update(modality="image", image=facts)
            pieces = ["Fixture received one ", f"{facts['source']} image ", f"{facts['width']}x{facts['height']}."]
        yield context
        for piece in pieces:
            if cancel.is_set(): break
            yield {"type": "text", "text": piece}
            time.sleep(0.3 if text == "__slow__" else 0.01)
        yield {"type": "metrics", "outputTokens": 3, "promptTokens": 10, "fixture": True, **({"imageDiscarded": True} if image is not None else {})}
    def vision_check(self, cancel):
        cases = [{"id": c["id"], "answer": "fixture", "passed": self.vision_works, "ms": 1, "imageTokens": worker.image_tokens(*c["image"].size)} for c in worker.vision_probe_images()]
        return {"passed": self.vision_works, "cases": cases, "mlxPeakMemoryGb": 0.0, "fixture": True}


if __name__ == "__main__":
    worker.serve(os.environ["LOCAI_WORKER_TOKEN"], os.environ["LOCAI_QWEN_MODEL_PATH"], int(os.environ.get("LOCAI_WORKER_PORT", "0")), Fixture)
