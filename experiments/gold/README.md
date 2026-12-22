# Gold in place of hunters and foragers

20 December 2026. Until then every worm was a hunter or a forager, and the rules came with a
list of exceptions for each. This is what replaced them, why, and how the tank compares. Unless
it says otherwise, everything was measured on *Frankenstein* with Pythia.

## In short

A worm's **gold** is how likely the model thinks its next word is to begin with a capital, and
every living head does. Four rules do what the two kinds of worm and their exceptions did:

1. A worm smells of its first word, and swims toward what smells like its next word.
2. Its gold colours it, and it leaks its gold into the water while it searches or chases.
3. A worm flees water twice as gold as the tank's average, and a gold worm only water golder still.
4. A worm going for a living one is all gold, and fades back over 3 seconds.

One exception stays: living prey goes down more easily than dead (`acceptLive`).

Gone: the hunter flag, the six scent families in the simulation, `liveBonus`, `grazeBonus`,
`wantChase`, `wantLunge`, `calm`, the fixed level of fear (`fearThr`), and the fearless worms that
came with them. New: `fearAvg`, `fearOwn` and `goldFade`. The water holds one channel of gold in
place of eight of wanting.

On half-hour tanks of *Frankenstein* the tank is much as it was: as many worms, as long, as many
chases and kills, the same word order. On the seven other books and on SmolLM2, word order holds
too. Pale worms spend more of their time fleeing than they did, 10 to 13% of it on every book
against 3 to 8%. SmolLM2's tank has nearly a third fewer chases and kills, and *Leaves of Grass* and
*Moby-Dick* 6 to 8% fewer worms.

## Why

How strongly worms expect a capital, sampled every 10 s in three tanks of the old rules (minutes
9 to 14):

| Chance the next word is a capital | Worms |
|---|---|
| under 10% | 72% |
| 10 to 35% | 16% |
| 35 to 90% | 7% |
| over 90% | 4 to 5% |

- **The line between the two kinds was arbitrary.** A worm was a hunter when capitals outweighed
  each of five groups of lowercase words, which falls at about 35%, with nothing particular there.
- **What was said about hunters was mostly not so.** The README had a hunter be a worm whose
  sentence is finished; only about 40% were. The rest ended like "Newton and" or "Yet if I enter",
  where a name or "I" could come next.

## What did not work

| Tried | What happened |
|---|---|
| Every worm leaks its whole craving as wanting | Cannot work: to most worms a living head is unwanted, and their wanting reads below nothing at a head (−3 to −5), so it would cancel the hunters' |
| Rule 3 as "the golder a worm, the less it cares" | A worm's own gold reads about 0.035 × its gold at its mouth. Worms of 0.2 to 0.7 gold fled themselves all the time, and the tank fell apart into one-word worms |
| No rule 4 | Violet worms made over half of all chases. Leaking little gold, they gave little warning (prey fled 35 to 41%, against 80%) and caught in about a second, and gold worms chased 40% less. Hunting no longer read as hunting |
| Rule 4 with gold snapping back after a chase | A worm whose chase failed was left in its own cloud and fled itself: 31% of the time in the 4 s after, against a 9% background. Fading over 3 s brings that to the background; over 5 or 8 s did no better |
| Without `acceptLive` | Living prey spat out nearly doubled (25 a minute against 14) |

## How the tank compares

Six half-hour tanks each, seeds 11 to 16, minutes 9 to 30. The middle columns are the steps on the
way. All but the last flee a fixed level of gold (`fearThr` 0.008, a little over what twice the average
comes to on *Frankenstein*); see below for why that changed.

| | Old rules | Rules 1 to 3 | and `acceptLive` | All four | **Fear against the average** |
|---|---|---|---|---|---|
| Runs | 6 | 6 | 4 | 6 | **6** |
| Worms | 154 | 145 | 146 | 152 | **149** |
| Length | 7.0 | 7.1 | 7.0 | 6.9 | **7.0** |
| Chases of living worms a minute | 56 | 65 | 55 | 55 | **56** |
| Chase, mean | 3.5 s | 2.5 s | 2.7 s | 3.5 s | **3.5 s** |
| Kills a minute | 24.7 | 22.9 | 25.4 | 25.1 | **25.7** |
| Living prey spat out a minute | 14 | 25 | 13 | 12 | **12** |
| Starved a minute | 13.1 | 12.5 | 12.5 | 13.1 | **12.6** |
| Time spent fleeing, worms under 10% gold | 6.0% | 7.2% | 8.8% | 11.3% | **11.6%** |
| Word order (Qwen) | 2.78 | 2.81 | 2.80 | 2.79 | **2.79** |

Over the runs of a column the standard deviation is 1 to 5 worms, 0.1 in length, 1 to 2 kills a
minute and 0.03 to 0.06 in word order.

## Fear against the tank's average

21 December 2026. With a fixed level of fear, tuned on *Frankenstein*, a book with more hunting had
more gold in its water and frightened its worms more: pale worms fled 15 to 16% of the time on the
four busiest books, and the King James Bible lost a fifth of its kills. The average gold in the water
runs from 0.0020 (*Tender Buttons*) to 0.0059 (*Leaves of Grass*), and *Frankenstein*'s fixed level
was 2.3 times its own. Now a worm flees water twice the tank's average, whatever the book. In the
first minutes, when the water is golder than it will be later, worms flee less than they did.

Two other ways were tried, two tanks a book each: 2.33 times the average (exactly where
*Frankenstein* had been) left the tank too little afraid, with 6% fewer worms on *Frankenstein*,
and a fixed margin over the average (0.0046) kept worms best but busy books still fled 12 to 14% of
the time, and it keeps a number that means nothing outside the code.

The other books and SmolLM2, old rules → a fixed level → twice the average. Two half-hour tanks each
(SmolLM2's first two columns three), seeds 11 and up; *Frankenstein* from the table above:

| | Worms | Kills a minute | Chases a minute | Fleeing, under 10% gold | Word order |
|---|---|---|---|---|---|
| *Frankenstein* | 154 → 152 → 149 | 24.7 → 25.1 → 25.7 | 56 → 55 → 56 | 6% → 11% → 12% | 2.78 → 2.79 → 2.79 |
| *Moby-Dick* | 136 → 137 → 129 | 30.1 → 27.9 → 28.2 | 75 → 62 → 65 | 8% → 15% → 13% | 2.60 → 2.59 → 2.61 |
| *Pride and Prejudice* | 130 → 131 → 128 | 27.1 → 25.0 → 27.1 | 62 → 53 → 57 | 7% → 14% → 13% | 2.94 → 2.91 → 3.01 |
| *Leaves of Grass* | 178 → 183 → 168 | 30.6 → 32.4 → 33.4 | 71 → 67 → 67 | 6% → 16% → 11% | 2.50 → 2.45 → 2.46 |
| King James Bible | 161 → 156 → 155 | 34.6 → 27.8 → 33.4 | 76 → 54 → 65 | 7% → 15% → 13% | 2.43 → 2.40 → 2.41 |
| *Origin of Species* | 100 → 99 → 98 | 13.0 → 13.1 → 14.7 | 32 → 32 → 31 | 5% → 9% → 11% | 2.91 → 2.91 → 2.83 |
| *Mrs Beeton* | 85 → 81 → 79 | 12.1 → 12.2 → 10.6 | 30 → 26 → 23 | 5% → 8% → 10% | 2.45 → 2.56 → 2.54 |
| *Tender Buttons* | 90 → 88 → 91 | 9.1 → 9.8 → 8.6 | 25 → 25 → 20 | 4% → 6% → 10% | 2.61 → 2.65 → 2.67 |
| SmolLM2, *Frankenstein* | 127 → 129 → 132 | 14.8 → 10.7 → 10.6 | 34 → 24 → 23 | 3% → 9% → 11% | 3.25 → 3.20 → 3.26 |

- **Fear comes out alike on every book**: pale worms flee 10 to 13% of the time everywhere, against
  6 to 16% with a fixed level. That is still more than under the old rules (3 to 8%).
- **Kills come back where hunting is busiest**: the King James Bible and *Pride and Prejudice* are at
  the old rules' level again. The quieter books flee a little more than with a fixed level, and
  *Mrs Beeton* and *Tender Buttons* lose about one kill a minute.
- **Word order holds** on every book, within what two runs of the same tank differ by (about 0.1).
- **Costs**: *Leaves of Grass* has 8% fewer worms and *Moby-Dick* 6%, in every form of the rule that
  was tried.
- **SmolLM2 is not helped.** Its water has less gold than *Frankenstein*'s. It lost its kills by
  chasing less (34 a minute to 23), not by being afraid, and no form of the rule brings them back.
- A pair of runs can be 4% out on worms and 0.1 on word order, so single rows say less than the
  pattern across them.

## Speed

The simulation's own step is about 18% cheaper (1.21 ms against 1.47), as the water spreads 9
channels in place of 16. That was never what limits the tank: the language model is asked as often
as before (about 230 cravings and 1,050 tastes a minute), with slightly shorter questions.

## What was kept as it was

The tank with hunters and foragers is `experiments/old_tank/tank_sim.js`. The opening film runs it,
as it was recorded on it, and so do the settings study's scripts, so that their runs can be made
again. `tank.py` still builds the scent families for it.

The film's captions were left alone but one: "Worms that feel it flee" is now "Paler worms flee it".

## Running it

With `tank.py` running:

```bash
node experiments/gold/trial.js gold new 11 30
```

```bash
node experiments/gold/trial.js old old 11 30
```

```bash
node experiments/gold/table.js old gold
```

To try another multiple of the average, add `'{"fearAvg": 2.33}'` to the first. `trial.js` also
records the tank's average gold (`goldMean`, in thousandths).

```bash
PYTHONPATH=.:experiments/coherence uv run python experiments/coherence/judge.py order old gold --dir cache/gold
```

`trial.js` takes a name, `old` or `new`, a seed, minutes, and settings to override as JSON. Runs go
to `cache/gold/`, which git ignores; the runs above are there on the machine they were made on.

`new` is the tank as it was when gold was merged (`tank_sim.js` at commit `0044d2d`), which the
script reads out of git, so that these runs can be made again. The tank has changed since: worms
are no longer held to what they chase, and rule 4 is gone, so that a worm going for a living one
keeps its own gold (`goldFade` went with it). [`../steering/trial.js`](../steering/trial.js)
compares the three tanks, and `../steering/README.md` has what came of it.
