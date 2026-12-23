"""How much of what worms are made of is their prompt's own kind of word?

    PYTHONPATH=. uv run python experiments/prompt/topic.py <run> ...      (names in cache/prompt)

A prompt's own words are those it makes at least e times likelier than the other prompts do
on average, by the tank's model. Shares are of words, in worms and in loose words, over the
last two snapshots; each line gives every prompt's words, so that a prompt can be compared
with the others and with a tank that had none.
"""

import json
import sys
from pathlib import Path

import numpy as np

CACHE = Path(__file__).resolve().parents[2] / "cache" / "prompt"
PROMPTS = json.loads((Path(__file__).parent / "prompts.json").read_text())
TRIED = ["sea", "love", "god", "science"]


def lifts():
    path = CACHE / "lifts.json"
    if not path.exists():
        from serve import Prompted
        from tank import load_scorer

        m = "EleutherAI/pythia-31m"
        t = Prompted(load_scorer(m), m, "frankenstein", 3000, 8, 0)
        t.book()
        path.write_text(
            json.dumps({k: t.lift(tuple(PROMPTS[k].split())).tolist() for k in TRIED})
        )
    return np.array([json.loads(path.read_text())[k] for k in TRIED])


def main():
    a = lifts()
    own = a - a.mean(0) > 1
    print(
        f"{'% of words that are':22s}"
        + "".join(f"{k + ' (loose)':>18s}" for k in TRIED)
        + "   words/worms"
    )
    for name in sys.argv[1:]:
        run = json.loads((CACHE / f"{name}.json").read_text())
        last = [c for m in ("13", "16") for c in run["snaps"][m]]
        worms = np.array([i for c in last if c["alive"] for i in c["w"]])
        loose = np.array(
            [c["w"][0] for c in last if not c["alive"] and len(c["w"]) == 1]
        )
        cells = "".join(
            f"{100 * own[k][worms].mean():9.1f} ({100 * own[k][loose].mean():5.1f})".rjust(
                18
            )
            for k in range(4)
        )
        print(f"{name:22s}{cells}   {len(worms)}")


if __name__ == "__main__":
    main()
