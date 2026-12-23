"""How much does text put in front of a worm change what the worm wants?

    PYTHONPATH=. uv run python experiments/prompt/shift.py <worms.json> [model] [text]

Takes worms from a finished run (what experiments/steering/trial.js writes), cut to
several lengths, and asks the model what each wants next, alone and with each prompt of
prompts.json before it. No tank is run.
"""

import json
import random
import sys
from pathlib import Path

import numpy as np

from tank import Tank, load_scorer

HERE = Path(__file__).parent
PROMPTS = json.loads((HERE / "prompts.json").read_text())
LENGTHS = [1, 2, 4, 8, 12]


def main():
    run = json.loads(Path(sys.argv[1]).read_text())
    model = sys.argv[2] if len(sys.argv) > 2 else "EleutherAI/pythia-31m"
    text = sys.argv[3] if len(sys.argv) > 3 else "frankenstein"
    tank = Tank(load_scorer(model), model, text, 3000, 8, 0).book()
    p = np.array(tank.init["book"], float)
    p /= p.sum()
    caps = np.array([w[0].isupper() for w in tank.vocab])

    rng = random.Random(0)
    worms = [
        [run["vocab"][i] for i in c["w"]]
        for snap in run["snaps"].values()
        for c in snap
        if c["alive"]
    ]
    names = list(PROMPTS)
    front = {k: tuple(v.split()) for k, v in PROMPTS.items()}
    print(f"{model} on {text}: {len(worms)} worms seen")
    lift = {k: [] for k in names}
    print(
        "words | sd of a craving | level | prompt moves (sd) | own to prompt (sd) | r | carnivory"
    )
    for n in LENGTHS:
        some = rng.sample([w for w in worms if len(w) >= n], 60)
        L = [tuple(w[:n]) for w in some]
        x0 = tank._next_logprobs(L, bs=32) - tank.marg
        d = np.stack(
            [
                tank._next_logprobs([front[k] + c for c in L], bs=32) - tank.marg - x0
                for k in names
            ]
        )  # prompt x worm x word
        for i, k in enumerate(names):
            lift[k].append(d[i])
        mean = lambda a: (a * p).sum(-1)  # noqa: E731  over words as common as the book has them
        sd = lambda a: np.sqrt(mean((a - mean(a)[..., None]) ** 2))  # noqa: E731
        own = d - d.mean(0)  # what is this prompt's and not any prompt's
        carn = lambda x: (np.exp(x) * p * caps).sum(-1) / (np.exp(x) * p).sum(-1)  # noqa: E731
        print(
            f"{n:5d} | {sd(x0).mean():.2f} | {mean(d).mean():+.2f} | {sd(d).mean():.2f} | "
            f"{sd(own).mean():.2f} | {np.mean([np.corrcoef(own[i, a], own[i, b])[0, 1] for i in range(len(names)) for a, b in zip(range(0, 60, 2), range(1, 60, 2))]):.2f} | "
            f"{carn(x0).mean():.2f} -> {carn(x0 + d).mean():.2f}"
        )
    common = p * p.size > 0.3
    seen = np.array(tank.init["book"]) >= 3
    allm = {k: np.concatenate(v).mean(0) for k, v in lift.items()}
    mid = np.mean(list(allm.values()), 0)
    for k in names:
        for what, v in (("low", allm[k] - mid),):
            v = np.where(seen, v, -9)
            seen_words, top = set(), []
            for i in np.argsort(-v):
                w = tank.vocab[i].strip(",.;:!?").lower()
                if w not in seen_words:
                    seen_words.add(w)
                    top.append(f"{w} {v[i]:+.1f}")
                if len(top) == 16:
                    break
            print(f"{k:8s} {', '.join(top)}")
            # by worm length: how much its 100 favourite words are lifted
            best = np.argsort(-v)[:100]
            by = [
                float(
                    (
                        dd[:, best].mean()
                        - np.mean([lift[q][j][:, best].mean() for q in names])
                    )
                )
                for j, dd in enumerate(lift[k])
            ]
            print(
                "         lift of its 100 words at",
                " ".join(f"{n}w {b:+.2f}" for n, b in zip(LENGTHS, by)),
            )
    del common


if __name__ == "__main__":
    main()
