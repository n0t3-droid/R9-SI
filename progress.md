Original prompt: Make this project feel like a game, not a boring new world. Create an original GTA-inspired open-world game idea and use the existing codebase as a head start.

## Current direction
- User clarified: build a distinct new game idea with an open-world action loop; reuse existing code for speed instead of adding a small optional feature.
- Working title: AFTERLINE: Nova Haven.
- Deliverable: a cohesive testable opening with a protagonist, city exploration, grounded driving, a consequential mission, pursuit/heat and persistent city response.
- Reuse the existing voxel engine, procedural city, hero, villagers, hoverbike, trams, aircraft, saves, multiplayer and creator tools where they accelerate the new game.
- Keep assets and story original; no GTA names or content are copied.
- Checkout: C:\Users\ylber\copilot-worktrees\R9-SI\openworld-city-game on branch f-openworld-city-game, based on clean main commit a556c4a.
- Specification: docs/superpowers/specs/2026-10-25-afterline-nova-haven-design.md.
- Plan: docs/superpowers/plans/2026-10-25-afterline-nova-haven.md.

## Progress
- Repository and engine exploration complete.
- Existing engine has Nova Haven generation, third-person hero rendering, villagers, hoverbikes, trams, aircraft, multiplayer and persistence.
- The default new-world action starts a peaceful sandbox; there is no grounded car, connected campaign or pursuit response.
- Task 1 complete: deterministic, bounded campaign state and duplicate-event protection are implemented; the state test passed after a confirmed missing-module failure.
- Verification: afterline_state.js, lang.js and id_snapshot.js pass; node build.js builds all standalone pages.
- Next: grounded courier-car physics.
