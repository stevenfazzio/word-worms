"""tank.py's model server for one text, with text put in front of every worm.

    PYTHONPATH=. uv run python experiments/prompt/serve.py [port] [text] [model]

POST /batch    as tank.py's, plus "prompt" (text the model reads before a worm's own words;
               no worm holds it, and bonds are still brought to scale by the worm's own
               length) and "gain" (how many times over the prompt's effect counts: 1 as the
               model has it, 2 twice as much, at the cost of asking everything twice)
POST /open     what the page's worker answers for an opening
POST /book     the text's words, with passages of it
POST /init     {"prompt", "tilt", "heads"} -> as tank.py's GET /init. With "tilt", the words the
               tank opens with and is sent are drawn in favour of those the prompt makes
               likelier: count x exp(tilt x lift). With "heads", the living words are not the
               capitals but the likeliest to follow the prompt, as many as the text has capitals.
"""

import base64
import json
import random
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np
import torch

from tank import Tank, load_scorer


GLUE = "\0"


class Prompted(Tank):
    def joined(self, front, words):
        """The opening and a worm. A front that ends in GLUE takes the worm's first word with
        no space before it, as the page does after a quote."""
        if front[-1:] != (GLUE,):
            return front + tuple(words)
        ids = self.sc._word_ids
        if GLUE + words[0] not in ids:
            ids[GLUE + words[0]] = self.sc.tok(words[0], add_special_tokens=False)[
                "input_ids"
            ]
        return front[:-1] + (GLUE + words[0],) + tuple(words[1:])

    @torch.no_grad()
    def shares(self, front):
        """How much of what the model expects after `front` begins a word of the tank: with a
        space before it, and with none."""
        sc = self.sc
        ids = [sc.bos] + [i for w in front for i in sc.word_ids(w)]
        q = sc.model(torch.tensor([ids], device=sc.device)).logits[0, -1].float()
        q = torch.softmax(q, -1).cpu().numpy()
        if not hasattr(self, "firsts"):
            bare = [
                sc.tok(w, add_special_tokens=False)["input_ids"][0] for w in self.vocab
            ]
            self.firsts = np.unique(self.first_tok.cpu().numpy()), np.unique(bare)
        return [float(q[f].sum()) for f in self.firsts]

    def ask(self, crave, taste, front):
        """Cravings and tastes with `front` read first; rows less the usual, bonds on the scale."""
        v, rows = self.bonds.score(
            [(self.joined(front, L), R) for L, R in taste],
            [self.joined(front, c) for c in crave],
            self.first_tok,
        )
        v = [
            a - self.bonds.edge.get(f"{min(len(L), 16)},{len(R)}", 0.0)
            for (L, R), a in zip(taste, v)
        ]
        x = [r - self.marg - self._long(len(c)) for c, r in zip(crave, rows)]
        return np.array(v), np.array(x)

    def batch(self, req):
        front, gain = tuple(req.get("prompt", "").split()), req.get("gain", 1)
        front += (GLUE,) * bool(req.get("glued"))
        crave = [tuple(c) for c in req["crave"]]
        taste = [(tuple(L), tuple(R)) for L, R in req["taste"]]
        with self.lock:
            v, x = self.ask(crave, taste, front)
            if front and gain != 1:
                v0, x0 = self.ask(crave, taste, ())
                v, x = v0 + gain * (v - v0), x0 + gain * (x - x0)
            self.asked = getattr(self, "asked", 0) + 1
            if self.asked % 40 == 0 and torch.backends.mps.is_available():
                torch.mps.empty_cache()  # or a server grows past 3 GB
        x = x.reshape(len(crave), len(self.vocab))
        return {
            "taste": [round(float(a), 2) for a in v],
            "crave": [
                {
                    "a": [round(float(a), 2) for a in r[: self.fit] @ self.own],
                    "x": base64.b64encode(
                        np.rint(np.clip(r, -3000, 3000) * 10).astype("<i2").tobytes()
                    ).decode(),
                }
                for r in x
            ],
        }

    def lift(self, front):
        """How much likelier the prompt makes each word, over 200 openings of the text's sentences."""
        rng = random.Random(3)
        _, rest, _ = self._sentences(self.text, 3000, 0)
        ends = [tuple(rng.choice(rest)[: rng.randint(1, 6)]) for _ in range(200)]
        with self.lock:
            return (
                self._next_logprobs([front + e for e in ends])
                - self._next_logprobs(ends)
            ).mean(0)

    def start(self, req):
        front, tilt = tuple(req.get("prompt", "").split()), req.get("tilt", 0)
        init = dict(self.init)
        count = np.array(init["book"], float)
        if front and tilt:
            caps = np.array([w[0].isupper() for w in self.vocab])
            new = count * np.exp(tilt * self.lift(front))
            for kind in (
                caps,
                ~caps,
            ):  # capitals stay as common as they were: they set how many worms there are
                new[kind] *= count[kind].sum() / new[kind].sum()
            count = new
            rng = np.random.default_rng(0)
            init["inst"] = [
                int(i)
                for i in rng.choice(
                    len(count), len(init["inst"]), p=count / count.sum()
                )
            ]
            init["book"] = [round(float(c), 4) for c in count]
        if req.get("heads"):
            with self.lock:
                # whole words: by its first token alone, "Ingolstadt" would be as likely as "In"
                lp = np.array(
                    self.bonds.tail_logprobs(
                        [front + (w,) for w in self.vocab],
                        [len(front)] * len(self.vocab),
                    )[0]
                )
            caps = np.array([w[0].isupper() for w in self.vocab])
            want, got, heads = count[caps].sum(), 0.0, []
            for i in np.argsort(-lp, kind="stable"):
                if got >= want:
                    break
                heads.append(int(i))
                got += count[i]
            init["heads"] = heads
        return init


def opened(tank, req):
    """What tank_worker.js answers for an opening: {"front"} -> next and glued, {"front", "glued", "lift"} -> lift."""
    front = tuple(req["front"].split())
    with tank.lock:
        if "lift" in req:
            ends = [tuple(e) for e in req["lift"]]
            to = front + (GLUE,) * bool(req.get("glued"))
            d = tank._next_logprobs([tank.joined(to, e) for e in ends], bs=32)
            d = d - tank._next_logprobs(ends, bs=32)
            return {"lift": d.mean(0).round(4).tolist()}
        glued = bool(np.diff(tank.shares(front))[0] > 0) and not req.get("spaced")
        to = front + (GLUE,) * glued
        lp = tank.bonds.tail_logprobs(
            [tank.joined(to, (w,)) for w in tank.vocab], [len(front)] * len(tank.vocab)
        )[0]
        return {"next": np.round(lp, 4).tolist(), "glued": glued}


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8790
    text = sys.argv[2] if len(sys.argv) > 2 else "frankenstein"
    model = sys.argv[3] if len(sys.argv) > 3 else "EleutherAI/pythia-31m"
    tank = Prompted(load_scorer(model), model, text, 3000, 8, 0)
    tank.book()

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            req = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            if self.path == "/open":
                out = opened(tank, req)
            elif self.path == "/book":
                out = tank.init | {"passages": tank.passages()}
            else:
                out = tank.start(req) if self.path == "/init" else tank.batch(req)
            body = json.dumps(out).encode()
            self.send_response(200)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *args):
            pass

    print(f"ready on {port}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()


if __name__ == "__main__":
    main()
