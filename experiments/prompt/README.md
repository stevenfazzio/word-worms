# Text in front of every worm

A trial of 22 December 2026, Steven's idea: the reader types some text, and the model reads
it before each worm's own words, for cravings, tastes and bonds alike. No worm holds it.
All on *Frankenstein* with Pythia; the tank's own code is untouched.

| | |
|---|---|
| `shift.py` | no tank: how far a prompt moves what worms want, by worm length |
| `serve.py`, `run.js`, `lane.sh` | a model server that takes a prompt, one tank, several in a row |
| `topic.py` | how much of what worms are made of is their prompt's kind of word |
| `read.py` | whether another model (SmolLM2) can tell which prompt a tank had |
| `show.py` | some worms, drawn at random |

A server grows to 3 GB if its graphics memory is not handed back. Run two at most.

## What it did

One 16-minute tank each, counted from minute 8, so only the large differences mean anything.

| opening | supply tilt | worms | hunters | kills a minute |
|---|---|---|---|---|
| none (two tanks) | | 149-155 | 13 | 23-27 |
| Every night I dream of | 0 | 131 | 5.3 | 25 |
| | 0.5 | 130 | 2.7 | 21 |
| | 1 | 126 | 1.3 | 14 |
| My advice to you is to never | 0 | 113 | 11.4 | 21 |
| | 0.5 | 109 | 9.3 | 17 |
| | 1 | 106 | 4.8 | 16 |
| She opened the door and | 1 | 108 | 0.1 | 9 |

These are tanks as the page builds them: being a head belongs to each word in the tank.
They were run while no word could have more than 12% of the heads (see below).
Before that it belonged to the kind of word, and "the" or "to" led 58 to 85% of worms.
Fewer worms count as hunters because most of the "the"s in the water are not alive, so
wanting "the" is seldom wanting a worm. The page's answers match the server's to 0.01.

## Which openings work, and the limit on heads

23 December 2026. `seeds.py` asks, for each of 40 openings in `seeds.json` and without a
tank, how much of what the model expects next is a word the tank could hold. Unfinished
sentences: 47 to 87%. `George Washington: "` and `She said, "`: 1% and 0%, because after an
open quote the model wants a word with no space before it, and every word of the tank is
encoded with one. So the page now asks the model both ways, and where it expects more of the
tank's words without the space, a worm's first word is read without it. That makes those 69%
and 81%, and `He was a good man (` and `She stopped—` 77% and 85%; no ordinary sentence and
no closed quote sets it off, on either model. One 16-minute tank each, `George Washington: "`
with the space and without: 129 and 137 worms, 19.5 and 20.8 kills a minute. The difference
is in what leads them: before, "acting", "very", "put", "with"; after, "I", "But", "The".

`<sarcasm>"` 16%, `<sarcasm>` 19%, `Stop!` 29%: line breaks and punctuation are likelier.
SmolLM2 does the same. A longer opening keeps its hold further down a worm.

`variety.py` compares tanks with no word allowed more than 12% of the heads and with no
limit (Pythia, *Frankenstein*, one 16-minute tank each). How often two worms start alike:

| opening | limit | same first word | first two | first three | likeness of meaning | fit to the opening |
|---|---|---|---|---|---|---|
| The bloodhound found | 12% | 7.7% | 2.0% | 0.22% | 0.343 | +0.36 |
| | none | 32.0% | 10.4% | 0.29% | 0.352 | +0.53 |
| Dear mother, I am sorry that | 12% | 7.6% | 0.5% | 0.25% | 0.398 | +2.08 |
| | none | 15.5% | 1.0% | 0.28% | 0.393 | +2.18 |
| The bloodhound found the | 12% | 1.8% | 0.4% | 0.33% | 0.360 | +1.03 |

By the third word the limit has bought next to nothing. The limit was removed the same day.
