"""What does the model expect after an opening, and can the tank supply it? No tank is run.

    PYTHONPATH=. uv run python experiments/prompt/seeds.py [model] [text ...]

For each opening of seeds.json, as the page sends it (trimmed, each word encoded with a
space before it), the shares of the model's next-token expectation that are
  word     the start of a new word: a space, then a letter
  glued    a letter with no space before it, which no word of the tank can be
  mark     punctuation, digits, line breaks and the rest: nothing the tank holds alone
  have     a first token of some word the text prints, after a space
  bare     the same with no space, which is how worms follow the opening where this is more (*)
`kinds` is how many next words it is torn between (e to the entropy, over what the tank
has). `holds` is how much the opening still changes what a worm wants after 1, 4 and 8 of
the worm's own words: the spread, in nats, of its effect over the text's words.
"""

import json
import random
import sys
from pathlib import Path

import numpy as np
import torch

from serve import Prompted
from tank import load_scorer

SEEDS = json.loads((Path(__file__).parent / "seeds.json").read_text())


@torch.no_grad()
def main():
    model = sys.argv[1] if len(sys.argv) > 1 else "EleutherAI/pythia-31m"
    texts = sys.argv[2:] or ["frankenstein"]
    sc = load_scorer(model)
    toks = sc.tok.convert_ids_to_tokens(range(sc.model.config.vocab_size))
    toks = [t or "" for t in toks]
    word = np.array([t[:1] == "Ġ" and t[1:2].isalpha() for t in toks])
    glued = np.array([t[:1].isalpha() and t[0] not in "ĠĊĉ" for t in toks])
    tanks = {t: Prompted(sc, model, t, 3000, 8, 0).book() for t in texts}
    for text, tank in tanks.items():
        have = np.zeros(len(toks), bool)
        have[tank.first_tok.cpu().numpy()] = True
        rng = random.Random(4)
        book = [s for s in tank.passages() if len(s) >= 8]
        starts = [tuple(rng.choice(book)[:8]) for _ in range(24)]
        plain = {
            n: tank._next_logprobs([s[:n] for s in starts], bs=24) for n in (1, 4, 8)
        }
        p = np.array(tank.init["book"], float)
        p /= p.sum()
        print(
            f"\n{model} on {text}\nword glued mark | have bare  kinds | holds at 1, 4, 8 words | opening -> likeliest tokens"
        )
        for kind, seeds in SEEDS.items():
            print(f"-- {kind}")
            for seed in seeds:
                ids = [sc.bos] + [i for w in seed.split() for i in sc.word_ids(w)]
                lp = torch.log_softmax(
                    sc.model(torch.tensor([ids], device=sc.device))
                    .logits[0, -1]
                    .float(),
                    -1,
                )
                q = lp.exp().cpu().numpy()[: len(toks)]
                near, bare = tank.shares(tuple(seed.split()))
                h = q * have / (q * have).sum()
                kinds = np.exp(-(h[h > 0] * np.log(h[h > 0])).sum())
                hold = []
                for n in (1, 4, 8):
                    d = (
                        tank._next_logprobs(
                            [tuple(seed.split()) + s[:n] for s in starts], bs=24
                        )
                        - plain[n]
                    )
                    m = (d * p).sum(-1, keepdims=True)
                    hold.append(np.sqrt((p * (d - m) ** 2).sum(-1)).mean())
                top = " ".join(
                    f"{toks[i].replace('Ġ', '_').replace('Ċ', '⏎')}:{100 * q[i]:.0f}"
                    for i in np.argsort(-q)[:6]
                )
                print(
                    f"{100 * q[word].sum():4.0f} {100 * q[glued].sum():5.0f} {100 * q[~word & ~glued].sum():4.0f} | "
                    f"{100 * near:4.0f} {100 * bare:4.0f}{'*' if bare > near else ' '} {kinds:5.0f} | "
                    + " ".join(f"{v:.2f}" for v in hold)
                    + f" | {seed} -> {top}"
                )


if __name__ == "__main__":
    main()
