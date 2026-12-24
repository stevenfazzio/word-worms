# A nose that smells only what a worm wants, and pickier worms

22 and 23 December 2026. The tank was meant to have two senses, smell and taste, and needed sight as
well because smell did so little. This is why it did little, the nose it has now, and what was tried
on the way. The tank as it was is still there: `?tank=before` on the page, `BEFORE` in `tank_sim.js`.

## In short

- **Smell was not crowded out by sight.** A searching worm has nothing in sight about 90% of the
  time. It was a poor guide: an unwanted word's scent cancelled a wanted one's.
- **The new nose.** Words are sorted into 16 kinds, each with a scent of its own. Scents only add
  up, and a worm smells only the kinds it likes. It turns by how much stronger one side smells than
  the other, however faint both are.
- **Pickier worms, richer food.** Worms go only for words half a step better than they did, and a
  word feeds them half as much again (Steven's idea). This is most of the gain in word order.
- **What it comes to.** Word order is up by 0.19, on every book. As many worms live, and fewer
  starve. There are 12% fewer kills and a fifth fewer chases: a more coherent tank, and a calmer one.
- **Smell is still a helper to sight.** Shortening sight made it matter more, and cost food.

## The tank now, on every text

Two one-hour tanks of each text each way, from minute 20. Kills and starved are a minute. Word order
is what the order of a worm's words adds, as Qwen judges it; two like tanks differ by about 0.04.

| | Worms | Words a worm | Kills | Starved | Word order |
|---|---|---|---|---|---|
| *Frankenstein* | 149 → 149 | 7.2 → 7.0 | 27.1 → 24.9 | 12.2 → 9.6 | 2.86 → 3.05 |
| *Moby-Dick* | 137 → 136 | 6.8 → 6.5 | 27.3 → 22.8 | 10.6 → 9.8 | 2.64 → 2.88 |
| *Pride and Prejudice* | 140 → 132 | 7.3 → 7.4 | 33.0 → 29.7 | 11.0 → 8.2 | 3.00 → 3.12 |
| *Leaves of Grass* | 188 → 192 | 6.6 → 6.3 | 40.8 → 34.8 | 15.8 → 15.0 | 2.49 → 2.73 |
| King James Bible | 162 → 166 | 7.0 → 6.9 | 34.5 → 29.0 | 14.4 → 13.7 | 2.48 → 2.63 |
| *Origin of Species* | 100 → 104 | 7.4 → 7.1 | 14.1 → 13.8 | 9.5 → 8.5 | 2.89 → 3.10 |
| *Mrs Beeton* | 99 → 93 | 6.8 → 6.6 | 16.1 → 13.6 | 8.9 → 7.6 | 2.60 → 2.72 |
| *Tender Buttons* | 94 → 98 | 7.2 → 6.8 | 9.4 → 8.3 | 8.7 → 7.4 | 2.69 → 2.89 |
| *Frankenstein*, SmolLM2 | 137 → 139 | 5.6 → 5.4 | 11.8 → 11.3 | 19.4 → 17.1 | 3.25 → 3.42 |

Over the eight books on Pythia, three ways of having the new nose, against the tank before:

| | Sight 100 px, turning hard | Sight 150 px, turning half as hard | and pickier, with richer food: **the tank now** |
|---|---|---|---|
| Settings | `sight` 100, `vane` 42 | `vane` 20 | `vane` 20, `bite` dials +0.5, `gain` 21 |
| Word order | +0.01 | +0.05 | **+0.19** |
| Worms | +2% | 0% | **0%** |
| Words a worm | +1% | +6% | **−3%** |
| Kills | −10% | +4% | **−12%** |
| Chases | −9% | +8% | **−21%** |
| Starved | +16% | −8% | **−13%** |
| Dead strings eaten | +27% | +21% | **−17%** |
| Time the least carnivorous flee | 11.6 → 15.6% | 11.6 → 13.3% | **11.6 → 12.6%** |

- **The nose** points the least surely at loose words, as it did: 55% of the time, against 64% for
  a living head and 63% for a dead string (before: 51, 60 and 56). A coin toss is 50%.
- **Title-like worms**, with three capitals in a row, may be commoner on *Pride and Prejudice* and
  *Mrs Beeton*, by about 4 points in a hundred each; over the eight books it is 1.2.
- **With an opening** it holds up. Two half-hour tanks each way, *Frankenstein*: word order goes from
  2.62 to 2.75 with "Every night I dream of" and from 2.76 to 2.92 with "Dear mother, I am sorry that",
  with as many worms (135 → 138 and 142 → 144) and fewer kills (20.8 → 18.5 and 23.4 → 18.3).
- **On the page** it held 60 frames a second at normal speed, on an Apple Silicon Mac. One reading, just
  after the tank had been run ahead without drawing, was 3 a second; it did not come back in nine more,
  and why was not found.
- **Not tried:** phones; how much smell is worth on books other than *Frankenstein*.

## How picky, and how rich

*Frankenstein*, the new nose at half strength, sight 150 px, three half-hour tanks each, minutes 9 to 30.

| Goes for | A word feeds | Worms | Words a worm | Kills | Starved | Word order |
|---|---|---|---|---|---|---|
| as before | 14 | 143 | 7.7 | 26.3 | 11.2 | 2.96 |
| half a step better | 14 | 137 | 6.9 | 25.0 | 13.4 | 3.01 |
| **half a step better** | **21** | 149 | 6.9 | 24.8 | 10.8 | 3.10 |
| a whole step | 14 | 136 | 5.7 | 19.9 | 18.2 | 3.16 |
| a whole step | 21 | 143 | 5.9 | 19.8 | 14.7 | 3.14 |
| a whole step, the nose no pickier | 21 | 145 | 6.0 | 20.5 | 13.6 | 3.12 |

- **Richer food pays for the half step.** Beyond that worms get shorter and hunting falls away, for
  next to nothing in word order. The gain is there at every length of worm, so it is not that
  shorter worms score better.
- **The nose has its own bar for what is wanted** (`kindsBar`). In every row but the first and the
  last it went up with the bite dials. It made no difference, so in the tank it stays at 1.2.
- **Pickier worms do not lean on smell much more.** Without food scent there are 8% fewer kills as
  picky as before, 10% at half a step with rich food and 23% at a whole one; and 22%, 16% and 10%
  more starve. In all three scent is worth 0.07 to 0.10 of word order.

## Why pale worms crowd, and what did not stop it

With the new nose at full strength, worms under 10% carnivorous gather, and flee more. The hunters are
no nearer; there is more predator scent where they gather. It comes of answering to scent however
faint. *Frankenstein*, sight 150 px, three 20-minute tanks each, from minute 5.

| | Others within 150 px | Time fleeing |
|---|---|---|
| The tank before | 0.58 | 10.8% |
| The new nose, `vane` 42 | 0.85 | 15.2% |
| What a worm spat out smells a quarter as much to it for 25 s, or not at all | 0.86, 0.86 | 15.2%, 15.6% |
| A worm does not smell itself | 0.85 | 16.8% |
| Nose blindness, by the strength of the scent it is used to | 0.68 | 12.9% |
| a nose simply that weak, 46% | 0.74 | 13.0% |
| Nose blindness, by the share of the scent it is used to | 0.48 | 9.2% |
| a nose simply that weak, 15% | 0.51 | 10.1% |
| 64 kinds in place of 16 | 0.71 | 14.9% |

The tanks with taste aversion, and those of worms that do not smell themselves, were run beside others
of the new nose that had 0.89 and 15.2%.

- **It is lures.** About four fifths of what a pale worm smells is from strings it would not go for,
  most of it loose words of a kind it likes. What it has refused is 2%, and itself 2 to 3%.
- **Taste aversion for the nose** (Steven's side thread) does as it should: ten seconds on, a worm is
  within 150 px of a dead string it spat out 24% of the time and not 33%. It crowds all the same.
- **Nose blindness** (the same), where a worm stops noticing what it has been smelling, works by
  weakening the nose. There is scent everywhere, so worms grow used to it as much alone as in a
  crowd. Next to a nose simply that weak it breaks up the longest stays a little, and no more.
- **Turning half as hard** does nearly as much with no new rule, and cost no food in three half-hour
  tanks: 27.7 kills and 10.6 starved a minute, against 29.3 and 11.0. Hence `vane` 20.
- **64 kinds** fed worms as well as anything did (29.4 and 10.3), but a step takes 3.9 ms against 1.8.

## The first trial, of sight as well

What follows was written on 22 December about the nose with sight at 100 px and `vane` 42, on worms and
food as they were. "As it is" there is the tank before.

### How the tanks compare

Half-hour tanks, minutes 9 to 30. Kills and starved are a minute.

| Sight | Nose | Tanks | Worms | Length | Kills | Starved | Word order |
|---|---|---|---|---|---|---|---|
| **150** | **as it is** | 3 | 147 | 7.2 | 27.9 | 11.8 | 2.84 |
| 150 | no food scent | 3 | 148 | 7.1 | 24.9 | 12.5 | 2.83 |
| 150 | 16 kinds | 3 | 147 | 7.5 | 26.3 | 12.0 | 2.89 |
| 100 | as it is | 3 | 156 | 6.7 | 19.6 | 15.9 | 2.72 |
| 100 | no food scent | 3 | 154 | 6.2 | 16.4 | 18.9 | 2.75 |
| 100 | 16 kinds | 6 | 151 | 7.0 | 23.2 | 14.4 | 2.85 |
| **100** | **16 kinds, however faint: the option then** | 3 | 150 | 7.3 | 26.8 | 12.6 | 2.89 |
| 100 | the same, turning half as hard | 3 | 152 | 7.3 | 22.2 | 14.1 | 2.88 |
| 75 | as it is | 3 | 159 | 6.2 | 16.5 | 19.8 | 2.68 |
| 75 | no food scent | 3 | 162 | 5.6 | 12.2 | 23.1 | 2.66 |
| 75 | 16 kinds | 3 | 155 | 6.5 | 19.7 | 17.4 | 2.81 |

- **Three tanks are few.** Kills in one tank can be 3 a minute from the next: the option's three
  had 28.5, 23.3 and 28.6. Starving is steadier.
- **"However faint"** is `cEps` at 0.0002 in place of 0.02. With 16 kinds and the old value, worms
  under 10% carnivorous smelled so little that smell turned them a third as hard as it does in the
  tank as it is. Letting them answer to the contrast gave 12% less starving, 15% more meals of dead
  strings (28.7 a minute against 24.9) and probably more kills.
- **It costs calm.** Worms under 10% carnivorous flee 16% of the time, against 11%. Why is above.
- **Speed** on the page is level: 240 s of tank took 61 s against 60, before `cEps` was changed. The
  simulation's own step is dearer, 1.76 ms against 1.38.

The kinds come from sorting words by the scent the tank already gave them, which rests on what the
model expects after what. Nobody told it about grammar, but they are nearly parts of speech: names;
pronouns; "were will are should can shall"; "of which is"; "and from or".

### Why the nose was poor

`scents.js` lets other scents spread in the same water, with no worm acting on them, and asks
whether each is stronger on the side of the nearest thing within 600 px that the worm would go for.
A coin toss is 50%.

| | Living, near, most carnivorous | Living, far, most | Living, near, 10 to 50% | Living, far, 10 to 50% | Anything, near, under 10% | Anything, far, under 10% |
|---|---|---|---|---|---|---|
| As it is | 64% | 56% | 65% | 53% | 54% | 50% |
| Perfect, but unwanted words push away | 60% | 49% | 61% | 50% | 48% | 47% |
| Perfect, and only wanted words smell | 83% | 79% | 88% | 80% | 84% | 84% |
| 16 kinds | 67% | 56% | 73% | 59% | 63% | 57% |
| 64 kinds | 65% | 56% | 73% | 60% | 68% | 62% |

Near is within 300 px, and most carnivorous is over half. So even a scent as exact as the model's own
judgement does no better than the old one while unwanted words push away. Most of the gap from 16 kinds
to perfect is still there, and why was not worked out. More kinds help only the least carnivorous.

Worms steered by the perfect nose, at 150 px of sight, had 31.3 kills a minute and 8.7 starved, and
were 8.9 words long, but there were 10% fewer of them. That is about the most smell could do. It cannot be built: every string
would need a scent of its own for every worm.

### What did not work

| Tried | What happened |
|---|---|
| A scent that clings, so that worms leave trails | Pointed at living prey 51% of the time against 61%. Worms acting on it did no better than with the scent as it is |
| Scent from wounds, where a worm is killed or torn | Points nowhere: 45 to 56% |
| A far-reaching scent of "something alive" | No better than the scent as it is (66% against 64%) |
| Today's nose, turning four times as hard | No gain, so it was the scent and not the steering |

The trails and wounds were tried because scent can be of more than one sort: weak and far, or strong
and near. That idea fits best as the two senses the tank now has. What is called sight could as well
be a strong scent that says exactly which word is near, and the 16 kinds a faint one that says only
what kind of word is far off.

### Two other questions

`worms.js` watches the tank as it is. Three tanks, minutes 9 to 30.

**Does a carnivorous worm do badly because its prey runs?** No. Of about 15,000 chases in twelve
earlier tanks, prey took flight from worms over 90% carnivorous 81% of the time, and 46% of those
worms' chases ended in a kill, as did those of worms at 50 to 90%. Prey that had fled was killed at
least as often as prey that had not. For each worm, a minute:

| Carnivory | Share of worms | Kills | Loose words | Words swallowed | Starved |
|---|---|---|---|---|---|
| under 10% | 73% | 0.01 | 1.25 | 1.8 | 0.080 |
| 10 to 50% | 18% | 0.48 | 0.93 | 4.0 | 0.054 |
| 50 to 90% | 4% | 0.91 | 0.39 | 6.0 | 0.089 |
| over 90% | 5% | 1.08 | 0.05 | 7.3 | 0.155 |

The most carnivorous swallow four times as many words as the least and starve twice as often. If they
were ever to be given an advantage, what they lack is staying power, not stealth.

**Does coherence matter through speed?** Hardly. A limp worm is slower, but half of all worms swim at 60 to
68 px a second, and speed follows length (r about −0.6) because limpness adds up along the body.
Speed does tell once prey flees: chasers slower than their prey caught it 46% of the time, and those
a quarter faster 80%. But a tank where limpness cost more had the same worms, kills and starving.

## Running it

With `tank.py` running:

```bash
node experiments/steering/trial.js mine now 54 30
```

runs one tank as it is now, into `cache/steering/`, and

```bash
node experiments/steering/trial.js kinds before 54 30 '{"kinds": 16, "sight": 100, "vane": 42, "cEps": 0.0002}'
```

the first trial's. `before` is the tank as it was, with whatever settings are given laid over it; with
`'{"sight": 100, "scent": 0}'` it has none of the food scent. The scripts in this folder all start from
the tank as it was, so the new nose at full strength is
`'{"kinds": 16, "vane": 42, "cEps": 0.0002}'` to them.

| | |
|---|---|
| `books.py` | the table of every text; `--half` and `--picky` for the second and third ways |
| `fright.js` | how much pale worms flee, and what they were doing |
| `aversion.js` | taste aversion that reaches the nose, worms that cannot smell themselves, and whether worms linger by what they spat out |
| `crowd.js` | nose blindness, how long worms stay in a crowd, and whose scent they smell there |
| `scents.js`, `worms.js`, `variants.js` | the first trial's |

```bash
node experiments/smell/scents.js 61
```

```bash
node experiments/smell/worms.js 41
```

Each takes a seed and writes to `cache/smell/`; with `table` in place of the seed it puts together every
tank so far. `variants.js` lays the perfect nose and the limper worms over the tank, and says how.

These scripts were tidied after the trial. Short runs of them agree with the figures here, which came
from the versions before. For 64 kinds, give `scents.js` the number after the minutes:
`scents.js 61 14 64`.
