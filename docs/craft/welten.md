# Welten bauen · World craft

**Kurz:** Die Regeln, nach denen R9-SI seine Welten erzeugt und prüft — gelernt aus dem, was Leute, die solche Welten
bauen, frei weitergeben (Vorträge, Artikel, freie Papers, offener Code). Jede Regel hat eine Messung. Was das Spiel
schon erfüllt, ist mit ✓ markiert, was es zum Teil erfüllt mit ◐, was noch offen ist, mit ○. Jede Änderung am Generator kommt hinter eine neue vgen und
wird an diesen Regeln gemessen, mit Bildern vorher und nachher.

**In short:** the rules R9-SI's world generator follows and is measured by, learned from what people who build such
worlds give away for free. Every rule comes with a check. ✓ = the game meets it (since the vgen named), ◐ = in part,
○ = open.

## The checks

| Check | What it measures |
|---|---|
| `node test/vgen_keep.js` | older generator versions unchanged: 64 chunks of vgen 20–23 against recorded hashes |
| `node test/rivers24.js` | rivers above the sea, water rising along a river (network and blocks), water against air near rivers and lakes, pools without a way down, chunk order, time a chunk |
| `node test/aquifer23.js` | fluid against air under ground, inside chunks and across borders; flooded share; time a chunk |
| `node test/towns23.js` | road trenches through water, causeway length, steps per block, roads off the ground, floor over the ground, buildings kept |
| `node lab/tools/slice.js --seed S --vgen V --z Z --x A,B --y C,D` | a vertical cut: caves, aquifers, foundations; water against air marked red |
| `node lab/lab.js compare --seed S --vgen A,B --at X,Z` | two generator versions side by side (map or iso) |
| `node lab/zufall/zufall.js --fam gen-water` | water and lava walls on random chunks |

A threshold marked † is a starting value for 1-block voxels, not taken from a source: tune it on generated output.

## 1 · Water

- ✓ **W1 Every still fluid voxel is held** (vgen 23, caves): no air beside it or under it, only its top may be open.
  Check: fluid faces touching air, not counting tops — 0. Before vgen 23: walls under ground in 17–18 % of chunks.
- ✓ **W2 Water and caves are decided together** (vgen 23): every voxel a carver opens takes its fill from one function of
  its position — a level per jittered 16 × 12 × 16 cell, rock where two cells disagree within 0.75 blocks of their
  bisector. Chunk-independent by construction. Check: W1 across chunk borders — 0.
- ✓ **W3 Rivers flow downhill** (vgen 24, src/shared/gen_rivers.js). The water surface never rises downstream; every
  river ends in the sea or a lake; no loops: a node drains to a neighbour of lower F (the Priority-Flood height: over all
  ways to the sea, the lowest highest point), in a filled hollow a step nearer its way out — F never rises, so a flow
  cannot come back. Check: test/rivers24.js b — 0 rising steps in 89 569 steps of the network over 8 × 8 km of three
  seeds and in 3 551 blocks of generated river. Before: every river a flat canal at sea level, some in slot gorges
  35–42 blocks deep.
- ◐ **W4 Size follows the catchment.** Width ∝ area^~0.37 (w = 3.35·Q^0.54, Q ∝ A^0.69), never narrower downstream;
  meanders only on flats (wavelength 10–14 widths, bend radius 2–3 widths); straight, stepped torrents on steep ground.
  vgen 24: width = 3 + 1.8·√(nodes draining in, counted 8 steps up) — 6 blocks at a source, 13 where 30 nodes drain;
  one or two seeded bends a stretch on any ground; steep stretches fall in steps of 2–3. Open: bends by slope, the width
  exponent.
- ✓ **W5 Lakes sit at their spill height** with one outflow (vgen 24): every hollow of the node grid fills to its F (its
  lowest way out) and drains over that one node; its water lies 5 under the rim and covers only land joined to the lake
  below that level (a breadth-first fill on the 4-block grid — a hollow behind a ridge stays dry); the valleys of other
  rivers keep off its rim, a lower river keeps 4 blocks of land from it. Check: test/rivers24.js d — every pool above the
  sea touches lower water within a step (0 of 37 without).
- ◐ **W6 Waterfalls only at steps, with a pool.** vgen 24: a river falls only at steps of rock (1–3 blocks), never
  steeper than a block in three, so each step has pools of water above and below; no water curtain (W1 holds for rivers:
  test/rivers24.js c — 0). Open: tall falls with deep plunge pools.
- ○ **W7 Coasts:** a concave sea floor (depth = A·x^(2/3), A ≈ 0.1–0.3); sand where the land behind is gentle (< 1:4†),
  cliffs where it is steep; beach width varies (coefficient of variation > 0.3†).

## 2 · Terrain

- ○ **T1 Shape height from a few slow control fields through curves** (continentalness, erosion, peaks-and-valleys),
  not by stacking more noise; biomes from the same fields, so their borders make no height seams.
- ○ **T2 Valleys and ridges run as long lines** (folded or ridged noise, domain warping). Check: ≥ 80 %† of valley
  cells in pieces longer than 2 km.
- ○ **T3 Relief budget.** Mean slope ≈ 4° + 0.014°/m × local relief, levelling off near 30°; a window's mean never
  above 35°. A mountain of relief A needs wavelength ≥ 3.5 A.
- ○ **T4 Cliffs are rare, connected and linear** (1–6 %† of land outside badlands), with scree below at 25–38° that
  flattens downhill. Today: 12.6 % of procedural land is steeper than 45°.
- ○ **T5 Detail follows slope** (each octave damped by the slope so far): flat ground smooth, steep ground rough; wide
  lows, narrow crests (check: lowest 20 % of a window's range covers ≥ 2× the area of the highest 20 %†).
- ○ **T6 Biome borders without tells:** no straight lines, no squareness (border directions not peaking at 0/45/90°),
  neighbouring climates only (no frozen sea beside cherry forest), tree line varying with slope direction. Today: a
  straight ember-canyon edge against snowy forest at (749, −1348)–(824, −1231) in the owner's world; a hard edge of
  the home disc at 750–850 m (cliff share 3 % → 17–22 %).
- ○ **T7 Composition for walking:** three sizes of hill shapes in every 2 × 2 km (big landmarks, medium screens,
  small rhythm); crossing a crest reveals new places; one or two landmarks in a view; summits reward with views.

## 3 · Towns

- ✓ **S1 No road through water as a trench** (vgen 23): a crossing is a stone causeway at the waterline when land comes
  again within 16 steps, otherwise the road ends at the shore. Before: 117 trench points in seven towns.
- ✓ **S2 Roads keep to the ground** (vgen 23): at most a block a step; more than 3 blocks of fill or 2 of cut, or a jump
  in the ground, ends the road. Before: 59 steeper steps, a road point 47 above the ground on a sky isle's rock.
- ✓ **S3 Houses on their ground** (vgen 23): the floor at most 7 over the lowest ground under the walls (8 for a hall),
  foundations down to the ground. Before: up to 49.
- ○ **S4 The site has a reason** (water, flat dry ground and a route crossing meet) **and the form follows the land**:
  a street village on a valley floor, clustered on broad flats, rings on a hill. Today: Fliederfeld's two perfect ring
  roads ignore the land and run into the sea.
- ○ **S5 Old core, younger rings:** small plots and crooked lanes in the centre, bigger plots outward, then gardens and
  fields (Spearman ρ(distance, plot area) ≥ 0.3†).
- ○ **S6 Street hierarchy:** one or two through roads, lanes off them, alleys behind (main 6–10 m†, lanes 3–5 m†); T and
  Y junctions in organic parts; a long straight street ends on a facade or a landmark.
- ○ **S7 Every house faces a street:** door within 3 m of a street or square and facing it (≥ 95 %†); plots
  perpendicular to the street; frontage from a unit of 8.5–15 m, halved or doubled; depth ≥ 2.5× width†.
- ○ **S8 Squares sized for people and enclosed:** a local square 14–21 m across the short side (Alexander); the main
  square no wider than twice its main building's height (Sitte); ≥ 70 %† of its edge facade or wall; streets enter at
  the corners; the well or tree off-centre. Today: a radius-230 town with a plaza of radius 6.
- ○ **S9 Gathering points about 275 m apart**; every door within 200 m† of a square.
- ○ **S10 One to three unique landmarks** per village, visible from the approaches.
- ○ **S11 No twins:** today 40–47 % of a town's buildings share one 21 × 27 footprint.

## 4 · Buildings

- ○ **B1 Scale from the body:** door 2 high, storey 4 floor to floor, rooms ≥ 3 × 3 clear; detail smaller than a metre as
  mini-voxels, never full blocks.
- ○ **B2 One main mass with purposeful annexes;** roofs span the short side (gables ≤ 9–11† wide), deep plans as
  cross-wings or parallel ranges.
- ○ **B3 Base, body, top;** more wall than opening in masonry (voids 15–35 %†), solid corners, windows in a clear rhythm,
  stacked over the ones below, at most two sizes.
- ○ **B4 Depth:** frame on the outer plane, infill a step back, windows recessed with sills; every change of material,
  plane or volume marked by a trim, post or course.
- ○ **B5 Roofs overhang ≥ 1 block** (2 in rain or heat†); pitch by climate and material (thatch and snow 45–63°, temperate
  45°, coast 27°, desert flat with a parapet).
- ○ **B6 Palette:** about three material families plus an accent; shades as ramps, darker low; weathering where water and
  sun act.
- ○ **B7 A family, not clones:** neighbours differ in at least two big features (footprint class, storeys, roof, annexes,
  door side); no duplicates counting rotations and mirrors.

## 5 · What makes a generated world look generated — and how to find it

| Tell | Detect |
|---|---|
| water hanging as walls or ceilings | W1 count; water–air faces by position modulo the region size |
| rivers at sea level everywhere, loops, uphill stretches | W3; share of water surfaces at sea level |
| roads through water, up cliffs, floating | S1, S2 (test/towns23.js) |
| the same texture everywhere, blob mountains | roughness variation per km (CV < 0.3†); range length/width ≈ 1 |
| grid ghosts | direction histograms of slopes, ridges, borders peaking at 0/45/90° |
| identical houses side by side | voxel hash with rotations and mirrors |
| perfect circles and axes ignoring the land | road curvature vs contours; shape vs terrain class across seeds |
| hard edges between regions | statistics jumping across a circle or a border |

## 6 · The next rounds

1. ~~**Rivers that flow** (W3–W6)~~ — done in v0.59 (vgen 24): a downhill river graph on a 64 m lattice, looked up per
   chunk; water surfaces stepping down over rock, never a bare water face; lakes at their spill height; valleys instead
   of slot gorges.
2. **Terrain composition** (T3–T7): fewer, linear cliffs; a soft edge to the home disc; biome borders without lines.
3. **Organic towns** (S4–S11): form from the land, a hierarchy of streets, plots facing them, enclosed squares, landmarks.
4. **A building grammar** (B1–B7): layered facades, overhanging roofs, palettes, families of houses.

## Sources

Terrain: Minecraft Wiki on the 1.18+ world generation and noise router (continentalness, erosion, peaks and valleys);
Inigo Quilez, [noise derivatives](https://iquilezles.org/articles/morenoise) and [domain warping](https://iquilezles.org/articles/warp);
Red Blob Games, [terrain from noise](https://www.redblobgames.com/maps/terrain-from-noise/); Rune Skovbo Johansen's
erosion filter ([blog](https://blog.runevision.com/)); Montgomery & Brandon 2002 on relief and slope; Hovius on mountain
belt spacing; the CEDEC 2017 talk on Breath of the Wild's map design ([notes](https://gist.github.com/idbrii/e39fe96279aa1670319bfa521d907399));
Robert Yang on [open-world level design](https://www.blog.radiator.debacle.us/2017/10/open-world-level-design-spatial.html).

Water: misode's open re-implementation of the 1.18 aquifer ([deepslate](https://github.com/misode/deepslate)); Génevaux et
al. 2013, [terrain from hydrology](https://www.cs.purdue.edu/homes/bbenes/papers/Genevaux13ToG.pdf); Red Blob Games
[rivers](https://www.redblobgames.com/maps/rivers/); Scott Turner, [Here Dragons Abound](https://heredragonsabound.blogspot.com/);
Barnes et al., [Priority-Flood](https://ar5iv.labs.arxiv.org/html/1511.04463); Eaton 2010 on hydraulic geometry; the
Rosgen stream classification; the Dean equilibrium beach profile; Scheingross & Lamb 2021 on plunge pools.

Towns: Kevin Lynch, *The Image of the City*; Christopher Alexander, *A Pattern Language* ([small public squares](https://patterns-dev.github.io/patterns/clean2/apl61/apl61.htm),
[activity nodes](https://patterns-dev.github.io/patterns/clean2/apl30/apl30.htm)); Camillo Sitte ([summary](https://worksinprogress.co/issue/the-forgotten-formula-for-lovable-cities/));
watabou's [city generator devlog](https://watabou.itch.io/medieval-fantasy-city-generator/devlog); Chen et al. 2008,
[street modeling with tensor fields](https://web.engr.oregonstate.edu/~zhange/images/street_sig08.pdf); Parish & Müller 2001;
Galin et al. 2010, [roads](https://perso.liris.cnrs.fr/egalin/Articles/2010-roads.pdf); Jiang on [the image of the city computed](https://arxiv.org/pdf/1212.0940);
the GDMC judges' notes ([paper](https://ar5iv.labs.arxiv.org/html/2108.02955)); Oskar Stålberg on [Townscaper](https://www.gamedeveloper.com/game-platforms/how-townscaper-works-a-story-four-games-in-the-making);
burgage plots (Alnwick Civic Society); Sevtsuk on [block size](https://news.harvard.edu/gazette/story/2017/01/why-city-blocks-work).

Buildings: Müller et al. 2006, [procedural modeling of buildings](https://course.ccs.neu.edu/cs5150f13/readings/muller_buildings.pdf);
the [Essex Design Guide](https://www.essexdesignguide.co.uk/) on form, openings, solid and void; WesterosCraft's
[building fundamentals](https://westeroscraft.com/docs/building/fundamentals/exteriors); Planet Minecraft on [depth and detail](https://www.planetminecraft.com/blog/how-to-become-a-better-builder-basic-depth-and-detail/)
and [1:1 scale](https://www.planetminecraft.com/blog/lets-talk-about-11-scale-in-minecraft/); Kate Compton, [so you want to build a generator](https://galaxykate0.tumblr.com/post/139774965871/so-you-want-to-build-a-generator);
the Tiny Glade developers ([80.lv](https://80.lv/articles/exclusive-tiny-glade-developers-discuss-bevy-proceduralism-publishers-cozy-games)).

Names of other games and tools are used only to describe what their makers explained in public; no code was taken from them.
