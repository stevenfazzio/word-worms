"""Have a language model that takes no part in the tank read what the tank made.

    PYTHONPATH=. uv run python experiments/coherence/judge.py fit <group> ...
    PYTHONPATH=. uv run python experiments/coherence/judge.py order <group> ...
    PYTHONPATH=. uv run python experiments/coherence/judge.py book <group>

fit    for every joint, how much likelier its second word is after its string so
       far than after as many random words from the tank. Works from two words up.
order  for every worm of five words or more, every third minute: each word's
       log-probability, less that of whatever word stands there when the worm is
       shuffled (its first word kept). The mean is what language_model.md calls "what
       their order adds".
book   the fit of the sentences the tank's words were taken from, and, with a
       tank.py running on --tank, the bonds the tank would give them.

A judge is slow on a laptop's graphics chip and grows with use, so score a few
runs to a process. Two judges agree only about 0.5 joint by joint: use both
before saying anything about single joints.
"""

import json
import random
import urllib.request

import numpy as np
import torch

from common import Run, arguments, run_files
from score import Scorer

# name: (model, lengths of random context, how many draws of each)
JUDGES = {
    "qwen": ("Qwen/Qwen2.5-0.5B", [1, 2, 4, 8, 16], 6),
    "gemma": ("google/gemma-2-2b", [1, 4, 16], 4),
}
BITES = 6000  # bites scored per run, of each kind


class Judge:
    def __init__(self, name: str, folder):
        self.name, self.folder = name, folder
        model, self.lengths, self.draws = JUDGES[name]
        self.scorer = Scorer(model, "cpu", 32 if name == "gemma" else 64)
        net = self.scorer.model
        if name == "gemma":  # too large for the chip at full precision
            net = net.to(torch.bfloat16)
            net.register_forward_hook(lambda m, a, out: self._full(out))
        if torch.backends.mps.is_available():
            net.to("mps")
            self.scorer.device = "mps"

    @staticmethod
    def _full(out):
        out.logits = out.logits.float()
        return out

    def read(self, seqs: list[list[str]]) -> list[list[float]]:
        out = [None] * len(seqs)
        order = sorted(range(len(seqs)), key=lambda i: len(seqs[i]))
        for a in range(0, len(order), 1024):
            some = order[a : a + 1024]
            for i, r in zip(some, self.scorer.word_logprobs([seqs[i] for i in some])):
                out[i] = r
            if torch.backends.mps.is_available():
                torch.mps.empty_cache()
        return out

    def by_chance(self, run: Run) -> np.ndarray:
        """Each word's log-probability after 1, 2, 4 ... random words of the tank."""
        path = self.folder / f"chance.{self.name}.json"
        if path.exists():
            saved = json.loads(path.read_text())
            if saved["vocab"] == run.vocab:
                return np.array(saved["chance"])
        rng = random.Random(7)
        pool = [run.vocab[t] for t in run.type]
        seqs = [
            rng.choices(pool, k=n) + [w]
            for w in run.vocab
            for n in self.lengths
            for _ in range(self.draws)
        ]
        got = np.array([r[-1] for r in self.read(seqs)])
        got = got.reshape(len(run.vocab), len(self.lengths), self.draws).mean(2)
        path.write_text(
            json.dumps({"vocab": run.vocab, "chance": got.round(3).tolist()})
        )
        return got

    def fit(self, run: Run, strings: list[tuple]) -> list[list[float]]:
        """`strings` are tuples of word types."""
        chance, at = self.by_chance(run), np.log2(self.lengths)
        got = self.read([[run.vocab[t] for t in s] for s in strings])
        return [
            [
                round(float(r[i] - np.interp(np.log2(i), at, chance[s[i]])), 2)
                for i in range(1, len(s))
            ]
            for s, r in zip(strings, got)
        ]


def score_fit(judge: Judge, run: Run, standing_only: bool) -> dict:
    types = lambda words: tuple(run.type[w] for w in words)  # noqa: E731
    if standing_only:  # what lifespans.py needs
        want = {
            types(c["w"]) for m in range(10, 56, 5) for c in run.snaps.get(str(m), [])
        }
        bites = {}
    else:
        want = {types(c["w"]) for snap in run.snaps.values() for c in snap}
        want |= {types(x["w"]) for x in run.broke if "w" in x}
        rng = random.Random(7)
        late = {
            k: [x for x in getattr(run, k) if x["t"] > 600] for k in ("made", "spat")
        }
        bites = {k: rng.sample(v, min(BITES, len(v))) for k, v in late.items()}
        bites["random"] = [
            x | {"b": rng.randrange(len(run.type))} for x in bites["made"][:3000]
        ]
        want |= {types(x["L"] + [x["b"]]) for v in bites.values() for x in v}
    strings = sorted(want)
    fit = {",".join(map(str, s)): f for s, f in zip(strings, judge.fit(run, strings))}
    out = {"fit": fit}
    for k, v in bites.items():  # (the tank's bond, the judge's fit) of each bite
        out[k] = [(x["v"], fit[run.key(x["L"] + [x["b"]])][-1]) for x in v]
    return out


def score_order(judge: Judge, run: Run) -> list[dict]:
    rng, worms = random.Random(0), []
    for m, snap in run.snaps.items():
        if int(m) >= 10 and int(m) % 3 == 1:
            worms += [(int(m), c) for c in snap if c["alive"] and len(c["w"]) >= 5]
    strings = sorted({tuple(run.type[w] for w in c["w"]) for _, c in worms}, key=len)
    words = [[run.vocab[t] for t in s] for s in strings]
    shuffled = [[w[0]] + rng.sample(w[1:], len(w) - 1) for w in words for _ in range(2)]
    own, mixed = judge.read(words), judge.read(shuffled)
    adds = {
        s: (np.array(own[i]) - np.mean(mixed[2 * i : 2 * i + 2], 0))[1:]
        .round(3)
        .tolist()
        for i, s in enumerate(strings)
    }
    return [
        {"min": m, "adds": adds[tuple(run.type[w] for w in c["w"])]} for m, c in worms
    ]


def score_book(judge: Judge, run: Run, tank: str) -> None:
    sentences, s = [], []
    for t in run.type:  # the tank's words are whole sentences, in order
        if s and run.vocab[s[-1]][-1] in '.!?"”' and run.vocab[t][0].isupper():
            sentences.append(tuple(s))
            s = []
        s.append(t)
    sentences = [s for s in (*sentences, tuple(s)) if len(s) > 2]
    fit = np.array([v for f in judge.fit(run, sentences) for v in f])
    print(f"{len(sentences)} sentences, {len(fit)} joints: fit {fit.mean():.2f}")
    text = [[run.vocab[t] for t in s] for s in sentences]
    taste = [(s[:i], s[i : i + 3]) for s in text for i in range(1, len(s))]
    ask = urllib.request.Request(
        f"{tank}/batch",
        json.dumps({"crave": [], "taste": taste}).encode(),
        method="POST",
    )
    try:
        bond = np.array(json.load(urllib.request.urlopen(ask, timeout=600))["taste"])
    except OSError:
        return print(f"no tank.py at {tank}, so no bonds")
    r = np.corrcoef(bond, fit)[0, 1]
    print(f"the tank's bond {bond.mean():.2f}; correlation with fit {r:.2f}")


def main():
    ap = arguments(__doc__)
    ap.add_argument("what", choices=["fit", "order", "book"])
    ap.add_argument("groups", nargs="+")
    ap.add_argument("--judge", choices=list(JUDGES), default="qwen")
    ap.add_argument("--tank", default="http://127.0.0.1:8765")
    ap.add_argument(
        "--standing",
        action="store_true",
        help="fit: only strings there at minutes 10, 15 .. 55, all lifespans.py needs",
    )
    args = ap.parse_args()
    judge = Judge(args.judge, args.dir)
    for path in (p for g in args.groups for p in run_files(args.dir, g)):
        run = Run(path)
        if args.what == "book":
            return score_book(judge, run, args.tank)
        if args.what == "fit":
            got = score_fit(judge, run, args.standing)
        else:
            got = score_order(judge, run)
        out = path.with_suffix(f".{args.what}.{args.judge}.json")
        out.write_text(json.dumps(got))
        print(f"wrote {out.name}", flush=True)


if __name__ == "__main__":
    main()
