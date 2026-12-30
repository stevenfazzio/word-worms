# Which settings a visitor could turn, and how far

For a few dials on the page that change the tank while it runs. `../settings` halved and doubled 72
settings, one at a time, on the tank as it was on 19 December 2026. This asks other
things, of the tank as it is now: how far a setting can go before the tank breaks or stops
answering, whether the tank comes back when the dial is turned back, and how many
questions each setting puts to the language model. (*Frankenstein*, Pythia, no opening.)

## The runs

`plan.js` has them all; 104 tanks.

- **Curves.** Eight settings at five levels each, from the start of a tank to minute 25, two tanks
  each, read from minute 10 on. Eight tanks as usual beside them.
- **There and back.** Each setting's two ends once: as usual to minute 10, at the end to
  minute 20, as usual again to minute 35.

Minutes are the tank's own. On the page at 1× they go by twice as fast.

| Setting | Usual | Levels | What it is |
|---|---|---|---|
| `pickiness` | 0 | −3, −2, −1, 1, 2 | added to all four `bite` and `accept` thresholds: what a worm goes for, and what it swallows |
| `gain` | 21 | 2.5, 5, 10, 42, 84 | energy in a word |
| `stressNu` | 0.005 | 0, 0.001, 0.015, 0.05, 0.15 | how readily living worms break |
| `sight` | 150 | 40, 75, 250, 400, 600 | px |
| `looseLife` | 660 | 30, 90, 240, 2000, never | seconds a loose word or dead string lasts |
| `decayNu` | 0.05 | 0.0025, 0.0125, 0.2, 0.8, 3 | how readily dead strings break |
| `pull` | 4 | 0, 2, 8, 16, 32 | how strong a joint a grab can tear |
| `acceptLive` | −1.2 | −6, −3, 0, 1.5, 6 | how much harder living prey goes down than dead |

## How they will be read

**Written on 30 December 2026, before any of these runs had finished.** One-tank tries of five of
the settings (all but the last three), made earlier that day, were known.

- **A level breaks the tank** if, on average over minutes 10 to 25, there are under 50 worms, or
  worms average under 2.5 words, or loose words are under 10% or over 85% of the tank, or the model is
  asked more than three times as much as usual. Or if, turned back, the tank is not itself again over
  minutes 30 to 35: worms alive, length or the share of loose words outside the range of the usual
  tanks by more than a tenth.
- **The range to offer** is the widest run of levels round the usual one with none that breaks the tank.
- **A dial earns its place** if something the page's graphs show moves by a quarter or
  more somewhere in that range: worms alive, their length, the share of words in worms, in dead strings or
  loose, or worms born, eaten or starved a minute.
- **Two dials are one** if they move those eight things in nearly the same pattern (a correlation
  over 0.95 between their effects, either way round). Then the one that is easier to say in words stays.

## What came out

Read on 30 December 2026, by the rules above. All 104 tanks ran to the end. Figures are averages over
minutes 10 to 25; rates are by the tank's own minute, so double them for the page at 1×.

The usual tank, over eight: 174 worms of 6.8 words; 40% of the words in worms, 16% in dead strings, 44%
loose; 16 worms eaten and 15 starved a minute.

| Setting | Range, each alone | From the low end to the high | Questions to the model, at most |
|---|---|---|---|
| `pickiness` | −2 to 1 | words in a worm 8.9 → 4.3; eaten 44 → 10; loose words 24% → 63% | 2.9 × usual |
| `gain` | 2.5 to 84 | worms 116 → 200; starved 39 → 8 | 1.3 × |
| `stressNu` | 0 to 0.15 | worms 149 → 259; words in a worm 7.0 → 4.0; eaten 7 → 72 | 1.4 × |
| `sight` | 40 to 600 | words in a worm 5.3 → 8.6; eaten 8 → 19; starved 24 → 11 | 1.2 × |
| `decayNu` | 0.0025 to 3 | worms 122 → 223; dead strings 32% → 1% of the words | 1.4 × |
| `acceptLive` | −6 to 6 | eaten 22 → 0.5; starved 13 → 24 | 1.0 × |

- **What broke.** Two levels of forty, both of `pickiness`. At −3 the model is asked 4.5 times as much as
  usual. At 2 worms average 2.0 words and 80% of the tank is loose. The next level in, −2, is only just
  inside: 2.9 times the questions, and one of its two tanks was over three.
- **What does not earn a place.** `pull`: from 0 to 32 nothing moves by a quarter.
- **Two that are one.** `looseLife` at 30 seconds and `decayNu` at 3 do the same thing (correlation 1.00):
  few dead strings, more worms. `decayNu` stays. It is the easier to say (how fast the dead fall apart) and
  goes further: worms 122 to 223, against 160 to 215.
- **Where a dial stops answering.** `acceptLive` does nothing more below −3, so −3 to 6 is enough. `sight`
  moves the number of worms little, 192 to 165.
- **Coming back.** All sixteen tanks came back, also from the two levels that break the tank. Worms and their
  length took three and a half minutes at most. The mix of dead strings and loose words was slower: up to five
  and a half minutes for loose words and seven and a half for dead strings.
- **Were the tanks settled?** From minutes 10–15 to 20–25 no level's worms moved by more than 8%, nor their
  length by more than 10%.

What this does not say:

- Two tanks to a level, and one to each there-and-back.
- One dial at a time, and one book. The next part is about both, and moves the low end of `pickiness` in to −1.
- One model.
- Word order was not scored. The runs keep their worms (`snaps`), so it can be.
- `stepMs` was measured with ten tanks sharing the computer, and says nothing about speed on a page.

## Dials together, and a second book

`more.js` has these runs: 87 tanks of 20 minutes, read from minute 10 on. The ends are those of the ranges above
(−3 to 6 for `acceptLive`).

- **Pairs.** Every two of the six dials at every pair of their ends: 60 tanks, one each.
- **All six at an end at once.** Eight ways of the sixty-four, balanced so that every dial is at each end four
  times. And the two I expected to be the worst: where the model should be asked the most, and where the fewest
  worms should be left. Those two are also turned back, as above.
- **A second book.** Each of the twelve ends, and three tanks as usual, on *Leaves of Grass*, which holds the
  fewest worms of the three books we test on.

**Rules, written on 30 December 2026 before any of these had started:**

- A tank breaks by the limits above, each book against its own usual tanks. But several dials together may ask
  the model up to four times as much as usual: the page slows itself when the model falls behind, and
  Steven is content with that.
- If a pair breaks, the dial that is in the more broken pairs has that end moved in to the next level of the
  first round, and those pairs are run again there, until none breaks.
- If one end breaks on the second book, it is moved in the same way.
- All six at an end is only reported, and does not narrow a range, as long as the tank comes back.

### What came out

Read on 30 December 2026. The first 87 tanks, then 13 more with one end moved in.

- **Pairs.** One of sixty broke: `pickiness` at −2 with `stressNu` at 0.15, which asked the model 5.9 times as
  much as usual. Two more with `pickiness` at −2 (with `gain` at 2.5, and with `decayNu` at 3) were just inside the limit
  of four. In no pair did the worms run out (62 at the fewest), shrink too far (3.1 words) or run out of loose words (18%).
- ***Leaves of Grass*.** Eleven of the twelve ends held. `pickiness` at −2 asked 3.2 times as much as usual by itself.
- **So `pickiness` goes no lower than −1.** Both dials of the broken pair were in one broken pair each; the second
  book settles which to move. At −1 worms are of 8.3 words, against 8.9 at −2 and 6.8 as usual, so most of the length is kept.
  Run again there: with `stressNu` at 0.15, 3.3 and 3.2 times as much; with `gain` at 2.5, 2.6; with `decayNu` at 3, 2.2; on
  *Leaves of Grass*, 1.7 and 1.7. No pair breaks.
- **All six at an end** can make a strange tank, and with −1 in place four of the ten still break a limit. Three
  ask 4.8 to 6.2 times as much as usual, the three that have `pickiness` at −1, `stressNu` at 0.15 and `decayNu` at 3
  together. In the fourth, worms average 2.2 words.
- **All four that were turned back came back** within ten minutes, that last one among them.
- **Does the page keep up?** Run flat out in a browser on Steven's Mac, with another tank open beside it, page and
  model together got through 5.1 seconds of the usual tank in a second, 2.4 to 2.7 of the heaviest pair (`pickiness` −1,
  `stressNu` 0.15) and 1.75 of the heaviest of all six. At 1× it takes 2. So on that machine any pair
  runs at full speed, and the worst that can be asked for slows down a little. One measurement each, without drawing. Phones
  were not tried.

The ranges on the page:

| Setting | Low end | Usual | High end |
|---|---|---|---|
| `pickiness` | −1 | 0 | 1 |
| `gain` | 2.5 | 21 | 84 |
| `stressNu` | 0 | 0.005 | 0.15 |
| `sight` | 40 | 150 | 600 |
| `decayNu` | 0.0025 | 0.05 | 3 |
| `acceptLive` | 6 | −1.2 | −3 |

## Run it

Two servers, each in a terminal of its own:

```bash
uv run python tank.py --port 8791 --large none
```

```bash
uv run python tank.py --port 8792 --large none
```

Then the batch. The same command carries on from where a stopped one was. While it runs
http://127.0.0.1:8770 shows how far it has got.

```bash
TANK=http://127.0.0.1:8791,http://127.0.0.1:8792 caffeinate -i node experiments/dials/batch.js
```

```bash
node experiments/dials/results.js
```

The second round takes a third server, `--port 8793 --text leaves_of_grass`:

```bash
TANK=http://127.0.0.1:8791,http://127.0.0.1:8792 TANK_leaves_of_grass=http://127.0.0.1:8793 caffeinate -i node experiments/dials/batch.js --study more --jobs 8
```

```bash
node experiments/dials/results_more.js
```
