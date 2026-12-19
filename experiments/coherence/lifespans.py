"""How long runs of words stay together, by length and by coherence.

    uv run python experiments/coherence/lifespans.py <group> ... [--judges qwen gemma]

Takes every run of n words in any string, worm or not, at minutes 10, 15 .. 55,
and follows it until one of its own joints breaks. Its worm being torn somewhere
else, eaten or starved ends nothing. Needs `judge.py fit` to have been run.
"""

import numpy as np

from common import Run, arguments, lifespan, ranked, run_files, show

LENGTHS = (2, 3, 4, 6, 8)


def runs_of_words(run: Run, fits: list[dict]) -> dict[int, np.ndarray]:
    """By length: minutes left, whether it ended, the tank's bond, each judge's fit."""
    out = {n: [] for n in LENGTHS}
    for m in range(10, min(56, len(run.rows)), 5):
        for c in run.snaps[str(m)]:
            ends = run.joint_ends(c["w"], 60 * m)
            marks = [c["bonds"]] + [f[run.key(c["w"])] for f in fits]
            for n in LENGTHS:
                for p in range(len(c["w"]) - n + 1):
                    end = min(ends[p : p + n - 1])
                    left = (min(end, run.end) - 60 * m) / 60
                    means = [np.mean(x[p : p + n - 1]) for x in marks]
                    out[n].append((left, np.isfinite(end), *means))
    return {n: np.array(v, float) for n, v in out.items()}


def main():
    ap = arguments(__doc__)
    ap.add_argument("groups", nargs="+")
    ap.add_argument("--judges", nargs="+", default=["qwen"])
    args = ap.parse_args()
    print("median minutes left, lowest fifth -> highest; then mean life, highest over")
    print("lowest fifth, with each run's own figure\n")
    for group in args.groups:
        each = []
        for path in run_files(args.dir, group):
            run = Run(path)
            each.append(
                runs_of_words(run, [run.scores("fit", j)["fit"] for j in args.judges])
            )
        for n in LENGTHS:
            x = np.vstack([e[n] for e in each])
            seed = np.repeat(range(len(each)), [len(e[n]) for e in each])
            z = (x[:, 3:] - x[:, 3:].mean(0)) / x[:, 3:].std(0)  # judges weigh the same
            line = f"{group:10} {n} words ({len(x):5d})"
            for name, by in (("coherence", z.sum(1)), ("the tank's bond", x[:, 2])):
                g = ranked(by, 5)
                low, high = (lifespan(x[g == i, 0], x[g == i, 1])[0] for i in (0, 4))
                ratio = []
                for s in range(len(each)):
                    y, h = x[seed == s], ranked(by[seed == s], 5)
                    a, b = (lifespan(y[h == i, 0], y[h == i, 1])[1] for i in (4, 0))
                    ratio.append(a / b)
                line += f" | by {name} {low:4.1f} -> {high:4.1f}, x{show(ratio)}"
            print(line)


if __name__ == "__main__":
    main()
