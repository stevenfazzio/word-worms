"""Print some of a tank's worms, drawn at random: show.py <how many> <run> ..."""

import json
import random
import sys
from pathlib import Path

for name in sys.argv[2:]:
    run = json.loads((Path("cache/prompt") / f"{name}.json").read_text())
    voc, last = run["vocab"], run["snaps"][max(run["snaps"], key=int)]
    worms = [
        " ".join(voc[i] for i in c["w"])
        for c in last
        if c["alive"] and 5 <= len(c["w"]) <= 14
    ]
    print(f"\n== {name}: {run['opt'].get('prompt') or 'no prompt'}")
    print(
        "\n".join(
            "  " + w
            for w in random.Random(1).sample(worms, min(int(sys.argv[1]), len(worms)))
        )
    )
