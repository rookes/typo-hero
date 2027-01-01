# Plan: ratings on a steady scale

A typo's rating should say where it stands among others, not repeat an opinion about it. Two things change: spot checks compare two typos, and a curve spreads the ratings over the scale in set shares. People's comparisons are being collected first (step 1). Nothing else here is built yet.

## The problem

A rating is a sum of parts that were tuned by eye, cut off at 1 and 5. Over 1,000 lines of Cantonese subtitles:

| Level                                               | 1   | 2   | 3   | 4   | 5   |
| --------------------------------------------------- | --- | --- | --- | --- | --- |
| Typos games would draw if they paid ratings no heed | 45% | 30% | 21% | 3%  | 0%  |
| Typos planted in 200 climbs                         | 5%  | 26% | 50% | 19% | 0%  |

- **The top of the scale is empty.** Next to nothing rates a 5, and half of what rates a 4 is dropped words.
- **The bottom is cut off.** A fifth of all possible typos add up to less than 1, so the scale cannot tell them apart.
- **The tests hold it there.** In the Cantonese pack's tests, about 30 checks hold one typo's rating to a number, and ten more hold the gap between two. Moving the scale breaks them even when every typo keeps its place.

## What decides what

Order and spread are kept apart, so that either can be mended without breaking the other.

1. **The parts give the order.** Factors and their settings add up to a sum, as now. Comparisons test the sum, and nothing else.
2. **The curve gives the spread.** It turns the sum into a rating from 1 to 5. It only ever rises, so it cannot change which of two typos is harder.

## The curve

**The shares** are 10, 25, 30, 25 and 10%, easiest level first. The ends are rare enough to feel special and common enough to be found. Equal shares were tried too: a fifth of all typos would then rate a 5, which says less.

**The sample** is what games would draw if they paid ratings no heed: a kind by the pack's mix, then a typo of that kind by its weight. Counting every possible typo would let added words, which are two fifths of them, decide the scale. Counting what games plant would go round in circles, as they choose by rating.

**The curve is data.** A new pack field, `scale`, lists a few sums with the rating each gets, and ratings between them follow a straight line. A pack without one rates as today, so English does not change until it gets its own. For Cantonese it would be about:

| Sum    | -1.4 | -0.2 | 1.05 | 2.05 | 3.05 | 4.0 |
| ------ | ---- | ---- | ---- | ---- | ---- | --- |
| Rating | 1    | 1.5  | 2.5  | 3.5  | 4.5  | 5   |

`npm run scale -- --pack cantonese` will work the numbers out from the sample library and print them. They are saved by hand, in a pull request, so the scale never moves by itself.

**Each language has its own curve and the same shares.** A 5 then means "among the hardest tenth in this language", whatever the pack.

## Keeping enough typos at every level

A curve only sorts what the rules offer. These are the figures to watch, from the same 1,000 lines with the curve above:

| Level                              | 1   | 2   | 3   | 4   | 5   |
| ---------------------------------- | --- | --- | --- | --- | --- |
| Lines that offer at least one      | 92% | 98% | 97% | 86% | 69% |
| Lines that offer two kinds or more | 63% | 90% | 91% | 81% | 58% |
| Largest kind's share of the level  | 38% | 24% | 24% | 31% | 34% |

- **Few lines have to go without.** A round has about four lines, and nearly every four lines tried (99%) offered three or more typos at level 5.
- **One kind must not own a level.** Dropped words are a third of level 5. The mix by level (`levelMix`) holds them back in play, and the test sets a limit.
- **Strange typos go first.** They are limited by what makes them strange (see "Strange typos"), never by a list of single cases. That shrinks the supply and moves the shares, so it comes before the curve is fitted.
- **Where a level runs short,** add a rule or loosen one that makes good typos there. Never raise ratings to fill it.

## Steps

Each step is a pull request of its own.

1. **Compare.** Someone who knows Cantonese says which of two typos is harder to spot, in their lines, without seeing the pack's ratings. The first batch has 169 typos in 270 pairs, and the first 127 show every typo at least once. The first 86 are answered (see "What the first answers say"). Twenty pairs come back later with their sides swapped, to show how steady the answers are.
2. **Set the order.** Measure how often the pack agrees, by kind and by factor. The swapped pairs give the most that can be hoped for. Then:
   - limit the strange typos, and prefer slips that keep the number of characters;
   - rate a slip inside a known word as easier, and characters with their halves swapped as alike;
   - move typos to another kind, or add a factor, where the causes people gave do not fit;
   - fit the factors' settings to the comparisons, staying near today's where the answers say little. Keep a fifth of the pairs out of the fitting, to check it on;
   - look at 喺→係 and at whole words added, which may be ranked too high (see "A round that felt too easy for its fruit").
3. **Compare in tests.** Replace every check of a single rating (see below). Ratings do not change here.
4. **Add the curve.** Add `scale`, its line in the lab, the script, and the tests of shares and supply. Tune what depends on the scale in the same pull request (see below).
5. **Do the same for English and Bulgarian,** when someone can compare typos in them.

## What the first answers say

These are from 86 pairs, so they may still change. Many pairs were chosen because the pack rates them close together.

- **The pack's order is weak.** One typo was judged harder in 60 pairs, and the pack agreed on 27. Where its sums were more than 1 apart, it agreed on 6 of 10. Another 22 pairs were too close to call, and two could not be compared. Two pairs came back swapped, and got the same answers.
- **Added words of two characters are strange.** Of nine, eight were flagged (如果, 真係, 冇事). Against any other typo, they were harder in 1 pair of 10, where the pack said 9. None of the nine added words of one character was flagged.
- **A strange typo is an easy one.** Beside one that was not flagged, it was easier in 17 pairs and harder in 3. In all, 36 of 144 typos were flagged, 10 of them among 22 lookalikes.
- **Known words are not settled.** A slip inside a longer word and one in a word of its own were each harder 7 times. Those pairs differ in much else, so five new ones change the same character in both places. The pack rates four of the five the same in both, so it takes no account of this yet.

## Strange typos

A strange typo is one nobody would make, such as 靈 written as 晝. It is a fair check for a beginner, and a nuisance to anyone else, as it is plain at once.

- **Only the two easiest fruits get them.** A strange typo that rates above level 2 is not offered at all. One that rates 1 or 2 is planted only in segments that aim for the two easiest fruits.
- **What makes one strange** is worked out from the slip: it puts in two characters where there were none, it puts in a much rarer character (啦 as 嗱), or it is alike in neither sound, looks nor use. The flags show how well that works. The engine needs a new field for it, which a pack's rules or factors can set.
- **Keep the number of characters.** One character is one syllable, so a slip that keeps the count is both likelier and harder to see. An added word is one character long. A swap that changes the count (噉 as 這樣) is rated easier and planted less.
- **Never touch** an interjection, or two forms that are both widely accepted (畀 and 俾, 撳 and 㩒). 喇 and 啦 are hard even for native speakers, so they are left to games about particles.

## Halves the other way round

够 for 夠 is a good typo: the two halves swap places, and the eye passes over it. The pack offers it, as a Simplified form, but rates it a 1. Likeness comes from the blurred shape of the two characters, which calls these unlike (0.58, where 来 for 來 is 0.05). It has done so since at least 0.18. Since 0.21, Proof aims for harder typos, so this one hardly ever comes up.

Lookalikes already count swapped halves as alike (陪 and 部), but Simplified forms do not. Use the same test for both when `forms.json` is built. Two new pairs ask where 夠→够 belongs, beside 來→来 and 幫→帮.

## The tests

- **Comparisons** are a file: two typos in their lines, the harder one first. It holds pairs that were clearly decided, and that got the same answer if they came back. The test compares sums, not ratings, since two ratings may round to the same tenth.
  - A short list must always hold, such as those under "Judgements to keep".
  - Of the rest, a set share must hold. It starts at what the fitted pack reaches, and may only go up.
  - A pair judged too close makes no test. Nor does one that could not be compared.
- **Shares** are tested on every twelfth line of the Cantonese samples, about 420. Each level may be 3 points off its target. Three such sets of lines agreed to within a point, and were within 2.5 points of the larger sample.
- **Supply** is tested on the same lines: at least 55% offer a level 5 (63 to 68% do), and no kind is more than 40% of a level.
- **Whole segments** are compared too: one with subtle typos is a harder fruit than one with plain ones in the same lines.
- **What may still be a number:** the ends of the scale, the shares, and how many typos a line offers.

## What depends on the scale

- **Proof** aims for a mean rating (`segments.typos`). Moving that along the curve, from 1.6–3.8 to 3.0–4.9, keeps the game as it is. Over 200 climbs, the fruit went from 19/22/26/28/5% to 18/22/25/30/5%, and climbs with a Durian from 44 to 40%. A third of the typos then rate a 5.
- **Rush, Clips and Hunt** aim for ratings between 1.25 and 4, and a pack's `reading` counts two fifths of a rating. Both were set on the old scale. Tune them so that the same typos come up as before.
- **`levelMix`** goes by the level aimed for. Those levels now hold other typos, so check each kind's share before and after.
- **`tools/english-snapshot.test.ts`** must not change until step 5.
- **DESIGN.md:** Typo ratings, Segment ratings and Lab.

Keep the way the game plays apart from the new scale: release the curve with play as it is, and make climbs harder or easier later, if that is wanted.

## A round that felt too easy for its fruit

One round rated a Lychee and felt like a Kumquat. Its three typos were plain (你→您 1.0, 喺→係 2.5 and an added 如果 2.6), and the speech was ordinary. There are two likely causes, and the curve alone mends neither:

- **The order.** 喺→係 is a common mix-up of two everyday characters. The added 如果 rates higher because the line still reads well, though a whole word is a lot to add. The answers agree that both are too high: 喺→係 was called about as hard as 係→系 and 人→入, which rate lower, and the added 如果 easier still. Step 2 lowers them.
- **The round.** Reading and hearing gave 1.1 of its 1.8, and a Kumquat ends at 1.5. So plain typos in ordinary speech can hardly ever make one. How hard a clip is to hear is also counted over the whole episode, not the lines played. Step 4 tunes how the round is put together, and a test holds that plain typos in ordinary, clear speech make the easiest fruit.

This is the one place where step 4 should change play on purpose.

## Judgements to keep

People who know Cantonese gave these while tuning. Most are in the first batch, to be asked again without the ratings in sight.

- From harder to easier: 己→已, 孤→狐, 瞌→蓋, 笪→達, 鍾→鐘, 笪→撻, 蓋→瞌. The first is ranked a little high, though it is easy to miss.
- 瀰→彌 is among the hardest. 圓→圖, 鳥→烏 and 土→士 are harder than 入→人, which is harder than 大→太.
- 再→在 is harder than 試→事 and 識→色. 瞓→訓 is about as hard as 係→系.
- 够 for 夠 is tricky.
- A slip inside a known word or set phrase is mostly easier to see than one in a word of a single character.
- A beginner's simpler characters (系, 既, 野) are plain with time to look. Everyday characters mixed up with one another are harder.
- A dropped 嘅 is harder than 太→好, since 嘅 is slurred. A word dropped from a phrase of two characters is plain.
- 垃→立 is very hard where 垃 stands alone, and not in 垃圾. 空→兇 is easy, and harder in 空殼.
- Two characters changed at once are easier to see than one, where the two words sound unlike (先至→一定).
- 喎→過 at the end of a line is about as plain as a typo gets.

Still open, and asked in the first batch: how hard a dropped measure word (隻) is beside a dropped 嘅, and how hard house-style slips (噉→咁, 畀→俾) and Simplified forms that look alike (來→来) should be.
