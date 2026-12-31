"""Build the worm tank: its words, its bond scale and its language model.

    uv run python tank.py               # then open http://127.0.0.1:8765
    uv run python tank.py --site site   # or write a folder any web host can serve

The tank runs wholly in the browser: the simulation (tank_sim.js), the drawing
(tank.html) and the language model (tank_worker.js). What is worked out here, once
for each text and model, is everything they start from. The tank's words are a
text's words exactly as printed: their own capitals, and any , . ; : ! ? or dash
that follows them. The simulation needs the model for two things:

  crave   what a worm wants next, given its last words: the model's expectation
          for every word in the tank, relative to how common that word is. Sent
          back in full (the worm's nose at close range) and squeezed into a few
          channels (what it reads from, and leaks into, the water).
  taste   the bond between a worm's last words and a meal's first words: how
          much likelier the meal is after those words than after a typical
          stretch of text.

A worm asks both with the whole of itself, unless the simulation is told to use only
its last three words (`span` in tank_sim.js, ?span=0 in the page's address). More
words make the model surer, which lifts every bond and craving, so what a longer left
side adds on average is taken off again (`long_edges`).

There are two models. The page runs --model, on the CPU, unless its address asks for
--large with ?model=large, which needs the graphics chip. A bond scale and word tables
belong to one model, so each has its own.

A tank's own words are a sample of its text, about --n-words of it. Every other word the
text prints can be tabled too (`_book`), for a tank whose words come and go (`looseLife` in
tank_sim.js): the scent channels stay as they were fitted, on the tank's own words, and each
other word is placed in them. That is done when a text's other words are first asked for,
by a page, by /init or by --site, and kept in cache/.

The page answers both questions itself. This server answers them too, with the same
arithmetic in PyTorch, for the scripts that measure the tank without a browser:

GET  /            the page, its scripts and the model, in pieces
GET  /tank_<text>.json   one text's own words, and the tables the page scores with
GET  /tank.json   the same for the text the page opens on (--text)
GET  /tank_<text>.book.json, /tank.book.json   the rest of the text's words, tabled the
                  same way: a page asks unless it was opened with ?turnover=0
GET  /tokens_<model>.json   the model's own list of tokens, for a page given an opening:
                  text of the reader's own, which can be anything
GET  /large_<text>.json, /large.json and so on   the same again for the larger model
GET  /init        every word of the text the page opens on, the tank's own first, with
                  their scent vectors, scent families and how often the text prints each
                  and begins a sentence with it
POST /batch       {"crave": [[word, ...], ...], "taste": [[[L...], [R...]], ...]}
               -> {"crave": [{"a": [...], "x": [...]}, ...], "taste": [bond, ...]}
               with "pack": 1, each x comes as base64 of little-endian 16-bit tenths
"""

import argparse
import base64
import hashlib
import json
import random
import threading
import time
from collections import Counter
from functools import cached_property
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import numpy as np
import torch

import web_model
from bonds import (
    CACHE,
    CREDITS,
    K,
    ROOT,
    TEXTS,
    TITLES,
    general_sentences,
    text_sentences,
)
from score import Scorer

PAGE = {  # the name each file is served under
    "index.html": "tank.html",
    "tank_sim.js": "tank_sim.js",
    "tank_worker.js": "tank_worker.js",
    "LICENSE.txt": "LICENSE",
    "card.jpg": "docs/card.jpg",  # what a link to the page is shown with
    "MODELS.txt": "MODELS.txt",  # the models' own license, which asks to go with them
}
STAMPED = ("index.html",)  # the pages that are told which build they are
TYPES = {
    ".html": "text/html; charset=utf-8",
    ".jpg": "image/jpeg",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json",
    ".onnx": "application/octet-stream",
    ".txt": "text/plain; charset=utf-8",
}
MODEL = "EleutherAI/pythia-31m"
LARGE = "HuggingFaceTB/SmolLM2-135M"
# Bytes of a model in one file. Choosing another book loads the page again, and a browser
# keeps only the pieces it has whole; GitHub, besides, takes no file over 100 MB.
PIECE = 4_000_000
# Where a published page asks for the models first: GitHub Pages is meant for 100 GB a month,
# some 1,600 first visits. The site holds them too, for when this fails. The address names
# one upload, and HOSTED the files in it by version: any other model comes from the site.
HOST = "https://huggingface.co/sfazzio/word-worms/resolve/7caa036760d709922947fcf0fcebd57b944006f7/"
HOSTED = {
    "eleutherai--pythia-31m.onnx": "57780b5808-4000000",
    "huggingfacetb--smollm2-135m-compact.onnx": "8124af0028-4000000",
}
# changes with the code, so that a browser never runs files of two versions together
BUILD = hashlib.sha1(
    b"".join(
        (ROOT / f).read_bytes() for f in (*PAGE.values(), "tank.py", "web_model.py")
    )
).hexdigest()[:10]
KEEP = ",.;:!?"
# The bond scale is that of a joint seen through K words on each side. A worm judges by
# more of itself than that (`span` in tank_sim.js); a left side of up to this many words
# is brought back to the scale on its own, and a longer one as this many are.
SPAN = 16
# family 0 is every capitalised word (the living, in the old tank); 1 is the largest lowercase family
FAMILY_COLORS = ["#f4c653", "#8e9aa6", "#55c8d8", "#b596f7", "#f283b6", "#6fd38d"]


def printed(s: dict) -> list[tuple[str, str]]:
    """A sentence's words as printed, each with the kind of pause that follows it:
    "stop" (. ! ?), "soft" (, ; : or a dash) or "". Quotation marks are dropped."""
    words, text = s["words"], s["text"]
    tail = text[text.rfind(words[-1]) + len(words[-1]) :]
    out = []
    for w, g in zip(words, list(s["gaps"]) + [tail]):
        p = "".join(c for c in g if c in KEEP)
        if "--" in g or "—" in g:
            p += "—"
        kind = "stop" if any(c in ".!?" for c in p) else "soft" if p else ""
        out.append((w + p, kind))
    return out


def page_file(name: str) -> bytes:
    """One of the page's own files; a page itself is told which build it is."""
    body = (ROOT / PAGE[name]).read_bytes()
    return body.replace(b"BUILD_ID", BUILD.encode()) if name in STAMPED else body


class Bonds:
    """bond(L, R) = log P(R | L) - log P(R), less what a short window shifts it by.

    P(R) is how likely R is after a typical stretch of text: a mix of contexts
    that end mid-phrase, at a comma and at a full stop, weighted as text has them.
    So a capital after a full stop bonds, and a capital mid-phrase does not."""

    def __init__(self, scorer: Scorer, contexts, weights, edge=None, top=3):
        self.sc = scorer
        self.ctx = [tuple(c) for c in contexts]
        self.logw = np.log(np.array(weights))
        self.edge = edge or {}
        self.top = top
        self.cond: dict[tuple, float] = {}
        self.marg: dict[tuple, float] = {}
        self.first: dict[str, np.ndarray] = {}  # word -> log P(word | each context)

    def pmi(self, junctions: list[tuple[tuple, tuple]]) -> list[float]:
        return self.score(junctions)[0]

    def score(self, junctions, nexts=(), cols=None):
        """log P(R | L) - log P(R) for each junction and, for each context in `nexts`,
        the log-probability of each token in `cols` coming next: one pass of the model
        for all of it, when the first words are already known.

        P(R) sums over the contexts; once R's first word is known only a few contexts
        still matter (a capital all but rules out the mid-phrase ones), so the rest of
        R is scored after just the `top` likeliest and the others are assumed to
        continue as those do."""
        if len(self.cond) > 400_000:
            self.cond.clear()
        if len(self.marg) > 400_000:
            self.marg.clear()
        seqs, offs, slots, seen = [], [], [], set()
        fresh, late = [], []  # R's whose marginal is not known; those still to score

        def rest_of(R):
            a = self.logw + self.first[R[0]]
            for ci in np.argsort(a)[-self.top :]:
                seqs.append(self.ctx[ci] + R)
                offs.append(len(self.ctx[ci]))
                slots.append(("m", (R, int(ci))))

        for L, R in junctions:
            if (L, R) not in self.cond and (L, R) not in seen:
                seen.add((L, R))
                seqs.append(L + R)
                offs.append(len(L))
                slots.append(("c", (L, R)))
            if R not in self.marg and R not in seen:
                seen.add(R)
                fresh.append(R)
                if len(R) > 1 and R[0] in self.first:
                    rest_of(R)
                elif R[0] not in self.first:
                    if len(R) > 1:
                        late.append(R)
                    if ("f", R[0]) not in seen:
                        seen.add(("f", R[0]))
                        for c in self.ctx:
                            seqs.append(c + R[:1])
                            offs.append(len(c))
                            slots.append(("f", R[0]))
        rest: dict[tuple, list[tuple[int, float]]] = {}
        rows = []
        if seqs or len(nexts):
            firsts: dict[str, list[float]] = {}
            tails, rows = self.tail_logprobs(seqs, offs, nexts, cols)
            for (kind, key), lp in zip(slots, tails):
                if kind == "c":
                    self.cond[key] = lp
                elif kind == "f":
                    firsts.setdefault(key, []).append(lp)
                else:
                    rest.setdefault(key[0], []).append((key[1], lp))
            for w, vs in firsts.items():
                self.first[w] = np.array(vs)
        if late:
            seqs, offs, slots = [], [], []
            for R in late:
                rest_of(R)
            for (_, key), lp in zip(slots, self.tail_logprobs(seqs, offs)[0]):
                rest.setdefault(key[0], []).append((key[1], lp))
        lse = lambda a: float(a.max() + np.log(np.exp(a - a.max()).sum()))  # noqa: E731
        for R in fresh:
            a = self.logw + self.first[R[0]]
            if len(R) == 1:
                self.marg[R] = lse(a)
            else:
                ci = [c for c, _ in rest[R]]
                full = np.array([self.logw[c] + lp for c, lp in rest[R]])
                self.marg[R] = lse(full) + lse(a) - lse(a[ci])
        return [self.cond[(L, R)] - self.marg[R] for L, R in junctions], rows

    @torch.no_grad()
    def tail_logprobs(self, seqs, offs, nexts=(), cols=None, bs: int = 256):
        """log P(words[off:] | words[:off]) for each sequence and, for each context in
        `nexts`, log P(token comes next) for the tokens `cols`. Only the positions that
        are asked about go through the vocabulary layer, which is most of the cost."""
        sc, dev = self.sc, self.sc.device
        pad = sc.tok.pad_token_id if sc.tok.pad_token_id is not None else 0
        enc = []  # (token ids, first wanted token or None for a `nexts` context)
        for words, off in zip(seqs, offs):
            ids, start = [sc.bos], 1
            for i, w in enumerate(words):
                if i == off:
                    start = len(ids)
                ids += sc.word_ids(w)
            enc.append((ids, start))
        for words in nexts:
            enc.append(([sc.bos] + [t for w in words for t in sc.word_ids(w)], None))
        out = [0.0] * len(seqs)
        rows_out = [None] * len(nexts)
        order = sorted(range(len(enc)), key=lambda i: len(enc[i][0]))
        for b in range(0, len(order), bs):
            idx = order[b : b + bs]
            maxlen = max(len(enc[i][0]) for i in idx)
            ids = torch.full((len(idx), maxlen), pad, dtype=torch.long)
            attn = torch.zeros((len(idx), maxlen), dtype=torch.long)
            rows, at, tgt, owner = [], [], [], []
            nrows, nat, nowner = [], [], []
            for r, i in enumerate(idx):
                e, start = enc[i]
                ids[r, : len(e)] = torch.tensor(e)
                attn[r, : len(e)] = 1
                if start is None:
                    nrows.append(r)
                    nat.append(len(e) - 1)
                    nowner.append(i - len(seqs))
                    continue
                for t in range(start, len(e)):  # token t is predicted at position t - 1
                    rows.append(r)
                    at.append(t - 1)
                    tgt.append(e[t])
                    owner.append(i)
            h = sc.body(
                input_ids=ids.to(dev), attention_mask=attn.to(dev)
            ).last_hidden_state
            logits = sc.head(h[torch.tensor(rows + nrows), torch.tensor(at + nat)])
            lz = torch.logsumexp(logits, dim=-1)
            n = len(rows)
            if n:
                lp = (
                    logits[:n]
                    .gather(1, torch.tensor(tgt, device=dev)[:, None])
                    .squeeze(1)
                )
                for i, v in zip(owner, (lp - lz[:n]).float().cpu().tolist()):
                    out[i] += v
            if nrows:
                ln = (logits[n:][:, cols] - lz[n:, None]).float().cpu().numpy()
                for k, row in zip(nowner, ln):
                    rows_out[k] = row
        return out, rows_out

    def bonds(self, junctions: list[tuple[tuple, tuple]]) -> list[float]:
        return self.shifted(junctions, self.pmi(junctions))

    def shifted(self, junctions, values) -> list[float]:
        return [
            v - self.edge.get(f"{min(len(L), SPAN)},{len(R)}", 0.0)
            for (L, R), v in zip(junctions, values)
        ]


def calibrate(scorer: Scorer, seed: int) -> dict:
    """On varied English, as printed: pick the contexts that stand for "a typical
    stretch of text", measure what short windows do to a bond, and find the scale
    (real joints, random grafts, sentence-to-sentence joints)."""
    rng = random.Random(seed)
    sents = [printed(s) for s in general_sentences()]
    n = sum(len(s) for s in sents)
    rate = {
        k: sum(kind == k for s in sents for _, kind in s) / n
        for k in ("", "soft", "stop")
    }

    def ending(kind):
        while True:
            s = rng.choice(sents)
            p = rng.randrange(K - 1, len(s))
            if s[p][1] == kind:
                return tuple(f for f, _ in s[p - K + 1 : p + 1])

    plan = [("", 6), ("soft", 3), ("stop", 3)]
    contexts = [ending(k) for k, m in plan for _ in range(m)]
    weights = [rate[k] / m for k, m in plan for _ in range(m)]
    b = Bonds(scorer, contexts, weights)

    forms = [[f for f, _ in s] for s in sents]
    real = []
    while len(real) < 400:  # joints inside sentences, with full windows either side
        s = rng.choice(forms)
        i = rng.randrange(K - 1, len(s) - K)
        real.append((tuple(s[i - K + 1 : i + 1]), tuple(s[i + 1 : i + 1 + K])))
    shapes = [(nl, nr) for nl in range(1, K + 1) for nr in range(1, K + 1)]
    cut = [(L[-nl:], R[:nr]) for L, R in real for nl, nr in shapes]
    v = np.array(b.pmi(cut)).reshape(len(real), len(shapes))
    full = v[:, -1]
    edge = {
        f"{nl},{nr}": float((v[:, i] - full).mean())
        for i, (nl, nr) in enumerate(shapes)
    }

    grafts, seams, strangers = [], [], []
    for _ in range(600):
        a, c = rng.sample(forms, 2)
        i = rng.randrange(K - 1, len(a) - 1)
        j = rng.randrange(0, len(c) - K + 1)
        grafts.append((tuple(a[i - K + 1 : i + 1]), tuple(c[j : j + K])))
    for _ in range(300):
        i = rng.randrange(0, len(forms) - 1)
        seams.append((tuple(forms[i][-K:]), tuple(forms[i + 1][:K])))
        a, c = rng.sample(forms, 2)
        strangers.append((tuple(a[-K:]), tuple(c[:K])))
    g, se, st = (np.array(b.pmi(x)) for x in (grafts, seams, strangers))
    return {
        "contexts": [list(c) for c in contexts],
        "weights": weights,
        "rate": rate,
        "edge": edge,
        "real_median": float(np.median(full)),
        "real_p05": float(np.percentile(full, 5)),
        "graft_median": float(np.median(g)),
        "graft_p05": float(np.percentile(g, 5)),
        "graft_p95": float(np.percentile(g, 95)),
        "seam_median": float(np.median(se)),  # one sentence onto the next, as written
        "stranger_median": float(np.median(st)),  # a sentence onto some other one
        "stranger_p25": float(np.percentile(st, 25)),
        "stranger_p75": float(np.percentile(st, 75)),
    }


def long_edges(scorer: Scorer, calib: dict, seed: int) -> dict:
    """What a left side longer than K words does to a bond: `calibrate`'s short-window
    shifts, carried on the other way. More of what came before makes a real joint
    likelier, by about two on Pythia's scale at ten words, so without this a worm that
    judges by its whole body would find every joint far from its head strong."""
    rng = random.Random(seed + 1)
    forms = [[f for f, _ in printed(s)] for s in general_sentences()]
    b = Bonds(scorer, calib["contexts"], calib["weights"])
    edge = {}
    for n in range(K + 1, SPAN + 1):
        fit = [s for s in forms if len(s) >= n + K]
        real = []
        while len(real) < 500:  # joints with n words of their sentence before them
            s = rng.choice(fit)
            i = rng.randrange(n - 1, len(s) - K)
            real.append((tuple(s[i + 1 - n : i + 1]), tuple(s[i + 1 : i + 1 + K])))
        full = np.array(b.pmi([(L[-K:], R) for L, R in real]))
        for nr in range(1, K + 1):
            v = np.array(b.pmi([(L, R[:nr]) for L, R in real]))
            edge[f"{n},{nr}"] = float((v - full).mean())
    return edge


def kmeans(x: np.ndarray, k: int, rng: np.random.Generator) -> np.ndarray:
    """Spherical k-means, best of a few starts."""
    best = None
    for _ in range(12):
        c = x[rng.choice(len(x), k, replace=False)]
        for _ in range(80):
            lab = np.argmax(x @ c.T, 1)
            c = np.array(
                [x[lab == j].mean(0) if (lab == j).any() else c[j] for j in range(k)]
            )
            c /= np.linalg.norm(c, axis=1, keepdims=True) + 1e-9
        score = float((x * c[lab]).sum())
        if best is None or score > best[0]:
            best = (score, lab)
    return best[1]


def load_scorer(model: str) -> Scorer:
    device = "mps" if torch.backends.mps.is_available() else "cpu"
    return Scorer(model, device, 64)


class Tank:
    host = ""  # another place its page may get the model from (`write_site`)
    lock = threading.Lock()  # tanks share their models

    def __init__(
        self,
        scorer: Scorer,
        model: str,
        text: str,
        n_words: int,
        channels: int,
        seed: int,
    ):
        self.sc, self.text = scorer, text
        slug = model.lower().replace("/", "--")
        self.stats = {"crave": 0, "taste": 0, "batches": 0, "seconds": 0.0}
        self.craved: dict[tuple, tuple] = {}  # an ending -> what a worm with it wants
        cpath = CACHE / f"tank_calib_v4_{slug}_s{seed}.json"
        if not cpath.exists():
            cpath.write_text(json.dumps(calibrate(self.sc, seed), indent=1))
        self.calib = c = json.loads(cpath.read_text())
        lpath = CACHE / f"tank_long_v1_{slug}_s{seed}.json"
        if not lpath.exists():
            lpath.write_text(json.dumps(long_edges(self.sc, c, seed), indent=1))
        edge = c["edge"] | json.loads(lpath.read_text())
        self.bonds = Bonds(self.sc, c["contexts"], c["weights"], edge)
        key = hashlib.sha1(
            f"{model}|{text}|{n_words}|{channels}|{seed}|v4".encode()
        ).hexdigest()[:10]
        jpath, npath = CACHE / f"tank_{key}.json", CACHE / f"tank_{key}.npz"
        if not (jpath.exists() and npath.exists()):
            self._build(text, n_words, channels, seed, jpath, npath)
        self.init = json.loads(jpath.read_text())
        self.vocab = self.init["vocab"]
        z = np.load(npath)
        self.marg, self.basis = z["marg"], z["basis"]
        # how likely each tank word is after each context: needed for every taste
        fpath = CACHE / f"tank_{key}_first.npy"
        if not fpath.exists():
            self.bonds.pmi([((), (w,)) for w in self.vocab])
            np.save(fpath, np.array([self.bonds.first[w] for w in self.vocab]))
        self.bonds.first.update(zip(self.vocab, np.load(fpath)))
        # The tank's own words come first, and the channels were fitted on those alone.
        # The rest of the text's words are taken in when first asked for (`book`).
        self.fit = len(self.vocab)
        self.own = self.basis  # a craving is read in the channels from these
        self._rest = (CACHE / f"tank_{key}_book.npz", text, n_words, seed)
        self._booked = False
        self.first_tok = self._first_tokens(self.vocab)
        self.model_name, self.gpu = model, web_model.on_gpu(model)
        self.web_model = CACHE / f"{slug}{'-compact' if self.gpu else ''}.onnx"
        self.tokens = f"tokens_{slug}.json"
        self._page_json = self._book_json = None

    def book(self) -> "Tank":
        """Take in every other word the text prints, tabling them first if that was never
        done, which takes the small model seconds and the large one minutes. From then
        on `init` holds them all and a craving answers for them all."""
        with self.lock:
            if not self._booked:
                path, text, n_words, seed = self._rest
                if not path.exists():
                    self._book(text, n_words, seed, path)
                z = np.load(path)
                more = [str(w) for w in z["words"]]
                self.vocab = self.vocab + more
                self.marg = np.concatenate([self.marg, z["marg"]])
                self.basis = np.concatenate([self.basis, z["basis"]])
                self.bonds.first.update(zip(more, z["first"]))
                self.init |= {
                    "vocab": self.vocab,
                    "scent": self.init["scent"]
                    + [[round(float(v), 4) for v in row] for row in z["basis"]],
                    "starts": self.starts[0],
                    "fit": self.fit,
                    "book": [int(n) for n in z["count"]],  # times the text prints each
                    "bookStarts": [self.starts[1][w] for w in self.vocab],
                }
                self.first_tok = self._first_tokens(self.vocab)
                self.craved.clear()  # those answered for the tank's own words only
                self._booked = True
        return self

    def pieces(self) -> dict[str, tuple[int, int]]:
        """The files the model is sent in: the name of each, and the bytes it holds."""
        size = self.web_model.stat().st_size
        return {
            f"{self.web_model.name}.{i + 1}": (a, min(a + PIECE, size))
            for i, a in enumerate(range(0, size, PIECE))
        }

    def piece(self, name: str) -> bytes:
        a, b = self.pieces()[name]
        with self.web_model.open("rb") as f:
            f.seek(a)
            return f.read(b - a)

    def tokens_json(self) -> bytes:
        """The model's tokens in order and the merges that make them: byte-level BPE,
        which is what both models use and all the page knows how to do."""
        t = json.loads(self.sc.tok.backend_tokenizer.to_str())
        if t["model"]["type"] != "BPE" or t["pre_tokenizer"]["type"] != "ByteLevel":
            raise SystemExit(f"{self.model_name}: the page cannot encode an opening")
        vocab = t["model"]["vocab"]
        out = {
            "vocab": sorted(vocab, key=vocab.get),
            "merges": [" ".join(m) for m in t["model"]["merges"]],
            "nfc": (t["normalizer"] or {}).get("type") == "NFC",
        }
        if [vocab[w] for w in out["vocab"]] != list(range(len(vocab))):
            raise SystemExit(f"{self.model_name}: its tokens are not numbered in order")
        return json.dumps(out, separators=(",", ":"), ensure_ascii=False).encode()

    def passages(self) -> list[list[str]]:
        """Some of the book as written, apart from the sentences the tank opens with: an
        opening is tried on beginnings of worms taken from these."""
        _, text, n_words, seed = self._rest
        _, rest, _ = self._sentences(text, n_words, seed)
        return rest[:400]

    def page_json(self) -> bytes:
        """The tank's own words and, beyond them, what the page needs to answer as
        `batch` does. The model file is made the first time a page asks."""
        with self.lock:
            if self._page_json is None:
                if not self.web_model.exists():
                    web_model.build(self.model_name, self.web_model)
                # a piece is told apart by its model and by where the model was cut
                version = f"{web_model.version(self.web_model)}-{PIECE}"
                hosted = HOSTED.get(self.web_model.name) == version
                rest = ("fit", "book", "bookStarts")
                own = {k: v for k, v in self.init.items() if k not in rest}
                page = own | {
                    "vocab": self.vocab[: self.fit],
                    "scent": self.init["scent"][: self.fit],
                    "starts": self.starts[0],
                    "build": BUILD,
                    "text": self.text,
                    "texts": [
                        {"id": t, "title": TITLES[t], "credit": CREDITS[t]}
                        for t in TEXTS
                    ],
                    "model": {
                        "files": [f"{name}?v={version}" for name in self.pieces()],
                        "host": self.host if hosted else "",
                        "bytes": self.web_model.stat().st_size,
                        "piece": PIECE,
                        "gpu": self.gpu,
                        "largest": web_model.largest(self.web_model),
                        "tokens": f"{self.tokens}?v={BUILD}",
                    },
                    "score": self._score(),
                }
                self._page_json = json.dumps(page, separators=(",", ":")).encode()
        return self._page_json

    def book_json(self) -> bytes:
        """The rest of the text's words, to be added to the tank's own: for a page whose
        tank has turnover. `book` is how often the text prints each word, own and other,
        and `bookStarts` how often it begins a sentence with it."""
        self.book()
        with self.lock:
            if self._book_json is None:
                rest = {
                    "vocab": self.vocab[self.fit :],
                    "scent": self.init["scent"][self.fit :],
                    "book": self.init["book"],
                    "bookStarts": self.init["bookStarts"],
                    "passages": self.passages(),
                    "score": self._tables(slice(self.fit, None)),
                }
                self._book_json = json.dumps(rest, separators=(",", ":")).encode()
        return self._book_json

    def _tables(self, of: slice) -> dict:
        """What scoring needs to know of each word: its tokens, how likely it is after
        each reference context, and how likely on the whole."""
        sc, first = self.sc, self.bonds.first
        return {
            "toks": [sc.word_ids(w) for w in self.vocab[of]],
            "first": [[round(float(v), 4) for v in first[w]] for w in self.vocab[of]],
            "usual": [round(float(v), 4) for v in self.marg[of]],
        }

    def _score(self) -> dict:
        sc, b = self.sc, self.bonds
        return {
            "bos": sc.bos,
            "contexts": [[t for w in c for t in sc.word_ids(w)] for c in b.ctx],
            "logw": b.logw.tolist(),
            "edge": b.edge,
            "span": SPAN,
            "k": K,
            "top": b.top,
        } | self._tables(slice(0, self.fit))

    def _long(self, n: int) -> float:
        """What n words of its own, more than K, add to how much a worm wants the word
        that really comes next: taken off its craving for every word alike, so that a
        long worm is no keener to bite than a short one. Without this it goes for
        things that its taste, which is brought back to the scale, then refuses."""
        e = self.bonds.edge
        return e[f"{min(n, SPAN)},1"] - e[f"{K},1"] if n > K else 0.0

    # ------------------------------------------------------------------ setup

    @staticmethod
    def _shuffled(text, seed):
        rng = random.Random(seed)
        sents = [s for s in text_sentences(text) if len(s["words"]) >= 4]
        rng.shuffle(sents)
        return sents, rng

    @cached_property
    def starts(self) -> tuple[list[int], Counter]:
        """The words that begin sentences, which are those that can lead a worm: where
        they stand among the tank's own words (`inst`), and how often the whole text
        begins a sentence with each."""
        _, text, n_words, seed = self._rest
        own, count, at = [], Counter(), 0
        for s in self._shuffled(text, seed)[0]:
            if s["starts"]:
                count[printed(s)[0][0]] += 1
                if at < n_words:  # as `_sentences` fills the pool
                    own.append(at)
            at += len(s["words"])
        return own, count

    def _sentences(self, text, n_words, seed):
        sents, rng = self._shuffled(text, seed)
        sents = [[f for f, _ in printed(s)] for s in sents]
        pool, used = [], 0
        for s in sents:
            if len(pool) >= n_words:
                break
            pool += s
            used += 1
        return pool, sents[used:], rng

    def _first_tokens(self, words):
        return torch.tensor(
            [self.sc.word_ids(w)[0] for w in words], device=self.sc.device
        )

    @staticmethod
    def _windows(rest, rng, n, k, final=False):
        out = []
        while len(out) < n:
            s = rng.choice(rest)
            if len(s) >= k:
                p = len(s) - k if final else rng.randrange(0, len(s) - k + 1)
                out.append(tuple(s[p : p + k]))
        return out

    def _build(self, text, n_words, channels, seed, jpath, npath) -> None:
        """Choose the tank's words; fit the scent channels and families on other text."""
        pool, rest, rng = self._sentences(text, n_words, seed)
        self.vocab = sorted(set(pool))
        col = {w: i for i, w in enumerate(self.vocab)}
        self.first_tok = self._first_tokens(self.vocab)
        inst = [col[w] for w in pool]
        freq = np.bincount(inst, minlength=len(self.vocab))

        # scent channels: the directions that explain most of what the model
        # expects next, over endings of 1 to 3 words from the rest of the text
        def win(n, k, final=False):
            return self._windows(rest, rng, n, k, final)

        full = self._next_logprobs(win(1500, K))
        m = full.max(0)
        marg = m + np.log(np.exp(full - m).mean(0))
        more = self._next_logprobs(win(250, 1) + win(250, 2) + win(200, K, final=True))
        _, _, vt = np.linalg.svd(np.vstack([full, more]) - marg, full_matrices=False)
        basis = vt[:channels].T.astype(np.float32)  # word x channel

        # scent families, which only the old tank uses (experiments/old_tank, which the film
        # runs): capitals are one by rule (they are the living); the rest
        # fall into five by how they smell, numbered from the most common
        cap = np.array([w[0].isupper() for w in self.vocab])
        fam = np.zeros(len(self.vocab), dtype=int)
        low = np.where(~cap)[0]
        unit = basis[low] / (np.linalg.norm(basis[low], axis=1, keepdims=True) + 1e-9)
        lab = kmeans(unit, len(FAMILY_COLORS) - 1, np.random.default_rng(seed))
        size = np.bincount(lab, weights=freq[low], minlength=len(FAMILY_COLORS) - 1)
        fam[low] = np.argsort(np.argsort(-size))[lab] + 1
        families = []
        for j, colour in enumerate(FAMILY_COLORS):
            idx = np.where(fam == j)[0]
            top = idx[np.argsort(-freq[idx], kind="stable")]
            seen, words = set(), []
            for i in top:  # the commonest words, once each whatever follows them
                bare = self.vocab[i].rstrip(KEEP + "—")
                if bare.lower() not in seen:
                    seen.add(bare.lower())
                    words.append(bare)
                if len(words) == 8:
                    break
            families.append(
                {
                    "color": colour,
                    "share": round(float(freq[idx].sum() / freq.sum()), 3),
                    "words": words,
                }
            )

        c = self.calib
        init = {
            "meta": {
                "title": TITLES[text],
                "theta": round((c["graft_median"] + c["real_median"]) / 2, 3),
                "real": round(c["real_median"], 3),
                "graft": round(c["graft_median"], 3),
                "seam": round(c["stranger_median"], 3),
                "channels": channels,
                "k": K,
            },
            "vocab": self.vocab,
            "fam": [int(f) for f in fam],
            "families": families,
            "scent": [[round(float(v), 4) for v in row] for row in basis],
            "inst": inst,
        }
        np.savez(npath, marg=marg.astype(np.float32), basis=basis)
        jpath.write_text(json.dumps(init, separators=(",", ":")))

    def _book(self, text, n_words, seed, path) -> None:
        """Table every other word the text prints, as the tank's own are tabled.

        The scent channels are left as `_build` fitted them. The endings it fitted them
        on are drawn again, the same ones, and each word is placed in the channels by
        how its likelihood varies over those endings: for the tank's own words that
        gives back the channels they already have, which is checked."""
        pool, rest, rng = self._sentences(text, n_words, seed)
        own = self.vocab
        if sorted(set(pool)) != own:
            raise SystemExit(f"{text}: the tank's words are not the sample drawn again")
        count = Counter(pool) + Counter(w for s in rest for w in s)
        more = sorted(set(count) - set(own))
        cols = self._first_tokens(own + more)

        def win(n, k, final=False):
            return self._windows(rest, rng, n, k, final)

        full = self._next_logprobs(win(1500, K), cols)
        m = full.max(0)
        marg = m + np.log(np.exp(full - m).mean(0))
        ends = win(250, 1) + win(250, 2) + win(200, K, final=True)
        x = np.vstack([full, self._next_logprobs(ends, cols)]) - marg
        at = x[:, : len(own)] @ self.basis  # ending x channel
        rows = (x.T @ at) / (at**2).sum(0)  # word x channel
        off = max(
            float(np.abs(rows[: len(own)] - self.basis).max()),
            float(np.abs(marg[: len(own)] - self.marg).max()),
        )
        if off > 1e-3:
            print(f"{text}: its own words come out {off:.4f} from where they were")
        self.bonds.pmi([((), (w,)) for w in more])
        np.savez(
            path,
            words=np.array(more),
            basis=rows[len(own) :].astype(np.float32),
            marg=marg[len(own) :].astype(np.float32),
            first=np.array([self.bonds.first[w] for w in more]),
            count=np.array([count[w] for w in own + more]),
        )

    # ---------------------------------------------------------------- scoring

    @torch.no_grad()
    def _next_logprobs(self, contexts: list[tuple], cols=None, bs=128) -> np.ndarray:
        """log P(each tank word comes next | context), from one pass per context.
        A word of several tokens is judged by its first token, so a word smells the
        same whatever punctuation follows it; the taste is what tells them apart."""
        sc = self.sc
        cols = self.first_tok if cols is None else cols
        out = np.zeros((len(contexts), len(cols)), dtype=np.float32)
        pad = sc.tok.pad_token_id if sc.tok.pad_token_id is not None else 0
        enc = [[sc.bos] + [t for w in c for t in sc.word_ids(w)] for c in contexts]
        for b in range(0, len(enc), bs):
            chunk = enc[b : b + bs]
            maxlen = max(map(len, chunk))
            ids = torch.full((len(chunk), maxlen), pad, dtype=torch.long)
            attn = torch.zeros((len(chunk), maxlen), dtype=torch.long)
            for r, e in enumerate(chunk):
                ids[r, : len(e)] = torch.tensor(e)
                attn[r, : len(e)] = 1
            logits = sc.model(
                input_ids=ids.to(sc.device), attention_mask=attn.to(sc.device)
            ).logits
            last = torch.tensor([len(e) - 1 for e in chunk], device=sc.device)
            row = logits[torch.arange(len(chunk), device=sc.device), last]
            lp = row[:, cols] - torch.logsumexp(row, dim=-1, keepdim=True)
            out[b : b + len(chunk)] = lp.float().cpu().numpy()
        return out

    def batch(self, req: dict) -> dict:
        crave = [tuple(c) for c in req.get("crave", [])]
        taste = [(tuple(L), tuple(R)) for L, R in req.get("taste", [])]
        out = {"crave": [], "taste": []}
        with self.lock:
            t0 = time.time()
            if len(self.craved) * len(self.vocab) > 120_000_000:  # 240 MB of them
                self.craved.clear()
            new = list(dict.fromkeys(c for c in crave if c not in self.craved))
            if new or taste:  # one pass of the model for the whole batch
                values, rows = self.bonds.score(taste, new, self.first_tok)
                out["taste"] = [
                    round(float(v), 2) for v in self.bonds.shifted(taste, values)
                ]
                for c, row in zip(new, rows):
                    x = row - self.marg - self._long(len(c))
                    a = x[: self.fit] @ self.own
                    self.craved[c] = (
                        [round(float(v), 2) for v in a],
                        np.rint(x.astype(np.float64) * 10).astype("<i2"),  # tenths
                    )
            pack = req.get("pack")
            out["crave"] = [
                {
                    "a": a,
                    "x": base64.b64encode(x.tobytes()).decode()
                    if pack
                    else (x / 10).tolist(),
                }
                for a, x in (self.craved[c] for c in crave)
            ]
            self.stats["crave"] += len(crave)
            self.stats["taste"] += len(taste)
            self.stats["batches"] += 1
            self.stats["seconds"] += time.time() - t0
        return out

    # -------------------------------------------------------------- reporting

    def describe(self, text, n_words, seed) -> None:
        """What was built, and how well a worm's colour says what it will go for."""
        init = self.book().init
        c = self.calib
        fam = np.array(init["fam"])
        # the tank's own words: the families, and what follows, are about those
        basis, marg = self.basis[: self.fit], self.marg[: self.fit]
        cols = self.first_tok[: self.fit]
        freq = np.bincount(init["inst"], minlength=self.fit)
        print(
            f"{len(init['inst'])} words, {self.fit} distinct, "
            f"{int(freq[fam == 0].sum())} capitalised"
        )
        book = np.array(init["book"])
        caps = np.array([w[0].isupper() for w in self.vocab])
        print(
            f"the whole text: {int(book.sum())} words, {len(book)} distinct, "
            f"{book[caps].sum() / book.sum():.1%} capitalised, "
            f"{sum(init['bookStarts']) / book.sum():.1%} beginning a sentence"
        )
        print(f"meta {init['meta']}")
        print(
            "bond scale: real joint {real_median:.2f} (5th pct {real_p05:.2f}), random "
            "graft {graft_median:.2f}, next sentence {seam_median:.2f}, some other "
            "sentence {stranger_median:.2f} ({stranger_p25:.2f} to {stranger_p75:.2f})".format(
                **c
            )
        )
        print(
            "pauses per word:", {k or "none": round(v, 3) for k, v in c["rate"].items()}
        )
        print("short-window shifts:", {k: round(v, 2) for k, v in c["edge"].items()})
        for j, f in enumerate(init["families"]):
            print(
                f"  family {j} {f['color']} {f['share']:5.1%}: {' '.join(f['words'])}"
            )

        _, rest, _ = self._sentences(text, n_words, seed)
        rng = random.Random(seed + 1)
        nrng = np.random.default_rng(seed + 1)
        mid = [w for w in self._windows(rest, rng, 700, K) if w[-1][-1] not in ".!?"]
        end = self._windows(rest, rng, 300, K, final=True)
        nf = len(init["families"])
        cent = np.array([basis[fam == j].mean(0) for j in range(nf)])
        p = freq / freq.sum()
        onehot = np.eye(nf)[fam] * freq[:, None]  # word x family, by instances
        for name, ctxs in (
            ("mid-sentence endings", mid[:400]),
            ("full-stop endings", end),
        ):
            x = self._next_logprobs(ctxs, cols) - marg
            a = x @ basis
            cand = np.array([nrng.choice(len(p), 30, p=p) for _ in ctxs])
            pick = cand[np.arange(len(ctxs)), np.take_along_axis(x, cand, 1).argmax(1)]
            rules = {
                "centroid": a @ cent.T,
                "mean": (x @ onehot) / onehot.sum(0),
                "mass b=0.5": np.log(np.exp(0.5 * x) @ onehot),
                "mass b=1": np.log(np.exp(x) @ onehot),
                "mass b=2": np.log(np.exp(2 * np.clip(x, -30, 30)) @ onehot),
                "top30": np.array(
                    [
                        np.bincount(
                            fam[np.argsort(-(xi + 1e-3 * np.log(freq)))[:30]],
                            minlength=nf,
                        )
                        for xi in x
                    ]
                ),
            }
            print(
                f"{name}: is a worm's pick (best of 30 random words) in the family its colour names?"
            )
            for rule, score in rules.items():
                fav = score.argmax(1)
                hit = (fam[pick] == fav).mean()
                base = (fam[cand] == fav[:, None]).mean()
                share = np.bincount(fav, minlength=nf) / len(fav)
                print(
                    f"   {rule:11s} {hit:4.0%} (chance {base:4.0%})  worms by colour {np.round(share, 2)}"
                )
            capx = x[:, fam == 0]
            hat = (a @ basis.T)[:, fam == 0]
            r = np.mean([np.corrcoef(u, v)[0, 1] for u, v in zip(capx, hat)])
            w0 = freq[fam == 0] / freq[fam == 0].sum()
            print(
                f"   craving for living heads: mean {float((capx @ w0).mean()):+.2f}; through the "
                f"{basis.shape[1]} channels {float((hat @ w0).mean()):+.2f} (r {r:.2f} within a worm)"
            )


def words_files(tanks, large, default: str) -> dict:
    """The name each tank's words are served under, and what makes the file. The page
    asks for tank.json unless its address names a text, and for large.json if it names
    the larger model; a .book.json beside each holds the rest of that text's words."""
    out = {}
    for stem, of_text in (("tank", tanks), ("large", large)):
        named = {f"_{text}": tank for text, tank in of_text.items()}
        if of_text:
            named[""] = of_text[default]
        for name, tank in named.items():
            out[f"{stem}{name}.json"] = tank.page_json
            out[f"{stem}{name}.book.json"] = tank.book_json
        if of_text:
            out[of_text[default].tokens] = of_text[default].tokens_json
    return out


def write_site(out: Path, tanks, large, default: str) -> None:
    """Everything the page loads, in one folder."""
    for tank in (*tanks.values(), *large.values()):
        tank.host = HOST
    out.mkdir(parents=True, exist_ok=True)
    # what an earlier build left behind would still be published
    for kind in (
        "*.onnx*",
        "tank*.json",
        "large*.json",
        "small*.json",
        "tokens*.json",
        "*.html",
    ):
        for old in out.glob(kind):
            old.unlink()
    for name, make in words_files(tanks, large, default).items():
        (out / name).write_bytes(make())
    for name in PAGE:
        (out / name).write_bytes(page_file(name))
    for of_text in filter(None, (tanks, large)):
        tank = of_text[default]
        for name in tank.pieces():
            (out / name).write_bytes(tank.piece(name))


def make_handler(tanks: dict[str, Tank], large: dict[str, Tank], default: str):
    tank, words = tanks[default], words_files(tanks, large, default)
    models = [of_text[default] for of_text in (tanks, large) if of_text]

    class Handler(BaseHTTPRequestHandler):
        def _send(self, body: bytes, ctype: str, code: int = 200) -> None:
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            name = self.path.split("?")[0].lstrip("/") or "index.html"
            if name in words:
                self._send(words[name](), TYPES[".json"])
            elif name == "init":
                self._send(json.dumps(tank.book().init).encode(), TYPES[".json"])
            elif name == "stats":
                self._send(json.dumps(tank.stats).encode(), TYPES[".json"])
            elif ".onnx." in name:
                for t in models:
                    if t.web_model.exists() and name in t.pieces():
                        return self._send(t.piece(name), TYPES[".onnx"])
                self._send(b"not found", "text/plain", 404)
            elif name in PAGE:
                self._send(page_file(name), TYPES[Path(name).suffix])
            else:
                self._send(b"not found", "text/plain", 404)

        def do_POST(self):
            if self.path != "/batch":
                return self._send(b"not found", "text/plain", 404)
            req = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            self._send(json.dumps(tank.batch(req)).encode(), "application/json")

        def log_message(self, *args):
            pass

    return Handler


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--model", default=MODEL, help="a Hugging Face causal LM")
    ap.add_argument(
        "--large",
        default=LARGE,
        help="the one for pages opened with ?model=large, or none",
    )
    ap.add_argument(
        "--text",
        default="frankenstein",
        choices=list(TEXTS),
        help="the text the page opens on; the others can be chosen there",
    )
    ap.add_argument("--n-words", type=int, default=3000)
    ap.add_argument("--channels", type=int, default=8)
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument(
        "--build-only",
        action="store_true",
        help="prepare and describe the tank, then exit",
    )
    ap.add_argument(
        "--site",
        type=Path,
        metavar="DIR",
        help="write the tank to a folder that any web host can serve, then exit",
    )
    args = ap.parse_args()
    if args.large != "none" and not web_model.on_gpu(args.large):
        ap.error(
            f"{args.large} cannot be run on the graphics chip; see web_model.on_gpu"
        )

    def tanks_on(model):
        scorer = load_scorer(model)
        shape = (args.n_words, args.channels, args.seed)
        return {t: Tank(scorer, model, t, *shape) for t in TEXTS}

    tanks, large = tanks_on(args.model), {}
    if args.large not in ("none", args.model):
        large = tanks_on(args.large)
    if args.build_only:
        tanks[args.text].describe(args.text, args.n_words, args.seed)
    if args.site:
        write_site(args.site, tanks, large, args.text)
        size = sum(f.stat().st_size for f in args.site.iterdir()) / 1e6
        print(f"wrote {args.site}: {size:.0f} MB")
    if args.build_only or args.site:
        return
    server = ThreadingHTTPServer(
        ("127.0.0.1", args.port), make_handler(tanks, large, args.text)
    )
    print(f"tank ready at http://127.0.0.1:{args.port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
