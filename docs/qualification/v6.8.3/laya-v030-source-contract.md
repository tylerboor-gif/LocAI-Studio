# Published laya_mlx 0.3.0 source contract

Downloaded via pip without dependencies or installation, solely for source inspection. This is not installed-runtime or inference evidence.

Wheel SHA-256: `6f3be5f292440d80c1c8fb8810ef5e82159a15295bd9894df7e574de325b49c3`.
`laya_mlx/agent.py` SHA-256: `814b28773112c7db2b1bcea6e097c18d9550f56db178ec7181dff0033fbc1773`.

Source `_normalize_question` at lines 187–229 requires nonempty instructions; choice permits unique list labels/dictionary; score requires rubric list; noul criteria are optional false/true descriptions. Prediction at lines 321–344 returns choice label probabilities, score expected zero-based level with index-keyed probabilities and legend, and noul P(true). `confidence` for choice/score is entropy-based; neither it nor the action head is substituted for selected-label probability. No calibration change is made by LocAI.

References: https://pypi.org/project/laya-mlx/0.3.0/ ; https://github.com/mizorewww/laya-mlx ; https://huggingface.co/aac6fef/laya-typed-decisions-mlx . Published source resolves field semantics; owner installed-runtime rerun still required.
