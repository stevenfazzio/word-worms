# Experiments

What is kept here is what a claim or a decision rests on, written up beside it. For anything
else, `tank_headless.js` and `tank_chases.js` can be asked afresh ([how](../docs/running.md)).

## What to test on

*Frankenstein*, *Leaves of Grass* and *Tender Buttons*, two half-hour tanks each, with no
opening. The first is ordinary prose and the one to set others beside. The second is verse, with the
lowest word order of the texts tried. The third has the smallest vocabulary, the
shortest worms and the most hunting. What holds for all three should hold for most books.

If the change could matter to a tank with an opening, add one tank of each text with each of these:

- "The door opened.": crowded and calm, with about a third of the hunting.
- "Ingredients: two eggs and a cup of": half the worms or fewer, and the lowest word order.

The figures for all of these as of 28 December 2026 are at the end of `sources/README.md`. Tanks run before one word
in ten led (27 December 2026) are not comparable with them.

## Earlier steps

The scripts that led to the tank, in the order they were written. They are
kept as a record. Each one ran at the time; since then they have only been
moved here and had their paths updated, and only `soup_report.py` and
`aquarium.py` have been rerun from this folder.

Run them from the repo root so they can find `score.py` and `bonds.py`:

```bash
PYTHONPATH=. uv run python experiments/soup_report.py smoke
```

Pages they generate go to `experiments/out/`, which git ignores. Their inputs
are in `cache/`, which git also ignores, so on a fresh clone each step has to
be rerun from the one before it.

| Step | Files | What it showed |
|---|---|---|
| 1. Does coherence work as a bond? | `../score.py`, `report.py` | Weak bonds fall where a reader pauses: AUC 0.70–0.76 against punctuation, using three words each side. They follow syntax only weakly. The first and last bond of any string score low just for being at an end, which needs correcting. |
| 2. Splice test | `splice.py` | A real joint beats a random graft about 88% of the time. The first estimate of how likely a fragment is in general let rare fragments bond to anything; averaging over reference contexts fixed it. |
| 3. Word soup | `soup.py`, `soup_report.py`, `soup_compare.py` | A text torn into words and left to reassemble, with no space in it. Heat alone froze weak grafts in place as the soup cooled. Letting a string bite another at a weak joint fixed that: mean bond in the cold phase rose from 1.23 to 2.67, about the strength of a real joint on that scale. Words from one text read a little better than words sampled by frequency, within run-to-run noise. |
| 4. Aquarium | `aquarium.py`, `aquarium_template.html`, `colors.py` | A recorded soup run replayed as swimming chains, with colour from word embeddings and sound. The events were real but the swimming was staged, which is why it was replaced. |
| 5. First tank | `tank_v1/` | The first live, spatial simulation: scent fields, tug of war, starvation, hatching. Worms mostly grazed on loose words rather than hunting each other, which the current tank set out to change. |

`coherence/` came after the tank rather than before it: measurements of what
makes its strings coherent and how long they last. It has its own README, and so
do `settings/` (what each setting does), `intro/` (the film the page used to open on) and `gold/`
(how gold replaced hunters and foragers). `old_tank/` is the tank as it was before
gold, which the film and the settings study still run. `steering/trial.js` runs the
tank with and without the hold that used to keep a worm on what it chased, with and
without the gold a chasing worm used to take on, with scent as it was, louder by
length, or none, with words leaving the tank and others coming from the book, and with
a starved worm's capital leaving at once, as that turnover was first kept;
`steering/README.md` has what came of each. `smell/` is why worms' noses were poor
guides, the one they have now, and why worms are pickier and food richer than they were.
What is in the other folders was measured before that, on the tank that `?tank=before`
opens or on earlier ones. Scripts there that load `tank_sim.js` run the tank as it is
now unless given `BEFORE`'s settings, so they will not give the old figures again by
themselves. `prompt/` is what an opening does to a tank, and which openings work.
`language_model.md` is how joints are scored and which models were tried. `reading/`
asks readers, Steven and Claude, whether the tank's joints and worms hang together, and
how far the scores agree with them. `sources/` is what the text and the opening do to a
tank, why one word in ten leads whatever the text, and three texts that were tried.

The bond scale changed between steps, so numbers from different rows are not
comparable with each other or with the current tank's.

The first tank is a snapshot that serves its own page:

```bash
PYTHONPATH=.:experiments uv run python experiments/tank_v1/tank.py
```

It has not been started since it was moved here.

![A still from the aquarium](aquarium_still.jpg)
