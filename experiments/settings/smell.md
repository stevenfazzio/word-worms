# Smell, repaired, and fussier worms

20 December 2026. The runs in `results.html` showed that the tank did as well without smell as
with it. Smell is there for finding things, so this is what was wrong with it, what was changed,
and what the change did. Unless it says otherwise, everything was measured on *Frankenstein* with
Pythia.

This nose was replaced on 23 December, and the `bite` dials went up another half step: see
[`../smell`](../smell/README.md).

## What was wrong

A searching worm steers toward whichever side smells better. Its nose pointed at the nearest
thing it wanted 46 to 51% of the time, which is a coin toss.

- **Nearly everything smelled bad.** To a forager the average word smells of something it does
  not want, so no water in the tank smelled good, and wanted food pushed it away too.
- **Scent did not carry.** It faded over 156 px, and within 150 px a worm can tell words apart
  without it.
- **Worms turned about when a smell faded.** That cost them ground: a searching worm got 277 to
  318 px from where it was in ten seconds, against 425 with no smell at all.

## What was changed

| Setting | Was | Is | |
|---|---|---|---|
| `relScent` | (0) | 1 | Scent counts against the tank's average word, so water smells good of what stands out |
| `diffusion` | 2200 | 8800 | Scent carries twice as far, 313 px |
| `vane` | 3.5 | 10.5 | A firmer turn toward the better side |
| `tumbleUp` | 0.704 | 0.077 | A worm no longer turns about more often when the smell fades |
| `biteStarve`, `biteSated` | −1, 1 | −0.5, 1.5 | Half a step fussier about what it goes for |

The last row is not about smell. A better nose does nothing for word order, because it only
steers a worm toward things: the language model still decides what it goes for and what it
swallows. Fussier worms do raise word order, and cost worms. The better nose pays for part of that.

## What it did

Half-hour tanks, minutes 9 to 30, each against the tank as it was (28 runs):

| | Nose repaired | and half a step fussier: **the tank now** | and a full step |
|---|---|---|---|
| Runs | 5 | 9 | 6 |
| Word order (was 2.66) | +0.01 | **+0.13** | +0.29 |
| Worms | 0% | **−7%** | −14% |
| Length | +4% | **0%** | −10% |
| Hunters at any moment | −4% | **−12%** | −21% |
| Hunts begun | +16% | **−5%** | −27% |
| Kills | +12% | **+2%** | −12% |
| Starving | −17% | **+5%** | +24% |
| Meals spat out | +22% | **−32%** | −63% |
| Loose words adrift | −3% | **+13%** | +31% |

With fussiness as it was, the repaired nose against no smell at all, in ten minutes of one
worm's searching: a hunter came on 50 living prey against 43, and a forager on 7.9 dead strings
against 5.9. (As it was before: 38 and 5.5.) The hunters' lead over no smell is the less certain
of the two.

In the tank now, the nose points at the nearest wanted thing about 55 to 60% of the time. Where
the water smells best to a hunter, there is something it would take within reach 76% of the time,
against 21% anywhere; for a forager, 15% against 3%.

On SmolLM2 one half-hour run with everything changed scored 3.23 for word order, against 3.10
before, with about a tenth fewer worms, as many kills and no more starving.

## The other seven books

The tank before against the tank now, one half-hour run each way (*Mrs Beeton* four), Pythia:

| | Word order | Worms | Hunters | Kills a minute |
|---|---|---|---|---|
| *Moby-Dick* | 2.47 → 2.56 | 149 → 131 | 26 → 24 | 28 → 25 |
| *Pride and Prejudice* | 2.88 → 2.94 | 141 → 131 | 22 → 18 | 23 → 26 |
| *Leaves of Grass* | 2.39 → 2.52 | 196 → 186 | 29 → 24 | 34 → 30 |
| King James Bible | 2.34 → 2.43 | 174 → 162 | 27 → 24 | 31 → 33 |
| *Origin of Species* | 2.71 → 2.93 | 108 → 101 | 16 → 12 | 12 → 13 |
| *Mrs Beeton* | 2.42 → 2.48 | 95 → 82 | 17 → 14 | 14 → 12 |
| *Tender Buttons* | 2.60 → 2.77 | 102 → 91 | 12 → 10 | 9 → 12 |

On average word order is up 0.12, worms down 9%, hunters down 16% and kills the same. *Mrs Beeton*
gets the worst of it: 13% fewer worms over four runs each way, and a gain in word order too small
to tell from chance. A single run each way can be 4% out on worms and 0.1 on word order.

## What was tried and left out

- **A worm that does not smell itself.** It leaks its scent just where its nose is, and on paper
  that drowns the rest. A version that kept track of its own scent and took it away gave the same
  tank on everything measured (11 runs against 9), so it is not here.
- **Scent for loose words.** No gain in two runs, and it hid the dead strings.

## What to know

- The opening film was recorded with the old values and is played with them (`AS_RECORDED` in
  `experiments/intro/scene.js`). With the new ones it goes off course.
- The scripts here still run the tank as it was (`AS_MEASURED` in `changes.js`), so that new runs
  can stand beside the old.
- With the old values put back, the simulation is the one before, event for event.
