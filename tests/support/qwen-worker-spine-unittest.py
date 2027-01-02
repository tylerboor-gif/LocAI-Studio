"""v6.9.1 s1: Python unittest over the REAL scripts/locai-qwen-worker.py, run by scripts/locai-qwen-worker-spine.test.mjs,
once per profile (LOCAI_LOCAL_MODEL). `python3 -I this.py` runs the tests; `python3 -I this.py serve` is the production
HTTP worker (serve()) with the pin fixture plus one scripted reply, a call named by its action. No mlx, no network beyond
127.0.0.1.

The two parser modules below are stand-ins written with the standard library's `re` only. They mirror the grammar of
mlx-vlm 0.7.8: mlx_vlm/tools/parsers/qwen3_coder.py, parsers/gemma4.py and extractor.py."""
import importlib.util
import json
import os
import re
import secrets
import subprocess
import sys
import tempfile
import threading
import time
import types
import unittest
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve()
ROOT = HERE.parents[2]
TMP = tempfile.mkdtemp(prefix="locai-spine-")        # an empty model folder: no config.json on disk
os.environ.setdefault("LOCAI_QWEN_MODEL_PATH", TMP)


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


pins = load("qwen_pin_fixture", HERE.with_name("qwen-worker-pin-fixture.py"))
worker = pins.worker                                    # the real worker module, with this process's profile
PROFILE_KEY = os.environ["LOCAI_LOCAL_MODEL"]
PROFILES = {p["key"]: p for p in json.loads((ROOT / "scripts/local-models.json").read_text(encoding="utf-8"))["profiles"]}
GEMMA = PROFILE_KEY.startswith("gemma")


# ───────── stand-in parsers (mlx-vlm 0.7.8) ─────────
def qwen_parse(text, tools=None):
    found = re.findall(r"<function=(.*?)</function>$", text, re.DOTALL)
    if not found:
        raise ValueError("No function provided.")
    body = found[0]
    end = body.index(">")
    name = body[:end]
    schema = next((t["function"].get("parameters", {}).get("properties", {}) for t in tools or () if t["function"]["name"] == name), {})
    args = {}
    for match, _closer in re.findall(r"<parameter=(.*?)(</parameter>|\Z)", body[end + 1:], re.DOTALL):
        cut = match.find(">")
        if cut == -1:
            continue
        key, value = match[:cut], match[cut + 1:]
        value = value[1:] if value.startswith("\n") else value
        value = value[:-1] if value.endswith("\n") else value
        kind = str(schema.get(key, {}).get("type", "")).lower()
        if value.lower() == "null":
            value = None
        elif kind.startswith("int"):
            value = int(value)
        args[key] = value
    return {"name": name, "arguments": args}


ESC = '<|"|>'


def gemma_skip(text, i):
    end = text.find(ESC, i + len(ESC))
    return len(text) if end == -1 else end + len(ESC)


def gemma_split(text):
    parts, depth, start, i = [], 0, 0, 0
    while i < len(text):
        if text.startswith(ESC, i):
            i = gemma_skip(text, i)
            continue
        if text[i] in "{[":
            depth += 1
        elif text[i] in "}]":
            depth -= 1
        elif text[i] == "," and depth == 0:
            parts.append(text[start:i])
            start = i + 1
        i += 1
    if text[start:].strip():
        parts.append(text[start:])
    return parts


def gemma_value(text):
    text = text.strip()
    if text.startswith(ESC):
        inner = text[len(ESC):]
        end = inner.find(ESC)
        return inner if end == -1 else inner[:end]
    if text.startswith("{"):
        return gemma_object(text[1:text.rfind("}")])
    if text.startswith("["):
        return [gemma_value(v) for v in gemma_split(text[1:text.rfind("]")])]
    try:
        return json.loads(text)
    except ValueError:
        return text


def gemma_object(text):
    out = {}
    for entry in gemma_split(text):
        key, colon, value = entry.strip().partition(":")
        if colon:
            out[key.strip()] = gemma_value(value)
    return out


def gemma_parse(text, tools=None):
    text = text.strip().removeprefix("<|tool_call>").removesuffix("<tool_call|>").strip()
    m = re.search(r"call:([\w.:-]+)\{(.*)\}", text, re.DOTALL)
    if not m:
        raise ValueError("No function call found.")
    return {"name": m.group(1), "arguments": json.dumps(gemma_object(m.group(2)))}


def process(model_output, module, tools):
    """extractor.py: start.*?end (DOTALL), markers removed, parse_tool_call; a parse that raises is skipped."""
    start, end = module.tool_call_start, module.tool_call_end
    calls = []
    for match in re.findall(re.escape(start) + r".*?" + re.escape(end), model_output, re.DOTALL):
        try:
            p = module.parse_tool_call(match.strip().removeprefix(start).removesuffix(end), tools)
            args = p["arguments"]
            calls.append({"type": "function", "id": f"call-{len(calls)}", "function": {"name": p["name"].strip(), "arguments": args if isinstance(args, str) else json.dumps(args, ensure_ascii=False)}})
        except Exception:
            continue
    return types.SimpleNamespace(calls=calls)


QWEN = types.SimpleNamespace(tool_call_start="<tool_call>", tool_call_end="</tool_call>", parse_tool_call=qwen_parse)
GEMMA_PARSER = types.SimpleNamespace(tool_call_start="<|tool_call>", tool_call_end="<tool_call|>", parse_tool_call=gemma_parse)
QWEN_DROP = ("<|im_end|>",)
GEMMA_DROP = (ESC, "<|tool_call>", "<tool_call|>", "<turn|>")


def tool(name, actions=(), **props):
    if actions:
        props["action"] = {"type": "string", "enum": list(actions)}
    return {"type": "function", "function": {"name": name, "description": "made up", "parameters": {"type": "object", "properties": props}}}


TOOLS = [
    tool("mac_hands", ("media", "browser"), media_action={"type": "string"}),
    tool("reminders_timers", ("set_timer", "set_reminder"), amount={"type": "integer"}, unit={"type": "string"}),
    tool("web", ("search", "calculate"), query={"type": "string"}),
    tool("files", ("search", "read_file"), query={"type": "string"}),
    tool("calendar", ("read", "add_event"), title={"type": "string"}),
]


def run(module, drop, stream, size):
    catcher = worker.ToolCatcher(module, process, TOOLS, "stand-in", drop)
    frames = []
    for i in range(0, len(stream), size):
        frames.extend(catcher.feed(stream[i:i + size]))
    frames.extend(catcher.feed("", True))
    return frames, catcher.metrics()


# ───────── the HTTP worker ─────────
class SpineFixture(pins.PinFixture):
    """The pin fixture, plus `__by_action__`: the whole reply is one call naming an action (`set_timer`) as the tool."""

    def generate(self, messages, max_tokens, cancel, image=None, sampling=None, keep=(), tools=None):
        if messages[-1]["content"] != "__by_action__":
            yield from super().generate(messages, max_tokens, cancel, image=image, sampling=sampling, keep=keep, tools=tools)
            return
        yield {"type": "context", "promptTokens": 10, "droppedMessages": 0}
        m = self.module   # the tools fixture's module: its render is the worker's real ToolCatcher's input
        catcher = worker.ToolCatcher(m, pins.base.process_tool_calls, tools, self.features["tools"]["parser"], pins.base.DROP)
        yield from catcher.feed(m.tool_call_start + m.render("set_timer", {"amount": "5"}) + m.tool_call_end)
        yield from catcher.feed("", True)
        yield {"type": "metrics", "outputTokens": 1, "promptTokens": 10, "cachedPromptTokens": 0, "fixture": True, **catcher.metrics()}


class Http:
    def __init__(self):
        self.token = secrets.token_hex(12)
        env = {"PATH": os.environ.get("PATH", ""), "LOCAI_LOCAL_MODEL": PROFILE_KEY, "LOCAI_QWEN_MODEL_PATH": TMP,
               "LOCAI_WORKER_TOKEN": self.token, "LOCAI_WORKER_PORT": "0", "LOCAI_FIXTURE_TOOL_FORM": "gemma" if GEMMA else "qwen"}
        self.child = subprocess.Popen([sys.executable, "-I", str(HERE), "serve"], env=env, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
        self.base = f"http://127.0.0.1:{json.loads(self.child.stdout.readline())['port']}"
        self.wait(lambda h: h["state"] == "ready", "the worker is ready")

    def call(self, path, body=None):
        request = urllib.request.Request(self.base + path, data=None if body is None else json.dumps(body).encode(),
                                         headers={"X-LocAI-Worker-Token": self.token, "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(request, timeout=20) as r:
                return r.status, r.read().decode()
        except urllib.error.HTTPError as e:
            return e.code, e.read().decode()

    def wait(self, test, label, seconds=8.0):
        end = time.monotonic() + seconds
        while True:
            health = json.loads(self.call("/health")[1])
            if test(health):
                return health
            if time.monotonic() > end:
                raise AssertionError(f"timed out: {label}: {health}")
            time.sleep(0.02)

    def close(self):
        self.child.kill()
        self.child.wait()
        self.child.stdout.close()


class Spine(unittest.TestCase):
    def test_a_sampling_top_k(self):
        none = worker.validate_sampling({"topK": None})
        self.assertNotIn("topK", none)
        self.assertEqual(worker.top_k_kwargs(none), {})
        unset = worker.validate_sampling({})
        self.assertEqual(unset.get("topK"), PROFILES[PROFILE_KEY]["sampling"]["topK"])
        if GEMMA:
            self.assertEqual(unset["topK"], 64)
            self.assertEqual(worker.top_k_kwargs(unset), {"top_k": 64})
        self.assertEqual(worker.validate_sampling({"topK": 40})["topK"], 40)

    def test_a_generate_receives_top_k(self):
        def runtime_call(body):
            seen = {}
            rt = object.__new__(worker.MlxRuntime)

            def stream(model, processor, **kwargs):
                seen.update(kwargs)
                return iter(())
            rt.stream, rt.model, rt.processor, rt.prefill_abort, rt.apc, rt.tool_module = stream, object(), object(), False, None, None
            rt.special_tokens, rt.thought_marks, rt.features = (), None, {"tools": {"parser": None}}
            rt.mx = types.SimpleNamespace(clear_cache=lambda: None, get_active_memory=lambda: 0)
            rt.prompt = lambda *a, **k: ("prompt", 3, {"dropped": 0, "retainedIndexes": [0], "keptDropped": []})
            rt.pinned_shared = lambda prompt: None
            rt._arm_warm_abort = lambda *a: None
            list(rt.generate([{"role": "user", "content": "hi"}], 4, threading.Event(), sampling=worker.validate_sampling(body)))
            self.assertIn("temperature", seen, "the runtime was called")
            return seen
        self.assertNotIn("top_k", runtime_call({"topK": None}))
        self.assertEqual(runtime_call({"topK": 7})["top_k"], 7)
        if GEMMA:
            self.assertEqual(runtime_call({})["top_k"], 64)
        else:
            self.assertNotIn("top_k", runtime_call({}))

    def test_b_image_tokens(self):
        sizes = ((64, 64), (640, 480), (4000, 3000))
        gemma, qwen = PROFILES["gemma4-e4b"], PROFILES["qwen3.5-4b"]
        empty = tempfile.mkdtemp(dir=TMP)
        gemma_fixed, qwen_fixed = worker.profile_image_tokens(gemma, empty), worker.profile_image_tokens(qwen, empty)
        self.assertEqual([worker.image_tokens(*s, fixed=gemma_fixed) for s in sizes], [280, 280, 280])
        self.assertIsNone(qwen_fixed)
        self.assertEqual(worker.image_tokens(640, 480, fixed=0), 300)
        self.assertNotEqual(worker.image_tokens(640, 480, fixed=0), 280)
        # and with this process's own profile, as the worker budgets a turn (no fixed argument)
        self.assertEqual([worker.image_tokens(*s) for s in sizes] if GEMMA else worker.image_tokens(640, 480), [280, 280, 280] if GEMMA else 300)
        stated = tempfile.mkdtemp(dir=TMP)
        Path(stated, "config.json").write_text(json.dumps({"vision_soft_tokens_per_image": 140}), encoding="utf-8")
        self.assertEqual(worker.profile_image_tokens(gemma, stated), 140)
        self.assertIsNone(worker.profile_image_tokens(qwen, stated))

    def check_call(self, module, drop, call, name, arguments, before="On it. ", after=" Done.", tail=""):
        for size in (1, 3, 12):
            frames, metrics = run(module, drop, before + call + after + tail, size)
            tools = [f for f in frames if f["type"] == "tool"]
            self.assertEqual(len(tools), 1, (size, frames))
            self.assertEqual(tools[0]["name"], name, (size, frames))
            self.assertEqual(json.loads(tools[0]["arguments"]), arguments, (size, frames))
            self.assertEqual("".join(f["text"] for f in frames if f["type"] == "text"), before + after, (size, frames))
            self.assertEqual({f["type"] for f in frames}, {"text", "tool"}, (size, frames))
            for f in frames:
                for value in f.values():
                    for mark in ("<", "|>", "call:"):
                        self.assertNotIn(mark, str(value), (size, frames))
            self.assertEqual((metrics["toolCalls"], metrics["toolDropped"], metrics["toolUnparsed"]), (1, 0, 0), (size, metrics))

    def test_c_qwen_call_frames(self):
        call = "<tool_call>\n<function=mac_hands>\n<parameter=action>\nmedia\n</parameter>\n<parameter=media_action>\npause\n</parameter>\n</function>\n</tool_call>"
        self.check_call(QWEN, QWEN_DROP, call, "mac_hands", {"action": "media", "media_action": "pause"}, tail="<|im_end|>")

    def test_c_gemma_call_frames(self):
        call = '<|tool_call>call:reminders_timers{action:<|"|>set_timer<|"|>,amount:5,unit:<|"|>minutes<|"|>}<tool_call|>'
        self.check_call(GEMMA_PARSER, GEMMA_DROP, call, "reminders_timers", {"action": "set_timer", "amount": 5, "unit": "minutes"}, tail="<turn|>")
        comma = '<|tool_call>call:web{action:<|"|>search<|"|>,query:<|"|>weather in Raleigh, NC<|"|>}<tool_call|>'
        self.check_call(GEMMA_PARSER, GEMMA_DROP, comma, "web", {"action": "search", "query": "weather in Raleigh, NC"}, tail="<turn|>")

    def test_d_a_call_named_by_its_action(self):
        call = '<|tool_call>call:set_timer{amount:5,unit:<|"|>minutes<|"|>}<tool_call|>'
        for size in (1, 3, 12):
            frames, metrics = run(GEMMA_PARSER, GEMMA_DROP, call + "<turn|>", size)
            self.assertEqual([(f["type"], f["name"]) for f in frames], [("tool", "reminders_timers")], (size, frames))
            self.assertEqual(json.loads(frames[0]["arguments"]), {"amount": 5, "unit": "minutes", "action": "set_timer"})
            self.assertEqual((metrics["toolCalls"], metrics.get("toolByAction"), metrics["toolDropped"]), (1, 1, 0), metrics)

    def test_d_a_shared_action_or_unknown_name_is_not_guessed(self):
        # `search` is an action of both web and files; `read` is one tool's alone here, but by itself does not say what
        for name in ("search", "read", "delete_everything"):
            frames, metrics = run(GEMMA_PARSER, GEMMA_DROP, f'<|tool_call>call:{name}{{query:<|"|>rain<|"|>}}<tool_call|>', 3)
            self.assertEqual(frames, [], (name, frames))
            self.assertEqual((metrics["toolCalls"], metrics["toolDropped"], metrics.get("toolByAction", 0)), (0, 1, 0), (name, metrics))

        frames, metrics = run(GEMMA_PARSER, GEMMA_DROP, '<|tool_call>call:add_event{title:<|"|>Dentist<|"|>}<tool_call|>', 3)
        self.assertEqual([f["name"] for f in frames], ["calendar"], frames)   # another action of the same tool is read
        self.assertEqual(metrics.get("toolByAction"), 1, metrics)

    def test_e_prime_yield_over_http(self):
        http = Http()
        try:
            status, raw = http.call("/prime-yield", {})
            self.assertEqual((status, json.loads(raw)), (200, {"ok": True, "yielding": False}))
            reading = {}
            body = {"messages": [{"role": "system", "content": "You are TAI. __slowprime__ made-up start."}], "tools": TOOLS}
            t = threading.Thread(target=lambda: reading.update(answer=http.call("/prime", body)))
            t.start()
            http.wait(lambda h: h["prime"]["inFlight"], "the read began")
            status, raw = http.call("/prime-yield", {})
            self.assertEqual((status, json.loads(raw)), (200, {"ok": True, "yielding": True}))
            t.join(10)
            status, raw = reading["answer"]
            self.assertEqual((status, json.loads(raw)["error"]["code"]), (409, "prime-yielded"), raw)
            health = http.wait(lambda h: not h["prime"]["inFlight"], "the read ended")
            self.assertEqual(health["prime"]["yielded"], 1)
        finally:
            http.close()

    def test_e_a_reply_that_is_only_a_call_completes(self):
        http = Http()
        try:
            for request_id, text, name in (("only1", "__call_only__", "look_up"), ("only2", "__by_action__", "reminders_timers")):
                # the tools fixture's look_up must be offered for the first; TOOLS carries the timer for the second
                offered = TOOLS + [tool("look_up", q={"type": "string"})]
                status, raw = http.call("/generate", {"requestId": request_id, "tools": offered, "maxTokens": 32,
                                                      "messages": [{"role": "system", "content": "You are TAI."}, {"role": "user", "content": text}]})
                self.assertEqual(status, 200, raw)
                frames = [json.loads(line) for line in raw.splitlines() if line]
                types_ = [f["type"] for f in frames]
                self.assertEqual([f["name"] for f in frames if f["type"] == "tool"], [name], frames)
                self.assertNotIn("text", types_, frames)
                self.assertNotIn("error", types_, frames)
                self.assertEqual(types_[-1], "completed", frames)
                self.assertNotIn("empty-response", raw)
        finally:
            http.close()


if __name__ == "__main__":
    if sys.argv[1:] == ["serve"]:
        worker.serve(os.environ["LOCAI_WORKER_TOKEN"], os.environ["LOCAI_QWEN_MODEL_PATH"], int(os.environ.get("LOCAI_WORKER_PORT", "0")), SpineFixture)
    else:
        unittest.main(verbosity=2)
