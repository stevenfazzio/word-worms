"""How many worms hold a little word with a capital it has no reason for, as in "For a man Who Must Of".

    uv run python experiments/sources/stray.py <run> ...      # e.g. shakespeare_none10

Prints, for each run of cache/sources and its seeds 61 and 62 together, the share of living worms of
four words or more, from minute 10, with such a word: not first, and not after a stop.
"""

import json
import sys
from pathlib import Path

DIR = Path(__file__).resolve().parents[2] / "cache/sources"
LITTLE = set(
    "a an the and or but of to in on at by for with from as that which who what when where why how than "
    "then not no nor so if is are was were be been am do does did have has had will would shall should may "
    "might must can could he she it we they you his her their our your my me him them us this these those "
    "upon".split()
)


def stray(words: list[str]) -> int:
    return sum(
        b[0].isupper() and b.rstrip(".,;:!?—").lower() in LITTLE and a[-1] not in ".!?"
        for a, b in zip(words, words[1:])
    )


def main():
    for run in sys.argv[1:]:
        found = []
        for f in sorted(DIR.glob(f"{run}_s6[12].json")):
            d = json.loads(f.read_text())
            found += [
                stray([d["vocab"][w] for w in c["w"]])
                for m, worms in d["snaps"].items()
                if int(m) >= 10
                for c in worms
                if c["alive"] and len(c["w"]) >= 4
            ]
        n = len(found)
        print(
            f"{run:28}{n:6} worms, {100 * sum(x > 0 for x in found) / n:3.0f}% with one or more, "
            f"{100 * sum(x > 1 for x in found) / n:3.0f}% with two"
        )


if __name__ == "__main__":
    main()
