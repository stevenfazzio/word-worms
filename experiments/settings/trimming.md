# Trimming the settings

Proposed on 20 December 2026 from the runs in `results.html`, and made the same day: the
block below is the one at the top of `tank_sim.js`.

## In short

**The 82 settings are split into 14 dials at the top and 66 below a line, and 2 are gone.**
The tank is exactly as it was. What changes is how much there is to keep in your head:
seven jobs, with a dial or two for each, and a note beside each saying what it does.

No more than that was deleted. Most of the settings that did nothing cost nothing to keep,
and taking them out would break the opening film.

## The dials

| Job | Dial | Turned up | Below the line, doing the same job |
|---|---|---|---|
| Food a worm meets | `nearR` | Doubled: 35% more kills, 9% longer worms, better word order (+0.12), no more worms | `speed` |
| Fussiness: what it goes for | `biteStarve`, `biteSated` | Both +1: best gain in word order (+0.21), but 13% fewer worms, 16% shorter | |
| Fussiness: what it swallows | `acceptStarve`, `acceptSated` | Both +0.7: 66% more spitting, 18% fewer kills | `acceptSoft` |
| Cost of living | `gain` | Doubled: 10% more worms, 40% fewer starve | `meta0`, `meta1`, `eCap` |
| How fast dead strings break | `decayNu` | Doubled: 11% more worms, 33% fewer words in dead strings | `decayT` |
| How fast living worms break | `stressNu` | Doubled: 10% more worms, 7% shorter, 34% more kills | `stressT`, `stressCap` |
| How dangerous hunters are | `fearThr` | Doubled: 16% more kills. If prey never flees: 31% more, and 11% fewer worms | `fleeBoost`, `grazeBonus`, `wantLunge`, `wDecay` |
| | `acceptLive` | At 0: 26% fewer kills | |
| How much a grab tears off | `pull` | Doubled: 17% more worms, 19% shorter | |
| The tank itself | `W`, `H`, `span` | Half the area does what twice the reach does. `span` is how many words a worm judges by | |

**Why one dial can stand for a group.** Members of a group leave nearly the same pattern
across the nine things measured. On a scale where 1 is the same pattern and 0 is unrelated,
and turning each whichever way matches:

- `speed` and tank area match `nearR` at 0.99
- `meta0`, `meta1` and `eCap` match `gain` at 0.93 to 0.96
- `decayT` matches `decayNu` at 0.99
- `stressT` and `stressCap` match `stressNu` at 0.96 and 0.87
- `acceptSoft` matches `accept` at 0.91
- the four under `fearThr` are the loosest, at 0.75 to 0.93

Fussiness and hunters get two dials each because their two do different things.

## What goes below the line

- **12 that do a dial's job**, listed in the table.
- **49 that barely matter or do nothing I could see.** Four of these were never tried
  (`wantChase`, `tasteTimeout`, `startSpread`, `maxLen`).
- **5 to leave alone**, because the arithmetic rests on them: `dt`, `cell`, `wDiffusion`,
  `eRef` and `base`. Raise `wDiffusion` by 5% and the water blows up.

They keep their names and can still be overridden, so the scripts here and
`tank_headless.js` go on working.

## What was deleted

`tumble` and `emitWant`. Each only multiplies other settings, so it adds nothing of its own.
`tumbleUp` and `tumbleDown` now say what they mean: turns a second, 0.704 and 0.077.

Two other duplicates stay. `eRef` is the unit the other energies are in, and `emitWorm` is
the switch for smell.

## How it looks

```js
  // Dials: one for each thing that shapes the tank. The notes are what turning one up did to
  // a tank that usually has 163 worms of 7 words and 24 kills a minute (experiments/settings).
  const DIALS = {
    nearR: 150,                            // food a worm meets, px of reach: doubled, longer worms, +35% kills, better word order
    biteStarve: -1.0, biteSated: 1.0,      // what it goes for, hungry and full: both +1, best gain in word order, -13% worms, 16% shorter
    acceptStarve: 0.05, acceptSated: 2.35, // what it agrees to swallow, hungry and full: both +0.7, +66% spits, -18% kills
    gain: 14,                              // energy in a word: doubled, +10% worms, -40% starved
    decayNu: 0.05,                         // how fast dead strings break: doubled, +11% worms, -33% words in dead strings
    stressNu: 0.005,                       // how fast living worms break: doubled, +10% worms, 7% shorter, +34% kills
    fearThr: 0.012,                        // how late prey takes fright: doubled, +16% kills; if never, +31% and -11% worms
    acceptLive: -1.2,                      // how much easier living prey goes down: at 0, -26% kills
    pull: 4.0,                             // what a grab tears off: doubled, +17% worms, 19% shorter
    W: 6400, H: 4400,                      // the tank, px: half the area does what twice the reach does
    span: 99,                              // words a worm judges by: 99 all of it, 0 only the three the bond scale was set by
  };

  // Everything else, with no reason to touch it.
  const FIXED = {
    // these do a dial's job
    speed: 70,                                                        // nearR
    acceptSoft: 0.5,                                                  // accept
    meta0: 0.3, meta1: 0.03, eCap: 110,                               // gain
    decayT: 2.0,                                                      // decayNu: rate = nu * exp(-(bond - theta) / T) per second
    stressT: 1.5, stressCap: 6,                                       // stressNu; a joint before a capital breaks stressCap times as readily
    fleeBoost: 1.5, grazeBonus: -1.0, wantLunge: 1.5, wDecay: 0.3,    // fearThr

    // these barely matter, or not at all: halved or doubled, the tank is much the same
    speedMin: 16, chaseBoost: 1.6, turnMax: 3.2, wander: 0.45,        // swimming
    sweepAmp: 0.36, sweepHz: 1.1, limp: 22, stiffen: 0.04,
    heldSpeed: 0.3, tasteSpeed: 0.15, digestSpeed: 0.65,
    transSoft: 1.2,                                                   // how sharply a joint's stiffness follows its bond
    diffusion: 2200, decay: 0.09, emitWorm: 1.0, emitFrag: 0.5,       // smell
    noseOff: 45, noseAngle: 0.6, vane: 3.5, cEps: 0.02, tumbleUp: 0.704, tumbleDown: 0.077,
    wantChase: 2, fleeTurn: 2.5, fleeTime: 1.6, calm: 5,              // being hunted
    biteR: 14, grabR: 13, chaseMax: 7, chaseAvoid: 8, spitAvoid: 25, liveBonus: 1.0,   // close range
    tasteMin: 0.5, tasteTimeout: 10, swallowT: 0.22, bulgeSpeed: 170, digestMin: 0.3,  // mouth and gut
    stun: 0.5, grabCool: 0.8, tearPause: 0.6,
    e0: 50, eBirth: 25, hatchMin: 2, hatchMax: 8, startSpread: 25, maxLen: 36,         // life
    brown: 5, flow: 5, gap: 7,                                        // water, and px between words

    // leave these alone: the arithmetic rests on them
    dt: 1 / 30, cell: 40, wDiffusion: 12000,   // wanting spreads as fast as this step and grid can carry: 5% more and the water blows up
    eRef: 60,                                  // the energy that counts as full: the unit the other energies are in
    base: 17,                                  // font px; the page supplies measured word widths
  };
  const DEFAULTS = Object.assign({}, DIALS, FIXED);
```

## Checked

Against the simulation as it was before, with a stand-in for the language
model, ten eight-minute tanks came out the same event for event: two seeds as it is, the old
three-word window, and seven with settings changed. So did the opening film.

## Why not delete more

- **The film.** It is the simulation itself, played again with saved answers from the model. I
  tried four changes to settings that otherwise do nothing (`liveBonus`, `flow`, `chaseAvoid`,
  `tearPause`). Each sent the film off course within 13 seconds, and its star got at most
  one of its four meals. Removing any mechanism means recording the film again, or pinning the old behaviour
  for it.
- **The runs do not show what is safe to remove.** They show that halving or doubling a setting
  does nothing, not that the tank can do without it. Of the quiet ones, only `liveBonus` was
  tried at nothing at all.
- **Counts are not looks.** `sweepAmp` or `limp` may do nothing to the numbers and still be why
  a worm looks like a worm.

## One thing to talk over: smell does very little

Eleven settings serve smell. With smell off altogether, in two runs:

| | Without smell |
|---|---|
| Worms | +1% (could be chance) |
| Hunts begun | −1% (could be chance) |
| Kills | −2% (could be chance) |
| Words eaten from dead strings | **+14%** |
| Loose words eaten | **+7%** |
| Worms starving | **−13%** |

The bold ones are clear of chance. Two runs would miss a change in hunts or kills under about 15%.

So I see no sign that hunters need it, and worms eat better without it. My guess is that a worm
turns about whenever the smell gets worse, and so covers less fresh water: halving `tumbleUp`
also left fewer loose words. I have not tested that.

This is not a reason to remove smell. It is part of what the piece is about, and the page draws
it. But it may not be doing what you think it does. One cause is in the design: loose words have
no scent, and about three meals in four are a loose word. Whether smell should matter
more is your call, and a separate piece of work.

## How far to trust this

It rests on one book, one model, half-hour tanks, and one setting moved at a time. If another
book sorts the settings differently, only the order of a list has to change.

It also makes the next step smaller. Curves and pairs would be needed for nine dials, not for
25 settings.
