"""Headless word soup: a text torn into single words, then left to reassemble.

A closed world of words, well mixed (no space yet). Each tick:

  1. Temperature follows a slow cycle (seasons), starting hot.
  2. Every bond may break, Arrhenius-style:
         p = nu * exp(-(bond - b_floor) / T)
     so heat raises every break rate, and weak bonds go first.
  3. Some chains hunt: each meets a few random chains. It can graft a whole
     chain onto its own end (the new bond must beat theta), or bite one at a
     weak joint: tear off everything after that joint and attach it to its own
     end, if the new bond beats the one it broke. Bites are what let a cold
     soup keep improving: they swap a weak bond for a stronger one without
     first having to melt. The hunter takes its best option (largest gain
     over theta or over the broken bond) with probability sigmoid(gain / T).
  4. Bonds whose 3-word windows changed (next to a graft or a break) are
     rescored, so every bond always reflects its current neighbours.

Words are conserved. Each bond remembers whether it is original (the two words
were adjacent in the book) or a graft, so we can watch how much of the book
survives and how much is new.

Writes cache/soup_<name>.json: config, calibration, per-tick log, periodic
snapshots of notable chains, and the final world. It also holds a replayable
record (for the aquarium): every word, the starting chains, and per tick the
events in the order they happened, each naming words by index:

    ["x", a]        the bond after word a broke
    ["g", a, b, v]  graft: a (end of its chain) bonded to b (start of its chain)
    ["b", a, b, v]  bite: b left the word before it and bonded to a
    ["s", a, v]     the bond after word a was rescored to v
"""

import argparse
import json
import math
import random
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path

from bonds import K, load_model, text_sentences, window

CACHE = Path(__file__).parent.parent / "cache"


@dataclass
class Config:
    source: str = "book"  # "book": words of one text's sentences; "freq": English word frequencies
    text: str = "frankenstein"  # "book": which text (a key of bonds.TEXTS)
    calib: str = "general"  # corpus for calibration and PMI baseline contexts
    recase: str = "lm"  # "lm": lowercase every word, then use the casing the model prefers mid-text
    vocab: int = 40000  # "freq": sample from this many most frequent words
    n_words: int = 1500
    shred_mean: float = (
        1.0  # mean fragment length when the book is torn up (1 = single words)
    )
    ticks: int = 1200
    season: int = 600  # ticks per temperature cycle
    t_mean: float = 2.75
    t_amp: float = 1.25
    nu: float = 0.5  # break probability per tick of a bond at b_floor
    b_floor: float | None = None  # default: 5th percentile of random grafts
    theta: float | None = None  # default: midway between graft and real medians
    hunt_rate: float = 0.05
    encounters: int = 6
    bite_sites: int = (
        2  # weakest joints of each prey a hunter may bite (0: grafts only)
    )
    max_len: int = 40
    contexts: int = 8
    lam: float = 0.75
    snapshot_every: int = 20
    checkpoint_every: int = 100
    seed: int = 0
    name: str = "run"


@dataclass
class Word:
    text: str
    sid: int  # sentence it came from
    pos: int  # position in that sentence


@dataclass
class Chain:
    words: list[int]  # indices into World.words
    bonds: list[float] = field(default_factory=list)
    stale: list[bool] = field(default_factory=list)
    born: int = 0


class World:
    def __init__(self, cfg: Config):
        self.cfg = cfg
        self.rng = random.Random(cfg.seed)
        self.model, _ = load_model(cfg.contexts, cfg.lam, cfg.seed, corpus=cfg.calib)
        c = self.model.calib
        if cfg.b_floor is None:
            cfg.b_floor = c["graft_p05"]
        if cfg.theta is None:
            cfg.theta = (c["graft_median"] + c["real_median"]) / 2

        self.words: list[Word] = []
        self.chains: list[Chain] = []
        if cfg.source == "book":
            self._fill_from_book()
        elif cfg.source == "freq":
            self._fill_from_frequencies()
        else:
            raise ValueError(cfg.source)
        if cfg.recase == "lm":
            self._recase()
        self.t = 0
        self.log: list[dict] = []
        self.snapshots: list[dict] = []
        self._ev: list | None = None  # events of the tick in progress
        self.rescore()
        self.init = {
            "chains": [list(ch.words) for ch in self.chains],
            "bonds": [
                [a, round(b, 2)]
                for ch in self.chains
                for a, b in zip(ch.words, ch.bonds)
            ],
        }
        self.events: list[dict] = []

    # ------------------------------------------------------------------ material

    def _fill_from_book(self) -> None:
        """Whole sentences of the book, torn into fragments (shred_mean=1: single words)."""
        cfg, sents = self.cfg, text_sentences(self.cfg.text)
        order = list(range(len(sents)))
        self.rng.shuffle(order)
        for si in order:
            if len(self.words) >= cfg.n_words:
                break
            ids = []
            for p, w in enumerate(sents[si]["words"]):
                self.words.append(Word(w, si, p))
                ids.append(len(self.words) - 1)
            i = 0
            while i < len(ids):
                n = 1
                while self.rng.random() > 1 / cfg.shred_mean:
                    n += 1
                self.chains.append(self._new_chain(ids[i : i + n], born=0))
                i += n

    def _fill_from_frequencies(self) -> None:
        """Words drawn independently, in proportion to their frequency in English."""
        from wordfreq import top_n_list, word_frequency

        from score import WORD_RE

        vocab = [w for w in top_n_list("en", self.cfg.vocab) if WORD_RE.fullmatch(w)]
        weights = [word_frequency(w, "en") for w in vocab]
        for k, w in enumerate(self.rng.choices(vocab, weights, k=self.cfg.n_words)):
            self.words.append(Word(w, -1 - k, 0))  # no word has an original neighbour
            self.chains.append(self._new_chain([len(self.words) - 1], born=0))

    def _recase(self) -> None:
        """Same casing for every source: lowercase, then whichever of "word" /
        "Word" the model finds more likely mid-text ("london" -> "London",
        "i'm" -> "I'm"). Sentence-initial capitals disappear."""
        forms = {}
        for w in {w.text.lower() for w in self.words}:
            options = {w, w[:1].upper() + w[1:]}
            if w == "i" or w.startswith("i'"):
                options.add("I" + w[1:])
            forms[w] = sorted(options)
        flat = [(f,) for opts in forms.values() for f in opts]
        score = dict(zip(flat, self.model.marginals(flat)))
        best = {w: max(opts, key=lambda f: score[(f,)]) for w, opts in forms.items()}
        for w in self.words:
            w.text = best[w.text.lower()]

    # ------------------------------------------------------------------ helpers

    def _new_chain(self, ids, bonds=None, stale=None, born=0) -> Chain:
        nb = len(ids) - 1
        return Chain(
            list(ids),
            list(bonds) if bonds is not None else [0.0] * nb,
            list(stale) if stale is not None else [True] * nb,
            born,
        )

    def text(self, ch: Chain) -> list[str]:
        return [self.words[i].text for i in ch.words]

    def original(self, a: int, b: int) -> bool:
        wa, wb = self.words[a], self.words[b]
        return wa.sid == wb.sid and wb.pos == wa.pos + 1

    def temperature(self) -> float:
        c = self.cfg
        return c.t_mean + c.t_amp * math.cos(2 * math.pi * self.t / c.season)

    def rescore(self) -> None:
        jobs = []
        for ch in self.chains:
            if any(ch.stale):
                txt = self.text(ch)
                for i, s in enumerate(ch.stale):
                    if s:
                        jobs.append((ch, i, window(txt, i)))
        if not jobs:
            return
        values = self.model.bonds([j[2] for j in jobs])
        for (ch, i, _), v in zip(jobs, values):
            ch.bonds[i] = v
            ch.stale[i] = False
            if self._ev is not None:
                self._ev.append(["s", ch.words[i], round(v, 2)])

    # ------------------------------------------------------------------ physics

    def break_bonds(self, T: float) -> int:
        c, n_broken, out = self.cfg, 0, []
        for ch in self.chains:
            cuts = [
                i
                for i, b in enumerate(ch.bonds)
                if self.rng.random() < min(1.0, c.nu * math.exp(-(b - c.b_floor) / T))
            ]
            if not cuts:
                out.append(ch)
                continue
            n_broken += len(cuts)
            self._ev += [["x", ch.words[i]] for i in cuts]
            start = 0
            for cut in cuts + [len(ch.words) - 1]:
                ids = ch.words[start : cut + 1]
                bonds = ch.bonds[start:cut]
                stale = ch.stale[start:cut]
                # windows next to a new end are now clipped
                for i in range(len(stale)):
                    if (start > 0 and i < K - 1) or (
                        cut < len(ch.words) - 1 and i >= len(stale) - (K - 1)
                    ):
                        stale[i] = True
                out.append(self._new_chain(ids, bonds, stale, born=self.t))
                start = cut + 1
        self.chains = out
        return n_broken

    def hunt(self, T: float) -> tuple[int, int]:
        c = self.cfg
        n = len(self.chains)
        hunters = [i for i in range(n) if self.rng.random() < c.hunt_rate]
        if not hunters or n < 2:
            return 0, 0, 0
        cands = []  # (hunter, prey, site, junction); site -1 = graft the whole prey
        for h in hunters:
            L = tuple(self.text(self.chains[h])[-K:])
            others = self.rng.sample(range(n), min(c.encounters + 1, n))
            for p in [o for o in others if o != h][: c.encounters]:
                pc = self.chains[p]
                ptxt = self.text(pc)
                cands.append((h, p, -1, (L, tuple(ptxt[:K]))))
                weakest = sorted(range(len(pc.bonds)), key=pc.bonds.__getitem__)
                for j in weakest[: c.bite_sites]:
                    cands.append((h, p, j, (L, tuple(ptxt[j + 1 : j + 1 + K]))))
        values = self.model.bonds([jn for *_, jn in cands])
        by_hunter: dict[int, list[tuple[float, float, int, int]]] = {}
        for (h, p, j, _), v in zip(cands, values):
            ref = c.theta if j < 0 else self.chains[p].bonds[j]
            by_hunter.setdefault(h, []).append((v - ref, v, p, j))

        gone: set[int] = set()  # chains eaten (or done eating) this tick
        merged: dict[int, Chain] = {}
        leftovers: list[Chain] = []  # what is left of bitten prey
        n_grafts = n_bites = 0
        self.rng.shuffle(hunters)
        for h in hunters:
            if h in gone:
                continue
            hc = merged.get(h, self.chains[h])
            options = [
                o
                for o in by_hunter[h]
                if o[2] not in gone
                and o[2] not in merged
                and len(hc.words) + len(self.chains[o[2]].words) - (o[3] + 1)
                <= c.max_len
            ]
            if not options:
                continue
            gain, v, p, j = max(options)
            if self.rng.random() >= 1 / (1 + math.exp(-gain / T)):
                continue
            pc = self.chains[p]
            tail = slice(j + 1, None)  # j = -1: the whole prey
            stale = list(hc.stale) + [False] + list(pc.stale[tail])
            seam = len(hc.words) - 1
            for i in range(max(0, seam - (K - 1)), min(len(stale), seam + K)):
                if i != seam:
                    stale[i] = True
            merged[h] = self._new_chain(
                hc.words + pc.words[tail],
                hc.bonds + [v] + pc.bonds[tail],
                stale,
                born=self.t,
            )
            self._ev.append(
                ["b" if j >= 0 else "g", hc.words[-1], pc.words[j + 1], round(v, 2)]
            )
            if j >= 0:
                head_stale = list(pc.stale[:j])
                for i in range(max(0, j - (K - 1)), j):  # windows now clipped
                    head_stale[i] = True
                leftovers.append(
                    self._new_chain(
                        pc.words[: j + 1], pc.bonds[:j], head_stale, pc.born
                    )
                )
                n_bites += 1
            else:
                n_grafts += 1
            gone.update({p, h})
        self.chains = [
            merged.get(i, ch)
            for i, ch in enumerate(self.chains)
            if i not in gone or i in merged
        ] + leftovers
        return len(hunters), n_grafts, n_bites

    # ------------------------------------------------------------------ records

    def chain_record(self, ch: Chain) -> dict:
        orig = [self.original(a, b) for a, b in zip(ch.words, ch.words[1:])]
        return {
            "words": self.text(ch),
            "bonds": [round(b, 2) for b in ch.bonds],
            "original": orig,
            "age": self.t - ch.born,
        }

    def stats(self, T, n_broken, n_hunts, n_grafts, n_bites, secs, passes) -> dict:
        lens = [len(ch.words) for ch in self.chains]
        bonds = [b for ch in self.chains for b in ch.bonds]
        orig = [
            self.original(a, b)
            for ch in self.chains
            for a, b in zip(ch.words, ch.words[1:])
        ]
        bins = [1, 2, 3, 5, 9, 17, 33]
        hist = [0] * len(bins)
        for n in lens:  # words held in chains of each size class
            hist[max(i for i, b in enumerate(bins) if n >= b)] += n
        rep = 0
        for ch in self.chains:
            txt = self.text(ch)
            bg = list(zip(txt, txt[1:]))
            rep += len(bg) != len(set(bg))
        return {
            "t": self.t,
            "T": round(T, 3),
            "n_chains": len(self.chains),
            "mean_len": round(sum(lens) / len(lens), 3),
            "max_len": max(lens),
            "hist": hist,
            "mean_bond": round(sum(bonds) / max(1, len(bonds)), 3),
            "n_bonds": len(bonds),
            "frac_weak": round(
                sum(b < self.cfg.theta for b in bonds) / max(1, len(bonds)), 4
            ),
            "frac_original": round(sum(orig) / max(1, len(orig)), 4),
            "broken": n_broken,
            "hunts": n_hunts,
            "grafts": n_grafts,
            "bites": n_bites,
            "repeating_chains": rep,
            "passes": passes,
            "secs": round(secs, 2),
        }

    def snapshot(self) -> dict:
        big = [ch for ch in self.chains if len(ch.words) >= 5]

        def novel(ch):
            o = [self.original(a, b) for a, b in zip(ch.words, ch.words[1:])]
            return 1 - sum(o) / len(o)

        bound = sorted(big, key=lambda ch: -sum(ch.bonds))[:8]
        fresh = sorted(
            (ch for ch in big if novel(ch) >= 0.5),
            key=lambda ch: -sum(ch.bonds) / len(ch.bonds),
        )[:8]
        oldest = sorted(big, key=lambda ch: ch.born)[:4]
        return {
            "t": self.t,
            "T": round(self.temperature(), 3),
            "bound": [self.chain_record(ch) for ch in bound],
            "novel": [self.chain_record(ch) for ch in fresh],
            "oldest": [self.chain_record(ch) for ch in oldest],
        }

    def save(self, path: Path) -> None:
        out = {
            "config": asdict(self.cfg),
            "calib": self.model.calib,
            "log": self.log,
            "snapshots": self.snapshots,
            "words": [w.text for w in self.words],
            "init": self.init,
            "events": self.events,
            "final": [
                self.chain_record(ch) | {"ids": ch.words}
                for ch in sorted(self.chains, key=lambda ch: -len(ch.words))
            ],
        }
        path.write_text(json.dumps(out))

    # ------------------------------------------------------------------ run

    def step(self) -> dict:
        t0, p0 = time.time(), self.model.passes
        T = self.temperature()
        self._ev = []
        n_broken = self.break_bonds(T)
        n_hunts, n_grafts, n_bites = self.hunt(T)
        self.rescore()
        rec = self.stats(
            T,
            n_broken,
            n_hunts,
            n_grafts,
            n_bites,
            time.time() - t0,
            self.model.passes - p0,
        )
        self.log.append(rec)
        self.events.append({"T": round(T, 3), "ev": self._ev})
        if self.t % self.cfg.snapshot_every == 0:
            self.snapshots.append(self.snapshot())
        self.t += 1
        return rec


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    for f, v in asdict(Config()).items():
        kind = float if f in ("b_floor", "theta") else type(v)
        ap.add_argument(f"--{f.replace('_', '-')}", type=kind, default=v)
    cfg = Config(**vars(ap.parse_args()))
    world = World(cfg)
    path = CACHE / f"soup_{cfg.name}.json"
    vocab = sorted({w.text for w in world.words})
    print(f"{len(vocab)} distinct words, e.g. {world.rng.sample(vocab, 12)}")
    print(
        f"{len(world.words)} words in {len(world.chains)} fragments; "
        f"b_floor={cfg.b_floor:.2f} theta={cfg.theta:.2f}"
    )
    for _ in range(cfg.ticks):
        r = world.step()
        if r["t"] % 25 == 0:
            print(
                f"t={r['t']:5d} T={r['T']:.2f} chains={r['n_chains']:4d} "
                f"mean={r['mean_len']:5.2f} max={r['max_len']:3d} bond={r['mean_bond']:5.2f} "
                f"weak={r['frac_weak']:.2f} broke={r['broken']:3d} "
                f"grafts={r['grafts']:3d} bites={r['bites']:3d} /{r['hunts']:3d} passes={r['passes']:5d} {r['secs']:.1f}s",
                flush=True,
            )
        if r["t"] % cfg.checkpoint_every == 0:
            world.save(path)
    world.save(path)
    print(f"wrote {path}")


if __name__ == "__main__":
    main()
