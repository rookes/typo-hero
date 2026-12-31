# Plan: ratings on a steady scale

This is a plan for later work. None of it is built yet.

## The problem

A typo's rating, from 1 (obvious) to 5 (subtle), is a sum of parts that were tuned by eye. A 3.2 means nothing by itself, so the scale drifts each time a part changes. Many tests hold one typo's rating to a number, such as "at least 3.5". Those numbers are opinions. They make the ratings hard to change, and do not show when the scale as a whole has moved.

## What to change

1. **Spot checks compare two ratings.** A test may say that one typo is harder than another, or that a typo is harder in one line than in another. It never holds a single rating to a number.
2. **Ratings follow a set distribution.** Over a large sample of typos, each part of the scale gets a chosen share. Either the parts are tuned to give that, or a curve turns their sum into the rating. A curve keeps the order of the ratings, so the spot checks hold whatever its shape.
3. **A test keeps the distribution.** It rates the typos of a large sample with fixed seeds, and fails when a share is too far from its target.

## To decide first

- The shape: how large a share each fruit gets.
- What the sample holds: every typo the rules can make, or only those that games plant. Games choose typos by their ratings, so the second would go round in circles.
- Whether each language has a curve of its own. Samples must be free to share, so the test can use the sample libraries.
- What happens to ratings a player sees explained in the lab: the curve needs a line there.

## What depends on the numbers today

- Proof's `segments.typos` and `segments.ratings`, a Rush's stages, and a pack's `reading` all expect the present scale. Tune them again together with the curve.
- Single ratings are held to numbers in `packages/pack-cantonese/test/game.test.ts` (most of them), and in `packages/pack-english/test/pack.test.ts`. "Proof's fruit" and "Proof's typos" in the first hold whole segments to numbers.
- One test there fixes how much easier a typo is at the start of a line, to a tenth. Its order is enough.
- `tools/english-snapshot.test.ts` keeps every English rating. A new scale changes it on purpose.

## Judgements to keep

People who know Cantonese gave these while tuning. They make good comparisons.

- From harder to easier: 己→已, 孤→狐, 瞌→蓋, 笪→達, 鍾→鐘, 笪→撻, 蓋→瞌. The first is ranked a little high, though it is easy to miss.
- 瀰→彌 is among the hardest. 圓→圖, 鳥→烏 and 土→士 are harder than 入→人, which is harder than 大→太.
- 再→在 is harder than 試→事 and 識→色. 瞓→訓 is about as hard as 係→系.
- A beginner's simpler characters (系, 既, 野) are plain with time to look. Everyday characters mixed up with one another are harder.
- A dropped 嘅 is harder than 太→好, since 嘅 is slurred. A word dropped from a phrase of two characters is plain.
- 垃→立 is very hard where 垃 stands alone, and not in 垃圾. 空→兇 is easy, and harder in 空殼.
- Two characters changed at once are easier to see than one, where the two words sound unlike (先至→一定).
- 喎→過 at the end of a line is about as plain as a typo gets.

Still open: how hard a dropped measure word (隻) is beside a dropped 嘅, and how hard house-style slips (噉→咁, 畀→俾) and Simplified forms that look alike (來→来) should be.
