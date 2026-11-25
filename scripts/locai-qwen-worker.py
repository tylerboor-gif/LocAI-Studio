#!/usr/bin/env python3
"""Owned MLX-VLM 0.7.8 worker. Local paths only; never downloads weights.

Text conversation, plus (v6.8.5.1) at most one still image per request. The image
arrives inside the request as validated bytes from the launcher's single-use
capture slot, never as a path or URL, and is decoded here into an in-memory PIL
image: mlx-vlm opens path strings and fetches http(s) strings, so a string is
never passed to it. The launcher owns lifecycle/token/port. No tools, shell,
provider credentials or filesystem browsing are exposed. Tests inject an
explicit fixture Runtime into serve(); the executable production entry point
always constructs MlxRuntime.
"""
from __future__ import annotations

import base64
import binascii
import gc
import hashlib
import importlib.metadata
import io
import json
import math
import os
from pathlib import Path
import re
import resource
import signal
import sys
import threading
import time
import warnings
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PROTOCOL = "locai-qwen-text/1"
IMAGE_PROTOCOL = "locai-qwen-image/1"
MODEL = "mlx-community/Qwen3.5-4B-MLX-4bit"
CONTEXT_TOKENS = 16384
MAX_BODY = 256 * 1024
MAX_OUTPUT_TOKENS = 768
PREFIX_CACHE_MAX_GB = 1.0   # v6.8.6.3: the memory-only prefix cache's ceiling (16 GB Mac; the model stays resident)
# v6.8.7.4 Gate 2 — the prefix cache's checkpoint settings, from the environment the launcher passes (cache_settings()).
# Qwen3.5 mixes recurrent (linear-attention) layers with full attention, so mlx-vlm 0.7.8 reuses a prefix only from a
# whole prompt-cache snapshot ("checkpoint") taken during prefill: at every `interval` tokens (the last `entries - 1` of
# them) and one token before the prompt's end. A snapshot is reusable only when its every token is a prefix of the new
# prompt. `entries` is also the total number of snapshots kept (oldest dropped first), and all snapshots share the
# 1 GB ceiling. Defaults are the v6.8.6.3 values: what each snapshot costs depends on the model's cache sizes, which
# could not be read off the Mac, so lowering the interval is left to a measured owner-Mac run.
APC_CHECKPOINT_INTERVAL_DEFAULT, APC_CHECKPOINT_ENTRIES_DEFAULT = 512, 8
APC_CHECKPOINT_INTERVAL_RANGE, APC_CHECKPOINT_ENTRIES_RANGE = (16, 4096), (2, 64)
# v6.8.7.4 Gate 2 — priming: read a prompt's start into the prefix cache while TAI is idle (see MlxRuntime.prime).
PRIME_TAILS = ("A", "B")      # two one-letter user turns; their renders differ only in that letter
PRIME_GUARD = "A"             # one token after the shared start, so mlx-vlm's final checkpoint lands exactly on it
PRIME_PREFILL_STEP = 128      # smaller prefill chunks than a turn's 512, so a real turn waits at most one short chunk
PRIME_YIELD_WAIT_S = 5.0      # a turn that arrives during a prime waits this long (bounded) for it to stop
PRIME_REMEMBER = 8            # primes remembered (by content hash) so the same content is not read twice
# v6.8.5.2 — owner-adjustable sampling (TAI model card), validated here whatever the caller sends. Defaults unchanged.
DEFAULT_TEMPERATURE, DEFAULT_TOP_P = 0.6, 0.95
TEMPERATURE_RANGE, TOP_P_RANGE = (0.0, 1.2), (0.5, 1.0)

# v6.8.5.1 — one still image. Bounds are checked before decoding, while decoding and after.
IMAGE_FORMATS = {"jpeg": (b"\xff\xd8\xff", "JPEG"), "png": (b"\x89PNG\r\n\x1a\n", "PNG")}
IMAGE_SOURCES = ("camera", "screen", "given")  # v6.8.8.2 R2: a picture Ty gave her
IMAGE_MAX_BYTES = 6 * 1024 * 1024
IMAGE_MAX_BODY = MAX_BODY + (IMAGE_MAX_BYTES * 4) // 3 + 4096   # a text request plus one base64 image
IMAGE_MIN_SIDE = 32                    # the processor's resize factor (patch 16 x merge 2)
IMAGE_MAX_SIDE = 8192
IMAGE_MAX_DECODED_PIXELS = 40_000_000  # decompression-bomb guard, enforced while decoding
IMAGE_MAX_PIXELS = 1_003_520           # the Qwen3-VL processor's own default ceiling: about 980 image tokens
IMAGE_TOKEN_SIDE = 32
IMAGE_MIN_PROCESSOR_PIXELS = 65_536    # Qwen3.5's published processor floor (256 x 256); larger than mlx-vlm's default
IMAGE_BLANK_SPREAD = 2.0               # grey-level spread (0-255) of a 64x36 thumbnail below which an image is blank
IMAGE_MEMORY_HEADROOM_GB = 1.5         # transient budget for one image; replace with the owner-Mac measurement
B64 = re.compile(r"^[A-Za-z0-9+/]*={0,2}$")


class PrefillCancelled(Exception):
    """v6.8.6.3 Gate A (§3.1): raised at the next prefill chunk boundary once a cancellation is set."""


class CancelAwareCache(list):
    """v6.8.6.3 Gate A (§3.1): the model's own KV-cache list, passed to mlx-vlm so prefill can be interrupted.

    mlx-vlm 0.7.8 prefills in `prefill_step_size` chunks and iterates the prompt cache at every chunk boundary
    (`mx.eval([c.state for c in prompt_cache])`, and the model's forward pass zips its layers with the cache). Iterating
    after a cancellation raises PrefillCancelled, so a cancelled prefill stops within one chunk instead of running to the
    end (which used to outlive the launcher's 2 s grace and stop the whole worker). The cache entries are untouched.
    """

    def __init__(self, items, cancelled):
        super().__init__(items)
        self._cancelled = cancelled

    def __iter__(self):
        if self._cancelled.is_set():
            raise PrefillCancelled()
        return super().__iter__()


class WorkerError(Exception):
    def __init__(self, code, message, status=422):
        self.code, self.status = code, status
        super().__init__(message)


def validate_config(path):
    p = Path(path).expanduser()
    if not p.is_dir():
        raise WorkerError("model-missing", "Configured local model directory is missing; nothing was downloaded.", 424)
    try:
        raw = (p / "config.json").read_bytes()
        c = json.loads(raw)
    except (OSError, ValueError) as e:
        raise WorkerError("model-config", "The selected model has no readable config.json.", 424) from e
    t, q = c.get("text_config", {}), c.get("quantization", c.get("quantization_config", {}))
    if not (c.get("model_type") == "qwen3_5" and t.get("num_hidden_layers") == 32
            and t.get("hidden_size") == 2560 and q.get("bits") == 4 and q.get("group_size") == 64):
        raise WorkerError("model-incompatible", "This worker is qualified only for the Qwen3.5-4B four-bit checkpoint configuration.", 424)
    return p.resolve(), c, hashlib.sha256(raw).hexdigest()


def validate_image(raw):
    """The request's optional image: exact keys, known format and source, bounded base64, matching bytes and hash."""
    if raw is None:
        return None
    if not isinstance(raw, dict) or set(raw) != {"format", "data", "source", "sha256"}:
        raise WorkerError("image", "An image is exactly {format, data, source, sha256}; paths and URLs are refused.")
    fmt, data, source, digest = raw["format"], raw["data"], raw["source"], raw["sha256"]
    if fmt not in IMAGE_FORMATS:
        raise WorkerError("image-format", "Only JPEG or PNG images are accepted.")
    if source not in IMAGE_SOURCES:
        raise WorkerError("image-source", "The image must come from an owner-approved camera or screen capture.")
    if not isinstance(digest, str) or not re.fullmatch(r"[0-9a-f]{64}", digest):
        raise WorkerError("image", "The image needs its SHA-256.")
    if not isinstance(data, str) or not (4 <= len(data) <= (IMAGE_MAX_BYTES * 4) // 3 + 4) or len(data) % 4 or not B64.match(data):
        raise WorkerError("image-size", "The image must be bounded base64 (6 MB at most).", 413)
    try:
        raw_bytes = base64.b64decode(data, validate=True)
    except (binascii.Error, ValueError) as e:
        raise WorkerError("image", "The image is not valid base64.") from e
    if not 1 <= len(raw_bytes) <= IMAGE_MAX_BYTES:
        raise WorkerError("image-size", "The image must be 6 MB or smaller.", 413)
    if not raw_bytes.startswith(IMAGE_FORMATS[fmt][0]):
        raise WorkerError("image-format", "The image bytes do not match their declared format.")
    if hashlib.sha256(raw_bytes).hexdigest() != digest:
        raise WorkerError("image-integrity", "The image bytes do not match their hash.")
    return {"format": fmt, "bytes": raw_bytes, "source": source}


def image_tokens(width, height):
    """Language-model tokens one image costs: the Qwen3-VL processor's own resize arithmetic (multiples of 32 px, one
    token per 32 x 32), with this worker's pixel ceiling and the larger known pixel floor, so small images are not
    under-budgeted."""
    f = IMAGE_TOKEN_SIDE
    h, w = max(f, round(height / f) * f), max(f, round(width / f) * f)
    if h * w > IMAGE_MAX_PIXELS:
        beta = math.sqrt(height * width / IMAGE_MAX_PIXELS)
        h, w = max(f, math.floor(height / beta / f) * f), max(f, math.floor(width / beta / f) * f)
    elif h * w < IMAGE_MIN_PROCESSOR_PIXELS:
        beta = math.sqrt(IMAGE_MIN_PROCESSOR_PIXELS / (height * width))
        h, w = math.ceil(height * beta / f) * f, math.ceil(width * beta / f) * f
    return (h // f) * (w // f)


def decode_image(spec):
    """Validated bytes -> an in-memory RGB PIL image within the pixel budget, plus scalar facts (no pixels leave)."""
    from PIL import Image, ImageOps, ImageStat
    began = time.perf_counter()
    Image.MAX_IMAGE_PIXELS = IMAGE_MAX_DECODED_PIXELS
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            img = Image.open(io.BytesIO(spec["bytes"]))
            if img.format != IMAGE_FORMATS[spec["format"]][1]:
                raise WorkerError("image-format", "The image bytes do not match their declared format.")
            w0, h0 = img.size
            if not (IMAGE_MIN_SIDE <= w0 <= IMAGE_MAX_SIDE and IMAGE_MIN_SIDE <= h0 <= IMAGE_MAX_SIDE) or w0 * h0 > IMAGE_MAX_DECODED_PIXELS:
                raise WorkerError("image-dimensions", "The image must be 32-8,192 pixels per side and at most 40 megapixels.")
            img.load()
    except WorkerError:
        raise
    except (Image.DecompressionBombError, Image.DecompressionBombWarning) as e:
        raise WorkerError("image-dimensions", "The image is too large to decode safely.") from e
    except Exception as e:
        raise WorkerError("image-decode", "The image could not be decoded.") from e
    img = ImageOps.exif_transpose(img).convert("RGB")
    w, h = img.size
    if w * h > IMAGE_MAX_PIXELS:
        scale = math.sqrt(IMAGE_MAX_PIXELS / (w * h))
        img = img.resize((max(IMAGE_MIN_SIDE, int(w * scale)), max(IMAGE_MIN_SIDE, int(h * scale))), Image.Resampling.BICUBIC)
    thumb = img.convert("L").resize((64, 36), Image.Resampling.BILINEAR)
    stat = ImageStat.Stat(thumb)
    facts = {"source": spec["source"], "format": spec["format"], "bytes": len(spec["bytes"]), "sourceWidth": w0, "sourceHeight": h0,
             "width": img.size[0], "height": img.size[1], "tokens": image_tokens(*img.size),
             "meanLuminance": round(stat.mean[0]), "luminanceSpread": round(stat.stddev[0], 1),
             "prepMs": (time.perf_counter() - began) * 1000}
    if stat.stddev[0] < IMAGE_BLANK_SPREAD:
        raise WorkerError("blank-image", "The capture is blank (one flat colour); it was not shown to the model.")
    return img, facts


def physical_memory_gb():
    try:
        return os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES") / 1e9
    except (ValueError, OSError, AttributeError):
        return None


def check_messages(messages):
    if not isinstance(messages, list) or not (1 <= len(messages) <= 64):
        raise WorkerError("messages", "Supply 1–64 text messages.")
    for i, m in enumerate(messages):
        if not isinstance(m, dict) or set(m) != {"role", "content"}:
            raise WorkerError("messages", "Only role and text content are allowed; no tools or media.")
        if m["role"] not in ("system", "user", "assistant") or (m["role"] == "system" and i != 0):
            raise WorkerError("messages", "Only one leading system instruction is allowed.")
        if not isinstance(m["content"], str) or not (1 <= len(m["content"]) <= 64000):
            raise WorkerError("messages", "Each text message must be nonempty and bounded.")


def cache_settings(env=None):
    """v6.8.7.4 Gate 2: the prefix cache's settings this worker runs with. A missing or invalid value falls back to the
    v6.8.6.3 default and says so (`…Source`: default, config or invalid), so the owner's receipt names what ran."""
    env = os.environ if env is None else env
    def integer(name, default, bounds):
        raw = env.get(name)
        if raw is None or str(raw).strip() == "":
            return default, "default"
        try:
            v = int(str(raw).strip())
        except ValueError:
            return default, "invalid"
        return (v, "config") if bounds[0] <= v <= bounds[1] else (default, "invalid")
    interval, interval_source = integer("LOCAI_QWEN_APC_CHECKPOINT_INTERVAL", APC_CHECKPOINT_INTERVAL_DEFAULT, APC_CHECKPOINT_INTERVAL_RANGE)
    entries, entries_source = integer("LOCAI_QWEN_APC_CHECKPOINT_ENTRIES", APC_CHECKPOINT_ENTRIES_DEFAULT, APC_CHECKPOINT_ENTRIES_RANGE)
    history = str(env.get("LOCAI_QWEN_PRIME_HISTORY", "1")).strip().lower() not in ("0", "false", "off", "no")
    return {"checkpointIntervalTokens": interval, "checkpointEntries": entries, "memoryMaxGb": PREFIX_CACHE_MAX_GB, "primeHistory": history,
            "intervalSource": interval_source, "entriesSource": entries_source}


def validate_prime(body, allow_history):
    """A prime is the system message alone, or (when `primeHistory` is on) the system message plus the conversation so far
    ending with TAI's reply: exactly what the next turn will send before its new message."""
    messages = body.get("messages")
    check_messages(messages)
    if messages[0]["role"] != "system":
        raise WorkerError("prime-messages", "A prime starts with the system message.")
    if len(messages) > 1:
        if not allow_history:
            raise WorkerError("prime-history-off", "Priming the conversation so far is turned off on this worker.", 409)
        if len(messages) > 63 or messages[-1]["role"] != "assistant":
            raise WorkerError("prime-messages", "A primed conversation ends with TAI's reply.")
    return messages


def validate_request(body):
    request_id = body.get("requestId")
    messages = body.get("messages")
    n = body.get("maxTokens", 512)
    if not isinstance(request_id, str) or not (1 <= len(request_id) <= 100) or not all(x.isalnum() or x in "-_:" for x in request_id):
        raise WorkerError("request-id", "A bounded request identity is required.")
    check_messages(messages)
    if messages[-1]["role"] != "user":
        raise WorkerError("messages", "A conversation request must end with the current user turn.")
    if not isinstance(n, int) or isinstance(n, bool) or not (1 <= n <= MAX_OUTPUT_TOKENS):
        raise WorkerError("output-limit", "Output is bounded to 1–768 tokens.")
    return request_id, messages, n, validate_image(body.get("image")), validate_sampling(body), validate_keep(body.get("keep"), len(messages))


def validate_keep(keep, count):
    """v6.8.6.5 R64-06: message indexes to keep while trimming (the browser's summary). Never the system or current turn."""
    if keep is None:
        return ()
    if not isinstance(keep, list) or len(keep) > 4 or not all(isinstance(i, int) and not isinstance(i, bool) and 1 <= i <= count - 2 for i in keep):
        raise WorkerError("keep", "keep lists at most four history message indexes.")
    return tuple(keep)


def fit_messages(messages, count, budget, keep=()):
    """Trim to the token budget. The leading system message and the current (last) turn are mandatory; oldest complete
    turn groups go first; a `keep` message (the summary) goes only when nothing else is left to drop. Returns
    (selected, tokens, dropped_indexes, retained_indexes). Refuses rather than slicing mandatory content."""
    idx = list(range(len(messages)))
    dropped = []
    while True:
        selected = [messages[i] for i in idx]
        n = count(selected)
        if n <= budget:
            return selected, n, dropped, idx
        first = 1 if messages[idx[0]]["role"] == "system" else 0
        movable = [p for p in range(first, len(idx) - 1)]
        if not movable:
            raise WorkerError("context-limit", "The current turn and mandatory instructions exceed the 16K context budget; shorten the request.")
        unkept = [p for p in movable if idx[p] not in keep]
        p = (unkept or movable)[0]
        dropped.append(idx.pop(p))
        # Preserve complete oldest turn groups; never silently slice the current turn.
        while p < len(idx) - 1 and messages[idx[p]]["role"] == "assistant" and idx[p] not in keep:
            dropped.append(idx.pop(p))


def validate_sampling(body):
    """Temperature and top-P for this request only; absent means the unchanged defaults. Never clamped: refused."""
    def number(key, default, bounds):
        v = body.get(key, default)
        if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) or not (bounds[0] <= v <= bounds[1]):
            raise WorkerError("sampling", f"{key} must be a number from {bounds[0]} to {bounds[1]}.")
        return float(v)
    return {"temperature": number("temperature", DEFAULT_TEMPERATURE, TEMPERATURE_RANGE), "topP": number("topP", DEFAULT_TOP_P, TOP_P_RANGE)}


class VisibleText:
    """Suppress split thinking/tool/control markup before display or speech."""
    def __init__(self):
        self.pending = ""
        self.hidden = []

    def feed(self, text, final=False):
        self.pending += text
        out = ""
        while self.pending:
            i = self.pending.find("<")
            if i < 0:
                if not self.hidden:
                    out += self.pending
                self.pending = ""
                break
            if not self.hidden:
                out += self.pending[:i]
            self.pending = self.pending[i:]
            end = self.pending.find(">")
            if end < 0:
                controls = ("<think>", "</think>", "<tool_call>", "</tool_call>", "<function", "</function", "<parameter", "</parameter", "<|")
                if not any(c.startswith(self.pending) or self.pending.startswith(c) for c in controls):
                    if not self.hidden: out += "<"
                    self.pending = self.pending[1:]
                    continue
                if final:
                    # An incomplete tag/control decision is never spoken.
                    self.pending = ""
                break
            tag, self.pending = self.pending[:end + 1], self.pending[end + 1:]
            if tag in ("<think>", "<tool_call>"):
                self.hidden.append(tag[1:-1])
            elif tag in ("</think>", "</tool_call>"):
                if self.hidden and self.hidden[-1] == tag[2:-1]:
                    self.hidden.pop()
            elif tag.startswith("<|") or self.hidden:
                pass
            elif tag.startswith(("<function", "<parameter", "</function", "</parameter")):
                # Malformed tool fragments have no authority and no speech path.
                self.hidden.append("invalid-control")
            else:
                out += tag
        return out


def vision_probe_images():
    """Two synthetic, in-memory images for the vision readiness check (no owner content, nothing written)."""
    from PIL import Image, ImageDraw
    shapes = Image.new("RGB", (512, 384), (255, 255, 255))
    d = ImageDraw.Draw(shapes)
    d.ellipse((48, 112, 208, 272), fill=(220, 20, 20))
    d.rectangle((304, 112, 464, 272), fill=(20, 60, 220))
    blank = Image.new("RGB", (512, 384), (128, 128, 128))
    return [
        {"id": "shapes", "image": shapes, "expect": {"circle": "red", "square": "blue"},
         "question": "There is one circle and one square in this image. Reply exactly in the form: circle=<colour>, square=<colour>"},
        {"id": "blank-control", "image": blank, "expect": "no",
         "question": "Is there any object, person, text or shape in this image? Answer only yes or no."},
    ]


def score_vision_probe(case, answer):
    """True only for the known answer: the right colour bound to each shape, or a plain "no" on the blank control."""
    a = answer.strip().lower()
    if case["id"] == "blank-control":
        return re.match(r"^\W*no\b", a) is not None
    got = {k: (re.search(rf"{k}\W+(?:is\W+)?(\w+)", a) or [None, None])[1] for k in ("circle", "square")}
    return got == case["expect"]


def shared_prefix(a, b):
    """Length of the common prefix of two sequences (strings or token lists)."""
    n = min(len(a), len(b))
    i = 0
    while i < n and a[i] == b[i]:
        i += 1
    return i


def cancel_aware_manager(base):
    """v6.8.7.4 Gate 2: mlx-vlm 0.7.8 replaces the prompt cache a caller passes with the snapshot it restores on a prefix-
    cache hit (stream_generate: `kwargs["prompt_cache"] = apc_coordinator.materialize_single(...)`, whose snapshot comes
    from `APCManager.lookup_exact_cache`). So on a hit the CancelAwareCache wrapper was gone and the rest of the prefill
    could not be interrupted. This subclass wraps the restored snapshot the same way while `cancel_event` is set; it is
    used only after probe_features showed a pre-set cancellation stops a warm request (features.prefixCache.warmAbort)."""
    class CancelAwareAPCManager(base):
        cancel_event = None
        wrapped = 0

        def lookup_exact_cache(self, *args, **kwargs):
            cache, n = super().lookup_exact_cache(*args, **kwargs)
            event = self.cancel_event
            if cache is not None and event is not None and isinstance(cache, list):
                self.wrapped += 1
                cache = CancelAwareCache(cache, event)
            return cache, n
    return CancelAwareAPCManager


class MlxRuntime:
    def __init__(self, model_path):
        if sys.platform != "darwin":
            raise WorkerError("platform", "MLX inference requires Apple Silicon macOS; cloud fixtures are not hardware compatibility.", 424)
        os.environ["HF_HUB_OFFLINE"] = "1"
        os.environ["TRANSFORMERS_OFFLINE"] = "1"
        self.path, self.config, self.config_hash = validate_config(model_path)
        if importlib.metadata.version("mlx-vlm") != "0.7.8":
            raise WorkerError("runtime-version", "Use the source-reviewed mlx-vlm 0.7.8 environment; nothing was installed.", 424)
        import mlx.core as mx
        from mlx_vlm import load, stream_generate
        from mlx_vlm.prompt_utils import apply_chat_template
        self.mx, self.stream, self.template = mx, stream_generate, apply_chat_template
        self.model, self.processor = load(str(self.path), lazy=False, strict=True, local_files_only=True, trust_remote_code=False)
        self.tokenizer = getattr(self.processor, "tokenizer", self.processor)
        self.identity = {"id": MODEL, "runtime": "mlx-vlm", "runtimeVersion": "0.7.8", "configSha256": self.config_hash, "contextTokens": CONTEXT_TOKENS, "fixture": False}
        from mlx_vlm.models import cache as mlx_cache
        self.mlx_cache = mlx_cache
        # v6.8.6.3 Gate A: each feature runs only after its own probe passed on this Mac (probe_features, at load).
        self.prefill_abort = False
        self.apc = None
        self.warm_abort = False
        self.settings = cache_settings()
        self.features = {"prefillAbort": {"enabled": False, "reason": "not probed"}, "prefixCache": {"enabled": False, "reason": "not probed"}}

    def prompt(self, messages, max_tokens, image_tokens=0, keep=()):
        # An image's placeholder belongs to the current (last user) turn; its expanded tokens are budgeted here.
        render = lambda selected: self.template(self.processor, self.config, selected, num_images=1 if image_tokens else 0, num_audios=0, enable_thinking=False)
        count = lambda selected: len(self.tokenizer.encode(render(selected)))
        selected, n, dropped, retained = fit_messages(messages, count, CONTEXT_TOKENS - image_tokens - max_tokens, keep)
        return render(selected), n, {"dropped": len(dropped), "retainedIndexes": retained, "keptDropped": [i for i in dropped if i in keep]}

    def memory_budget(self):
        """One image adds transient activations on top of the resident model. Refuse rather than risk memory pressure."""
        active = self.mx.get_active_memory() / 1e9
        total = physical_memory_gb()
        if total is None:
            raise WorkerError("memory-budget", "This Mac's memory size could not be read, so no image was processed.", 507)
        ceiling = total * 0.70
        if active + IMAGE_MEMORY_HEADROOM_GB > ceiling:
            raise WorkerError("memory-budget", f"Not enough free model memory for an image ({active:.1f} GB in use, {ceiling:.1f} GB ceiling); nothing was processed.", 507)
        return {"activeGb": round(active, 2), "ceilingGb": round(ceiling, 2), "headroomGb": IMAGE_MEMORY_HEADROOM_GB, "physicalGb": round(total, 1)}

    def generate(self, messages, max_tokens, cancelled, image=None, sampling=None, _abort=None, _apc=None, keep=()):
        sampling = sampling or {"temperature": DEFAULT_TEMPERATURE, "topP": DEFAULT_TOP_P}
        use_abort = self.prefill_abort if _abort is None else _abort
        apc = (self.apc if _apc is None else _apc) if image is None else None   # images never enter the prefix cache
        pil, facts = image if image is not None else (None, None)
        budget = self.memory_budget() if pil is not None else None
        prompt, count, packing = self.prompt(messages, max_tokens, facts["tokens"] if facts else 0, keep)
        # v6.8.6.5 Gate 4a (R64-06): what this worker actually sent, by request message index, and whether a pinned message
        # (the browser's summary) had to go. The browser maps indexes back to turn ids for the "what the model saw" record.
        context = {"type": "context", "promptTokens": count, "droppedMessages": packing["dropped"], "retainedIndexes": packing["retainedIndexes"], "keptDropped": packing["keptDropped"], "contextTokens": CONTEXT_TOKENS}
        if facts:
            context.update(modality="image", image={**facts, "memoryBudget": budget})
            reset = getattr(self.mx, "reset_peak_memory", None)
            if reset: reset()
        yield context
        filt = VisibleText()
        last = None
        begun, first_token = time.perf_counter(), None
        media = {"image": [pil]} if pil is not None else {}
        extra, decoding = {}, False
        if use_abort:
            extra["prompt_cache"] = CancelAwareCache(self.mlx_cache.make_prompt_cache(self.model.language_model, max_kv_size=CONTEXT_TOKENS), cancelled)
        if apc is not None and apc is not False:
            extra["apc_manager"] = apc
        self._arm_warm_abort(apc, cancelled if use_abort else None)
        try:
            for packet in self.stream(self.model, self.processor, prompt=prompt, max_tokens=max_tokens,
                                      temperature=sampling["temperature"], top_p=sampling["topP"], max_kv_size=CONTEXT_TOKENS,
                                      prefill_step_size=512, enable_thinking=False, skip_special_tokens=True, **media, **extra):
                if not decoding:
                    decoding = True
                    yield {"type": "phase", "phase": "decode"}   # internal: prefill is over (never forwarded to the browser)
                if cancelled.is_set():
                    break
                if first_token is None and packet.generation_tokens > 0:
                    first_token = time.perf_counter()
                last = packet
                text = filt.feed(packet.text, packet.finish_reason is not None)
                if text:
                    yield {"type": "text", "text": text}
        except PrefillCancelled:
            last = None   # cancelled at a prefill chunk boundary: nothing was generated
        finally:
            self._arm_warm_abort(apc, None)
            media.clear(); pil = image = None
            if facts: gc.collect()
        if last is not None:
            metrics = {"type": "metrics", "promptTokens": last.prompt_tokens, "outputTokens": last.generation_tokens,
                       "promptTokensPerSecond": last.prompt_tps, "outputTokensPerSecond": last.generation_tps,
                       "mlxPeakMemoryGb": last.peak_memory, "mlxActiveMemoryGb": self.mx.get_active_memory() / 1e9,
                       "firstGeneratedTokenMs": None if first_token is None else (first_token - begun) * 1000,
                       "promptProcessingMs": 1000 * last.prompt_tokens / last.prompt_tps if last.prompt_tps else None,
                       "cachedPromptTokens": int(getattr(last, "cached_tokens", 0) or 0),
                       "finishReason": last.finish_reason}
            if facts: metrics["imageDiscarded"] = True
            yield metrics
        self.mx.clear_cache()  # release temporary allocator cache, not the resident model weights

    def self_check(self):
        result = list(self.generate([{"role": "user", "content": "Hello."}], 1, threading.Event(), _abort=False, _apc=False))
        if not any(x["type"] == "metrics" and x.get("outputTokens", 0) >= 1 for x in result):
            raise WorkerError("self-check", "The loaded runtime did not produce a real token.", 424)

    def probe_features(self):
        """v6.8.6.3 Gate A: prove each latency/cancellation feature on THIS runtime before using it. A feature that fails
        its probe stays off and says why; the conversation path is then exactly the v6.8.6.2 one."""
        long_text = " ".join(f"Fact {i}: the probe value is {i * 7}." for i in range(160))   # about 1,300 tokens
        # 1. Prefill abort: a pre-set cancellation must stop before the first token; an unset one must not interfere.
        try:
            stop = threading.Event(); stop.set()
            t0 = time.perf_counter()
            stopped = list(self.generate([{"role": "user", "content": long_text}], 4, stop, _abort=True, _apc=False))
            ok_stop = not any(x["type"] in ("text", "metrics") for x in stopped)
            normal = list(self.generate([{"role": "user", "content": "Say OK."}], 2, threading.Event(), _abort=True, _apc=False))
            ok_run = any(x["type"] == "metrics" and x.get("outputTokens", 0) >= 1 for x in normal)
            self.prefill_abort = ok_stop and ok_run
            self.features["prefillAbort"] = {"enabled": self.prefill_abort, "probeMs": round((time.perf_counter() - t0) * 1000),
                                             "reason": "probe passed" if self.prefill_abort else ("a cancelled prefill still produced output" if not ok_stop else "generation failed with the cancel-aware cache")}
        except Exception as e:
            self.prefill_abort = False
            self.features["prefillAbort"] = {"enabled": False, "reason": f"probe error: {str(e)[:160]}"}
        # 2. Prefix cache (mlx-vlm APC, memory only, never on disk): its own layout self-check, then a warm hit on a
        #    second prompt that shares a long prefix with the first.
        try:
            from mlx_vlm import apc as mlx_apc
            check = mlx_apc.self_check_model_apc(self.model, log=False)
            if not check.ok:
                raise RuntimeError("layout self-check failed: " + "; ".join(str(u) for u in check.unsupported)[:160])
            s = getattr(self, "settings", None) or cache_settings()
            # v6.8.7.4 Gate 2: checkpoint spacing and count come from the launcher's configuration (defaults unchanged).
            manager = cancel_aware_manager(mlx_apc.APCManager)(num_blocks=2048, block_size=16, disk=None,
                                         overrides={"memory_max_gb": PREFIX_CACHE_MAX_GB, "checkpoint_entries": s["checkpointEntries"], "checkpoint_interval_tokens": s["checkpointIntervalTokens"]})
            t0 = time.perf_counter()
            base = [{"role": "system", "content": long_text}]
            list(self.generate(base + [{"role": "user", "content": "First question?"}], 2, threading.Event(), _abort=False, _apc=manager))
            warm = list(self.generate(base + [{"role": "user", "content": "A different second question?"}], 2, threading.Event(), _abort=False, _apc=manager))
            cached = max([x.get("cachedPromptTokens", 0) for x in warm if x["type"] == "metrics"] or [0])
            if cached < 256:
                raise RuntimeError(f"no warm reuse on the probe ({cached} cached tokens)")
            self.apc = manager
            self.features["prefixCache"] = {"enabled": True, "probeMs": round((time.perf_counter() - t0) * 1000), "probeCachedTokens": cached,
                                            "mode": getattr(check, "apc_mode", None), "memoryMaxGb": PREFIX_CACHE_MAX_GB, "reason": "probe passed (memory only)",
                                            "checkpointIntervalTokens": s["checkpointIntervalTokens"], "checkpointEntries": s["checkpointEntries"], "warmAbort": False}
        except Exception as e:
            self.apc = None
            self.features["prefixCache"] = {"enabled": False, "reason": f"{str(e)[:200]}"}
        # 3. (v6.8.7.4 Gate 2) A cancellation must also stop a request whose start came from the prefix cache: a pre-set
        #    cancellation on a warm request produces nothing, and the restored snapshot was the one wrapped.
        if self.apc is not None and self.prefill_abort:
            try:
                before, self.warm_abort = self.apc.wrapped, True
                stop = threading.Event(); stop.set()
                out = list(self.generate(base + [{"role": "user", "content": "A third question?"}], 2, stop, _abort=True, _apc=self.apc))
                self.warm_abort = not any(x["type"] in ("text", "metrics") for x in out) and self.apc.wrapped > before
                self.features["prefixCache"]["warmAbort"] = self.warm_abort
                if not self.warm_abort:
                    self.features["prefixCache"]["warmAbortReason"] = "a cancelled warm request still produced output" if self.apc.wrapped > before else "no warm hit to wrap"
            except Exception as e:
                self.warm_abort = False
                self.features["prefixCache"]["warmAbortReason"] = f"probe error: {str(e)[:120]}"

    def _arm_warm_abort(self, apc, event):
        if apc is not None and apc is not False and hasattr(apc, "cancel_event"):
            apc.cancel_event = event if getattr(self, "warm_abort", False) else None

    # ── v6.8.7.4 Gate 2: priming ──────────────────────────────────────────────────────────────────────────────────────
    def prime_supported(self):
        if self.apc is None:
            return False, "The prefix cache did not pass its probe on this Mac, so there is nothing to prime."
        if not self.prefill_abort:
            return False, "Prefill cancellation did not pass its probe, so a prime could hold up a real turn."
        return True, "prefix cache and prefill cancellation passed their probes"

    def prime_plan(self, messages):
        """The exact start every real request with these messages begins with, and the prompt that reads it.

        A real request is `self.template(processor, config, messages + [the new user turn], num_images=0, num_audios=0,
        enable_thinking=False)`, tokenized. The prime renders the same call twice with two different one-letter user
        turns; the renders differ only in that letter, so their common start is, by construction, what any real request
        with these messages begins with (whatever the template writes around a system message or a past reply). Its
        tokens are checked to be a prefix of a full render's tokens, then one guard letter is appended so mlx-vlm's last
        checkpoint (one token before the prompt's end) lands exactly on that start. If either check fails, the full
        render is read instead (`exact: false`): only the interval checkpoints inside the shared start can be reused."""
        render = lambda tail: self.template(self.processor, self.config, list(messages) + [{"role": "user", "content": tail}], num_images=0, num_audios=0, enable_thinking=False)
        enc = lambda s: list(self.tokenizer.encode(s))
        a, b = render(PRIME_TAILS[0]), render(PRIME_TAILS[1])
        shared = a[:shared_prefix(a, b)]
        ids_shared, ids_a = enc(shared), enc(a)
        prompt = shared + PRIME_GUARD
        ids_prompt = enc(prompt)
        exact = (len(ids_shared) > 0 and ids_a[:len(ids_shared)] == ids_shared
                 and ids_prompt[:len(ids_shared)] == ids_shared and len(ids_prompt) == len(ids_shared) + 1)
        if not exact:
            prompt, ids_prompt = a, ids_a
        boundary = len(ids_shared) if exact else shared_prefix(ids_a, enc(b))
        return {"prompt": prompt, "ids": ids_prompt, "boundaryTokens": boundary, "exact": exact, "promptTokens": len(ids_prompt)}

    def prime_resident(self, messages):
        """True when the prime's exact checkpoint is still held, False when it is not, None when that cannot be told."""
        try:
            plan = self.prime_plan(messages)
            if not plan["exact"]:
                return False
            want = tuple(plan["ids"][:plan["boundaryTokens"]])
            entries = getattr(self.apc, "_exact_cache", None)
            if entries is None:
                return None
            with self.apc.lock:
                return any(tuple(e.token_ids) == want for e in list(entries.values()))
        except Exception:
            return None

    def prime(self, messages, cancelled):
        """Read the start of the next real request into the prefix cache; generate one token and discard it (no text is
        ever produced or sent). Cancelled at the next (short) prefill chunk the moment a real turn arrives."""
        ok, why = self.prime_supported()
        if not ok:
            raise WorkerError("prime-unsupported", why, 409)
        plan = self.prime_plan(messages)
        if plan["promptTokens"] + MAX_OUTPUT_TOKENS > CONTEXT_TOKENS:
            raise WorkerError("context-limit", "The text to prime exceeds the context budget.")
        began, last = time.perf_counter(), None
        extra = {"apc_manager": self.apc, "prompt_cache": CancelAwareCache(self.mlx_cache.make_prompt_cache(self.model.language_model, max_kv_size=CONTEXT_TOKENS), cancelled)}
        self._arm_warm_abort(self.apc, cancelled)
        try:
            for packet in self.stream(self.model, self.processor, prompt=plan["prompt"], max_tokens=1, temperature=0.0, max_kv_size=CONTEXT_TOKENS,
                                      prefill_step_size=PRIME_PREFILL_STEP, enable_thinking=False, skip_special_tokens=True, **extra):
                last = packet   # the one generated token is discarded here
        except PrefillCancelled:
            last = None
        finally:
            self._arm_warm_abort(self.apc, None)
            self.mx.clear_cache()
        return {"cancelled": last is None, "promptTokens": int(last.prompt_tokens) if last is not None else plan["promptTokens"],
                "cachedPromptTokens": int(getattr(last, "cached_tokens", 0) or 0) if last is not None else 0,
                "boundaryTokens": plan["boundaryTokens"], "exactBoundary": plan["exact"], "ms": round((time.perf_counter() - began) * 1000)}

    def vision_check(self, cancelled):
        """The real loaded model on two synthetic images: a known answer and a blank-image hallucination control."""
        cases, peak = [], 0.0
        for case in vision_probe_images():
            began = time.perf_counter()
            img = case.pop("image")
            facts = {"source": "probe", "format": "synthetic", "bytes": 0, "sourceWidth": img.size[0], "sourceHeight": img.size[1],
                     "width": img.size[0], "height": img.size[1], "tokens": image_tokens(*img.size)}
            text = ""
            for packet in self.generate([{"role": "user", "content": case["question"]}], 24, cancelled, (img, facts)):
                if packet["type"] == "text": text += packet["text"]
                if packet["type"] == "metrics": peak = max(peak, packet.get("mlxPeakMemoryGb") or 0.0)
            img = None
            if cancelled.is_set():
                raise WorkerError("cancelled", "The vision check was cancelled.", 409)
            cases.append({"id": case["id"], "answer": text.strip()[:120], "passed": score_vision_probe(case, text),
                          "ms": round((time.perf_counter() - began) * 1000), "imageTokens": facts["tokens"]})
        return {"passed": all(c["passed"] for c in cases), "cases": cases, "mlxPeakMemoryGb": peak, "fixture": False}


def serve(token, model_path, port=0, runtime_factory=MlxRuntime):
    if not token:
        raise WorkerError("auth", "Missing per-spawn worker token.", 403)
    started = time.perf_counter()
    state = {"state": "starting", "protocol": PROTOCOL, "identity": None, "loadMs": None,
             "selfCheckMs": None, "activeRequestId": None, "requests": 0, "lastMetrics": None, "error": None,
             "image": {"protocol": IMAGE_PROTOCOL, "perRequest": 1, "formats": sorted(IMAGE_FORMATS), "sources": list(IMAGE_SOURCES),
                       "maxBytes": IMAGE_MAX_BYTES, "maxPixels": IMAGE_MAX_PIXELS},
             "visionCheck": None,
             # v6.8.6.3 Gate A (§3.1): what the active request is doing, so the launcher can tell a prefill that will stop
             # at its next chunk from a worker that is stuck; and which features passed their probes.
             "phase": None, "phaseStartedAt": None, "features": {},
             # v6.8.7.4 Gate 2: the prefix cache's settings this worker runs with, and what priming did (counts only).
             "cacheSettings": cache_settings(),
             "prime": {"supported": None, "reason": None, "inFlight": False, "runs": 0, "remembered": 0, "yielded": 0, "systemOnly": 0, "withHistory": 0, "last": None}}
    runtime = None
    inference_lock = threading.Lock()
    cancel = threading.Event()
    cancel_at = None
    prime_cancel = threading.Event()
    primed = {}   # content hash -> what that prime read (numbers only; never the text)

    def yield_prime():
        """A real turn always wins: stop a running prime at its next chunk and take the lock (bounded wait)."""
        if not state["prime"]["inFlight"]:
            return False
        prime_cancel.set()
        return inference_lock.acquire(timeout=PRIME_YIELD_WAIT_S)

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_args):
            pass  # no request content, auth headers or generated text in console logs

        def send_json(self, code, body):
            raw = json.dumps(body).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def auth(self):
            if self.headers.get("X-LocAI-Worker-Token") != token:
                self.send_json(403, {"error": {"code": "auth", "message": "Worker authentication refused."}})
                return False
            return True

        def do_GET(self):
            if not self.auth(): return
            if self.path != "/health":
                self.send_json(404, {"error": "unknown route"}); return
            peak = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
            self.send_json(200, {**state, "rssPeakMb": peak / (1024 * 1024 if sys.platform == "darwin" else 1024)})

        def do_POST(self):
            nonlocal cancel_at
            if not self.auth(): return
            try:
                size = int(self.headers.get("Content-Length", "-1"))
                if not 0 <= size <= IMAGE_MAX_BODY:
                    raise WorkerError("body-limit", "A bounded Content-Length is required.", 413)
                body = json.loads(self.rfile.read(size) or b"{}")
                if not isinstance(body, dict): raise WorkerError("body", "Object request required.")
                # Only a request carrying one image may exceed the text bound.
                if size > MAX_BODY and not (self.path == "/generate" and body.get("image") is not None):
                    raise WorkerError("body-limit", "A bounded Content-Length is required.", 413)
                if self.path == "/shutdown":
                    cancel.set(); prime_cancel.set(); self.send_json(200, {"ok": True})
                    threading.Thread(target=server.shutdown, daemon=True).start(); return
                if self.path == "/cancel":
                    matching = state["activeRequestId"] is not None and body.get("requestId") == state["activeRequestId"]
                    if matching:
                        cancel_at = time.perf_counter(); cancel.set()
                    self.send_json(200, {"ok": True, "matched": matching}); return
                if self.path == "/vision-check":
                    self.vision_check(); return
                if self.path == "/prime":
                    self.prime(body); return
                if self.path != "/generate":
                    self.send_json(404, {"error": "unknown route"}); return
                request_id, messages, maximum, image_spec, sampling, keep = validate_request(body)
                body = None
                if state["state"] != "ready": raise WorkerError("not-ready", "Model readiness has not been established.", 503)
                prepared = None
                if image_spec is not None:
                    if not (state["visionCheck"] or {}).get("passed"):
                        raise WorkerError("vision-not-ready", "Images are refused until this model passes its vision readiness check.", 409)
                    prepared = decode_image(image_spec)
                    image_spec = None
                if not inference_lock.acquire(blocking=False) and not yield_prime():
                    raise WorkerError("busy", "One generation at a time; no unbounded queue.", 409)
            except WorkerError as e:
                self.send_json(e.status, {"error": {"code": e.code, "message": str(e)}}); return
            except (ValueError, TypeError):
                self.send_json(400, {"error": {"code": "body", "message": "Invalid JSON request."}}); return
            cancel.clear(); cancel_at = None
            state["activeRequestId"] = request_id
            state["lastMetrics"] = None
            state["phase"], state["phaseStartedAt"] = "prefill", time.time() * 1000
            begun, first = time.perf_counter(), None
            shown = 0
            self.send_response(200); self.send_header("Content-Type", "application/x-ndjson"); self.send_header("Cache-Control", "no-store"); self.end_headers()
            def emit(packet):
                self.wfile.write((json.dumps({**packet, "requestId": request_id}) + "\n").encode()); self.wfile.flush()
            stream = None
            try:
                # The sampling this request actually runs with, echoed for the browser's receipt.
                emit({"type": "started", "identity": state["identity"], "sampling": {**sampling, "maxTokens": maximum}})
                stream = runtime.generate(messages, maximum, cancel, sampling=sampling, **({"image": prepared} if prepared is not None else {}), **({"keep": keep} if keep else {}))
                for packet in stream:
                    if packet["type"] == "phase":
                        state["phase"], state["phaseStartedAt"] = packet["phase"], time.time() * 1000
                        continue
                    if cancel.is_set(): break
                    if packet["type"] == "text":
                        shown += len(packet["text"])
                        if shown > 16000: raise WorkerError("output-size", "Generated text exceeded the bounded output size.")
                        if first is None: first = time.perf_counter()
                    if packet["type"] == "metrics": state["lastMetrics"] = packet
                    emit(packet)
                elapsed = (time.perf_counter() - begun) * 1000
                telemetry = {"completionMs": elapsed, "firstVisibleTextMs": None if first is None else (first - begun) * 1000,
                             "cancelLatencyMs": None if cancel_at is None else (time.perf_counter() - cancel_at) * 1000}
                state["lastMetrics"] = {**(state["lastMetrics"] or {}), **telemetry}
                if not cancel.is_set() and shown == 0: raise WorkerError("empty-response", "The model produced no safe conversational text.")
                emit({"type": "cancelled" if cancel.is_set() else "completed", "metrics": state["lastMetrics"]})
                state["requests"] += 1
            except (BrokenPipeError, ConnectionResetError):
                cancel.set()
            except Exception as e:
                try: emit({"type": "error", "code": getattr(e, "code", "inference"), "message": str(e)[:300]})
                except (BrokenPipeError, ConnectionResetError): pass
            finally:
                if prepared is not None and stream is not None:
                    stream.close()   # a cancelled image turn releases its image now, not at garbage collection
                prepared = stream = None   # the decoded image is discarded with this request
                state["activeRequestId"] = None
                state["phase"] = state["phaseStartedAt"] = None
                inference_lock.release()

        def vision_check(self):
            """Run the model's vision readiness check (synthetic images only) and remember the result for this process."""
            if state["state"] != "ready":
                self.send_json(503, {"error": {"code": "not-ready", "message": "Model readiness has not been established."}}); return
            if not hasattr(runtime, "vision_check"):
                self.send_json(501, {"error": {"code": "vision-unsupported", "message": "This runtime has no image path."}}); return
            if not inference_lock.acquire(blocking=False):
                self.send_json(409, {"error": {"code": "busy", "message": "One generation at a time; no unbounded queue."}}); return
            cancel.clear()
            began = time.perf_counter()
            try:
                result = runtime.vision_check(cancel)
            except Exception as e:
                result = {"passed": False, "cases": [], "error": {"code": getattr(e, "code", "vision-check"), "message": str(e)[:300]}}
            finally:
                inference_lock.release()
            state["visionCheck"] = {**result, "at": time.time() * 1000, "ms": round((time.perf_counter() - began) * 1000)}
            self.send_json(200, state["visionCheck"])

        def prime(self, body):
            """v6.8.7.4 Gate 2: read the start of the next turn into the prefix cache while idle. Never while a turn is
            answered; a turn that arrives meanwhile stops it (yield_prime). Answers numbers only, never text."""
            p = state["prime"]
            refuse = lambda status, code, message: self.send_json(status, {"ok": False, "error": {"code": code, "message": message}})
            if state["state"] != "ready":
                return refuse(503, "not-ready", "Model readiness has not been established.")
            if not hasattr(runtime, "prime"):
                return refuse(501, "prime-unsupported", "This runtime cannot prime.")
            supported, why = runtime.prime_supported() if hasattr(runtime, "prime_supported") else (True, "")
            if not supported:
                return refuse(409, "prime-unsupported", why)
            try:
                messages = validate_prime(body, state["cacheSettings"]["primeHistory"])
            except WorkerError as e:
                return refuse(e.status, e.code, str(e))
            if state["activeRequestId"] is not None:
                return refuse(409, "busy-generating", "A reply is being written; nothing was primed.")
            key = hashlib.sha256(json.dumps(messages, sort_keys=True).encode()).hexdigest()
            seen = primed.get(key)
            if seen is not None:
                resident = runtime.prime_resident(messages) if hasattr(runtime, "prime_resident") else None
                if resident is True or (resident is None and seen["requests"] == state["requests"]):
                    p["remembered"] += 1
                    return self.send_json(200, {"ok": True, "remembered": True, "promptTokens": seen["promptTokens"], "cachedPromptTokens": seen["cachedPromptTokens"],
                                                "boundaryTokens": seen["boundaryTokens"], "exactBoundary": seen["exactBoundary"], "ms": 0})
            if not inference_lock.acquire(blocking=False):
                return refuse(409, "busy", "Qwen is busy; nothing was primed.")
            prime_cancel.clear()
            p["inFlight"] = True
            state["phase"], state["phaseStartedAt"] = "prime", time.time() * 1000
            try:
                result = runtime.prime(messages, prime_cancel)
            except WorkerError as e:
                return refuse(e.status, e.code, str(e))
            except Exception as e:
                return refuse(500, "prime-failed", str(e)[:300])
            finally:
                p["inFlight"] = False
                state["phase"] = state["phaseStartedAt"] = None
                inference_lock.release()
            if result.get("cancelled"):
                p["yielded"] += 1
                return refuse(409, "prime-yielded", "A real turn arrived; the prime stopped and nothing was kept.")
            numbers = {k: result[k] for k in ("promptTokens", "cachedPromptTokens", "boundaryTokens", "exactBoundary", "ms")}
            primed[key] = {**numbers, "requests": state["requests"]}
            while len(primed) > PRIME_REMEMBER:
                primed.pop(next(iter(primed)))
            p["runs"] += 1
            p["withHistory" if len(messages) > 1 else "systemOnly"] += 1
            p["last"] = {**numbers, "at": time.time() * 1000, "messages": len(messages)}
            self.send_json(200, {"ok": True, "remembered": False, **numbers})

    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    server.daemon_threads = True
    print(json.dumps({"protocol": PROTOCOL, "port": server.server_address[1]}), flush=True)
    def load():
        nonlocal runtime
        try:
            runtime = runtime_factory(model_path)
            state["loadMs"] = (time.perf_counter() - started) * 1000
            check = time.perf_counter(); runtime.self_check()
            probe = getattr(runtime, "probe_features", None)
            if probe: probe()
            supported = runtime.prime_supported() if hasattr(runtime, "prime_supported") else (hasattr(runtime, "prime"), "")
            state["prime"].update(supported=bool(supported[0]), reason=str(supported[1])[:200])
            state.update(state="ready", identity=runtime.identity, selfCheckMs=(time.perf_counter() - check) * 1000,
                         features=dict(getattr(runtime, "features", {}) or {}))
        except Exception as e:
            state.update(state="failed", error={"code": getattr(e, "code", "runtime-unavailable"), "message": str(e)[:300]})
    threading.Thread(target=load, daemon=True).start()
    def terminate(_sig, _frame):
        cancel.set()
        threading.Thread(target=server.shutdown, daemon=True).start()
    signal.signal(signal.SIGTERM, terminate); signal.signal(signal.SIGINT, terminate)
    try: server.serve_forever(poll_interval=0.1)
    finally: server.server_close()


if __name__ == "__main__":
    serve(os.environ.get("LOCAI_WORKER_TOKEN", ""), os.environ.get("LOCAI_QWEN_MODEL_PATH", ""), int(os.environ.get("LOCAI_WORKER_PORT", "0")))
