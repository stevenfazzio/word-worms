# Scent, steering and turnover

The trials of 21 and 22 December 2026, which took the tank to the nine rules in the
[README](../../README.md), given in full in [docs/rules.md](../../docs/rules.md).
`trial.js` runs all of them. Unless it says otherwise the tank is *Frankenstein* with
Pythia. *Word order* is what the order of a worm's words adds, as
[language_model.md](../language_model.md) defines it under *The window*.

The figures before *Turnover* were measured on the tank without turnover, which is rules 8 and 9
together; what turnover changed is measured there.

## Carnivory

The page draws carnivory in gold, and until 22 December 2026 gold is what it was called.

Until 20 December 2026 every worm was either a hunter or a forager, with a list
of exceptions for each. [What replaced them, and how the tank compares](../gold/README.md).

### Who hunts

The README calls carnivory a scale, not a kind of worm, because most hunting is done along
the middle of it. From two tanks of
*Frankenstein* with Pythia, as the tank is on 22 December 2026 (seeds 21 and 22, minutes 8 to
16): 13,022 sightings of worms, taken every 10 s and leaving out those with a meal still
going down, and 453 kills, by the killer's carnivory when it bit. A finished sentence is one
whose last word ends in `.`, `!` or `?`.

| Carnivory | Share of worms | Share of all kills | Share of all kills, by finished sentences |
|---|---|---|---|
| under 10% | 70% | 6% | none |
| 10 to 50% | 20% | 50% | none |
| 50 to 90% | 5% | 23% | 4% |
| over 90% | 4% | 21% | 21% |

So worms more than half carnivorous, which the page counts as hunters, make 44% of the kills,
and finished sentences 24%. Every finished sentence seen was more than half carnivorous, but
only 46% of the worms over half had finished one. The others most often ended on "Mont",
"and", "Do", "but" or "that".

## Food scent

Every string leaks the scent of its first word, living or dead, in
proportion to its length (`scent`). It counts against the tank's average word, so that
water smells good only of what stands out. Smell is a weak guide even so: a searching
worm's nose points at the nearest thing it wants a little more often than not, 60% of
the time for a living head, 56% for a dead string and 51% for a loose word. It used to
do no better than a coin toss. [How that was found and
mended](../settings/smell.md). (All of this is about the tank until 23 December 2026, when
it was given [another nose](../smell/README.md).)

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

## Predator scent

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

## The hold on prey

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
`trial.js` runs the tank with the hold (`lock`), without it (`free`)
and as it is now (`now`). It reads chases from outside, as what a worm is swimming at,
since only the first of those has a state for chasing.

## Words from the whole book

`tank.py` tables every word of a text for turnover. The scent channels stay as they were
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

## Turnover

Rules 8 and 9 together are the tank's turnover. `?turnover=180` in the page's address
makes detritus last 180 seconds. `?turnover=0`, or `looseLife` 0, is the tank without
turnover: nothing is ever lost. That is the tank the figures above were
measured on.

Measured on all eight texts with Pythia, and on *Frankenstein* with SmolLM2, two tanks
of an hour each from minute 20, with word order over minutes 22 to 58
(`trial.js` against `tank.py --text`, with `FROM=20`). The middle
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

### As it was first kept

Until 22 December 2026 a starved worm's capital left the tank
at once and another came somewhere else, what it led was left as a dead string, and a
dead string was never lost. That tank had more worms and many more kills. On every
text but *Frankenstein* and the King James Bible it also had lower word order, and more
worms that read like titles, which is why the rule went. The rest of this section is
the record of that tank, written as it stood: where it says turnover, or the rule, it
means that one.

Measured on *Frankenstein* with Pythia over the second hour of two-hour tanks
(`trial.js`, with `FROM=60`): four tanks with no turnover, four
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

All seven other texts were then run three ways with Pythia: the tank as it was until 21
December 2026, before the three changes of that day described above; the tank after
them, without turnover; and that tank with turnover. Each is two tanks of an hour,
measured from minute 20, with word order over minutes 22 to 58 (`trial.js` against
`tank.py --text`, with `FROM=20`: `lock`, then `now` with `looseLife` 0 and a cache of
cravings as large as that tank's, then what is now `shed`):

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
