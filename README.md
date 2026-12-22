# word-worms

An artificial-life tank whose creatures are strings of words. Each worm is a
run of text held together by how strongly a small language model expects each
word to follow the ones before it. Worms swim, smell, hunt, eat and starve;
they break where the language is least coherent. You watch; nothing is played.

**Watch it: <https://stevenfazzio.com/word-worms/>** (a 61 MB download the first
time)

![A still from the tank](docs/tank_still.jpg)

The subject is natural language and artificial life. The words have to come from
somewhere, and the title at top left offers a choice of eight books, but the piece
is not about any of them.

## Run it

```bash
uv sync
```

```bash
uv run python tank.py
```

Then open <http://127.0.0.1:8765>.

- The first start downloads two models (`EleutherAI/pythia-31m` and
  `HuggingFaceTB/SmolLM2-135M`) and the Penn Treebank sample from NLTK, measures their
  bond scales, builds the tank's word tables and makes the copies of the models
  that the page runs. With the models already downloaded, that took about four
  minutes. Later starts reuse `cache/`.
- The tank draws on every word of its text (rule 9, below), and the words it does
  not open with are tabled when first asked for: by a page, by a measuring script or by
  `--site`. Pythia took 13 seconds for *Frankenstein* and three minutes for all eight
  texts; SmolLM2 about two minutes for *Frankenstein*, ten for the *King James Bible*
  and half an hour for all eight. A page waits for its words meanwhile.
- It was built and timed on Apple Silicon (PyTorch on MPS). It falls back to
  CPU, which has not been tried.
- `--text` picks the source the page opens on (`frankenstein`, `moby_dick`,
  `pride_prejudice`, `leaves_of_grass`, `king_james`, `origin`, `beeton`,
  `tender_buttons`) and the one the measuring scripts use. All eight are prepared
  either way. `--n-words`, `--seed` and `--port` do what they say.
- `--model` takes another causal language model from Hugging Face, and `--large` the one
  for pages opened with `?model=large` (or `none`). Each gets its own bond scale and
  tables. The page runs a plain Llama-style model, as SmolLM2 is, on the graphics chip,
  and `--large` has to be one. It runs any other kind on one CPU thread, and there size
  matters: a 135M-parameter model manages about a tenth of Pythia-31m's speed.
- The models named in this README are fetched at the exact versions its figures were
  measured on, listed as `PINNED` in `score.py`. Any other is fetched as it stands that
  day.

## Put it on the web

The tank needs no server of its own. This writes a folder that any static web host
can serve:

```bash
uv run python tank.py --site site
```

It is 126 files and 375 MB, nearly all of it the two models. Eighteen of the files,
39 MB, are the words each text's tank does not open with, for each model.

A visitor downloads the smaller model once, 61 MB, the opening film, 1.2 MB, and for
each text they choose about 0.3 MB and then the rest of its words, from 0.3 MB for
*Tender Buttons* to 4.4 MB for *Mrs Beeton* (not with `?turnover=0`, which is the tank
without turnover). The models are cut into pieces of 4 MB. Choosing a book loads the
page again, and a browser keeps only the pieces it has whole, so a visitor who does
that while the
model is still arriving loses one piece rather than all of it.
A piece that fails, or sends nothing for 20 seconds, is asked for up to five times
before the page gives up.
Until the model arrives, eggs hatch and worms swim, but they want nothing and cannot
taste. The page also loads ONNX Runtime Web, the library that runs the model, from
the jsDelivr CDN.

The folder carries `LICENSE.txt` and, because it hands out copies of the two models,
`MODELS.txt`, which holds their license. A site built with another `--model` or `--large`
needs that file rewritten to suit.

A host may let browsers reuse a file for some minutes (GitHub Pages says ten), so after an
update a visitor could hold some old files and some new. The page therefore asks for each
file by build, a short code that changes with the code here, and loads itself again if it
turns out to be the old one.

The public tank is that folder on GitHub Pages, served from the `gh-pages` branch.
To update it, build the folder again and replace the branch with a single commit, so
old copies of the model do not pile up:

```bash
touch site/.nojekyll && export GIT_INDEX_FILE="$(mktemp -u)" && git --work-tree=site add -A -f . && git push --force origin "$(git commit-tree "$(git write-tree)" -m "Publish the tank"):refs/heads/gh-pages"; rm -f "$GIT_INDEX_FILE"; unset GIT_INDEX_FILE
```

## What you are looking at

A first visit opens on a short film, about a minute long, laid over the tank
while the model loads. It follows one worm, which finishes its sentence, turns
hunter, makes a catch and goes back to foraging. **Skip intro** or
`Esc` leaves it, the left and right arrows go from scene to scene, and **Replay
intro**, under the title, brings it back. Once seen out or skipped it does not
play again in that browser; `?intro=1` in the address asks for it and
`?intro=0` goes without it. It ends on the whole tank, and that is how the tank
is first seen, film or no film: from afar, where worms are strokes of colour,
and with no worm picked. Words can be read from closer in.

- **Words as printed.** Each word keeps its capitals and any `, . ; : ! ?` or
  dash that followed it. Quotation marks are dropped.
- **A worm's head is its first word.** The mouth and nose are there, so a worm
  swimming to the right reads upside down.
- **Capitals are alive.** Anything that starts with a capital swims. Lowercase
  strings and loose words are detritus: a string holds together for a while and
  comes apart at its weakest joint first. A lone capital with a pulsing ring is an
  egg.
- **Words come and go.** A loose word fades out after a while, or a dead string all
  at once, and for each word another fades in somewhere else, from anywhere in the
  book. A capital arrives as an egg. A worm that starves lies where it stopped, a dead
  string with its capital still on.
- **Eating.** A worm bites the first word of something, tastes it (the model
  scores the join), and either spits it out or swallows. A swallowed word
  travels down the body as a bulge and is added at the tail. Whole worms are
  swallowed head first, a word at a time.
- **Colour.** There is one: gold, and it shows a worm's carnivory, which is how
  much it wants a capital next: another worm, as every living head is a capital.
  A worm whose sentence is finished is all gold, letters and all. Most worms
  hardly want a capital at all and are blue-violet, with pale letters; a few
  lie between. Carnivory is what a worm's own words want and nothing else, so a
  pale worm stays pale while it chases another. One more than half carnivorous
  is counted as a hunter, and said to be hunting rather than foraging. A followed
  worm's line says how carnivorous it is.
- **What a followed worm senses.** A dotted ring round its mouth is its
  sight: inside it the worm can tell one word from another (smell is another
  sense, and has no ring: see Water). There, the first words it would go for
  light up, and the other loose words dim. For a gold worm those are the
  heads of other worms. Beyond the ring such a word shows only faintly: the worm
  would take it, and does not know it is there. A word it has just refused
  stays in sight, unlit.
- **Joints.** Thick is a strong bond and thin a weak one. On a worm being
  followed, or under the mouse, a joint below the weak line is ember-coloured,
  as is the dot at that place in its sentence at the bottom of the screen; the
  line under the sentence says how many there are.
- **Water.** A gold haze is predator scent: what worms leak while they search,
  each as much as it is carnivorous, so it gathers round the gold ones. A worm
  flees water that smells much more of predators than usual: a pale one doubles
  back and runs, a gold one hardly minds. The haze is drawn against the tank's
  average, so it shows faintly where a pale worm would just take fright. With a
  worm followed there is a violet light as well: how good the water's food scent
  would be to that worm, all over the tank. The worm has
  no such map. It smells only just ahead of its mouth, to left and right, and
  turns to the stronger side, so it climbs whatever light it is in. Every string
  gives off the food scent of its first word, and the longer it is the louder, so
  a loose word gives off the least. To a gold worm the light is mostly round other
  worms, and round its own head: where it is brightest there is something in sight
  that it would go for about half the time. To a violet one it is a hint and no
  more: one time in five, against one in twelve anywhere in the tank.
- **Catching.** A catch at the head is tasted, then swallowed whole or spat
  out. A grab from behind tears the prey's tail off at its weakest joint
  (autotomy), or makes it stumble if nothing gives.

### Controls

| | |
|---|---|
| scroll, pinch, `+` `-` | zoom |
| drag, arrow keys | look around |
| hover over a worm | read it, above the words of any worm being followed |
| click or tap a worm | follow it: it is outlined, its words stay at the bottom, and from afar the camera goes in to where it can be read |
| click or tap anywhere else | stop following |
| `Esc` | stop following |
| `0` | whole tank |
| space | pause |
| `[` `]` | halve or double the speed |
| `T` | hide the glows in the water, or show them again |
| click a count at the bottom | go to the next hunter, or the next of the longest worms |
| click the minimap | jump there |
| click the book's name | start again with words from another |

Choosing a book reloads the page with its name in the address, so
`?text=moby_dick` links straight to that tank.

## How it works

**Two halves, both in the browser.** `tank.html` and `tank_sim.js` run the
simulation, 30 steps a second. `tank_worker.js` runs the language model on a
thread of its own and answers two kinds of question, in batches. No worm's question
stops the others: one that has bitten something holds it in its mouth until the answer
arrives. If the answers fall more than a second of tank time behind, the whole tank
slows down until they catch up. `tank.py` only prepares what the two start from.

- **crave**: given a worm's words, how much more than usual the model
  expects each word of the text to come next. The worm steers by this.
- **taste**: the bond between a worm's words and a meal's first words.

### The language model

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
`'{"span": 0}'` for the scripts below. More of what came before lifts every bond and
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
Mac. That is nothing at normal speed and shows at 4× (see *Rough edges*). It has not
been timed on a phone.

All of that was measured before worms were made half a step fussier about what they go
for, on 20 December 2026 (the `bite` settings). That raised the figure for order on
Pythia from 2.66 to 2.79, for 7% fewer worms. [The trial](experiments/settings/smell.md).

The intro film is a recording made with three words, and plays that way, with the less
fussy worms and the weaker nose of its day, and with hunters and foragers: it runs the
tank as it was then, kept as `experiments/old_tank/tank_sim.js`. An earlier
trial of five words on both sides, without the correction, had about 30% fewer worms
and joins that read no better.

### The rules

The tank runs by nine rules, given here as they are built. The figures under rules 1
to 7 were measured on the tank without turnover, which is rules 8 and 9 together; what
turnover changed is measured at the end.

### 1. Matter

Everything is a string of words, exactly as printed. A string that begins with a
capital is alive: a worm, whose head is its first word. A single word is a string of
one: a lone capital is an egg, and hatches into a worm of one word within a few
seconds; any other is a loose word. Everything that is not alive is detritus: loose
words, and dead strings of more than one.

### 2. Carnivory

A worm's carnivory is the share of what the model expects next, over the text's words,
that falls on capitals: about the chance that its next word begins with one, and every
living head does. So it is how much a worm wants another worm. Seven worms in ten are
under 10% and one in twenty over 90%, nearly all of those a finished sentence; the
rest lie between, often ending on a word like "and" or "but", after which a name or
"I" could come. A worm more than half carnivorous is counted as a hunter. The page
draws carnivory in gold, and until 22 December 2026 gold is what it was called.

Until 20 December 2026 every worm was either a hunter or a forager, with a list
of exceptions for each. [What replaced them, and how the tank compares](experiments/gold/README.md).

### 3. Smell

There are two scents. Both are fields on a grid that spread and fade, and a worm reads
only what reaches its nose. Nothing knows where anything is.

**Food scent.** Every string leaks the scent of its first word, living or dead, in
proportion to its length (`scent`). It counts against the tank's average word, so that
water smells good only of what stands out. Smell is a weak guide even so: a searching
worm's nose points at the nearest thing it wants a little more often than not, 60% of
the time for a living head, 56% for a dead string and 51% for a loose word. It used to
do no better than a coin toss. [How that was found and
mended](experiments/settings/smell.md).

What smell is worth was measured by running the tank with none (`scent` at 0), so
that worms go by sight alone. Over twelve half-hour runs of *Frankenstein* each way
(Pythia, minutes 9 to 30), the tank without it has 18% fewer chases (48 a minute
against 59), 13% fewer kills (22.6 against 26.0), 8% fewer meals of dead strings and
11% more starving. In ten minutes of searching a worm comes on a living worm to chase
3.7 times without smell and 4.7 with it. The number of worms and their word order
are the same within chance (147 against 146, and 2.79 against 2.82).

Until 21 December 2026 a living worm leaked one measure of scent whatever its length,
a dead string half a measure and a loose word none. Loudness by length, with the
tank's total kept as it was, left worms, kills and word order where they were (146
worms against 145, 26.0 kills a minute against 25.2, 2.82 against 2.83, twelve runs
each way). Worms eat 5% more loose words, which smell had been costing them, are a
little longer (7.26 words against 7.09), starve a little less (12.5 a minute against
13.3) and chase longer prey (6.9 words against 6.4). Loudness by joints, which leaves
a lone word silent, was tried beside it and did none of that, for 6.5% fewer meals of
dead strings.

**Predator scent.** While a worm searches it leaks as much as it is carnivorous,
whatever it is going for, so the warning it gives is in proportion to its carnivory.
Other worms flee it (see *Steering*).

Until 21 December 2026 a worm going for a living one counted as fully carnivorous while
it did, and leaked as if it were, fading back over 3 s. Taking that out left worms,
kills and word order where they were: 145 worms and 25 kills a minute either way, and
word order of 2.84 against 2.83, over twelve half-hour runs of *Frankenstein* each way
(Pythia, minutes 9 to 30). What changed is the warning. Prey takes flight in 66% of
chases, against 78%: as before from a worm over half carnivorous (80%), in 58% of chases
by one between 10% and 50%, and in 22% by one under 10%. In 28% of kills the prey had
never taken flight, against 20% (six of the runs). A chasing worm is also no longer
nearly fearless, as one that counted as fully carnivorous was, and 16% of chases by
worms under half carnivorous end with the chaser taking fright. Chases are shorter
again, 1.3 s at the median against 1.8, and the long ones a little fewer, 2.4 a minute
over 10 s against 3.2.

### 4. Sight

Within 150 px of its mouth (`sight`) a worm can tell individual words apart: it sees
each first word there exactly, as the model judges it for the worm's next word. Beyond
that it has only smell.

### 5. Steering

A searching worm looks ten times a second and swims at the best first word in sight,
if that is good enough for how hungry it is. With nothing in sight it climbs the food
scent, read through its own craving: it smells just ahead of its mouth, to left and
right, and turns to the stronger side (chemotaxis). Either way it flees predator
scent: water with twice the tank's average (`fearAvg`), and a carnivorous worm only
water that smells more of predators still (`fearOwn`), so that it is not frightened of
itself and the more carnivorous it is, the bolder. Measured against the average, fear
comes out alike on every book, though some books have far more hunting than others.
Prey that flees turns sharply away and swims nearly as fast as it is chased.

It chooses afresh at every look. Nothing holds it to its last choice, so it leaves a
thing for a better one, or once the thing is too far off to be worth the swim. A chase
is not something a worm is in: it is what going for the same living worm, look after
look, comes to. A few things do outlast a look: a worm leaves alone for 25 s what it
has just spat out (taste aversion, `aversion`), and one that takes fright runs for a
second or two before it steers again.

Until 21 December 2026 a worm that had picked something was held to it. It followed
it out to 330 px, gave up after 7 s, and then kept away from it for 8. Taking that out
left the tank nearly as it was: over twelve half-hour runs of *Frankenstein* each way
(Pythia, minutes 9 to 30) there are 3% fewer worms (146 against 150) and 6% fewer kills
(24 a minute against 26), as many chases (56 a minute), and word order that is no worse
(2.83 against 2.79, over six of the runs each way). The usual chase is shorter, 1.9 s
against 2.7, as a worm turns away once its prey is no longer the best thing in sight.
A few are far longer. Prey that flees nearly as fast as it is chased can stay in sight,
and about three chases a minute last over 10 s, against fewer than one before, the
longest in a run about a minute and a half. About half of those still end in a catch.
The seven other texts were run the next day without the hold and with the two changes
to scent of the same day, and it goes the same way on all of them (the table is under
*Turnover*).
`experiments/steering/trial.js` runs the tank with the hold (`lock`), without it (`free`)
and as it is now (`now`). It reads chases from outside, as what a worm is swimming at,
since only the first of those has a state for chasing.

### 6. Taste

When its mouth reaches what it was swimming at, a worm bites the first word and holds
on while the model scores the bond between its own words and the meal's first (see
*The bond*). Then it swallows or spits. A hungry worm is less picky, both in what it
goes for and in what it swallows, and living prey goes down more easily than dead
(`acceptLive`). A meal goes down a word at a time and is added at the tail.

Living prey can tear. Bitten at the head, it pulls as it goes down: if its weakest
joint is weaker than the pull it parts there, the front is swallowed and the rest is
left, alive if it begins with a capital. Grabbed by the body, it tears at its weakest
joint ahead of the grip, leaves its tail in the chaser's mouth and swims on, which is
autotomy; if nothing gives, it stumbles.

### 7. Life

Eating a word gives energy, and living costs energy in proportion to length. Any piece
that begins with a capital is a worm, and a capital inside a living body pulls loose
six times as readily as another joint would, which is how a swallowed worm swims off
again. That is fragmentation: with eggs, it is how worms come to be.

### 8. Decay

Joints snap at a rate that rises as the bond falls, slowly in the living and faster in
the dead. A worm that runs out of energy starves and lies dead, capital and all; if its
capital comes free of the rest, that is an egg again. Detritus is lost by chance, a
loose word or a dead string whole, lasting 11 minutes on average (`looseLife` in
`tank_sim.js`, 660 seconds).

### 9. Resource generation

For each word lost another arrives somewhere in the tank, drawn from the whole text by
how often the text prints it. A capital arrives as an egg. The tank holds as many words
as ever, but no longer the same ones: *Frankenstein*'s tank opens with 1,315 different
words out of the 8,512 the book prints.

The tank is held to its text's share of capitals. The newcomer is a capital only while
the tank is short of them, so once it is there a capital takes the place of a capital
and any other word the place of another. *Frankenstein* is 9.1% capitals, which is 274
of the tank's 3,018 words; it opens with 290 and is down to 274 by about the tenth
minute, since a capital leaves only in a dead string that is lost.

`tank.py` tables every word of a text for this. The scent channels stay as they were
fitted, on the tank's own words; every other word is placed in them by how its
likelihood varies over the same endings, and a craving comes through the channels nearly
as well for those words as for the tank's own (a correlation of 0.73 against 0.76, on
*Frankenstein* with Pythia). A page fetches the rest of its text's words in a file of
their own, and a page without turnover does not ask for it; if the file does not come,
the tank runs without turnover. With turnover, carnivory and the average food scent are
counted over the whole text's words instead of the tank's opening ones. In the browser a
tank with every word of *Frankenstein* ran no slower than one with its opening words
only (two minutes of tank in 50 s against 60 s, flat out, once each on a Mac); no phone
has been tried.

### What the rules leave out

The nine rules are meant to be all there is, and nearly are. What the tank does
beyond them:

- **Two things outlast a look.** Steering has no memory but taste aversion (25 s) and
  the second or two a frightened worm runs (`fleeTime`). A worm is given no liking for
  what it was already swimming toward, and chases did not break up for want of one.
- **Fear is measured against the tank.** A worm does not flee whatever smells more of
  predators than it does. The bar is twice the tank's average predator scent, and its
  own carnivory only raises it (rule 5).
- **The share of capitals is held.** Rule 9 alone would draw every newcomer by how
  often the text prints it. Left to that, the tank's capitals settle wherever losses
  and arrivals happen to balance, which need not be near the text's share (see
  *Turnover*).
- **Living prey goes down more easily than dead** (`acceptLive`), and a capital inside
  a living body pulls loose six times as readily as another joint (`stressCap`).
- **Bodies.** A chasing worm swims 1.6 times as fast and a fleeing one 1.5. A weak
  joint is floppy and slows the worm behind it. A meal takes time to go down, and the
  worm cannot bite again until it has. An egg takes 2 to 8 s to hatch, and no worm
  grows past 36 words.

### Turnover

Rules 8 and 9 together are the tank's turnover. `?turnover=180` in the page's address
makes detritus last 180 seconds. `?turnover=0`, or `looseLife` 0, is the tank without
turnover: nothing is ever lost. That is the tank the figures under rules 1 to 7 were
measured on.

Measured on all eight texts with Pythia, and on *Frankenstein* with SmolLM2, two tanks
of an hour each from minute 20, with word order over minutes 22 to 58
(`experiments/steering/trial.js` against `tank.py --text`, with `FROM=20`). The middle
row of each is turnover as it was first kept, described below, which is `shed` in
`trial.js`; SmolLM2 was not run that way beside these:

| | | Worms | Kills a minute | Word order | Worms with three capitals running |
|---|---|---|---|---|---|
| *Frankenstein* | No turnover | 147 | 26 | 2.86 | 1.9% |
| | As first kept | 160 | 35 | 2.93 | 1.9% |
| | As it is | 149 | 27 | 2.86 | 3.2% |
| *Moby-Dick* | No turnover | 127 | 23 | 2.65 | 9.5% |
| | As first kept | 138 | 35 | 2.53 | 13.7% |
| | As it is | 137 | 27 | 2.64 | 9.1% |
| *Pride and Prejudice* | No turnover | 124 | 24 | 3.00 | 8.3% |
| | As first kept | 148 | 38 | 2.91 | 13.1% |
| | As it is | 140 | 33 | 3.00 | 11.5% |
| *Leaves of Grass* | No turnover | 171 | 32 | 2.57 | 6.4% |
| | As first kept | 188 | 51 | 2.50 | 13.0% |
| | As it is | 188 | 41 | 2.49 | 8.6% |
| King James Bible | No turnover | 148 | 30 | 2.49 | 11.9% |
| | As first kept | 169 | 42 | 2.53 | 13.1% |
| | As it is | 162 | 35 | 2.48 | 11.6% |
| *Origin of Species* | No turnover | 97 | 13 | 2.91 | 8.3% |
| | As first kept | 117 | 20 | 2.84 | 7.8% |
| | As it is | 100 | 14 | 2.89 | 8.4% |
| *Mrs Beeton* | No turnover | 80 | 9 | 2.54 | 9.8% |
| | As first kept | 96 | 19 | 2.51 | 20.4% |
| | As it is | 99 | 16 | 2.60 | 11.8% |
| *Tender Buttons* | No turnover | 90 | 8 | 2.71 | 2.1% |
| | As first kept | 103 | 15 | 2.56 | 4.7% |
| | As it is | 94 | 9 | 2.69 | 2.7% |
| *Frankenstein*, SmolLM2 | No turnover | 126 | 10 | 3.31 | 3.5% |
| | As it is | 137 | 12 | 3.25 | 5.4% |

With turnover the tank is much the tank without it, made of other words. With Pythia,
word order is within 0.03 of the tank without turnover on six of the eight texts, 0.06
higher on *Mrs Beeton* and 0.08 lower on *Leaves of Grass*; over the eight it averages
0.01 lower, where turnover as first kept averaged 0.05 lower. On *Frankenstein*,
*Tender Buttons* and *Origin of Species* worms are within a twentieth of the tank
without turnover and kills within one or two a minute, and hunts look alike: on
*Frankenstein* the median chase lasts 1.3 s, the prey is warned in two of three, and
43% end in a kill, with turnover or without. The other five have more worms, from 8%
more on *Moby-Dick* to 24% on *Mrs Beeton*, and more kills, from an eighth more on the
King James Bible to seven-tenths on *Mrs Beeton*. Three of them open below their
text's share of capitals and gain some: *Pride and Prejudice* 19, *Mrs Beeton* 25 and
*Leaves of Grass* 30. *Moby-Dick* and the King James Bible lose capitals, 14 and 18,
and have more worms all the same, which is not explained.

*Leaves of Grass* is the one text whose word order stays lower with turnover: its two
tanks score 2.46 and 2.52, against 2.58 and 2.57 without. Its worms that hold capitals
side by side go from 18% of worms to 23%, as its capitals go from 369 to 399. Whether
the fall comes with those capitals has not been tested: that would take a tank held at
the 369 it opens with.

Worms that read like titles, here those of five words or more with three capitals
running, are about as common as without turnover on *Moby-Dick*, the King James Bible,
*Origin of Species* and *Tender Buttons*. They are most of the way back on *Leaves of
Grass* and *Mrs Beeton*, part of the way on *Pride and Prejudice*, and a little
commoner on *Frankenstein*, where they were never many.

SmolLM2's tank has 9% more worms with turnover and two more kills a minute. Its word
order is 0.06 lower, which is inside the spread of its own two tanks (3.19 and 3.31,
against 3.30 and 3.33 without). The tank settles: its worms are level from the tenth
minute, where with turnover as first kept they were still falling at minute 45.

On *Frankenstein* 180 words arrive a minute: 133 for loose words lost and 47 for the
words of 15 dead strings. Over minutes 20 to 60 a quarter of the tank's words are ones
it did not open with, and a fifth of the words in living worms; by the end of the hour
it has held about 3,560 different words, against the 1,315 it opened with. Capitals
turn over more slowly, since a capital leaves only in a dead string that is lost: 4.3 a
minute, about a third of the 12 worms that starve a minute (30 to 47% on the eight
texts, 39% with SmolLM2). The others are eaten, or come free and hatch again. One head
in ten is a word the tank did not open with. Fewer dead strings are eaten, 23 a minute
against 30 without turnover, since some are lost first.

One tank's word order differs from another of its kind by about 0.04 (over 29 pairs of
like tanks), so a difference between two rows of these tables has to reach about 0.08
to stand by itself. Lives other than 11 minutes have not been run with turnover as it
is, and SmolLM2 only on *Frankenstein*.

**As it was first kept.** Until 22 December 2026 a starved worm's capital left the tank
at once and another came somewhere else, what it led was left as a dead string, and a
dead string was never lost. That tank had more worms and many more kills. On every
text but *Frankenstein* and the King James Bible it also had lower word order, and more
worms that read like titles, which is why the rule went. The rest of this section is
the record of that tank, written as it stood: where it says turnover, or the rule, it
means that one.

Measured on *Frankenstein* with Pythia over the second hour of two-hour tanks
(`experiments/steering/trial.js`, with `FROM=60`): four tanks with no turnover, four
each at 22 and 11 minutes, two at 3 minutes, and two where a loose word never leaves
(`looseLife` of 1e9), so that only a starved worm's capital is replaced:

| A loose word lasts | No turnover | For ever | 22 minutes | 11 minutes | 3 minutes |
|---|---|---|---|---|---|
| Worms alive | 146 | 158 | 159 | 160 | 158 |
| Kills a minute | 25 | 36 | 37 | 36 | 37 |
| Capitals in the tank | 290 | 274 | 274 | 274 | 274 |
| Words arriving a minute | none | 11 | 68 | 119 | 406 |
| Words in the tank that it did not open with | none | 2% | 24% | 27% | 28% |
| The same, of the words in living worms | none | 5% | 21% | 24% | 25% |
| Different words the tank has held by then | 1,315 | 1,513 | 3,172 | 4,168 | 6,669 |
| Word order (what order adds) | 2.84 | 2.90 | 2.97 | 2.93 | 2.96 |

Turnover is two changes, and the table separates them. Losing a starved worm's capital
is what changes the population: one worm in twelve more and nearly half as many kills
again, the same whether loose words last three minutes or for ever. Without turnover a
starved worm is a dead string that begins with a capital; about 65 of the tank's
capitals lie in dead strings at any moment, and about five such strings a minute are
eaten. With turnover 21 or so lie in dead strings, more are alive, and a worm that
wants a capital has to take a living one. Hunts themselves look as they did: the
median chase lasts 1.3 s, the prey is warned in two of three, and 45% end in a kill
against 44%. The loose words' turnover is what changes the words, and how long a loose
word lasts decides how fast and nothing else. The tank is level from about its tenth
minute, as it is without turnover, and the nose finds things as well as before.

Word order does not move the same way in every tank. Each of these is two tanks beside
two without turnover, scored over minutes 22 to 58 (*Frankenstein*'s own figures over
those minutes are 2.82 without turnover and 2.91 at 11 minutes, so the difference from
the table above is not the earlier window):

| | | Worms | Kills a minute | Word order |
|---|---|---|---|---|
| *Leaves of Grass*, Pythia | No turnover | 172 | 31 | 2.58 |
| | For ever | 179 | 46 | 2.44 |
| | 11 minutes | 186 | 49 | 2.44 |
| *Tender Buttons*, Pythia | No turnover | 92 | 8 | 2.72 |
| | For ever | 105 | 16 | 2.59 |
| | 11 minutes | 103 | 15 | 2.50 |
| *Frankenstein*, SmolLM2 | No turnover | 129 | 9 | 3.28 |
| | 11 minutes | 173 | 23 | 3.21 |

Every tank gains worms and kills, *Frankenstein* with Pythia the least of the four,
and all of it comes with the starved capitals. Word order rises on *Frankenstein* with
Pythia and falls on the other three, and on the two other books most or all of the
fall also comes with the starved capitals, not with the new words. SmolLM2's tanks ran
45 minutes and the one with turnover was still losing worms at the end (182 at minute
20, 164 at minute 45); it was not run with loose words lasting for ever. A
tank that opens with fewer capitals than its text's share cannot gain any while no
other word leaves, so *Leaves of Grass* stays at its opening 369 in the middle row and
has 399 in the last.

All seven other texts were then run three ways with Pythia: the tank as it was until
21 December 2026, before the three changes of that day described under *Smell* and
*Steering*; the tank after them, without turnover; and that tank with turnover. Each
is two tanks of an hour, measured from minute 20, with word order over minutes 22 to
58 (`trial.js` against `tank.py --text`, with `FROM=20`: `lock`, then `now` with
`looseLife` 0 and a cache of cravings as large as that tank's, then what is now `shed`):

| | | Worms | Kills a minute | Word order |
|---|---|---|---|---|
| *Moby-Dick* | Until 21 December | 129 | 25 | 2.58 |
| | Without turnover | 127 | 23 | 2.65 |
| | With turnover | 138 | 35 | 2.53 |
| *Pride and Prejudice* | Until 21 December | 132 | 28 | 3.01 |
| | Without turnover | 124 | 24 | 3.00 |
| | With turnover | 148 | 38 | 2.91 |
| *Leaves of Grass* | Until 21 December | 168 | 32 | 2.50 |
| | Without turnover | 171 | 32 | 2.57 |
| | With turnover | 188 | 51 | 2.50 |
| King James Bible | Until 21 December | 151 | 30 | 2.47 |
| | Without turnover | 148 | 30 | 2.49 |
| | With turnover | 169 | 42 | 2.53 |
| *Origin of Species* | Until 21 December | 96 | 13 | 2.87 |
| | Without turnover | 97 | 13 | 2.91 |
| | With turnover | 117 | 20 | 2.84 |
| *Mrs Beeton* | Until 21 December | 77 | 10 | 2.55 |
| | Without turnover | 80 | 9 | 2.54 |
| | With turnover | 96 | 19 | 2.51 |
| *Tender Buttons* | Until 21 December | 92 | 8 | 2.73 |
| | Without turnover | 90 | 8 | 2.71 |
| | With turnover | 103 | 15 | 2.56 |

The first two rows of each text are the three changes of 21 December on texts they
had not been tried on, and they do there what they did on *Frankenstein*. Six texts
keep their worms within 4% and their kills within 8%; *Pride and Prejudice* loses 6%
of its worms and 16% of its kills, in both tanks. The median chase lasts 1.1 to 1.3 s
against 2.4 to 2.7, the prey is warned in 55 to 62% of chases against 66 to 79%, and
0.9 to 2.2 chases a minute last over 10 s against 0.2 to 0.7. Word order is the same
or a little higher on every text.

Turnover, the last row against the middle one, adds worms and kills on every text:
from a tenth more worms on *Moby-Dick* and *Leaves of Grass* to a fifth more on *Pride
and Prejudice*, *Origin of Species* and *Mrs Beeton*, and from 38% more kills on the
King James Bible to about twice as many on *Mrs Beeton* and *Tender Buttons*, the two
quietest tanks. Hunts look as they did without it, with a few more long chases (1.4 to
3.2 a minute over 10 s). Word order falls on six of the seven, by 0.03 to 0.15, and
rises by 0.04 on the King James Bible. A difference between two rows has to reach
about 0.08 to stand by itself. The falls on *Moby-Dick*, *Pride and Prejudice* and
*Tender Buttons* do. Those on *Leaves of Grass* and *Origin
of Species* are just short of it, though *Leaves of Grass* fell by twice as much in
the two tanks of the table before; the fall on *Mrs Beeton* and the rise on the King
James Bible are within chance. Over the seven texts the fall averages 0.07, and
an average of seven is good to about 0.03, so turnover lowers word order on these
texts as a whole and *Frankenstein*'s rise is the exception. Against the tank of
before 21 December, this one has lower word order on *Tender Buttons* (by 0.17) and
*Pride and Prejudice* (by 0.11) and is within 0.06 of it on the other five.
SmolLM2 has not been run on these seven.

What falls is the placing of capitals. Worms with no capital inside them score the
same with the starving rule as without (2.43 and 2.38 on *Leaves of Grass*, 2.69 and
2.66 on *Tender Buttons*). Four-fifths or more of the fall is in worms that have
capitals inside, most of all in worms that hold capitals side by side: from 17% of
worms to 24% on *Leaves of Grass*, scoring 2.24 and then 2.09, and from 11% to 14% on
*Tender Buttons*, scoring 2.34 and then 1.76. Four in five of those pairs are at the
worm's opening, and they read like titles: "A Little Tin Little Tin", "O O O Hark, a
black". On *Frankenstein* with Pythia such worms score as well as any, and a capital
inside a worm is "I" about half the time, which sits well in the middle of a sentence;
on *Leaves of Grass* it is "I" a fifth of the time and on *Tender Buttons* never.

The seven texts of the larger table agree as far as they go. Worms that hold capitals
side by side are the lowest-scoring kind in every one of those tanks, and turnover
makes them commoner on every text: from 26% of worms to 40% on *Mrs Beeton*, 23% to
30% on *Pride and Prejudice*, 18% to 25% on *Leaves of Grass*, and by two to four
points on the other four. That is not the whole of the fall. On *Origin of Species*,
and on *Tender Buttons* in these tanks, most of it is worms of every kind scoring
lower. On the King James Bible, where word order did not fall, the capital inside a
worm is "And" or "I" a quarter of the time.

The rule puts them there. Every meal that begins with a capital was logged over
minutes 10 to 30 of one tank each, without the rule and with it:

| | | Such meals a minute | Of them dead strings | Capital lands straight after a capital | After a full stop | Eater is a one-word worm |
|---|---|---|---|---|---|---|
| *Leaves of Grass* | Without | 37.6 | 6.3 | 11.4 | 11.8 | 16% |
| | With | 49.6 | 1.0 | 20.1 | 11.7 | 24% |
| *Tender Buttons* | Without | 12.1 | 3.0 | 3.8 | 6.0 | 26% |
| | With | 14.9 | 0.6 | 7.2 | 5.2 | 36% |
| *Frankenstein* | Without | 32.4 | 5.5 | 8.4 | 12.4 | 17% |
| | With | 34.3 | 0.5 | 8.2 | 9.8 | 16% |

Without the rule a starved worm lies as a dead string with its capital on. Those are
swallowed whole, and mostly by a worm that has just ended a sentence (56% of the time
on *Leaves of Grass*, 89% on *Tender Buttons*, 63% on *Frankenstein*), so they are the
best-placed capitals in the tank. The rule took them away and brought each capital
back alone, to hatch as a worm of one word. On the two books those hatchlings hunt, and
a kill puts a capital straight after their own: about two-thirds of the added meals
that land a capital after a capital are theirs. On *Frankenstein* kills take the place
of the lost meals one for one and no more capitals land after capitals than before.
Why the hatchlings hunt on some texts is a guess: a lone "I" wants a verb, where a
lone "A", "O" or "The" in a book of titles and verse wants another capital. Not
explained: why word order rises on *Frankenstein*, the part of the fall on *Leaves of
Grass* that is in worms whose capitals are not side by side, and the further fall on
*Tender Buttons* that comes with the new words, which is in worms with no capital
inside.

Capitals are held because left to chance they are not. Before they were held, in
this same tank, the newcomer was whatever the draw gave, one capital in eleven.
Starving took only capitals, so their number settled wherever losses and arrivals
balanced: 265 capitals and 156
worms with a loose word lasting 11 minutes, 156 and 101 at 22 minutes, and that tank
took an hour and a half to level. The same 11 minutes left SmolLM2's tank, whose worms
starve faster, with 167 capitals after 45 minutes and still losing them. Drawing those
newcomers from the tank's own words instead of the book's (`"source": 0`) changed
neither worms nor kills, only the words: it was down to 868 different ones at a time.


## Measuring without drawing

Both scripts run the same simulation in Node. They put their questions to the
running `tank.py`, which answers with the same arithmetic as the page, in PyTorch.

```bash
node tank_headless.js 30 4
```

```bash
node tank_chases.js 9 3 '{}' 3
```

Arguments are minutes, seed, optional parameter overrides as JSON, and (for
the second) minutes to skip before recording. The tank has turnover, and the
first script says each minute how many words left and came; `'{"looseLife": 0}'` runs
it without. Parameter names are those at the
top of `tank_sim.js`: `DIALS`, the few that shape the tank, each with a note on
what it does, and `FIXED`, the rest. [What they do](experiments/settings/README.md)
was measured by halving and doubling 72 of them, on the tank as it was before
carnivory, under the names they had then.

From a 30-minute run on *Frankenstein* (seed 4), minutes 9 to 30:

| | Pythia | SmolLM2 |
|---|---|---|
| Worms alive | 133–156 | 115–142 |
| Hunters (more than half carnivorous) at any moment | 9–22 | 7–19 |
| Chases of living worms per minute | about 62 | about 24 |
| Kills per minute | 15–35, about 26 on average | 1–14, about 9 on average |
| Worms splitting off alive per minute | 20–43 | 6–23 |
| Starved per minute | 5–18 | 13–27 |

One run is a rough guide: over twelve runs Pythia's tank averages about 146 worms and 26
kills a minute. These are of the tank without turnover; with it, two tanks of an hour
average 149 worms and 27 kills a minute.

From 484 chases of living worms on Pythia (seed 3, minutes 3–9), a chase being a worm
going for the same living worm, through gaps of up to a second: the prey fled in 68%,
which is 85% when the chaser was a hunter and 52% when it was not; the
median chase lasted 2.1 s for the first and 1.0 s for the second; 45% ended in a kill,
31% in an escape and 24% in a spit; 8 tails were torn off for every hundred chases. Just
over half the chases were by worms that were not hunters.

## Rough edges

- **Speed.** On an Apple Silicon Mac both models keep up at normal speed and at 2×.
  At 4× SmolLM2 still does, typically answering in about 50 ms. Pythia does not: it is
  busy nearly all the time there, questions wait in line, worms hold meals in their
  mouths for longer, and old joints are measured again later. With three words
  (`?span=0`) it just kept up. A slower machine will show the same at lower speeds.
  If answers come later still, the tank slows itself, and says so beside its speed:
  worms spend energy while they wait, and with a model held back to a reply every 3 s, a
  tank at 4× that did not slow down starved half its worms in two minutes of its time.
  Pythia has been opened on one phone, a Pixel 8, but not timed there.
  With turnover the page carries every word of the book, not only those the tank opens
  with. Stepped as fast as it would go for three minutes of tank, it took between 1%
  and 26% longer with turnover than without: 1% on the King James Bible, 7% on
  *Moby-Dick*, 12% on *Frankenstein* and 26% on *Mrs Beeton* with Pythia, and 23% on
  *Frankenstein* with SmolLM2 (one run each, in a tank's first five minutes, on that
  Mac).
- **Browsers.** SmolLM2 has been run only in Chromium, on one Mac. Pythia was checked
  in Chromium and in WebKit, the engine Safari uses. Firefox ran Pythia about 20 times
  slower, but only a test build of it was tried, and that build had its optimising
  compiler missing.
- **Spits.** A quarter of chases end in a spit because the model judges
  that the prey's sentence does not follow the chaser's.
- **No memory.** The tank starts from loose words on every load and stops
  while its tab is hidden.
- **No sound yet.**

## Files

| | |
|---|---|
| `tank.py` | builds the bond scale and word tables; serves the tank locally or writes it out as a site |
| `web_model.py` | makes the copies of the models that the page runs |
| `tank.html` | the page: drawing, camera, caption, controls |
| `tank_sim.js` | the simulation; runs in the browser and in Node |
| `tank_worker.js` | the language model in the browser: `crave` and `taste` |
| `experiments/old_tank/` | the tank as it was before carnivory, with hunters and foragers, which the film and the settings study run |
| `experiments/intro/` | the opening film: a recorded scene (`scene.json`), the page that plays it again, and the scripts that found and recorded it |
| `tank_headless.js` | per-minute population table from a run without drawing |
| `tank_chases.js` | how chases of living worms begin and end |
| `score.py`, `bonds.py` | model scoring and text loading shared with the earlier steps |
| `data/` | eight Project Gutenberg texts |
| `experiments/` | the steps that led here; see its README |
| `LICENSE`, `MODELS.txt` | the license for this code, and the one for the models |
| `cache/` | built on first run; not tracked |

## Sources

The texts are from Project Gutenberg. The page gives the year each was first
published, which is not always the edition the file holds:

| | | Edition used |
|---|---|---|
| *Frankenstein* | Mary Shelley, 1818 | the 1831 revision |
| *Moby-Dick* | Herman Melville, 1851 | |
| *Pride and Prejudice* | Jane Austen, 1813 | |
| *Leaves of Grass* | Walt Whitman, 1855 | the last, of 1891–92 |
| The King James Bible | 1611 | |
| *On the Origin of Species* | Charles Darwin, 1859 | the first |
| *The Book of Household Management* | Isabella Beeton, 1861 | |
| *Tender Buttons* | Gertrude Stein, 1914 | |

To add another, put its file in `data/` and name it in `MORE`, `TITLES` and
`CREDITS` in `bonds.py`. The tank needs 3,000 words from sentences of 10 to 35 words, and plenty
to spare. Every capital is a worm, so how often a text uses them sets how crowded
its tank is.

Calibration uses *Moby-Dick*, *Pride and Prejudice*, *Leaves of Grass* and the Penn
Treebank sample distributed with NLTK. The models are EleutherAI's Pythia-31m and
Hugging Face's SmolLM2-135M, run in the page by ONNX Runtime Web.

## License

The code is under the MIT license (`LICENSE`). It does not cover what comes from
elsewhere:

- **The texts** in `data/` are Project Gutenberg's files, whole, each with Project
  Gutenberg's own terms inside it.
- **The models** are under Apache 2.0. The public tank serves changed copies of them;
  `MODELS.txt` says what was changed and holds that license.
