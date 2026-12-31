# Running and hosting the tank

The [README](../README.md) has the two commands that matter. This is the rest.

## Run it

```bash
uv sync
```

```bash
uv run python tank.py
```

Then open <http://127.0.0.1:8765>.

- The first start downloads two models (`EleutherAI/pythia-31m` and
  `HuggingFaceTB/SmolLM2-135M`) and the Penn Treebank sample from NLTK, measures their
  bond scales, builds the tank's word tables and makes the copies of the models
  that the page runs. With the models already downloaded, that took about four
  minutes. Later starts reuse `cache/`.
- The tank draws on every word of its text (rule 9 in the README), and the words it does
  not open with are tabled when first asked for: by a page, by a measuring script or by
  `--site`. Pythia took 13 seconds for *Frankenstein* and three minutes for all eight
  texts; SmolLM2 about two minutes for *Frankenstein*, ten for the *King James Bible*
  and half an hour for all eight. A page waits for its words meanwhile.
- It was built and timed on Apple Silicon (PyTorch on MPS). It falls back to
  CPU, which has not been tried.
- `--text` picks the source the page opens on (`frankenstein`, `moby_dick`,
  `pride_prejudice`, `leaves_of_grass`, `king_james`, `origin`, `beeton`,
  `tender_buttons`) and the one the measuring scripts use. All eight are prepared
  either way. `--n-words`, `--seed` and `--port` do what they say.
- `--model` takes another causal language model from Hugging Face, and `--large` the one
  for pages opened with `?model=large` (or `none`). Each gets its own bond scale and
  tables. The page runs a plain Llama-style model, as SmolLM2 is, on the graphics chip,
  and `--large` has to be one. It runs any other kind on one CPU thread, and there size
  matters: a 135M-parameter model manages about a tenth of Pythia-31m's speed.
- The two models are fetched at the exact versions the figures in this repo were
  measured on, listed as `PINNED` in `score.py`. Any other is fetched as it stands that
  day.

## An opening, on trial

The page opens on the usual tank. **New tank** asks for a book, and can be unfolded to give an opening
too. What you type is read by the language model before each worm's own words, though no worm holds it, and it decides two things about the
tank. The words likeliest to come straight after it can lead worms, in place of those that
begin the book's sentences. And the words it makes likelier turn up more often. After an unfinished sentence
worms go on from the middle of it; after a finished one they begin sentences of their own. After an open quote, a bracket or a dash, a worm's first word is read with no space
before it, as it would be printed. The panel opens with what the
running tank has filled in, and folding the opening away leaves it out. The caption shows the opening, dimmed, before a worm's own
words.

`?opening=Every+night+I+dream+of` in the address goes to that tank. While the model loads, the page says what this is and
shows how a worm grows, for at least seven seconds the first time. `?tilt=` from 0 to 1 sets how far the opening decides which
words turn up (0.5 as it comes). The rules are `open` and `headsAfter` in `tank_sim.js`.
[What was tried](../experiments/prompt/README.md).

A film used to come first, following one worm through a hunt. It was dropped when the page
began to ask for an opening, which it no longer does first. The film is still in `experiments/intro`, and `make_intro.js` there
writes it out as a page of its own.

## The dials

**Change the tank**, under the graphs, has six dials. Each has seven stops, from −3 to 3, with the tank's own setting
in the middle. The stops are in `DIALS` in `tank.html`; the ends are as far as a setting was found to go, alone or with
one other, without breaking the tank or asking far more of the language model than usual. With several at their
ends it can be asked too much, and then the tank slows down.
A turned dial is put in the address by its stop, so that a new tank, a reloaded page or a link sent to somebody has it
too: `?picky=-2&sight=3`.

| In the address | Setting in `tank_sim.js` | Low end | Usual | High end |
|---|---|---|---|---|
| `picky` | `biteStarve`, `biteSated`, `acceptStarve`, `acceptSated`, all moved by | −1 | 0 | 1 |
| `food` | `gain` | 2.5 | 21 | 84 |
| `brittle` | `stressNu` | 0 | 0.005 | 0.15 |
| `sight` | `sight` | 40 px | 150 px | 600 px |
| `rot` | `decayNu` | 0.0025 | 0.05 | 3 |
| `prey` | `acceptLive` | 6 | −1.2 | −3 |

[How far each can go, and what it does](../experiments/dials/README.md).

## The tank as it was before

`?tank=before` in the address opens the tank as it was until 23 December 2026, to be watched
beside this one. Its worms had another nose, in which what a worm did not want cancelled
what it did, they were a little less picky, and food was two thirds as rich: more chases and
kills, and worse word order. The settings are `BEFORE` in `tank_sim.js`.
Only settings go back: a rule changed since then holds in both tanks, such as which of two
worms going for each other bites first (rule 6).
[What changed, and what was tried](../experiments/smell/README.md).

## Run it without drawing

Both scripts run the same simulation in Node. They put their questions to the
running `tank.py`, which answers with the same arithmetic as the page, in PyTorch.

```bash
node tank_headless.js 30 4
```

```bash
node tank_chases.js 9 3 '{}' 3
```

Arguments are minutes, seed, optional parameter overrides as JSON, and (for
the second) minutes to skip before recording. The tank has turnover, and the
first script says each minute how many words left and came; `'{"looseLife": 0}'` runs
it without. Parameter names are those at the
top of `tank_sim.js`: `DIALS`, the few that shape the tank, each with a note on
what it does, and `FIXED`, the rest. [What they do](../experiments/settings/README.md)
was measured by halving and doubling 72 of them, on the tank as it was before
carnivory, under the names they had then.

From a 30-minute run on *Frankenstein* (seed 4), minutes 9 to 30:

| | Pythia | SmolLM2 |
|---|---|---|
| Worms alive | 132–158 | 130–150 |
| Hunters (more than half carnivorous) at any moment | 7–19 | 8–21 |
| Chases of living worms per minute | about 54 | about 21 |
| Kills per minute | 17–38, about 27 on average | 5–21, about 10 on average |
| Worms splitting off alive per minute | 15–41 | 5–18 |
| Starved per minute | 4–17 | 12–25 |

One run is a rough guide: two tanks of an hour on Pythia average 149 worms, 50 chases, 25
kills and 10 starved a minute.

From 344 chases of living worms on Pythia (seed 3, minutes 3–9), a chase being a worm
going for the same living worm, through gaps of up to a second: the prey fled in 67%,
which is 83% when the chaser was a hunter and 54% when it was not; the
median chase lasted 1.8 s for the first and 1.0 s for the second; 51% ended in a kill,
28% in an escape and 21% in a spit; 7 tails were torn off for every hundred chases. Just
over half the chases were by worms that were not hunters.

## Speed

The speeds here are those the page shows. At 1× the tank runs at twice its own clock, which is the
one the rules, the settings and the figures above are in; until 25 December 2026 that speed was
called 2×. The clock at the bottom of the page runs with yours at 1×.

On an Apple Silicon Mac both models keep up at 1×.
At 2× SmolLM2 still does, typically answering in about 50 ms. Pythia does not: it is
busy nearly all the time there, questions wait in line, worms hold meals in their
mouths for longer, and old joints are measured again later. With three words
(`?span=0`) it just kept up. A slower machine will show the same at lower speeds.
If answers come later still, the tank slows itself, and says so beside its speed:
worms spend energy while they wait, and with a model held back to a reply every 3 s, a
tank at 2× that did not slow down starved half its worms in two minutes of its time.
On 22 December 2026 two *Frankenstein* tanks, each alone in headless Chromium on that Mac,
held 2× for nine minutes of the tank's time with the model busy 68 to 98% of it.
Pythia has been opened on one phone, a Pixel 8, but not timed there.
With turnover the page carries every word of the book, not only those the tank opens
with. Stepped as fast as it would go for three minutes of tank, it took between 1%
and 26% longer with turnover than without: 1% on the King James Bible, 7% on
*Moby-Dick*, 12% on *Frankenstein* and 26% on *Mrs Beeton* with Pythia, and 23% on
*Frankenstein* with SmolLM2 (one run each, in a tank's first five minutes, on that
Mac).

## Put it on the web

The tank needs no server of its own. This writes a folder that any static web host
can serve:

```bash
uv run python tank.py --site site
```

It is 128 files and 377 MB, nearly all of it the two models. Eighteen of the files,
39 MB, are the words each text's tank does not open with, for each model.

A visitor downloads the smaller model once, 61 MB, its list of tokens, about 1 MB, if
they give an opening, and for each text they choose about 0.3 MB and then the rest of
its words, from 0.3 MB for *Tender Buttons* to 4.4 MB for *Mrs Beeton* (not with
`?turnover=0`, which is the tank without turnover). The models are cut into pieces of
4 MB. Choosing a book loads the page again, so the page keeps each piece it has whole in the
browser's cache storage: a visitor who chooses a book while the model is still arriving loses one piece
rather than all of it, and one who comes back downloads none. A private window may keep nothing.

The page can ask another host for the pieces first, `HOST` in `tank.py`. GitHub Pages has a soft limit of 100 GB a month,
which is about 1,600 first visits with the model and some 50,000 without. A piece that fails there, or sends nothing for 8 seconds,
is fetched from the site itself, and after two such failures so are all the rest. From the site a piece that
fails, or sends nothing for 20 seconds, is asked for up to five times before the page gives up. The tank starts when the model has arrived. If it
does not, the tank starts without it: eggs hatch and worms swim, but they want nothing and
cannot taste. The page also loads ONNX Runtime
Web, the library that runs the model, from the jsDelivr CDN.

The folder carries `LICENSE.txt` and, because it hands out copies of the two models,
`MODELS.txt`, which holds their license. `card.jpg` is the picture a link to the page is shown
with; its address, in the head of `tank.html`, is that of the public tank. A site built with another `--model` or `--large`
needs that file rewritten to suit.

A host may let browsers reuse a file for some minutes (GitHub Pages says ten), so after an
update a visitor could hold some old files and some new. The page therefore asks for each
file by build, a short code that changes with the code here, and loads itself again if it
turns out to be the old one.

To put the models on Hugging Face, from the folder just written, with a token that can write there:

```bash
uvx --from huggingface_hub hf upload sfazzio/word-worms site . --include "*.onnx.*" --include MODELS.txt
```

Then set `HOST` to `https://huggingface.co/sfazzio/word-worms/resolve/<commit>/`, with the commit
that upload made, and `HOSTED` to the version of each model, which follows `?v=` in the names in `tank.json` and
`large.json`, and write the folder again. This is only needed when a model changes. With `HOST` empty, or a model
that is not in `HOSTED`, the page uses the site's own copies, and so does a tank run with `tank.py`.

The public tank is that folder on GitHub Pages, served from the `gh-pages` branch.
To update it, build the folder again and replace the branch with a single commit, so
old copies of the model do not pile up:

```bash
touch site/.nojekyll && export GIT_INDEX_FILE="$(mktemp -u)" && git --work-tree=site add -A -f . && git push --force origin "$(git commit-tree "$(git write-tree)" -m "Publish the tank"):refs/heads/gh-pages"; rm -f "$GIT_INDEX_FILE"; unset GIT_INDEX_FILE
```
