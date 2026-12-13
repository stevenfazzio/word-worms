"""Render a soup run (cache/soup_<name>.json) as experiments/out/soup_<name>.html."""

import argparse
import html
import json
from pathlib import Path

import pandas as pd
from plotly.subplots import make_subplots

HERE = Path(__file__).parent
CACHE = HERE.parent / "cache"
OUT = HERE / "out"  # generated pages, not tracked
BINS = ["1", "2", "3–4", "5–8", "9–16", "17–32", "33+"]
BIN_COLORS = [
    "#3a3d45",
    "#4b5563",
    "#5b7a8c",
    "#7fb7d9",
    "#9fd0c0",
    "#d6a84a",
    "#e0614a",
]


def chain_html(c: dict) -> str:
    parts = []
    for i, w in enumerate(c["words"]):
        parts.append(f"<span class='w'>{html.escape(w)}</span>")
        if i < len(c["bonds"]):
            b, orig = c["bonds"][i], c["original"][i]
            p = max(0.0, min(1.0, (b + 6) / 14))
            cls = "o" if orig else "g"
            parts.append(
                f"<span class='b {cls}' title='{b:.1f} · {'original' if orig else 'graft'}'>"
                f"<span style='height:{1 + 6 * p * p:.1f}px;opacity:{0.35 + 0.65 * p:.2f}'>"
                "</span></span>"
            )
    n_g = len(c["original"]) - sum(c["original"])
    meta = f"{len(c['words'])} words · {n_g} grafts · age {c['age']}"
    return f"<div class='chain'>{''.join(parts)}<span class='meta'>{meta}</span></div>"


def figure(log: pd.DataFrame, cfg: dict) -> str:
    fig = make_subplots(
        rows=5,
        cols=1,
        shared_xaxes=True,
        vertical_spacing=0.035,
        subplot_titles=[
            "temperature",
            "share of words in chains of each length",
            "chain length: mean and longest",
            "mean bond strength · share of bonds original to the book",
            "breaks and grafts per tick (20-tick mean)",
        ],
        specs=[[{}], [{}], [{"secondary_y": True}], [{"secondary_y": True}], [{}]],
    )
    t = log.t
    fig.add_scatter(x=t, y=log["T"], line_color="#e0614a", name="T", row=1, col=1)
    hist = pd.DataFrame(log["hist"].tolist(), columns=BINS)
    total = hist.sum(axis=1)
    for b, color in zip(BINS, BIN_COLORS):
        fig.add_scatter(
            x=t,
            y=hist[b] / total,
            stackgroup="h",
            line_width=0,
            fillcolor=color,
            name=f"len {b}",
            row=2,
            col=1,
        )
    fig.add_scatter(
        x=t, y=log.mean_len, line_color="#7fb7d9", name="mean length", row=3, col=1
    )
    fig.add_scatter(
        x=t,
        y=log.max_len,
        line_color="#d6a84a",
        name="longest",
        row=3,
        col=1,
        secondary_y=True,
    )
    fig.add_scatter(
        x=t, y=log.mean_bond, line_color="#9fd0c0", name="mean bond", row=4, col=1
    )
    fig.add_scatter(
        x=t,
        y=log.frac_original,
        line_color="#c77dba",
        name="original bonds",
        row=4,
        col=1,
        secondary_y=True,
    )
    for col, color in [("broken", "#e0614a"), ("grafts", "#7cc48a")]:
        fig.add_scatter(
            x=t,
            y=log[col].rolling(20, min_periods=1).mean(),
            line_color=color,
            name=col,
            row=5,
            col=1,
        )
    fig.update_layout(
        template="plotly_dark",
        height=1100,
        paper_bgcolor="#101114",
        plot_bgcolor="#101114",
        margin=dict(l=50, r=50, t=40, b=40),
        legend=dict(orientation="h", y=-0.05),
        hovermode="x unified",
    )
    fig.update_yaxes(tickformat=".0%", row=2, col=1)
    fig.update_yaxes(tickformat=".0%", row=4, col=1, secondary_y=True)
    fig.update_xaxes(title_text="tick", row=5, col=1)
    return fig.to_html(full_html=False, include_plotlyjs="inline")


def pick_snapshots(snaps: list[dict], cfg: dict) -> list[tuple[str, dict]]:
    """The coldest and hottest moment of each season, plus the end."""
    out, season = [], cfg["season"]
    by_t = {s["t"]: s for s in snaps}

    def nearest(t):
        return by_t[min(by_t, key=lambda x: abs(x - t))]

    for k in range(cfg["ticks"] // season + 1):
        for label, t in [("hot", k * season), ("cold", k * season + season // 2)]:
            if t <= snaps[-1]["t"]:
                out.append((label, nearest(t)))
    if out[-1][1]["t"] != snaps[-1]["t"]:
        out.append(("end", snaps[-1]))
    return out


def anthology(snaps: list[dict], n: int = 24) -> list[dict]:
    """Best novel chains seen at any point, deduplicated by text."""
    seen, pool = set(), []
    for s in snaps:
        for c in s["novel"] + s["bound"]:
            key = " ".join(c["words"])
            grafts = len(c["original"]) - sum(c["original"])
            if key in seen or len(c["words"]) < 6 or grafts < len(c["original"]) / 2:
                continue
            seen.add(key)
            pool.append({**c, "t": s["t"], "score": sum(c["bonds"]) / len(c["bonds"])})
    return sorted(pool, key=lambda c: -c["score"])[:n]


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("name")
    args = ap.parse_args()
    d = json.loads((CACHE / f"soup_{args.name}.json").read_text())
    cfg, cal, log = d["config"], d["calib"], pd.DataFrame(d["log"])

    snaps_html = ""
    for label, s in pick_snapshots(d["snapshots"], cfg):
        snaps_html += (
            f"<h3>t = {s['t']} · T = {s['T']:.2f} <span class='tag'>{label}</span></h3>"
            "<div class='cols'><div><h4>Most strongly bound</h4>"
            + "".join(chain_html(c) for c in s["bound"][:5])
            + "</div><div><h4>Mostly grafted, strongest</h4>"
            + "".join(chain_html(c) for c in s["novel"][:5])
            + "</div></div>"
        )
    anth = "".join(
        chain_html(c).replace(
            "</div>", f" <span class='meta'>· t={c['t']}</span></div>", 1
        )
        for c in anthology(d["snapshots"])
    )
    final = "".join(chain_html(c) for c in d["final"][:15])
    secs = log.secs.sum()

    page = TEMPLATE.format(
        name=html.escape(args.name),
        n_words=sum(len(c["words"]) for c in d["final"]),
        ticks=len(log),
        mins=secs / 60,
        cfg=html.escape(
            ", ".join(
                f"{k}={v:.3g}" if isinstance(v, float) else f"{k}={v}"
                for k, v in cfg.items()
            )
        ),
        real=cal["real_median"],
        seam=cal["seam_median"],
        graft=cal["graft_median"],
        auc=cal["real_vs_graft_auc"],
        pauc=cal["punct_auc"],
        fig=figure(log, cfg),
        snaps=snaps_html,
        anth=anth,
        final=final,
    )
    OUT.mkdir(exist_ok=True)
    out = OUT / f"soup_{args.name}.html"
    out.write_text(page)
    print(f"wrote {out}")


TEMPLATE = """<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Soup · {name}</title>
<style>
  body {{ background:#101114; color:#e8e4da; font:15px/1.5 -apple-system, system-ui, sans-serif;
         max-width:1150px; margin:40px auto; padding:0 24px; }}
  h1 {{ font:400 34px/1.2 Georgia, serif; margin-bottom:4px; }}
  h2 {{ font:400 22px Georgia, serif; margin-top:44px; border-bottom:1px solid #2a2b30; padding-bottom:6px; }}
  h3 {{ font:400 17px Georgia, serif; margin:28px 0 4px; }}
  h4 {{ margin:6px 0; font-weight:600; color:#7d7a72; font-size:12px; text-transform:uppercase; letter-spacing:.05em; }}
  p {{ color:#cfcbc1; }} code {{ color:#a9a598; font-size:12px; }}
  .dim {{ color:#7d7a72; font-size:12px; }}
  .tag {{ font:11px sans-serif; color:#101114; background:#7d7a72; border-radius:3px; padding:1px 6px; vertical-align:middle; }}
  .cols {{ display:grid; grid-template-columns:1fr 1fr; gap:28px; }}
  .chain {{ font:17px/2 Georgia, serif; margin:2px 0 8px; }}
  .w {{ white-space:nowrap; }}
  .b {{ display:inline-flex; align-items:center; width:16px; height:14px; vertical-align:middle; }}
  .b span {{ display:block; width:100%; border-radius:3px; }}
  .b.o span {{ background:#8a8f99; }}
  .b.g span {{ background:#d6a84a; }}
  .meta {{ font:11px sans-serif; color:#7d7a72; margin-left:10px; }}
  .legend span {{ margin-right:18px; }}
</style></head><body>
<h1>The soup: <i>Frankenstein</i>, torn up and left to reassemble</h1>
<p class="dim">run <code>{name}</code> · {n_words} words · {ticks} ticks · {mins:.0f} min of compute<br><code>{cfg}</code></p>
<p>Bonds calibrated on the book: real junctions median <b>{real:.1f}</b>, junctions at punctuation <b>{seam:.1f}</b>,
random grafts <b>{graft:.1f}</b> nats. A real junction beats a random graft {auc:.0%} of the time, and weak bonds fall
at punctuation with AUC {pauc:.2f}.</p>
<p class="legend dim"><span><span style="display:inline-block;width:16px;height:4px;background:#8a8f99;border-radius:2px;vertical-align:middle"></span> bond original to the book</span>
<span><span style="display:inline-block;width:16px;height:4px;background:#d6a84a;border-radius:2px;vertical-align:middle"></span> graft</span>
<span>thickness = strength · hover a bond for its value</span></p>

<h2>1 · Over time</h2>
{fig}

<h2>2 · Anthology: the strongest mostly grafted chains seen</h2>
<p>Chains of 6+ words, at least half of whose bonds are new, ranked by mean bond, from every snapshot.</p>
{anth}

<h2>3 · Seasons</h2>
{snaps}

<h2>4 · The world at the end: longest chains</h2>
{final}
</body></html>
"""

if __name__ == "__main__":
    main()
