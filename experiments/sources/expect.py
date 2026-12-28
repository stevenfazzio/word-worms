"""What each opening of openings.json would do to a tank, as far as can be told without one.

    PYTHONPATH=.:experiments/prompt uv run python experiments/sources/expect.py <text> ...

Writes cache/sources/scores_<text>.json: for each opening, treated as the page treats it,
  have     how much of what the model expects next begins a word of the text (0 to 1)
  leads    the words that would lead worms, with their shares
  same     how often two worms would begin with the same word
  tags     what kinds of word lead, by each word's commonest tag in the Penn Treebank sample
  hold     how much the opening still changes what a worm wants after 1, 4 and 8 of its own
           words: the spread, in nats, of its effect over the text's words
  hunt     the mean carnivory of 40 made-up worms of 1 to 8 words: stretches of the text that
           begin with a word that leads. `hunters` is the share of them over half carnivorous
  way      the opening's effect on each of the text's 400 commonest words, to tell which openings
           are alike
An opening of "" is the tank with none.
"""

import json
import random
import sys
from collections import Counter, defaultdict
from pathlib import Path

import nltk
import numpy as np
from serve import GLUE, Prompted

from tank import load_scorer

HERE = Path(__file__).parent
OUT = HERE.parents[1] / "cache/sources"
KEPT, TILT = 0.9, 0.5  # OPENING in tank_sim.js
MARKS = ".,;:!?—\"'"


def tags() -> dict:
    nltk.data.path.insert(0, str(HERE.parents[1] / "data/nltk"))
    from nltk.corpus import treebank

    seen = defaultdict(Counter)
    for w, t in treebank.tagged_words():
        seen[w.lower()][t] += 1
    kind = lambda t: (  # noqa: E731
        "ing" if t == "VBG" else "past" if t in ("VBD", "VBN") else "verb"
        if t in ("VB", "VBP", "VBZ", "MD") else "noun" if t.startswith("NN")
        else "adj" if t.startswith(("JJ", "RB")) else "det" if t in ("DT", "PRP$", "PDT")
        else "pron" if t == "PRP" else "other"
    )  # fmt: skip
    return {w: kind(c.most_common(1)[0][0]) for w, c in seen.items()}


class Asked:
    def __init__(self, scorer, text: str):
        self.t = t = Prompted(scorer, "EleutherAI/pythia-31m", text, 3000, 8, 0)
        t.book()
        self.count = np.array(t.init["book"], float)
        self.starts = np.array(t.init["bookStarts"], float)
        caps = np.array([w[0].isupper() for w in t.vocab])
        self.share = self.count[caps].sum() / self.count.sum()
        self.passages = t.passages()
        self.at = defaultdict(list)
        for s in self.passages:
            for i, w in enumerate(s):
                self.at[w].append((s, i))
        self.common = np.argsort(-self.count)[:400]
        rng = random.Random(4)
        long = [s for s in self.passages if len(s) >= 8]
        self.fixed = [tuple(rng.choice(long)[:n]) for n in (1, 4, 8) for _ in range(24)]
        self.usual = t._next_logprobs(self.fixed)
        self.tag = TAGS

    def leads(self, front):
        """Shares of the words that lead, as `headsAfter` has them. Only words whose first
        token is likely enough to matter are asked for whole."""
        t = self.t
        ctx = t.joined(front, ("x",))[:-1] if front[-1:] != (GLUE,) else front[:-1]
        if front[-1:] == (GLUE,):
            first = [
                t.sc.tok(w, add_special_tokens=False)["input_ids"][0] for w in t.vocab
            ]
        else:
            first = t.first_tok.cpu().numpy()
        p = np.exp(t._next_logprobs([ctx], cols=first)[0])
        some = np.flatnonzero(p > 1e-5)
        lp = t.bonds.tail_logprobs(
            [t.joined(front, (t.vocab[i],)) for i in some], [len(ctx)] * len(some)
        )[0]
        q = np.zeros(len(p))
        q[some] = np.exp(lp)
        order = np.argsort(-q)
        cum = np.cumsum(q[order])
        q[order[np.r_[0, cum[:-1]] >= KEPT * cum[-1]]] = 0
        return q / q.sum()

    def worms(self, heads, n, rng):
        picks = rng.choices(range(len(heads)), weights=heads, k=8 * n)
        out = []
        for i in picks:
            w = self.t.vocab[i]
            if self.at[w] and len(out) < n:
                s, k = rng.choice(self.at[w])
                out.append(tuple(s[k : k + 1 + len(out) % 8]))
        return out

    def score(self, opening: str) -> dict:
        t, rng = self.t, random.Random(1)
        front = tuple(opening.split())
        near = bare = None
        if front:
            near, bare = t.shares(front)
            front += (GLUE,) * (bare > near)
            heads = self.leads(front)
        else:
            heads = self.starts / self.starts.sum()
        worms = self.worms(heads, 40, rng)
        after = t._next_logprobs([t.joined(front, w) for w in worms])
        all_ = self.count.sum()
        if front:
            lift = (after - t._next_logprobs(worms))[[len(w) <= 4 for w in worms]].mean(
                0
            )
            words = self.count * np.exp(TILT * lift)
            words = np.maximum(0, words / words.sum() - self.share * heads)
        else:
            words = self.count - self.starts
        lead = heads * self.share * all_
        cnt = lead + words / words.sum() * (1 - self.share) * all_
        want = np.exp(after - t.marg)
        hunt = (want @ lead) / (want @ cnt)
        out = {
            "opening": opening,
            "have": max(near, bare) if near is not None else None,
            "glued": bool(near is not None and bare > near),
            "same": float((heads**2).sum()),
            "hunt": float(hunt.mean()),
            "hunters": float((hunt > 0.5).mean()),
        }
        top = np.argsort(-heads)[:12]
        out["leads"] = [[t.vocab[i], round(float(heads[i]), 3)] for i in top]
        mix = Counter()
        for i in np.flatnonzero(heads):
            mix[self.tag.get(t.vocab[i].lower().strip(MARKS), "?")] += float(heads[i])
        out["tags"] = {k: round(v, 3) for k, v in mix.most_common()}
        if front:
            d = t._next_logprobs([t.joined(front, w) for w in self.fixed]) - self.usual
            p = self.count / all_
            d -= (d * p).sum(1, keepdims=True)
            spread = np.sqrt((d**2 * p).sum(1)).reshape(3, -1).mean(1)
            out["hold"] = [round(float(v), 3) for v in spread]
            out["way"] = d[24:].mean(0)[self.common].round(2).tolist()
        return out


TAGS = tags()


def main():
    scorer = load_scorer("EleutherAI/pythia-31m")
    sets = json.loads((HERE / "openings.json").read_text())
    openings = dict.fromkeys(o for s in sets.values() for g in s.values() for o in g)
    for text in sys.argv[1:]:
        asked = Asked(scorer, text)
        got = [asked.score(o) for o in ("", *openings)]
        (OUT / f"scores_{text}.json").write_text(json.dumps(got))
        print(f"{text}: {len(got) - 1} openings", flush=True)


if __name__ == "__main__":
    main()
