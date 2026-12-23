"""How different are a tank's worms from one another?

    PYTHONPATH=. uv run python experiments/prompt/variety.py <run> ...

same k   how often two worms drawn at random begin with the same k words, in % (low is varied)
after    the same for the words after the first alone: two worms' second to fourth words
alike    mean likeness of two worms' meanings (cosine, Qwen3-Embedding-0.6B, less what the
         tank with the first name has)
fit      how much likelier SmolLM2, which took no part, finds a worm's first four words after
         the opening than after none, per word: do they go on from it?
flow     its log-likelihood per word of the worm after the opening
Worms of four words or more, of minutes 10, 13 and 16, each string once.
"""

import json
import sys
from collections import Counter
from pathlib import Path

import numpy as np
import torch
from transformers import AutoModel, AutoTokenizer

from score import Scorer

RUNS = Path(__file__).resolve().parents[2] / "cache" / "prompt"
DEV = "mps" if torch.backends.mps.is_available() else "cpu"


def same(keys):
    n = len(keys)
    return 100 * sum(c * (c - 1) for c in Counter(keys).values()) / (n * (n - 1))


@torch.no_grad()
def embed(texts):
    name = "Qwen/Qwen3-Embedding-0.6B"
    tok, net = (
        AutoTokenizer.from_pretrained(name, padding_side="left"),
        AutoModel.from_pretrained(name, dtype=torch.float16).to(DEV),
    )
    out = []
    for i in range(0, len(texts), 32):
        x = tok(texts[i : i + 32], padding=True, return_tensors="pt").to(DEV)
        out.append(
            torch.nn.functional.normalize(
                net(**x).last_hidden_state[:, -1].float(), dim=-1
            ).cpu()
        )
    return torch.cat(out).numpy()


def main():
    runs = {}
    for name in sys.argv[1:]:
        r = json.loads((RUNS / f"{name}.json").read_text())
        worms = {
            tuple(r["vocab"][i].strip(",.;:!?—").lower() for i in c["w"])
            for s in r["snaps"].values()
            for c in s
            if c["alive"] and len(c["w"]) >= 4
        }
        whole = sorted(
            {
                tuple(r["vocab"][i] for i in c["w"])
                for s in r["snaps"].values()
                for c in s
                if c["alive"] and len(c["w"]) >= 4
            }
        )
        np.random.default_rng(0).shuffle(whole)
        runs[name] = (r, sorted(worms), [list(w) for w in whole[:160]])
    vecs = {k: embed([" ".join(w) for w in v[2]]) for k, v in runs.items()}
    if DEV == "mps":
        torch.mps.empty_cache()
    sc = Scorer("HuggingFaceTB/SmolLM2-135M", DEV, 32)
    print(
        f"{'run':16s} worms | same 1    2    3 | after 1st | alike |  fit  flow | top heads"
    )
    for name, (r, worms, whole) in runs.items():
        e = vecs[name]
        n = len(e)
        alike = ((e @ e.T).sum() - n) / (n * (n - 1))
        front = (r["opt"].get("opening") or "").split()
        a = [
            x[len(front) : len(front) + 4]
            for x in sc.word_logprobs([front + w for w in whole])
        ]
        full = [
            np.mean(x[len(front) :])
            for x in sc.word_logprobs([front + w for w in whole])
        ]
        b = [x[:4] for x in sc.word_logprobs(whole)]
        heads = Counter(w[0] for w in worms).most_common(5)
        print(
            f"{name:16s} {len(worms):5d} | {same([w[:1] for w in worms]):5.1f} {same([w[:2] for w in worms]):5.2f} {same([w[:3] for w in worms]):5.3f} | "
            f"{same([w[1:3] for w in worms]):9.3f} | {alike:.3f} | {np.mean(a) - np.mean(b):+.2f} {np.mean(full):5.2f} | "
            + " ".join(f"{h} {100 * k / len(worms):.0f}%" for h, k in heads),
            flush=True,
        )


if __name__ == "__main__":
    main()
