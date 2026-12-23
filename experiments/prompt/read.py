"""Can a reader tell which prompt a tank had?

    PYTHONPATH=. uv run python experiments/prompt/read.py <run> ...      (names in cache/prompt)

A model that took no part (SmolLM2-135M; the tanks are Pythia's) reads worms of four words or more, with
each prompt in front and with none. `told` is how often the tank's own prompt is the one,
of those tried, that helps it most with the worm (chance is 1 in 4); `helps` is by how much
per word; `order` is what the worm's words gain by their order (shuffled, no prompt).
"""

import json
import random
import sys
from pathlib import Path

import numpy as np
import torch

from score import Scorer

HERE = Path(__file__).parent
RUNS = HERE.parents[1] / "cache" / "prompt"
PROMPTS = json.loads((HERE / "prompts.json").read_text())
TRIED = ["sea", "love", "god", "science"]


def main():
    sc = Scorer(
        "HuggingFaceTB/SmolLM2-135M",
        "mps" if torch.backends.mps.is_available() else "cpu",
        64,
    )
    total = lambda seqs, skip: np.array([sum(r[skip:]) for r in sc.word_logprobs(seqs)])  # noqa: E731
    print(
        f"{'run':18s} worms len hunters kills starved | told  helps  order | same for loose words"
    )
    for name in sys.argv[1:]:
        rng, run = random.Random(0), json.loads((RUNS / f"{name}.json").read_text())
        o, voc = run["o"], run["vocab"]
        own = next((k for k in TRIED if PROMPTS[k] == run["opt"].get("prompt")), None)
        last = [c for m in ("13", "16") for c in run["snaps"][m]]
        worms = sorted(
            {
                tuple(voc[i] for i in c["w"])
                for c in last
                if c["alive"] and len(c["w"]) >= 4
            }
        )
        worms = [list(w) for w in rng.sample(worms, min(80, len(worms)))]
        loose = [voc[c["w"][0]] for c in last if not c["alive"] and len(c["w"]) == 1]
        fake = [
            rng.sample(loose, len(w)) for w in worms
        ]  # as many loose words, for what the water alone says
        out = []
        for some in (worms, fake):
            n = np.array([len(w) for w in some])
            base = total(some, 0)
            gain = np.array(
                [
                    total(
                        [PROMPTS[k].split() + w for w in some], len(PROMPTS[k].split())
                    )
                    - base
                    for k in TRIED
                ]
            )
            gain = (gain - gain.mean(0)) / n
            share = np.bincount(gain.argmax(0), minlength=4) / len(some)
            i = TRIED.index(own) if own else None
            out.append((share[i], gain[i].mean()) if own else (np.nan, np.nan))
            if not own:
                print("   no prompt, told as", dict(zip(TRIED, share.round(2))))
        mixed = [[w[0]] + rng.sample(w[1:], len(w) - 1) for w in worms]
        nn = sum(len(w) - 1 for w in worms)
        order = (total(worms, 1).sum() - total(mixed, 1).sum()) / nn
        (a, b), (c, d) = out
        print(
            f"{name:18s} {o['worms']:5d} {o['len']:3.1f} {o['hunters']:7.1f} {o['kills']:5.1f} {o['starved']:7.1f} | "
            f"{a:4.0%} {b:+.2f}  {order:+.2f} | {c:4.0%} {d:+.2f}",
            flush=True,
        )


if __name__ == "__main__":
    main()
