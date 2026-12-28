"""Set the openings of openings.json side by side, from what expect.py wrote, averaged over the texts.

    PYTHONPATH=. uv run python experiments/sources/compare.py [--all]

How much of each score is the opening's and how much the text's; whether `hunt` says anything
about the kills of the tanks that lane.sh ran; then each set, level by level, with the paired
difference between levels where they are the same openings said another way. --all lists every
opening.
"""

import json
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np

HERE = Path(__file__).parent
DIR = HERE.parents[1] / "cache/sources"
KEYS = ["have", "same", "hold1", "hold8", "hunt"]
TESTED = {
    "none": "",
    "dream": "Every night I dream of",
    "advice": "My advice to you is to never",
    "door": "She opened the door and",
}


def main():
    sets = json.loads((HERE / "openings.json").read_text())
    got = {
        f.stem.removeprefix("scores_"): {
            r["opening"]: r
            | (
                {"hold1": r["hold"][0], "hold4": r["hold"][1], "hold8": r["hold"][2]}
                if "hold" in r
                else {}
            )
            for r in json.loads(f.read_text())
        }
        for f in sorted(DIR.glob("scores_*.json"))
    }
    texts, names = list(got), [o for o in next(iter(got.values())) if o]
    print(f"{len(names)} openings on {len(texts)} texts: {', '.join(texts)}\n")
    for k in KEYS:
        X = np.array([[got[t][o][k] for t in texts] for o in names])
        X = X[~np.isnan(X).any(1)]  # a text may never use a word that would lead
        d = X - X.mean()
        o_, t_ = d.mean(1), d.mean(0)
        whole = (d**2).mean()
        print(
            f"{k:6} opening {100 * (o_**2).mean() / whole:3.0f}%  text {100 * (t_**2).mean() / whole:3.0f}%  | "
            + " ".join(f"{t[:6]} {v:.2f}" for t, v in zip(texts, X.mean(0)))
        )

    print("\nagainst the baseline tanks (none, dream, advice, door)")
    for m in ("kills", "carnivory50", "len", "worms"):
        a, b, inside = [], [], []
        for t in texts:
            x = [got[t][o]["hunt"] for o in TESTED.values()]
            y = [
                json.loads((DIR / f"{t}_{n}_s61.json").read_text())["o"][m]
                for n in TESTED
            ]
            a += x
            b += y
            inside.append((np.array(x) - np.mean(x), np.array(y) - np.mean(y)))
        within = np.corrcoef(*(np.concatenate(v) for v in zip(*inside)))[0, 1]
        print(
            f"  hunt with {m}: r {np.corrcoef(a, b)[0, 1]:.2f} over all, {within:.2f} between openings of one text"
        )

    mean = {
        o: {k: np.nanmean([got[t][o][k] for t in texts]) for k in KEYS} for o in names
    }
    tags = {
        o: {
            g: np.mean([got[t][o]["tags"].get(g, 0) for t in texts])
            for g in ("noun", "verb", "past", "ing", "adj", "det", "pron", "other", "?")
        }
        for o in names
    }
    for s, levels in sets.items():
        print(f"\n{s:34}" + "".join(f"{k:>7}" for k in KEYS) + "   leading words are")
        rows = {}
        for level, some in levels.items():
            rows[level] = A = np.array([[mean[o][k] for k in KEYS] for o in some])
            mix = {g: np.mean([tags[o][g] for o in some]) for g in tags[some[0]]}
            most = sorted(mix.items(), key=lambda x: -x[1])[:3]
            print(
                f"{level:34}"
                + "".join(f"{v:7.2f}" for v in A.mean(0))
                + "   "
                + ", ".join(f"{g} {100 * v:.0f}%" for g, v in most)
            )
        if s == "grammar":
            for j, k in enumerate(KEYS):
                g = [A[:, j] for A in rows.values()]
                all_ = np.concatenate(g)
                between = sum(len(v) * (v.mean() - all_.mean()) ** 2 for v in g)
                f = (between / (len(g) - 1)) / (
                    sum(((v - v.mean()) ** 2).sum() for v in g) / (len(all_) - len(g))
                )
                print(
                    f"  {k}: grammar explains {100 * between / ((all_ - all_.mean()) ** 2).sum():.0f}% (F {f:.1f})"
                )
        elif s != "page":
            first, *rest = rows.items()
            for level, A in rest:
                d = A - first[1]
                print(
                    f"  {level} less {first[0]}: "
                    + "  ".join(
                        f"{k} {v:+.2f} ±{e:.2f}"
                        for k, v, e in zip(
                            KEYS, d.mean(0), d.std(0, ddof=1) / len(d) ** 0.5
                        )
                    )
                )
    if "--all" in sys.argv:
        where = defaultdict(list)
        for s, levels in sets.items():
            for level, some in levels.items():
                for o in some:
                    where[o].append(f"{s}/{level}")
        print("\n" + "".join(f"{k:>7}" for k in KEYS) + "  opening -> leading words")
        for o in sorted(names, key=lambda o: -mean[o]["hold8"]):
            lead = defaultdict(float)
            for t in texts:
                for w, p in got[t][o]["leads"]:
                    lead[w] += p / len(texts)
            top = sorted(lead.items(), key=lambda x: -x[1])[:6]
            print(
                "".join(f"{mean[o][k]:7.2f}" for k in KEYS)
                + f"  {o}  [{where[o][0]}] -> "
                + " ".join(f"{w} {100 * p:.0f}" for w, p in top)
            )


if __name__ == "__main__":
    main()
