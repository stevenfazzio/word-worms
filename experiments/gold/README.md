# Gold in place of hunters and foragers

20 December 2026. Until then every worm was a hunter or a forager, and the rules came with a
list of exceptions for each. This is what replaced them, why, and how the tank compares. Unless
it says otherwise, everything was measured on *Frankenstein* with Pythia.

## In short

A worm's **gold** is how likely the model thinks its next word is to begin with a capital, and
every living head does. Four rules do what the two kinds of worm and their exceptions did:

1. A worm smells of its first word, and swims toward what smells like its next word.
2. Its gold colours it, and it leaks its gold into the water while it searches or chases.
3. A worm flees water that is golder than itself.
4. A worm going for a living one is all gold, and fades back over 3 seconds.

One exception stays: living prey goes down more easily than dead (`acceptLive`).

Gone: the hunter flag, the six scent families in the simulation, `liveBonus`, `grazeBonus`,
`wantChase`, `wantLunge`, `calm`, and the fearless worms that came with them. New: `fearOwn` and
`goldFade`. The water holds one channel of gold in place of eight of wanting.

On half-hour tanks of *Frankenstein* the tank is much as it was: as many worms, as long, as many
chases and kills, the same word order. On the seven other books and on SmolLM2, worms and word order
hold too. What changes is that pale worms spend more of their time fleeing, up to twice as much,
and where hunting was busiest (the King James Bible, SmolLM2) there are a fifth to a quarter fewer
kills.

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
way.

| | Old rules | Rules 1 to 3 | and `acceptLive` | **Gold (all four)** |
|---|---|---|---|---|
| Runs | 6 | 6 | 4 | **6** |
| Worms | 154 | 145 | 146 | **152** |
| Length | 7.0 | 7.1 | 7.0 | **6.9** |
| Chases of living worms a minute | 56 | 65 | 55 | **55** |
| Chase, mean | 3.5 s | 2.5 s | 2.7 s | **3.5 s** |
| Kills a minute | 24.7 | 22.9 | 25.4 | **25.1** |
| Living prey spat out a minute | 14 | 25 | 13 | **12** |
| Starved a minute | 13.1 | 12.5 | 12.5 | **13.1** |
| Time spent fleeing, worms under 10% gold | 6.0% | 7.2% | 8.8% | **11.3%** |
| Word order (Qwen) | 2.78 | 2.81 | 2.80 | **2.79** |

Over the runs of a column the standard deviation is 1 to 5 worms, 0.1 in length, 1 to 2 kills a
minute and 0.03 to 0.06 in word order.

Fear was tuned on two 19-minute tanks a setting: `fearThr` from 0.008 to 0.011 gives about 20% more
kills and 6% fewer worms.

The other books and SmolLM2, two half-hour tanks each way (SmolLM2 three), seeds 11 and up:

| | Worms | Kills a minute | Chases a minute | Living prey spat out | Fleeing, under 10% gold | Word order |
|---|---|---|---|---|---|---|
| *Moby-Dick* | 136 → 137 | 30.1 → 27.9 | 75 → 62 | 20.5 → 13.8 | 8% → 15% | 2.60 → 2.59 |
| *Pride and Prejudice* | 130 → 131 | 27.1 → 25.0 | 62 → 53 | 16.0 → 11.9 | 7% → 14% | 2.94 → 2.91 |
| *Leaves of Grass* | 178 → 183 | 30.6 → 32.4 | 71 → 67 | 18.8 → 12.9 | 6% → 16% | 2.50 → 2.45 |
| King James Bible | 161 → 156 | 34.6 → 27.8 | 76 → 54 | 19.0 → 9.2 | 7% → 15% | 2.43 → 2.40 |
| *Origin of Species* | 100 → 99 | 13.0 → 13.1 | 32 → 32 | 8.5 → 8.0 | 5% → 9% | 2.91 → 2.91 |
| *Mrs Beeton* | 85 → 81 | 12.1 → 12.2 | 30 → 26 | 8.4 → 5.4 | 5% → 8% | 2.45 → 2.56 |
| *Tender Buttons* | 90 → 88 | 9.1 → 9.8 | 25 → 25 | 7.3 → 6.5 | 4% → 6% | 2.61 → 2.65 |
| SmolLM2, *Frankenstein* | 127 → 129 | 14.8 → 10.7 | 34 → 24 | 10.1 → 5.5 | 3% → 9% | 3.25 → 3.20 |

- **Worms and word order hold on every book.** No book loses more than 5% of its worms, and word
  order moves by no more than two runs of the same tank can (about 0.1).
- **Fleeing goes up everywhere**, most on the books with the most hunting, where pale worms now
  spend about 15% of their time running from gold against 6 to 8%. Fear was tuned on
  *Frankenstein*, and a tank with more gold in its water frightens its worms more.
- **Kills fall where hunting was busiest**: by a fifth on the King James Bible and by more than a
  quarter on SmolLM2, by 7 to 8% on *Moby-Dick* and *Pride and Prejudice*. On the quieter books they
  hold. Fewer living worms are spat out everywhere.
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

```bash
PYTHONPATH=.:experiments/coherence uv run python experiments/coherence/judge.py order old gold --dir cache/gold
```

`trial.js` takes a name, `old` or `new`, a seed, minutes, and settings to override as JSON. Runs go
to `cache/gold/`, which git ignores; the runs above are there on the machine they were made on.
