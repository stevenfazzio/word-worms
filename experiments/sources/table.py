"""How the eight texts and three openings differ, from the tanks lane.sh ran.

    PYTHONPATH=. uv run python experiments/sources/table.py [--worms N]

For each measure: every text by every opening; how much of the variation is the text's, the
opening's and neither's; and how far two like tanks differ (no opening, seeds 61 and 62).
Then how the measures go with what can be counted in a text without a tank. Word order is
there once experiments/coherence/judge.py has scored the runs (order <group> --dir cache/sources).
--worms N prints N living worms from the last snapshot of each tank, drawn at random.
"""

import json
import random
import sys
from collections import Counter
from pathlib import Path

import numpy as np

from bonds import TEXTS, text_sentences

DIR = Path(__file__).resolve().parents[2] / "cache/sources"
OPENINGS = ["none", "dream", "advice", "door"]
MEASURES = {  # name: decimals
    "worms": 0,
    "len": 1,
    "kills": 1,
    "carnivory50": 1,
    "chases": 0,
    "starved": 1,
    "eatLoose": 0,
    "eatDead": 1,
    "births": 1,
    "distinct": 0,
    "order": 2,
}


def load() -> dict:
    out = {}
    for f in DIR.glob("*_s6[12].json"):
        if len(f.suffixes) > 1:
            continue
        run = json.loads(f.read_text())
        text, opening = f.stem[:-4].rsplit("_", 1)
        scored = f.with_suffix(".order.qwen.json")
        if scored.exists():
            adds = [v for w in json.loads(scored.read_text()) for v in w["adds"]]
            run["o"]["order"] = float(np.mean(adds))
        out[text, opening, int(f.stem[-2:])] = run
    return out


def counted(text: str) -> dict:
    """What a text is like, in percent, over the sentences a tank draws on."""
    sents = [s for s in text_sentences(text) if len(s["words"]) >= 4]
    words = [w for s in sents for w in s["words"]]
    kinds, starts = Counter(words), Counter(s["words"][0] for s in sents if s["starts"])
    p = np.array(list(starts.values())) / sum(starts.values())
    return {
        "capitals": 100 * sum(w[0].isupper() for w in words) / len(words),
        "sentence starts": 100 * sum(starts.values()) / len(words),
        "commonest start": 100 * p.max(),
        "distinct words": len(kinds),
        "top 100 words": 100 * sum(n for _, n in kinds.most_common(100)) / len(words),
    }


def main():
    runs = load()
    texts = [t for t in TEXTS if any(k[0] == t for k in runs)]
    print(f"{len(runs)} tanks")
    whole = [t for t in texts if all((t, o, 61) in runs for o in OPENINGS)]
    for m, d in MEASURES.items():
        if not all(m in r["o"] for r in runs.values()):
            continue
        print(f"\n{m:16}" + "".join(f"{o:>9}" for o in ("none", *OPENINGS)))
        for t in texts:
            row = [runs.get((t, "none", 62))]
            row += [runs.get((t, o, 61)) for o in OPENINGS]
            print(
                f"{t:16}"
                + "".join(f"{r['o'][m]:9.{d}f}" if r else " " * 9 for r in row)
            )
        if len(whole) > 1:
            X = np.array([[runs[t, o, 61]["o"][m] for o in OPENINGS] for t in whole])
            dev = X - X.mean()
            text = len(OPENINGS) * (dev.mean(1) ** 2).sum()
            opening = len(whole) * (dev.mean(0) ** 2).sum()
            both = (dev**2).sum()
            like = [
                abs(runs[t, "none", 61]["o"][m] - runs[t, "none", 62]["o"][m])
                for t in texts
                if (t, "none", 62) in runs and (t, "none", 61) in runs
            ]
            print(
                f"text {100 * text / both:.0f}%, opening {100 * opening / both:.0f}%, neither {100 * (both - text - opening) / both:.0f}%"
                + (
                    f"; two like tanks differ by {np.mean(like):.{d + 1}f}"
                    if like
                    else ""
                )
            )
    facts = {t: counted(t) for t in texts}
    print("\ncorrelation over the texts with", ", ".join(facts[texts[0]]))
    for m in MEASURES:
        for o in ("none", "with"):
            y = [
                [
                    r["o"].get(m, np.nan)
                    for k, r in runs.items()
                    if k[0] == t and k[1] in (["none"] if o == "none" else OPENINGS[1:])
                ]
                for t in texts
            ]
            if not all(y) or len(texts) < 4 or np.isnan(sum(map(sum, y))):
                continue
            y = [np.mean(v) for v in y]
            r = [
                np.corrcoef([facts[t][f] for t in texts], y)[0, 1]
                for f in facts[texts[0]]
            ]
            print(f"{m:12} {o:5}" + "".join(f"{v:8.2f}" for v in r))
    for t in texts:
        print(f"{t:16}" + "".join(f"  {k} {v:.1f}" for k, v in facts[t].items()))
    if "--worms" in sys.argv:
        n, rng = int(sys.argv[sys.argv.index("--worms") + 1]), random.Random(5)
        for (t, o, s), r in sorted(runs.items()):
            if s == 62:
                continue
            last = r["snaps"][max(r["snaps"], key=int)]
            worms = [w["w"] for w in last if w["alive"] and len(w["w"]) >= 5]
            print(f"\n{t}, {r['opening'] or 'no opening'}")
            for w in rng.sample(worms, min(n, len(worms))):
                print("   ", " ".join(r["vocab"][i] for i in w))


if __name__ == "__main__":
    main()
