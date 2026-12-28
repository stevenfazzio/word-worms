"""A blind reading of tanks with different openings: which would you like to watch?

    uv run python experiments/sources/reading.py make
    uv run python experiments/sources/reading.py results "<what the sheet gives to copy>"

make writes cache/sources/reading.html, one card a tank with six of its worms, and which tank
each card is to reading_key.json beside it. A card is rated blind, then shows its opening and is
rated again. No card says what its text was.

How it is to be read, fixed before anyone has read it: an opening's mark is the mean of its two
cards, one for each text, once blind and once with the opening shown. If the two texts' blind marks
do not go together over the openings (r under 0.3), the worms by themselves have not told openings
apart, whatever their order. Marks given with the opening shown are bound to go together, since the
opening can be recognised, so that is no evidence for them. Only openings whose marks are 1.5 or
more apart are called different, blind or shown. Seeing an opening is said to have changed its
tank's mark only if both its cards moved the same way.
"""

import json
import random
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).parent
DIR = HERE.parents[1] / "cache/sources"
TEXTS = ["frankenstein", "leaves_of_grass"]
BASE = ["none", "dream", "advice", "door"]


def make():
    rng, cards, key = random.Random(1227), [], {}
    openings = [*BASE, *json.loads((HERE / "shortlist.json").read_text())]
    jobs = [(t, o) for t in TEXTS for o in openings]
    rng.shuffle(jobs)
    for i, (t, o) in enumerate(jobs, 1):
        run = json.loads((DIR / f"{t}_{o}_s61.json").read_text())
        worms = {
            " ".join(run["vocab"][w] for w in c["w"])
            for m in ("22", "25", "28")
            for c in run["snaps"][m]
            if c["alive"] and len(c["w"]) >= 5
        }
        cards.append([i, rng.sample(sorted(worms), 6), run["opening"]])
        key[i] = [t, o]
    page = (HERE / "sheet.html").read_text()
    told = json.dumps(cards, ensure_ascii=False).replace("<", "\\u003c")
    (DIR / "reading.html").write_text(page.replace("/*CARDS*/[]", told))
    (DIR / "reading_key.json").write_text(json.dumps({"key": key, "cards": cards}))
    print(f"{len(cards)} cards in {DIR / 'reading.html'}")


def results(said: str):
    """said holds card:blind,worms>shown,worms for each card; a card stopped half way has no >."""
    saved = json.loads((DIR / "reading_key.json").read_text())
    cards, blind, shown, liked = {c[0]: c for c in saved["cards"]}, {}, {}, []
    for one in said.split():
        card, rest = one.split(":")
        t, o = saved["key"][card]
        _, worms, opening = cards[int(card)]
        name = opening or "(no opening)"
        picks = []
        for marks, part in zip((blind, shown), rest.split(">")):
            mark, *good = [int(x) for x in part.split(",")]
            marks.setdefault(name, {})[t] = mark
            picks.append(set(good))
        for i in sorted(set.union(*picks)):
            when = "blind" if i in picks[0] else "once shown"
            if len(picks) == 2 and i in picks[0] and i not in picks[1]:
                when = "blind only"
            liked.append(f"  liked ({when}): {worms[i - 1]}  [{name}; {t}]")
    both = [m for m in blind.values() if len(m) == len(TEXTS)]
    if len(both) > 2:
        r = np.corrcoef(*[[m[t] for m in both] for t in TEXTS])[0, 1]
        print(
            f"the two texts' blind marks go together at r {r:.2f} over {len(both)} openings"
        )
    mean = {o: np.mean(list(m.values())) for o, m in (shown | blind).items()}
    print("blind shown  moved")
    for o in sorted(
        blind, key=lambda o: -np.mean(list(shown.get(o, blind[o]).values()))
    ):
        after = shown.get(o, {})
        moved = [after[t] - blind[o][t] for t in after]
        late = f"{np.mean(list(after.values())):5.1f}" if after else "    -"
        print(f"{mean[o]:5.1f} {late}  {moved}  {o}")
    print("\n".join(liked))


if __name__ == "__main__":
    make() if sys.argv[1] == "make" else results(sys.argv[2])
