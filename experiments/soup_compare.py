"""Compare two soup runs side by side (default: the word-source A/B).

PYTHONPATH=. uv run python experiments/soup_compare.py ab_freq ab_book
"""

import argparse
import html
import json
from pathlib import Path

import numpy as np
import pandas as pd
from plotly.subplots import make_subplots

from soup_report import anthology, chain_html

HERE = Path(__file__).parent
CACHE = HERE.parent / "cache"
OUT = HERE / "out"  # generated pages, not tracked
COLORS = ["#7fb7d9", "#d6a84a"]
LABELS = {"freq": "English word frequencies", "book": "words from Frankenstein"}


def load(name: str) -> dict:
    d = json.loads((CACHE / f"soup_{name}.json").read_text())
    d["df"] = pd.DataFrame(d["log"])
    h = np.array(d["df"]["hist"].tolist())
    d["df"]["share_5plus"] = h[:, 3:].sum(1) / h.sum(1)  # words in chains of 5+
    d["label"] = LABELS.get(d["config"]["source"], name)
    return d


def cold_window(d: dict, half: int = 50) -> pd.DataFrame:
    season = d["config"]["season"]
    df = d["df"]
    return df[(df.t >= season // 2 - half) & (df.t <= season // 2 + half)]


def cold_snapshot(d: dict) -> dict:
    target = d["config"]["season"] // 2
    return min(d["snapshots"], key=lambda s: abs(s["t"] - target))


def summary(runs: list[dict]) -> str:
    rows = {
        "mean bond, cold phase": lambda d: f"{cold_window(d).mean_bond.mean():.2f}",
        "mean chain length, cold phase": lambda d: f"{cold_window(d).mean_len.mean():.1f}",
        "longest chain, cold phase": lambda d: f"{cold_window(d).max_len.max()}",
        "words in chains of 5+, cold phase": lambda d: f"{cold_window(d).share_5plus.mean():.0%}",
        "mean bond of the 8 most bound chains, coldest snapshot": lambda d: (
            f"{np.mean([np.mean(c['bonds']) for c in cold_snapshot(d)['bound']]):.2f}"
        ),
        "bonds weaker than theta, cold phase": lambda d: (
            f"{cold_window(d).frac_weak.mean():.0%}"
            if "frac_weak" in d["df"]
            else "not logged"
        ),
        "grafts over the run": lambda d: f"{d['df'].grafts.sum():,}",
        "bites over the run": lambda d: (
            f"{d['df'].bites.sum():,}" if "bites" in d["df"] else "none (no bite move)"
        ),
        "breaks over the run": lambda d: f"{d['df'].broken.sum():,}",
        "distinct words in the soup": lambda d: f"{len({w for c in d['final'] for w in c['words']}):,}",
        "compute": lambda d: f"{d['df'].secs.sum() / 60:.0f} min",
    }
    head = "".join(
        f"<th style='color:{c}'>{html.escape(d['label'])}</th>"
        for d, c in zip(runs, COLORS)
    )
    body = "".join(
        f"<tr><th class='rowh'>{k}</th>"
        + "".join(f"<td class='num'>{f(d)}</td>" for d in runs)
        + "</tr>"
        for k, f in rows.items()
    )
    return f"<table><tr><th></th>{head}</tr>{body}</table>"


def figure(runs: list[dict]) -> str:
    panels = [
        ("T", "temperature", None),
        ("mean_len", "mean chain length", None),
        ("share_5plus", "share of words in chains of 5+", ".0%"),
        ("mean_bond", "mean bond strength", None),
        ("grafts", "grafts per tick (20-tick mean)", None),
    ]
    fig = make_subplots(
        rows=len(panels),
        cols=1,
        shared_xaxes=True,
        vertical_spacing=0.04,
        subplot_titles=[p[1] for p in panels],
    )
    for d, color in zip(runs, COLORS):
        for r, (col, _, _) in enumerate(panels, start=1):
            y = d["df"][col]
            if col == "grafts":
                y = y.rolling(20, min_periods=1).mean()
            fig.add_scatter(
                x=d["df"].t,
                y=y,
                line_color=color,
                name=d["label"],
                legendgroup=d["label"],
                showlegend=r == 1,
                row=r,
                col=1,
            )
    for r, (_, _, fmt) in enumerate(panels, start=1):
        if fmt:
            fig.update_yaxes(tickformat=fmt, row=r, col=1)
    fig.update_layout(
        template="plotly_dark",
        height=1000,
        paper_bgcolor="#101114",
        plot_bgcolor="#101114",
        margin=dict(l=50, r=30, t=40, b=40),
        legend=dict(orientation="h", y=1.06),
        hovermode="x unified",
    )
    fig.update_xaxes(title_text="tick", row=len(panels), col=1)
    return fig.to_html(full_html=False, include_plotlyjs="inline")


def column(d: dict, color: str) -> str:
    snap = cold_snapshot(d)
    anth = "".join(chain_html(c) for c in anthology(d["snapshots"], 14))
    bound = "".join(chain_html(c) for c in snap["bound"][:6])
    return (
        f"<div><h3 style='color:{color}'>{html.escape(d['label'])}</h3>"
        f"<h4>Anthology</h4>{anth}"
        f"<h4>Most strongly bound at the coldest point (t = {snap['t']})</h4>{bound}</div>"
    )


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("runs", nargs=2)
    ap.add_argument("--out", default="soup_compare.html")
    ap.add_argument("--labels", nargs=2, help="column names (default: by word source)")
    ap.add_argument("--title", default="Soup A/B: where the words come from")
    ap.add_argument("--heading", default="Where should the words come from?")
    ap.add_argument(
        "--intro", default=AB_INTRO, help="HTML paragraph under the heading"
    )
    args = ap.parse_args()
    runs = [load(n) for n in args.runs]
    for d, lab in zip(runs, args.labels or []):
        d["label"] = lab
    cfg = runs[0]["config"]
    shared = {
        k: v
        for k, v in cfg.items()
        if k not in ("source", "name") and runs[1]["config"].get(k) == v
    }
    page = TEMPLATE.format(
        cfg=html.escape(
            ", ".join(
                f"{k}={v:.3g}" if isinstance(v, float) else f"{k}={v}"
                for k, v in shared.items()
            )
        ),
        title=html.escape(args.title),
        heading=html.escape(args.heading),
        intro=args.intro,
        summary=summary(runs),
        fig=figure(runs),
        cols="".join(column(d, c) for d, c in zip(runs, COLORS)),
    )
    OUT.mkdir(exist_ok=True)
    (OUT / args.out).write_text(page)
    print(f"wrote {OUT / args.out}")


AB_INTRO = """Two soups with identical physics, calibration (general English: three 19th-century books and WSJ prose),
casing rule and random seed. Both start from single words. The only difference is the material:
words sampled in proportion to their frequency in English (<code>wordfreq</code>), or the words of randomly
chosen sentences from <i>Frankenstein</i>. One run per arm, so small differences are noise."""

TEMPLATE = """<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>{title}</title>
<style>
  body {{ background:#101114; color:#e8e4da; font:15px/1.5 -apple-system, system-ui, sans-serif;
         max-width:1200px; margin:40px auto; padding:0 24px; }}
  h1 {{ font:400 32px/1.2 Georgia, serif; margin-bottom:4px; }}
  h2 {{ font:400 22px Georgia, serif; margin-top:44px; border-bottom:1px solid #2a2b30; padding-bottom:6px; }}
  h3 {{ font:400 19px Georgia, serif; margin:10px 0; }}
  h4 {{ margin:18px 0 6px; font-weight:600; color:#7d7a72; font-size:12px; text-transform:uppercase; letter-spacing:.05em; }}
  p {{ color:#cfcbc1; }} code {{ color:#a9a598; font-size:12px; }}
  table {{ border-collapse:collapse; margin:12px 0; font-size:14px; }}
  th, td {{ padding:6px 14px; text-align:left; border-bottom:1px solid #2a2b30; }}
  th {{ font-weight:500; color:#7d7a72; }} th.rowh {{ color:#e8e4da; font-weight:400; }}
  td.num {{ font-variant-numeric:tabular-nums; }}
  .cols {{ display:grid; grid-template-columns:1fr 1fr; gap:36px; }}
  .chain {{ font:16px/2 Georgia, serif; margin:2px 0 6px; }}
  .w {{ white-space:nowrap; }}
  .b {{ display:inline-flex; align-items:center; width:14px; height:14px; vertical-align:middle; }}
  .b span {{ display:block; width:100%; border-radius:3px; }}
  .b.o span {{ background:#8a8f99; }} .b.g span {{ background:#d6a84a; }}
  .meta {{ font:11px sans-serif; color:#7d7a72; margin-left:8px; }}
</style></head><body>
<h1>{heading}</h1>
<p>{intro}</p>
<p class="dim"><code>{cfg}</code></p>
<h2>1 · Summary</h2>
{summary}
<h2>2 · Over one season</h2>
{fig}
<h2>3 · What they wrote</h2>
<p class="dim">Grey bonds: two words that were neighbours in the source text. Gold: grafts. Thickness: strength.</p>
<div class="cols">{cols}</div>
</body></html>
"""

if __name__ == "__main__":
    main()
