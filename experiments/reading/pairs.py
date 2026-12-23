"""Which of two strings hangs together better, and where does each first go wrong?

    PYTHONPATH=. uv run python experiments/reading/pairs.py pool     # worms to draw on
    PYTHONPATH=. uv run python experiments/reading/pairs.py score pythia|smol|qwen
    PYTHONPATH=. uv run python experiments/reading/pairs.py pick     # pairs.json
    PYTHONPATH=. uv run python experiments/reading/pairs.py sheet    # a page to judge 30 on
    PYTHONPATH=. uv run python experiments/reading/pairs.py claude   # all, twice, sides swapped
    PYTHONPATH=. uv run python experiments/reading/pairs.py steven "12:A/0/7 ..."
    PYTHONPATH=. uv run python experiments/reading/pairs.py check    # did the reading work?
    PYTHONPATH=. uv run python experiments/reading/pairs.py results

An answer is the better string (A, B or E for equal), then the number of the first wrong
word in A and in B, 0 if it holds together. `check` says nothing about the tank.
"""

import json
import random
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

from bonds import frankenstein_sentences
from joints import ITEMS, LENGTHS, OUT, ROOT, SPAN, TANKS, Batched, load
from read import patiently, bare_claude
from tank import K, printed

HERE = Path(__file__).parent
PAIRS, ANSWERS = HERE / "pairs.json", HERE / "answers.json"
MODELS = ("pythia", "smol", "qwen")
SHORTEST, LONGEST, POOL, BATCH = 5, 18, 700, 30
# pairs of each kind, and how many of them go on the sheet: worms drawn at random, worms
# the scores below are divided over, and book sentences, one of the two with a planted break
PLAN = {"random": (105, 13), "divided": (105, 13), "planted": (30, 4)}
# The scores the test is for, settled before anyone answered: (model, how it is made up).
# The first is what the page orders its list by. Any others `results` shows are extra.
RIVALS = [("pythia", "sum"), ("pythia", "worst"), ("smol", "sum"), ("smol", "start")]

# Steven clicked the last sound word and not the first wrong one, as he said himself. It shows:
# where he and Claude both marked a word, his was 21 times of 26 the one before and never the
# same. answers.json has what he clicked.
MARKS_BEFORE = {"steven": 1}

BETTER = "Which one hangs together better?"
FAULTS = """An odd, silly or dreamlike meaning is no fault. Bad grammar is one, and a string \
that contradicts itself is somewhere in between. Stopping in the middle of a sentence is no \
fault, and neither is old-fashioned wording."""
BREAK = """In each string, which is the first word where it goes wrong? Cut just before that \
word, what is left would be sound, though perhaps unfinished."""


def fours(words) -> set:
    return {tuple(words[i : i + 4]) for i in range(len(words) - 3)}


def pool() -> None:
    """Living worms no two of which share four words running, nor with the first test's
    sheet, and controls from the book."""
    if PAIRS.exists():
        sys.exit("pairs.json is there already, and answers may rest on it")
    rng, seen = random.Random(21), {}
    for path in TANKS:
        run = json.loads(path.read_text())
        for snap in run["snaps"].values():
            for c in snap:
                w = tuple(run["vocab"][run["type"][x]] for x in c["w"])
                if c["alive"] and SHORTEST <= len(w) <= LONGEST:
                    seen[w] = None
    worms, every = [], list(seen)
    rng.shuffle(every)
    used = set()
    for x in json.loads(ITEMS.read_text()):
        used |= fours(x["L"] + x["R"]) if x["sheet"] else set()
    for w in every:
        if len(worms) < POOL and not fours(w) & used:
            used |= fours(w)
            worms.append(w)
    book = [[f for f, _ in printed(s)] for s in frankenstein_sentences()]
    controls = []
    for k in range(PLAN["planted"][0]):
        n = len(worms[k])
        a, b, c = rng.sample([s for s in book if len(s) > n], 3)
        at = rng.randrange(2, n - 1)  # words before the break
        j = rng.randrange(1, len(c) - (n - at) + 1)
        controls.append(
            {"whole": a[:n], "broken": b[:at] + c[j : j + n - at], "at": at}
        )
    out = {"worms": worms, "controls": controls}
    (OUT / "pool.json").write_text(json.dumps(out))
    print(f"{len(worms)} of {len(every)} worms, {len(controls)} controls")


def strings() -> list[tuple]:
    p = json.loads((OUT / "pool.json").read_text())
    return [tuple(w) for w in p["worms"]] + [
        tuple(c[k]) for c in p["controls"] for k in ("whole", "broken")
    ]


def measures(name: str, all_: list[tuple]) -> dict[str, dict]:
    """For every joint of every string: its bond as the tank has it, the same with only the
    next word after the joint, that word's plain log-probability, and how likely it usually is."""
    calib = ROOT / "cache" / "tank_calib_v4_eleutherai--pythia-31m_s0.json"
    c = json.loads(calib.read_text())
    s = json.loads((OUT / f"{name}.json").read_text())
    lo, hi, edge = s["graft_median"], s["real_median"], np.array(s["edge"])
    b = Batched(load(name), c["contexts"], c["weights"])
    joints = [
        (w[:i], w[i : i + r]) for w in all_ for i in range(1, len(w)) for r in (K, 1)
    ]
    on_scale = [
        (
            v
            - np.interp(np.log(min(len(L), SPAN)), np.log(LENGTHS), edge[:, len(R) - 1])
            - lo
        )
        / (hi - lo)
        for v, (L, R) in zip(b.pmi(joints), joints)
    ]
    at, out = iter(zip(on_scale, joints)), {}
    for w in all_:
        got = [(next(at), next(at)) for _ in w[1:]]
        out[" ".join(w)] = {
            "bond": [float(x[0]) for x, _ in got],
            "next": [float(y[0]) for _, y in got],
            "logp": [float(b.cond[y[1]]) for _, y in got],
            "usual": [float(b.marg[y[1][1]]) for _, y in got],
        }
    print(f"{name}: {len(out)} strings, {len(joints) // 2} joints")
    return out


def score(name: str) -> None:
    (OUT / f"worms_{name}.json").write_text(json.dumps(measures(name, strings())))


def scored() -> dict:
    return {m: json.loads((OUT / f"worms_{m}.json").read_text()) for m in MODELS}


HOW = {  # a string's score from its joints, 0.5 being the line between weak and strong
    "sum": lambda s: sum(s["bond"]),
    "worst": lambda s: min(s["bond"]),
    "start": lambda s: next(
        (i for i, v in enumerate(s["bond"]) if v < 0.5), len(s["bond"])
    ),
    "next, sum": lambda s: sum(s["next"]),
    "next, worst": lambda s: min(s["next"]),
    "likelihood": lambda s: sum(s["logp"]),
    "common words": lambda s: sum(s["usual"]),
}


def side(S, m, how, x) -> float:
    """1 if this score puts A first, -1 if B, 0 if it has them level."""
    a, b = (HOW[how](S[m][" ".join(x[k])]) for k in "ab")
    return float(np.sign(a - b))


def pick() -> None:
    if PAIRS.exists():
        sys.exit("pairs.json is there already, and answers may rest on it")
    rng, S = random.Random(22), scored()
    p = json.loads((OUT / "pool.json").read_text())
    left = [list(w) for w in p["worms"]]
    pairs = []
    for kind in ("random", "divided"):
        tries = 0
        while sum(x["kind"] == kind for x in pairs) < PLAN[kind][0]:
            tries += 1
            if tries > 200_000:
                sys.exit(f"not enough worms for {kind}")
            # the longer the likelier: the top of the page's list is worms of some 16 words
            a = rng.choices(left, [len(w) ** 2 for w in left])[0]
            same = [w for w in left if len(w) == len(a) and w is not a]
            if not same:
                continue
            x = {"kind": kind, "a": a, "b": rng.choice(same)}
            votes = [side(S, *r, x) for r in RIVALS]
            if kind == "divided" and abs(sum(votes)) > 1:
                continue
            left = [w for w in left if w is not x["a"] and w is not x["b"]]
            pairs.append(x)
    for c in p["controls"]:
        whole_first = rng.random() < 0.5
        a, b = ("whole", "broken") if whole_first else ("broken", "whole")
        x = {"kind": "planted", "a": c[a], "b": c[b]}
        pairs.append(
            x | {"whole": "A" if whole_first else "B", "first_wrong": c["at"] + 1}
        )
    rng.shuffle(pairs)
    for i, x in enumerate(pairs):
        x["id"], x["sheet"] = i + 1, False
    for kind, (_, n) in PLAN.items():
        for x in rng.sample([x for x in pairs if x["kind"] == kind], n):
            x["sheet"] = True
    text = ",\n".join(json.dumps(x, ensure_ascii=False) for x in pairs)
    PAIRS.write_text(f"[\n{text}\n]\n")
    print(len(pairs), "pairs,", sum(x["sheet"] for x in pairs), "on the sheet")


def read_json(path):
    return json.loads(path.read_text()) if path.exists() else {}


def save(who: str, said) -> None:
    ANSWERS.write_text(json.dumps(read_json(ANSWERS) | {who: said}, indent=0) + "\n")


def sheet(given: str = "") -> None:
    pairs = [x for x in read_json(PAIRS) if x["sheet"]]
    random.Random(6).shuffle(pairs)
    told = {"better": BETTER, "faults": FAULTS, "break": BREAK}
    told["pairs"] = [[x["id"], x["a"], x["b"]] for x in pairs]
    told["given"] = parse(given)
    page = (HERE / "pairs.html").read_text()
    page = page.replace("/*TOLD*/{}", json.dumps(told).replace("<", "\\u003c"))
    (OUT / "pairs.html").write_text(page)
    print(f"{len(pairs)} pairs on {OUT / 'pairs.html'}")


def parse(text: str) -> dict[str, list]:
    got = re.findall(r"(\d+):([ABE])/(\d+)/(\d+)", text)
    return {i: [c, int(a), int(b)] for i, c, a, b in got}


def steven(text: str) -> None:
    said, asked = parse(text), {str(x["id"]): x for x in read_json(PAIRS) if x["sheet"]}
    for i, (_, a, b) in said.items():
        if i not in asked or a > len(asked[i]["a"]) or b > len(asked[i]["b"]):
            sys.exit(f"not an answer to the sheet: {i}")
    save("steven", said)
    print(f"{len(said)} of {len(asked)} answered")


def first_wrong(quoted: str, words: list[str]) -> int:
    """The number of the last word quoted, checked against the string itself."""
    bare = lambda w: re.sub(r"\W", "", w).lower()  # noqa: E731
    if quoted.strip().strip('"').upper().rstrip(".") == "OK":
        return 0
    q = [bare(w) for w in quoted.split() if bare(w)]
    if not q or q != [bare(w) for w in words[: len(q)]]:
        raise RuntimeError(f"not a beginning of the string: {quoted!r}")
    return len(q)


def one_batch(batch: list[tuple[dict, bool]]) -> dict[int, list]:
    """Pairs, each with whether B is shown first. Answers come back for A and B as stored."""
    lines = []
    for x, swap in batch:
        a, b = (x["b"], x["a"]) if swap else (x["a"], x["b"])
        lines.append(f"{x['id']}\nA: {' '.join(a)}\nB: {' '.join(b)}\n")
    ask = f"""Below are pairs of strings of words, A and B, each pair with a number. For each \
pair, two questions.

1. {BETTER} Answer A or B, or E if they are equal.
2. {BREAK} If there is no such word, the string holds together.

{FAULTS}

{chr(10).join(lines)}
Answer with one line for each pair and nothing else, in this form:
number | A, B or E | for A | for B
where "for A" and "for B" are the string copied from its beginning up to and including its \
first wrong word, or OK if it holds together."""
    pattern = r"^\W*(\d+)\s*\|\s*([ABE])\s*\|\s*(.+?)\s*\|\s*(.+?)\s*\|?\s*$"
    got = {int(m[0]): m[1:] for m in re.findall(pattern, bare_claude(ask), re.M)}
    if set(got) != {x["id"] for x, _ in batch}:
        raise RuntimeError(f"{len(got)} answers for {len(batch)} pairs")
    out = {}
    for x, swap in batch:
        better, one, two = got[x["id"]]
        if swap:
            better, one, two = {"A": "B", "B": "A", "E": "E"}[better], two, one
        out[x["id"]] = [better, first_wrong(one, x["a"]), first_wrong(two, x["b"])]
    return out


def all_batches(batches: list, read, done: Path) -> list[dict]:
    """Every batch read, each kept as it comes in, so that a failure costs only itself."""
    done.mkdir(exist_ok=True)

    def one(n: int) -> dict:
        path = done / f"{n}.json"
        if not path.exists():
            path.write_text(json.dumps(patiently(batches[n], read)))
        return json.loads(path.read_text())

    with ThreadPoolExecutor(5) as ex:
        return list(ex.map(one, range(len(batches))))


def claude() -> None:
    pairs, batches = read_json(PAIRS), []
    half = {x["id"]: random.Random(x["id"]).random() < 0.5 for x in pairs}
    for t in range(2):
        order = random.Random(200 + t).sample(pairs, len(pairs))
        shown = [(x, half[x["id"]] != bool(t)) for x in order]
        batches += [shown[a : a + BATCH] for a in range(0, len(shown), BATCH)]
    got = all_batches(batches, one_batch, OUT / "claude_pairs")
    said = {}
    for one in got:
        for i, answer in one.items():
            said.setdefault(str(i), []).append(answer)
    save("claude", said)
    print(f"claude: {len(said)} pairs, {len(batches)} readings of up to {BATCH}")


def verdicts(who: str) -> dict[int, dict]:
    """Each pair's `better`: 1 for A, -1 for B, 0 for equal, or for two readings that
    differ. And `wrong`: for A and B, the first wrong word of each reading."""
    out = {}
    for i, said in read_json(ANSWERS).get(who, {}).items():
        said = said if isinstance(said[0], list) else [said]
        votes = [{"A": 1, "B": -1, "E": 0}[s[0]] for s in said]
        on = MARKS_BEFORE.get(who, 0)
        wrong = [s[1] and s[1] + on for s in said], [s[2] and s[2] + on for s in said]
        out[int(i)] = {
            "better": float(np.sign(sum(votes))),
            "votes": votes,
            "wrong": wrong,
        }
    return out


def check() -> None:
    pairs = {x["id"]: x for x in read_json(PAIRS)}
    for who in read_json(ANSWERS):
        V = verdicts(who)
        P = [(pairs[i], v) for i, v in V.items() if pairs[i]["kind"] == "planted"]
        # a planted break can happen to read well, and "equal" is then the right answer
        right = [v["better"] * (1 if x["whole"] == "A" else -1) for x, v in P]
        whole, equal, broken = (right.count(n) for n in (1, 0, -1))
        k = {id(x): (1, 0) if x["whole"] == "A" else (0, 1) for x, _ in P}
        found = [w == x["first_wrong"] for x, v in P for w in v["wrong"][k[id(x)][0]]]
        near = [
            abs(w - x["first_wrong"]) <= 1 and w > 0
            for x, v in P
            for w in v["wrong"][k[id(x)][0]]
        ]
        clean = [w == 0 for x, v in P for w in v["wrong"][k[id(x)][1]]]
        print(f"{who}: {len(V)} pairs. Of {len(P)} planted: the whole one", end="")
        print(f" chosen in {whole}, equal in {equal}, the broken one in {broken};")
        print(
            f"  break found {np.mean(found):.0%}, within a word {np.mean(near):.0%};",
            end="",
        )
        print(f" whole one passed {np.mean(clean):.0%}")
        two = [v for v in V.values() if len(v["votes"]) == 2]
        if two:
            same = np.mean([v["votes"][0] == v["votes"][1] for v in two])
            other = np.mean([v["votes"][0] * v["votes"][1] < 0 for v in two])
            spot = np.mean([w[0] == w[1] for v in two for w in v["wrong"]])
            print(
                f"  two readings: same choice {same:.0%}, opposite {other:.0%};", end=""
            )
            print(f" same first wrong word {spot:.0%}")


def spread(v, n: int = 4000) -> str:
    """A mean and its 95% range, drawing the pairs again."""
    v = np.asarray(v, float)
    if not len(v):
        return "none"
    again = v[np.random.default_rng(0).integers(0, len(v), (n, len(v)))].mean(1)
    lo, hi = np.percentile(again, [2.5, 97.5])
    return f"{v.mean():.2f} ({lo:.2f} to {hi:.2f})"


def results() -> None:
    check()
    pairs, S = {x["id"]: x for x in read_json(PAIRS)}, scored()
    got = {who: verdicts(who) for who in read_json(ANSWERS)}
    if {"claude", "steven"} <= set(got):
        both = [
            (got["steven"][i], got["claude"][i])
            for i in got["steven"]
            if pairs[i]["kind"] != "planted"
        ]
        chose = [(s, c) for s, c in both if s["better"] and c["better"]]
        print(f"\nThe {len(both)} worm pairs both read; both chose in {len(chose)}")
        print("  same choice:", spread([s["better"] == c["better"] for s, c in chose]))
        spots = [
            (s["wrong"][k][0], w)
            for s, c in both
            for k in (0, 1)
            for w in c["wrong"][k]
        ]
        print("  same first wrong word:", spread([a == b for a, b in spots]))
        print(
            "  both say whether it holds alike:",
            spread([(a > 0) == (b > 0) for a, b in spots]),
        )
    for who, V in got.items():
        print(f"\n{who}: how often each score picks the string {who} picks")
        extra = [(m, h) for h in HOW for m in MODELS if (m, h) not in RIVALS]
        for title, scores in (("the four", RIVALS), ("extra", extra)):
            print(f"  {title:22}{'random pairs':>22}{'divided pairs':>22}", end="")
            print(f"{'random, against the list':>28}")
            for m, how in scores:
                hit = {}
                for kind in ("random", "divided"):
                    hit[kind] = [
                        (
                            0.5 + 0.5 * side(S, m, how, pairs[i]) * v["better"],
                            0.5 + 0.5 * side(S, *RIVALS[0], pairs[i]) * v["better"],
                        )
                        for i, v in V.items()
                        if pairs[i]["kind"] == kind and v["better"]
                    ]
                line = "".join(f"{spread([h[0] for h in hit[k]]):>22}" for k in hit)
                gain = spread([a - b for a, b in hit["random"]])
                print(f"  {m + ' ' + how:22}{line}{gain:>28}")
        at_random = [
            (pairs[i][k], w)
            for i, v in V.items()
            if pairs[i]["kind"] == "random"
            for k, ws in zip("ab", v["wrong"])
            for w in ws
        ]
        print("  worms that hold together:", spread([w == 0 for _, w in at_random]))
        sound = np.mean([(w - 1 if w else len(x)) / len(x) for x, w in at_random])
        print(f"  share of a worm before its first wrong word: {sound:.2f}")
        print("  telling a first wrong word from the sound ones before it (AUC):")
        for what in ("bond", "next", "logp", "usual"):
            line = []
            for m in MODELS:
                bad, good = [], []
                for i, v in V.items():
                    if pairs[i]["kind"] == "planted":
                        continue
                    for k, ws in zip("ab", v["wrong"]):
                        s = S[m][" ".join(pairs[i][k])][what]  # s[j] is of word j + 2
                        for w in ws:
                            good += s[: w - 2] if w > 1 else s if w == 0 else []
                            bad += [s[w - 2]] if w > 1 else []
                bad, good = np.array(bad), np.array(good)
                auc = np.mean((bad[:, None] < good) + 0.5 * (bad[:, None] == good))
                line.append(f"{m} {auc:.2f}")
            print(
                f"    {what:5}",
                "  ".join(line),
                f"  ({len(bad)} wrong, {len(good)} sound)",
            )


if __name__ == "__main__":
    globals()[sys.argv[1]](*sys.argv[2:])
