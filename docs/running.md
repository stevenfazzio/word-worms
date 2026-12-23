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

## The opening film

A first visit opens on a short film, about a minute long, laid over the tank
while the model loads. It follows one worm, which finishes its sentence, turns
hunter, makes a catch and goes back to foraging. **Skip intro** or
`Esc` leaves it, the left and right arrows go from scene to scene, and **Replay
intro**, under the title, brings it back. Once seen out or skipped it does not
play again in that browser; `?intro=1` in the address asks for it and
`?intro=0` goes without it. It ends on the whole tank, and that is how the tank
is first seen, film or no film: from afar, where worms are strokes of colour,
and with no worm picked. Words can be read from closer in.

## An opening, on trial

The page asks how every worm should begin. What you type is read by the language model
before each worm's own words, though no worm holds it, and it decides two things about the
tank. The words likeliest to come straight after it can lead worms, in place of the
capitals. And the words it makes likelier turn up more often. An unfinished sentence works
best. After an open quote, a bracket or a dash, a worm's first word is read with no space
before it, as it would be printed. The book is chosen on the same screen, which comes back
over the tank to change either. The caption shows the opening, dimmed, before a worm's own
words.

`?opening=Every+night+I+dream+of` in the address goes straight to that tank, and an empty
`?opening=` to the usual one. `?tilt=` from 0 to 1 sets how far the opening decides which
words turn up (0.5 as it comes). The rules are `open` and `headsAfter` in `tank_sim.js`.
[What was tried](../experiments/prompt/README.md).

## Smell by kinds, on trial

`?smell=kinds` in the address opens the tank with another nose, to be watched beside the
usual one. Words are sorted into 16 kinds, and each smells only of its kind, so what a worm
does not want no longer cancels what it does. A worm turns toward whichever side smells more
of what it wants, however faint. Its sight is shorter, 100 px in place of 150, so that smell
has more to do. The settings are `KINDS` in `tank_sim.js`; without drawing they are
`'{"kinds": 16, "sight": 100, "vane": 42, "cEps": 0.0002}'`.
[What it changes, and what is left to try before it is the default](../experiments/smell/README.md).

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
| Worms alive | 133–156 | 115–142 |
| Hunters (more than half carnivorous) at any moment | 9–22 | 7–19 |
| Chases of living worms per minute | about 62 | about 24 |
| Kills per minute | 15–35, about 26 on average | 1–14, about 9 on average |
| Worms splitting off alive per minute | 20–43 | 6–23 |
| Starved per minute | 5–18 | 13–27 |

One run is a rough guide: over twelve runs Pythia's tank averages about 146 worms and 26
kills a minute. These are of the tank without turnover; with it, two tanks of an hour
average 149 worms and 27 kills a minute.

From 484 chases of living worms on Pythia (seed 3, minutes 3–9), a chase being a worm
going for the same living worm, through gaps of up to a second: the prey fled in 68%,
which is 85% when the chaser was a hunter and 52% when it was not; the
median chase lasted 2.1 s for the first and 1.0 s for the second; 45% ended in a kill,
31% in an escape and 24% in a spit; 8 tails were torn off for every hundred chases. Just
over half the chases were by worms that were not hunters.

## Speed

On an Apple Silicon Mac both models keep up at normal speed and at 2×.
At 4× SmolLM2 still does, typically answering in about 50 ms. Pythia does not: it is
busy nearly all the time there, questions wait in line, worms hold meals in their
mouths for longer, and old joints are measured again later. With three words
(`?span=0`) it just kept up. A slower machine will show the same at lower speeds.
If answers come later still, the tank slows itself, and says so beside its speed:
worms spend energy while they wait, and with a model held back to a reply every 3 s, a
tank at 4× that did not slow down starved half its worms in two minutes of its time.
On 22 December 2026 two *Frankenstein* tanks, each alone in headless Chromium on that Mac,
held 4× for nine minutes of their time with the model busy 68 to 98% of it.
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

It is 126 files and 375 MB, nearly all of it the two models. Eighteen of the files,
39 MB, are the words each text's tank does not open with, for each model.

A visitor downloads the smaller model once, 61 MB, the opening film, 1.2 MB, and for
each text they choose about 0.3 MB and then the rest of its words, from 0.3 MB for
*Tender Buttons* to 4.4 MB for *Mrs Beeton* (not with `?turnover=0`, which is the tank
without turnover). The models are cut into pieces of 4 MB. Choosing a book loads the
page again, and a browser keeps only the pieces it has whole, so a visitor who does
that while the
model is still arriving loses one piece rather than all of it.
A piece that fails, or sends nothing for 20 seconds, is asked for up to five times
before the page gives up.
Until the model arrives, eggs hatch and worms swim, but they want nothing and cannot
taste. The page also loads ONNX Runtime Web, the library that runs the model, from
the jsDelivr CDN.

The folder carries `LICENSE.txt` and, because it hands out copies of the two models,
`MODELS.txt`, which holds their license. A site built with another `--model` or `--large`
needs that file rewritten to suit.

A host may let browsers reuse a file for some minutes (GitHub Pages says ten), so after an
update a visitor could hold some old files and some new. The page therefore asks for each
file by build, a short code that changes with the code here, and loads itself again if it
turns out to be the old one.

The public tank is that folder on GitHub Pages, served from the `gh-pages` branch.
To update it, build the folder again and replace the branch with a single commit, so
old copies of the model do not pile up:

```bash
touch site/.nojekyll && export GIT_INDEX_FILE="$(mktemp -u)" && git --work-tree=site add -A -f . && git push --force origin "$(git commit-tree "$(git write-tree)" -m "Publish the tank"):refs/heads/gh-pages"; rm -f "$GIT_INDEX_FILE"; unset GIT_INDEX_FILE
```
