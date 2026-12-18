"""v6.8.8.9 s7 Gate G (G2) — explicit fixture injected into the PRODUCTION HTTP worker (scripts/locai-qwen-worker.py serve()).

It is the pin fixture (tests/support/qwen-worker-pin-fixture.py, every behaviour kept) plus what the worker's check_kept reads on a
real runtime: a prefix cache object (`apc`), a prefixCache feature that passed its load probe, and prime_supported(). A turn whose
first message is the pinned start reports cachedPromptTokens = the characters held, capped at LOCAI_FIXTURE_CACHE_CAP "tokens"
when that is set (a cache that holds her small probe and not her real size). Without the cap the cache holds all of it.
Never selectable by the app.
"""
import importlib.util
import os
from pathlib import Path

_spec = importlib.util.spec_from_file_location("qwen_pin_fixture", Path(__file__).with_name("qwen-worker-pin-fixture.py"))
base = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(base)
worker = base.worker

CAP = int(os.environ["LOCAI_FIXTURE_CACHE_CAP"]) if os.environ.get("LOCAI_FIXTURE_CACHE_CAP") else None


class KeptFixture(base.PinFixture):
    def __init__(self, path):
        super().__init__(path)
        self.apc = object()   # the prefix cache the load probe built
        self.features = {**base.PinFixture.features, "prefixCache": {"enabled": True, "reason": "probe passed (memory only)", "probeCachedTokens": 2048}}

    def prime_supported(self):
        if self.apc is None:
            return False, "The prefix cache did not pass its probe on this Mac, so there is nothing to prime."
        return True, "prefix cache and prefill cancellation passed their probes"

    def generate(self, messages, max_tokens, cancel, image=None, sampling=None, keep=(), tools=None):
        for frame in super().generate(messages, max_tokens, cancel, image=image, sampling=sampling, keep=keep, tools=tools):
            if frame.get("type") == "metrics" and CAP is not None:
                frame = {**frame, "cachedPromptTokens": min(int(frame.get("cachedPromptTokens") or 0), CAP)}
            yield frame


if __name__ == "__main__":
    worker.serve(os.environ["LOCAI_WORKER_TOKEN"], os.environ["LOCAI_QWEN_MODEL_PATH"], int(os.environ.get("LOCAI_WORKER_PORT", "0")), KeptFixture)
