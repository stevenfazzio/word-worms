"""The tank's own bond for the same joints under four models.

    PYTHONPATH=. uv run python experiments/reading/joints.py sample
    PYTHONPATH=. uv run python experiments/reading/joints.py score pythia|smol|qwen|gemma

`sample` takes 1,200 joints of living worms from saved tanks (experiments/smell). `score`
scores those, and the test's own joints once read.py has picked them, leaving out what is
already scored. The formula and its reference contexts are the tank's; the correction for
length and the line between weak and strong are worked out for each model afresh. Gemma
takes several minutes the first time, the others one or two. Everything goes to
cache/reading/.
"""

import json
import random
import sys
import time
from pathlib import Path

import numpy as np
import torch

import score
from bonds import general_sentences
from score import Scorer
from tank import SPAN, Bonds, K, printed

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "cache" / "reading"
ITEMS = Path(__file__).parent / "items.json"
TANKS = [ROOT / f"cache/smell/base_s{s}.json" for s in (51, 52, 53)]
MODELS = {
    "pythia": "EleutherAI/pythia-31m",
    "smol": "HuggingFaceTB/SmolLM2-135M",
    "qwen": "Qwen/Qwen2.5-0.5B",
    "gemma": "google/gemma-2-2b",
}
LENGTHS = [1, 2, 3, 4, 6, 8, 12, 16]  # words before a joint, for the correction


def key(j: dict) -> str:
    return " ".join(j["L"]) + " | " + " ".join(j["R"])


def sample(n: int = 1200) -> None:
    pool = {}
    for path in TANKS:
        run = json.loads(path.read_text())
        for snap in run["snaps"].values():
            for c in snap:
                w = [run["vocab"][run["type"][x]] for x in c["w"]]
                for i in range(1, len(w) if c["alive"] else 0):
                    j = {"L": w[:i], "R": w[i : i + K]}
                    pool.setdefault(key(j), j)
    got = random.Random(1).sample(list(pool.values()), n)
    (OUT / "joints.json").write_text(json.dumps(got))
    print(f"{n} of {len(pool)} joints")


class Batched(Bonds):
    def tail_logprobs(self, seqs, offs, nexts=(), cols=None, bs=128):
        out = []
        for a in range(0, len(seqs), 4096):
            out += super().tail_logprobs(seqs[a : a + 4096], offs[a : a + 4096], bs=bs)[
                0
            ]
            torch.mps.empty_cache()
        return out, []


def load(name: str) -> Scorer:
    device = "mps" if torch.backends.mps.is_available() else "cpu"
    if name != "gemma":
        return Scorer(MODELS[name], device, 128)
    whole = score.AutoModelForCausalLM

    class Half:  # at half precision from the start, so that it never needs 10 GB
        @staticmethod
        def from_pretrained(m, **k):
            return whole.from_pretrained(m, **(k | {"dtype": torch.bfloat16}))

    score.AutoModelForCausalLM = Half
    sc = Scorer(MODELS[name], device, 48)
    # Gemma caps its logits after the vocabulary layer, which `Bonds` calls by itself
    cap, head = sc.model.config.final_logit_softcapping, sc.head
    sc.head = lambda h: cap * torch.tanh(head(h).float() / cap)
    return sc


def scale(b: Bonds) -> dict:
    """What length alone adds to a bond, against three words each side, and where real
    joints and random grafts sit on that scale."""
    rng = random.Random(3)
    forms = [[f for f, _ in printed(s)] for s in general_sentences()]
    long = [s for s in forms if len(s) >= SPAN + K]
    real, grafts = [], []
    for _ in range(100):
        s = rng.choice(long)
        real.append((s, rng.randrange(SPAN, len(s) - K + 1)))
    cut = [
        (tuple(s[i - n : i]), tuple(s[i : i + r]))
        for n in LENGTHS
        for r in range(1, K + 1)
        for s, i in real
    ]
    v = np.array(b.pmi(cut)).reshape(len(LENGTHS), K, -1)
    full = v[LENGTHS.index(K), K - 1]
    for _ in range(150):
        a, c = rng.sample(forms, 2)
        i, j = rng.randrange(K, len(a)), rng.randrange(len(c) - K + 1)
        grafts.append((tuple(a[i - K : i]), tuple(c[j : j + K])))
    return {
        "edge": (v - full).mean(2).tolist(),
        "real_median": float(np.median(full)),
        "graft_median": float(np.median(b.pmi(grafts))),
    }


def score_all(name: str) -> None:
    t, path = time.time(), OUT / f"{name}.json"
    out = json.loads(path.read_text()) if path.exists() else {"pmi": {}}
    joints = json.loads((OUT / "joints.json").read_text())
    if ITEMS.exists():
        joints += json.loads(ITEMS.read_text())
    want = {key(j): j for j in joints if key(j) not in out["pmi"]}
    if want or "edge" not in out:
        calib = ROOT / "cache" / "tank_calib_v4_eleutherai--pythia-31m_s0.json"
        c = json.loads(calib.read_text())  # the contexts are the same for every model
        b = Batched(load(name), c["contexts"], c["weights"])
        got = b.pmi([(tuple(j["L"]), tuple(j["R"])) for j in want.values()])
        out["pmi"].update(zip(want, got))
        if "edge" not in out:
            out |= scale(b)
        path.write_text(json.dumps(out))
    print(f"{name}: {len(want)} new, {len(out['pmi'])} in all, {time.time() - t:.0f} s")


def bonds(name: str, joints: list[dict]) -> np.ndarray:
    """Each joint's bond on a scale where 0 is a random graft and 1 a real joint, so
    that 0.5 is the line between weak and strong."""
    s = json.loads((OUT / f"{name}.json").read_text())
    at, edge = np.log(LENGTHS), np.array(s["edge"])
    out = []
    for j in joints:
        n = np.log(min(len(j["L"]), SPAN))
        shift = np.interp(n, at, edge[:, len(j["R"]) - 1])
        out.append(s["pmi"][key(j)] - shift)
    lo, hi = s["graft_median"], s["real_median"]
    return (np.array(out) - lo) / (hi - lo)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    if sys.argv[1] == "sample":
        sample()
    else:
        score_all(sys.argv[2])
