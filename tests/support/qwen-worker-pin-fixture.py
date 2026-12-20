"""v6.8.8.9 s4 Gate A — explicit fixture injected into the PRODUCTION HTTP worker (scripts/locai-qwen-worker.py serve()).

It is the tools fixture (tests/support/qwen-worker-tools-fixture.py, every behaviour kept) plus a prefix cache that has the
worker's pinned-start contract, so the seam between a pinned prime and a turn is tested without mlx:
  prime       chunks that stop at the next boundary once cancelled (the same CancelAwareCache iteration); "__slowprime__" in the
              system message: 12 chunks of 0.1 s. A prime that finishes is kept in the cache; one that is cancelled keeps nothing.
  pin_start   takes 0.2 s (a pin that is not finished before the lock is released would be missed by the waiting turn), then
              marks the start as pinned (returns True).
  generate    a turn whose first message is the pinned start reports its characters as cachedPromptTokens (a start that was
              cancelled, or not yet pinned when the turn began, is not held). Everything else is as the tools fixture.
Never selectable by the app.
"""
import importlib.util
import json
import os
import time
from pathlib import Path

_spec = importlib.util.spec_from_file_location("qwen_tools_fixture", Path(__file__).with_name("qwen-worker-tools-fixture.py"))
base = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(base)
worker = base.worker


class PinFixture(base.ToolsFixture):
    def __init__(self, path):
        super().__init__(path)
        self.cache = {}      # key -> characters read
        self.pinned = None   # the key pin_start marked

    def prime_resident(self, messages, tools=None):
        return self._key(messages, tools) in self.cache

    def prime(self, messages, cancel, tools=None):
        if tools and not self.features["tools"]["enabled"]:
            raise worker.WorkerError("tools-unsupported", self.features["tools"]["reason"], 409)
        slow = "__slowprime__" in messages[0]["content"]
        cache = worker.CancelAwareCache([object()], cancel)
        began = time.perf_counter()
        try:
            for _ in range(12 if slow else 2):
                time.sleep(0.1 if slow else 0.01)
                [c for c in cache]
        except worker.PrefillCancelled:
            return {"cancelled": True, "promptTokens": 0, "cachedPromptTokens": 0, "boundaryTokens": 0, "exactBoundary": True, "ms": round((time.perf_counter() - began) * 1000)}
        n = sum(len(m["content"]) for m in messages) + (len(json.dumps(tools)) if tools else 0)
        self.cache[self._key(messages, tools)] = n
        return {"cancelled": False, "promptTokens": n + 1, "cachedPromptTokens": 0, "boundaryTokens": n, "exactBoundary": True, "ms": round((time.perf_counter() - began) * 1000)}

    def pin_start(self, messages, tools=None):
        time.sleep(0.2)
        key = self._key(messages, tools)
        if key not in self.cache:
            return False
        self.pinned = key
        return True

    def generate(self, messages, max_tokens, cancel, image=None, sampling=None, keep=(), tools=None):
        key = self._key(messages[:1], tools)
        held = self.cache.get(key) if self.pinned == key else 0
        for frame in super().generate(messages, max_tokens, cancel, image=image, sampling=sampling, keep=keep, tools=tools):
            if frame.get("type") == "metrics" and held:
                frame = {**frame, "cachedPromptTokens": held}
            yield frame


if __name__ == "__main__":
    worker.serve(os.environ["LOCAI_WORKER_TOKEN"], os.environ["LOCAI_QWEN_MODEL_PATH"], int(os.environ.get("LOCAI_WORKER_PORT", "0")), PinFixture)
