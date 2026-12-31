# Do the tank's joints read well to a reader?

Every measure of coherence here so far is a language model's probability. The tank goes by
Pythia's; `../coherence/` goes by Qwen's and Gemma's. The same joints scored by all of them
with the tank's own formula (23 December 2026) show that Pythia calls 0.3% of the tank's joints
weak where the larger models call 24 to 29% weak. A larger model of the same kind cannot say
whether the formula is right. A reader might.

## In short

- **Pythia lets through joints that read badly, and its score does not say which.** Among the
  tank's joints its bond has no link with how well they read (rank correlation 0.05). For
  SmolLM2, Qwen and Gemma it is 0.31 to 0.36, and the smallest of them does as well as the largest.
- **The larger models are right about the direction and too harsh.** Joints both call weak rate
  lower than those all three call strong (3.3 against 4.1), but two thirds of them read passably.
- **The tank reads worse than the book and far better than chance:** 3.9 of 5, against 5.0 and 1.8.
- **For about a quarter of the tank's joints the question has no answer:** Steven found the text
  before them too broken already. Claude never once said so.

These are Claude's ratings but for the last. It agrees with Steven only moderately on the tank's own
joints, so take them as a rough guide.

## Results

23 December 2026, with 95% ranges.

| Mean rating, 1 to 5 | Claude, 200 joints | Steven, the 42 of 50 he could judge |
|---|---|---|
| Weak by both Qwen and Gemma | 3.26 (2.99 to 3.52) | 3.75 (3.17 to 4.33) |
| Weak by one | 3.50 (3.14 to 3.86) | 3.50 (2.50 to 4.33) |
| Strong by all three | 4.10 (3.84 to 4.36) | 3.88 (2.88 to 4.75) |
| The whole tank | 3.86 (3.66 to 4.04) | 3.78 (3.08 to 4.37) |
| The book | 4.97 (4.91 to 5.00) | 4.75 (4.25 to 5.00) |
| Grafts | 1.79 (1.42 to 2.22) | 2.88 (2.00 to 3.75) |

| Rank correlation of bond with Claude's rating | The tank's joints | All 200 |
|---|---|---|
| Pythia | 0.05 (-0.13 to 0.24) | 0.28 |
| SmolLM2 | 0.34 (0.15 to 0.52) | 0.61 |
| Qwen 0.5B | 0.36 (0.20 to 0.51) | 0.60 |
| Gemma 2 2B | 0.31 (0.13 to 0.49) | 0.57 |

- **Claude and Steven** agree at 0.63 (0.42 to 0.80) over the 42, which passes the mark set below,
  though barely, and much of it is telling book from graft. Over the tank's 26 it is 0.39 (-0.01 to
  0.72). Steven's own ratings are too few to tell the kinds of tank joint apart.
- **Where they differ** is partly what each lets pass. To Steven an odd or silly meaning is no
  fault, bad grammar is, and a contradiction is in between. The question did not say so.
- **Pythia's figure is low partly because the tank chose these joints by it:** nearly all are past
  its line already. It says that a higher score past that line means nothing to a reader.
- **Can't say:** 8 of Steven's 50, all the tank's, which stands for 23% of its joints. Six of the 8
  have an earlier joint that Qwen calls weak, against a quarter of the rest. They are also twice as
  long, and with 8 the two cannot be told apart.

## The test

200 joints, each shown as the tank judges it: all the words before the joint, a bar, and up to
three words after. Two readers say from 1 to 5 how well the second part follows from the first,
or that they can't say, because the text before the bar is already too broken.

| Kind | Joints | On Steven's sheet |
|---|---|---|
| Tank, strong by Pythia, weak by both Qwen and Gemma | 60 | 15 |
| Tank, strong by Pythia, weak by one of them | 35 | 9 |
| Tank, strong by all three | 45 | 10 |
| The book's own | 30 | 8 |
| Random grafts | 30 | 8 |

- **The tank's joints** are of living worms in three half-hour tanks of *Frankenstein* on Pythia.
  In figures for the whole tank each counts for as many as it stands for. The 4 joints in
  1,200 that Pythia itself calls weak are left out.
- **The controls** have the same lengths on each side as the tank's joints.
- **Claude** (Opus 5.6) reads all 200 in batches of 50, three times in different orders, with no
  tools, files or memory and no word of where the lines come from.
- **Steven** rates 50 without seeing which kind a line is or what Claude said.
- **"Can't say"** was his idea of what was wrong with the first version, after 12 ratings: once
  the text is garbled there is no telling a good joint from a bad one. His 12 were carried over
  and Claude read all 200 again. By Qwen and Gemma together, some 36% of the tank's joints have
  a weak joint somewhere before them. Such joints are not taken out beforehand, since the models
  would then choose the test they are marked by.

## How it will be read

Settled before Claude's ratings of the tank's joints were looked at. A joint a reader can't
judge is left out of that reader's figures and counted apart; for Claude that takes two readings
of the three.

1. **Can Claude stand in for a person?** Yes if its rank correlation with Steven is 0.6 or more
   over the joints both can judge. Under 0.4, only Steven's own ratings count.
2. **Are the larger models right about the joints Pythia lets through?** Yes if "weak by both"
   rates clearly below "strong by all three" and nearer the grafts than the book.
3. **Does the tank read worse than the book?** The whole tank's mean rating against the book's.
4. **Which model's bond goes best with a reader?** Rank correlation over the tank's joints. If
   none is much good, the fault is in the formula and not in the size of the model.
5. **How often does a joint's strength mean nothing to a reader?** The share of the tank's joints
   that each can't judge.

## What it cannot say

- Claude has surely read *Frankenstein*, and may rate the book's own joints high for that.
- One person and one book. Fewer than 50 joints settle whether the two readers agree, not much else.
- It is about single joints, not about whether a whole worm holds a thought.

## The second test: whole strings

**In short**

- **The page's list order shows no sign of following how well a worm hangs together.** Between worms
  of one length, Pythia's sum picks Claude's choice 57% of the time and Steven's 41%, neither of
  them clear of a coin's 50%.
- **The plain probability of the next word finds the first wrong word better than the bond** here, for
  both readers and with all three models. On fresh worms the lead was smaller: see the third test.
- **With Pythia nearly all of that is common words:** knowing only how usual each word is does
  almost as well. SmolLM2 and Qwen add something of their own.
- **No better order for the list is shown yet.** SmolLM2's sum suits Claude better than today's
  order does, but with Steven it does no better than a coin.

Steven's idea, 23 December 2026, for two uses: a better order for the page's list of worms, and
finding the first place where a string goes wrong. The list went by "fit", then a worm's bonds added
up, and that is nearly its length: over 425 worms at one moment of three tanks the two orders
agree at 0.91, and Pythia finds no weak joint in 98% of worms (SmolLM2 finds none in 34%).

240 pairs of strings with the same number of words, so that length plays no part. For each: which
hangs together better, A, B or equal; then the first word where each goes wrong, such that what
is left when it is cut there is sound though perhaps unfinished. By Steven's definition: an odd or
silly meaning is no fault, bad grammar is, and contradicting itself is in between.

| Kind | Pairs | On Steven's sheet |
|---|---|---|
| Living worms at random, longer ones likelier | 105 | 13 |
| Living worms that the four scores below are divided over | 105 | 13 |
| Two of the book's sentences, one with a break planted in it | 30 | 4 |

Claude reads all of them twice, sides swapped the second time; two readings that differ count as
equal. Some planted breaks happen to read well, and there "equal" is right.

**The four scores**, all from a worm's bonds: Pythia's sum (the list today), Pythia's worst joint,
SmolLM2's sum, and the words before SmolLM2's first weak joint. Any others shown are extra, and
with this many a good one may be luck.

**How it will be read**, settled before the answers on worms were looked at:

1. Claude can stand in for Steven if they make the same choice in 75% or more of the worm pairs
   where both chose a side.
2. A score is better than today's if it picks Claude's choice more often over the random pairs,
   with the 95% range clear of zero, and is not behind today's on Steven's.
3. Pythia is enough for the list if one of its scores picks Claude's choice in two thirds or more
   of the random pairs. If none does, a better list needs another model.
4. Snapping worms at their first weak joint is worth a trial with a model whose bond tells a first
   wrong word from the sound ones before it at 0.75 or more (AUC).

How much the list should favour length is not something this can say.

Since 30 December 2026 the list goes by the average bond, pulled toward the tank's as if each worm
had four more joints of average strength. Over 901 worms of six saved tanks its rank correlation with
length is 0.01, against 0.91 for the sum. Between worms of one length the order is as it was, so what
follows about Pythia's sum holds for it too.

**What came of it** (95% ranges). Share of a reader's choices that each score matches:

| Score | Claude, random pairs | Claude, against the list | Steven, all 22 worm pairs he chose in |
|---|---|---|---|
| Pythia, sum: the list today | 0.57 (0.45 to 0.69) | | 0.41 (0.23 to 0.59) |
| Pythia, worst joint | 0.49 (0.37 to 0.61) | -0.07 (-0.21 to 0.06) | 0.45 |
| SmolLM2, sum | 0.76 (0.66 to 0.85) | +0.19 (0.04 to 0.34) | 0.45 (0.27 to 0.64) |
| SmolLM2, words before its first weak joint | 0.66 (0.56 to 0.75) | +0.09 (-0.07 to 0.25) | 0.48 |
| Extra: Pythia, plain likelihood | 0.69 (0.57 to 0.79) | +0.12 (-0.04 to 0.27) | 0.64 (0.45 to 0.82) |
| Extra: how usual the words are, nothing else | 0.61 (0.49 to 0.73) | +0.04 (-0.12 to 0.22) | 0.55 |

Telling a first wrong word from the sound ones before it (AUC; Claude's 267 marks, Steven's 25):

| | Pythia | SmolLM2 | Qwen |
|---|---|---|---|
| The bond, as the tank has it | 0.60, 0.58 | 0.70, 0.72 | 0.69, 0.70 |
| Plain log-probability of the word | 0.75, 0.78 | 0.81, 0.83 | 0.80, 0.85 |
| How usual the word is, nothing else | 0.72, 0.75 | 0.71, 0.75 | 0.72, 0.74 |

By the rules above:

1. **Claude for Steven: passes, thinly.** The same choice in 11 of the 14 pairs where both chose. But
   Claude is the more lenient: it sees only half the faults he marks (26 of 50, counting its two
   readings), and calls 65% of the random worms sound where he calls 46%. When it does mark a fault he
   agrees 26 times of 31.
2. **Better than today's: SmolLM2's sum passes to the letter.** With Steven it only ties with a score
   that is itself no better than a coin, so it is not enough to change the list on.
3. **Pythia enough: no.** Neither of its two scores comes near. Its plain likelihood gets over the
   line, but as an extra, and mostly by common words.
4. **Snapping at the first weak joint: not by the bond,** which no model brings to 0.75. By plain
   log-probability SmolLM2 and Qwen pass, which wants confirming on fresh pairs, since it was an extra.

- **Steven marked the last sound word** and not the first wrong one, as he said afterwards. One is
  added to his marks here; `answers.json` has what he clicked. His choices are not touched by it.
- **Claude now and then refused to read a batch**, and answered when asked again.

## The third test: does plain probability find the break?

**Rules settled 23 December 2026, before Claude read a string.** That plain probability beats the
bond at finding a first wrong word was an extra in the second test, one of many figures looked at, so
it is tried again on 450 worms from two tanks that no test here had drawn on (`frank_lies`, seeds 41
and 42, today's rules), none sharing four words running with an earlier one. Claude alone marks the
first wrong word of each, twice, among 50 of the book's sentences, half with a break planted.

1. **Confirmed** if plain probability tells first wrong words from sound ones better than the bond,
   with the 95% range of the difference clear of zero, under all three models.
2. **Good enough to snap by** at 0.75 or more (AUC), the line set before.
3. **More than common words** if it beats how usual the word is by 0.05 or more, range clear of zero.
4. What it would mean in a tank: cut-offs taken from the second test alone, where they flag 10% of
   the sound words, and how many of the first wrong words each then catches here.

Claude marks about half the faults Steven does, so a fault here is one that Claude sees.

**What came of it.** Not confirmed by rule 1, and no reason to change how worms snap. Claude marked 209
first wrong words over two readings and found 77% of the worms sound. AUC, with the lead of plain
probability and its 95% range:

| | Pythia | SmolLM2 | Qwen |
|---|---|---|---|
| Plain probability | 0.70 | 0.78 | 0.77 |
| The bond | 0.58, +0.12 (0.05 to 0.19) | 0.72, +0.07 (0.02 to 0.11) | 0.73, +0.05 (-0.00 to 0.09) |
| How usual the word is | 0.69, +0.01 (-0.01 to 0.04) | 0.68, +0.10 (0.07 to 0.13) | 0.68, +0.10 (0.07 to 0.13) |
| First wrong words caught, plain / bond | 24% / 15% | 34% / 23% | 36% / 34% |
| Sound words flagged, plain / bond | 9% / 9% | 9% / 9% | 9% / 10% |
| Sound words flagged for each wrong one caught, plain / bond | 10 / 16 | 7 / 10 | 7 / 8 |

1. **Confirmed: no,** by a hair. The lead holds with Pythia and SmolLM2; with Qwen its range touches
   zero. It is smaller everywhere than in the second test.
2. **Good enough to snap by:** SmolLM2 and Qwen are over the line, Pythia is not. But the line was too
   low for the purpose. Wrong words are few (4% of those looked at), so even the best cut-off breaks
   some seven sound joints for each bad one.
3. **More than common words:** SmolLM2 and Qwen yes, Pythia no. Snapping by Pythia's plain probability
   would be snapping at uncommon words, and favouring common ones was tried in the tank before and
   made for no better order ([Rarity](../language_model.md)).

Looked at afterwards, so extra:

- **Part of the lead is where the mark falls.** The bond looks three words ahead, and a string is often
  past saving only a word or two after the bad join: of 36 marks on planted breaks 14 are at the join,
  18 one word on and 4 two. Taking the weaker of the marked joint and the one before it, the bond has
  0.73 with SmolLM2 and 0.76 with Qwen, against 0.75 for plain probability with both.
- **The credit for rarity is not what holds the bond back,** except with Pythia. The bond with only the
  next word, rarity credited as ever, has 0.79 with SmolLM2 and 0.77 with Qwen, level with plain
  probability; with Pythia 0.55.
- **The planted breaks:** Claude marked a fault in 18 of 25, and most of the other 7 read well by
  chance ("Peace, peace, / to return to Geneva"). It passed all 25 of the book's own.
- **Claude refused some batches** of these strings. Asked again, or in halves, it read them all.

## Running it

`joints.py` scores joints under the four models, `read.py` is the first test, `pairs.py` the
second and `breaks.py` the third; each says how at the top. `items.json` is the 200 joints with
their kinds and `ratings.json` what the readers said; `pairs.json` and `answers.json` are the same
for the second test, `breaks.json` and `breaks_answers.json` for the third.
