"""v6.8.8.9 s7 (G2) — drives the PRODUCTION MlxRuntime.pinned_shared (scripts/locai-qwen-worker.py) on a fake `self`: an apc whose
`_exact_cache.pinned` is a tuple of token ids and a tokenizer whose encode returns ids from the text (one id per character code) and
whose decode returns a piece. Reads one JSON case from argv[1] and prints the result as JSON. No model, no mlx."""
import importlib.util
import json
import sys
import types
from pathlib import Path

spec = importlib.util.spec_from_file_location("qwen_worker", Path(__file__).parents[2] / "scripts/locai-qwen-worker.py")
worker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(worker)

case = json.loads(sys.argv[1])
pinned = case.get("pinned")


class Tokenizer:
    def encode(self, prompt):
        if case.get("encodeFails"):
            raise RuntimeError("no tokenizer")
        return [int(x) for x in prompt] if isinstance(prompt, list) else [ord(c) for c in prompt]

    def decode(self, ids):
        if case.get("decodeFails"):
            raise RuntimeError("no decode")
        return "".join(chr(i) for i in ids) + case.get("pad", "")


if case.get("noApc"):
    apc = None
elif case.get("noExact"):
    apc = types.SimpleNamespace()
else:
    apc = types.SimpleNamespace(_exact_cache=types.SimpleNamespace(pinned=tuple(pinned) if pinned is not None else None))
fake = types.SimpleNamespace(apc=apc, tokenizer=Tokenizer())
print(json.dumps(worker.MlxRuntime.pinned_shared(fake, case["prompt"])))
