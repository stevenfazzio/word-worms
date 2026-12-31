# word-worms

An artificial-life tank whose creatures are strings of words. A worm eats whatever could
come next after its own words, as judged by a small language model, and each meal is added
to its tail. Often that is a loose word drifting by. But every worm begins with a word that
began a sentence in the book, so the likelier a new sentence is to come next, the more a worm
hunts other worms. After "and" it seldom does; after a full stop it wants little else. Worms
also flee, starve and break apart, and a piece that begins with such a word swims off as a
new worm.
Nobody writes the sentences; they're what's left of who ate what.

**Watch it: <https://stevenfazzio.com/word-worms/>** (a 61 MB download the first
time)

![A still from the tank](docs/tank_still.jpg)

The subject is natural language and artificial life. The words have to come from
somewhere, and the page offers a choice of eight books, but the piece is not about
any of them.

## What you are looking at

The page says what this is while the language model loads, and then opens on a tank with
words from *Frankenstein*. You see the whole tank from afar. Click a worm to follow it: the first time, the camera goes in until
you can read it. The
numbers here are those of the [rules](#the-nine-rules).

| On screen | What it is |
|---|---|
| a stroke of colour, from afar | a worm; from closer it is words, with its head at the first, so one swimming to the right reads upside down |
| blue-violet through to gold | how carnivorous it is (2) |
| a word with a pulsing ring | an egg (1) |
| grey words and strings | detritus: loose words and the dead (1) |
| a bulge moving down a body | a meal on its way to the tail (6) |
| a gold haze, with scents shown | predator scent (3) |
| **With a worm followed** | |
| violet light, with scents shown | where the water smells better to it (3) |
| a dotted ring | how far it can see (4) |
| words lit up inside the ring | what it would go for (5) |
| ember-coloured joints | weak bonds, the likeliest to break (8) |

### Controls

| | |
|---|---|
| scroll, pinch, `+` `-` | zoom |
| double-click or double-tap | go closer to that spot, or to a worm, which it also follows |
| drag, arrow keys | look around |
| hover over a worm | read it, above the words of any worm being followed |
| click or tap a worm | follow it: it is outlined, its words stay at the bottom, and the camera keeps it in the middle at whatever zoom you have. If you have never been close enough to read, it goes closer first |
| click or tap anywhere else | stop following |
| `Esc` | stop following |
| `0` | whole tank |
| space | pause |
| `[` `]` | halve or double the speed |
| `T`, or **Show scents** at top right | show the scents in the water, or hide them again |
| click a count at the bottom | go to the next worm, the next of the longest worms, or the next hunter |
| `L`, or **List the worms** at top right | list every living worm, by fit (how strong its bonds are on average), length or carnivory; click one to go to it |
| `G`, or **Show the graphs** at top right | see how the tank has changed since it opened: worms alive, their average length, where the words are, and worms born, eaten and starved a minute. Point at a graph, or use the arrow keys, to read it at another time |
| **Change the tank** under the graphs | six dials, which change the tank while it runs: how picky worms are, how filling a word is, how easily worms break, how far they see, how fast the dead break up, and how much worms eat worms. The mark in the middle of each is the usual setting. The graphs have a line where a dial was turned |
| click the minimap | jump there |
| **New tank** at top left | start again, with a choice of book and, if you like, an opening: text that every worm goes on from |

Choosing a book reloads the page with its name in the address, so
`?text=moby_dick` links straight to that tank.

## How it works

### The nine rules

Times here are the tank's own. On the page it runs twice as fast as that at 1×, so 11 minutes
pass in five and a half.

1. **Matter.** Everything is a string of words, exactly as printed. Each joint between words
   has a **bond**: how much more a language model expects the words after it, given the words
   before, than it would in general. Every living worm begins with a **head**, a word drawn
   from those that begin the book's sentences. A lone head is an egg, and hatches within
   seconds. Everything else is detritus: loose words, names and "I"s from the middle of
   sentences among them, and dead strings, such as starved worms.
2. **Carnivory.** The chance, as the model sees it, that a worm's next word is a head, as
   every worm's first is. It is a scale, not a kind of worm; after a full stop it is
   near the top. The page counts a worm over half carnivorous as a hunter.
3. **Smell.** Two scents spread through the water and fade. Every string gives off food scent,
   louder the longer it is. There are 16 kinds of it, by what sort of word comes first, and a
   worm smells only the kinds it likes. A searching worm gives off predator scent, as much as
   it is carnivorous.
4. **Sight.** Near its mouth a worm can tell one word from another. Beyond that it has only
   smell, and nothing knows where anything is.
5. **Steering.** Ten times a second a searching worm looks at the first word of every string
   in sight and picks the one that would bond best with its own. If that is good enough for
   how hungry it is, it swims at it. With nothing in sight it climbs the food scent
   (chemotaxis). It flees water that smells unusually strongly of predators, and the more
   carnivorous it is, the bolder. It is never locked onto its prey.
6. **Taste.** A worm bites the first word of a thing and holds on while the model scores the
   bond, then swallows or spits. Hungry worms are less picky. Prey caught by the body tears
   at its weakest joint and leaves its tail behind (autotomy), or stumbles.
7. **Life.** Words give energy, and living costs energy in proportion to length. Any piece
   that begins with a head is a new worm (fragmentation).
8. **Decay.** Joints snap, the weakest bonds soonest, slowly in the living and faster in the
   dead. A worm with no energy left starves and lies where it stopped. Detritus is lost
   after 11 minutes on average.
9. **Resource generation.** For each word lost another arrives somewhere, drawn from the
   whole book. One word in ten is a head, in every tank, and is held at that.

A few things go beyond the rules. Steering has a little memory: a worm leaves alone for 25
seconds what it has just spat out (taste aversion), and a frightened one runs for a second or
two. Fear is measured against the tank's average, the number of heads is held rather than
left to chance, and living prey goes down more easily than dead.
[The rules in full](docs/rules.md), and [the trials behind them](experiments/steering/README.md).

### Under the hood

Everything runs in the browser. `tank_sim.js` runs the simulation, 30 steps to a second of the
tank's time, and `tank_worker.js` runs the language model on a thread of its own. If the
model falls behind, the tank slows down until it catches up.

The default model is Pythia-31m, a 61 MB download that runs on one CPU thread.
`?model=large` in the address runs SmolLM2-135M, which judges better, is a 269 MB download
and needs WebGPU. [How bonds are scored, and what was tried](experiments/language_model.md).

## Run it

```bash
uv sync
```

```bash
uv run python tank.py
```

Then open <http://127.0.0.1:8765>. The first start downloads the models and builds the word
tables, which took about four minutes with the models already there. `--text` picks the book
it opens on.

To write a folder that any static web host can serve:

```bash
uv run python tank.py --site site
```

[Options, other models, running without drawing, and updating the public
tank](docs/running.md).

## Rough edges

- **Speed.** Both models keep up at 1× on an Apple Silicon Mac. At 2× Pythia has little to
  spare. Phones have not been timed.
- **Browsers.** SmolLM2 has been run only in Chromium, on one Mac. Pythia was checked
  in Chromium and in WebKit, the engine Safari uses. Firefox ran Pythia about 20 times
  slower, but only a test build of it was tried, and that build had its optimising
  compiler missing.
- **No memory.** The tank starts from loose words on every load and stops
  while its tab is hidden.
- **No sound yet.**

## Files

| | |
|---|---|
| `tank.html` | the page: drawing, camera, caption, controls |
| `tank_sim.js` | the simulation; runs in the browser and in Node |
| `tank_worker.js` | the language model in the browser |
| `tank.py` | builds the bond scale and word tables; serves the tank or writes it out as a site |
| `web_model.py` | makes the copies of the models that the page runs |
| `score.py`, `bonds.py` | model scoring and text loading |
| `tank_headless.js`, `tank_chases.js` | run the tank without drawing, and count what happens |
| `docs/` | the rules and how they are drawn, and running and hosting the tank, in full |
| `experiments/` | the steps that led here, and the trials behind the tank; see its README |
| `data/` | eight Project Gutenberg texts |
| `cache/` | built on first run; not tracked |

## Sources

The texts are from Project Gutenberg. The page gives the year each was first
published, which is not always the edition the file holds:

| | | Edition used |
|---|---|---|
| *Frankenstein* | Mary Shelley, 1818 | the 1831 revision |
| *Moby-Dick* | Herman Melville, 1851 | |
| *Pride and Prejudice* | Jane Austen, 1813 | |
| *Leaves of Grass* | Walt Whitman, 1855 | the last, of 1891–92 |
| The King James Bible | 1611 | |
| *On the Origin of Species* | Charles Darwin, 1859 | the first |
| *The Book of Household Management* | Isabella Beeton, 1861 | |
| *Tender Buttons* | Gertrude Stein, 1914 | |

To add another, put its file in `data/` and name it in `MORE`, `TITLES` and
`CREDITS` in `bonds.py`. The tank needs 3,000 words from sentences of 10 to 35 words, and plenty
to spare.

Calibration uses *Moby-Dick*, *Pride and Prejudice*, *Leaves of Grass* and the Penn
Treebank sample distributed with NLTK. The models are EleutherAI's Pythia-31m and
Hugging Face's SmolLM2-135M, run in the page by ONNX Runtime Web.

## License

The code is under the MIT license (`LICENSE`). It does not cover what comes from
elsewhere:

- **The texts** in `data/` are Project Gutenberg's files, whole, each with Project
  Gutenberg's own terms inside it.
- **The models** are under Apache 2.0. The public tank serves changed copies of them;
  `MODELS.txt` says what was changed and holds that license.
