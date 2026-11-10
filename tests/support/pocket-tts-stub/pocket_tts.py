# A stand-in for the `pocket_tts` package, so the REAL scripts/locai-pocket-worker.py can run in tests without Pocket or torch.
# While the file named by STUB_WARMUP_FAIL_FLAG exists, the silent warm-up sentence ("Ready.") fails the way a kernel
# initialization failure would (with a path and a long token in the message, to prove the worker sanitizes it).
import os


class TTSModel:
    sample_rate = 24000
    loads = 0

    @classmethod
    def load_model(cls, language=None):
        cls.loads += 1
        return cls()

    def get_state_for_audio_prompt(self, prompt):
        return {"prompt": prompt}

    def generate_audio_stream(self, state, text):
        flag = os.environ.get("STUB_WARMUP_FAIL_FLAG", "")
        if text == "Ready." and flag and os.path.exists(flag):
            raise RuntimeError("kernel init failed in /Users/ty/locai-pocket/.venv/lib/python3.13/site-packages/torch/_ops.so " + "A" * 80)
        for _ in range(3):
            yield [0.1] * 4800
