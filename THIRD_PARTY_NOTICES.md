# Third-party notices

LocAI Studio bundles the following third-party software. Each is used under its
own licence; the notices below are reproduced as those licences require.

---

## docx-preview 0.4.0

- Repository: https://github.com/VolodymyrBaydalka/docxjs
- Licence: Apache License 2.0
- Used for: rendering `.docx` **Original** preview locally in the browser
  (`src/components/DocxOriginalView.tsx`).
- Not used for: parsing, structured extraction, Deep Work indexing, `read_file`,
  or any content the model reads. Those remain LocAI's own extraction path.
- Runs entirely locally; it makes no network or provider call.
- Transitive dependency: `jszip` (MIT).

```
Copyright (c) Volodymyr Baydalka

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
```

## Acorn 8.18.0

Pure JavaScript syntax parser; no execution. Source and API: https://github.com/acornjs/acorn (installed version README).

```text
MIT License

Copyright (C) 2012-2022 by various contributors (see AUTHORS)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

```

## Qwen3-TTS voice pilot (v6.8.6.1, owner-Mac acceptance pending)

- **mlx-audio 0.5.9** — MIT. Pin and API reviewed from its PyPI wheel
  (`mlx_audio-0.5.9.dist-info/METADATA`, Qwen3-TTS implementation).
  <https://github.com/Blaizzy/mlx-audio>
- **Qwen3-TTS** — Apache License 2.0, verified from the official model card's
  `license: apache-2.0` metadata (2026-10-28 UTC). Preset names and descriptions
  come from the official CustomVoice speaker table, including Japanese/Korean.
  <https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice>
- MLX community conversions retain upstream model licensing. The launcher reads
  current repository metadata and sizes; no weights are bundled with LocAI.
  <https://huggingface.co/mlx-community>

Cloning is for voices the owner designed, owns, or has permission to use.

## Managed voice runtime (owner-invoked acquisition)

CPython 3.11.13 uses the Python Software Foundation license: <https://docs.python.org/3.11/license.html>. The pinned Apple Silicon distribution is from python-build-standalone release 20250818: <https://github.com/astral-sh/python-build-standalone/releases/tag/20250818>. Runtime archive and wheel SHA-256 pins are in `scripts/tts-runtime/manifest.json`; installed distributions retain their upstream license metadata. No runtime or model weights are bundled in LocAI.
