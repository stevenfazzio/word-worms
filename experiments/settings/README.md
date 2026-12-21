# What the tank's settings do

The study was made on the tank with hunters and foragers, which is kept as
`experiments/old_tank/tank_sim.js` and which the scripts here still run. Its settings
are not all the tank's now: see `experiments/gold`.

The 82 settings at the top of `tank_sim.js` as it was then, what each one means in seconds,
pixels or odds, and what I (Claude) expect it to do. **The predictions were
written on 19 December 2026, before any run made to test them.** They come from
reading the code and should be marked against the runs, not trusted.

How they turned out is in `results.html`, which opens by itself in a browser. The
tables below are left as they were written. Since then the settings have been split into
14 dials and the rest (`trimming.md` says why), and two are gone: `tumble` and
`emitWant`. `tumbleUp` and `tumbleDown` now have `tumble` multiplied in.

The tank has changed since: on 20 December 2026 its nose was repaired and its worms made half
a step fussier (`smell.md`). Everything here and in `results.html` is about the tank before
that, and the scripts still run that one, from the values in `AS_MEASURED` in `changes.js`.

Meanings are for the tank as it stands: *Frankenstein*, Pythia, the whole worm.

## The tank in one minute

Words are never made or destroyed, so a setting can only change how fast they
move between three places. Averages over minutes 9 to 30 of twelve saved runs:

| Where the 3,018 words are | | What happens each minute | |
|---|---|---|---|
| in 163 worms, 7 words each | 1,149 | worms gained: 12 hatch, 25 split off | +37 |
| in 236 dead strings | 669 | worms lost: 12 starve, 24 are eaten | −36 |
| loose | 1,188 | joints broken: 160 in dead strings, 50 in living worms | |

The other dozen words are eggs or on their way down a throat. A typical worm has
53 energy out of the 60 that counts as full, swims at 64 px a second and has
about three loose words within reach at any moment.

## How to read the tables

**Raised** is what I expect when the setting goes up; lowering it should do the
opposite. The first word is how much I expect it to matter at half or double:

- **strong**: worms change by more than 10%, or kills by more than 25%
- **weak**: too little for two runs to tell from chance (worms under 4%, kills
  under 9%)
- **modest**: in between

Where I expect something else to move, such as length, the row says so.

**Runs** is how I would test it. *With* means moved together with another
setting. *Look* and *pauses* are groups that I expect to do nothing, each moved
as one; a group that does something gets split up. The `bite` and `accept`
thresholds come in pairs: the first row of each moves both together, the second
moves them apart, keeping a typical worm's threshold where it is.

My guess at the settings that matter most: `gain`, `meta0`, `meta1`, `W` and `H`,
`nearR`, `speed`, the two `accept` thresholds together, `fleeBoost` and
`acceptLive`.

## Energy

Living costs energy by the second and by the word. Speed costs nothing.

| Setting | Now | What that means | Raised | Runs |
|---|---|---|---|---|
| `gain` | 14 | One word feeds a 7-word worm for 27 s | **strong**: more and longer worms, few starve | ½, 2× |
| `meta0` | 0.3 | Cost of being alive: 59% of what a 7-word worm spends | **strong**: more starve, fewer worms | ½, 2× |
| `meta1` | 0.03 | Cost per word of body: 41% of the same | **strong**: shorter worms, and somewhat fewer | ½, 2× |
| `e0` | 50 | A hatchling lives 2.5 min without food | **modest**: fewer starve, a few more worms | ½, 2× |
| `eBirth` | 25 | Least a piece starts with when it splits off alive: about a minute for 3 words | **modest**: fewer starve | ½, 2× |
| `eCap` | 110 | Most a worm can store: 3.6 min for 7 words | **weak** raised, **modest** halved, since it then falls below "full" | ½, 2× |
| `eRef` | 60 | What counts as full, which makes a worm picky and strong | duplicate: the same as scaling the other six | no |

## Finding things at close range

| Setting | Now | What that means | Raised | Runs |
|---|---|---|---|---|
| `nearR` | 150 | Reach in px, inside which a worm tells words apart. A chase is dropped at 330 px, 2.2 times this | **strong**: more meals, more worms, more kills | ½, 2× |
| `biteStarve` | −1 | A starving worm goes for words 0.4 times as likely as usual to come next | **modest**, both raised: fewer bites, far fewer spits, somewhat fewer worms | both −1, +1 |
| `biteSated` | 1 | A full worm wants them 2.7 times as likely; a typical worm, 2.2 times | **weak**, gap widened: hunger matters more, fewer starve | gap ½, 1½× |
| `liveBonus` | 1 | A hunter rates living prey 2.7 times higher than dead | **weak**: living heads already score well with hunters | 0, 2 |
| `grazeBonus` | −1 | Any other worm rates living prey 2.7 times lower | **modest**: more chases, few extra kills | −2, 0 |
| `biteR` | 14 | The mouth must come this close, in px, to a head | **modest** halved (more overshooting), **weak** raised | ½, 2× |
| `grabR` | 13 | The same, for grabbing a body | **weak** on kills; more grabs | ½, 2× |
| `chaseMax` | 7 | Gives up after 7 s; the median chase lasts 3 s | **modest** halved, **weak** raised | ½, 2× |
| `chaseAvoid` | 8 | Leaves what it gave up on alone for 8 s | **weak** | ½, 2× |
| `spitAvoid` | 25 | Leaves what it spat out alone for 25 s | **weak** on worms; fewer spits | ½, 2× |

## Tasting and swallowing

The bond scale: a typical real joint scores 2.7, a random graft −2.8.

| Setting | Now | What that means | Raised | Runs |
|---|---|---|---|---|
| `acceptStarve` | 0.05 | The bond a starving worm swallows half the time | **strong**, both raised: fewer meals, more starve, better word order | both −0.7, +0.7 |
| `acceptSated` | 2.35 | The same for a full worm; for a typical one, 2.1 | **modest**, gap widened: fewer starve, worse word order | gap ½, 1½× |
| `acceptSoft` | 0.5 | How blurred that line is: 1 above it, 88% are swallowed | **weak** on worms; worse word order | ½, 2× |
| `acceptLive` | −1.2 | How much lower the bar is for living prey | **strong**: fewer kills, more spits | −2.4, 0 |
| `pull` | 4 | A typical living meal tears any joint under about 3.6; three in ten worm joints are under 3.1 | **modest**: more tails lost, less eaten per kill | 0, ½, 2× |
| `stun` | 0.5 | Grabbed by a body that holds, prey stumbles for half a second | **modest**: more kills, as a hunter closes at only 6 px a second | ½, 2× |
| `swallowT` | 0.22 | 1.5 s to swallow 7 words | **weak** | with `bulgeSpeed`: ½, 2× the time |
| `bulgeSpeed` | 170 | 2 s for a word to travel down 7 words, px a second | **weak** | with `swallowT` |
| `tasteMin` | 0.5 | Holds a meal at least half a second before deciding | **weak** | pauses |
| `digestMin` | 0.3 | Shortest rest after a meal, in seconds | **weak** | pauses |
| `grabCool` | 0.8 | Seconds between one grab and the next | **weak** | pauses |
| `tearPause` | 0.6 | Seconds a hunter is slowed when left holding a tail | **weak** | pauses |
| `tasteTimeout` | 10 | Lets go if the model has not answered in 10 s | nothing: without drawing, answers come at once | no |

## Breaking

A joint's life depends on its bond. At the weak line (−0.06) it is `1 / Nu`
seconds, and it grows 2.7 times for every `T` of bond above that.

| Setting | Now | What that means | Raised | Runs |
|---|---|---|---|---|
| `decayNu` | 0.05 | In a dead string a joint at the weak line lasts 20 s, a typical real one 80 s | **modest** on worms; strong on dead strings, with fewer words in them and more loose | ½, 2× |
| `decayT` | 2 | How much a good bond protects a dead string; lower protects more sharply | **weak** on worms; worse word order | 1, 4, `decayNu` reset to 0.16, 0.020 |
| `stressNu` | 0.005 | In a living worm the same two joints last 200 s and 21 min | **modest** on worms; strong on length, which drops | ½, 2× |
| `stressT` | 1.5 | As `decayT`, for living worms | **weak** on worms; worse word order | 0.75, 3, `stressNu` reset to 0.0060, 0.0023 |
| `stressCap` | 6 | A joint before a capital breaks 6 times as readily, so a swallowed worm gets loose: 3.5 min for a typical joint | **modest**: more worms split off, so more worms | ½, 2× |
| `transSoft` | 1.2 | How limp a weak joint is: one at the weak line passes on 50% of a stroke, a typical real one 91% | **modest**: all worms slower, long ones most | ½, 2× |

The resets keep about as many joints breaking as now, reckoned from the joints
standing in six saved runs, so that only the sharpness changes.

## Being hunted

Hunters leak their wanting into the water, and so does anything lunging at a
living worm. Prey that smells its own head wanted runs.

| Setting | Now | What that means | Raised | Runs |
|---|---|---|---|---|
| `fearThr` | 0.012 | Prey takes fright at this level. A lunge that lasts is smelled from about 320 px; at half the level 430, at double 215 | **modest**: prey flees later, more kills. If prey never flees, **strong** | ½, 2×, never |
| `emitWant` | 1 | How much wanting a searching hunter leaks | duplicate: the same as lowering `fearThr` | no |
| `wantChase` | 2 | Chasing leaks twice as much as searching | nearly a duplicate of `wantLunge`: it differs only for eggs and dead prey | no |
| `wantLunge` | 1.5 | Lunging at the living leaks half as much again | **modest**: earlier flight, fewer kills | ½, 2× |
| `wDiffusion` | 12000 | Wanting spreads about 200 px before it fades | **weak**: smelled from further, but thinner | ½; 2× with `dt` halved |
| `wDecay` | 0.3 | Wanting hangs in the water for about 3 s | **modest**: less warning, more kills | ½, 2× |
| `fleeBoost` | 1.5 | Prey flees at 94% of a hunter's speed | **strong**: fewer kills | 1.2, 1.8 (75%, 113%) |
| `fleeTurn` | 2.5 | Fleeing prey turns at up to 460° a second | **weak** | ½, 2× |
| `fleeTime` | 1.6 | Keeps fleeing 1.6 s after the smell is gone | **modest**: fewer kills, less time feeding | ½, 2× |
| `calm` | 5 | For 5 s after a lunge, ignores wanting, as it may be its own | **weak** | ½, 2× |

`wDiffusion` is as high as the grid can carry. Raised by 5%, the field blows up
within 10 seconds; with `dt` doubled or `cell` halved it does so within 20. The tank
as it stands is stable.

## Smell

Heads and dead strings leak scent; loose words do not. So smell can lead a worm
to dead strings and other worms, but not to most of its food.

| Setting | Now | What that means | Raised | Runs |
|---|---|---|---|---|
| `emitWorm` | 1 | How much scent a head leaks | duplicate: the same as scaling the next one and `cEps`. With no smell at all: **modest**, fewer kills | off, with `emitFrag` |
| `emitFrag` | 0.5 | A dead string leaks half as much | **weak**: a few more dead strings eaten | ½, 2× |
| `cEps` | 0.02 | Below about this level, left and right smell alike | **weak** | ½, 2× |
| `diffusion` | 2200 | Scent spreads about 156 px before it fades | **weak** | ½, 2× |
| `decay` | 0.09 | Scent hangs in the water for about 11 s | **modest**: shorter trails, fewer kills | ½, 2× |
| `noseOff` | 45 | Smells 45 px ahead | **weak** | with `noseAngle`: ½, 2× |
| `noseAngle` | 0.6 | at 34° to either side, so at points 51 px apart | **weak** | with `noseOff` |
| `vane` | 3.5 | Turns to the stronger side at up to 200° a second | **modest**: climbs scent better, more kills | ½, 2× |
| `tumble` | 0.22 | How often a worm turns at random, by 57° to 149° | duplicate: it only ever multiplies the next two | no |
| `tumbleUp` | 3.2 | When the smell gets worse: about every 1.4 s | **weak** | ½, 2× |
| `tumbleDown` | 0.35 | When it does not: about every 13 s | **weak** | ½, 2× |

## Swimming

| Setting | Now | What that means | Raised | Runs |
|---|---|---|---|---|
| `speed` | 70 | Px a second for a perfectly stiff worm; 64 for a typical one, which crosses the tank in 100 s | **strong**: more meals and kills, more worms | ½, 2× |
| `speedMin` | 16 | The same for a perfectly limp one | **weak**: few worms are limp | ½, 2× |
| `chaseBoost` | 1.6 | A hunter chases at about 100 px a second | **modest**: shorter chases, more kills | with `fleeBoost`: ¾, 1¼× |
| `turnMax` | 3.2 | Turns at up to 183° a second, 240 in a chase, 480 close in | **modest** halved (more overshooting), **weak** raised | ½, 2× |
| `wander` | 0.45 | Drifts off course by 26° in a second, 58° in five | **weak** | ½, 2× |
| `digestSpeed` | 0.65 | Speed while a meal goes down, as a share; also slows a worm that flees full | **weak** | pauses (faster is 1) |
| `tasteSpeed` | 0.15 | Speed with something in its mouth | **weak** | pauses |
| `heldSpeed` | 0.3 | Speed while stumbling or left holding a tail. Not, despite the name, while held: a held worm cannot move | **weak** | pauses |
| `sweepAmp` | 0.36 | The head swings 21° to either side | **weak** | look |
| `sweepHz` | 1.1 | about once a second | **weak** | look |
| `limp` | 22 | How much limp parts jitter | **weak** | look |
| `stiffen` | 0.04 | How quickly stiff parts straighten | **weak** | look |

## Life

| Setting | Now | What that means | Raised | Runs |
|---|---|---|---|---|
| `hatchMin` | 2 | An egg hatches after 2 s at the earliest | **weak**: about one egg at a time is waiting | with `hatchMax`: ½, 2× |
| `hatchMax` | 8 | and 8 s at the latest | **weak** | with `hatchMin` |
| `startSpread` | 25 | The first eggs hatch over the first 25 s | nothing after minute 10 | no |
| `maxLen` | 36 | A worm this long stops looking for food | nothing: seen in 1 of 264 minutes | no |
| `span` | 99 | Words a worm judges by: all it has | already measured, against three: better word order, a tenth fewer worms | no |

## Water and the tank itself

| Setting | Now | What that means | Raised | Runs |
|---|---|---|---|---|
| `W` | 6400 | Width. With the height, one word to every 97 by 97 px | **strong**: sparser, so fewer meals, worms and kills | with `H`: area ½, 2× |
| `H` | 4400 | Height | as `W` | with `W` |
| `flow` | 5 | Currents carry dead matter at about 4 px a second | **weak** | ½, 2× |
| `brown` | 5 | Dead matter also jitters, about 40 px in a minute | **weak** | look |
| `gap` | 7 | Px between words | **weak** | look |
| `base` | 17 | Size of the type. The page measures real word widths, and the runs here use those; `tank_headless.js` guesses them from this | not a setting of the tank's life | no |
| `cell` | 40 | Size of a square of water. Also sets how strong a smell is, so not only a matter of precision | not a setting of the tank's life | no |
| `dt` | 1/30 | One step of the simulation, in seconds | nothing, if the arithmetic is sound | ½, as a check |

## What can go already

**Four are duplicates**: `eRef`, `emitWorm`, `tumble` and `emitWant`. Doubling
each with its partners (for `tumble`, halving them) gave the same tank, event for
event, over six minutes with a stand-in for the language model. `wantChase` is
nearly a fifth.

**Pairs that would be clearer as something else**: the `bite` and `accept`
thresholds, each as a level and how much hunger moves it; `chaseBoost` and
`fleeBoost`, as a speed and the prey's share of it; `decayNu` and `decayT`, and the
`stress` pair, as how long a typical joint lasts and how much a good bond helps.

## The runs

114 changes to the tank, two half-hour runs each, and 12 runs of the tank as it
is, mixed in among them: 240 runs. Two runs against twelve show a change of about
4% in worms, 7% in hunters and 9% in kills. With this many comparisons some will
look real by luck, so anything surprising is run again.

Every run writes down, minute by minute, the words moved between worms, dead
strings and loose matter and why, the energy that came in and went out, how worms
spent their time, and the tank's usual counts. The books are checked each minute
against the tank itself. Keeping them does not touch the tank: with a stand-in
model, runs with and without them were the same event for event.

Start two servers, each in a terminal of its own:

```bash
uv run python tank.py --port 8766 --large none
```

```bash
uv run python tank.py --port 8767 --large none
```

Then the batch, which keeps the Mac awake while it runs:

```bash
TANK=http://127.0.0.1:8766,http://127.0.0.1:8767 caffeinate -i node experiments/settings/batch.js
```

While it runs, http://127.0.0.1:8770 shows how much is done, how much is left and
when it should finish. The same in a terminal, running or not:

```bash
node experiments/settings/progress.js
```

Leave `tank_sim.js` and the scripts here alone until it ends, as each run reads them
afresh.

It should take about three hours: in a pilot on an Apple Silicon Mac, six
tanks at a time on two servers took 1.6 s for each minute of a tank's life (one
server took 2.6 s, and eight tanks were no faster than six). A stopped batch
carries on where it left off when the same command is given again. Runs go to
`cache/settings/`, which git ignores.

| File | |
|---|---|
| `changes.js` | the 114 changes; run it to list them |
| `run.js` | one tank, with one change |
| `batch.js` | all of them, several at a time |
| `progress.js` | how far `batch.js` has got |
| `results.js` | marks the predictions against the runs and writes `results.html` from `results.template.html` |
| `widths.json` | how wide the page draws each word of *Frankenstein* |

Changes are named after the setting, with `_low`, `_high` or `_off`. Those that
move several settings have names of their own: `area` (`W`, `H`), `chaseAndFlee`
(`chaseBoost`, `fleeBoost`), `bite` and `accept` (both thresholds), `biteHunger`
and `acceptHunger` (the gap between them), `mealTime` (`swallowT`, `bulgeSpeed`),
`nose`, `hatch`, `look`, `pauses` and `smell`.

Word order is scored afterwards, a few changes to a process:

```bash
PYTHONPATH=. uv run python experiments/coherence/judge.py order default gain_low gain_high --dir cache/settings
```

Then `node experiments/settings/results.js` writes the page. `--list` prints every
change, and `--rounds 2` leaves out the later runs of the changes that were run
again. Those were the ones whose effect on worms, kills or word order was between 2
and 4 standard errors, with `bite_high` and `nearR_high` added because the findings
on word order rest on them.

Limits to keep in mind:

- One setting at a time does not show how settings combine.
- A setting that does nothing here may still change how the tank looks.
- It is one book and one model. The strongest settings need checking on others.
- The model's answers come at once here. In the page a worm can wait for them.
- While timing the batch I saw ten-minute runs of three changes (`gain_high`,
  `area_low`, `speed_high`). The predictions were already written, and stand as
  they were.
