#!/usr/bin/env python3
"""Owned MLX-VLM worker (the runtime and version of its profile, scripts/local-models.json). Local paths only; never downloads weights.

Text conversation, plus (v6.8.5.1) at most one still image per request. The image
arrives inside the request as validated bytes from the launcher's single-use
capture slot, never as a path or URL, and is decoded here into an in-memory PIL
image: mlx-vlm opens path strings and fetches http(s) strings, so a string is
never passed to it. The launcher owns lifecycle/token/port. No shell, provider
credentials or filesystem browsing are exposed. (v6.8.8.9) A request may offer
tools: the model sees them and her calls come back as `tool` frames; the worker
runs none of them, LocAI's page does, through its own checks. Tests inject an
explicit fixture Runtime into serve(); the executable production entry point
always constructs MlxRuntime.
"""
from __future__ import annotations

import base64
from collections import OrderedDict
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
MAX_BODY = 256 * 1024
# v6.8.8.9 s1 Gate A: the model is a profile of scripts/local-models.json (the one file the worker, the launcher's service
# and the page read), chosen by LOCAI_LOCAL_MODEL (the launcher passes it) or the file's default. MODEL, CONTEXT_TOKENS,
# MAX_OUTPUT_TOKENS, THINKING and the sampling defaults are that profile's; no model's name or shape is written here.
PROFILES_PATH = Path(__file__).with_name("local-models.json")


def load_profiles(path=PROFILES_PATH):
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    return data["default"], {p["key"]: p for p in data["profiles"]}


def load_ceilings(path=PROFILES_PATH):
    """v6.8.8.9 s4 (Gate G1): LocAI's own ceilings for a profile that leaves its context or output limit empty."""
    c = json.loads(Path(path).read_text(encoding="utf-8")).get("ceilings") or {}
    return int(c.get("contextTokens", 16384)), int(c.get("maxOutputTokens", 768))


def stated_context(profile, model_path=None):
    """v6.8.8.9 s4 (Gate G1): the context the profile states, else what the model's own config.json states
    (text_config.max_position_embeddings or max_position_embeddings), within LocAI's ceiling. Never assumed."""
    ceiling, _ = load_ceilings()
    if profile.get("contextTokens") is not None:
        return int(profile["contextTokens"])
    try:
        c = json.loads((Path(model_path or profile["modelFolder"]).expanduser() / "config.json").read_text(encoding="utf-8"))
        stated = config_value(c, "text_config.max_position_embeddings") or config_value(c, "max_position_embeddings")
        return min(int(stated), ceiling) if stated else ceiling
    except (OSError, ValueError, TypeError):
        return ceiling


DEFAULT_PROFILE_KEY, PROFILES = load_profiles()
PROFILE_KEY = os.environ.get("LOCAI_LOCAL_MODEL") or DEFAULT_PROFILE_KEY
PROFILE = PROFILES.get(PROFILE_KEY)          # None: an unknown key; the runtime refuses to load and names it
_P = PROFILE or PROFILES[DEFAULT_PROFILE_KEY]
MODEL = _P["id"]
CONTEXT_TOKENS = 0   # set below, once config_value is defined (stated_context)
MAX_OUTPUT_TOKENS = int(_P["maxOutputTokens"]) if _P.get("maxOutputTokens") is not None else load_ceilings()[1]
THINKING = bool(_P["thinking"])
def prefix_cache_ceiling(profile, env=os.environ):
    """v6.8.8.9 s5 (0.6): the prefix cache's ceiling in GiB, the unit mlx-vlm 0.7.8 reads `memory_max_gb` in (it multiplies by
    2^30, and `_make_room` evicts oldest-first, the kept stable start last, to stay under it). From the profile
    (`prefixCacheMaxGiB`), 0.25 to 4. v6.8.8.9 s6 (0.6): never lowered on a memory reading (the launcher's override is gone)."""
    try:
        v = float((profile or {}).get("prefixCacheMaxGiB") or 1.0)
    except (TypeError, ValueError):
        v = 1.0
    return min(4.0, max(0.25, v))
PREFIX_CACHE_MAX_GB = prefix_cache_ceiling(_P)   # GiB (see prefix_cache_ceiling); the name is kept for its readers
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
# v6.8.8.9 s4 (Gate A2): a turn that arrives while the stable start (the pinned read: the system message and her tools, the
# very prefix that turn begins with) is being read waits for that read to finish instead of cancelling it and reading it
# again from nothing; bounded, after which it stops the read as before.
PIN_WAIT_S = 30.0
PRIME_REMEMBER = 8            # primes remembered (by content hash) so the same content is not read twice
# v6.8.5.2 — owner-adjustable sampling (TAI model card), validated here whatever the caller sends. Defaults unchanged.
DEFAULT_TEMPERATURE, DEFAULT_TOP_P = float(_P["sampling"]["temperature"]), float(_P["sampling"]["topP"])
TEMPERATURE_RANGE, TOP_P_RANGE = (0.0, 1.2), (0.5, 1.0)
# v6.8.8.9 s6 (0b.2): top-k, from the profile (None: none is sent to the runtime) or the request; 1 to 200.
DEFAULT_TOP_K = _P["sampling"].get("topK")
TOP_K_RANGE = (1, 200)

# v6.8.5.1 — one still image. Bounds are checked before decoding, while decoding and after.
IMAGE_FORMATS = {"jpeg": (b"\xff\xd8\xff", "JPEG"), "png": (b"\x89PNG\r\n\x1a\n", "PNG")}
IMAGE_SOURCES = ("camera", "screen", "given")  # v6.8.8.2 R2: a picture Ty gave her
IMAGE_MAX_BYTES = 6 * 1024 * 1024
# v6.8.8.9 s7 (A2): one clip on the current turn: a WAV of 16 kHz mono 16-bit PCM, at most 30 s. Measured only in this session:
# nothing in a conversation sends one.
AUDIO_RATE, AUDIO_MAX_SECONDS = 16000, 30
AUDIO_MAX_BYTES = 44 + AUDIO_RATE * 2 * AUDIO_MAX_SECONDS + 1024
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
# v6.8.8.9 s1 Gate B: her tools. A request may offer tools in OpenAI's function form; the runtime's parser for this model's
# template (mlx_vlm.tools) reads her calls out of the stream, and each goes to the page as one `tool` frame.
TOOLS_MAX = 26                 # tools one request may offer (as the private cloud's service: locai-pcc-service.mjs MAX_TOOLS)
TOOLS_MAX_CHARS = 32000        # their JSON together
TOOL_SPAN_MAX = 8000           # characters of one call's hidden text kept for the parser
TOOL_ARGS_MAX = 4000           # characters of one call's arguments (a JSON string), as the page reads them
TOOL_CALLS_PER_MESSAGE = 8     # calls one earlier assistant message may carry
TOOL_NAME = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
TOOL_CALL_ID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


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


def profile_named(profile):
    return f"the {profile['label']} profile ({profile['key']}, scripts/local-models.json)"


def config_value(config, dotted):
    """A config.json value by dotted path; each key may also be written with the `_config` suffix (quantization_config)."""
    node = config
    for part in dotted.split("."):
        if not isinstance(node, dict):
            return None
        node = node[part] if part in node else node.get(part + "_config")
    return node


CONTEXT_TOKENS = stated_context(_P, os.environ.get("LOCAI_QWEN_MODEL_PATH"))   # v6.8.8.9 s4 (G1)


def validate_config(path, profile=None):
    """The model folder's config.json against the profile: every value the profile lists must match. Returns the folder,
    the config and the SHA-256 of config.json's bytes (the identity's config hash, as before)."""
    profile = profile or PROFILE
    if profile is None:
        raise WorkerError("profile-unknown", f"No local model profile named {PROFILE_KEY!r} in scripts/local-models.json; nothing was loaded.", 424)
    p = Path(path).expanduser()
    if not p.is_dir():
        raise WorkerError("model-missing", "Configured local model directory is missing; nothing was downloaded.", 424)
    try:
        raw = (p / "config.json").read_bytes()
        c = json.loads(raw)
    except (OSError, ValueError) as e:
        raise WorkerError("model-config", "The selected model has no readable config.json.", 424) from e
    for key, want in profile["config"].items():
        got = config_value(c, key)
        if got != want:
            raise WorkerError("model-incompatible", f"The model folder does not match {profile_named(profile)}: {key} is {got!r}, the profile needs {want!r}.", 424)
    return p.resolve(), c, hashlib.sha256(raw).hexdigest()


def profile_identity(profile, config_hash):
    """What the worker says it runs: the profile's id, runtime, version and context, and the config hash of the folder."""
    return {"id": profile["id"], "runtime": profile["runtime"], "runtimeVersion": profile["runtimeVersion"], "configSha256": config_hash,
            "contextTokens": CONTEXT_TOKENS if profile is _P else stated_context(profile), "fixture": False, "profile": profile["key"]}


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


# v6.8.8.10 s1 (0.4). Cause (read in the code, 12-20): every profile's picture was budgeted by Qwen3-VL's 32 x 32 arithmetic
# (up to about 980 tokens), while Gemma's vision tower gives each picture a fixed number of soft tokens, which its own
# config.json states. A profile whose model states a fixed count (Gemma: `vision_soft_tokens_per_image`, or the older
# `mm_tokens_per_image`) is budgeted by it; a profile that states none (Qwen) keeps Qwen's exact arithmetic.
FIXED_IMAGE_TOKEN_KEYS = ("vision_soft_tokens_per_image", "mm_tokens_per_image", "text_config.vision_soft_tokens_per_image")


def stated_image_tokens(profile, model_path=None):
    """The fixed soft tokens per picture the model's config.json states (Gemma), or None (Qwen: computed per picture)."""
    if profile.get("config", {}).get("model_type") == "qwen3_5":
        return None
    try:
        c = json.loads((Path(model_path or profile["modelFolder"]).expanduser() / "config.json").read_text(encoding="utf-8"))
    except (OSError, ValueError, TypeError):
        return None
    for key in FIXED_IMAGE_TOKEN_KEYS:
        v = config_value(c, key)
        if isinstance(v, int) and not isinstance(v, bool) and 1 <= v <= 4096:
            return v
    return None


# v6.9.1 s1 (0.3): a profile names its own picture arithmetic (`imageTokens`, scripts/local-models.json), so a Gemma folder
# whose config states no count is budgeted at Gemma's own limit (mlx-vlm 0.7.8's Gemma 4 processor: at most 280 soft tokens a
# picture, whatever its size), never by Qwen3-VL's 32 x 32. "qwen3-vl" is that arithmetic, below.
def profile_image_tokens(profile, model_path=None):
    """The most soft tokens one picture costs this profile's model (its config's own number first), or None for Qwen3-VL's arithmetic."""
    stated = stated_image_tokens(profile, model_path)
    own = profile.get("imageTokens")
    return stated if stated is not None else own if isinstance(own, int) and not isinstance(own, bool) and own > 0 else None


FIXED_IMAGE_TOKENS = profile_image_tokens(_P, os.environ.get("LOCAI_QWEN_MODEL_PATH"))


def image_tokens(width, height, fixed=None):
    """Language-model tokens one image costs: the model's own fixed count when its config states one (0.4); else the
    Qwen3-VL processor's own resize arithmetic (multiples of 32 px, one token per 32 x 32), with this worker's pixel
    ceiling and the larger known pixel floor, so small images are not under-budgeted."""
    fixed = FIXED_IMAGE_TOKENS if fixed is None else fixed
    if fixed:
        return int(fixed)
    f = IMAGE_TOKEN_SIDE
    h, w = max(f, round(height / f) * f), max(f, round(width / f) * f)
    if h * w > IMAGE_MAX_PIXELS:
        beta = math.sqrt(height * width / IMAGE_MAX_PIXELS)
        h, w = max(f, math.floor(height / beta / f) * f), max(f, math.floor(width / beta / f) * f)
    elif h * w < IMAGE_MIN_PROCESSOR_PIXELS:
        beta = math.sqrt(IMAGE_MIN_PROCESSOR_PIXELS / (height * width))
        h, w = math.ceil(height * beta / f) * f, math.ceil(width * beta / f) * f
    return (h // f) * (w // f)


def validate_audio(raw):
    """v6.8.8.9 s7 (A2): `{"format": "wav", "data": <base64>}` or None. Returns (bytes, seconds) of a 16 kHz mono 16-bit PCM
    WAV of at most AUDIO_MAX_SECONDS, else WorkerError. Codes only in the error."""
    if raw is None:
        return None
    if not isinstance(raw, dict) or raw.get("format") != "wav" or not isinstance(raw.get("data"), str):
        raise WorkerError("audio-invalid", "A clip is {format: 'wav', data: base64}.", 422)
    if len(raw["data"]) > (AUDIO_MAX_BYTES * 4) // 3 + 8:
        raise WorkerError("audio-too-long", f"A clip is at most {AUDIO_MAX_SECONDS} s.", 422)
    try:
        data = base64.b64decode(raw["data"], validate=True)
    except (binascii.Error, ValueError):
        raise WorkerError("audio-invalid", "The clip is not base64.", 422)
    import wave
    try:
        with wave.open(io.BytesIO(data), "rb") as w:
            rate, channels, width, frames = w.getframerate(), w.getnchannels(), w.getsampwidth(), w.getnframes()
    except (wave.Error, EOFError):
        raise WorkerError("audio-invalid", "The clip is not a WAV file.", 422)
    if rate != AUDIO_RATE or channels != 1 or width != 2:
        raise WorkerError("audio-invalid", "A clip is 16 kHz mono 16-bit PCM.", 422)
    seconds = frames / float(rate)
    if seconds <= 0 or seconds > AUDIO_MAX_SECONDS:
        raise WorkerError("audio-too-long" if seconds > 0 else "audio-invalid", f"A clip is more than 0 and at most {AUDIO_MAX_SECONDS} s.", 422)
    return data, round(seconds, 2)


def made_up_clip(seconds=1.0):
    """A made-up clip for the load's proof: a quiet 440 Hz tone, 16 kHz mono 16-bit (no voice, nothing of his)."""
    import wave
    n = int(AUDIO_RATE * seconds)
    frames = b"".join(int(3000 * math.sin(2 * math.pi * 440 * i / AUDIO_RATE)).to_bytes(2, "little", signed=True) for i in range(n))
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(AUDIO_RATE); w.writeframes(frames)
    return buf.getvalue(), seconds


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


def validate_tools(raw):
    """v6.8.8.9 s1 Gate B (B1): the tools a request offers, or None when it offers none. At most 24, each
    {"type": "function", "function": {"name", "description"?, "parameters"?}}, 32,000 characters together, names unique."""
    if raw is None:
        return None
    if not isinstance(raw, list) or not (1 <= len(raw) <= TOOLS_MAX):
        raise WorkerError("tools", f"Offer 1–{TOOLS_MAX} tools, or none.")
    if len(json.dumps(raw, ensure_ascii=False)) > TOOLS_MAX_CHARS:
        raise WorkerError("tools", f"The tools together are bounded to {TOOLS_MAX_CHARS} characters.", 413)
    names = set()
    for t in raw:
        f = t.get("function") if isinstance(t, dict) else None
        if not isinstance(t, dict) or set(t) != {"type", "function"} or t["type"] != "function" or not isinstance(f, dict):
            raise WorkerError("tools", "A tool is {type: \"function\", function: {name, description, parameters}}.")
        if not set(f) <= {"name", "description", "parameters"} or not isinstance(f.get("name"), str) or not TOOL_NAME.match(f["name"]):
            raise WorkerError("tools", "A tool's function has a bounded name and, at most, a description and parameters.")
        if ("description" in f and not isinstance(f["description"], str)) or ("parameters" in f and not isinstance(f["parameters"], dict)):
            raise WorkerError("tools", "A tool's description is text and its parameters an object.")
        if f["name"] in names:
            raise WorkerError("tools", "Each tool is offered once.")
        names.add(f["name"])
    return raw


def tool_names(tools):
    return {t["function"]["name"] for t in tools or ()}


def tool_actions(tools):
    """v6.9.1 s1 (0.3, A1): each action an offered tool names in its `action` list, to that tool, when only one tool has it."""
    found, twice = {}, set()
    for t in tools or ():
        f = t["function"]
        spec = ((f.get("parameters") or {}).get("properties") or {}).get("action") or {}
        for a in spec.get("enum") or ():
            if isinstance(a, str):
                (twice.add(a) if a in found else found.__setitem__(a, f["name"]))
    return {a: n for a, n in found.items() if a not in twice and a != "read"}   # "read" alone does not say what (turn/spine.ts TOOL_OF_ACTION)


def check_tool_message(i, m):
    """With tools offered (B1), a message may also be an assistant message that made tool calls or a tool's result: the
    shapes of DeepMessage (src/utils/tai/turn/deepHistory.ts)."""
    if set(m) == {"role", "content", "tool_calls"} and m["role"] == "assistant":
        calls = m["tool_calls"]
        if not isinstance(m["content"], str) or len(m["content"]) > 64000:
            raise WorkerError("messages", "An assistant message's text is bounded.")
        if not isinstance(calls, list) or not (1 <= len(calls) <= TOOL_CALLS_PER_MESSAGE):
            raise WorkerError("messages", f"An assistant message carries 1–{TOOL_CALLS_PER_MESSAGE} tool calls.")
        for c in calls:
            f = c.get("function") if isinstance(c, dict) else None
            if (not isinstance(c, dict) or set(c) != {"id", "type", "function"} or c["type"] != "function" or not isinstance(c["id"], str)
                    or not TOOL_CALL_ID.match(c["id"]) or not isinstance(f, dict) or set(f) != {"name", "arguments"}
                    or not isinstance(f["name"], str) or not TOOL_NAME.match(f["name"]) or not isinstance(f["arguments"], str) or len(f["arguments"]) > TOOL_ARGS_MAX):
                raise WorkerError("messages", "A tool call is {id, type: \"function\", function: {name, arguments}}, bounded.")
        return
    if set(m) == {"role", "content", "tool_call_id"} and m["role"] == "tool":
        if not isinstance(m["tool_call_id"], str) or not TOOL_CALL_ID.match(m["tool_call_id"]):
            raise WorkerError("messages", "A tool result names its call.")
        if not isinstance(m["content"], str) or not (1 <= len(m["content"]) <= 64000):
            raise WorkerError("messages", "A tool result is nonempty, bounded text.")
        return
    raise WorkerError("messages", "Only role and text content, a tool call or a tool result are allowed.")


def check_messages(messages, tools=False):
    """`tools`: the request offers tools (B1); then a message may also be a tool call or a tool result. A request with no
    tools is checked exactly as before."""
    if not isinstance(messages, list) or not (1 <= len(messages) <= 64):
        raise WorkerError("messages", "Supply 1–64 text messages.")
    for i, m in enumerate(messages):
        if tools and isinstance(m, dict) and ("tool_calls" in m or "tool_call_id" in m):
            if i == 0:
                raise WorkerError("messages", "Only one leading system instruction is allowed.")
            check_tool_message(i, m)
            continue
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
    check_messages(messages, validate_tools(body.get("tools")) is not None)
    if messages[0]["role"] != "system":
        raise WorkerError("prime-messages", "A prime starts with the system message.")
    if len(messages) > 1:
        if not allow_history:
            raise WorkerError("prime-history-off", "Priming the conversation so far is turned off on this worker.", 409)
        # v6.8.8.10 s1 (0.3). Cause (Ty's 12-20 records: prime-messages after a tool turn): a turn whose last step was a
        # tool's result is the next turn's start as sent (her call, then its result), so a prime may end on it too.
        if len(messages) > 63 or messages[-1]["role"] not in ("assistant", "tool"):
            raise WorkerError("prime-messages", "A primed conversation ends with TAI's reply or a tool's result.")
    return messages


def validate_request(body):
    request_id = body.get("requestId")
    messages = body.get("messages")
    n = body.get("maxTokens", 512)
    tools = validate_tools(body.get("tools"))
    if not isinstance(request_id, str) or not (1 <= len(request_id) <= 100) or not all(x.isalnum() or x in "-_:" for x in request_id):
        raise WorkerError("request-id", "A bounded request identity is required.")
    check_messages(messages, tools is not None)
    if messages[-1]["role"] != "user":
        raise WorkerError("messages", "A conversation request must end with the current user turn.")
    if not isinstance(n, int) or isinstance(n, bool) or not (1 <= n <= MAX_OUTPUT_TOKENS):
        raise WorkerError("output-limit", f"Output is bounded to 1–{MAX_OUTPUT_TOKENS} tokens.")
    return request_id, messages, n, validate_image(body.get("image")), validate_sampling(body), validate_keep(body.get("keep"), len(messages)), tools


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
            raise WorkerError("context-limit", f"The current turn and mandatory instructions exceed the {CONTEXT_TOKENS}-token context budget; shorten the request.")
        unkept = [p for p in movable if idx[p] not in keep]
        p = (unkept or movable)[0]
        dropped.append(idx.pop(p))
        # Preserve complete oldest turn groups; never silently slice the current turn.
        while p < len(idx) - 1 and messages[idx[p]]["role"] in ("assistant", "tool") and idx[p] not in keep:
            dropped.append(idx.pop(p))


def validate_sampling(body):
    """Temperature and top-P for this request only; absent means the unchanged defaults. Never clamped: refused."""
    def number(key, default, bounds):
        v = body.get(key, default)
        if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) or not (bounds[0] <= v <= bounds[1]):
            raise WorkerError("sampling", f"{key} must be a number from {bounds[0]} to {bounds[1]}.")
        return float(v)
    out = {"temperature": number("temperature", DEFAULT_TEMPERATURE, TEMPERATURE_RANGE), "topP": number("topP", DEFAULT_TOP_P, TOP_P_RANGE)}
    # v6.8.8.9 s6 (0b.2): top-k only when the request or the profile sets one; with none the sampling is exactly as before.
    k = body.get("topK", DEFAULT_TOP_K)
    if k is not None:
        if isinstance(k, bool) or not isinstance(k, int) or not (TOP_K_RANGE[0] <= k <= TOP_K_RANGE[1]):
            raise WorkerError("sampling", f"topK must be a whole number from {TOP_K_RANGE[0]} to {TOP_K_RANGE[1]}.")
        out["topK"] = int(k)
    return out


def top_k_kwargs(sampling):
    """v6.8.8.9 s6 (0b.2): the runtime's top_k, only when set (none set: the call is byte for byte as before)."""
    k = (sampling or {}).get("topK")
    return {"top_k": k} if isinstance(k, int) and not isinstance(k, bool) else {}


# v6.8.8.9 s10 (Z5): her thinking's own marks. Cause (his conversation tai-mxulvgcu-mxxm51): Gemma 4 writes its thinking as
# `<|channel>thought … <channel|>`, even with thinking off; VisibleText dropped the two marks as control tokens and kept what
# lay between, so her reply began "thought" and 512 tokens of it were spoken. A model whose tokenizer has both marks has the
# span between them hidden like `<think>` (thought_marks); a model without them is byte for byte as before.
THOUGHT_MARKS = ("<|channel>", "<channel|>")
# v6.8.8.10 s1 (A3, Ty 12-19: "thinking visible in the transcript, never spoken"): what was hidden as her thinking is sent as
# its own `thought` frames, at most this many characters a reply, and never inside a `text` frame (the page's
# src/utils/tai/sessionProtocol.ts THOUGHT_MAX_CHARS is the same number).
THOUGHT_MAX_CHARS = 4000


def thought_marks(tokenizer, specials=()):
    """Z5: THOUGHT_MARKS when the loaded tokenizer has both marks (as special tokens or in its vocabulary), else None."""
    have = set(specials or ())
    if not all(m in have for m in THOUGHT_MARKS):
        try:
            vocab = tokenizer.get_vocab() or {}
        except Exception:
            vocab = {}
        have |= {m for m in THOUGHT_MARKS if m in vocab}
    return THOUGHT_MARKS if all(m in have for m in THOUGHT_MARKS) else None


def thought_spoken(raw, visible, marks, specials=()):
    """Z5, the probe's measure only (`rawMarks`): how many characters of her visible text came from inside a thought span,
    read from the raw stream, independently of VisibleText. The text outside the spans is the raw text less every span (from
    its open mark to its close mark, or to the end when never closed) and less the model's special tokens. Every filter only
    deletes, so a visible text that is, in order, a subsequence of that outside text used no thought at all: 0. Otherwise the
    visible characters not matched against the outside text (difflib's matching blocks), at least 1."""
    if not visible:
        return 0
    o, c = marks
    parts, i = [], 0
    while True:
        a = raw.find(o, i)
        if a < 0:
            parts.append(raw[i:])
            break
        parts.append(raw[i:a])
        b = raw.find(c, a + len(o))
        if b < 0:
            break
        i = b + len(c)
    outside = "".join(parts)
    for t in sorted(set(specials or ()) | set(marks), key=len, reverse=True):
        if t:
            outside = outside.replace(t, "")
    j = 0
    for ch in visible:
        j = outside.find(ch, j)
        if j < 0:
            break
        j += 1
    else:
        return 0
    import difflib
    matched = sum(b.size for b in difflib.SequenceMatcher(None, outside, visible, autojunk=False).get_matching_blocks())
    return max(1, len(visible) - matched)


class VisibleText:
    """Suppress split thinking/tool/control markup before display or speech.

    v6.8.8.9 s1 Gate B (B4, B5): with `tool` = the loaded parser's (tool_call_start, tool_call_end), whatever lies between
    them is hidden from her voice and kept (up to TOOL_SPAN_MAX characters) for the parser: `take_spans()` returns each
    span once it closes, or at the reply's end. A parser whose call ends at a newline has an empty end marker; its span
    ends at the next newline. `drop`: the model's special tokens, kept in the stream when tools are offered (so a marker
    that is a special token reaches the parser), never spoken. With neither, the filter is exactly the one before.

    v6.8.8.9 s10 (Z5): `thought` = the model's thinking marks (THOUGHT_MARKS) when its tokenizer has them: the span between
    them is hidden like `<think>`, kept for nothing; a span never closed is hidden to the reply's end. Counted for the metrics
    frame (thought_metrics: spans opened, characters hidden in them, spans never closed). With `thought`, a special token that
    does not begin with "<" is found and dropped too (the raw stream keeps every special token on that model's no-tools path).
    Without `thought` nothing here changes."""
    LEGACY_CONTROLS = ("<think>", "</think>", "<tool_call>", "</tool_call>", "<function", "</function", "<parameter", "</parameter", "<|")

    def __init__(self, tool=None, drop=(), thought=None):
        self.pending = ""
        self.hidden = []            # open spans, innermost last: (end marker or None for "to the end", kept text or None)
        self.spans = []             # closed tool spans not yet taken: (text, complete, overflowed)
        self.tool = tool
        self.opens = {"<think>": "</think>", "<tool_call>": "</tool_call>"}   # hidden as before, whatever the parser
        if tool is not None:
            self.opens[tool[0]] = tool[1] or "\n"
        self.thought = tuple(thought) if thought else None
        if self.thought is not None:
            self.opens[self.thought[0]] = self.thought[1]
        self.closers = set(self.opens.values()) | {"</tool_call>"}
        self.drop = tuple(sorted({d for d in drop if d and d not in self.opens and d not in self.closers}, key=len, reverse=True))
        markers = tuple(self.opens) + self.drop + ((self.thought[1],) if self.thought is not None else ())
        self.controls = self.LEGACY_CONTROLS + markers
        self.scan = tuple(d for d in self.drop if not d.startswith("<")) if self.thought is not None else ()
        self.thought_spans = self.thought_hidden = self.thought_unclosed = 0
        self.thought_text, self.thought_kept, self.thought_head = "", 0, None   # v6.8.8.10 s1 (A3): her thinking, kept for the transcript (bounded)

    def take_thought(self):
        """A3: the thinking kept since the last take (text inside `<think>` or the model's thought marks), at most
        THOUGHT_MAX_CHARS for the whole reply. Never part of what feed() returns: it is shown, never spoken."""
        out, self.thought_text = self.thought_text, ""
        return out

    def thought_metrics(self):
        """Z5: None without thinking marks; else spans opened, characters hidden inside them, and spans never closed."""
        if self.thought is None:
            return None
        return {"spans": self.thought_spans, "hiddenChars": self.thought_hidden, "unclosed": self.thought_unclosed}

    def _in_thought(self, end):
        return self.thought is not None and end == self.thought[1]

    def take_spans(self):
        out, self.spans = self.spans, []
        return out

    def _close(self, complete):
        end, kept = self.hidden[-1]
        if self._in_thought(end) and self.thought_head is not None:   # A3: a short span's head, kept now
            head, self.thought_head = self.thought_head, None
            self._think(re.sub(r"^\s*thought\b[ \t]*\n?", "", head))
        self.hidden.pop()
        if not complete and self._in_thought(end):
            self.thought_unclosed += 1
        if kept is not None:
            text, over = kept
            self.spans.append((text, complete, over))

    def _keep(self, text):
        end, kept = self.hidden[-1]
        if self._in_thought(end):
            self.thought_hidden += len(text)
        if kept is not None:
            body, over = kept
            room = TOOL_SPAN_MAX - len(body)
            self.hidden[-1] = (end, (body + text[:max(room, 0)], over or len(text) > room))
        elif text and (end == "</think>" or self._in_thought(end)):   # A3: her thinking, kept for the transcript
            if self._in_thought(end) and self.thought_head is not None:
                # Gemma's span opens with its channel's name ("thought"), which is a label, not her thinking.
                self.thought_head += text
                if len(self.thought_head) < 12 and "\n" not in self.thought_head:
                    return
                text, self.thought_head = re.sub(r"^\s*thought\b[ \t]*\n?", "", self.thought_head), None
            self._think(text)

    def _think(self, text):
        """A3: keep her thinking, at most THOUGHT_MAX_CHARS for the reply."""
        if text and self.thought_kept < THOUGHT_MAX_CHARS:
            part = text[:THOUGHT_MAX_CHARS - self.thought_kept]
            self.thought_text += part
            self.thought_kept += len(part)

    def feed(self, text, final=False):
        self.pending += text
        out = ""
        while self.pending:
            if self.hidden:
                end = self.hidden[-1][0]
                if end is None:                       # a malformed tool fragment: hidden to the end of the reply
                    self.pending = ""
                    break
                i = self.pending.find(end)
                if i >= 0:
                    self._keep(self.pending[:i])
                    self.pending = self.pending[i + len(end):]
                    self._close(True)
                    continue
                hold = len(end) - 1                   # the end marker may arrive split across chunks
                cut = len(self.pending) - hold if not final else len(self.pending)
                if cut > 0:
                    self._keep(self.pending[:cut])
                    self.pending = self.pending[cut:]
                if final:
                    self.pending = ""
                break
            starts = [i for i in (self.pending.find("<"), *(self.pending.find(m) for m in self.opens if not m.startswith("<")), *(self.pending.find(m) for m in self.scan)) if i >= 0]
            if not starts:
                out += self.pending
                self.pending = ""
                break
            i = min(starts)
            out += self.pending[:i]
            self.pending = self.pending[i:]
            opened = next((m for m in sorted(self.opens, key=len, reverse=True) if self.pending.startswith(m)), None)
            if opened is not None:
                self.pending = self.pending[len(opened):]
                if self.thought is not None and opened == self.thought[0]:
                    self.thought_spans += 1
                    self.thought_head = ""   # A3: the channel's name may come first
                self.hidden.append((self.opens[opened], ("", False) if self.tool is not None and opened == self.tool[0] else None))
                continue
            dropped = next((d for d in self.drop if self.pending.startswith(d)), None)
            if dropped is not None:
                self.pending = self.pending[len(dropped):]
                continue
            if not final and any(m.startswith(self.pending) for m in self.controls if len(m) > len(self.pending)):
                break                                 # could still become a marker: wait for the next chunk
            end = self.pending.find(">")
            if end < 0:
                if not any(c.startswith(self.pending) or self.pending.startswith(c) for c in self.controls):
                    out += "<"
                    self.pending = self.pending[1:]
                    continue
                if final:
                    # An incomplete tag/control decision is never spoken.
                    self.pending = ""
                break
            tag, self.pending = self.pending[:end + 1], self.pending[end + 1:]
            if tag in self.closers or tag.startswith("<|"):
                pass
            elif tag.startswith(("<function", "<parameter", "</function", "</parameter")):
                # Malformed tool fragments have no authority and no speech path.
                self.hidden.append((None, None))
            else:
                out += tag
        if final:
            while self.hidden:
                self._close(False)
        return out


class ToolCatcher:
    """v6.8.8.9 s1 Gate B (B4, B6): her calls, read out of the stream by the runtime's parser for this model.

    `module` is the parser module (tool_call_start, tool_call_end, parse_tool_call); `process` is the runtime's
    process_tool_calls (mlx_vlm.tools.extractor); `tools` the request's tools. `feed` returns the frames for a piece of
    the stream in order: her words as `text`, each call as `tool` the moment its span closes. A call that names a tool the
    request did not offer is dropped and counted; a span that gives no call is counted as unparsed. Neither is spoken."""

    def __init__(self, module, process, tools, name, drop=(), thought=None):
        self.module, self.process, self.tools, self.name = module, process, tools, name
        self.offered, self.actions = tool_names(tools), tool_actions(tools)
        self.filter = VisibleText((module.tool_call_start, module.tool_call_end), drop, thought)
        self.calls = self.dropped = self.unparsed = self.by_action = 0

    def feed(self, text, final=False):
        frames = []
        spoken = self.filter.feed(text, final)
        thought = self.filter.take_thought()   # A3: shown, never spoken
        if thought:
            frames.append({"type": "thought", "text": thought})
        if spoken:
            frames.append({"type": "text", "text": spoken})
        for body, complete, overflowed in self.filter.take_spans():
            frames.extend(self._calls(body, overflowed))
        return frames

    def _calls(self, body, overflowed):
        if overflowed:
            self.unparsed += 1
            return []
        start, end = self.module.tool_call_start, self.module.tool_call_end
        try:
            result = self.process(start + body + end, self.module, self.tools)
            calls = list(getattr(result, "calls", None) or [])
        except Exception:
            calls = []
        if not calls:
            self.unparsed += 1
            return []
        frames = []
        for c in calls:
            f = c.get("function") if isinstance(c, dict) else None
            name = f.get("name") if isinstance(f, dict) else None
            args = f.get("arguments") if isinstance(f, dict) else None
            if not isinstance(name, str) or not isinstance(args, str) or len(args) > TOOL_ARGS_MAX:
                self.unparsed += 1
                continue
            if name not in self.offered and name in self.actions:
                # v6.9.1 s1 (0.3). Cause (Gemma 4 on "set a timer": an empty reply): a small model calls an action by its own
                # name (`set_timer`) instead of the tool that has it. It was dropped as a tool nobody offered, and with no
                # words beside it the turn ended `empty-response`. It names one offered tool's action: it is that call.
                try:
                    given = json.loads(args) if args.strip() else {}
                except ValueError:
                    given = None
                if isinstance(given, dict):
                    self.by_action += 1
                    name, args = self.actions[name], json.dumps({**given, "action": name}, ensure_ascii=False)
            if name not in self.offered:
                self.dropped += 1
                continue
            self.calls += 1
            raw_id = str(c.get("id") or "")
            call_id = raw_id if TOOL_CALL_ID.match(raw_id) else "call_" + hashlib.sha256(f"{self.calls}:{name}:{args}".encode()).hexdigest()[:24]
            frames.append({"type": "tool", "id": call_id, "name": name, "arguments": args})
        return frames

    def metrics(self):
        return {"toolCalls": self.calls, "toolDropped": self.dropped, "toolUnparsed": self.unparsed, "toolParser": self.name, **({"toolByAction": self.by_action} if self.by_action else {})}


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


class PinnedOrder(OrderedDict):
    """v6.8.8.9 s3 (A1): the prefix cache's snapshots in mlx-vlm 0.7.8 (`APCManager._exact_cache`) are dropped oldest first:
    `popitem(last=False)` when there are more than `checkpoint_entries`, and, against the 1 GB ceiling, `_make_room` takes the
    size of `next(iter(...))` and pops it. This order puts the pinned snapshot (the local seat's stable start: her system
    message and tools, read once) after every other one for both, so it is the last one dropped; the ceiling is not raised.
    Lookups read `.items()`, which this does not change. `pinned` holds the token ids of the one start kept."""
    pinned = None

    def _order(self):
        keys = list(OrderedDict.__iter__(self))
        if self.pinned is None:
            return keys
        held = [k for k in keys if tuple(getattr(OrderedDict.__getitem__(self, k), "token_ids", ()) or ()) == self.pinned]
        return [k for k in keys if k not in held] + held

    def __iter__(self):
        return iter(self._order())

    def popitem(self, last=True):
        order = self._order()
        if not order:
            raise KeyError("popitem(): dictionary is empty")
        k = order[-1] if last else order[0]
        return k, OrderedDict.pop(self, k)


def pin_order(manager):
    """Install PinnedOrder on an APCManager's snapshots (keeping what it holds). Returns True when installed."""
    cache = getattr(manager, "_exact_cache", None)
    if not isinstance(cache, OrderedDict):
        return False
    if not isinstance(cache, PinnedOrder):
        manager._exact_cache = PinnedOrder(cache)
    return True


def load_tool_parser(processor, override=None):
    """v6.8.8.9 s1 Gate B (B3): the runtime's tool-call parser for this model's own chat template (mlx_vlm.tools registry),
    or the profile's override. Returns (module, process_tool_calls, feature); module is None when there is none, and the
    feature says why."""
    try:
        from mlx_vlm.tools import _infer_tool_parser_from_processor, load_tool_module, process_tool_calls
        name = _infer_tool_parser_from_processor(processor, override)
        if not name:
            return None, None, {"enabled": False, "parser": None, "reason": "The model's chat template names no tool-call format the runtime knows."}
        module = load_tool_module(name)
        if not all(hasattr(module, a) for a in ("tool_call_start", "tool_call_end", "parse_tool_call")) or not module.tool_call_start:
            return None, None, {"enabled": False, "parser": name, "reason": f"The runtime's parser {name} lacks the parser interface."}
        return module, process_tool_calls, {"enabled": True, "parser": name, "override": bool(override), "reason": "the runtime's parser for this model's template" if not override else "the profile's override"}
    except Exception as e:
        return None, None, {"enabled": False, "parser": override, "reason": f"No tool parser: {str(e)[:160]}"}


def special_tokens(tokenizer):
    """The model's special tokens (they are never spoken; with tools they stay in the stream for the parser)."""
    found = set(getattr(tokenizer, "all_special_tokens", None) or [])
    for t in (getattr(tokenizer, "added_tokens_decoder", None) or {}).values():
        if getattr(t, "special", False) and getattr(t, "content", None):
            found.add(t.content)
    return tuple(sorted(found))


class MlxRuntime:
    def __init__(self, model_path):
        if sys.platform != "darwin":
            raise WorkerError("platform", "MLX inference requires Apple Silicon macOS; cloud fixtures are not hardware compatibility.", 424)
        os.environ["HF_HUB_OFFLINE"] = "1"
        os.environ["TRANSFORMERS_OFFLINE"] = "1"
        self.profile = PROFILE
        self.path, self.config, self.config_hash = validate_config(model_path, self.profile)
        if self.profile["runtime"] != "mlx-vlm":
            raise WorkerError("runtime-unsupported", f"This worker runs mlx-vlm only; {profile_named(self.profile)} names {self.profile['runtime']}.", 424)
        if importlib.metadata.version("mlx-vlm") != self.profile["runtimeVersion"]:
            raise WorkerError("runtime-version", f"Use the source-reviewed mlx-vlm {self.profile['runtimeVersion']} environment that {profile_named(self.profile)} names; nothing was installed.", 424)
        import mlx.core as mx
        from mlx_vlm import load, stream_generate
        from mlx_vlm.prompt_utils import apply_chat_template
        self.mx, self.stream, self.template = mx, stream_generate, apply_chat_template
        self.model, self.processor = load(str(self.path), lazy=False, strict=True, local_files_only=True, trust_remote_code=False)
        self.tokenizer = getattr(self.processor, "tokenizer", self.processor)
        self.identity = profile_identity(self.profile, self.config_hash)
        from mlx_vlm.models import cache as mlx_cache
        self.mlx_cache = mlx_cache
        # v6.8.6.3 Gate A: each feature runs only after its own probe passed on this Mac (probe_features, at load).
        self.prefill_abort = False
        self.apc = None
        self.warm_abort = False
        self.settings = cache_settings()
        self.features = {"prefillAbort": {"enabled": False, "reason": "not probed"}, "prefixCache": {"enabled": False, "reason": "not probed"}}
        # v6.8.8.9 s1 Gate B (B3): the tool-call parser is the runtime's, for this model's own template (or the profile's
        # override). With none, a request that offers tools is refused (tools-unsupported), never answered without them.
        self.tool_module, self.process_tool_calls, self.features["tools"] = load_tool_parser(self.processor, self.profile.get("toolParser") or None)
        self.special_tokens = special_tokens(self.tokenizer)
        self.thought_marks = thought_marks(self.tokenizer, self.special_tokens)   # v6.8.8.9 s10 (Z5); None: as before

    def prompt(self, messages, max_tokens, image_tokens=0, keep=(), tools=None, audio=False):
        # An image's placeholder belongs to the current (last user) turn; its expanded tokens are budgeted here.
        # Gate B (B2): offered tools go to the model's own template (the runtime sorts their keys, so the same tools render
        # the same prefix); they are part of every render counted here, so the budget counts them.
        offered = {"tools": tools} if tools else {}
        # v6.8.8.9 s7 (A2): a turn with a clip is rendered with num_audios=1 (its placeholder in the current turn).
        render = lambda selected: self.template(self.processor, self.config, selected, num_images=1 if image_tokens else 0, num_audios=1 if audio else 0, enable_thinking=THINKING, **offered)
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

    def generate(self, messages, max_tokens, cancelled, image=None, sampling=None, _abort=None, _apc=None, keep=(), tools=None, audio=None, marks=None):
        sampling = sampling or {"temperature": DEFAULT_TEMPERATURE, "topP": DEFAULT_TOP_P, **({"topK": DEFAULT_TOP_K} if DEFAULT_TOP_K is not None else {})}
        use_abort = self.prefill_abort if _abort is None else _abort
        apc = (self.apc if _apc is None else _apc) if image is None else None   # images never enter the prefix cache
        pil, facts = image if image is not None else (None, None)
        budget = self.memory_budget() if pil is not None else None
        if tools and self.tool_module is None:
            raise WorkerError("tools-unsupported", self.features["tools"]["reason"], 409)
        prompt, count, packing = self.prompt(messages, max_tokens, facts["tokens"] if facts else 0, keep, tools, **({"audio": True} if audio is not None else {}))
        # v6.8.6.5 Gate 4a (R64-06): what this worker actually sent, by request message index, and whether a pinned message
        # (the browser's summary) had to go. The browser maps indexes back to turn ids for the "what the model saw" record.
        context = {"type": "context", "promptTokens": count, "droppedMessages": packing["dropped"], "retainedIndexes": packing["retainedIndexes"], "keptDropped": packing["keptDropped"], "contextTokens": CONTEXT_TOKENS}
        shared = self.pinned_shared(prompt) if image is None and audio is None else None
        if shared is not None:
            context["pinnedStart"] = shared
        if facts:
            context.update(modality="image", image={**facts, "memoryBudget": budget})
            reset = getattr(self.mx, "reset_peak_memory", None)
            if reset: reset()
        yield context
        # Gate B (B4, B5): with tools, special tokens stay in the stream so a marker that is one reaches the parser; the
        # catcher speaks none of them. Without tools the stream and the filter are exactly as before.
        # v6.8.8.9 s10 (Z5): a model whose tokenizer has her thinking marks keeps its special tokens in the stream on every path
        # (with tools and without), so the marks reach VisibleText, which hides the span between them and drops every other
        # special token. A model without them: the stream, the filter and the frames are exactly as before.
        thought = getattr(self, "thought_marks", None)
        catcher = ToolCatcher(self.tool_module, self.process_tool_calls, tools, self.features["tools"].get("parser"), self.special_tokens, thought) if tools else None
        filt = VisibleText(drop=self.special_tokens, thought=thought) if thought else VisibleText()
        skip_special = (not tools and marks is None) if thought is None else False
        raw_all, shown_all = ([], []) if marks is not None and thought else (None, None)   # Z5: the probe's independent measure
        last = None
        begun, first_token = time.perf_counter(), None
        media = {"image": [pil]} if pil is not None else {}
        clip_path = None
        if audio is not None:   # v6.8.8.9 s7 (A2): the clip, in a private temp file read by mlx-vlm and removed at the end
            import tempfile
            fd, clip_path = tempfile.mkstemp(suffix=".wav"); os.write(fd, audio[0]); os.close(fd); os.chmod(clip_path, 0o600)
            media["audio"] = [clip_path]
        extra, decoding = {}, False
        if use_abort:
            extra["prompt_cache"] = CancelAwareCache(self.mlx_cache.make_prompt_cache(self.model.language_model, max_kv_size=CONTEXT_TOKENS), cancelled)
        if apc is not None and apc is not False:
            extra["apc_manager"] = apc
        self._arm_warm_abort(apc, cancelled if use_abort else None)
        try:
            for packet in self.stream(self.model, self.processor, prompt=prompt, max_tokens=max_tokens,
                                      temperature=sampling["temperature"], top_p=sampling["topP"], max_kv_size=CONTEXT_TOKENS,
                                      prefill_step_size=512, enable_thinking=THINKING, skip_special_tokens=skip_special, **top_k_kwargs(sampling), **media, **extra):
                if not decoding:
                    decoding = True
                    yield {"type": "phase", "phase": "decode"}   # internal: prefill is over (never forwarded to the browser)
                if cancelled.is_set():
                    break
                if first_token is None and packet.generation_tokens > 0:
                    first_token = time.perf_counter()
                last = packet
                if marks is not None:
                    # v6.8.8.9 s9 (0.11), the probe only (`rawMarks`): which of the model's own special tokens came in the raw
                    # stream, how often, and whether one came before any visible text; they are then taken out as the
                    # filter would never have seen them. How a reply is shown, said or parsed does not change.
                    raw = packet.text or ""
                    for tok in self.special_tokens:
                        n = raw.count(tok) if tok else 0
                        if n:
                            seen = marks.setdefault("seen", {})
                            if tok in seen or len(seen) < 16:
                                seen[tok] = seen.get(tok, 0) + n
                            if not marks.get("visible"):
                                marks["beforeText"] = True
                    if raw_all is not None:
                        raw_all.append(raw)
                    if catcher is None and thought is None:
                        for tok in self.special_tokens:
                            if tok:
                                raw = raw.replace(tok, "")
                        packet_text = raw
                    else:
                        packet_text = packet.text
                else:
                    packet_text = packet.text
                if catcher is not None:
                    for out in catcher.feed(packet_text, packet.finish_reason is not None):
                        if marks is not None and out.get("type") == "text":
                            marks["visible"] = True
                            if shown_all is not None:
                                shown_all.append(out["text"])
                        yield out
                    continue
                text = filt.feed(packet_text, packet.finish_reason is not None)
                thought_part = filt.take_thought()   # A3: her thinking, its own frame, never a text frame
                if thought_part:
                    yield {"type": "thought", "text": thought_part}
                if text:
                    if marks is not None:
                        marks["visible"] = True
                        if shown_all is not None:
                            shown_all.append(text)
                    yield {"type": "text", "text": text}
        except PrefillCancelled:
            last = None   # cancelled at a prefill chunk boundary: nothing was generated
        finally:
            self._arm_warm_abort(apc, None)
            media.clear(); pil = image = None
            if clip_path:
                try: os.remove(clip_path)
                except OSError: pass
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
            if audio is not None: metrics["audioSeconds"] = audio[1]   # s7 (A2)
            if catcher is not None:
                for out in catcher.feed("", True):   # a span the reply ended inside is parsed now
                    if shown_all is not None and out.get("type") == "text":
                        shown_all.append(out["text"])
                    yield out
                metrics.update(catcher.metrics())
            elif thought is not None:
                tail = filt.feed("", True)   # Z5: a thought span the reply ended inside is closed (hidden) and counted
                thought_part = filt.take_thought()   # A3
                if thought_part:
                    yield {"type": "thought", "text": thought_part}
                if tail:
                    if shown_all is not None:
                        shown_all.append(tail)
                    yield {"type": "text", "text": tail}
            if marks is not None:   # s9 (0.11): the probe's measure only
                metrics["rawMarks"] = {"seen": dict(marks.get("seen") or {}), "beforeText": bool(marks.get("beforeText"))}
            if thought is not None:   # Z5: what was hidden as her thinking (spans, characters, never closed)
                metrics["thought"] = (catcher.filter if catcher is not None else filt).thought_metrics() or {"spans": 0, "hiddenChars": 0, "unclosed": 0}
                if raw_all is not None:
                    metrics["thought"]["spokenChars"] = thought_spoken("".join(raw_all), "".join(shown_all), thought, self.special_tokens)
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
            self.pinnable = pin_order(manager)   # v6.8.8.9 s3 (A1)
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

    def probe_audio(self):
        """v6.8.8.9 s7 (A1): a profile that says it hears is proven at load with a one-second made-up clip (a tone): the clip
        is read and a real token comes back. Off, with why, otherwise; a profile without `audio` reports it off."""
        if not _P.get("audio"):
            self.features["audio"] = {"enabled": False, "reason": "This profile takes no clip (scripts/local-models.json)."}
            return
        t0 = time.perf_counter()
        try:
            out = list(self.generate([{"role": "user", "content": "What do you hear? One word."}], 2, threading.Event(), _abort=False, _apc=False, audio=made_up_clip(1.0)))
            ok = any(x["type"] == "metrics" and x.get("outputTokens", 0) >= 1 for x in out)
            self.features["audio"] = {"enabled": ok, "probeMs": round((time.perf_counter() - t0) * 1000), "reason": "a one-second made-up clip was read" if ok else "the clip produced no token"}
        except Exception as e:
            self.features["audio"] = {"enabled": False, "reason": f"clip check error: {str(e)[:160]}"}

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

    def prime_plan(self, messages, tools=None):
        """The exact start every real request with these messages begins with, and the prompt that reads it.

        A real request is `self.template(processor, config, messages + [the new user turn], num_images=0, num_audios=0,
        enable_thinking=THINKING)`, tokenized. The prime renders the same call twice with two different one-letter user
        turns; the renders differ only in that letter, so their common start is, by construction, what any real request
        with these messages begins with (whatever the template writes around a system message or a past reply). Its
        tokens are checked to be a prefix of a full render's tokens, then one guard letter is appended so mlx-vlm's last
        checkpoint (one token before the prompt's end) lands exactly on that start. If either check fails, the full
        render is read instead (`exact: false`): only the interval checkpoints inside the shared start can be reused."""
        offered = {"tools": tools} if tools else {}   # Gate B (B2): the tools the next turn offers are part of its start
        render = lambda tail: self.template(self.processor, self.config, list(messages) + [{"role": "user", "content": tail}], num_images=0, num_audios=0, enable_thinking=THINKING, **offered)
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

    def prime_resident(self, messages, tools=None):
        """True when the prime's exact checkpoint is still held, False when it is not, None when that cannot be told."""
        try:
            plan = self.prime_plan(messages, tools)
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

    def pin_start(self, messages, tools=None):
        """v6.8.8.9 s3 (A1): keep the exact snapshot of this start (a system message and tools) as the last one dropped. One
        start is pinned at a time (a newer stable start replaces it). True when its snapshot is held now."""
        if self.apc is None or not getattr(self, "pinnable", False):
            return False
        plan = self.prime_plan(messages, tools)
        if not plan["exact"]:
            return False
        want = tuple(plan["ids"][:plan["boundaryTokens"]])
        with self.apc.lock:
            self.apc._exact_cache.pinned = want
            return any(tuple(e.token_ids) == want for e in list(self.apc._exact_cache.values()))

    def pinned_shared(self, prompt):
        """v6.8.8.9 s7 (G2, the planner's correction). Cause (Ty's Gemma turns: 0 cached tokens with her pinned start of 2,764
        tokens held, mode exact): whether a real turn's prompt begins with the pinned start, measured on the tokens themselves.
        Numbers only: the pinned start's length, how many leading tokens this turn shares with it, and where they first differ
        (the index, both token ids, and the pinned side's piece: LocAI's own system text, never his words). None when nothing is
        pinned."""
        apc = getattr(self, "apc", None)
        cache = getattr(apc, "_exact_cache", None) if apc is not None else None
        want = getattr(cache, "pinned", None)
        if not want:
            return None
        try:
            ids = list(self.tokenizer.encode(prompt))
        except Exception:
            return None
        n = 0
        for a, b in zip(want, ids):
            if a != b:
                break
            n += 1
        out = {"tokens": len(want), "shared": n}
        if n < len(want):
            out.update(firstDiffAt=n, pinnedToken=int(want[n]), turnToken=int(ids[n]) if n < len(ids) else -1)
            try:
                out["pinnedPiece"] = str(self.tokenizer.decode([int(want[n])]))[:24]
            except Exception:
                pass
        return out

    def pinned_state(self):
        """Numbers only: the pinned start's length in tokens and whether its snapshot is held."""
        cache = getattr(self.apc, "_exact_cache", None) if self.apc is not None else None
        want = getattr(cache, "pinned", None)
        if want is None:
            return None
        with self.apc.lock:
            held = any(tuple(e.token_ids) == want for e in list(cache.values()))
        return {"tokens": len(want), "held": held}

    def prime(self, messages, cancelled, tools=None):
        """Read the start of the next real request into the prefix cache; generate one token and discard it (no text is
        ever produced or sent). Cancelled at the next (short) prefill chunk the moment a real turn arrives."""
        ok, why = self.prime_supported()
        if not ok:
            raise WorkerError("prime-unsupported", why, 409)
        if tools and self.tool_module is None:
            raise WorkerError("tools-unsupported", self.features["tools"]["reason"], 409)
        plan = self.prime_plan(messages, tools)
        if plan["promptTokens"] + MAX_OUTPUT_TOKENS > CONTEXT_TOKENS:
            raise WorkerError("context-limit", "The text to prime exceeds the context budget.")
        began, last = time.perf_counter(), None
        extra = {"apc_manager": self.apc, "prompt_cache": CancelAwareCache(self.mlx_cache.make_prompt_cache(self.model.language_model, max_kv_size=CONTEXT_TOKENS), cancelled)}
        self._arm_warm_abort(self.apc, cancelled)
        try:
            for packet in self.stream(self.model, self.processor, prompt=plan["prompt"], max_tokens=1, temperature=0.0, max_kv_size=CONTEXT_TOKENS,
                                      prefill_step_size=PRIME_PREFILL_STEP, enable_thinking=THINKING, skip_special_tokens=True, **extra):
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
    # v6.8.8.9 s10 (Z3): `profile`, the worker's own profile key (LOCAI_LOCAL_MODEL): what answers is read from the worker.
    state = {"state": "starting", "protocol": PROTOCOL, "profile": PROFILE_KEY, "identity": None, "loadMs": None,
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
    # v6.8.8.9 s2 (A4): what the prefix cache's snapshots hold in memory now and at most since the worker started, read from
    # mlx-vlm's own count (APCManager.resident_bytes, 0.7.8), against its 1 GB ceiling. Numbers only; None without a cache.
    state["prefixCacheMemory"] = None
    kept_checked = set()
    kept_retry = set()   # v6.8.8.9 s10 (Z6): starts whose check was not completed; asked again at their next pin
    kept_key = lambda messages, tools: hashlib.sha256(json.dumps({"messages": messages, "tools": tools}, sort_keys=True).encode()).hexdigest()
    def check_kept(messages, tools, boundary):
        """v6.8.8.9 s7 (G2). Cause (Ty's 12-18 Gemma turns: 0 cached tokens on all three, her pinned start of 2,764 tokens held,
        while the load's probe passed at 2,048): the probe read a made-up start, not hers. Once per pinned start, the seat's
        real stable start (her system message and tools, just pinned) is asked again as a turn would ask it, and the tokens
        that turn reuses are read. A start not reused (less than its length less one checkpoint interval) cannot be kept on
        this model: the prefix cache is turned off, with the numbers in its reason, so the selector says "loaded without a
        kept start" and no warm read is spent on it.

        v6.8.8.9 s10 (Z6). Cause (proven in code): an error in this check's own ask set the reading to -1 and turned the prefix
        cache off for the whole load, as if her start had been measured and failed. An error, or a check cut short (no reading
        came back), is "not checked": the cache stays on, the reason is kept in `keptCheck.notChecked` (on /health), and the
        check runs again at the start's next pin. Only a completed reading below the bar turns the cache off."""
        if not isinstance(boundary, int) or boundary <= 0 or getattr(runtime, "apc", None) is None:
            return
        key = kept_key(messages, tools)
        if key in kept_checked:
            return
        kept_checked.add(key)
        began, cached, read, why = time.perf_counter(), 0, False, None
        try:
            for frame in runtime.generate(list(messages) + [{"role": "user", "content": PRIME_TAILS[0]}], 1, prime_cancel, tools=tools):   # v6.9.1 s1 (0.2): stopped with the read it proves (then "not checked")
                if frame.get("type") == "metrics":
                    read = True
                    cached = max(cached, int(frame.get("cachedPromptTokens") or 0))
        except Exception as e:
            why = f"the check's own ask failed: {str(e)[:120]}"
        if why is None and not read:
            why = "the check was cut short before its reading came back"
        interval = int((state.get("cacheSettings") or {}).get("checkpointIntervalTokens") or 0)
        ms = round((time.perf_counter() - began) * 1000)
        pc = dict((state["features"] or {}).get("prefixCache") or {})
        if why is not None:
            kept_checked.discard(key)
            kept_retry.add(key)
            pc.update(keptCheck={"boundaryTokens": boundary, "cachedTokens": None, "ms": ms, "notChecked": why[:200]})
        else:
            kept_retry.discard(key)
            pc.update(keptCheck={"boundaryTokens": boundary, "cachedTokens": cached, "ms": ms})
        if why is None and cached < max(1, boundary - interval):
            reason = f"her stable start of {boundary} tokens was kept and a turn reused {cached} of them (the load's probe reused {pc.get('probeCachedTokens', 0)}); a kept start does not work at her size on this Mac"
            pc.update(enabled=False, reason=reason[:240])
            runtime.apc = None
            state["prime"].update(supported=False, reason=reason[:200])
        state["features"] = {**(state["features"] or {}), "prefixCache": pc}
        if hasattr(runtime, "features") and isinstance(runtime.features, dict):
            runtime.features["prefixCache"] = pc

    def note_prefix_cache():
        apc = getattr(runtime, "apc", None)
        if apc is None or not hasattr(apc, "resident_bytes"):
            return
        try:
            now_gb = round(apc.resident_bytes() / (1 << 30), 3)   # 0.6: GiB, the ceiling's own unit (it read 1.05 GB "over" 1 GiB)
        except Exception:
            return
        was = state["prefixCacheMemory"] or {}
        state["prefixCacheMemory"] = {"residentGb": now_gb, "peakGb": max(now_gb, was.get("peakGb") or 0.0), "maxGb": PREFIX_CACHE_MAX_GB, "unit": "GiB"}
        try:   # v6.8.8.9 s3 (A1): the stable start kept (its length in tokens, and whether its snapshot is held)
            pinned = runtime.pinned_state() if hasattr(runtime, "pinned_state") else None
        except Exception:
            pinned = None
        if pinned is not None:
            state["prefixCacheMemory"]["pinnedStart"] = pinned
    inference_lock = threading.Lock()
    cancel = threading.Event()
    cancel_at = None
    prime_cancel = threading.Event()
    primed = {}   # content hash -> what that prime read (numbers only; never the text)

    def yield_prime():
        """A real turn always wins: stop a running prime at its next chunk and take the lock (bounded wait)."""
        if not state["prime"]["inFlight"]:
            return False
        if state["prime"].get("pinning"):   # A2: the stable start is this turn's own prefix: let it finish
            t0 = time.perf_counter()
            if inference_lock.acquire(timeout=PIN_WAIT_S):
                state["prime"]["waitedForPin"] = state["prime"].get("waitedForPin", 0) + 1
                state["prime"]["lastPinWaitMs"] = round((time.perf_counter() - t0) * 1000)
                return True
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
            note_prefix_cache()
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
                # Only a request carrying one image, or (v6.8.8.9 s7, A2) one clip of at most 30 s, may exceed the text bound.
                clip_sized = self.path == "/generate" and body.get("audio") is not None and size <= MAX_BODY + (AUDIO_MAX_BYTES * 4) // 3 + 4096
                if size > MAX_BODY and not (self.path == "/generate" and body.get("image") is not None) and not clip_sized:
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
                if self.path == "/prime-yield":
                    # v6.9.1 s1 (0.2). Cause (Ty's iPhone, January 2): a read was stopped only by a reply of this worker's
                    # (yield_prime). A turn another brain answers never asks it for one, so the read went on beside her
                    # browser and her voice for 32 s. The launcher says it here; the read stops at its next chunk (128
                    # tokens) and keeps the checkpoints it reached, so it goes on from there when it is asked again.
                    running = bool(state["prime"]["inFlight"])
                    if running:
                        prime_cancel.set()
                    self.send_json(200, {"ok": True, "yielding": running}); return
                if self.path == "/prime":
                    self.prime(body); return
                if self.path != "/generate":
                    self.send_json(404, {"error": "unknown route"}); return
                request_id, messages, maximum, image_spec, sampling, keep, tools = validate_request(body)
                clip = validate_audio(body.get("audio"))   # v6.8.8.9 s7 (A2): one optional clip on the current turn
                marks = {} if body.get("rawMarks") is True else None   # v6.8.8.9 s9 (0.11): the probe's measure only
                body = None
                if state["state"] != "ready": raise WorkerError("not-ready", "Model readiness has not been established.", 503)
                tool_feature = (state["features"] or {}).get("tools") or {"enabled": False, "reason": "This runtime reads no tool calls."}
                if tools and not tool_feature.get("enabled"):   # Gate B (B3): never answered as if the tools were not there
                    raise WorkerError("tools-unsupported", str(tool_feature.get("reason") or "No tool parser for this model.")[:300], 409)
                if clip is not None:
                    if not _P.get("audio"):   # A2: a profile without audio never takes a clip
                        raise WorkerError("audio-unsupported", f"{_P['label']} hears no clip (scripts/local-models.json).", 409)
                    if not ((state["features"] or {}).get("audio") or {}).get("enabled"):
                        raise WorkerError("audio-not-ready", str(((state["features"] or {}).get("audio") or {}).get("reason") or "The clip check did not pass.")[:300], 409)
                    if image_spec is not None:
                        raise WorkerError("audio-invalid", "A turn takes a picture or a clip, not both.", 422)
                prepared = None
                if image_spec is not None:
                    if not _P["pictures"]:   # Gate A: a profile without pictures never takes one
                        raise WorkerError("pictures-unsupported", f"{_P['label']} takes no pictures (scripts/local-models.json).", 409)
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
            shown = called = 0
            said = thought_only = False   # Z5: any visible text that is not blank; a reply that was only her thinking
            self.send_response(200); self.send_header("Content-Type", "application/x-ndjson"); self.send_header("Cache-Control", "no-store"); self.end_headers()
            def emit(packet):
                self.wfile.write((json.dumps({**packet, "requestId": request_id}) + "\n").encode()); self.wfile.flush()
            stream = None
            try:
                # The sampling this request actually runs with, echoed for the browser's receipt.
                emit({"type": "started", "identity": state["identity"], "sampling": {**sampling, "maxTokens": maximum}})
                stream = runtime.generate(messages, maximum, cancel, sampling=sampling, **({"image": prepared} if prepared is not None else {}), **({"audio": clip} if clip is not None else {}), **({"keep": keep} if keep else {}), **({"tools": tools} if tools else {}), **({"marks": marks} if marks is not None else {}))
                for packet in stream:
                    if packet["type"] == "phase":
                        state["phase"], state["phaseStartedAt"] = packet["phase"], time.time() * 1000
                        continue
                    if cancel.is_set(): break
                    if packet["type"] == "context":
                        # v6.8.8.9 s10 (Z3): which profile answers, and the sampling this request runs with as resolved here.
                        packet = {**packet, "profile": PROFILE_KEY, "sampling": {"temperature": sampling["temperature"], "topP": sampling["topP"], "topK": sampling.get("topK")}}
                    if packet["type"] == "text":
                        shown += len(packet["text"])
                        said = said or bool(packet["text"].strip())
                        if shown > 16000: raise WorkerError("output-size", "Generated text exceeded the bounded output size.")
                        if first is None: first = time.perf_counter()
                    if packet["type"] == "metrics": state["lastMetrics"] = packet
                    if packet["type"] == "tool": called += 1
                    emit(packet)
                elapsed = (time.perf_counter() - begun) * 1000
                telemetry = {"completionMs": elapsed, "firstVisibleTextMs": None if first is None else (first - begun) * 1000,
                             "cancelLatencyMs": None if cancel_at is None else (time.perf_counter() - cancel_at) * 1000}
                state["lastMetrics"] = {**(state["lastMetrics"] or {}), **telemetry}
                # Z5: a reply that, after her thinking was hidden, has no visible text and no call goes the way an empty reply
                # goes (the `error` frame, code empty-response), and says thoughtOnly (on the frame and its metrics).
                hid = (state["lastMetrics"] or {}).get("thought")
                if not cancel.is_set() and called == 0 and not said and isinstance(hid, dict) and hid.get("spans", 0) > 0:
                    thought_only = True
                    state["lastMetrics"] = {**state["lastMetrics"], "thoughtOnly": True}
                    raise WorkerError("empty-response", "The model produced no safe conversational text.")
                if not cancel.is_set() and shown == 0 and called == 0: raise WorkerError("empty-response", "The model produced no safe conversational text.")
                emit({"type": "cancelled" if cancel.is_set() else "completed", "metrics": state["lastMetrics"]})
                state["requests"] += 1
            except (BrokenPipeError, ConnectionResetError):
                cancel.set()
            except Exception as e:
                try: emit({"type": "error", "code": getattr(e, "code", "inference"), "message": str(e)[:300], **({"thoughtOnly": True, "metrics": state["lastMetrics"]} if thought_only else {})})
                except (BrokenPipeError, ConnectionResetError): pass
            finally:
                if prepared is not None and stream is not None:
                    stream.close()   # a cancelled image turn releases its image now, not at garbage collection
                prepared = stream = None   # the decoded image is discarded with this request
                state["activeRequestId"] = None
                state["phase"] = state["phaseStartedAt"] = None
                inference_lock.release()
                note_prefix_cache()

        def vision_check(self):
            """Run the model's vision readiness check (synthetic images only) and remember the result for this process."""
            if state["state"] != "ready":
                self.send_json(503, {"error": {"code": "not-ready", "message": "Model readiness has not been established."}}); return
            if not hasattr(runtime, "vision_check") or not _P["pictures"]:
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
            refuse = lambda status, code, message: self.send_json(status, {"ok": False, "profile": PROFILE_KEY, "error": {"code": code, "message": message}})
            if state["state"] != "ready":
                return refuse(503, "not-ready", "Model readiness has not been established.")
            if not hasattr(runtime, "prime"):
                return refuse(501, "prime-unsupported", "This runtime cannot prime.")
            supported, why = runtime.prime_supported() if hasattr(runtime, "prime_supported") else (True, "")
            if not supported:
                return refuse(409, "prime-unsupported", why)
            try:
                messages = validate_prime(body, state["cacheSettings"]["primeHistory"])
                tools = validate_tools(body.get("tools"))
            except WorkerError as e:
                return refuse(e.status, e.code, str(e))
            if tools and not ((state["features"] or {}).get("tools") or {}).get("enabled"):
                return refuse(409, "tools-unsupported", str(((state["features"] or {}).get("tools") or {}).get("reason") or "No tool parser for this model.")[:300])
            offered = {"tools": tools} if tools else {}
            # v6.8.8.9 s3 (A1): the local seat's stable start (a system message alone, with her tools) is kept for as long as
            # this worker lives, as the last snapshot its prefix cache drops.
            pin = body.get("pin") is True and len(messages) == 1 and bool(tools) and hasattr(runtime, "pin_start")
            if state["activeRequestId"] is not None:
                return refuse(409, "busy-generating", "A reply is being written; nothing was primed.")
            # Gate B (B7): remembered only for the same messages and the same tools (a prime with no tools keys as before).
            key = hashlib.sha256(json.dumps({"messages": messages, "tools": tools} if tools else messages, sort_keys=True).encode()).hexdigest()
            seen = primed.get(key)
            # v6.8.8.9 s10 (Z6): a pinned start whose kept check was not completed is read and checked again, not remembered.
            if seen is not None and pin and getattr(runtime, "apc", None) is not None and kept_key(messages, tools) in kept_retry:
                seen = None
            if seen is not None:
                resident = runtime.prime_resident(messages, **offered) if hasattr(runtime, "prime_resident") else None
                if resident is True or (resident is None and seen["requests"] == state["requests"]):
                    p["remembered"] += 1
                    pinned = bool(pin and runtime.pin_start(messages, **offered))
                    return self.send_json(200, {"ok": True, "profile": PROFILE_KEY, "remembered": True, "promptTokens": seen["promptTokens"], "cachedPromptTokens": seen["cachedPromptTokens"],
                                                "boundaryTokens": seen["boundaryTokens"], "exactBoundary": seen["exactBoundary"], "ms": 0, **({"pinned": True} if pinned else {})})
            if not inference_lock.acquire(blocking=False):
                return refuse(409, "busy", "Qwen is busy; nothing was primed.")
            prime_cancel.clear()
            p["inFlight"] = True
            p["pinning"] = pin   # A2: a turn that arrives now waits for this read (yield_prime)
            state["phase"], state["phaseStartedAt"] = "prime", time.time() * 1000
            pinned = False
            try:
                result = runtime.prime(messages, prime_cancel, **offered)
                # A2: the stable start is pinned before the lock is released, so a turn waiting for it finds it kept.
                if pin and not result.get("cancelled"):
                    try:
                        pinned = bool(runtime.pin_start(messages, **offered))
                    except Exception:
                        pinned = False
                    # v6.8.8.9 s7 (G2): the kept start is proven at its real size, before the lock is released.
                    if pinned:
                        check_kept(messages, tools, result.get("boundaryTokens"))
            except WorkerError as e:
                return refuse(e.status, e.code, str(e))
            except Exception as e:
                return refuse(500, "prime-failed", str(e)[:300])
            finally:
                p["inFlight"] = False
                p["pinning"] = False
                state["phase"] = state["phaseStartedAt"] = None
                inference_lock.release()
                note_prefix_cache()
            if result.get("cancelled"):
                p["yielded"] += 1
                return refuse(409, "prime-yielded", "A real turn arrived; the prime stopped and nothing was kept.")
            numbers = {k: result[k] for k in ("promptTokens", "cachedPromptTokens", "boundaryTokens", "exactBoundary", "ms")}
            if pin:
                p["pinned"] = p.get("pinned", 0) + (1 if pinned else 0)
            primed[key] = {**numbers, "requests": state["requests"]}
            while len(primed) > PRIME_REMEMBER:
                primed.pop(next(iter(primed)))
            p["runs"] += 1
            p["withHistory" if len(messages) > 1 else "systemOnly"] += 1
            p["last"] = {**numbers, "at": time.time() * 1000, "messages": len(messages)}
            self.send_json(200, {"ok": True, "profile": PROFILE_KEY, "remembered": False, **numbers, **({"pinned": True} if pinned else {})})

    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    server.daemon_threads = True
    print(json.dumps({"protocol": PROTOCOL, "port": server.server_address[1]}), flush=True)
    def load():
        nonlocal runtime
        step = "load"   # v6.8.8.9 s5 (0.2): the step a failed start stopped at: load, self-check, probes
        try:
            runtime = runtime_factory(model_path)
            state["loadMs"] = (time.perf_counter() - started) * 1000
            step = "self-check"
            check = time.perf_counter(); runtime.self_check()
            step = "probes"
            probe = getattr(runtime, "probe_features", None)
            if probe: probe()
            hears = getattr(runtime, "probe_audio", None)   # v6.8.8.9 s7 (A1): the clip's proof at load
            if hears: hears()
            supported = runtime.prime_supported() if hasattr(runtime, "prime_supported") else (hasattr(runtime, "prime"), "")
            state["prime"].update(supported=bool(supported[0]), reason=str(supported[1])[:200])
            state.update(state="ready", identity=runtime.identity, selfCheckMs=(time.perf_counter() - check) * 1000,
                         features=dict(getattr(runtime, "features", {}) or {}))
        except Exception as e:
            state.update(state="failed", error={"code": getattr(e, "code", "runtime-unavailable"), "message": str(e)[:300], "step": step,
                                                "secondsIn": round(time.perf_counter() - started, 1)})
    threading.Thread(target=load, daemon=True).start()
    def terminate(_sig, _frame):
        cancel.set()
        threading.Thread(target=server.shutdown, daemon=True).start()
    signal.signal(signal.SIGTERM, terminate); signal.signal(signal.SIGINT, terminate)
    try: server.serve_forever(poll_interval=0.1)
    finally: server.server_close()


if __name__ == "__main__":
    serve(os.environ.get("LOCAI_WORKER_TOKEN", ""), os.environ.get("LOCAI_QWEN_MODEL_PATH", ""), int(os.environ.get("LOCAI_WORKER_PORT", "0")))
