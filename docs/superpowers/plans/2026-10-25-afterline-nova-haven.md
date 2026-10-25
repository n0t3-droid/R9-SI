# AFTERLINE: Nova Haven implementation plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task by task. Keep each checkbox current.

**Goal:** Turn new R9-SI worlds into the opening of an original playable open-world city game, with grounded driving, a consequential story mission and persistent city response.

**Architecture:** Add a testable campaign state module and a grounded city-car controller. Integrate them into Game lifecycle, save metadata, third-person rendering, input, NPC/event hooks and bilingual UI. Make story the primary new-world entry while keeping Creative, Survival, Zen and existing saved worlds intact.

**Tech Stack:** Plain JavaScript, WebGL 2, existing R9-SI physics and renderer, Node unit tests, browser acceptance via the project's Playwright harness.

**Spec:** docs/superpowers/specs/2026-10-25-afterline-nova-haven-design.md

## Global Constraints

- Block IDs remain append-only; this feature adds none.
- Generator output, hashes and vgen remain unchanged.
- Every player-facing string is bilingual, German first.
- No external runtime services or downloaded game assets.
- The Very Low preset retains bounded vehicle and patrol budgets.
- Existing saves without AFTERLINE metadata continue as sandbox worlds.
- Host-authoritative campaign writes are idempotent.

## Review Focus

- Malformed or future campaign schema loads safely without mutating the world.
- Entering or exiting a car at a chunk edge never teleports the player into unloaded terrain.
- Large frame delta or wall collision never produces unbounded speed or NaN position.
- A guest cannot raise heat, resolve the chapter or overwrite the host's latest consequence.
- Kids/Zen new-world creation never forces a damaging pursuit.

### Task 1: Deterministic campaign state

**Files:** Create src/main/afterline_state.js and test/afterline_state.js; modify build.js; create progress.md.

**Interfaces:** VR.AfterlineState.create(seed) returns the initial Wrong Signal state. normalize(raw, seed) returns bounded safe data. reduce(state, event) returns a new state for mission, heat, trust and world-response events. The module has no DOM, renderer or random-time dependency.

- [x] Write tests for default chapter, ordered mission transitions, three outcomes, heat bounds/decay, trust changes, serialization/reload, malformed state and unknown events.
- [x] Run node test/afterline_state.js and confirm the missing module fails as expected.
- [x] Implement the deterministic reducer and schema normalizer.
- [x] Run state, language and block-ID snapshot tests; all must report ALL OK.
- [x] Commit this tested module.

### Task 2: Grounded car physics

**Files:** Create src/main/citycar_physics.js and test/citycar_physics.js; modify build.js.

**Interfaces:** VR.CityCarPhysics.create(x,y,z,yaw) returns bounded car state. step(car,input,dt,collision) clamps dt/speed, applies throttle, reverse, brake, handbrake and speed-scaled steering, then returns deterministic collision results. Collision is injected and unit-tested with a grid.

- [ ] Test throttle, reverse, max speed, braking, low/high-speed steering, collision, large dt and invalid input.
- [ ] Run node test/citycar_physics.js and confirm the expected missing-module failure.
- [ ] Implement the pure stepper with bounded substeps and no hot-path allocation.
- [ ] Run car physics and existing physics-guard tests; all must report ALL OK.
- [ ] Commit the tested physics.

### Task 3: Car control, model and camera

**Files:** Create src/main/citycars.js and test/citycars_unit.js; modify src/main/game.js, src/main/entities.js, src/main/gadgets.js and build.js.

**Interfaces:** VR.CityCars(game, meta) owns one saved coupe, enter/exit state and a capped patrol list. update(dt) handles E/WASD/Space, loaded-block collision and safe dismount. vehicleCam(cam) returns a close follow camera or null. draw(renderer, env, camera, player) uses original voxel geometry and the existing model API. save(meta) stores bounded AFTERLINE vehicle state; teardown clears rider state.

- [ ] Test enter/drive/exit, camera fallback, save/load and malformed coordinates.
- [ ] Run node test/citycars_unit.js and confirm the missing implementation fails.
- [ ] Implement rendering and control by reusing existing hero and vehicle-camera patterns.
- [ ] Run car tests, build and syntax gates.
- [ ] Commit car support.

### Task 4: Story-world entry and lifecycle

**Files:** Modify src/main/start.js, src/main/game.js, src/main/ui.js, src/main/mp.js and build.js; create test/afterline_integration.js.

**Interfaces:** Primary new-world creation sets meta.experience to afterline and creates chapter state. Fresh story worlds use a validated city spawn; existing saves keep spawn and mode. Game.startWorld creates, updates, saves and tears down campaign/car controllers in deterministic order. The host welcome includes a bounded campaign snapshot; only host accepts changes. Sandbox and Kids paths remain unchanged.

- [ ] Test fresh story metadata/spawn, existing-save behavior, teardown and host/guest ownership.
- [ ] Run node test/afterline_integration.js and confirm expected missing integration.
- [ ] Implement entry, persistence and multiplayer ownership without changing terrain generation.
- [ ] Run integration, campaign, car and multiplayer tests; all must report ALL OK.
- [ ] Commit lifecycle integration.

### Task 5: Wrong Signal, pursuit and city consequences

**Files:** Create src/main/afterline.js and test/afterline_mission.js; modify src/main/game.js, src/main/player.js, src/main/villages.js, src/main/trams.js and build.js.

**Interfaces:** VR.Afterline(game, meta) drives target selection, proximity actions and the pure reducer. raiseHeat(reason) mutates only defined story actions on the host. completeChoice(choice) accepts neighborhood, city-watch or keep and is idempotent. worldResponse() applies saved, idempotent local tram/patrol/contact changes without overwriting player blocks or force-loading terrain.

- [ ] Test ordered stages, alternate route, heat, pursuit start/clear, outcomes, persistence, host-only mutation and safe response fallback.
- [ ] Run node test/afterline_mission.js and confirm expected missing behavior.
- [ ] Implement the opening mission and bounded, non-destructive pursuit.
- [ ] Run mission and save/reload checks.
- [ ] Commit story and consequences.

### Task 6: Story HUD and city phone

**Files:** Create src/ui/afterline.css and test/afterline_ui.js; modify src/main/ui.js, src/main/lang_de.js, src/main/lang_en.js and build.js.

**Interfaces:** A compact card shows chapter, objective, direction/distance and heat. J opens the city phone with the mission, final choice and three local activity entries. Menus preserve pointer-lock rules, copy is bilingual, and sandbox saves show no story UI.

- [ ] Test opening objective, updates, phone open/close, language keys and sandbox isolation.
- [ ] Run node test/afterline_ui.js and confirm the missing UI.
- [ ] Implement responsive dashboard/phone and touch-safe controls.
- [ ] Run UI and language tests; inspect built page.
- [ ] Commit the city HUD.

### Task 7: Browser acceptance and regression

**Files:** Create test/afterline.mjs; modify progress.md; generate dist/index.html.

**Interfaces:** Acceptance creates a fresh story world, drives the mission with real input and checks saved consequence state. window.render_game_to_text() exposes concise state. window.advanceTime(ms) is added only if normal frame timing cannot reliably drive the test.

- [ ] Test fresh entry, car enter/drive/exit, mission stages, pursuit, choice, save/reload, English/German and free roam after completion.
- [ ] Run browser acceptance and confirm the expected gaps.
- [ ] Add deterministic hooks only if needed.
- [ ] Run acceptance and relevant regressions; inspect screenshots and console.
- [ ] Build the playable page and record exact URL, controls and remaining work in progress.md.
- [ ] Commit the verified slice.
