"""Splice test: can bond strength tell a real junction from a graft?

In the simulation most junctions are made by one chain biting another, so the
physics only works if grafts are usually weaker than the joins of real text.
For one interior junction per sentence (3 words available on each side) we
keep the 3 words on the left and attach different right-hand fragments:

  real        the 3 words that actually follow
  random      3 words from a random position in another sentence, same book
  fragment    3 words that start where real text has a seam (a sentence start or
              just after punctuation), like a chain that broke off at a weak bond
  cross       3 words from a random position in a different corpus
  best_of_N   the strongest of N `fragment` candidates: what a hunter that is
              drawn to its likely continuations would graft

Bond = PMI with 3 words each side against the marginal over random contexts, as
in score.py. All junctions here have a full window, so no edge correction is
needed. The old start-of-text estimator is kept as pmi_bos for comparison.

Reads cache/junctions_sentences.json, writes cache/splice.parquet and
experiments/out/splice.html.
"""

import argparse
import html
import json
import random
from pathlib import Path

import numpy as np
import pandas as pd
import plotly.graph_objects as go
import torch
from scipy.stats import mannwhitneyu

from score import CACHE, Scorer, log_marginals, marginal_contexts

OUT = Path(__file__).parent / "out"  # generated pages, not tracked

K = 3
CORPORA = {
    "moby_dick": "Moby-Dick",
    "pride_prejudice": "Pride and Prejudice",
    "leaves_of_grass": "Leaves of Grass",
    "ptb_wsj": "Penn Treebank (WSJ)",
}
KINDS = {
    "real_joined": ("real junction, no punctuation", "#7fb7d9"),
    "real_seam": ("real junction at punctuation", "#d6a84a"),
    "random": ("random graft, same book", "#e0614a"),
    "fragment": ("graft of a natural fragment", "#c77dba"),
    "cross": ("graft from another corpus", "#8a8f99"),
    "best": ("best of N fragment grafts", "#7cc48a"),
}


def build_cases(sents: list[dict], n_best: int, seed: int) -> list[dict]:
    rng = random.Random(seed)
    by_corpus: dict[str, list[dict]] = {}
    for s in sents:
        by_corpus.setdefault(s["corpus"], []).append(s)

    def random_segment(pool, exclude):
        while True:
            s = rng.choice(pool)
            if s["sid"] != exclude:
                p = rng.randrange(0, len(s["words"]) - K + 1)
                return s["words"][p : p + K]

    # fragments that begin at a natural seam, per corpus
    frags: dict[str, list[tuple[int, list[str]]]] = {}
    for c, pool in by_corpus.items():
        frags[c] = [
            (s["sid"], s["words"][p : p + K])
            for s in pool
            for p in range(len(s["words"]) - K + 1)
            if p == 0 or s["gaps"][p - 1]
        ]

    cases = []
    for s in sents:
        w, c = s["words"], s["corpus"]
        j = rng.randrange(K, len(w) - K + 1)
        left = w[j - K : j]
        base = {"corpus": c, "sid": s["sid"], "left": left}
        real = "real_seam" if s["gaps"][j - 1] else "real_joined"
        cases.append(
            {**base, "kind": real, "right": w[j : j + K], "gap": s["gaps"][j - 1]}
        )
        cases.append(
            {**base, "kind": "random", "right": random_segment(by_corpus[c], s["sid"])}
        )
        own = [f for f in frags[c] if f[0] != s["sid"]]
        cases.append({**base, "kind": "fragment", "right": rng.choice(own)[1]})
        other = rng.choice([o for o in by_corpus if o != c])
        cases.append(
            {**base, "kind": "cross", "right": random_segment(by_corpus[other], -1)}
        )
        for r in rng.sample(own, n_best):
            cases.append({**base, "kind": "candidate", "right": r[1]})
    return cases


def score_cases(cases: list[dict], scorer: Scorer, contexts) -> pd.DataFrame:
    seqs = {}
    for c in cases:
        seqs[tuple(c["left"] + c["right"])] = None
        seqs[tuple(c["right"])] = None
    keys = list(seqs)
    print(f"{len(cases)} junctions, {len(keys)} unique passes")
    for k, lp in zip(keys, scorer.word_logprobs([list(k) for k in keys])):
        seqs[k] = lp
    # the marginal is taken over the left side's corpus: the world the graft lives in
    marg = log_marginals(
        sorted({(c["corpus"], tuple(c["right"])) for c in cases}), contexts, scorer
    )
    rows = []
    for c in cases:
        cond = sum(seqs[tuple(c["left"] + c["right"])][-K:])
        rows.append(
            {
                **c,
                "pmi": cond - marg[(c["corpus"], tuple(c["right"]))][K - 1],
                "pmi_bos": cond - sum(seqs[tuple(c["right"])]),
            }
        )
    df = pd.DataFrame(rows)
    # the best candidate per left context, as chosen by each estimator
    cand = df[df.kind == "candidate"]
    best = cand.loc[cand.groupby("sid").pmi.idxmax()].assign(kind="best")
    best_bos = cand.loc[cand.groupby("sid").pmi_bos.idxmax()].assign(kind="best_bos")
    return pd.concat([df[df.kind != "candidate"], best, best_bos], ignore_index=True)


# --------------------------------------------------------------------------- report


def auc(hi: pd.Series, lo: pd.Series) -> float:
    """P(a draw from hi scores above a draw from lo)."""
    return mannwhitneyu(hi, lo, alternative="two-sided").statistic / (len(hi) * len(lo))


def cell(v: float, lo=0.5, hi=1.0, fmt="{:.2f}") -> str:
    w = max(0.0, min(1.0, (v - lo) / (hi - lo))) * 100
    return f'<td class="num"><span class="bar" style="width:{w:.0f}%"></span>{fmt.format(v)}</td>'


def donors(df: pd.DataFrame, kind: str, col: str) -> str:
    """How concentrated the hunters' choices are: a few fragments winning
    everywhere means they bond to anything."""
    b = df[df.kind == kind]
    counts = b.right.map(" ".join).value_counts()
    top = ", ".join(f"<i>{html.escape(r)}</i> ×{n}" for r, n in counts.head(3).items())
    return (
        f"<td class='num'>{len(counts)} / {len(b)}</td>"
        f"<td class='num'>{b[col].median():.1f}</td><td>{top}</td>"
    )


def report(df: pd.DataFrame, n_best: int, model: str) -> str:
    donor_table = (
        "<table><tr><th>estimator</th><th>distinct winning fragments</th>"
        "<th>median winning bond</th><th>most frequent winners</th></tr>"
        f"<tr><th class='rowh'>marginal over random contexts (used here)</th>{donors(df, 'best', 'pmi')}</tr>"
        f"<tr><th class='rowh'>start of text (previous run)</th>{donors(df, 'best_bos', 'pmi_bos')}</tr>"
        "</table>"
    )
    df = df[df.kind != "best_bos"]
    real = df[df.kind.isin(["real_joined", "real_seam"])]
    seam = df[df.kind == "real_seam"]
    groups = [("all", df)] + [(c, df[df.corpus == c]) for c in CORPORA]

    # AUC table: real vs each graft type
    head = "".join(f"<th>{'All' if g == 'all' else CORPORA[g]}</th>" for g, _ in groups)
    rows = []
    for kind in ["random", "fragment", "cross", "best"]:
        cells = ""
        for _, g in groups:
            r = g[g.kind.isin(["real_joined", "real_seam"])].pmi
            cells += cell(auc(r, g[g.kind == kind].pmi))
        rows.append(f"<tr><th class='rowh'>{KINDS[kind][0]}</th>{cells}</tr>")
    cells = ""
    for _, g in groups:
        s = g[g.kind == "real_seam"].pmi
        cells += (
            cell(auc(s, g[g.kind == "fragment"].pmi)) if len(s) > 5 else "<td>–</td>"
        )
    rows.append(f"<tr><th class='rowh'>real seam vs. fragment graft</th>{cells}</tr>")
    auc_table = (
        f"<table><tr><th>real junction vs.</th>{head}</tr>{''.join(rows)}</table>"
    )

    # medians, and what the gap means as a survival ratio
    med = df.groupby("kind").pmi.median()
    med_rows = "".join(
        f"<tr><th class='rowh'><span class='sw' style='background:{KINDS[k][1]}'></span>"
        f"{KINDS[k][0]}</th><td class='num'>{(df.kind == k).sum()}</td>"
        f"<td class='num'>{med[k]:.1f}</td></tr>"
        for k in KINDS
    )
    med_table = f"<table><tr><th></th><th>n</th><th>median bond (nats)</th></tr>{med_rows}</table>"
    gap = med["real_joined"] - med["random"]
    best_pct = (
        df[df.kind == "best"].pmi.to_numpy()[:, None] > real.pmi.to_numpy()
    ).mean()

    # distribution figure
    fig = go.Figure()
    for k, (label, color) in KINDS.items():
        fig.add_histogram(
            x=df[df.kind == k].pmi,
            name=label,
            marker_color=color,
            opacity=0.55,
            histnorm="probability density",
            xbins=dict(size=1.5),
        )
    fig.update_layout(
        barmode="overlay",
        template="plotly_dark",
        height=380,
        paper_bgcolor="#101114",
        plot_bgcolor="#101114",
        margin=dict(l=40, r=20, t=10, b=40),
        xaxis_title="bond strength (PMI, nats)",
        legend=dict(orientation="h", y=-0.2),
    )
    fig_html = fig.to_html(full_html=False, include_plotlyjs="inline")

    # examples: the strongest best-of-N grafts, and some typical random grafts
    def ex(rows, cls):
        out = []
        for r in rows.itertuples():
            out.append(
                f"<li><span class='l'>… {html.escape(' '.join(r.left))}</span>"
                f"<span class='j {cls}'></span>"
                f"<span class='r'>{html.escape(' '.join(r.right))} …</span>"
                f"<span class='dim'> {r.pmi:.1f} · {CORPORA[r.corpus]}</span></li>"
            )
        return "".join(out)

    best_ex = df[df.kind == "best"].nlargest(16, "pmi")
    best_typ = df[df.kind == "best"].sample(12, random_state=1)
    rand_ex = df[df.kind == "random"].sample(12, random_state=2)

    return TEMPLATE.format(
        model=html.escape(model),
        n=df.sid.nunique(),
        n_best=n_best,
        auc_table=auc_table,
        donor_table=donor_table,
        med_table=med_table,
        fig=fig_html,
        gap=gap,
        ratio=np.exp(gap),
        best_pct=best_pct,
        n_seam=len(seam),
        best_ex=ex(best_ex, "good"),
        best_typ=ex(best_typ, "good"),
        rand_ex=ex(rand_ex, "bad"),
    )


TEMPLATE = """<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Splice test</title>
<style>
  body {{ background:#101114; color:#e8e4da; font:15px/1.5 -apple-system, system-ui, sans-serif;
         max-width:1100px; margin:40px auto; padding:0 24px; }}
  h1 {{ font:400 34px/1.2 Georgia, serif; margin-bottom:4px; }}
  h2 {{ font:400 22px Georgia, serif; margin-top:44px; border-bottom:1px solid #2a2b30; padding-bottom:6px; }}
  p {{ color:#cfcbc1; }}
  .dim {{ color:#7d7a72; font-size:12px; }}
  table {{ border-collapse:collapse; margin:12px 0; font-size:14px; }}
  th, td {{ padding:6px 12px; text-align:left; border-bottom:1px solid #2a2b30; }}
  th {{ font-weight:500; color:#7d7a72; }}
  th.rowh {{ color:#e8e4da; font-weight:400; }}
  td.num {{ position:relative; min-width:90px; font-variant-numeric:tabular-nums; z-index:0; }}
  .bar {{ position:absolute; left:0; top:4px; bottom:4px; background:#2f4a5c; z-index:-1; border-radius:2px; }}
  .sw {{ display:inline-block; width:10px; height:10px; border-radius:2px; margin-right:8px; }}
  ul {{ list-style:none; padding:0; }}
  li {{ font:17px/1.9 Georgia, serif; }}
  .l {{ color:#a9a598; }} .r {{ color:#e8e4da; }}
  .j {{ display:inline-block; width:18px; height:3px; margin:0 6px; vertical-align:middle; border-radius:2px; }}
  .j.good {{ background:#7cc48a; }} .j.bad {{ background:#e0614a; height:1px; }}
  .cols {{ display:grid; grid-template-columns:1fr 1fr; gap:32px; }}
  .big {{ font:400 20px/1.5 Georgia, serif; color:#e8e4da; }}
</style></head><body>
<h1>Can a bond tell a real joint from a graft?</h1>
<p class="dim">Model <code>{model}</code> · {n} left contexts · PMI with 3 words each side · best of {n_best} candidates</p>

<p>Each sentence gives up its 3 words before one junction. Different 3-word right-hand fragments are attached
and each bond is scored. The simulation needs grafts to be clearly weaker than real text. Otherwise
coherent chains have no reason to outlast incoherent ones.</p>

<p class="big">A typical real bond is {gap:.1f} nats stronger than a typical random graft. Under Boltzmann
breaking at temperature T = 1 nat, that's a {ratio:,.0f}× difference in break rate. At T = {gap:.1f} it's e ≈ 2.7×.
A hunter that picks the best of {n_best} grafts scores above {best_pct:.0%} of real bonds.</p>

<h2>1 · Separation</h2>
<p>AUC: the chance that a real junction is stronger than a graft of each kind (0.5 means indistinguishable).
The last row compares the weakest real joins, the ones at punctuation ({n_seam} of them), with fragment grafts.</p>
{auc_table}

<h2>2 · Universal donors</h2>
<p>For each left context, which of the {n_best} candidate fragments wins? If a few fragments win
everywhere, they bond to anything and would become parasites in the simulation.</p>
{donor_table}

<h2>3 · Distributions</h2>
{med_table}
{fig}

<h2>4 · What grafts look like</h2>
<div class="cols">
  <div><h3 class="dim">Strongest best-of-{n_best} grafts</h3><ul>{best_ex}</ul></div>
  <div><h3 class="dim">Typical best-of-{n_best} grafts</h3><ul>{best_typ}</ul>
       <h3 class="dim">Typical random grafts</h3><ul>{rand_ex}</ul></div>
</div>
</body></html>
"""


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--model", default="Qwen/Qwen2.5-0.5B")
    ap.add_argument("--n-best", type=int, default=16)
    ap.add_argument("--batch-size", type=int, default=128)
    ap.add_argument(
        "--contexts", type=int, default=8, help="random contexts per marginal"
    )
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--report-only", action="store_true")
    args = ap.parse_args()

    out = CACHE / "splice.parquet"
    if not args.report_only:
        sents = json.loads((CACHE / "junctions_sentences.json").read_text())
        cases = build_cases(sents, args.n_best, args.seed)
        device = "mps" if torch.backends.mps.is_available() else "cpu"
        contexts = marginal_contexts(sents, args.contexts, args.seed)
        df = score_cases(cases, Scorer(args.model, device, args.batch_size), contexts)
        df["model"] = args.model
        df.to_parquet(out)
    df = pd.read_parquet(out)
    df["left"], df["right"] = df.left.map(list), df.right.map(list)
    OUT.mkdir(exist_ok=True)
    (OUT / "splice.html").write_text(report(df, args.n_best, df.model.iloc[0]))
    print(f"wrote {OUT / 'splice.html'}")


if __name__ == "__main__":
    main()
