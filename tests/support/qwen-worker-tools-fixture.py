"""v6.8.8.9 s1 Gate B (B8) — explicit fixture injected into the PRODUCTION HTTP worker (scripts/locai-qwen-worker.py serve()).

It is the prefill fixture (tests/support/qwen-worker-prefill-fixture.py, every behaviour kept) plus a scripted tool module
with the runtime's interface (tool_call_start, tool_call_end, parse_tool_call), so the tool seam is tested without mlx. The
real parsers are proven on the owner's Mac. Never selectable by the app.

The marker form comes from LOCAI_FIXTURE_TOOL_FORM (qwen | gemma | pythonic; default qwen):
  qwen      <tool_call> ... </tool_call>, JSON body {"name", "arguments"}
  gemma     <|tool_call> ... <tool_call|>, body  call:NAME{key:value,...}
  pythonic  <|tool_call_start|> ... <|tool_call_end|>, body [NAME(key="value")]  (parse_tool_call returns a list)
A model path containing "notools" stands for a runtime with no parser: features.tools.enabled is False with a reason.

Without tools the runtime is exactly the prefill fixture. With tools, generate() runs the worker's REAL ToolCatcher over a
scripted stream chosen by the last user message:
  __call__          words, one call, a special token         __call_only__   one call and nothing else (no words)
  __call_split__    the same stream cut into 3-character chunks (markers, JSON and special token split across chunks)
  __call_unknown__  a call naming a tool the request did not offer
  __call_garbage__  a span the parser cannot read            __two__         two calls in two spans
  __special__       words, a special token, a think block    __plain__       words only
"""
import importlib.util
import json
import os
import re
import sys
import time
import types
from pathlib import Path

_spec = importlib.util.spec_from_file_location("qwen_prefill_fixture", Path(__file__).with_name("qwen-worker-prefill-fixture.py"))
base = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(base)
worker = base.worker

FORM = os.environ.get("LOCAI_FIXTURE_TOOL_FORM", "qwen")
DROP = ("<|im_end|>", "<turn|>")   # special tokens: kept in the stream when tools are offered, never spoken


def _json_parse(body, tools=None):
    call = json.loads(body)
    return {"name": call["name"], "arguments": call["arguments"]}


def _gemma_parse(body, tools=None):
    m = re.fullmatch(r"call:([A-Za-z0-9_-]+)\{(.*)\}", body.strip(), re.S)
    if not m:
        raise ValueError("not a gemma call")
    args = {}
    for part in filter(None, m.group(2).split(",")):
        k, v = part.split(":", 1)
        args[k.strip()] = v.strip()
    return {"name": m.group(1), "arguments": args}


def _pythonic_parse(body, tools=None):
    calls = []
    for m in re.finditer(r"([A-Za-z0-9_-]+)\(([^)]*)\)", body):
        args = dict((k.strip(), v.strip().strip('"')) for k, v in (p.split("=", 1) for p in m.group(2).split(",") if p))
        calls.append({"name": m.group(1), "arguments": args})
    if not calls:
        raise ValueError("not a pythonic call")
    return calls


FORMS = {
    "qwen": ("<tool_call>", "</tool_call>", _json_parse, lambda n, a: json.dumps({"name": n, "arguments": a})),
    "gemma": ("<|tool_call>", "<tool_call|>", _gemma_parse, lambda n, a: "call:" + n + "{" + ",".join(f"{k}:{v}" for k, v in a.items()) + "}"),
    "pythonic": ("<|tool_call_start|>", "<|tool_call_end|>", _pythonic_parse, lambda n, a: "[" + n + "(" + ", ".join(f'{k}="{v}"' for k, v in a.items()) + ")]"),
}


def make_tool_module(form):
    start, end, parse, render = FORMS[form]
    module = types.SimpleNamespace(tool_call_start=start, tool_call_end=end, parse_tool_call=parse, render=render)
    return module


def process_tool_calls(model_output, tool_module, tools):
    """mlx_vlm 0.7.8's extractor: start.*?end (DOTALL; an empty end means to the newline); each match stripped, the markers
    removed, handed to parse_tool_call; a parse that raises is skipped."""
    start, end = tool_module.tool_call_start, tool_module.tool_call_end
    calls = []
    if start in model_output:
        pattern = re.compile(re.escape(start) + r".*?(?:\n|$)" if end == "" else re.escape(start) + r".*?" + re.escape(end), re.DOTALL)
        for match in pattern.findall(model_output):
            call = match.strip().removeprefix(start).removesuffix(end)
            try:
                parsed = tool_module.parse_tool_call(call, tools)
                for p in (parsed if isinstance(parsed, list) else [parsed]):
                    args = p["arguments"]
                    calls.append({"type": "function", "index": len(calls), "id": f"call_{len(calls)}_{abs(hash(call)) % 10**8}",
                                  "function": {"name": p["name"].strip(), "arguments": args if isinstance(args, str) else json.dumps(args, ensure_ascii=False)}})
            except Exception:
                continue
    return types.SimpleNamespace(calls=calls, content=model_output)


def scripted(text, module):
    """The scripted stream (one string) for a user message, or None for a plain reply."""
    s, e, r = module.tool_call_start, module.tool_call_end, module.render
    look = s + r("look_up", {"q": "rain"}) + e
    if text == "__call_only__":
        return look
    if text in ("__call__", "__call_split__"):
        return "Let me check. " + look + "<|im_end|>"
    if text == "__call_unknown__":
        return "On it. " + s + r("delete_everything", {"path": "/"}) + e
    if text == "__call_garbage__":
        return "Hmm. " + s + "this is not a call at all" + e + " Sorry."
    if text == "__two__":
        return "Two things. " + look + " and " + s + r("read_calendar", {"day": "today"}) + e + "<|im_end|>"
    if text == "__special__":
        return "Hello <|im_end|>there <think>secret</think>done.<turn|>"
    if text == "__plain__":
        return "Just words. <|im_end|>"
    return None


class ToolsFixture(base.PrefillFixture):
    def __init__(self, path):
        super().__init__(path)
        self.module = make_tool_module(FORM)
        tools = {"enabled": False, "parser": None, "reason": "Fixture: this runtime has no tool parser."} if "notools" in str(path) else \
                {"enabled": True, "parser": f"fixture-{FORM}", "override": False, "reason": "fixture"}
        self.features = {**base.PrefillFixture.features, "tools": tools}
        self.primed = set()

    @staticmethod
    def _key(messages, tools):
        return json.dumps({"m": messages, "t": tools}, sort_keys=True)

    def prime_supported(self):
        return True, "fixture"

    def prime_resident(self, messages, tools=None):
        return self._key(messages, tools) in self.primed

    def prime(self, messages, cancel, tools=None):
        if tools and not self.features["tools"]["enabled"]:
            raise worker.WorkerError("tools-unsupported", self.features["tools"]["reason"], 409)
        self.primed.add(self._key(messages, tools))
        n = sum(len(m["content"]) for m in messages) + (len(json.dumps(tools)) if tools else 0)
        return {"cancelled": False, "promptTokens": n + 1, "cachedPromptTokens": 0, "boundaryTokens": n, "exactBoundary": True, "ms": 1}

    def generate(self, messages, max_tokens, cancel, image=None, sampling=None, keep=(), tools=None):
        if not tools:
            yield from super().generate(messages, max_tokens, cancel, image=image, sampling=sampling, keep=keep)
            return
        if not self.features["tools"]["enabled"]:
            raise worker.WorkerError("tools-unsupported", self.features["tools"]["reason"], 409)
        text = messages[-1]["content"]
        stream = scripted(text, self.module) or "Fixture reply with tools."
        yield {"type": "context", "promptTokens": sum(len(m["content"]) for m in messages) + len(json.dumps(tools)), "droppedMessages": 0}
        catcher = worker.ToolCatcher(self.module, process_tool_calls, tools, self.features["tools"]["parser"], DROP)
        size = 3 if text == "__call_split__" else 12
        chunks = [stream[i:i + size] for i in range(0, len(stream), size)]
        out = 0
        for chunk in chunks:
            if cancel.is_set():
                break
            for frame in catcher.feed(chunk):
                yield frame
            out += 1
            time.sleep(0.005)
        for frame in catcher.feed("", True):
            yield frame
        yield {"type": "metrics", "outputTokens": out, "promptTokens": 10, "cachedPromptTokens": 0, "fixture": True, **catcher.metrics()}


if __name__ == "__main__":
    worker.serve(os.environ["LOCAI_WORKER_TOKEN"], os.environ["LOCAI_QWEN_MODEL_PATH"], int(os.environ.get("LOCAI_WORKER_PORT", "0")), ToolsFixture)
