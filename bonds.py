"""Bond strength between two runs of words, as used by the simulation.

    bond = PMI - lam * max(0, opener) - edge(shape)

  PMI      log P(R | L) - log E_C P(R | C), with C over M random 3-word contexts
           from the book. L and R are up to 3 words on each side of the junction.
  opener   how much more likely R is at the start of a text than mid-text,
           relative to a typical fragment of the same length. Only the positive
           part counts: things that look like sentence openings hold on weakly to
           what precedes them, while rare words get no bonus.
  edge     mean offset for junctions whose window is clipped by a chain end, so a
           chain's last bond isn't weak merely because the chain ends there.

Every model quantity is cached by its word tuple, so a junction that reappears
costs nothing. calibrate() scores real sentences and random grafts from the book
once to fit the opener medians and edge offsets, and saves them as JSON.
"""

import json
import random
import re
from pathlib import Path

import numpy as np

from score import BOOKS, Scorer, book_sentences, ptb_sentences

ROOT = Path(__file__).parent
DATA = ROOT / "data"
CACHE = ROOT / "cache"

K = 3  # words on each side of a junction
BOOK = ("pg84.txt", "You will rejoice to hear")  # Frankenstein


def frankenstein_sentences() -> list[dict]:
    return book_sentences(DATA / BOOK[0], BOOK[1])


# Texts added for the tank alone: they take no part in calibration. They are read more
# closely than the first four, whose reading is left as it was so that their tanks, and
# the bond scale, stay the same: numbers and accented letters are kept, and a full stop
# before a lowercase letter does not end a sentence.
MORE = {
    "king_james": ("pg10.txt", "In the beginning God created"),
    "origin": ("pg1228.txt", "When on board H.M.S."),
    "beeton": ("pg10136.txt", "AS WITH THE COMMANDER"),
    "tender_buttons": ("pg15396.txt", "A kind in glass"),
}
CLEAN = {
    "king_james": ((r"\d+:\d+", " "),),  # chapter and verse
    "beeton": (
        (r"(?m)^\d+\. ", ""),  # paragraph numbers
        (r"\b(oz|lbs?|qts?|pts?)\.", r"\1"),
    ),
}
WIDE_WORD_RE = re.compile(r"\d+(?:-\d+)?/\d+|[^\W_]+(?:['\-][^\W_]+)*")
WIDE_SENTENCE_RE = re.compile(r"(?<=[.!?])\s+(?![a-z])")

TEXTS = {"frankenstein": BOOK, **BOOKS, **MORE}  # texts a tank can draw its words from
# what the page calls each text: it has to fit a phone
TITLES = {
    "frankenstein": "Frankenstein",
    "moby_dick": "Moby-Dick",
    "pride_prejudice": "Pride and Prejudice",
    "leaves_of_grass": "Leaves of Grass",
    "king_james": "King James Bible",
    "origin": "Origin of Species",
    "beeton": "Mrs Beeton",
    "tender_buttons": "Tender Buttons",
}
# whose it is, with the year of first publication, whichever edition the file holds
CREDITS = {
    "frankenstein": "Mary Shelley, 1818",
    "moby_dick": "Herman Melville, 1851",
    "pride_prejudice": "Jane Austen, 1813",
    "leaves_of_grass": "Walt Whitman, 1855",
    "king_james": "1611",
    "origin": "Charles Darwin, 1859",
    "beeton": "Household Management, 1861",
    "tender_buttons": "Gertrude Stein, 1914",
}


def text_sentences(name: str) -> list[dict]:
    path, marker = DATA / TEXTS[name][0], TEXTS[name][1]
    if name not in MORE:
        return book_sentences(path, marker)
    return book_sentences(
        path, marker, WIDE_WORD_RE, WIDE_SENTENCE_RE, CLEAN.get(name, ())
    )


def general_sentences() -> list[dict]:
    """Varied English for calibration and for the PMI baseline contexts: three
    novels/poems of different registers plus Wall Street Journal prose."""
    out = []
    for fname, marker in BOOKS.values():
        out += book_sentences(DATA / fname, marker)
    return out + ptb_sentences()


CORPORA = {"frankenstein": frankenstein_sentences, "general": general_sentences}


def random_contexts(sents: list[dict], m: int, seed: int) -> list[tuple[str, ...]]:
    rng = random.Random(seed)
    out = []
    for _ in range(m):
        w = rng.choice(sents)["words"]
        p = rng.randrange(0, len(w) - K + 1)
        out.append(tuple(w[p : p + K]))
    return out


class BondModel:
    def __init__(
        self,
        scorer: Scorer,
        contexts: list[tuple[str, ...]],
        calib: dict | None = None,
        lam: float = 0.75,
    ):
        self.scorer = scorer
        self.contexts = contexts
        self.lam = lam
        self.calib = calib
        self.cond: dict[tuple, float] = {}  # (L, R) -> log P(R | L)
        self.marg: dict[tuple, float] = {}  # R -> log E_C P(R | C)
        self.bos: dict[tuple, float] = {}  # R -> log P(R | start of text)
        self.passes = 0

    def _fill(
        self, junctions: list[tuple[tuple, tuple]], marg_only: bool = False
    ) -> None:
        """Run the model once for everything about these junctions not yet cached."""
        seqs, slots = [], []
        seen = set()
        for L, R in junctions:
            if marg_only:
                pass
            elif (L, R) not in self.cond and ("c", L, R) not in seen:
                seen.add(("c", L, R))
                seqs.append(L + R)
                slots.append(("c", (L, R), len(L)))
            if not marg_only and R not in self.bos and ("b", R) not in seen:
                seen.add(("b", R))
                seqs.append(R)
                slots.append(("b", R, 0))
            if R not in self.marg and ("m", R) not in seen:
                seen.add(("m", R))
                for c in self.contexts:
                    seqs.append(c + R)
                    slots.append(("m", R, len(c)))
        if not seqs:
            return
        self.passes += len(seqs)
        lps = self.scorer.word_logprobs([list(s) for s in seqs])
        margs: dict[tuple, list[float]] = {}
        for (kind, key, off), lp in zip(slots, lps):
            v = sum(lp[off:])
            if kind == "c":
                self.cond[key] = v
            elif kind == "b":
                self.bos[key] = v
            else:
                margs.setdefault(key, []).append(v)
        for R, vs in margs.items():
            a = np.array(vs)
            self.marg[R] = float(a.max() + np.log(np.exp(a - a.max()).mean()))

    def marginals(self, fragments: list[tuple]) -> list[float]:
        """log E_C P(R | C) for each fragment R: how likely it is mid-text."""
        self._fill([((), R) for R in fragments], marg_only=True)
        return [self.marg[R] for R in fragments]

    def parts(self, junctions: list[tuple[tuple, tuple]]) -> list[tuple[float, float]]:
        """(pmi, raw opener) for each junction."""
        self._fill(junctions)
        return [
            (self.cond[(L, R)] - self.marg[R], self.bos[R] - self.marg[R])
            for L, R in junctions
        ]

    def bonds(self, junctions: list[tuple[tuple, tuple]]) -> list[float]:
        c = self.calib
        out = []
        for (L, R), (pmi, op) in zip(junctions, self.parts(junctions)):
            op -= c["opener_median"][str(len(R))]
            edge = c["edge"].get(f"{len(L)},{len(R)}")
            if edge is None:  # shapes only short chains have: assume additive
                edge = c["edge"].get(f"{len(L)},{K}", 0.0) + c["edge"].get(
                    f"{K},{len(R)}", 0.0
                )
            out.append(pmi - self.lam * max(0.0, op) - edge)
        return out


def window(words: list, i: int) -> tuple[tuple, tuple]:
    """Junction between words[i] and words[i+1]."""
    return tuple(words[max(0, i - K + 1) : i + 1]), tuple(words[i + 1 : i + 1 + K])


def calibrate(
    model: BondModel, sents: list[dict], n_sent: int, n_graft: int, seed: int
):
    """Fit opener medians and edge offsets on real text, and measure the scale of
    real bonds vs random grafts (which sets the physics constants)."""
    rng = random.Random(seed)
    sample = rng.sample(sents, n_sent)
    real, punct = [], []
    for s in sample:
        for i in range(len(s["words"]) - 1):
            real.append(window(s["words"], i))
            punct.append(s["gaps"][i] != "")
    grafts = []
    for _ in range(n_graft):
        a, b = rng.sample(sample, 2)
        i = rng.randrange(K - 1, len(a["words"]) - 1)
        j = rng.randrange(0, len(b["words"]) - K)
        grafts.append(
            (tuple(a["words"][i - K + 1 : i + 1]), tuple(b["words"][j : j + K]))
        )

    parts = model.parts(real + grafts)
    pr = parts[: len(real)]
    rlen = np.array([len(R) for _, R in real])
    op = np.array([o for _, o in pr])
    opener_median = {str(m): float(np.median(op[rlen == m])) for m in sorted(set(rlen))}

    def hybrid(ps, js):
        return np.array(
            [
                p - model.lam * max(0.0, o - opener_median[str(len(R))])
                for (p, o), (_, R) in zip(ps, js)
            ]
        )

    hr = hybrid(pr, real)
    shapes = [f"{len(L)},{len(R)}" for L, R in real]
    full = hr[[s == f"{K},{K}" for s in shapes]].mean()
    edge = {
        sh: float(hr[[s == sh for s in shapes]].mean() - full)
        for sh in sorted(set(shapes))
    }
    model.calib = {"opener_median": opener_median, "edge": edge}
    br = np.array(model.bonds(real))
    bg = np.array(model.bonds(grafts))
    pun = np.array(punct)
    # sanity check on this book: are weak bonds where punctuation was?
    from scipy.stats import mannwhitneyu

    auc = mannwhitneyu(br[~pun], br[pun]).statistic / (pun.sum() * (~pun).sum())
    model.calib.update(
        {
            "lam": model.lam,
            "n_real": len(real),
            "n_graft": len(grafts),
            "real_median": float(np.median(br[~pun])),
            "seam_median": float(np.median(br[pun])),
            "graft_median": float(np.median(bg)),
            "graft_p05": float(np.percentile(bg, 5)),
            "graft_p95": float(np.percentile(bg, 95)),
            "real_p05": float(np.percentile(br[~pun], 5)),
            "punct_auc": float(auc),
            "real_vs_graft_auc": float(
                mannwhitneyu(br, bg).statistic / (len(br) * len(bg))
            ),
        }
    )
    return model.calib


def load_model(
    contexts_n: int = 8,
    lam: float = 0.75,
    seed: int = 0,
    batch_size: int = 64,
    corpus: str = "frankenstein",
) -> tuple[BondModel, list[dict]]:
    """Bond model calibrated on `corpus`, which also supplies the random contexts
    that define "typical surroundings" for the PMI baseline."""
    import torch

    device = "mps" if torch.backends.mps.is_available() else "cpu"
    sents = CORPORA[corpus]()
    scorer = Scorer("Qwen/Qwen2.5-0.5B", device, batch_size)
    model = BondModel(scorer, random_contexts(sents, contexts_n, seed), lam=lam)
    path = CACHE / f"{corpus}_calib_m{contexts_n}_lam{lam}_s{seed}.json"
    if path.exists():
        model.calib = json.loads(path.read_text())
    else:
        calib = calibrate(model, sents, n_sent=120, n_graft=600, seed=seed)
        path.write_text(json.dumps(calib, indent=1))
    return model, sents


if __name__ == "__main__":
    m, _ = load_model()
    print(json.dumps(m.calib, indent=1))
