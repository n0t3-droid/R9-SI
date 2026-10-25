# AFTERLINE: Nova Haven - game design

Status: working design for an original open-world game built on the R9-SI engine.
Date: 2026-10-25

## Player promise

A new world drops the player into Nova Haven as a driver with a reason to move, a crew to care about, and a city that reacts. The player can take a car, ride the tram or hoverbike, move on foot, explore, take story jobs, race, help or betray contacts, and change their route by building. The story gives the city momentum while free roam remains available at every step.

The GTA reference means open-world freedom, vehicle-first play, varied missions, a memorable cast, and city consequences. AFTERLINE is an original voxel action-adventure with its own characters, setting, story and systems. It reuses R9-SI's renderer, procedural city, third-person hero, villagers, trams, hoverbike, aircraft, world saves, multiplayer and creator tools.

## Game identity

Working title: AFTERLINE: Nova Haven.
Genre: open-world city action-adventure.
Setting: Nova Haven, a tropical near-future city built around public transit, harbour roads, hills and sky routes.
Playable lead: the player's chosen hero, a returning night courier and mechanic known around the city as the Driver.
Key contacts: Mara Venn, the player's friend and garage mechanic; Ivo Senn, an independent tram operator; and a city-watch dispatcher whose loyalties change with the player's choices.
Antagonist: Meridian Mobility, a private transit contractor trying to take over public routes by engineering outages and blaming local crews.

The story begins when a routine overnight courier run is blamed for a city-wide transit outage. The Driver has a stolen route key, a friend in danger, a garage under threat of repossession, and several groups that want the key. The campaign is about deciding who controls movement through the city. The player is never forced to follow one moral path.

## What makes it distinct

AFTERLINE's signature mechanic is Route Memory: choices change which routes are safe, who will help, and how districts behave. The city records heat, crew trust and neighborhood trust separately. A pursuit can close a bridge for a while; helping a tram operator can reopen a fast route; exposing Meridian Mobility can change who supplies jobs and upgrades. Player-built shortcuts and structures remain part of the same world.

The game combines street driving with R9-SI's flexible voxel world. Missions can be solved by driving, riding existing transit or air vehicles, walking, or building a route. The world itself becomes part of the player's toolbox.

## Core play loop

1. Roam the city and find a contact, activity, landmark or emerging incident.
2. Choose a story mission or local job from an in-world phone.
3. Pick a route and travel method: car, hoverbike, tram, shuttle, foot or a player-built path.
4. Make a decision or take an action that can raise heat, earn trust or change a district.
5. Escape, deliver or finish the activity; observe the result in traffic, patrols, contacts and unlocks.
6. Return to a garage or safe place to save, repair, customize and choose the next lead.

Story missions are authored beats, not generated errands. Local jobs and city events can repeat with seed-stable targets. The player can leave a mission at any time and free-roam without losing the world.

## Opening chapter: Wrong Signal

A fresh story world begins at the player's garage in the city. A short, skippable in-world message from Mara gives context and points to the first objective. The player retains control; there is no long cutscene or forced tutorial dialog.

Mission stages:
1. Start the parked courier coupe and learn the driving controls in a safe garage apron.
2. Drive to Old Quay to find Ivo, who has the route key needed to reopen the tram line.
3. Secure the key. Meridian Mobility's city-watch response notices the unauthorized vehicle and begins a pursuit.
4. Choose a public avenue or a narrow service route to reach Mara's garage. The route is not timed; the pursuit creates pressure without failing the mission.
5. Decide whether to hand the key to the neighborhood crew, leak the evidence to the city-watch dispatcher, or keep the key for leverage.
6. Persist the choice. It changes heat and one trust value, changes the next available contact, and visibly restores or redirects the nearby tram route.

After the chapter, the city phone offers a second story lead and repeatable activities such as street races, courier runs and recovery jobs. The city remains open.

## City, vehicles and people

The first release uses the current generated Nova Haven as its world, with the player starting in a clear spot beside a safehouse garage and a city road. It does not alter generator hashes or rewrite old terrain. Later chapters add named districts, interiors and authored landmarks around the current procedural city.

A grounded courier coupe is the first new vehicle. It has acceleration, reverse, steering, braking, handbrake, collisions and a close third-person camera. The player can enter and exit it without losing control state. Existing hoverbikes, trams and ships remain alternate routes. The vehicle model is generated from original voxel geometry; no external game assets are used.

The player reuses the existing hero appearance and third-person rendering. Mara and Ivo use named in-world contacts with stable positions, dialog and mission roles. Existing villager routines continue in the background and react to local story flags where practical.

## Heat and city consequences

Heat is a bounded world-scoped value from 0 to 3. It rises from marked mission actions such as taking a restricted courier vehicle, damaging city property or ignoring a watch stop. At higher heat, nearby city-watch patrols search for and follow the player. Heat falls when the player escapes line of sight and stays out of patrol range; safehouses clear the final level. Pursuits pressure the player but do not delete inventory, destroy player builds or fail an untimed story mission.

Trust values are separate from heat: neighborhood, crew and city-watch standing. The opening choice changes exactly one trust value and the next contact. Responses are observable in the world, not only in a menu: a tram line changes state, a patrol reacts differently, or a contact appears. Story state and consequences survive save, reload and multiplayer reconnect.

## New-world entry and existing modes

The primary new-game action creates an AFTERLINE story world and starts the chapter. Existing saved worlds load unchanged. Creative, Survival, Zen, Kids mode, R9 Studio and the original building flow remain available as sandbox choices. The player can pause, abandon the story lead and build freely at any time.

The game remains browser-native and offline. Multiplayer worlds use the host as the authority for shared mission and heat state; a guest cannot independently alter the campaign record.

## Technical boundaries

- Use the existing WebGL renderer, voxel models, physics, player, hero model, save system, procedural city, NPCs, tram and hoverbike systems.
- Add focused main-thread modules for campaign state and grounded city driving; keep hot paths allocation-light.
- Do not add or reorder block IDs. Do not change generator output, hashes or vgen.
- Do not add external runtime services or downloaded game assets.
- Player-facing text is bilingual, German first, in the existing language tables.
- Very Low hardware remains supported; patrol and traffic counts are strictly capped.
- Existing saves without AFTERLINE metadata remain sandbox worlds.
- Campaign writes are host-authoritative in a hosted world and idempotent across reconnects.

## Vertical-slice acceptance

The first testable build is successful when:
1. The primary new-game action starts a fresh AFTERLINE world at the city garage and shows a clear objective as soon as play begins.
2. The local hero is visible in third person and can walk, enter the courier coupe, drive, brake, collide, exit and continue on foot.
3. The player can complete Wrong Signal through the full mission chain, including a visible pursuit and meaningful final choice.
4. The choice changes heat, trust and an observable city state.
5. Mission stage, heat, trust and vehicle position survive saving and reloading; guests see the host's state.
6. A player can ignore the mission and continue free roaming or building.
7. English and German copy render, the game builds offline, the browser acceptance run reports no new console errors, and existing sandbox worlds still load.

This is a vertical slice of a larger game, not a claim that a browser voxel project already matches the content scale of a major commercial release. The full-game direction is a growing campaign, multiple districts and contacts, more vehicle classes, property and crew progression, and an expanding set of systemic activities.
