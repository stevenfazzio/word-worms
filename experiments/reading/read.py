"""Have readers, not language-model scores, say how well the tank's joints read.

    PYTHONPATH=. uv run python experiments/reading/read.py pick      # items.json
    PYTHONPATH=. uv run python experiments/reading/read.py sheet     # a page to rate 50 on;
                                      # ratings already given can follow, as below
    PYTHONPATH=. uv run python experiments/reading/read.py claude    # all 200, three times
    PYTHONPATH=. uv run python experiments/reading/read.py steven "12:4 87:2 ..."
    PYTHONPATH=. uv run python experiments/reading/read.py check     # did the reading work?
    PYTHONPATH=. uv run python experiments/reading/read.py results

`check` says nothing about how the tank did, so it can be run before every reader is in.
"""

import json
import random
import re
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from scipy.stats import rankdata

from bonds import frankenstein_sentences
from joints import ITEMS, MODELS, OUT, bonds
from tank import K, printed

HERE = Path(__file__).parent
RATINGS = HERE / "ratings.json"
READER = "claude-opus-5-6"
TIMES, BATCH = 3, 50
# joints to take of each kind, and how many of those go on the sheet. The first three are
# the tank's, all strong by Pythia; what differs is how many of Qwen and Gemma agree.
PLAN = {
    "both weak": (60, 15),
    "split": (35, 9),
    "both strong": (45, 10),
    "book": (30, 8),
    "graft": (30, 8),
}
TANK = list(PLAN)[:3]

SCALE = {
    5: "Follows naturally, as if written that way",
    4: "Follows, a little oddly",
    3: "Could follow, with some effort",
    2: "Hardly follows",
    1: "Does not follow: the words only happen to be side by side",
    0: "Can't say: the text before is already too broken",
}
QUESTION = "How well do the words after the bar follow from the words before it?"
NOTES = """Judge only the join at the bar, even where the words before it are strange. \
Answer 0 only if they are too broken for the question to mean anything. The text stops at \
most three words after the bar, wherever that falls, so stopping short is no fault, and \
neither is old-fashioned wording."""
ASK = f"Each line below is a snatch of text with a bar in it. {QUESTION}\n\n"
ASK += "\n".join(f"{n}  {what}" for n, what in SCALE.items()) + f"\n\n{NOTES}"


def pick() -> None:
    if ITEMS.exists():
        sys.exit("items.json is there already, and ratings may rest on it")
    rng = random.Random(11)
    joints = json.loads((OUT / "joints.json").read_text())
    weak = {m: bonds(m, joints) < 0.5 for m in ("pythia", "qwen", "gemma")}
    kinds = [
        None if p else ("both strong", "split", "both weak")[int(q) + int(g)]
        for p, q, g in zip(*weak.values())
    ]
    items, used = [], set()

    def fresh(words) -> bool:
        """No four words running that another item has: worms are saved many times over."""
        runs = {tuple(words[i : i + 4]) for i in range(max(1, len(words) - 3))}
        if runs & used:
            return False
        used.update(runs)
        return True

    def add(kind, L, R, stands_for) -> bool:
        if not fresh(L + R):
            return False
        items.append({"kind": kind, "L": L, "R": R, "stands_for": stands_for})
        return True

    for kind in TANK:
        pool = [j for j, k in zip(joints, kinds) if k == kind]
        rng.shuffle(pool)
        want, share = PLAN[kind][0], len(pool) / PLAN[kind][0]
        while want:
            j = pool.pop()
            want -= add(kind, j["L"], j["R"], share)

    # controls as long on each side of the bar as the tank's joints are
    book = [[f for f, _ in printed(s)] for s in frankenstein_sentences()]
    shapes = sorted((min(len(j["L"]), 24), len(j["R"])) for j in joints)
    for kind in ("book", "graft"):
        want = PLAN[kind][0]
        for k in range(want):
            n, r = shapes[(2 * k + 1) * len(shapes) // (2 * want)]
            done = False
            while not done:
                a, c = rng.sample([s for s in book if len(s) >= n + r], 2)
                i = rng.randrange(len(c) - r + 1)
                right = a[n : n + r] if kind == "book" else c[i : i + r]
                done = add(kind, a[:n], right, 1)

    rng.shuffle(items)
    for i, x in enumerate(items):
        x["id"], x["sheet"] = i + 1, False
    for kind, (_, n) in PLAN.items():
        for x in rng.sample([x for x in items if x["kind"] == kind], n):
            x["sheet"] = True
    ITEMS.write_text(json.dumps(items, indent=0, ensure_ascii=False) + "\n")
    print(len(items), "items,", sum(x["sheet"] for x in items), "on the sheet")
    assert K == max(len(x["R"]) for x in items)


def load(path) -> dict | list:
    return json.loads(path.read_text()) if path.exists() else {}


def save(who: str, ratings) -> None:
    RATINGS.write_text(json.dumps(load(RATINGS) | {who: ratings}, indent=0) + "\n")


def sheet(given: str = "") -> None:
    items = [x for x in load(ITEMS) if x["sheet"]]
    random.Random(5).shuffle(items)
    lines = [[x["id"], " ".join(x["L"]), " ".join(x["R"])] for x in items]
    page = (HERE / "sheet.html").read_text()
    told = {"question": QUESTION, "notes": NOTES, "scale": SCALE, "lines": lines}
    told["given"] = {int(a): int(b) for a, b in re.findall(r"(\d+):([0-5])", given)}
    page = page.replace("/*TOLD*/{}", json.dumps(told).replace("<", "\\u003c"))
    (OUT / "rate.html").write_text(page)
    print(f"{len(lines)} joints on {OUT / 'rate.html'}")


def bare_claude(ask: str) -> str:
    """What a Claude answers with no tools, files, memory or settings, in an empty folder."""
    bare = ["--setting-sources", "", "--strict-mcp-config", "--tools", ""]
    with tempfile.TemporaryDirectory() as empty:
        got = subprocess.run(
            ["claude", "-p", "--model", READER, "--effort", "high", *bare]
            + ["--no-session-persistence", "--output-format", "json"]
            + ["--system-prompt", "You are a careful reader of English."],
            input=ask,
            capture_output=True,
            text=True,
            cwd=empty,
            timeout=600,
        )
    if got.returncode or "{" not in got.stdout:
        raise RuntimeError(f"exit {got.returncode}: {(got.stdout + got.stderr)[:400]}")
    got = json.loads(got.stdout[got.stdout.index("{") :])
    if READER not in got["modelUsage"]:
        raise RuntimeError(f"read by {list(got['modelUsage'])}")
    return got["result"]


def one_batch(items: list[dict]) -> dict[int, int]:
    lines = [f"{x['id']}. {' '.join(x['L'])} | {' '.join(x['R'])}" for x in items]
    ask = ASK + "\n\n" + "\n".join(lines)
    ask += '\n\nAnswer with one line for each, its number and your rating, like "7: 3".'
    said = re.findall(r"^\W*(\d+)\W+([0-5])\b", bare_claude(ask), re.M)
    said = {int(a): int(b) for a, b in said}
    if set(said) != {x["id"] for x in items}:
        raise RuntimeError(f"{len(said)} ratings for {len(items)} joints")
    return said


def patiently(items: list, read=one_batch, tries: int = 3) -> dict:
    for left in reversed(range(tries)):
        try:
            return read(items)
        except (RuntimeError, ValueError, subprocess.SubprocessError) as e:
            if not left:
                raise
            print(f"asking again: {e}", flush=True)
            time.sleep(10 * (tries - left))


def claude() -> None:
    batches = []
    for t in range(TIMES):  # in other company each time
        items = random.Random(100 + t).sample(load(ITEMS), len(load(ITEMS)))
        batches += [(t, items[a : a + BATCH]) for a in range(0, len(items), BATCH)]
    with ThreadPoolExecutor(6) as pool:
        got = list(pool.map(lambda b: patiently(b[1]), batches))
    ratings = {}
    for t in range(TIMES):
        for (at, _), said in zip(batches, got):
            if at == t:
                for i, r in said.items():
                    ratings.setdefault(str(i), []).append(r)
    save("claude", ratings)
    print(f"{READER}: {len(ratings)} joints, {len(batches)} readings of {BATCH}")


def steven(text: str) -> None:
    said = {a: int(b) for a, b in re.findall(r"(\d+)\s*:\s*([0-5])\b", text)}
    asked = {str(x["id"]) for x in load(ITEMS) if x["sheet"]}
    if set(said) - asked:
        sys.exit(f"not on the sheet: {sorted(set(said) - asked)}")
    save("steven", said)
    print(f"{len(said)} of {len(asked)} rated")


def ranks_agree(x, y, w=None) -> float:
    """Spearman's correlation, each joint counting for as many as it stands for."""
    c = np.cov(rankdata(x), rankdata(y), aweights=w)
    return float(c[0, 1] / np.sqrt(c[0, 0] * c[1, 1]))


def spread(of, groups, n=2000) -> str:
    """A figure with its 95% range, drawing again within each kind of joint."""
    rng = np.random.default_rng(0)
    parts = [np.flatnonzero(groups == g) for g in np.unique(groups)]
    again = [
        of(np.concatenate([rng.choice(p, len(p)) for p in parts])) for _ in range(n)
    ]
    lo, hi = np.nanpercentile(again, [2.5, 97.5])
    return f"{of(np.arange(len(groups))):.2f} ({lo:.2f} to {hi:.2f})"


def verdict(r) -> float:
    """One reader's rating of a joint: nan if they could not say, or, of several readings,
    if most could not; otherwise the mean of those that could."""
    r = np.atleast_1d(r)
    return float(r[r > 0].mean()) if 2 * np.sum(r == 0) < len(r) else np.nan


def readers():
    items, said = load(ITEMS), load(RATINGS)
    out = {}
    for who, r in said.items():
        mine = [x for x in items if str(x["id"]) in r]
        out[who] = (mine, np.array([verdict(r[str(x["id"])]) for x in mine]))
    return out, said


def check() -> None:
    got, said = readers()
    for who, (mine, r) in got.items():
        kind, can = np.array([x["kind"] for x in mine]), ~np.isnan(r)
        book, graft = r[(kind == "book") & can], r[(kind == "graft") & can]
        auc = np.mean((book[:, None] > graft) + 0.5 * (book[:, None] == graft))
        print(f"{who}: {len(r)} joints; tells book from graft {auc:.2f} of the time")
    each = np.array(list(said.get("claude", {}).values()))
    if len(each):
        same = []
        for a in range(TIMES):
            for b in range(a):
                q = (each[:, a] > 0) & (each[:, b] > 0)
                same.append(ranks_agree(each[q, a], each[q, b]))
        print(
            f"claude with itself: {np.mean(same):.2f} (rank correlation of two readings)"
        )


def together(claude, steven) -> None:
    by_id = {x["id"]: v for x, v in zip(*claude)}
    mine, his = steven
    hers = np.array([by_id[x["id"]] for x in mine])
    no_h, no_c = np.isnan(his), np.isnan(hers)
    print(
        f"\nCan't say, of {len(his)}: Steven {no_h.sum()}, Claude {no_c.sum()}, ",
        end="",
    )
    print(f"both {(no_h & no_c).sum()}")
    can = ~(no_h | no_c)
    his, hers = his[can], hers[can]
    kind = np.array([x["kind"] for x in mine])[can]
    tank = np.isin(kind, TANK)
    print(f"Claude with Steven, rank correlation over the {len(his)} both could judge")
    print("  all:", spread(lambda i: ranks_agree(his[i], hers[i]), kind))
    print(
        f"  the tank's {tank.sum()}:",
        spread(lambda i: ranks_agree(his[tank][i], hers[tank][i]), kind[tank]),
    )
    print(f"  within one point: {np.mean(abs(his - hers) <= 1):.0%}")
    print(f"  mean rating: Steven {his.mean():.2f}, Claude {hers.mean():.2f}")


def results() -> None:
    check()
    got, _ = readers()
    if {"claude", "steven"} <= set(got):
        together(got["claude"], got["steven"])
    for who, (mine, r) in got.items():
        kind = np.array([x["kind"] for x in mine])
        w = np.array([x["stands_for"] for x in mine], float)
        tank = np.isin(kind, TANK)
        no, every = np.isnan(r), np.array([x["kind"] for x in mine])
        off = np.average(no[tank], weights=w[tank])
        print(f"\n{who}: could not say for {off:.0%} of the whole tank's joints")
        mine = [x for x, q in zip(mine, no) if not q]
        r, kind, w, tank = r[~no], kind[~no], w[~no], tank[~no]
        print("  mean rating of the rest, share of them under 3, and how many had none")
        for k in PLAN:
            q = kind == k
            print(f"  {k:12}", spread(lambda i: r[q][i].mean(), kind[q]), end="   ")
            print(f"{np.mean(r[q] < 3):.0%} of {q.sum()}   {no[every == k].sum()}")
        t, tw, tk = r[tank], w[tank], kind[tank]
        print("  whole tank  ", spread(lambda i: np.average(t[i], weights=tw[i]), tk))
        print("  rank correlation with each model's bond, over the whole tank:")
        for m in MODELS:
            z = bonds(m, [x for x, q in zip(mine, tank) if q])
            print(f"    {m:7}", spread(lambda i: ranks_agree(z[i], t[i], tw[i]), tk))
        both = np.mean([bonds(m, mine) for m in ("qwen", "gemma")], 0) - bonds(
            "pythia", mine
        )
        order = [i for i in np.argsort(both) if tank[i]]
        for title, take in (
            ("reads well, though the larger models scorn it", lambda i: r[i] >= 4),
            ("reads badly, as the larger models say", lambda i: r[i] <= 2),
        ):
            print(f"  {title}:")
            for i in [i for i in order if take(i) and kind[i] == "both weak"][:8]:
                x = mine[i]
                print(f"    {r[i]:.1f}  {' '.join(x['L'][-8:])} | {' '.join(x['R'])}")


if __name__ == "__main__":
    globals()[sys.argv[1]](*sys.argv[2:])
