"""Evaluate junction scores against the gold break points and render an HTML report.

Reads cache/<name>.parquet and cache/<name>_sentences.json from score.py and
writes experiments/out/report.html.
"""

import argparse
import html
import json
import random
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.stats import mannwhitneyu, spearmanr

HERE = Path(__file__).parent
CACHE = HERE.parent / "cache"
OUT = HERE / "out"  # generated pages, not tracked

SCORES = {
    "pmi_k1": "PMI, 1 word each side",
    "pmi_k3": "PMI, 3 words each side",
    "pmi_k6": "PMI, 6 words each side",
    "pmi_k3_adj": "PMI, 3 each side, edge-corrected",
    "pmi_k6_adj": "PMI, 6 each side, edge-corrected",
    "pmi_k3_bos": "old estimator: PMI 3 each side vs. start of text",
    "logp_next": "baseline: log P(next word | left)",
}
CORPORA = {
    "moby_dick": "Moby-Dick",
    "pride_prejudice": "Pride and Prejudice",
    "leaves_of_grass": "Leaves of Grass",
    "ptb_wsj": "Penn Treebank (WSJ)",
}
FUNCTION_WORDS = set(
    """a an the of in on at to for from by with and or but nor so yet as if than that
    which who whom whose this these those it its he she they them his her their we us
    our you your i me my is was are were be been being have has had do does did not
    no all any some such there then""".split()
)


# --------------------------------------------------------------------------- metrics


def edge_correct(df: pd.DataFrame, k: int) -> pd.Series:
    """Windowed PMI is weaker near chain ends only because the window is clipped.
    Subtract the mean score for each window shape (words available left, right),
    a lookup table of at most k*k numbers that the simulation could use directly."""
    left, right = df.j.clip(upper=k), (df.n - df.j).clip(upper=k)
    col = df[f"pmi_k{k}"]
    return col - col.groupby([left, right]).transform("mean") + col.mean()


def auc_weak_at_punct(g: pd.DataFrame, col: str) -> float:
    """P(score at a punctuated junction < score at an unpunctuated one)."""
    p, q = g.loc[g.punct, col], g.loc[~g.punct, col]
    if len(p) == 0 or len(q) == 0:
        return float("nan")
    u = mannwhitneyu(q, p, alternative="two-sided").statistic
    return u / (len(p) * len(q))


def first_break_hits(g: pd.DataFrame, col: str, gold) -> tuple[float, float]:
    """How often the weakest junction in a sentence is a gold break, vs. chance."""
    hits, chance = [], []
    for _, s in g.groupby("sid"):
        is_gold = gold(s)
        if not is_gold.any():
            continue
        hits.append(bool(is_gold.iloc[int(np.argmin(s[col].to_numpy()))]))
        chance.append(is_gold.mean())
    return float(np.mean(hits)), float(np.mean(chance))


def mean_spearman(g: pd.DataFrame, x: str, y: str = "depth") -> float:
    rs = []
    for _, s in g.groupby("sid"):
        if s[x].nunique() > 1 and s[y].nunique() > 1:
            rs.append(spearmanr(s[x], s[y]).statistic)
    return float(np.mean(rs))


def mean_partial_spearman(g: pd.DataFrame, x: str, y: str = "depth") -> float:
    """Per-sentence rank correlation of x and y after regressing position out of both."""
    rs = []
    for _, s in g.groupby("sid"):
        if len(s) < 5 or s[x].nunique() < 2 or s[y].nunique() < 2:
            continue
        r = s[[x, y, "j"]].rank()
        X = np.c_[np.ones(len(r)), r.j]
        a, b = (
            v - X @ np.linalg.lstsq(X, v, rcond=None)[0]
            for v in (r[x].values, r[y].values)
        )
        if a.std() > 0 and b.std() > 0:
            rs.append(np.corrcoef(a, b)[0, 1])
    return float(np.mean(rs))


def is_root_break(s: pd.DataFrame) -> pd.Series:
    return s.depth == s.depth.min()


def metrics(df: pd.DataFrame) -> dict:
    out = {"punct_auc": {}, "punct_first": {}, "ptb_rho": {}, "ptb_first": {}}
    for c in CORPORA:
        g = df[df.corpus == c]
        out["punct_auc"][c] = {s: auc_weak_at_punct(g, s) for s in SCORES}
        out["punct_first"][c] = {
            s: first_break_hits(g, s, lambda x: x.punct) for s in SCORES
        }
    ptb = df[df.corpus == "ptb_wsj"].copy()
    out["ptb_rho"] = {s: mean_spearman(ptb, s) for s in SCORES}
    out["ptb_rho"]["position"] = mean_spearman(ptb, "j")
    out["ptb_prho"] = {s: mean_partial_spearman(ptb, s) for s in SCORES}
    out["ptb_first"] = {s: first_break_hits(ptb, s, is_root_break) for s in SCORES}
    return out


# --------------------------------------------------------------------------- html


def bar(v: float, lo: float, hi: float, fmt: str = "{:.2f}") -> str:
    if v != v:  # nan
        return "<td>–</td>"
    w = max(0.0, min(1.0, (v - lo) / (hi - lo))) * 100
    return f'<td class="num"><span class="bar" style="width:{w:.0f}%"></span>{fmt.format(v)}</td>'


def table_punct(m: dict) -> str:
    head = "".join(f"<th>{CORPORA[c]}</th>" for c in CORPORA)
    rows = []
    for s, label in SCORES.items():
        cells = "".join(bar(m["punct_auc"][c][s], 0.5, 1.0) for c in CORPORA)
        rows.append(f"<tr><th class='rowh'>{label}</th>{cells}</tr>")
    return f"<table><tr><th></th>{head}</tr>{''.join(rows)}</table>"


def table_first(m: dict) -> str:
    head = "".join(f"<th>{CORPORA[c]}</th>" for c in CORPORA if c != "ptb_wsj")
    rows = []
    for s, label in SCORES.items():
        cells = ""
        for c in CORPORA:
            if c == "ptb_wsj":
                continue
            hit, chance = m["punct_first"][c][s]
            cells += bar(hit, 0, 1, "{:.0%}").replace(
                "</td>", f" <span class='dim'>vs {chance:.0%}</span></td>"
            )
        rows.append(f"<tr><th class='rowh'>{label}</th>{cells}</tr>")
    return f"<table><tr><th></th>{head}</tr>{''.join(rows)}</table>"


def table_ptb(m: dict) -> str:
    rows = []
    for s, label in list(SCORES.items()) + [
        ("position", "baseline: position in sentence")
    ]:
        rho = m["ptb_rho"][s]
        first = m["ptb_first"].get(s)
        fcell = (
            bar(first[0], 0, 1, "{:.0%}").replace(
                "</td>", f" <span class='dim'>vs {first[1]:.0%}</span></td>"
            )
            if first
            else "<td>–</td>"
        )
        prho = m["ptb_prho"].get(s)
        pcell = bar(prho, 0, 0.6) if prho is not None else "<td>–</td>"
        rows.append(
            f"<tr><th class='rowh'>{label}</th>{bar(rho, 0, 0.6)}{pcell}{fcell}</tr>"
        )
    return (
        "<table><tr><th></th><th>Spearman ρ with tree depth</th>"
        "<th>ρ, position regressed out</th>"
        "<th>weakest junction is a top-level break</th></tr>"
        f"{''.join(rows)}</table>"
    )


def glue_table(df: pd.DataFrame, col: str) -> str:
    d = df.assign(
        lf=df.left.str.lower().isin(FUNCTION_WORDS),
        rf=df.right.str.lower().isin(FUNCTION_WORDS),
    )
    d = d[~d.punct]
    kinds = {
        "content → content": d[~d.lf & ~d.rf],
        "content → function": d[~d.lf & d.rf],
        "function → content": d[d.lf & ~d.rf],
        "function → function": d[d.lf & d.rf],
    }
    rows = "".join(
        f"<tr><th class='rowh'>{k}</th><td class='num'>{len(v)}</td>"
        f"<td class='num'>{v[col].median():.2f}</td></tr>"
        for k, v in kinds.items()
    )
    return (
        "<table><tr><th>unpunctuated junction</th><th>n</th>"
        f"<th>median bond</th></tr>{rows}</table>"
    )


def extremes(df: pd.DataFrame, col: str, n: int = 14) -> str:
    def li(r):
        g = f"<span class='gold'>{html.escape(r.gap)}</span>" if r.gap else ""
        return (
            f"<li><span class='w'>{html.escape(r.left)}</span>{g} "
            f"<span class='w'>{html.escape(r.right)}</span>"
            f"<span class='dim'> {getattr(r, col):.1f} · {CORPORA[r.corpus]}</span></li>"
        )

    strong = df.nlargest(n, col)
    false_breaks = df[~df.punct].nsmallest(n, col)
    ignored = df[df.punct].nlargest(n, col)
    return f"""
    <div class="cols3">
      <div><h4>Strongest bonds</h4><ul>{"".join(li(r) for r in strong.itertuples())}</ul></div>
      <div><h4>Weakest bonds with no punctuation</h4>
        <ul>{"".join(li(r) for r in false_breaks.itertuples())}</ul></div>
      <div><h4>Strongest bonds across punctuation</h4>
        <ul>{"".join(li(r) for r in ignored.itertuples())}</ul></div>
    </div>"""


def gallery_data(
    df: pd.DataFrame, sents: list[dict], per_corpus: int, seed: int
) -> dict:
    rng = random.Random(seed)
    # global percentile of each score, so bond thickness is comparable across sentences
    pct = {s: df[s].rank(pct=True).to_numpy() for s in SCORES}
    df = df.assign(**{f"{s}_p": pct[s] for s in SCORES})
    by_sid = {sid: g.sort_values("j") for sid, g in df.groupby("sid")}
    out = {}
    for c in CORPORA:
        pool = [s for s in sents if s["corpus"] == c and s["sid"] in by_sid]
        chosen = rng.sample(pool, min(per_corpus, len(pool)))
        out[c] = [
            {
                "words": s["words"],
                "gaps": s["gaps"],
                "depth": s["depth"],
                "scores": {
                    k: [round(v, 2) for v in by_sid[s["sid"]][k]] for k in SCORES
                },
                "pct": {
                    k: [round(v, 3) for v in by_sid[s["sid"]][f"{k}_p"]] for k in SCORES
                },
            }
            for s in chosen
        ]
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--name", default="junctions")
    ap.add_argument(
        "--focus", default="pmi_k3_adj", help="score used for the diagnostics"
    )
    ap.add_argument("--per-corpus", type=int, default=12)
    ap.add_argument("--out", default="report.html")
    args = ap.parse_args()

    df = pd.read_parquet(CACHE / f"{args.name}.parquet")
    for k in (3, 6):
        df[f"pmi_k{k}_adj"] = edge_correct(df, k)
    sents = json.loads((CACHE / f"{args.name}_sentences.json").read_text())
    m = metrics(df)
    (CACHE / f"{args.name}_metrics.json").write_text(json.dumps(m, indent=1))

    model = df.model.iloc[0]
    page = TEMPLATE.format(
        model=html.escape(model),
        n_sent=df.sid.nunique(),
        n_junc=len(df),
        focus_label=SCORES[args.focus],
        table_punct=table_punct(m),
        table_first=table_first(m),
        table_ptb=table_ptb(m),
        glue=glue_table(df, args.focus),
        extremes=extremes(df, args.focus),
        data=json.dumps(gallery_data(df, sents, args.per_corpus, 0)),
        scores=json.dumps(SCORES),
        corpora=json.dumps(CORPORA),
        focus=args.focus,
    )
    OUT.mkdir(exist_ok=True)
    (OUT / args.out).write_text(page)
    print(f"wrote {OUT / args.out}")


TEMPLATE = """<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<title>Where does language break?</title>
<style>
  :root {{ --bg:#101114; --fg:#e8e4da; --dim:#7d7a72; --gold:#d6a84a; --weak:#e0614a;
          --strong:#7fb7d9; --line:#2a2b30; }}
  body {{ background:var(--bg); color:var(--fg); font:15px/1.5 -apple-system, system-ui, sans-serif;
         max-width:1100px; margin:40px auto; padding:0 24px; }}
  h1 {{ font:400 34px/1.2 Georgia, serif; margin-bottom:4px; }}
  h2 {{ font:400 22px Georgia, serif; margin-top:48px; border-bottom:1px solid var(--line); padding-bottom:6px; }}
  h4 {{ margin:0 0 6px; font-weight:600; color:var(--dim); font-size:13px; text-transform:uppercase; letter-spacing:.05em; }}
  p, li {{ color:#cfcbc1; }}
  .dim {{ color:var(--dim); font-size:12px; }}
  .gold {{ color:var(--gold); }}
  table {{ border-collapse:collapse; margin:12px 0; font-size:14px; }}
  th, td {{ padding:6px 12px; text-align:left; border-bottom:1px solid var(--line); }}
  th {{ font-weight:500; color:var(--dim); }}
  th.rowh {{ color:var(--fg); font-weight:400; }}
  td.num {{ position:relative; min-width:120px; font-variant-numeric:tabular-nums; }}
  .bar {{ position:absolute; left:0; top:4px; bottom:4px; background:#2f4a5c; z-index:-1; border-radius:2px; }}
  td.num {{ z-index:0; }}
  .cols3 {{ display:grid; grid-template-columns:repeat(3, 1fr); gap:24px; }}
  .cols3 ul {{ list-style:none; padding:0; margin:0; font-size:14px; }}
  .w {{ font-family:Georgia, serif; }}
  .controls {{ margin:16px 0; display:flex; gap:16px; align-items:center; flex-wrap:wrap; }}
  select {{ background:#1c1d22; color:var(--fg); border:1px solid var(--line); padding:4px 8px; border-radius:4px; }}
  .sent {{ margin:22px 0 30px; font:19px/1 Georgia, serif; display:flex; flex-wrap:wrap; row-gap:30px; }}
  .tok {{ display:inline-flex; align-items:center; }}
  .bond {{ position:relative; display:inline-block; width:22px; height:24px; }}
  .bond .ln {{ position:absolute; left:2px; right:2px; top:50%; transform:translateY(-50%); border-radius:4px; }}
  .bond .p {{ position:absolute; top:-15px; left:0; right:0; text-align:center; font:12px monospace; color:var(--gold); }}
  .bond .r {{ position:absolute; bottom:-17px; left:0; right:0; text-align:center; font:11px sans-serif; color:var(--weak); font-weight:700; }}
  .bond .d {{ position:absolute; bottom:-16px; left:0; right:0; text-align:center; font:10px sans-serif; color:var(--dim); }}
  .bond:hover .ln {{ outline:1px solid var(--fg); }}
  .legend {{ display:flex; gap:24px; font-size:13px; color:var(--dim); align-items:center; }}
</style></head><body>

<h1>Where does language break?</h1>
<p class="dim">Model <code>{model}</code> · {n_sent} sentences · {n_junc} junctions · punctuation stripped before scoring</p>

<p>Each junction between two words gets a bond strength:
<b>PMI = log P(right | left) − log P(right)</b>, i.e. how much the words on one side tell you
about the words on the other. log P(right) is averaged over random contexts from the same text,
not measured at the start of a text as in the first run (that row is kept for comparison). If coherence is a good basis for the simulation's physics,
chains should be weakest exactly where a reader feels a seam. There are two gold standards:
the punctuation that was removed (all four corpora), and the depth in the gold parse tree
(Penn Treebank only), where a shallow common ancestor means a major syntactic boundary.</p>

<h2>1 · Do weak bonds fall where punctuation was?</h2>
<p>ROC AUC: the chance that a junction that had punctuation scores weaker than one that
didn't. 0.5 is chance, 1.0 is perfect.</p>
{table_punct}
<p>Same question, put the way the simulation would ask it: when a sentence breaks at its single
weakest bond, how often is that a punctuated junction? (The grey figure is chance.)</p>
{table_first}

<h2>2 · Do weak bonds follow syntax?</h2>
<p>Penn Treebank sample. ρ is the mean per-sentence Spearman correlation between bond strength
and the depth of the two words' lowest common ancestor. English is mostly right-branching, so
"later in the sentence = deeper" is a strong trivial baseline, shown last.</p>
{table_ptb}

<h2>3 · Glue words and odd bonds</h2>
<p>Diagnostics for <b>{focus_label}</b>. If function words were sticky regardless of meaning,
junctions next to them would be much stronger than content-word junctions.</p>
{glue}
{extremes}

<h2>4 · Sentences</h2>
<div class="controls">
  <label>Score <select id="score"></select></label>
  <label>Corpus <select id="corpus"></select></label>
  <div class="legend">
    <span><span style="display:inline-block;width:22px;height:7px;background:var(--strong);border-radius:3px;vertical-align:middle"></span> strong bond</span>
    <span><span style="display:inline-block;width:22px;height:1px;background:var(--weak);vertical-align:middle"></span> weak bond</span>
    <span><span class="gold">,</span> stripped punctuation</span>
    <span style="color:var(--weak);font-weight:700">1 2 3</span> <span>order it would break</span>
  </div>
</div>
<div id="gallery"></div>

<script>
const DATA = {data};
const SCORES = {scores};
const CORPORA = {corpora};
const sSel = document.getElementById('score'), cSel = document.getElementById('corpus');
for (const [k, v] of Object.entries(SCORES)) sSel.add(new Option(v, k));
for (const [k, v] of Object.entries(CORPORA)) cSel.add(new Option(v, k));
sSel.value = '{focus}';
function lerp(a, b, t) {{ return a.map((x, i) => Math.round(x + (b[i] - x) * t)); }}
function render() {{
  const score = sSel.value, g = document.getElementById('gallery');
  g.innerHTML = '';
  for (const s of DATA[cSel.value]) {{
    const div = document.createElement('div'); div.className = 'sent';
    const vals = s.scores[score], pct = s.pct[score];
    const order = vals.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    const rank = {{}}; order.slice(0, 3).forEach((j, r) => rank[j] = r + 1);
    s.words.forEach((w, i) => {{
      const t = document.createElement('span'); t.className = 'tok'; t.textContent = w;
      div.appendChild(t);
      if (i < s.words.length - 1) {{
        const p = pct[i], b = document.createElement('span'); b.className = 'bond';
        const [r, gg, bb] = lerp([224, 97, 74], [127, 183, 217], p);
        b.innerHTML = `<span class="ln" style="height:${{(1 + 7 * p * p).toFixed(1)}}px;background:rgb(${{r}},${{gg}},${{bb}});opacity:${{(0.35 + 0.65 * p).toFixed(2)}}"></span>`
          + (s.gaps[i] ? `<span class="p">${{s.gaps[i].replace(/</g, '&lt;')}}</span>` : '')
          + (rank[i] ? `<span class="r">${{rank[i]}}</span>` : (s.depth ? `<span class="d">${{s.depth[i]}}</span>` : ''));
        b.title = `${{w}} | ${{s.words[i + 1]}}\\n${{SCORES[score]}}: ${{vals[i]}}\\npercentile: ${{(p * 100).toFixed(0)}}`
          + (s.depth ? `\\ntree depth of common ancestor: ${{s.depth[i]}}` : '');
        div.appendChild(b);
      }}
    }});
    g.appendChild(div);
  }}
}}
sSel.onchange = cSel.onchange = render; render();
</script>
</body></html>
"""

if __name__ == "__main__":
    main()
