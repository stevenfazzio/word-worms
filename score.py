"""Score every word junction in a sample of sentences with a causal LM.

Bond strength at junction j (between w[j-1] and w[j]) is the pointwise mutual
information between what is left and right of it:

    pmi = log P(right | left) - log P(right)

computed for windows of k words on each side. log P(right) is the marginal,
estimated as log-mean-exp of P(right | L) over M random 3-word contexts L from the
same corpus. (An earlier version used P(right | start of text), which inflated
the bonds of rare-word fragments; it is kept as pmi_k*_bos for comparison.)
Punctuation is stripped before scoring, as it will be in the simulation, and kept
aside as one gold standard for "where a reader feels a break". The Penn Treebank
sample adds a second, syntactic gold standard: the depth of the lowest common
ancestor of the two words in the gold parse tree.

Writes cache/junctions.parquet (one row per junction) and cache/sentences.json.
"""

import argparse
import json
import random
import re
from pathlib import Path

import nltk
import numpy as np
import pandas as pd
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

ROOT = Path(__file__).parent
DATA = ROOT / "data"
CACHE = ROOT / "cache"
CACHE.mkdir(exist_ok=True)  # not tracked, so a fresh clone starts without it

WINDOWS = [1, 3, 6]
MARGINAL_CONTEXT = 3  # words in each random context
MIN_WORDS, MAX_WORDS = 10, 35

BOOKS = {
    # corpus name: (file, text that marks the start of the body)
    "moby_dick": ("pg2701.txt", "Call me Ishmael"),
    "pride_prejudice": ("pg1342.txt", "It is a truth universally acknowledged"),
    "leaves_of_grass": ("pg1322.txt", "One’s-self I sing"),
}

# The exact version of each model that the README's figures were measured on. What a name
# on Hugging Face stands for can change (pythia-31m's did, in February 2026), and a bond
# scale belongs to one set of weights. Files in cache/ are named by model and not by
# version, so empty it after changing one of these. Any other model is taken as it
# stands today. MODELS.txt names the two that the site carries.
PINNED = {
    "EleutherAI/pythia-31m": "e556ace21b489575e94e9d50b6dad2fcc7419679",
    "HuggingFaceTB/SmolLM2-135M": "93efa2f097d58c2a74874c7e644dbc9b0cee75a2",
    "Qwen/Qwen2.5-0.5B": "060db6499f32faf8b98477b0a26969ef7d8b9987",
    "google/gemma-2-2b": "c5ebcd40d208330abc697524c919956e692655cf",
}

WORD_RE = re.compile(r"[A-Za-z]+(?:['\-][A-Za-z]+)*")
SENTENCE_RE = re.compile(r"(?<=[.!?])\s+")
# a full stop that ends no sentence, though a text is split there: a title's or an initial's
SHORT_RE = re.compile(r"\b(?:Mr|Mrs|Messrs|Dr|St|No|[A-HJ-Z])\.$")


# --------------------------------------------------------------------------- corpora


def book_sentences(
    path: Path,
    start_marker: str,
    word_re: re.Pattern = WORD_RE,
    sentence_re: re.Pattern = SENTENCE_RE,
    clean: tuple[tuple[str, str], ...] = (),
) -> list[dict]:
    """A Project Gutenberg text's sentences of ordinary length, headings left out.
    `clean` is regex replacements to make first: (pattern, replacement). `starts` says
    whether one begins where a sentence does, and not after "Mr." or in the middle of
    "Oh! my friend"."""
    text = path.read_text(encoding="utf-8")
    end = text.find("*** END OF")
    text = text[: end if end > 0 else None]
    start = text.find(start_marker)
    if start < 0:
        raise ValueError(f"start marker not found in {path.name}: {start_marker!r}")
    text = text[start:].replace("’", "'").replace("‘", "'").replace("_", "")
    for pattern, new in clean:
        text = re.sub(pattern, new, text)

    out = []
    for para in re.split(r"\n\s*\n", text):
        para = " ".join(para.split())
        pieces = sentence_re.split(para)
        for before, sent in zip(["", *pieces], pieces):
            matches = list(word_re.finditer(sent))
            words = [m.group() for m in matches]
            if not MIN_WORDS <= len(words) <= MAX_WORDS:
                continue
            if sum(w[0].isupper() for w in words) > 0.5 * len(words):  # headings
                continue
            gaps = [
                sent[a.end() : b.start()].strip() for a, b in zip(matches, matches[1:])
            ]
            starts = words[0][0].isupper() and not SHORT_RE.search(before)
            out.append(
                {
                    "text": sent,
                    "words": words,
                    "gaps": gaps,
                    "depth": None,
                    "starts": starts,
                }
            )
    return out


PTB_PUNCT = {",", ".", ":", "``", "''", "-LRB-", "-RRB-"}
CLITICS = {"'s", "n't", "'re", "'ll", "'d", "'ve", "'m", "'"}


def ptb_sentences() -> list[dict]:
    nltk.data.path.insert(0, str(DATA / "nltk"))
    try:
        nltk.data.find("corpora/treebank")
    except LookupError:  # first run here: fetch the Penn Treebank sample NLTK offers
        nltk.download("treebank", download_dir=str(DATA / "nltk"), quiet=True)
    from nltk.corpus import treebank

    out = []
    for tree in treebank.parsed_sents():
        leaves = list(zip(tree.pos(), tree.treepositions("leaves")))
        if any(re.search(r"\d", w) or t in {"$", "#"} for (w, t), _ in leaves):
            continue
        # word: [text, first leaf position, last leaf position]; gap: punctuation seen
        words, gaps, pending = [], [], ""
        for (w, t), pos in leaves:
            if t == "-NONE-":
                continue
            if t in PTB_PUNCT:
                pending += w if t not in {"-LRB-", "-RRB-"} else "()"
                continue
            if words and w in CLITICS and not pending:
                words[-1][0] += w
                words[-1][2] = pos
                continue
            if words:
                gaps.append(pending.replace("``", '"').replace("''", '"'))
            pending = ""
            words.append([w, pos, pos])
        if not MIN_WORDS <= len(words) <= MAX_WORDS:
            continue

        def lca_depth(a, b):
            n = 0
            while n < min(len(a), len(b)) and a[n] == b[n]:
                n += 1
            return n

        depth = [lca_depth(words[i][2], words[i + 1][1]) for i in range(len(words) - 1)]
        out.append(
            {
                "text": " ".join(tree.leaves()),
                "words": [w[0] for w in words],
                "gaps": gaps,
                "depth": depth,
            }
        )
    return out


def load_sentences(n_book: int, n_ptb: int, seed: int) -> list[dict]:
    rng = random.Random(seed)
    sents = []
    for name, (fname, marker) in BOOKS.items():
        pool = book_sentences(DATA / fname, marker)
        for s in rng.sample(pool, min(n_book, len(pool))):
            sents.append({"corpus": name, **s})
    pool = ptb_sentences()
    for s in rng.sample(pool, min(n_ptb, len(pool))):
        sents.append({"corpus": "ptb_wsj", **s})
    for i, s in enumerate(sents):
        s["sid"] = i
    return sents


# --------------------------------------------------------------------------- scoring


def revision(model_name: str) -> str:
    return PINNED.get(model_name, "main")


class Scorer:
    """Log-probability of each word in [BOS] + words, with words tokenized one by
    one (with a leading space) so a word's tokens never depend on its neighbours."""

    def __init__(self, model_name: str, device: str, batch_size: int):
        rev = revision(model_name)
        self.tok = AutoTokenizer.from_pretrained(model_name, revision=rev)
        self.model = AutoModelForCausalLM.from_pretrained(
            model_name, revision=rev, dtype=torch.float32
        ).to(device)
        self.model.eval()
        # the transformer and its vocabulary layer, whatever this model calls them
        self.body = self.model.base_model
        self.head = self.model.get_output_embeddings()
        self.device = device
        self.batch_size = batch_size
        self.bos = self.tok.bos_token_id
        if self.bos is None:
            self.bos = self.tok.eos_token_id
        self._word_ids: dict[str, list[int]] = {}

    def word_ids(self, w: str) -> list[int]:
        if w not in self._word_ids:
            self._word_ids[w] = self.tok(" " + w, add_special_tokens=False)["input_ids"]
        return self._word_ids[w]

    @torch.no_grad()
    def word_logprobs(self, seqs: list[list[str]]) -> list[list[float]]:
        """For each word sequence, log P(word_i | BOS, words_<i) for every i."""
        encoded = []
        for words in seqs:
            ids, owner = [self.bos], [-1]
            for i, w in enumerate(words):
                wid = self.word_ids(w)
                ids += wid
                owner += [i] * len(wid)
            encoded.append((ids, owner))

        results: list[list[float] | None] = [None] * len(seqs)
        order = sorted(range(len(seqs)), key=lambda i: len(encoded[i][0]))
        for b in range(0, len(order), self.batch_size):
            idx = order[b : b + self.batch_size]
            maxlen = max(len(encoded[i][0]) for i in idx)
            pad = self.tok.pad_token_id if self.tok.pad_token_id is not None else 0
            input_ids = torch.full((len(idx), maxlen), pad, dtype=torch.long)
            attn = torch.zeros((len(idx), maxlen), dtype=torch.long)
            for r, i in enumerate(idx):
                ids = encoded[i][0]
                input_ids[r, : len(ids)] = torch.tensor(ids)
                attn[r, : len(ids)] = 1
            logits = self.model(
                input_ids=input_ids.to(self.device), attention_mask=attn.to(self.device)
            ).logits[:, :-1]
            # log p(token) = logit - logsumexp(logits), without materialising log_softmax
            target = input_ids[:, 1:].to(self.device).unsqueeze(-1)
            tok_lp = logits.gather(-1, target).squeeze(-1) - torch.logsumexp(
                logits, dim=-1
            )
            tok_lp = tok_lp.float().cpu()
            for r, i in enumerate(idx):
                ids, owner = encoded[i]
                row = tok_lp[r].tolist()
                per_word = [0.0] * len(seqs[i])
                for t in range(1, len(ids)):
                    per_word[owner[t]] += row[t - 1]
                results[i] = per_word
        return results


def marginal_contexts(
    sents: list[dict], m: int, seed: int
) -> dict[str, list[list[str]]]:
    """M random 3-word windows per corpus: the "typical surroundings" that a
    fragment's marginal probability is averaged over."""
    rng = random.Random(seed + 1)
    out = {}
    for c in sorted({s["corpus"] for s in sents}):
        pool = [s["words"] for s in sents if s["corpus"] == c]
        ctx = []
        for _ in range(m):
            w = rng.choice(pool)
            p = rng.randrange(0, len(w) - MARGINAL_CONTEXT + 1)
            ctx.append(w[p : p + MARGINAL_CONTEXT])
        out[c] = ctx
    return out


def log_marginals(
    items: list[tuple[str, tuple[str, ...]]],
    contexts: dict[str, list[list[str]]],
    scorer: "Scorer",
) -> dict[tuple[str, tuple[str, ...]], list[float]]:
    """For each (corpus, fragment R): log E_L P(R[:p] | L) for every prefix length p,
    with L ranging over that corpus's random contexts. This is the marginal that
    PMI is defined against, estimated by log-mean-exp over the M contexts."""
    items = list(dict.fromkeys(items))
    jobs = [(it, ctx) for it in items for ctx in contexts[it[0]]]
    print(f"marginals: {len(items)} fragments x {len(contexts[items[0][0]])} contexts")
    lps = scorer.word_logprobs([list(ctx) + list(it[1]) for it, ctx in jobs])
    per_item: dict = {}
    for (it, ctx), lp in zip(jobs, lps):
        per_item.setdefault(it, []).append(np.cumsum(lp[len(ctx) :]))
    out = {}
    for it, rows in per_item.items():
        a = np.stack(rows)  # contexts x prefix length
        mx = a.max(axis=0)
        out[it] = list(mx + np.log(np.exp(a - mx).mean(axis=0)))
    return out


def score_sentences(
    sents: list[dict], scorer: Scorer, contexts: dict[str, list[list[str]]]
) -> pd.DataFrame:
    # One pass per suffix w[s:] of every sentence gives the conditionals:
    #   log P(w[j:j+m] | w[j-k:j])      -> pass s=j-k, words k .. k+m-1
    #   log P(w[j:j+m] | start of text) -> pass s=j,   first m words (old baseline)
    jobs = [(si, s) for si, sent in enumerate(sents) for s in range(len(sent["words"]))]
    print(f"{len(sents)} sentences, {len(jobs)} suffix passes")
    lps = scorer.word_logprobs([sents[si]["words"][s:] for si, s in jobs])
    passes = {job: lp for job, lp in zip(jobs, lps)}

    kmax = max(WINDOWS)
    frag = {
        (sent["corpus"], tuple(sent["words"][j : j + kmax]))
        for sent in sents
        for j in range(1, len(sent["words"]))
    }
    marg = log_marginals(sorted(frag), contexts, scorer)

    rows = []
    for si, sent in enumerate(sents):
        w = sent["words"]
        n = len(w)

        def lp(left_start: int, j: int, m: int) -> float:
            p = passes[(si, left_start)]
            off = j - left_start
            return sum(p[off : off + m])

        for j in range(1, n):
            mg = marg[(sent["corpus"], tuple(w[j : j + kmax]))]
            row = {
                "corpus": sent["corpus"],
                "sid": sent["sid"],
                "j": j,
                "n": n,
                "left": w[j - 1],
                "right": w[j],
                "gap": sent["gaps"][j - 1],
                "punct": sent["gaps"][j - 1] != "",
                "depth": sent["depth"][j - 1] if sent["depth"] else None,
                # baseline: how predictable is the next word given everything before it
                "logp_next": lp(0, j, 1),
            }
            for k in WINDOWS:
                m = min(k, n - j)
                cond = lp(max(0, j - k), j, m)
                row[f"pmi_k{k}"] = cond - mg[m - 1]
                row[f"pmi_k{k}_bos"] = cond - lp(j, j, m)
            rows.append(row)
    return pd.DataFrame(rows)


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--model", default="Qwen/Qwen2.5-0.5B")
    ap.add_argument("--n-book", type=int, default=150, help="sentences per book")
    ap.add_argument("--n-ptb", type=int, default=300, help="treebank sentences")
    ap.add_argument("--batch-size", type=int, default=128)
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument(
        "--contexts", type=int, default=8, help="random contexts per marginal"
    )
    ap.add_argument("--out", default="junctions")
    args = ap.parse_args()

    device = "mps" if torch.backends.mps.is_available() else "cpu"
    sents = load_sentences(args.n_book, args.n_ptb, args.seed)
    scorer = Scorer(args.model, device, args.batch_size)
    contexts = marginal_contexts(sents, args.contexts, args.seed)
    df = score_sentences(sents, scorer, contexts)
    df["model"] = args.model

    CACHE.mkdir(exist_ok=True)
    df.to_parquet(CACHE / f"{args.out}.parquet")
    (CACHE / f"{args.out}_sentences.json").write_text(json.dumps(sents, indent=1))
    print(f"wrote {len(df)} junctions to {CACHE / (args.out + '.parquet')}")


if __name__ == "__main__":
    main()
