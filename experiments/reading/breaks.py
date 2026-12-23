"""Does a word's plain probability find where a worm first goes wrong better than the bond?

    PYTHONPATH=. uv run python experiments/reading/breaks.py pool    # breaks.json
    PYTHONPATH=. uv run python experiments/reading/breaks.py score pythia|smol|qwen
    PYTHONPATH=. uv run python experiments/reading/breaks.py claude  # all, twice
    PYTHONPATH=. uv run python experiments/reading/breaks.py check   # did the reading work?
    PYTHONPATH=. uv run python experiments/reading/breaks.py results

A second look at what pairs.py turned up, on worms of tanks that neither it nor read.py drew
on. An answer is the number of a string's first wrong word, 0 if it holds together.
"""

import json
import random
import re
import sys

import numpy as np

import pairs
from bonds import frankenstein_sentences
from joints import OUT, ROOT
from pairs import BREAK, FAULTS, HERE, LONGEST, MODELS, SHORTEST, first_wrong, fours
from pairs import all_batches, measures, read_json
from read import bare_claude, patiently
from tank import printed

STRINGS, ANSWERS = HERE / "breaks.json", HERE / "breaks_answers.json"
TANKS = [ROOT / f"cache/steering/lies_judged/frank_lies_s{s}.json" for s in (41, 42)]
WORMS, CONTROLS, BATCH = 450, 25, 40  # controls of each kind: whole, and broken once
WHAT = {
    "bond": "the bond",
    "logp": "plain probability",
    "usual": "how usual the word is",
}
FLAGGED = 0.10  # the cut-offs flag this share of the sound words of the pair test


def pool() -> None:
    if ANSWERS.exists():
        sys.exit("there are answers already")
    rng, seen = random.Random(31), {}
    for path in TANKS:
        run = json.loads(path.read_text())
        for snap in run["snaps"].values():
            for c in snap:
                w = tuple(run["vocab"][run["type"][x]] for x in c["w"])
                if c["alive"] and SHORTEST <= len(w) <= LONGEST:
                    seen[w] = None
    every, used, out = list(seen), set(), []
    for w in pairs.strings():
        used |= fours(w)
    rng.shuffle(every)
    for w in every:
        if len(out) < WORMS and not fours(w) & used:
            used |= fours(w)
            out.append({"kind": "worm", "words": w})
    book = [[f for f, _ in printed(s)] for s in frankenstein_sentences()]
    for k in range(CONTROLS):
        n = len(out[k]["words"])
        a, b, c = rng.sample([s for s in book if len(s) > n], 3)
        at = rng.randrange(2, n - 1)  # words before the break
        j = rng.randrange(1, len(c) - (n - at) + 1)
        broken = b[:at] + c[j : j + n - at]
        out.append({"kind": "whole", "words": a[:n]})
        out.append({"kind": "broken", "words": broken, "first_wrong": at + 1})
    rng.shuffle(out)
    out = [{"id": i + 1} | x for i, x in enumerate(out)]
    text = ",\n".join(json.dumps(x, ensure_ascii=False) for x in out)
    STRINGS.write_text(f"[\n{text}\n]\n")
    print(f"{len(out)} strings, worms from {len(every)}")


def score(name: str) -> None:
    all_ = [tuple(x["words"]) for x in read_json(STRINGS)]
    (OUT / f"breaks_{name}.json").write_text(json.dumps(measures(name, all_)))


def one_batch(batch: list[dict]) -> dict[int, int]:
    lines = [f"{x['id']}: {' '.join(x['words'])}" for x in batch]
    ask = f"""Below are strings of words, each with a number. {BREAK} If there is no such \
word, the string holds together.

{FAULTS}

{chr(10).join(lines)}

Answer with one line for each string and nothing else, in this form:
number | the string copied from its beginning up to and including its first wrong word, or \
OK if it holds together."""
    pattern = r"^\W*(\d+)\s*\|\s*(.+?)\s*\|?\s*$"
    got = {int(i): said for i, said in re.findall(pattern, bare_claude(ask), re.M)}
    if set(got) != {x["id"] for x in batch}:
        raise RuntimeError(f"{len(got)} answers for {len(batch)} strings")
    return {x["id"]: first_wrong(got[x["id"]], x["words"]) for x in batch}


def in_parts(batch: list[dict]) -> dict[int, int]:
    """Claude now and then refuses a batch of these scrambled strings. One refused again is
    halved, down to the string that does it, which stays unread."""
    try:
        return patiently(batch, one_batch, 2)
    except RuntimeError as e:
        if "refusal" not in str(e):
            raise
    if len(batch) == 1:
        print(f"refused, left unread: {batch[0]['id']}", flush=True)
        return {}
    half = len(batch) // 2
    return in_parts(batch[:half]) | in_parts(batch[half:])


def claude() -> None:
    every, batches = read_json(STRINGS), []
    for t in range(2):  # in other company each time
        order = random.Random(300 + t).sample(every, len(every))
        batches += [order[a : a + BATCH] for a in range(0, len(order), BATCH)]
    said = {}
    for one in all_batches(batches, in_parts, OUT / "claude_breaks"):
        for i, at in one.items():
            said.setdefault(str(i), []).append(at)
    ANSWERS.write_text(json.dumps({"claude": said}) + "\n")
    n = [len(said.get(str(x["id"]), [])) for x in every]
    print(
        f"claude: {n.count(2)} strings read twice, {n.count(1)} once, {n.count(0)} never"
    )


def check() -> None:
    every, said = read_json(STRINGS), read_json(ANSWERS)["claude"]
    by = {k: [] for k in KINDS}
    for x in every:
        by[x["kind"]].append((x, said.get(str(x["id"]), [])))
    found = [w == x["first_wrong"] for x, ws in by["broken"] for w in ws]
    print(f"planted break found {np.mean(found):.0%}", end="; ")
    clean = [w == 0 for _, ws in by["whole"] for w in ws]
    print(f"the book's own passed {np.mean(clean):.0%}", end="; ")
    same = np.mean([ws[0] == ws[1] for k in KINDS for _, ws in by[k] if len(ws) == 2])
    print(f"two readings alike {same:.0%}")


KINDS = ("worm", "whole", "broken")


def split(S: dict, read: list[tuple], what: str) -> list[tuple]:
    """For each string, the measure at its first wrong words and at the sound words before
    them, over all readings. The first word of a string has no joint and is left out."""
    out = []
    for words, marks in read:
        s = S[" ".join(words)][what]  # s[j] is of word j + 2
        bad = [s[w - 2] for w in marks if w > 1]
        good = [v for w in marks for v in (s if w == 0 else s[: max(w - 2, 0)])]
        out.append((np.array(bad), np.array(good)))
    return out


def auc(parts: list[tuple], drawn=None) -> float:
    parts = parts if drawn is None else [parts[i] for i in drawn]
    bad = np.concatenate([b for b, _ in parts])
    good = np.sort(np.concatenate([g for _, g in parts]))
    above = len(good) - np.searchsorted(good, bad, "right")
    level = np.searchsorted(good, bad, "right") - np.searchsorted(good, bad, "left")
    return float(np.mean((above + 0.5 * level) / len(good)))


def results() -> None:
    check()
    said = read_json(ANSWERS)["claude"]
    new = [
        (x["words"], said.get(str(x["id"]), []))
        for x in read_json(STRINGS)
        if x["kind"] == "worm"
    ]
    marks = [w for _, ws in new for w in ws]
    print(f"worms that hold together {np.mean(np.equal(marks, 0)):.0%}")
    before, V = {x["id"]: x for x in read_json(pairs.PAIRS)}, pairs.verdicts("claude")
    old = [
        (before[i][k], ws)
        for i, v in V.items()
        if before[i]["kind"] != "planted"
        for k, ws in zip("ab", v["wrong"])
    ]
    rng, S_old = np.random.default_rng(0), pairs.scored()
    draws = [rng.integers(0, len(new), len(new)) for _ in range(1000)]
    for m in MODELS:
        S = read_json(OUT / f"breaks_{m}.json")
        P = {w: split(S, new, w) for w in WHAT}
        n = sum(len(b) for b, _ in P["bond"])
        print(f"\n{m}: {n} first wrong words, telling them from sound ones (AUC)")
        for w, name in WHAT.items():
            line = f"  {name:24}{auc(P[w]):.2f}"
            if w != "logp":
                gain = [auc(P["logp"], d) - auc(P[w], d) for d in draws]
                lo, hi = np.percentile(gain, [2.5, 97.5])
                line += f"   plain probability is {auc(P['logp']) - auc(P[w]):+.2f}"
                line += f" ({lo:+.2f} to {hi:+.2f}) better"
            print(line)
        print("  at the cut-off set on the pair test:")
        for w, name in WHAT.items():
            sound = np.concatenate([g for _, g in split(S_old[m], old, w)])
            line = np.quantile(sound, FLAGGED)
            bad = np.concatenate([b for b, _ in P[w]])
            good = np.concatenate([g for _, g in P[w]])
            print(f"    {name:24}catches {np.mean(bad < line):.0%} of wrong", end="")
            print(f" words, flags {np.mean(good < line):.0%} of sound ones")


if __name__ == "__main__":
    globals()[sys.argv[1]](*sys.argv[2:])
