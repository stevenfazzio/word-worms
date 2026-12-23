# A nose that smells only what a worm wants

22 December 2026. The tank was meant to have two senses, smell and taste, and needed sight as
well because smell did so little. This is why it did little, a nose that does more, and what was
tried on the way. Everything is *Frankenstein* with Pythia. The nose is in the tank as an option,
off by default: `?smell=kinds` on the page, `KINDS` in `tank_sim.js`.

## In short

- **Smell was not crowded out by sight.** A searching worm has nothing in sight about 90% of the
  time. It was a poor guide: an unwanted word's scent cancelled a wanted one's.
- **The new nose.** Words are sorted into 16 kinds, each with a scent of its own. Scents only add
  up, and a worm smells only the kinds it likes. It turns by how much stronger one side smells than
  the other, however faint both are.
- **Sight is 100 px in place of 150**, so that smell has more to do.
- **The tank is much as it was**, with a third less sight. Take the food scent
  away at that sight, and there are 39% fewer kills and half again as many starving.

## How the tanks compare

Half-hour tanks, minutes 9 to 30. Kills and starved are a minute.

| Sight | Nose | Tanks | Worms | Length | Kills | Starved | Word order |
|---|---|---|---|---|---|---|---|
| **150** | **as it is** | 3 | 147 | 7.2 | 27.9 | 11.8 | 2.84 |
| 150 | no food scent | 3 | 148 | 7.1 | 24.9 | 12.5 | 2.83 |
| 150 | 16 kinds | 3 | 147 | 7.5 | 26.3 | 12.0 | 2.89 |
| 100 | as it is | 3 | 156 | 6.7 | 19.6 | 15.9 | 2.72 |
| 100 | no food scent | 3 | 154 | 6.2 | 16.4 | 18.9 | 2.75 |
| 100 | 16 kinds | 6 | 151 | 7.0 | 23.2 | 14.4 | 2.85 |
| **100** | **16 kinds, however faint: the option** | 3 | 150 | 7.3 | 26.8 | 12.6 | 2.89 |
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
- **It costs calm.** Worms under 10% carnivorous flee 16% of the time, against 11%. Why was not looked
  into; it may be that better noses bring worms together at the same food.
- **Speed** on the page is level: 240 s of tank took 61 s against 60, before `cEps` was changed. The
  simulation's own step is dearer, 1.76 ms against 1.38.

The kinds come from sorting words by the scent the tank already gave them, which rests on what the
model expects after what. Nobody told it about grammar, but they are nearly parts of speech: names;
pronouns; "were will are should can shall"; "of which is"; "and from or".

## Why the nose was poor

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

## What did not work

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

## Two other questions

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

## Before it is the default

- The seven other books, which differ a great deal in how much hunting they have.
- SmolLM2.
- Why the least carnivorous worms flee more.

Until then, anything else that is tuned is tuned on the old nose, and may not hold on this one.

## Running it

With `tank.py` running:

```bash
node experiments/steering/trial.js kinds now 54 30 '{"kinds": 16, "sight": 100, "vane": 42, "cEps": 0.0002}'
```

runs one tank with the option, into `cache/steering/`. Leave the settings out for the tank as it is, and
use `'{"sight": 100, "scent": 0}'` for none of the food scent.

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
