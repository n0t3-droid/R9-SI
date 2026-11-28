# Vorschlag-Modus · Suggestion mode (v0.57)

**Idea.** While playing, look at a spot and press **B**. The game reads that exact place and offers a row of things
built to fit it. The chosen one stands there as a ghost; a click builds it, Z takes it back, the wheel brings the
next suggestion, B (or Esc) plays on. No menu screen, no loading, no commands.

## What the player sees

```
   ░░ the ghost of the chosen one, at the crosshair ░░

 ┌──────┬──────┬──────┬──────┬──────┬──────┬──────┬──────┐
 │ pic  │ pic  │ pic  │ pic  │ pic  │ pic  │ pic  │  ★   │
 │House │Bridge│Lookt.│ Park │Villa │ Hall │Castle│ Mine │
 └──────┴──────┴──────┴──────┴──────┴──────┴──────┴──────┘
   Klick baut · Rad: nächster · 1–8 wählen · 9 Meine · R dreht · Z zurück · B weiterspielen
```

- The pictures are the real things (the worker builds each one; `VR.IsoPic` draws it).
- The ghost follows the crosshair, so looking fine-tunes the spot. Look somewhere else entirely (14 blocks or more)
  and the row fits the new place: another kind of place gets a new row; the same kind keeps the one in your hand where
  it is (you may be carrying it there) and refits the rest (`VR.Vorschlag.refit`).
- ★ (key 9 — while you play the mouse turns the camera) opens the old ring (favourites, the wizard) — nothing is
  lost. The 🖐 button does what B does (on a touch screen the way in).

## How it fits the place

1. **Survey** (`VR.Vorschlag.survey`, pure): around the hit point the ground heights (a sampled 33 × 33 patch), the
   largest flat square, the relief (hilltop, slope, valley), water (on it, beside it, the span across it in the look
   direction), the surface (grass, sand, snow, stone), trees, built blocks nearby and their materials, and whether the
   spot is under a roof (sky light).
2. **Suggest** (`VR.Vorschlag.suggest`, pure, deterministic from the spot and the page): a context —
   *indoors, water, shore, hilltop, slope, town, open land* — picks generators with weights, and every generator gets
   parameters that fit: the bridge reaches from the spot to the far bank (+3 to land on it, measured along the axis
   the Bauhand lays it; real ground that is loaded — water to the horizon or past the loaded land gets no bridge), a
   house's width the flat square, the style the nearby materials (brick beside brick, wood in nature, sandstone in the
   desert). Pages never end: each page draws new seeds and sizes, and no type fills the row twice in a row.
3. **Build** through the Bauhand (`VR.Bauhand.hold` → ghost → plan → `place`, `undo`): fitting, levelling, the
   undo and the saving are the Bauhand's, already tested.
   Where a thing would reach past the view distance (ground the world does not load from where you stand), the chip
   says so — *Reicht über die Sichtweite — geh näher ran* — instead of waiting for ground that never comes.

Generators in step 1: the Forge (house, tower, bridge, wall, lookout, hall, castle, stadium, park, shuttle — each with
its parameters, styles and seeds), the 12 catalogue villas and the furniture and street models. Step 2 adds the
Genie's 170+ things and the Haus-Baukasten (they need a library item, made when placed), whole places from the place
planner, and variants of a thing you look at.

## Rules

- Creative and Zen in your own world (as the Bauhand); elsewhere B opens the Bauhand's card as before.
- Survey ≤ 2 ms on the main thread; the row appears at once, the pictures as the worker finishes them.
- Text German first, English second (`vs.*` keys in both tables).

## Tests

`test/vorschlag.js` (node, the generator's own worlds): the survey at a lake shore, on a hill, in a meadow, indoors and
in the owner's town names the right context; the suggestions are deterministic, fit (a bridge that ends on the far bank
— and none when the far bank lies past the loaded land, a
house no wider than the flat ground), vary page by page (many distinct DNAs over 10 pages), and every id is one the
Bauhand can hold. `test/vorschlag.mjs` (browser): B in a world shows the row with pictures, the wheel changes the
ghost, a click builds, Z takes it back, B plays on.
