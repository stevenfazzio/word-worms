"""Model server for the worm tank: the page simulates, this scores.

    PYTHONPATH=.:experiments uv run python experiments/tank_v1/tank.py
    # then open http://127.0.0.1:8765

The tank is a live, spatial simulation that runs in the browser (tank_sim.js,
tank.html). It needs the language model for two things, and asks for them here:

  crave   what a worm wants next, given its last words: the model's expectation
          for every word in the tank, relative to how common that word is. Sent
          back in full (the worm's nose at close range) and squeezed into a few
          channels (what it reads from the scent field).
  taste   the bond between a worm's last words and a prey's first words: the
          same measure the soup uses (bonds.py).

GET  /        tank.html           GET /tank_sim.js
GET  /init    the tank's words, colours and scent vectors
POST /batch   {"crave": [[word, ...], ...], "taste": [[[L...], [R...]], ...]}
           -> {"crave": [{"a": [...], "x": [...]}, ...], "taste": [bond, ...]}
"""

import argparse
import hashlib
import json
import random
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import numpy as np
import torch

from aquarium import TITLES, styles_for
from bonds import CACHE, K, load_model, text_sentences

HERE = Path(__file__).parent  # this build serves its own page and simulation

STATIC = {"/": "tank.html", "/tank.html": "tank.html", "/tank_sim.js": "tank_sim.js"}
TYPES = {".html": "text/html", ".js": "text/javascript"}


class Tank:
    def __init__(self, text: str, n_words: int, channels: int, seed: int):
        self.model, _ = load_model(8, 0.75, seed, corpus="general")
        self.sc = self.model.scorer
        self.lock = threading.Lock()
        self.stats = {"crave": 0, "taste": 0, "seconds": 0.0}
        key = hashlib.sha1(
            f"{text}|{n_words}|{channels}|{seed}|v2".encode()
        ).hexdigest()[:10]
        jpath, npath = CACHE / f"tank_{key}.json", CACHE / f"tank_{key}.npz"
        if not (jpath.exists() and npath.exists()):
            self._build(text, n_words, channels, seed, jpath, npath)
        self.init_json = jpath.read_bytes()
        init = json.loads(self.init_json)
        self.vocab = init["vocab"]
        z = np.load(npath)
        self.marg, self.basis = z["marg"], z["basis"]
        self.first_tok = torch.tensor(
            [self.sc.word_ids(w)[0] for w in self.vocab], device=self.sc.device
        )

    # ------------------------------------------------------------------ setup

    def _build(self, text, n_words, channels, seed, jpath, npath) -> None:
        """Choose the tank's words, and fit the scent channels on other text."""
        rng = random.Random(seed)
        sents = [s["words"] for s in text_sentences(text) if len(s["words"]) >= 4]
        rng.shuffle(sents)
        pool, used = [], 0  # (lowercased word, opens a sentence)
        for s in sents:
            if len(pool) >= n_words:
                break
            pool += [(w.lower(), p == 0) for p, w in enumerate(s)]
            used += 1
        rest = sents[used:]

        # casing: whichever of "word" / "Word" the model finds likelier mid-text
        def options(w):
            o = {w, w[:1].upper() + w[1:]}
            if w == "i" or w.startswith("i'"):
                o.add("I" + w[1:])
            return sorted(o)

        lows = sorted({w for w, _ in pool})
        flat = [(f,) for w in lows for f in options(w)]
        score = dict(zip(flat, self.model.marginals(flat)))
        best = {w: max(options(w), key=lambda f: score[(f,)]) for w in lows}
        inner = {w for s in sents for w in s[1:]}

        def form(w, first):  # words outside the tank keep the text's own casing
            lw = w.lower()
            if lw in best:
                return best[lw]
            return lw if first and lw in inner else w

        self.vocab = sorted({best[w] for w, _ in pool})
        col = {w: i for i, w in enumerate(self.vocab)}
        self.first_tok = torch.tensor(
            [self.sc.word_ids(w)[0] for w in self.vocab], device=self.sc.device
        )

        # scent channels: the directions that explain most of what the model
        # expects next, over endings of 1 to 3 words from the rest of the text
        def windows(n, k):
            out = []
            while len(out) < n:
                s = rng.choice(rest)
                if len(s) >= k:
                    p = rng.randrange(0, len(s) - k + 1)
                    out.append(
                        tuple(form(w, p + i == 0) for i, w in enumerate(s[p : p + k]))
                    )
            return out

        full = self._next_logprobs(windows(1500, K))
        m = full.max(0)
        marg = m + np.log(np.exp(full - m).mean(0))
        short = self._next_logprobs(windows(250, 1) + windows(250, 2))
        _, _, vt = np.linalg.svd(np.vstack([full, short]) - marg, full_matrices=False)
        basis = vt[:channels].T.astype(np.float32)  # word x channel

        styles = styles_for(self.vocab)
        c = self.model.calib
        init = {
            "meta": {
                "title": TITLES.get(text, text),
                "theta": round((c["graft_median"] + c["real_median"]) / 2, 3),
                "floor": round(c["graft_p05"], 3),
                "real": round(c["real_median"], 3),
                "channels": channels,
                "k": K,
            },
            "vocab": self.vocab,
            "styles": [styles[w] for w in self.vocab],
            "scent": [[round(float(v), 4) for v in row] for row in basis],
            "inst": [col[best[w]] for w, _ in pool],
            "opener": [int(o) for _, o in pool],
        }
        np.savez(npath, marg=marg.astype(np.float32), basis=basis)
        jpath.write_text(json.dumps(init, separators=(",", ":")))

    # ---------------------------------------------------------------- scoring

    @torch.no_grad()
    def _next_logprobs(self, contexts: list[tuple], bs: int = 128) -> np.ndarray:
        """log P(each tank word comes next | context), from one pass per context.
        A word of several tokens is judged by its first token."""
        sc = self.sc
        out = np.zeros((len(contexts), len(self.vocab)), dtype=np.float32)
        pad = sc.tok.pad_token_id if sc.tok.pad_token_id is not None else 0
        enc = [[sc.bos] + [t for w in c for t in sc.word_ids(w)] for c in contexts]
        for b in range(0, len(enc), bs):
            chunk = enc[b : b + bs]
            maxlen = max(map(len, chunk))
            ids = torch.full((len(chunk), maxlen), pad, dtype=torch.long)
            attn = torch.zeros((len(chunk), maxlen), dtype=torch.long)
            for r, e in enumerate(chunk):
                ids[r, : len(e)] = torch.tensor(e)
                attn[r, : len(e)] = 1
            logits = sc.model(
                input_ids=ids.to(sc.device), attention_mask=attn.to(sc.device)
            ).logits
            last = torch.tensor([len(e) - 1 for e in chunk], device=sc.device)
            row = logits[torch.arange(len(chunk), device=sc.device), last]
            lp = row[:, self.first_tok] - torch.logsumexp(row, dim=-1, keepdim=True)
            out[b : b + len(chunk)] = lp.float().cpu().numpy()
        return out

    def batch(self, req: dict) -> dict:
        crave = [tuple(c) for c in req.get("crave", [])]
        taste = [(tuple(L), tuple(R)) for L, R in req.get("taste", [])]
        out = {"crave": [], "taste": []}
        with self.lock:
            t0 = time.time()
            if crave:
                x = self._next_logprobs(crave) - self.marg
                a = x @ self.basis
                out["crave"] = [
                    {
                        "a": [round(float(v), 2) for v in ai],
                        "x": [round(float(v), 1) for v in xi],
                    }
                    for ai, xi in zip(a, x)
                ]
            if taste:
                out["taste"] = [round(float(v), 2) for v in self.model.bonds(taste)]
            self.stats["crave"] += len(crave)
            self.stats["taste"] += len(taste)
            self.stats["seconds"] += time.time() - t0
        return out


def make_handler(tank: Tank):
    class Handler(BaseHTTPRequestHandler):
        def _send(self, body: bytes, ctype: str, code: int = 200) -> None:
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            path = self.path.split("?")[0]
            if path == "/init":
                self._send(tank.init_json, "application/json")
            elif path == "/stats":
                self._send(json.dumps(tank.stats).encode(), "application/json")
            elif path in STATIC and (HERE / STATIC[path]).exists():
                f = HERE / STATIC[path]
                self._send(f.read_bytes(), TYPES[f.suffix] + "; charset=utf-8")
            else:
                self._send(b"not found", "text/plain", 404)

        def do_POST(self):
            if self.path != "/batch":
                return self._send(b"not found", "text/plain", 404)
            req = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            self._send(json.dumps(tank.batch(req)).encode(), "application/json")

        def log_message(self, *args):
            pass

    return Handler


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--text", default="frankenstein")
    ap.add_argument("--n-words", type=int, default=3000)
    ap.add_argument("--channels", type=int, default=8)
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument(
        "--build-only", action="store_true", help="prepare the tank, then exit"
    )
    args = ap.parse_args()
    tank = Tank(args.text, args.n_words, args.channels, args.seed)
    if args.build_only:
        init = json.loads(tank.init_json)
        print(
            f"{len(init['inst'])} words, {len(init['vocab'])} distinct, "
            f"{sum(init['opener'])} openers, {init['meta']}"
        )
        return
    server = ThreadingHTTPServer(("127.0.0.1", args.port), make_handler(tank))
    print(f"tank ready at http://127.0.0.1:{args.port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
