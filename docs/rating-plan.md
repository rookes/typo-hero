# Plan: ratings on a steady scale

A typo's rating should say where it stands among others, not repeat an opinion about it. Two things change: spot checks compare two typos, and a curve spreads the ratings over the scale in set shares. Steps 1 to 3 are done for Cantonese, but for strange typos. The figures below are from before them, unless they say otherwise.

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
- **Strange typos go first.** They are held back by how unlikely a person is to make them (see "Strange typos"), never by a list of single cases. That moves the shares, so it came before the curve is fitted.
- **Where a level runs short,** add a rule or loosen one that makes good typos there. Never raise ratings to fill it.

## Steps

Each step is a pull request of its own.

1. **Compare.** Someone who knows Cantonese says which of two typos is harder to spot, in their lines, without seeing the pack's ratings. The first batch has 169 typos in 270 pairs, and it is done (see "What the answers say"). Twenty pairs came back later with their sides swapped, to show how steady the answers are.
2. **Set the order.** Done for Cantonese: the pack agrees with 136 of the 175 decided pairs (78%), up from 84 (48%). For typos kept out of the fitting, about 75%. See "The new order".
3. **Compare in tests.** Done in the same change, since a new order breaks tests of single ratings. Done since: strange typos are kept to the easiest fruits, and what is no typo at all is no longer offered.
4. **Add the curve.** Add `scale`, its line in the lab, the script, and the tests of shares and supply. Tune what depends on the scale in the same pull request (see below).
5. **Do the same for English and Bulgarian,** when someone can compare typos in them.

## What the answers say

All 270 pairs of the first batch are answered, by one person who knows Cantonese well. One typo was judged harder in 175 of them (the 20 repeats aside), 11 could not be compared, and the rest were too close to call.

- **The answers are steady.** Of the 20 pairs that came back swapped, 15 got the same answer. The other five moved between "too close" and a choice, and none was turned round.
- **The pack's order is no better than chance.** It agreed on 83 of the 175 (47%), and on 48 of the 88 where neither typo was strange.
- **A few plain facts do much better.** A model of eight of them picked the harder typo about 75% of the time, for typos it had not been fitted on. The same facts count for every kind: knowing the kind as well added nothing.

What makes a typo harder, the strongest first:

| Fact                                               | Effect                                                               |
| -------------------------------------------------- | -------------------------------------------------------------------- |
| Two characters added, or two left out              | Much easier. Such typos were harder in 1 of 24 pairs, and in 0 of 10 |
| How rare the right text is                         | The rarer, the harder                                                |
| How long the line is                               | The longer, the harder. The pack leaves this to the segment's rating |
| How unlike the two look, and how unlike they sound | The more unlike, the easier                                          |
| How near the start it is                           | Easier near the start                                                |

By kind, the pack rates added words far too high, and dropped words and careless slips somewhat too high. It rates Simplified forms far too low, and misheard words somewhat too low. Much of that is because each kind has its own base and its own choice of factors: the rarity of the right text counts for lookalikes, but not for dropped words.

**Known words made no clear difference.** Five pairs made the same slip alone and inside a longer word. Three were too close to call, and in two the one inside the word was harder (人→入 and 買→賣, where 購買 is also a rarer word). So no factor is added for it. What looked like one may be that words everyone knows are common, which the rarity of the right text already counts.

## The new order

Every Cantonese kind now rates by one list of facts (`slipDifficulty`), plus where the typo is and how long its line is. Kinds and rules have no numbers of their own, except English words and a word said twice, which the comparisons did not ask about.

**Play stays much as it was,** on purpose: the mean rating of a planted typo is 2.8, and the fruits come in nearly the same shares. Climbs with a Durian went from 18 to 24%. What changed is which typos come up. Added words of two characters went from 8% of typos to almost none.

**Clear answers it still misses:** 係→系 should be harder than 係→喺 and 瞓→訓; 笪→達 than 笪→撻; 冇→有 than a dropped 唔; 喇→嗱 than 佢→渠; and 人→入 inside 客人 than alone. These are in the tests' longer list, not the short one. Look at them again when there are more comparisons.

## Strange typos

A strange typo is one that a person is unlikely to make. That is all the flagged ones have in common, and the reasons differ. It is a fair check for a beginner, and a nuisance to anyone else, as most are plain at once.

**Likely and hard are two questions.** Of 167 typos, 41 were flagged. Beside one that was not, a strange typo was easier in 63 pairs, but harder in 8. So how likely a typo is does not go into its rating.

**Why one is unlikely.** People slip in a few ways: they mishear, pick the wrong character for a sound, take one shape for another, skip or repeat a small word, or write the form they are used to. A typo is unlikely when none of these leads to it, or only a weak one. These signs were found in the flagged ones:

| Sign                                                | Flagged   | Examples                |
| --------------------------------------------------- | --------- | ----------------------- |
| Two characters added where there were none          | 8 of 9    | 如果, 真係, 冇事        |
| A mishearing that does not sound close (0.12 up)    | 6 of 7    | 歷史→領事, 送→衝        |
| A particle swapped for one that is hardly used      | 4 of 5    | 啦→嗱, 喎→啝            |
| A lookalike that does not look very alike (0.28 up) | 9 of 16   | 果→男, 通→過            |
| Two characters left out                             | 2 of 5    | 做咩, 真係              |
| None of these                                       | 12 of 125 | 月→粵, 先至→一定, 細→誓 |

- **Mishearings are done.** Two faults made most of them. A word was tried with every reading of its characters, so 假期 passed for 搞基 by way of readings it never has. And a slip by sound alone could be too far off. Now each syllable may be one small step away (餐→山, or only the tone), and further only when something else confuses the two: they are used alike (就→又) or look alike. All seven flagged slips of this sort are gone, and two that seemed fine.
- **Lookalikes are done.** Two tests let in pairs that look nothing alike: a blur, to which 正 and 王 are both a stack of bars, and a shared part, which let 幸 pass for 執. Now the strokes must run the same way in each part of the square, and the rest was settled by asking (see "Which characters look alike").
- **Kept by fruit, not by rating.** A strange typo is planted only in Kumquat and Lychee, whatever it rates (`upToLevel: 2`). Most rate about 1 anyway, but nothing holds them to it. The signs are in the Cantonese pack's `rules/strange.ts`:
  - two characters or more at once, put in, left out or swapped;
  - a pair that looks only somewhat alike (果→男).
- **Only characters people write.** A mishearing could bring in one that the subtitles hardly use, such as 虍 for 虎. Now it must be as common as any other typo by sound. Nor is a word written as a particle that sounds or looks like it (嗬 for 可, 喎 for 過), but for 嘅, 呢 and 咩, which are everyday words too.
- **Some flagged ones have no sign yet:** 月→粵, 先→仙, 細→誓 (which breaks the set phrase 由細到大), 以→已 and 垃→立. They are left as they are.
- **Keep the number of characters.** One character is one syllable, so a slip that keeps the count is both likelier and harder to see.

**Not typos at all.** These are left alone:

- **Forms people choose freely between:** 畀 and 俾, 撳 and 㩒, 瀰漫 and 彌漫. The CantoCaptions standard accepts both.
- **Cries,** such as 嘿 and 哎吔, get no typos of sound or shape.
- **Particles that end a clause.** The standard says how to write each one, but they are better kept apart, in Last Word. So they are treated like names: nothing changes, adds or takes away one. That goes inside a line too, as in 嚟啦嚟啦, but the 啦 of 啦啦聲 is part of a word.
- **Names.** Each is also read as one word. 多啦A夢 used to join the word before it, so 最 was added for the sake of 最多.
- **Words the dictionary writes in several ways,** such as 盡快 and 儘快, 成份 and 成分, or 櫈 and 凳. The CantoCaptions conventions come first: what they choose between is still a mistake (唔只 for 唔止, 番 for 返), and so are 仲 as 重 and the mix-ups the pack plants on purpose.

**A hundred typos, judged.** The same person then went through 100 typos that games had planted. They found 84 fine, 3 fit only for easy fruits and 10 no good at all. They had no say on the other 3.

- **Leaving out a character is always fair.** All 29 of those were fine.
- **Added words were the weak spot.** How well the line still read told the odd ones from the fine ones no better than chance. How often people say the word beside its neighbors did: with the rules below, a fine one came out ahead 79% of the time. No limit on it works, as one that stops half of the odd ones also stops a quarter of the fine ones. So it only makes a word likelier to be added (`R.asOftenAsSaid`).
- **A verb and its affixes stay together.** Nothing but another affix goes between 食 and 到 or 唔到, 睇 and 下, or 細 and 啲, and an affix is only added after a verb or an adjective. 阿 and 第 keep the word after them.
- **Some words are never added:** numbers, as in 三, and 話, which is only believable in place of another word. 乜 and 等 are left to the easiest fruits. Particles are never added anywhere, 𠻹 included; only 嘅 is, where it joins words.
- **What counts is whether a person would make it,** not whether the line is still good grammar. It is a typo, after all.
- **Words are spelled as the subtitles spell them.** The dictionary takes 咁 and 噉 for one word, and 嘅 and 𠸏, so it used to add 噉 where people say 咁, and wrote 嘅嘢 as 𠸏嘢. It now counts each form on its own.
- **A few swaps are never made,** as nobody would take one for the other: 唔→嘈, 冇事→務使, 白→蔔 and 遲→之.

## Which characters look alike

The same person was then shown 340 pairs of characters, and judged 260 of them: 92 are easily taken for each other, 44 only make a check for a beginner, and 124 are not alike.

**Shape does not decide it.** How alike the strokes run was no better than chance at telling the first lot from the last. What two characters share, and where, did better:

| What they share                | Alike | Somewhat | Not alike |
| ------------------------------ | ----- | -------- | --------- |
| The right side (抵/低)         | 28    | 4        | 7         |
| Only the left side (讀/議)     | 2     | 4        | 18        |
| Only 門 or 辶 round the rest   | 2     | 7        | 17        |
| 貝 or 目 at the bottom (費/負) | 8     | 3        | 20        |
| Anything else                  | 41    | 26       | 60        |

(This counts the 247 judged first.) The right side often gives the sound, and so makes a family that people mix up. A radical only says what a character is about.

- **A radical in common is not enough.** Two such characters must look alike as a whole too. That took out pairs the game still had, such as 飲/飽, 貨/賣 and 神/禍.
- **Judgements are data,** and come before any measure: `scripts/judged.ts` in the Cantonese pack.
- **Pairs only somewhat alike are planted only in Kumquat and Lychee,** however they are rated. A rule now names the hardest fruit its typos belong in (`upToLevel`). A few such rules give the easy fruits something of their own. They hold no rating to a number, so they stay true when the scale moves. Strange typos use the same field.

**How common a character is was counted wrongly.** One show could make a word look common: 92% of every 巨 came from one. Now no show counts for more than twice what the others would say. Tried on 38 shows that were left out, the new counts foretell how often a show says a character better (0.87, where 1 is perfect, from 0.81), and far better for words (0.80, from 0.67). Characters known mostly from written Chinese, such as 也 and 許, still seem rarer than they are to a reader.

The limits that go by rarity moved with the counts, so that each still lets in about as many characters.

**No bonus for rarer to common.** A slip that turns a less common character into a common one is said to be trickier. The ratings have that already, since a typo is easier the more everyday the right character is. With the new counts, a bonus on top explained none of the answers that were left.

## Halves the other way round

够 for 夠 is a good typo: the two halves swap places, and the eye passes over it. It used to rate a 1, because the two shapes, laid over each other, are unlike. A Simplified form with its halves swapped now counts as alike, so it rates above 幫→帮, as the answers say.

## The tests

- **Comparisons** are a file (`comparisons.ts` in the pack's tests): two typos in their lines, the harder one first. Only lines from the public samples, or written for the purpose, are in it. It holds pairs that were clearly decided, and that got the same answer if they came back. The test compares sums, not ratings, since two ratings may round to the same tenth.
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

The first batch asked most of these again, without the ratings in sight. The short list of comparisons that must always hold starts here.

**Clear in the answers,** harder first:

- 鍾→鐘 and 事→是; a dropped 嘅 and 太→好; 會→要 and 先至→一定.
- 笪→達 and 笪→撻; 空→兇 in 空殼 and 空→兇 alone.
- 來→来 and 幫→帮; 夠→够 and 幫→帮; 來→来 and 噉→咁.
- 係→系 and 係→喺; 係→系 and 隻→只; an added 到 and an added 如果; 喺→係 and an added 如果.

**Too close to call:** 己→已 and 笪→達; 再→在 and 識→色; 鎖→鎮 and 圓→圖; 人→入 and 喺→係; 喺→係 and 係→系; 來→来 and 夠→够.

**Changed by the answers:**

- Everyday characters mixed up with one another (係→喺) are no harder than a beginner's simpler ones (係→系). The pack rates them a level apart.
- 再→在 is not harder than 識→色.
- 瀰→彌, once among the hardest, is no typo: 彌漫 is accepted too.
- 垃→立 is very hard where 垃 stands alone, but no one could tell without the picture, so it was flagged as strange.

**Said while tuning, and not asked again:**

- From harder to easier: 孤→狐, 瞌→蓋, 鍾→鐘, 蓋→瞌.
- 圓→圖, 鳥→烏 and 土→士 are harder than 入→人, which is harder than 大→太.
- A word dropped from a phrase of two characters is plain. 喎→過 at the end of a line is about as plain as a typo gets.
