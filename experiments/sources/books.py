"""Three texts on trial: Shakespeare's dialogue, a blog in the public domain, and modern English.

    uv run python experiments/sources/books.py          # make them from cache/sources/raw
    uv run python experiments/sources/books.py check    # and set them beside the eight books
    uv run python experiments/sources/books.py serve <port> <text>    # experiments/prompt/serve.py, for a tank of one

Importing this adds them to the texts a tank can be given, in that process alone. They are not in
bonds.py because whatever is there is offered by the page's picker, on the public site too.

  shakespeare   Project Gutenberg's Complete Works (pg100.txt): what is spoken in the plays, without
                the speakers' names, stage directions, sonnets and poems
  zen_habits    posts from zenhabits.net, 260 spread evenly over 2007 to 2026, less those without Leo
                Babauta's byline; he has put it all in the public domain (zenhabits.net/uncopyright)
  modern        the Manually Annotated Sub-Corpus of American English (masc_500k_texts.zip, from
                anc.org): fifteen kinds of writing and speech in about equal parts

The last is free to use with credit (CC BY 3.0 US, by its own page), but it holds newspaper stories
and fiction whose authors may think otherwise: look again before any of it goes on the page.
"""

import html
import math
import re
import sys
import zipfile
from collections import Counter
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

import bonds  # noqa: E402

RAW, OUT = ROOT / "cache/sources/raw", ROOT / "cache/sources/books"
# id: (title, whose and when)
NEW = {
    "shakespeare": ("Shakespeare", "William Shakespeare, 1623"),
    "zen_habits": ("Zen Habits", "Leo Babauta, 2007–2026"),
    "modern": ("Modern English", "American National Corpus, 1990s–2000s"),
}
START = (
    "¶"  # stands before the first word of each file, as the mark where the text begins
)

for name, (title, credit) in NEW.items():
    bonds.MORE[name] = (f"../cache/sources/books/{name}.txt", START)
    bonds.TEXTS[name] = bonds.MORE[name]
    bonds.TITLES[name], bonds.CREDITS[name] = title, credit

SPEAKER = re.compile(r"(?:[^\W\d_a-z]|[’' ,&\-]|\band\b)+\.")


def shakespeare() -> list[str]:
    text = (RAW / "pg100.txt").read_text(encoding="utf-8")
    out = []
    for para in re.split(r"\n\s*\n", text[: text.find("*** END OF")]):
        name, _, said = para.strip().partition("\n")
        if said and SPEAKER.fullmatch(name):
            out.append(re.sub(r"\[[^\]]*\]", " ", said))
    return out


def zen_habits() -> list[str]:
    out = []
    for f in sorted((RAW / "zen_habits").glob("*.html")):
        post = re.search(
            r'(?s)<article class="post">(.*?)</article>', f.read_text(errors="replace")
        )
        # others' posts, and interviews, in which much is said by someone else
        if not post or "By Leo Babauta" not in re.sub("<[^>]+>", "", post[1]):
            continue
        if "interview" in f.stem:
            continue
        body = re.sub(
            r"(?s)<(script|style|blockquote|h[1-6]|pre).*?</\1>", "\n\n", post[1]
        )
        body = re.sub(r"</?(p|li|ul|ol|div|br)\b[^>]*>", "\n\n", body)
        body = html.unescape(re.sub(r"<[^>]+>", "", body))
        out += re.split(r"\n\s*\n", body)
    return out


# left out: private people's email and tweets, spam, and two that are not laid out in sentences
SKIP = ("email", "twitter", "spam", "movie-script", "telephone")


def modern() -> list[str]:
    out = []
    with zipfile.ZipFile(RAW / "masc_500k_texts.zip") as z:
        for f in sorted(z.namelist()):
            if not f.endswith(".txt") or f.split("/")[-2] in SKIP:
                continue
            text = z.read(f).decode("utf-8", errors="replace").replace("\r", "")
            text = re.sub(r"(?s)<head.*?</head>", "\n\n", text)
            text = html.unescape(re.sub(r"</?\w+[^>]*>", "\n\n", text))
            text = re.sub(r"\[[\s\d,–-]+\]", " ", text)  # a paper's references
            # a story's author, date and number
            text = re.sub(
                r"(?m)^(.*\n\d{4}-\d\d-\d\dT|ID:|Prequels:|Sequels:).*$", "", text
            )
            out += re.split(r"\n\s*\n", text)
    return out


def make():
    OUT.mkdir(parents=True, exist_ok=True)
    for name in NEW:
        paras = [" ".join(p.split()) for p in globals()[name]()]
        paras = [p for p in paras if p and not re.search(r"\S@\S|http|www\.", p)]
        (OUT / f"{name}.txt").write_text(START + "\n\n".join(paras) + "\n")
        print(f"{name:12} {sum(len(p.split()) for p in paras):8,} words")


def usual(n=5000) -> dict:
    """The commonest n words of the whole American National Corpus, 22 million words, and their counts."""
    count = Counter()
    with zipfile.ZipFile(RAW / "ANC-all-count.zip") as z:
        for line in z.read("ANC-all-count.txt").decode("latin-1").split("\n"):
            row = line.split("\t")
            if len(row) == 4 and row[0].isalpha():  # the last line is a total
                count[row[0].lower()] += int(row[3])
    return dict(count.most_common(n))


def check():
    from table import counted

    ref = usual()
    print(
        " " * 16 + "".join(f"{n:>16}" for n in ("usable words", "like English")), end=""
    )
    for i, t in enumerate(bonds.TEXTS):
        r = counted(t)
        if not i:
            print("".join(f"{n:>16}" for n in r))
        words = Counter(w.lower() for s in bonds.text_sentences(t) for w in s["words"])
        # how far the text's log frequencies go with those of general English, over the
        # 5,000 commonest words there; a word the text never uses counts as half
        mine = [math.log(words[w] or 0.5) for w in ref]
        r = {
            "like English": np.corrcoef(mine, [math.log(c) for c in ref.values()])[
                0, 1
            ],
            **r,
        }
        print(
            f"{t:16}{words.total():16,}{r.pop('like English'):16.2f}"
            + "".join(f"{v:16,.1f}" for v in r.values())
        )


def serve():
    sys.path.insert(0, str(ROOT / "experiments/prompt"))
    import serve as server

    del sys.argv[1]  # the rest is as serve.py takes it
    server.main()


if __name__ == "__main__":
    {"check": check, "serve": serve}.get("".join(sys.argv[1:2]), make)()
