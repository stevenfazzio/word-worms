# word-worms

An artificial-life tank whose creatures are strings of words. Each worm is a
run of text held together by how strongly a small language model expects each
word to follow the ones before it. Worms swim, smell, hunt, eat and starve;
they break where the language is least coherent. You watch; nothing is played.

![A still from the tank](docs/tank_still.jpg)

The subject is natural language and artificial life. The words happen to come
from a novel, but the piece is not about that novel.

## Run it

```bash
uv sync
```

```bash
uv run python tank.py
```

Then open <http://127.0.0.1:8765>.

- The first start downloads the model (`Qwen/Qwen2.5-0.5B`, about 1 GB) and the
  Penn Treebank sample from NLTK, then measures its bond scale and builds the
  tank's word tables. With the model already downloaded, that took about two
  and a half minutes from a clean clone. Later starts reuse `cache/`.
- It was built and timed on Apple Silicon (PyTorch on MPS). It falls back to
  CPU, which has not been tried.
- `--text` picks the source (`frankenstein`, `moby_dick`, `pride_prejudice`,
  `leaves_of_grass`); `--n-words`, `--seed` and `--port` do what they say. Only
  the default text has been run with this version of the tank.

## What you are looking at

- **Words as printed.** Each word keeps its capitals and any `, . ; : ! ?` or
  dash that followed it. Quotation marks are dropped.
- **A worm's head is its first word.** The mouth and nose are there, so a worm
  swimming to the right reads upside down.
- **Capitals are alive.** Anything that starts with a capital swims. Lowercase
  strings are dead matter: they hold together for a while and come apart at
  their weakest joint first. A lone capital with a pulsing ring is an egg.
- **Eating.** A worm bites the first word of something, tastes it (the model
  scores the join), and either spits it out or swallows. A swallowed word
  travels down the body as a bulge and is added at the tail. Whole worms are
  swallowed head first, a word at a time.
- **Colour.** Words fall into six scent families: gold for capitals, grey for
  function words, and four others shown in the key at top left. A head is the
  colour of its own word, so every living head is gold. A body is the colour
  of what the worm wants next, so a finished sentence is gold all over. Those
  are the hunters.
- **Joints.** Thick and pale is a strong bond; thin and ember-coloured is one
  below the weak line.
- **Water.** Coloured dye is scent, which only heads and dead strings give
  off. Red haze is wanting: a worm that smells its own head being wanted
  doubles back and runs.
- **Catching.** A catch at the head is tasted, then swallowed whole or spat
  out. A grab from behind tears the prey's tail off at its weakest joint, or
  makes it stumble if nothing gives.

### Controls

| | |
|---|---|
| scroll, `+` `-` | zoom |
| drag, arrow keys | look around |
| click a worm | follow it |
| `A` | drift from worm to worm |
| `Esc` | stop following |
| `0` | whole tank |
| space | pause |
| `[` `]` | halve or double the speed |
| `T` | hide the water's colours |
| `L` | hide the key |
| click the minimap | jump there |

## How it works

**Two halves.** `tank.html` and `tank_sim.js` run the whole simulation in the
browser, 30 steps a second. `tank.py` holds the language model and answers two
kinds of question, in batches, over HTTP. The simulation never waits on it: a
worm that has bitten something holds it in its mouth until the answer arrives.

- **crave**: given a worm's last words, how much more than usual the model
  expects each word in the tank to come next. The worm steers by this.
- **taste**: the bond between a worm's last words and a meal's first words.

**The bond.** For up to three words on each side of a joint,

```
bond(L, R) = log P(R | L) − log P(R) − edge[len L, len R]
```

`P(R)` is how likely the right-hand words are in general: an average over 12
reference contexts (mid-phrase, after a soft pause, after a full stop),
weighted by how often each occurs in real text. `edge` removes the penalty a
joint would otherwise pay just for sitting near the end of a short string. On
this scale a real joint inside a sentence has a median of 4.75, a random graft
−2.97, and the line between weak and strong sits at 0.89. One sentence
following another scores about 2 to 2.8, so a sentence boundary is the weakest
ordinary point in a worm without being a weak joint.

**Sensing.** Scent and wanting are two fields on a grid that spread and fade.
A worm reads only what reaches its nose and climbs the gradient; within 150 px
it can tell individual words apart. Nothing knows where anything is.

**Hunting.** A finished sentence wants a capital next, and every living head
is one. While it searches it leaks that craving into the water; any worm
lunging at a living one leaks the exact scent of the head it is after. Prey
that smell this turn sharply away and swim nearly as fast as they are chased.

**Life and death.** Eating a word gives energy; living costs energy in
proportion to length. A starved worm becomes dead matter. Joints snap at a
rate that rises as the bond falls, and a capital inside a living body pulls
loose six times as readily, which is how a swallowed worm swims off again.
Words are never created or destroyed.

## Measuring without drawing

Both scripts run the same simulation in Node against the running server.

```bash
node tank_headless.js 30 4
```

```bash
node tank_chases.js 9 3 '{}' 3
```

Arguments are minutes, seed, optional parameter overrides as JSON, and (for
the second) minutes to skip before recording. Parameter names are the
`DEFAULTS` at the top of `tank_sim.js`.

From a 30-minute run (seed 4), once settled after minute 8:

| | |
|---|---|
| Worms alive | 164–186 |
| Hunters at any moment | 9–21 |
| Chases of living worms per minute | about 44 |
| Kills per minute | 11–27, about 18 on average |
| Worms splitting off alive per minute | 13–28 |
| Starved per minute | 6–16 |

From 287 chases by hunters (seed 3, minutes 3–9): the prey fled in 78%; the
median chase lasted 3.0 s; 44% ended in a kill, 33% in an escape and 21% in a
spit; a tail was torn off in about one chase in eight.

## Rough edges

- **Speed.** At 1× the model keeps up, answering a taste in about 0.1 s.
  Faster speeds are expected to ask for more than it can answer, so worms hold
  meals in their mouths for longer; this has not been measured with the server
  to itself.
- **Spits.** About a fifth of catches are spat out because the model judges
  that the prey's sentence does not follow the hunter's.
- **Scent trails are all gold**, since only heads leave them and every head is
  a capital.
- **No memory.** The tank starts from loose words on every load and stops
  while its tab is hidden.
- **No sound yet.**

## Files

| | |
|---|---|
| `tank.py` | model server: bond scale, word tables, `crave` and `taste` |
| `tank.html` | the page: drawing, camera, caption, controls |
| `tank_sim.js` | the simulation; runs in the browser and in Node |
| `tank_headless.js` | per-minute population table from a run without drawing |
| `tank_chases.js` | how chases of living worms begin and end |
| `score.py`, `bonds.py` | model scoring and text loading shared with the earlier steps |
| `data/` | four Project Gutenberg texts |
| `experiments/` | the steps that led here; see its README |
| `cache/` | built on first run; not tracked |

## Sources

The texts are from Project Gutenberg (*Frankenstein*, *Moby-Dick*, *Pride and
Prejudice*, *Leaves of Grass*). Calibration also uses the Penn Treebank sample
distributed with NLTK. The model is Qwen2.5-0.5B.
