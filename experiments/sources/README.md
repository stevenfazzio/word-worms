# What the text and the opening do to a tank

27 December 2026, on Pythia, with the rules of that day (words that begin sentences lead worms).
The rule for how many words lead changed the same evening: see *One word in ten*, and what follows it.

| | |
|---|---|
| `lane.sh` | tanks of several texts, one after another: `lane.sh <port> <minutes> <text> ...` |
| `judge.sh` | word order for every tank that has none yet, a tank or two to a process |
| `table.py` | every measure by text and opening, and what goes with what; `--worms 4` prints some worms |
| `openings.json`, `expect.py`, `compare.py` | 165 openings, scored without a tank, and the scores compared |
| `shortlist.json`, `shortlist.sh` | twelve of them, and their tanks |
| `reading.py`, `sheet.html` | the blind reading of those tanks |
| `books.py`, `new_texts.sh`, `stray.py` | three texts on trial, tanks of any texts, and a count of stray capitals |

## The baseline

Half-hour tanks, read from minute 10. Each text twice with no opening (averaged here) and once with
each of "Every night I dream of", "My advice to you is to never" and "She opened the door and".
Kills are a minute. Word order is what the order of a worm's words adds, as Qwen judges it.

| No opening | Capitals | Worms | Words a worm | Kills | Word order |
|---|---|---|---|---|---|
| *Leaves of Grass* | 13.3% | 176 | 6.4 | 27.2 | 2.42 |
| King James Bible | 12.4% | 196 | 6.1 | 18.4 | 2.55 |
| *Pride and Prejudice* | 10.1% | 164 | 7.0 | 16 | 3.10 |
| *Moby-Dick* | 9.3% | 155 | 6.5 | 16.2 | 2.86 |
| *Frankenstein* | 9.1% | 160 | 7.0 | 14.7 | 3.02 |
| *Mrs Beeton* | 7.5% | 103 | 6.6 | 11.0 | 2.73 |
| *Origin of Species* | 6.8% | 119 | 6.9 | 9.6 | 3.05 |
| *Tender Buttons* | 5.4% | 96 | 6.7 | 8.9 | 2.83 |

| Mean of the eight texts | Worms | Words a worm | Kills | Chases | Starved | Word order |
|---|---|---|---|---|---|---|
| no opening | 148 | 6.6 | 15.4 | 33 | 12.9 | 2.82 |
| Every night I dream of | 133 | 7.7 | 23.8 | 52 | 10.0 | 2.70 |
| My advice to you is to never | 115 | 8.0 | 16.2 | 28 | 7.5 | 2.59 |
| She opened the door and | 123 | 7.8 | 18.1 | 35 | 9.2 | 2.90 |

- **The text sets how many worms and kills there are** (77% and 75% of the variation); **the opening
  sets how long worms are** (59%). Word order is about even. Two like tanks differ by about 5 worms,
  0.2 words, 1 kill and 0.07 of word order.
- **Word order is not a fair test between openings.** The judge is not shown the opening, and worms
  with one begin in the middle of a sentence.

## Is it the capitals?

When these were run, a tank had as many words that could lead a worm as its text has capitals. That share goes with worms
(r 0.92 over the eight texts) and kills (0.94). So four texts were given *Frankenstein*'s, 9.1%
(`HEADS=0.091` for `steering/trial.js`), one tank each:

| | Worms | Kills | Word order |
|---|---|---|---|
| *Leaves of Grass* | 176 → 134 | 27.2 → 17.6 | 2.42 → 2.45 |
| King James Bible | 196 → 158 | 18.4 → 9.9 | 2.55 → 2.72 |
| *Origin of Species* | 119 → 146 | 9.6 → 15.6 | 3.05 → 2.97 |
| *Tender Buttons* | 96 → 156 | 8.9 → 20.0 | 2.83 → 2.77 |

The share causes most of the difference in worms: the four spread over 100 worms before and 24 after.
Kills move with it too, but texts still differ in them at the same share (10 to 20). Word order hardly moves,
so that is the text's own.

## Could the tank with no opening be an empty opening?

Steven's question: one rule in place of two, with the leading words the model's own guess at what comes
after nothing, or after a line break. One half-hour tank each, against the baseline's two:

| today → empty → line break | Worms | Words a worm | Kills | Starved | Word order |
|---|---|---|---|---|---|
| *Frankenstein* | 160 → 175 → 150 | 7.0 → 5.6 → 5.3 | 14.7 → 11.2 → 18.5 | 13.6 → 19.7 → 17.0 | 3.02 → 3.02 → 2.80 |
| King James Bible | 196 → 220 → 162 | 6.1 → 5.1 → 5.7 | 18.4 → 22.0 → 22.6 | 19.4 → 24.4 → 17.2 | 2.55 → 2.84 → 2.28 |
| *Mrs Beeton* | 102 → 134 → 93 | 6.6 → 5.4 → 4.7 | 11.0 → 12.6 → 12.4 | 9.8 → 16.8 → 13.7 | 2.73 → 2.90 → 1.86 |
| *Tender Buttons* | 96 → 110 → 93 | 6.7 → 6.4 → 5.9 | 9.0 → 3.6 → 7.1 | 7.5 → 10.2 → 11.9 | 2.83 → 2.99 → 2.50 |

After nothing, "The", "This" and "A" lead on every text, 45% of the heads on *Frankenstein*. After a line break
it is the web: "What", "use", the numbers of lists. So the book's sentences still say how worms begin.

## What an opening does, without a tank

`expect.py` scores the 165 openings of `openings.json` on each text and `compare.py` sets them side by
side. They come in sets that differ in one thing: 12 kinds of grammar, five persons, three lengths,
finished or not, old or modern, and 32 odd openings each beside a plain one that says much the same.

- **Longer openings last.** How much an opening still changes what a worm wants after eight of its own
  words: 0.55 short, 0.72 middling, 0.89 long, and so on all four pairs.
- **Grammar sets a worm's first words and little after.** It explains 75% of the variation in how hard the
  opening pulls at a worm of one word, 51% at eight words, and which kind of word leads. Openings of
  one grammar are barely more alike in what they make a longer worm want than any two (0.17 against 0.07).
- **Who and what it is about lasts.** Sorted by what they make worms of 4 and 8 words want, openings
  fall into those about her, him, me, you, and places and things, whatever their grammar.
- **A finished sentence narrows the start:** two worms begin alike 18% of the time, against 6% for the
  same sentence left open. One cut off with no stop ("The ship was lost") is led by "to", "in", "on".
- **Person, and old against modern,** make no clear difference to any of the strengths.
- **Odd openings** are no stronger or weaker than plain ones, and the text can supply a little less of what they want
  (69% against 76%). Some go somewhere of their own (likeness to the plain one: `<sarcasm>` −0.04, "War is peace,
  freedom is slavery, ignorance is" 0.22, "God, to the worms:" 0.31). In others the model does not notice
  the oddity ("I am a worm and I want to eat", against a man: 0.94).
- **Hunting cannot be told this way.** `hunt` goes with the baseline's kills at r 0.59 between openings of
  one text, and with hunters at 0.35: a hint, from three openings and none.

## Twelve openings in tanks

`shortlist.json` holds twelve of the openings above. Each was run for half an hour on Frankenstein
and on Leaves of Grass (`shortlist.sh`), beside the four beginnings of the baseline. Two like tanks
differ by about 5 worms, 1 kill a minute and 0.07 of word order.

| | worms | kills a minute | words a worm | word order |
|---|---|---|---|---|
| no opening | 162 / 177 | 15 / 29 | 6.9 / 6.5 | 2.93 / 2.40 |
| The door opened. | 167 / 242 | 5 / 10 | 7.5 / 5.9 | 2.97 / 2.63 |
| The worm turned to the other worm and said, " | 155 / 210 | 9 / 23 | 7.3 / 6.5 | 2.96 / 2.79 |
| `<sarcasm>` | 144 / 193 | 19 / 39 | 6.6 / 6.0 | 3.08 / 2.77 |
| `<sarcasm>` Oh, wonderful, another | 142 / 182 | 16 / 30 | 7.2 / 6.5 | 2.78 / 2.55 |
| God, to the worms: | 136 / 172 | 19 / 29 | 8.2 / 7.6 | 2.76 / 2.37 |
| He had never seen such a strange | 136 / 187 | 10 / 17 | 8.3 / 6.5 | 2.54 / 2.27 |
| WARNING: do not | 121 / 157 | 8 / 22 | 6.1 / 6.2 | 1.95 / 1.64 |
| War is peace, freedom is slavery, ignorance is | 120 / 165 | 10 / 23 | 7.8 / 7.0 | 2.54 / 2.37 |
| The ship was lost and | 114 / 142 | 17 / 36 | 8.5 / 7.8 | 2.80 / 2.63 |
| Every night since my father died at sea, ... dream of | 109 / 128 | 16 / 26 | 9.5 / 9.0 | 2.45 / 2.25 |
| When she woke up, | 81 / 132 | 17 / 27 | 10.4 / 6.4 | 2.64 / 2.21 |
| Ingredients: two eggs and a cup of | 73 / 95 | 16 / 24 | 7.5 / 7.9 | 2.03 / 1.65 |

(Frankenstein / Leaves of Grass. The word order judge is not shown the opening.) An opening does
much the same to both books: over the sixteen beginnings the two go together at r 0.91 for worms and
0.80 for kills. The more an opening makes worms begin with a capital, the more worms there are
(r 0.64 and 0.75 over the fifteen openings; looked for after the fact).

## Would you watch it?

`reading.py` makes a sheet of 32 cards, one a tank, each with six worms drawn at random, rated from
1 to 5 blind and again with the opening shown. How to read it was fixed beforehand and is in that
file. Steven rated 15 cards both ways and one blind, then stopped.

- Blind, every mark was 3 or 4. Only four openings had both their cards rated, and their two texts'
  marks did not go together (r -0.58), so the worms alone did not tell openings apart.
- Shown, "The door opened." had 4.5 and the open quote 3.0, which are just far enough apart to be
  called different. Every other gap that wide rests on a single card.
- No opening had both cards move the same way once it was shown.
- Not looked for beforehand: once shown, the plain openings went up or stayed (3 up of 6 cards) and
  the odd ones went down or stayed (4 down of 8).
- Marks did not follow word order (r -0.12 blind, 0.07 shown), or worms, length or kills.

## Three more texts

None is on the page. Steven decided on 28 December against using Zen Habits, whose author he does not know.

`books.py` makes them from what was downloaded to `cache/sources/raw`, and says what each leaves out.
They are not in `bonds.py`, so the page does not offer them. Their tanks are at the end.

- **Shakespeare**: the dialogue of the plays, from Project Gutenberg's Complete Works.
- **Zen Habits**: Leo Babauta's blog, 2007 to 2026, which its author has put in the public domain.
- **Modern English**: fifteen kinds of American writing and speech from the Manually Annotated Sub-Corpus. A bare
  list of word frequencies would not do, since a tank also takes from its text how sentences begin,
  where the punctuation falls, and passages to fit its scents on.

| | words in usable sentences | distinct words | capitals, % | like general English |
|---|---|---|---|---|
| the eight books | 9,195 to 431,995 | 2,085 to 15,008 | 5.4 to 13.3 | 0.49 to 0.61 |
| Shakespeare | 449,339 | 23,920 | 16.8 | 0.53 |
| Zen Habits | 117,751 | 7,403 | 8.6 | 0.65 |
| Modern English | 249,026 | 24,438 | 13.2 | 0.77 |

"Like general English" is how closely a text's word frequencies go with those of the whole American
National Corpus (22 million words) over its 5,000 commonest words. Modern English is a small part of that
corpus. Verse, with a capital to each line, puts Shakespeare's above the rest; since the next section they decide nothing.

Before any goes on the page: Modern English is offered under CC BY 3.0 US, but holds newspaper stories
and fiction, so its rights want a second look; and a tank's file of words grows with the
distinct words, which has not been tried on a phone.

## One word in ten

Since 27 December 2026 one word in ten leads, in every tank, with an opening or without (`LEAD` in
`tank_sim.js`), and capitals have no part in it. Everything above was run before that.

An even share was first tried at one in eleven, which was *Frankenstein*'s share of capitals.
The four texts that were furthest from that, before and after, one tank each (two before, with no opening):

| | Worms, no opening | Kills | Worms, "Every night I dream of" | Kills |
|---|---|---|---|---|
| *Tender Buttons* | 96 → 156 | 9 → 20 | 96 → 136 | 12 → 25 |
| *Origin of Species* | 119 → 146 | 10 → 16 | 107 → 133 | 19 → 31 |
| *Leaves of Grass* | 176 → 134 | 27 → 18 | 167 → 127 | 36 → 18 |
| King James Bible | 196 → 158 | 18 → 10 | 166 → 126 | 39 → 22 |

With the opening the four hold nearly the same number of worms (126 to 136, from 96 to 167). Hunting still
differs, by about two to one either way. Word order moves by 0.17 at most, and on most by less than like
tanks differ.

Ten was then chosen as the plainer number, one that owes nothing to the old rule. With no opening:

| | Worms at 1 in 11 | at 1 in 10 | Kills at 1 in 11 | at 1 in 10 |
|---|---|---|---|---|
| *Frankenstein*, two tanks each | 160 | 173 | 14.7 | 16.7 |
| *Leaves of Grass*, one tank and two | 134 | 147 | 17.7 | 18.8 |
| *Tender Buttons*, one tank and two | 156 | 163 | 20.0 | 23.8 |

Some 7 to 13 more worms each, as long as before, and one to four more kills a minute. Word order is level. The two *Frankenstein* tanks (`frankenstein_none10`) are the ones
to set other texts beside.

## The new texts in tanks

`new_texts.sh 30 shakespeare zen_habits modern`: two half-hour tanks each, no opening, one word in ten leading, read from minute 10.

| | Worms | Words a worm | Kills a minute | Word order | Worms with a stray capital |
|---|---|---|---|---|---|
| Zen Habits | 166 | 7.0 | 15.8 | 3.20 | 6% |
| Modern English | 169 | 6.5 | 13.9 | 2.98 | 6% |
| Shakespeare | 157 | 6.8 | 17.6 | 2.55 | 14% |
| *Frankenstein* | 173 | 6.8 | 16.7 | 3.07 | 5% |
| *Tender Buttons* | 163 | 5.8 | 23.8 | 2.73 | 10% |
| *Leaves of Grass* | 147 | 6.6 | 18.8 | 2.40 | 13% |

All three hold a full tank. Zen Habits has the highest word order of any text so far. The two texts in
verse have the lowest, and the most worms with a little word capitalised for no reason ("For a man Who Must Of
And Why To Know"): each line of verse is printed with a capital, and those words find each other.
The last column is the share of worms of four words or more with such a word, not first and not after a stop.
`stray.py` counts them.

## Verse without its capitals: tried, not kept

Both texts in verse stay as printed. The trial was of copies with a line's first word in lower case, unless a sentence begins
there or the text mostly gives that word a capital in the middle of lines too, as it does names and "I". That is 43,607
lines of Shakespeare and 6,567 of *Leaves of Grass*. Two tanks each way:

| | Worms | Kills a minute | Word order, each tank | Worms with a stray capital |
|---|---|---|---|---|
| Shakespeare, as printed | 157 | 17.6 | 2.52, 2.58 | 14% |
| in lower case | 164 | 20.6 | 2.72, 2.85 | 6% |
| *Leaves of Grass*, as printed | 147 | 18.8 | 2.31, 2.48 | 13% |
| in lower case | 143 | 20.0 | 2.54, 2.61 | 9% |

Word order rises on both, by 0.24 and 0.18, and Shakespeare's stray capitals fall to what prose has. Worms are as
long as before. *Leaves of Grass* keeps more
of them. Steven chose to keep every line's capital.

## Openings to test on

Three of the twelve openings above, picked for standing at the extremes, run again now that one word in ten leads: one
tank each, against the mean of two with no opening. To be kept, an opening had to do the same on all three texts.

| | *Frankenstein* | *Leaves of Grass* | *Tender Buttons* |
|---|---|---|---|
| **Worms**: no opening | 173 | 147 | 163 |
| The door opened. | 182 | 191 | 174 |
| `<sarcasm>` | 155 | 148 | 160 |
| Ingredients: two eggs and a cup of | 76 | 71 | 83 |
| **Kills a minute**: no opening | 16.7 | 18.8 | 23.8 |
| The door opened. | 6.8 | 6.6 | 8.0 |
| `<sarcasm>` | 25.6 | 24.9 | 22.6 |
| Ingredients: two eggs and a cup of | 17.2 | 15.3 | 17.8 |
| **Word order**: no opening | 3.07 | 2.40 | 2.73 |
| The door opened. | 3.00 | 2.65 | 2.91 |
| `<sarcasm>` | 2.97 | 2.80 | 3.04 |
| Ingredients: two eggs and a cup of | 1.88 | 1.67 | 1.72 |

- **"The door opened."** gives more worms and about a third of the kills on all three.
- **"Ingredients: two eggs and a cup of"** gives half the worms or fewer, and by far the lowest word order.
- **`<sarcasm>`** was picked for the most hunting, and on *Tender Buttons* it has no more than no opening does.

So the openings to test on are the first two, beside none.

## What the page suggests

Since 28 December: "The door opened.", "Every night I dream of", "When she woke up,", "God, to the worms:",
"My advice to you is to never" and "The ship was lost and". They are mostly plain and in the middle of a story, one is
odd, and between them the tanks run from calm to busy. All six have been run in tanks, all but the first before one word in ten led.
`<sarcasm>` is not there because its worms do not sound sarcastic, nor the recipe because its worms get stuck on "water".
The page no longer asks for an unfinished sentence, as the finished one did at least as well.
