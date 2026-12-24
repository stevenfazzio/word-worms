# The language model

How joints are scored, which models were tried, and how much of itself a worm judges by.
The [README](../README.md) has the short version.

The model runs in `tank_worker.js`, on a thread of its own, and answers two kinds of
question, in batches. No worm's question stops the others: one that has bitten something
holds it in its mouth until the answer arrives.

- **crave**: given a worm's words, how much more than usual the model
  expects each word of the text to come next. The worm steers by this.
- **taste**: the bond between a worm's words and a meal's first words.

**The bond.** For the words to the left of a joint, as many as the worm has there,
and up to three to its right,

```
bond(L, R) = log P(R | L) − log P(R) − edge[len L, len R]
```

`P(R)` is how likely the right-hand words are in general: an average over 12
reference contexts (mid-phrase, after a soft pause, after a full stop),
weighted by how often each occurs in real text. `edge` brings every joint to one
scale, that of three words on each side: it removes the penalty a joint would
otherwise pay just for sitting near the end of a short string, and the lift it
would get from a long left side (see *The window*). On that scale, for Pythia, a
real joint inside a sentence has a median of 2.70, a random graft −2.83, and the
line between weak and strong sits halfway, at −0.06. One sentence following another
scores about 2 to 2.4, so a sentence boundary is a little weaker than an ordinary
joint without being a weak one.

**Rarity.** The bond credits a rare word with its rarity: one that is barely
plausible still scores well if it is seldom seen anywhere. With exact probabilities
that is as it should be, and a small model overdoes it. A trial gave a word only a
share of the credit, fitted to each model: an ending is taken from real text, the
word that follows it is hidden among 19 others met as often as text has them, and
the share is where the word the bond picks is as common, on average, as the word
that was really there. That is 0.90 for Pythia and 0.91 for SmolLM2, and on text it
finds the true word a little more often (37.8% of the time against 36.5%, on
Pythia). In the tank it did not pay. Worms were made of somewhat commoner words, in
an order no better or worse, and on Pythia there was less hunting: over five
half-hour runs of *Frankenstein*, minutes 9 to 30, 15 hunters at any moment against
18, 44 chases a minute against 59 and 20 kills a minute against 24. The gap narrowed
over the second half of an hour, and on SmolLM2 none showed in three runs. So all of
the rarity counts.

**The models.** The tank was first built on Qwen2.5-0.5B, whose browser file would be
about 1 GB. Pythia-31m is a 61 MB download and runs on one CPU thread in any browser. It
tells real joints from random grafts less well (AUC 0.885 against 0.924), and its tanks
make more joins that another model would call weak, but the population behaves much the
same.

`?model=large` in the address runs SmolLM2-135M instead, which judges as well as Qwen
did (AUC 0.922) and has words and a bond scale of its own. It is a 269 MB download and
needs the graphics chip, through WebGPU. The page goes back to Pythia if the browser has
no WebGPU, or if the chip cannot hold the model or takes over 0.4 s to score 32 short
strings. SmolLM2 was the public tank's default for a short while, until it proved far too
slow to load for someone else.

**The window.** A worm wants and tastes by the whole of itself, and a joint is judged
by all of the worm's words before it and three after. The tank first went by three
words on each side, and `span` goes back to that: `?span=0` in the address,
`'{"span": 0}'` for the scripts in
[running.md](../docs/running.md). More of what came before lifts every bond and
craving (a real joint with ten words before it scores about two higher on Pythia's
scale), so what a longer left side adds on average is measured, for up to sixteen
words, and taken off again, as `edge` does for short ones.

What the whole worm buys is how a worm's later words fit. A larger model
(Qwen2.5-0.5B) reads each worm and then the same words shuffled; the difference, per
word, is what their order adds. For *Frankenstein*'s own sentences that is 4.0. In its
tank it is 2.6 on Pythia, against 2.3 with three words, and 3.1 on SmolLM2, against
2.8. With three words the figure falls along a worm, on Pythia from 3.1 over words two
to four to 1.6 from the ninth on: worms lose the thread. With the whole worm it is
nearly level, 2.7 and then 2.4 (on SmolLM2, 3.0 or more throughout), from a lower
start. The seven other books gain as much, between 0.2 and 0.4 each, in one half-hour
run each way.

What it costs is a sparser tank. Worms eat less (on Pythia about a fifth fewer meals
a minute) and more of them starve, two to four more a minute. Book by book there are
3 to 9% fewer worms. Kills hold on *Frankenstein* (25 a minute against 23 over three
half-hour runs each way, a gap that two runs of the same tank can also show) and on
*Leaves of Grass*, and are 6 to 19% fewer on the other six books, where *Tender
Buttons* also loses a third of its hunters. On SmolLM2 there are a sixth fewer worms
and a sixth fewer kills. Pythia has about a quarter more to do: 0.27 s of the model's
time for each second of the tank, against 0.22 s, on one CPU thread of an Apple Silicon
Mac. That is nothing at normal speed and shows at 4× (see *Speed* in
[running.md](../docs/running.md)). It has not been timed on a phone.

All of that was measured before worms were made half a step fussier about what they go
for, on 20 December 2026 (the `bite` settings). That raised the figure for order on
Pythia from 2.66 to 2.79, for 7% fewer worms. [The trial](settings/smell.md). Another half
step on 23 December, with a new nose and richer food, added 0.19 over the eight books and
cost no worms. [That trial](smell/README.md).

The intro film is a recording made with three words, and plays that way, with the less
fussy worms and the weaker nose of its day, and with hunters and foragers: it runs the
tank as it was then, kept as `experiments/old_tank/tank_sim.js`. An earlier
trial of five words on both sides, without the correction, had about 30% fewer worms
and joins that read no better.
