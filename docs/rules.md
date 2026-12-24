# The nine rules, in full

As they are built, with the names of the settings in `tank_sim.js`, and how the page draws
each. The
[README](../README.md) has the short version, and
[the trials](../experiments/steering/README.md) have what was measured on the way to them.
The figures under rules 1 to 7 are from the tank without turnover, which is rules 8 and 9 together,
and from before 24 December 2026, when every capital could lead a worm and not only the words
that begin sentences. They have not been measured again since, but that change was: see *Matter*.

## 1. Matter

Everything is a string of words, exactly as printed. Each joint between words has a
bond: how much more the model expects the words after it, given the words before, than
it would in general ([how it is scored](../experiments/language_model.md)). Every
living worm begins with a head, a word that can lead one. A single word is a
string of one: a lone head is an egg, and hatches into a worm of one word within a
few seconds; any other is a loose word. Everything that is not alive is detritus:
loose words, and dead strings of more than one, which may begin with a head too: a
worm that starves lies dead with its head on.

Heads are drawn from the words that begin the text's sentences, by how often each does. A
title's full stop, as in "Mr. Bennet", ends no sentence. Being a head belongs to each word
in the tank and not to its kind: one "I" leads a worm, and another, which the text has in
the middle of a sentence, is loose. So are nearly all names. There are as many heads as the
text has capitals, which in most books is about twice as many as it has sentences, so that
the tank is as full of worms as when every capital could lead one (`unopened` in
`tank_sim.js`).

What that changed, on *Frankenstein* with Pythia, two 12-minute tanks each way, counted from
minute 6: "I" leads 17% of worms and not 43%; there are 168 worms to 157, as long as before;
and there is about half the hunting, with 12 kills a minute to 24, and 8 hunters to 13. Many
of the "I"s and names a worm wants next are now loose words.

**On screen.** Each word keeps its capitals and any `, . ; : ! ?` or dash that
followed it; quotation marks are dropped. The mouth and nose are at the first word, so
a worm swimming to the right reads upside down. An egg has a pulsing ring. Detritus is
grey.

## 2. Carnivory

A worm's carnivory is the share of what the model expects next, over the text's words,
that falls on heads: about the chance that its next word is one, as the first word of
every living worm is. So it is how much a worm wants another worm. Seven worms in ten are
under 10% and one in twenty over 90%, nearly all of those a finished sentence; the
rest lie between. It is a scale, not a kind of worm ([who
hunts](../experiments/steering/README.md#who-hunts)). The page counts a worm more than
half carnivorous as a hunter.

**On screen.** A worm's colour is its carnivory. Most are blue-violet with pale
letters; one whose sentence is finished is all gold, letters and all; the rest lie
between. It is what a worm's own words want and nothing else, so a pale worm stays
pale while it chases another. A followed worm's line gives the figure, and says it is
hunting if that is over half and foraging if not.

## 3. Smell

There are two scents. Both are fields on a grid that spread and fade, and a worm reads
only what reaches its nose. Nothing knows where anything is.

**Food scent.** Every string leaks the scent of its first word, living or dead, in
proportion to its length (`scent`). Words are sorted into 16 kinds (`kinds`), which come
out nearly as parts of speech, and each smells only of its kind. A worm smells the kinds
it likes, each by how well it likes that kind's words on the whole, and what it does not
want has no smell to it. So smell tells it what sort of thing is about, not which word.
It is a weak guide even so: a searching worm's nose points at the nearest thing it wants
64% of the time for a living head, 63% for a dead string and 55% for a loose word, where
a coin toss would be 50%. Most of what it smells is of a kind it likes and a word it
would not take. [How the nose came to be as it is](../experiments/smell/README.md).

**Predator scent.** While a worm searches it leaks as much as it is carnivorous,
whatever it is going for, so the warning it gives is in proportion to its carnivory.
Other worms flee it (see *Steering*).

**On screen.** The scents are hidden until **Show scents** or `T` brings them up. A gold
haze is predator scent, so it gathers round the gold worms. It is drawn against the
tank's average, and shows faintly where a pale worm would just take fright. With a worm
followed there is a violet light as well: how good the water's food scent would be to
that worm, all over the tank. It runs from that worm's middling water to its best, so it
says where the water smells better and not how strongly, which is also how the nose
goes. The worm has no such map, and smells only just ahead of its mouth. To a gold worm
the light is mostly round other worms, and round its own head: where it is brightest
there is something in sight that it would go for just over half the time, against one
time in eight anywhere in the tank. To a violet one it is a hint and no more: one time
in six, against one in twenty.

## 4. Sight

Within 150 px of its mouth (`sight`) a worm can tell individual words apart: it sees
each first word there exactly, as the model judges it for the worm's next word. Beyond
that it has only smell.

**On screen.** A dotted ring round a followed worm's mouth is its sight. Inside it the
first words it would go for light up, and the other loose words dim. For a gold worm
those are the heads of other worms. Beyond the ring such a word shows only faintly:
the worm would take it, and does not know it is there. A word it has just refused
stays in sight, unlit.

## 5. Steering

A searching worm looks ten times a second and swims at the best first word in sight,
if that is good enough for how hungry it is. With nothing in sight it climbs the food
scent of the kinds it likes: it smells just ahead of its mouth, to left and right, and
turns to the stronger side (chemotaxis), by how much stronger it is and not by how strong
(`vane`, `cEps`). Either way it flees predator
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

## 6. Taste

When its mouth reaches what it was swimming at, a worm bites the first word and holds
on while the model scores the bond between its own words and the meal's first. Then it
swallows or spits. A hungry worm is less picky, both in what it goes for and in what
it swallows, and living prey goes down more easily than dead (`acceptLive`). A meal
goes down a word at a time and is added at the tail.

When two worms go for each other, the one that wants the other's first word more bites
first, and the other is caught.

Living prey can tear. Bitten at the head, it pulls as it goes down: if its weakest
joint is weaker than the pull it parts there, the front is swallowed and the rest is
left, alive if it begins with a head. Grabbed by the body, it tears at its weakest
joint ahead of the grip, leaves its tail in the chaser's mouth and swims on, which is
autotomy; if nothing gives, it stumbles.

**On screen.** A swallowed word travels down the body as a bulge. Whole worms are
swallowed head first.

## 7. Life

Eating a word gives energy, and living costs energy in proportion to length. Any piece
that begins with a head is a worm, and a head inside a living body pulls loose
six times as readily as another joint would, which is how a swallowed worm swims off
again. That is fragmentation: with eggs, it is how worms come to be.

## 8. Decay

Joints snap at a rate that rises as the bond falls, slowly in the living and faster in
the dead. A worm that runs out of energy starves and lies dead, head and all; if its
head comes free of the rest, that is an egg again. Detritus is lost by chance, a
loose word or a dead string whole, lasting 11 minutes on average (`looseLife` in
`tank_sim.js`, 660 seconds).

**On screen.** A thick joint is a strong bond and a thin one weak. On a worm being
followed, or under the mouse, a joint below the weak line is ember-coloured, as is the
dot at that place in its sentence at the bottom of the screen; the line under the
sentence says how many there are. A loose word that is lost fades out, and a dead
string all at once.

## 9. Resource generation

For each word lost another arrives somewhere in the tank, drawn from the whole text by
how often the text prints it. A head arrives as an egg. The tank holds as many words
as ever, but no longer the same ones: *Frankenstein*'s tank opens with about 1,230 different
words out of the 8,512 the book prints.

The tank is held to as many heads as its text has capitals. The newcomer is a head only
while the tank is short of them, so a head takes the place of a head and any other word the
place of another. *Frankenstein* is 9.1% capitals, which is 274 of the tank's 3,018 words,
and it has that many heads from the start. A head leaves only in a dead string that is lost.

**On screen.** A word that arrives fades in.

## What the rules leave out

The nine rules are meant to be all there is, and nearly are. What the tank does
beyond them:

- **Two things outlast a look.** Steering has no memory but taste aversion (25 s) and
  the second or two a frightened worm runs (`fleeTime`). A worm is given no liking for
  what it was already swimming toward, and chases did not break up for want of one.
- **Fear is measured against the tank.** A worm does not flee whatever smells more of
  predators than it does. The bar is twice the tank's average predator scent, and its
  own carnivory only raises it (rule 5).
- **The number of heads is held.** Rule 9 alone would draw every newcomer by how
  often the text prints it. Left to that, the heads settle wherever losses
  and arrivals happen to balance, which need not be near that number (see
  *Turnover* in the trials, where heads were capitals).
- **Living prey goes down more easily than dead** (`acceptLive`), and a head inside
  a living body pulls loose six times as readily as another joint (`stressCap`).
- **Bodies.** A chasing worm swims 1.6 times as fast and a fleeing one 1.5. A weak
  joint is floppy and slows the worm behind it. A meal takes time to go down, and the
  worm cannot bite again until it has. An egg takes 2 to 8 s to hatch, and no worm
  grows past 36 words.
