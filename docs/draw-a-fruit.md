# Draw a fruit

Typo Hero shows each level of difficulty as a fruit. All ten follow this guide, so any five look like one set. The drawings are in `packages/ui/src/lib/fruit-art.ts`, and `Fruit.svelte` beside it, in `ui/`, mixes the paints.

## The style

A fruit looks like a sticker drawn with a brush: a thick, dark outline, clean curves, and one light. The helpers named here hold the numbers. Use them rather than numbers of your own, so that a change reaches every fruit.

1. **The box** is 48 by 48. The fruit stands near the bottom and, with its stem and leaves, fills it in at least one direction. The outline may pass the edge by 1.5 at most.
2. **The light** comes from the upper left, for every part.
3. **The outline** goes around everything (`skin`, or `outline` for an odd shape). It is 1.3 wide in the light and swells to 3.1 in the shade. Stems and leaves have a finer one, from 1 to 1.9. Corners are round.
4. **The ink** is the fruit's own color, nearly black, and never plain black. All inks are equally dark but the mangosteen's.
5. **The skin** grows darker away from the light, toward a color as rich as its own rather than toward gray.
6. **The shadow** (`shadow`) is a crescent with a clean edge along the lower right, 3.4 deep. Every fruit has one, whatever its shape.
7. **The light on it** (`lights`, or `light` for an odd shape) has three parts: a curved window at the upper left, a spot under the window, and a faint streak thrown back inside the shadow. White is for the first two alone.
8. **Markings** say which fruit it is, one kind for each. They follow its round form, stop at its edge (`onSkin`) and stay out of the window's way.
9. **Curves** come from a few points (`blob`, `brush`). Lines have a changing width and end in a tip or a round end. Nothing is drawn with a straight line or an even stroke.
10. **Stems and leaves** (`twig`, `leaf`) are the same green for all. A leaf has a dark half and a pale rib that thins to its tip. Two leaves at most.

## Sizes

| Level                | 1   | 2    | 3    | 4    | 5   |
| -------------------- | --- | ---- | ---- | ---- | --- |
| Share of the largest | 0.7 | 0.72 | 0.74 | 0.86 | 1   |

The first three are about the same, and the two hardest stand out. Draw every fruit to fill the box, and `Fruit.svelte` sizes it.

## The fruits

| Fruit      | Shape                                  | Marking                                           | Stem and leaves                | Take care                                                                                            |
| ---------- | -------------------------------------- | ------------------------------------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Cherry     | Two hearts, the front one lower        | A dark hollow at each stem                        | Two long stems, one leaf       | Each has its own light. Stems need width, or the outline eats them                                   |
| Plum       | Round, with a dip at the top           | One crease, off the middle                        | Short stem, leaf to the left   | The skin is darker on the crease's right                                                             |
| Lemon      | Leaning, with a blunt tip at each end  | A few wide pores                                  | Stub at the upper right        | The lower tip must stay wide enough for skin inside its outline                                      |
| Orange     | Nearly a circle                        | Fine pores on the shaded side, a star at the stem | Short stem, leaf to the right  | No pores near the window                                                                             |
| Watermelon | Wide oval                              | Six wavy stripes, meeting at the stem             | A curled stem, no leaf         | Stripes narrow toward the edges                                                                      |
| Kumquat    | Tall egg                               | Fine pores on the shaded side                     | Two leaves, spread like wings  | The height and the leaves tell it from an orange                                                     |
| Lychee     | Round, with a scalloped edge           | Rows of bumps, each with its own light            | Bent stem, leaf to the right   | Bumps narrow toward the edges                                                                        |
| Mangosteen | Wide and low                           | None: the cap and its shadow are enough           | Three thick petals, stout stem | Very dark skin. The light sits below the cap, with the spot under it                                 |
| Mango      | A leaning, full curve to a blunt point | A red blush at the upper right                    | Short stem, leaf to the right  | The blush fades, with no edge                                                                        |
| Durian     | Round, with 15 thorns around it        | Rings of thorns that face us                      | A stout stem behind, no leaf   | One outline around all thorns, and one shadow over them. Thorns are cones with a lit and a dark side |

## Add one

1. Add its name to `FRUITS` in the core, to the messages, and a color to each theme.
2. Draw it in `fruit-art.ts`. Give its ink's hue and the color it darkens toward in `Fruit.svelte`.
3. Add its row above.
4. Look at it large, then at 30 pixels, in light and dark, beside the other nine.

`packages/ui/test/fruit-art.test.ts` checks that each has the outline, the shadow and the light, and fits the box.
