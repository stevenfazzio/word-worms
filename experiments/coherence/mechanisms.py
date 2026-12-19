"""What each part of the tank does for coherence, and what life in it is like.

    uv run python experiments/coherence/mechanisms.py <group> ...

Prints, for each group of runs, minutes 11 on: the population; what order adds
(after `judge.py order`); how coherent words are when bitten, when swallowed and
while they last, and what each way of breaking does about it (after `judge.py
fit`); and whether coherence belongs to worms or only to joints.
"""

import numpy as np

from common import Run, arguments, ranked, run_files, show

POPULATION = {
    "worms": "worms",
    "meanLen": "words in a worm",
    "hunters": "hunters",
    "hunt": "chases a minute",
    "kill": "kills a minute",
    "death": "starved a minute",
}
CAUSES = {"decay": "dead strings decaying", "snap": "living worms snapping"}
TORN = "torn while hunted or eaten"


def population(run: Run) -> dict:
    late = [r for r in run.rows if r["min"] > 10]
    out = {name: np.mean([r[k] for r in late]) for k, name in POPULATION.items()}
    starved = {}
    for x in run.deaths:
        starved.setdefault(x["words"][0], []).append(x["t"])
    meals = np.array(
        [
            (x["v"], any(0 < t - x["t"] <= 120 for t in starved.get(x["L"][0], ())))
            for x in run.made
            if 600 < x["t"] < run.end - 120 and x["m"] == 1
        ]
    )
    third = ranked(meals[:, 0], 3)
    for i, name in ((0, "worst"), (2, "best")):
        share = 100 * meals[third == i, 1].mean()
        out[f"% starved within 2 min of a {name}-fitting meal"] = share
    return out


def order(run: Run, worms: list[dict]) -> dict:
    out = {}
    for lo, hi in ((9, 30), (31, 60)):
        if some := [w["adds"] for w in worms if lo <= w["min"] <= hi]:
            out[f"order adds, minutes {lo}-{hi}"] = np.concatenate(some).mean()
    return out


def selection(run: Run, scored: dict) -> dict:
    fit, minutes = scored["fit"], len(run.rows) - 10
    late = [c for m, snap in run.snaps.items() if int(m) > 10 for c in snap]
    joints = np.array([j for c in late for j in zip(c["bonds"], fit[run.key(c["w"])])])
    kept, spat = (sum(x["t"] > 600 for x in v) for v in (run.made, run.spat))
    mean = {k: np.mean([f for _, f in scored[k]]) for k in ("random", "made", "spat")}
    standing = joints[:, 1].mean()
    out = {
        "fit: a random word after a worm": mean["random"],
        "fit: bitten": (mean["made"] * kept + mean["spat"] * spat) / (kept + spat),
        "fit: swallowed": mean["made"],
        "fit: standing": standing,
        "the tank's bond, standing": joints[:, 0].mean(),
        "correlation of the two, standing": np.corrcoef(joints.T)[0, 1],
    }
    # A cause lifts the standing mean by how many joints it breaks, times how far
    # below that mean they are. Direct effects only: nothing was switched off.
    lift, count = {}, {}
    for x in run.broke:
        if x["t"] > 600 and "w" in x:
            name = CAUSES.get(x["why"], TORN)
            gap = standing - fit[run.key(x["w"])][x["j"]]
            lift[name] = lift.get(name, 0) + gap
            count[name] = count.get(name, 0) + 1
    for name in (*CAUSES.values(), TORN):
        out[f"broken a minute: {name}"] = count[name] / minutes
        out[f"  % of the selection: {name}"] = 100 * lift[name] / sum(lift.values())
    return out | worm_or_joint(run, fit) | swimming(run, fit)


def worm_or_joint(run: Run, fit: dict) -> dict:
    """Of the spread in joints' fit, the share that lies between worms."""
    shares = []
    for m in range(10, len(run.rows) + 1, 5):
        worms = [c["w"] for c in run.snaps[str(m)] if c["alive"] and len(c["w"]) >= 5]
        f = [np.array(fit[run.key(w)]) for w in worms]
        # joints are compared with others at the same place in a worm
        place = [
            np.mean([v[i] for v in f if len(v) > i]) for i in range(max(map(len, f)))
        ]
        f = [v - place[: len(v)] for v in f]
        n, mean = np.array([len(v) for v in f]), np.array([v.mean() for v in f])
        between = (n * (mean - np.concatenate(f).mean()) ** 2).sum() / (len(f) - 1)
        within = sum(((v - a) ** 2).sum() for v, a in zip(f, mean)) / (n.sum() - len(f))
        size = (n.sum() - (n**2).sum() / n.sum()) / (len(f) - 1)
        shares.append((between - within) / (between + (size - 1) * within))
    return {"% of the spread in fit between worms": 100 * np.mean(shares)}


def swimming(run: Run, fit: dict) -> dict:
    """The most coherent third of worms against the least, at the same length."""
    speed, third = [], []
    worms = [
        c for m in range(11, len(run.rows) + 1) for c in run.snaps[str(m)] if c["alive"]
    ]
    size = np.array([len(c["w"]) for c in worms])
    for n in range(5, 15):
        some = [c for c, k in zip(worms, size) if k == n]
        third += list(
            ranked(np.array([np.mean(fit[run.key(c["w"])]) for c in some]), 3)
        )
        speed += [16 + (70 - 16) * c["phi"] for c in some]  # speedMin, speed
    speed, third = np.array(speed), np.array(third)
    gain = speed[third == 2].mean() / speed[third == 0].mean() - 1
    return {"% faster, most coherent third (5-14 words)": 100 * gain}


def main():
    ap = arguments(__doc__)
    ap.add_argument("groups", nargs="+")
    ap.add_argument("--judge", default="qwen")
    args = ap.parse_args()
    table: dict[str, dict[str, list]] = {}
    for group in args.groups:
        for path in run_files(args.dir, group):
            run = Run(path)
            got = population(run)
            if worms := run.scores("order", args.judge):
                got |= order(run, worms)
            if scored := run.scores("fit", args.judge):
                got |= selection(run, scored)
            for name, v in got.items():
                table.setdefault(name, {}).setdefault(group, []).append(v)
    print(f"{'':52}" + "".join(f"{g:>33}" for g in args.groups))
    for name, by in table.items():
        cells = (show(by[g]) if g in by else "" for g in args.groups)
        print(f"{name:52}" + "".join(f"{c:>33}" for c in cells))


if __name__ == "__main__":
    main()
