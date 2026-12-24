"""Every text with the nose as it was and with 16 kinds of scent, side by side.

    uv run python experiments/smell/books.py [--md] [--half | --picky]

With --half, the nose of kinds turning about half as hard and sight left at 150 px (<text>_half)
in place of the one with sight at 100 px (<text>_kinds). With --picky, that nose on worms half a
step pickier about what they go for, with food 1.5 times as rich (<text>_picky).

Reads hour-long tanks that experiments/steering/trial.js wrote, measured from minute 20, two of
each: cache/steering/lies/<text>_lies (as it was) and cache/steering/kinds/, with the
word order that experiments/coherence/judge.py gave them. Leaves out what is not there yet.
"""

import json
import statistics as st
import sys
from pathlib import Path

C = Path(__file__).resolve().parents[2] / "cache/steering"
TEXTS = {
    "frank": "Frankenstein",
    "moby": "Moby-Dick",
    "pride": "Pride and Prejudice",
    "leaves": "Leaves of Grass",
    "kingjames": "King James Bible",
    "origin": "Origin of Species",
    "beeton": "Mrs Beeton",
    "tender": "Tender Buttons",
    "smol": "Frankenstein, SmolLM2",
}
FROM = 22  # the first minute whose worms are read for titles and word order
NEW = next((k for k in ("half", "picky") if f"--{k}" in sys.argv), "kinds")
KEYS = ["worms", "len", "kills", "starved", "eatDead", "eatLoose", "fleeLow", "chases"]


def tanks(runs: Path, scores: Path, name: str) -> list[dict]:
    out = []
    for f in sorted(runs.glob(f"{name}_s4[12].json")):
        run = json.loads(f.read_text())
        o = {k: run["o"][k] for k in KEYS}
        said, by_seed = run["vocab"], scores / f"{f.stem}.order.qwen.json"
        worms = [
            [said[t][0].isupper() for t in c["w"]]
            for m, snap in run["snaps"].items()
            for c in snap
            if int(m) >= FROM and c["alive"] and len(c["w"]) >= 5
        ]
        o["titles"] = 100 * st.mean(
            any(w[i] and w[i + 1] and w[i + 2] for i in range(len(w) - 2))
            for w in worms
        )
        if by_seed.exists():
            scored = json.loads(by_seed.read_text())
            adds = [v for w in scored if w["min"] >= FROM for v in w["adds"]]
            o["order"] = st.mean(adds)
        out.append(o)
    return out


def main():
    cols = [*KEYS, "titles", "order"]
    print("| | | " + " | ".join(cols) + " |\n|" + "---|" * (len(cols) + 2))
    gaps = {k: [] for k in cols}
    for key, title in TEXTS.items():
        was = tanks(C / "lies", C / "lies_judged", f"{key}_lies")
        now = tanks(C / "kinds", C / "kinds", f"{key}_{NEW}")
        for label, got in (("as it was", was), ("16 kinds", now)):
            cells = []
            for k in cols:
                v = [o[k] for o in got if k in o]
                d = 2 if k == "order" else 1
                each = (
                    ""
                    if "--md" in sys.argv
                    else f" ({', '.join(f'{x:.{d}f}' for x in v)})"
                )
                cells.append(f"{st.mean(v):.{d}f}{each}" if v else "")
            print(
                f"| {title if label == 'as it was' else ''} | {label} | "
                + " | ".join(cells)
                + " |"
            )
        for k in cols:
            a, b = ([o[k] for o in g if k in o] for g in (was, now))
            if len(a) == len(b) == 2 and key != "smol":
                a, b = st.mean(a), st.mean(b)
                gaps[k].append(
                    b - a if k in ("order", "titles", "fleeLow") else 100 * (b / a - 1)
                )
    print(
        "\nChange over the texts on Pythia (percent; order, titles and fleeLow as they are):"
    )
    for k, v in gaps.items():
        if len(v) > 1:
            print(
                f"  {k}: {st.mean(v):+.2f}, give or take {st.stdev(v) / len(v) ** 0.5:.2f}; each {[round(x, 2) for x in v]}"
            )


if __name__ == "__main__":
    main()
