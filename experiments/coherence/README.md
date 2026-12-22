# What makes the tank coherent, and how long strings last

Measurements of the tank as it stood in December 2026 (*Frankenstein*, whole
worm), made to find out whether coherent strings outlast others and whether
they could be made to. Nothing here changed the tank.

**In short.** Most of the tank's coherence comes from what worms choose to
swallow, and a smaller part from weak joints breaking first. Coherent strings do
last longer: 1.6 to 1.8 times as long, top fifth against bottom, where the
tank's own score makes a difference of 3 to 4 times.
Paying worms for meals that fit did not help. A better model makes a more
coherent tank by choosing better, not by keeping coherent strings longer.

Coherence is judged by a model that takes no part in the tank, Qwen2.5-0.5B.
*Fit* is how much likelier a word is after its string so far than after as many
random words, in natural log units. *Order adds* is the measure in `../language_model.md`:
a worm's score less that of its own words shuffled. Every figure is the mean of
three one-hour tanks (seeds 4, 5 and 6), from minute 11 on unless it says
otherwise.

## Where coherence comes from

| fit | Pythia | SmolLM2 |
|---|---|---|
| a random word after a worm | -1.5 | -1.7 |
| what worms bite | 2.3 | 2.8 |
| what they swallow | 2.7 | 3.2 |
| what is standing in the tank | 3.2 | 3.6 |
| the book's own sentences | 4.1 | 4.1 |

The last step up, from swallowed to standing, is the work of joints breaking.
Each way of breaking is counted by how many joints it takes and how far they
fall below the rest. These are direct effects: nothing was switched off.

| on Pythia | joints a minute | share of the work |
|---|---|---|
| dead strings decaying | 159 | 50% |
| living worms snapping by themselves | 50 | 31% |
| worms torn while hunted or eaten | 23 | 18% |

Weak joints also make a worm slower, but that hardly matters: at the same length
the most coherent third swim about 5% faster than the least.

## How long strings last

Every run of words in any string, followed until one of its own joints breaks.
Its worm being torn elsewhere, eaten or starved ends nothing. Median minutes
left, from the lowest fifth to the highest, with two judges averaged (the second
is Gemma 2 2B):

| | by coherence, Pythia | by coherence, SmolLM2 | by the tank's own bond, Pythia |
|---|---|---|---|
| 2 words | 3.6 to 7.2 | 3.5 to 7.6 | 2.0 to 11.0 |
| 4 words | 1.6 to 2.9 | 1.6 to 2.7 | 1.0 to 4.3 |
| 8 words | 0.8 to 1.4 | 0.9 to 1.3 | 0.6 to 1.8 |

Length matters most, because every joint is another chance to break.

The two judges agree with each other only about 0.5, joint by joint, so one
judge alone makes the link look weaker than it is. With Qwen by itself the
two-word row for Pythia reads 3.8 to 6.6.

## What was tried

**Meals that pay by how well they fit: no gain.** Each swallowed word paid in
proportion to its bond, with the average word paying as before. A third group
was paid equally uneven amounts at random.

| Pythia | as it is | random amounts | by fit |
|---|---|---|---|
| order adds, minutes 31-60 | 2.70 | 2.71 | 2.73 |
| worms | 162 | 161 | 152 |
| starved a minute | 12.7 | 12.5 | 15.1 |
| kills a minute | 24.8 | 23.9 | 22.5 |

The rule did bite: a worm whose meal fitted badly starved within two minutes 33%
of the time, against 16%. But coherence belongs to joints and hardly at all to
worms. Only 2% of the spread in fit lies between one worm and another, so
starving a worm throws out its good joints with its bad ones. Any rule that
rewards or punishes whole worms should meet the same problem.

**A better model: a more coherent tank, but no longer lives for what is
coherent.** With SmolLM2, order adds 3.12 over minutes 31-60 against 2.70. The
whole gain is there by the time a word is swallowed, and the lifespans above are
the same within the spread between runs. The tank is also quieter: 138 worms
against 163, 5.6 words long against 7.1, with 13 kills a minute against 24.

**Not tried:** breaking that depends more steeply on the bond (lower `decayT`
and `stressT`, with `decayNu` and `stressNu` reset so that as many joints break).

## Running it

Start `tank.py` in one terminal (`--model HuggingFaceTB/SmolLM2-135M` for the
larger model), then, from the repo root:

`run_tank.js` runs the tank without turnover. Everything here follows a word by its
place in the tank, and turnover puts a new word in a lost word's place; to score a tank
with turnover for word order, make the run with `experiments/steering/trial.js`.

```bash
node experiments/coherence/run_tank.js pythia 4        # group, seed; an hour by default
node experiments/coherence/run_tank.js paid 4 60 fit   # the same, meals paying by fit
PYTHONPATH=. uv run python experiments/coherence/judge.py fit pythia
PYTHONPATH=. uv run python experiments/coherence/judge.py order pythia paid
PYTHONPATH=. uv run python experiments/coherence/judge.py fit pythia --judge gemma --standing
uv run python experiments/coherence/mechanisms.py pythia paid
uv run python experiments/coherence/lifespans.py pythia --judges qwen gemma
PYTHONPATH=. uv run python experiments/coherence/judge.py book pythia
```

Runs and scores go to `cache/coherence/`, which git ignores; they were not kept.
On an Apple Silicon Mac, three one-hour tanks side by side took 7 to 10 minutes
on Pythia and 29 on SmolLM2. A judge takes one to three minutes a run, after
about 5 (Qwen) or 10 (Gemma) the first time to learn what each word scores by
chance. The same seed does not give the same tank twice, so compare groups of
runs, not single ones.
