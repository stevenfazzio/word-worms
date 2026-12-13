"""Build the aquarium: a recorded soup run, replayed in the browser as swimming chains of words.

PYTHONPATH=. uv run python experiments/aquarium.py aq1    # writes experiments/out/aquarium.html

The page is self-contained (the run is inlined). The soup itself has no space
in it, so where the chains swim is staging: the page reads a few ticks ahead
and steers each hunter towards the chain it is about to graft or bite.
"""

import argparse
import hashlib
import json
from pathlib import Path

from bonds import TITLES
from colors import word_styles

HERE = Path(__file__).parent
CACHE = HERE.parent / "cache"
OUT = HERE / "out"  # generated pages, not tracked


def replay(d: dict) -> None:
    """Check that the event record rebuilds the run's final world exactly."""
    n = len(d["words"])
    left, right, bond = [-1] * n, [-1] * n, [None] * n
    for ch in d["init"]["chains"]:
        for a, b in zip(ch, ch[1:]):
            right[a], left[b] = b, a
    for a, v in d["init"]["bonds"]:
        bond[a] = v
    for tick in d["events"]:
        for e in tick["ev"]:
            if e[0] == "s":
                assert right[e[1]] >= 0, e
                bond[e[1]] = e[2]
                continue
            if e[0] == "x":
                a, b = e[1], right[e[1]]
            else:
                a, b = left[e[2]], e[2]  # a bite frees b from the word before it
            if e[0] != "g":
                assert a >= 0 and b >= 0, e
                right[a], left[b], bond[a] = -1, -1, None
            if e[0] != "x":
                a, b, v = e[1:]
                assert right[a] == -1 and left[b] == -1, e
                right[a], left[b], bond[a] = b, a, v
    final = {tuple(c["ids"]): c["bonds"] for c in d["final"]}
    chains = set()
    for i in range(n):
        if left[i] == -1:
            ch = [i]
            while right[ch[-1]] >= 0:
                ch.append(right[ch[-1]])
            chains.add(tuple(ch))
    assert chains == set(final), "replayed chains differ from the run's final world"
    for ch, bonds in final.items():
        assert all(abs(bond[a] - v) < 0.011 for a, v in zip(ch, bonds)), (
            "replayed bonds differ"
        )


def styles_for(words: list[str]) -> dict:
    """Colours for these words, cached (the embedding model is slow to load)."""
    key = hashlib.sha1(" ".join(sorted(set(words))).encode()).hexdigest()[:12]
    path = CACHE / f"styles_{key}.json"
    if not path.exists():
        path.write_text(json.dumps(word_styles(words)))
    return json.loads(path.read_text())


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("run")
    ap.add_argument("--out", default="aquarium.html")
    args = ap.parse_args()
    d = json.loads((CACHE / f"soup_{args.run}.json").read_text())
    replay(d)
    cfg, temps = d["config"], [t["T"] for t in d["events"]]
    data = {
        "meta": {
            "title": TITLES.get(cfg["text"], cfg["text"])
            if cfg["source"] == "book"
            else "everyday English",
            "theta": round(cfg["theta"], 3),
            "real": round(d["calib"]["real_median"], 3),
            "tmin": min(temps),
            "tmax": max(temps),
            "season": cfg["season"],
        },
        "words": d["words"],
        "styles": styles_for(d["words"]),
        "init": d["init"],
        "ticks": d["events"],
    }
    blob = json.dumps(data, separators=(",", ":")).replace("</", "<\\/")
    page = (HERE / "aquarium_template.html").read_text().replace("__DATA__", blob)
    OUT.mkdir(exist_ok=True)
    (OUT / args.out).write_text(page)
    n_ev = sum(len(t["ev"]) for t in d["events"])
    print(
        f"wrote {OUT / args.out}: {len(d['words'])} words, {len(d['events'])} ticks, {n_ev:,} events, {len(page) // 1024} KB"
    )


if __name__ == "__main__":
    main()
