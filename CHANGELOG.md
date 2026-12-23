# Changelog

All notable changes to Boundless Blue. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [2026-12-23] Limbs that work, animals that make way

### Changed
- Every kind of animal was measured and filmed for how it moves its limbs. Sea lions and fur seals now row and spread their hind flippers and bend through the trunk; turtles, penguins and ghost sharks use their hind end; wrasses and parrotfish row with their side fins, triggerfish ripple the fins on back and belly, sharks hold their side fins stiff, krill beat their legs, crabs step more slowly and further.
- Animals on a collision course see each other coming and turn early, nose first, instead of being pushed apart. Small fish no longer slide sideways or backwards, turn round on the level instead of flipping over, and turn at a pace a fish can manage.
- Fish in circling schools and bait balls point the way they really move, also while the whole school travels.

### Fixed
- The roots of side fins no longer swing into the body at the end of a stroke.
- A sea lion whose pod was on the far side of a whale swam into the whale; it now goes round.

## [2026-12-23] Real animals, real corals

### Added
- Real 3D models for the animals: more than 60 modelled bodies with painted skins, moved by the same swimming code as before. Relatives share a body and keep their own colours.
- 25 new animals: walrus, leatherback turtle, minke, gray and right whale, mako, goblin and sixgill shark, wobbegong, sawfish, swordfish, mandarinfish, ribbon eel, wolf eel, stonefish, coelacanth, gulper eel, blue-ringed, giant Pacific and mimic octopus, flamboyant cuttlefish, horseshoe crab, Japanese spider crab, basket star and Portuguese man o' war.
- Corals scanned from museum specimens on the reefs, the walls and the cold-water coral; boulders shaped after scanned rocks.
- A wooden merchant ship among the wrecks, with real cannon, anchors, casks and chests.
- A mimic octopus that turns into a flatfish, a lionfish and a sea snake in front of the lens (Sand Flats and the bubble reef).
- Visits by walruses, a leatherback, makos, a sawfish, sixgill sharks and gulper eels.

### Changed
- On the lowest quality level the reef draws about a third fewer triangles and its shapes take about a third of the memory.
- Tours wait for a running scene before they start their own event.

### Fixed
- Pale stains on uneven sand no longer break up into angular patches.

### Notes
- Models are loaded zone by zone. Until a model is there, or if it cannot be loaded, the older shape is shown.
- All models are CC0 and listed in `docs/SOURCES.md`. Speeds were measured under software rendering, not on a real GPU.

## [2026-12-23] Living light, sharper views, livelier depths

### Added
- Staged visits in the quiet zones: sleeper and Greenland sharks beside the lens, tarpon and sweepers in the cave, redfish and rabbit fish over the cold-water coral, wreckfish and eels at Lost City, squid, anglerfish and lanternfish in the abyss, leopard sharks in the tide pools.
- More resident animals in those zones: the longest empty stretch fell from 28 s to 8 s over the cold-water coral and from 22 s to 9 s on the deep plain.
- 86 facts about the animals and objects of the December zones, each checked against its source.
- A picture card for shared links.

### Changed
- Animals are lit by the water around them and by daylight reflected off the seabed; grey skins stay grey.
- Reefs have more branching, table and plate corals and warmer colour; distant coral heads are round, not faceted.
- Ruins read as dressed stone blocks.
- Wide views are sharp to the horizon. The background softens only in close-ups.
- Medium quality does less work per pixel and draws distant animals and props more simply.
- White chimneys close to the lamps no longer burn out.

### Notes
- Speeds were measured under software rendering, not on a real GPU.

## [2026-12-22] Closer, clearer, for every device

### Added
- Six hands-off tours: Giants, Night, Colours, Playful, Lost places and Into the deep. They are on the start screen and in the Zones sheet.
- A lasting collection of the species you have seen, kept on your device, with a "Find" button for each one still missing.
- A photo button (key `C`): a picture of the view without names or controls, to save or share.
- Staged visits in the older zones: penguins rushing past, narwhals along the ice, eagle rays in formation, harp seals at play and more.
- Low: soft shadows under corals and animals. Medium: shadows from the sun, and smoothed edges. High: denser reefs. Ultra: finer light rays, sharper shadows, denser reefs still, and full speed on screens faster than 60 Hz.
- "Fast screens" under More: more than 60 frames a second at any quality level.

### Changed
- Animals pass closer, the camera pulls in on the one it watches, and empty stretches are short: after six seconds with nothing to see, an animal of the zone comes over.
- Faces up close: muzzles, mouths, nostrils, whiskers, ears and matt eyes, and shell plates on turtles.
- The older zones have clearer, brighter water, real ice and denser gardens; the surface shows daylight and mirrors the seabed.
- Steadier frames. Animals fade in from the haze. A device held up by its processor now gets fewer animals and less small scenery instead of a blurrier picture.

### Notes
- Speeds were measured under software rendering, not on a real GPU.

## [2026-12-22]

### Added
- Six bright, busy zones. Their animals show names only until their facts have been checked against sources.
  - Dolphin Playground: spinner dolphins leap and spin, twine round each other, play with bubble rings and race the craft.
  - Mobula Party: devil rays leap and slap back down, turn in a great wheel, somersault, and stream past in crowds.
  - Parrotfish Parade: a candy-coloured reef top where bumphead parrotfish crunch coral and ram heads, with swarms of tangs.
  - Butterflyfish Lagoon: clouds of yellow and white butterflyfish, small reef sharks and turtles over coral gardens.
  - Sea Lion Nursery: pups tumble together, toss a sea star, nose up to the lens and follow their mothers between granite boulders.
  - Grouper Gathering: groupers burst upward to spawn in a reef pass while grey reef sharks file through.
- A start screen: pictures of every zone, search by zone or by animal, moods, favourites, and a choice between Watch and Explore.
- During a dive: follow an animal, stay here, go back, and choose the next stop.
- Real surface scans (CC0) for sand, rock, coral, steel, wood and bark on every device.
- High and ultra: temporal smoothing that stops edges and glints from crawling, sun shafts that stop at wrecks and coral heads, contact shadows, and real depth in rock and sand near the camera.
- The start screen dives to a random zone by itself after 20 seconds, with a countdown bar. Any touch or key starts the count again; Stop ends it.
- Installable as an app, and it works offline after a visit. Battery saver. A speed test under More > Performance details.

### Changed
- Dives open on something worth seeing: a set piece ahead and a large animal close by.
- It starts much sooner: scenery is made only for the zones a dive comes near, and the scripts load as one built file.
- Phones: a wider view and better framing when held upright, a visible controls button, panels that fit, and a sharper picture where the phone can manage it.
- Corals show lobes, colony patches and brain-coral mazes at every quality level; caustics are calmer; lamps reach further and their specks are finer. The Hadal Trench is clearer, so its walls can be seen.
- Larger animals near the camera swim up and down with their bodies; they no longer rise or sink like a lift.
- Rarely used settings moved under Advanced. A paused dive redraws twice a second. Zone pictures were re-rendered.

### Notes
- All timings were made under software rendering, not on a real GPU.

## [2026-12-21]

### Changed
- A gentler, more filmed picture: a film tone curve (lifted shadows, longer highlights that thin to warm white instead of clipping to cyan) with softer zone contrast and saturation. Zone pictures were re-rendered.
- The camera drifts and rolls slightly like a real ROV and rides the swell near the surface; it holds still while you drag to look and almost still during macro shots.
- Soft out-of-focus backscatter specks drift through the lamp beams, thick in murky water.
- High and ultra: corallites, sponge pores, rock grain, barnacles and fish scales appear on surfaces within a few metres of the camera (one shared generated texture).
- High and ultra: rocks, coral heads and rig legs and braces beside the route switch to finer, slightly lumpy shapes when the camera is near, so close passes no longer show straight polygon outlines.
- Coral Triangle Pass is lively from the start: animals spawn nearer and a fusilier school leads the craft.
- Rig Reef: blacksmith clouds and jack-mackerel mills hang between the legs, with one school leading the craft down the aisle.
- Sardine Run: the Bryde's whale opens its jaw and fills its pleated throat as it lunges through the bait ball.

### Notes
- Low and medium have the same shaders and geometry as before for the close-up detail; the film curve adds a few operations per pixel on every tier. All timings were measured under software rendering, not on a real GPU.

## [2026-12-20]

### Added
- Five new zones, each with something happening most of the time:
  - **Coral Triangle Pass**: a fast drift down a current-swept channel between walls of orange, purple, pink and yellow soft coral, with a barracuda tornado in every stretch, mantas at a cleaning station, gorgonian showpiece walls with anthias, fusiliers and grey reef sharks, trevally hunting, and coral heads, fans and whips on the channel floor.
  - **Sardine Run**: green coastal water where the sardine run streams past, common dolphins herd bait balls, copper sharks rise under them, Cape gannets plunge-dive in white bubble trails, fur seals join in and a Bryde's whale sometimes lunges up through the ball and swallows it.
  - **Rig Reef**: the legs of an oil platform off southern California, buried in strawberry and plumose anemones, mussels and sponges, with blacksmith and señorita around the legs, rockfish under the braces, sea lions looping round the jacket and cormorants diving down the legs.
  - **Squid Run**: a night of spawning market squid. Thousands of squid pulse red and white in the lamps over sand covered in white egg capsules; sea lions and blue sharks charge through the swarm and bat rays, angel sharks and horn sharks work the egg beds.
  - **Blue Chase**: open blue water near the surface. Sailfish raise their sails and light up as they slash through sardine balls, dorado chase flying fish that burst out through the surface, a blue marlin strikes and yellowfin tuna boil.
- New animals: blue marlin, Cape gannet, cormorant, Bryde's whale, copper shark and others; their names show on screen, and their facts wait for a source check (see `docs/FACTS_PENDING.md`).
- New colour forms within species where they are real: parrotfish initial phase, female sheephead, black mantas, dark harbour seals, tan and dark sea lions, dark-bellied humpbacks, a darker coral grouper phase.

### Changed
- Sound is off at every start; turn it on with the Sound button or `A`.
- Scenery no longer looks like plastic: rock, coral, sand and stone are lit as matte surfaces under water, with stronger relief, crusts, algae on blades, textured rock floors, shading in crevices and at the base, and every placed object gets a colour of its own.
- Rocks, corals and seagrass vary more in shape: fractured, wedge, undercut, split and stacked-ledge rocks with sharp cut faces; squat, tall and long boulders; oval, off-centre and broken table corals; leaning sponges; seagrass in shoots with young and grazed blades; mostly small sizes with a few big ones.
- More shapes for plants and soft life: sea fans (broad, tall, twin, young, torn), whips (spiral wire coral, candelabra, stiff, broken), soft and leather corals, rope and chimney sponges, Acropora and finger coral forms with dead patches, retracted and long-tentacled anemones, storm-snapped and young kelp, young and crusted mangrove roots, and textured reef pavement.
- Animal skin is no longer plastic: only silvery fish stay mirror-bright; sharks, rays, turtles and scaled fish are matte with a soft sheen, whales and dolphins wet but not lacquered. Individuals differ in countershading, mottling, juvenile colour, rake marks, turtle scute streaks and algae.
- Much fainter colour fringing toward the corners of the frame.

### Fixed
- Set pieces that came up while the number of animal groups was at its limit were lost for good; they now wait for room (every zone).

### Notes
- Triangle counts per chunk stayed within a few percent on low and medium in the existing zones, and low adds no texture reads. All timings were measured under software rendering on a loaded machine, not on a real GPU.

## [2026-12-19]

### Added
- Four new zones:
  - **Blackwater Drift**: a slow night drift 250 m down in open water, where the lamps find small glassy animals close to the lens (larval fish, salps and salp chains, pyrosomes, comb jellies, sea angels, a paper nautilus, a blanket octopus). The lens is longer here, so centimetre-long animals fill the frame.
  - **Brine Pool**: a cold seep in the deep with a lake of dense brine on the seabed, ringed by mussels, with tubeworm thickets, carbonate ledges, clam beds and a methane hydrate mound. The lake lies just ahead when the zone starts.
  - **Galápagos**: black lava shallows with marine iguanas grazing and swimming, penguins, sea lions, big schools of salema and surgeonfish, and sharks.
  - **Southern Reef**: a cool temperate reef of ledges, kelp and sponge gardens, with seadragons, Port Jackson sharks and blue groper, and a gathering ground where giant cuttlefish display.
- New animal groups in the existing zones: sea stars (four kinds), feather stars, sea snakes that rise to breathe, frogfish, a nautilus, the bigfin squid, yeti crabs and the basking shark.
- New rare events: humpbacks bubble-net feeding, seen from below; a wall of reef sharks; mantas barrel-rolling in the lamps at night; a thresher shark's tail-whip. In the cenote cave, a halocline blurs the view where fresh and salt water meet, above a cloud of hydrogen sulphide; under the polar ice, a brinicle grows down to the seabed.
- Macro moments: now and then the craft stops beside something very small (a pair of nudibranchs, a mantis shrimp at its burrow, a pygmy seahorse on a sea fan) and looks at it through a close-up lens.
- The sea reacts to you: Christmas tree worms, feather dusters and tube worms snap into their tubes as the craft comes near and ease back out behind it; garden eels sink into the sand; now and then a sea lion swims up to look into the lens, or dolphins come up from behind and ride beside and ahead of the craft; at night the craft leaves a glowing wake.
- Tap an animal to name it; tap the water to open the controls. No Identify button is needed any more (the setting is under More, or `D`).
- The zone picker shows a picture of each zone.

### Changed
- No two animals look the same. Every individual has its own build (back, belly, head, fins) and its own size; schools are made of fish of one age, solitary animals range from young to old; dolphin and whale pods have calves; turtles, sharks, groupers and rays come in several builds.
- Corals and rocks no longer repeat one set of shapes. Each stretch of reef grows its own coral heads and colonies, in many small and a few large sizes, some dead, bleached or overturned, with sea fans set across the current; placements lean and bend; brain corals and rocks have real relief instead of a printed pattern.
- Colour that survives the water: coloured animals keep more of their red and saturation in sunlit water, as the corals already did. Fish have scale rows, turtles shell plates, sharks and whales creases (faster devices). Thirteen species have new spot, stripe and maze patterns that differ on every individual.
- Speed: far-away fish are drawn as 20-triangle cards; distant schools beside the route are one draw call each; when the picture is rendered below screen resolution it is sharpened; solid objects are drawn front to back. Measured with a software renderer only (no graphics card was available): a few percent on the reef and in kelp. Real devices have not been timed.

### Notes
- New animals and zones show names without facts for now. The source pages could not be opened while this was built, and facts are only shown once their source has been read. The drafted facts wait in `docs/FACTS_PENDING.md`.

## [2026-11-23]

### Changed
Small touches toward a lifelike picture, each costing a few shader instructions or nothing on low-end devices:
- Sunlight in the shallows brightens and dims with the swell; marine snow sways with the surge and varies in brightness; with the lamps on, the haze follows the two lamp beams and particles flare as they drift through them.
- Kelp, sea fans, soft corals, grass and tentacles lean and swing back together in one travelling surge instead of each on its own.
- Silvery fish flash as they roll and turn, and the flash runs through a school; eyes have a catchlight; fins look set into the body.
- Sand ripples have darker troughs and paler crests; patches of shell hash and darker damp sand; rare glints of sand grains near the lens on faster devices.
- Sound: what is behind you is duller and quieter; ice pings are softer; the rush of water follows the craft's speed, and turns stir the water and send bubbles past; distant calls are duller and more reverberant.
- On faster devices marine snow lights up inside the sun shafts; rain shows as a restless speckle on the surface from below; a few small bubbles rise past the lens; anemones and sargassum move with the same surge as everything else; sand is paler in hollows; steep rock has faint seep streaks.
- Jellies are soft and glow at the rim under the lamps instead of flashing; sharks and whales have subtle skin detail on faster devices; turtle shells show clean scutes.
- A long call follows your view as you turn; orca calls are as loud as the other toothed whales; animals to the sides and behind call too.
- Hovering fish fan their fins and pump their gills, and long fins ripple; under broken cloud, soft shadows sweep the shallow seabed; plankton drifts past in thicker and thinner patches; more scenery in the band beside the route in nine zones at no extra cost.
- The reef's evening chorus swells after dusk and fades late at night; parrotfish fall quiet at night; at the whale fall, big and small sharks tear with different voices.
- Looking up, the surface outside the bright window is a darker, streaked mirror of the seabed instead of a flat patch; nearby coral no longer sparkles with aliased texture; rays flex their wings as they glide and jelly bells contract from the top down.
- A storm sounds like a storm in the shallows and fades to a slow heave at depth; still, clear weather is the calm one; rain is a softer patter.

## [2026-11-16]

### Added
- Drag to look: drag the view with the mouse or one finger to turn it, like a video game (1:1 with the pointer, up to 150° either way). The craft keeps flying its route; the view eases back a few seconds after you let go, or stays if you choose Hold. Double-tap or double-click recentres. Setting under More.
- With Identify on, a tap on the name card dismisses it at once (left alone, it still fades by itself).

### Changed
- Scenery no longer stops a few metres from the route. Every seabed zone's own corals, kelp, grass, rocks, sponges, chimneys and wreckage carry on to where the water hides them, in gardens and bare stretches that do not follow the route; the sunken city has streets of walls and columns fading into the haze, and wrecks have other hulls in the distance. The world is kept behind the camera too, for when you look back.
- Animals live beside and behind the route too: groups of each zone's own cast swim and hover off to the sides, and groups you pass carry on behind you instead of vanishing.
- Turns feel like riding a small submersible instead of a camera pan: the heading eases into and out of bends, ignores the route's small wiggles and banks into turns (up to about 12°), and the camera's looks at animals are slower, eased head turns.
- Sound, more variety in the same muffled style. Every zone family has its own water: lapping and small breakers in the shallows, a heavy swell with shifting sand on reefs, creaks and knocks in kelp, hollow glugs in caves, a wide rumble with distant booms in open water, squeaks of trapped air under ice, near silence in the deep, gas streams at Champagne Reef. Calmer and busier spells come and go, and nights are calmer.
- New water sounds tied to what is on screen: bubble curtains and belches, the wake of a big animal passing, splashes and breach thumps from the surface, strikes, and the tearing and thrashing at the whale fall.
- Animals have several call types, their own pitch, signature whistles and pod dialects, and answer each other. Soldierfish, Picasso triggerfish and Arctic cod now call.

### Removed
- The Deep Whale Fall zone (the daytime Whale Fall stays).

## [2026-11-15]

### Added
- New zone: **Whale Fall**, in daylight. A short, slow zone off Hawaii: a very large whale carcass on a lava flat, different every time and always showing bone, with a feeding crowd all around it. Tiger sharks and oceanic whitetips (6 to 12 at once) bite with their snouts on the flesh and shake for 15-20 seconds, chunks come free in a cloud of scraps, bigger sharks displace smaller ones, new sharks arrive from the blue and sweep through clouds of snapper; trevally, mahi-mahi and crabs; now and then a very large white shark. Facts and sources are in `docs/SOURCES.md`.

### Changed
- Big animals swim through their turns instead of rotating like rigid models. The spine bends along an arc with the head leading and the tail following; otters, seals, sea lions and sharks curl into a deep C, while whales, whale sharks, tuna, turtles and rays turn in wide banked arcs. No turning on the spot and no sliding sideways.
- Whales and other big animals no longer slide sideways when the camera passes: they dive under or rise over its path and pass 4-10 m from the lens. Sea otters duck-dive with an arched, undulating body.
- Sound: the hissy, static-like bed is replaced by a muffled, liquid one, like a head under water with plugged ears: a low rumble, sloshing surges, and bubble trails and glugs in every zone. In the reef, energy above 2 kHz is 34 dB lower at about the same loudness.
- Animal calls are louder (4-10 dB), heard from further away and more frequent, and up to five nearby animals call on their own timers. 18 new voices, each from a published description: sea otters cracking shells on a stone, harbour, harp and ringed seals, bowhead, manatee, dugong, goliath grouper and giant sea bass booms, clownfish, damselfish, garibaldi, grunts, parrotfish crunching coral, spiny lobster rasps, seahorse clicks, kelp rockfish, and a night chorus of sweepers on reefs.

### Fixed
- A failed sound start leaked an audio context on every later tap.

## [2026-11-14]

### Added
- Two new zones, built from published descriptions: **Lost City** (white carbonate towers on the Atlantis Massif, with a Poseidon-like landmark, mirror-like flange pools, wreckfish and cut-throat eels) and **Cold-Water Coral Reef** (Lophelia mounds in the twilight zone, with redfish, ling and tusk, and a trawl-scar set piece).
- Four rare wildlife events, staged so the camera slows and holds: sperm whales resting upright at the surface, a scalloped hammerhead school over seamount pinnacles by day, schools of Munk's devil rays, and the Octopus Garden on the deep plain (`?event=`).
- Signature moments: tarpon hunting in the bioluminescent bay's glow at night, silverside curtains parting around the camera in cenote light, slow tilts up into sun shafts (kelp, caves, sunken forest, blue hole), a lamps-off moment in the deep when glowing animals are near, and a composed camera arc through Jellyfish Lake.
- `docs/SOURCES.md`: every fact added or corrected in this release, with the source that was read. Facts for 31 species that had none.
- `G` key and More > Instruments for the full instrument cockpit.
- `tools/shot.cjs`, a headless capture script.

### Changed
- Calmer controls: one tap shows a single labelled bar (zone, what is next, pause, next zone, zones, time, weather, sound, identify, fullscreen, More). The instrument cockpit is optional and remembered. Cockpit labels use plain words, settings are grouped with one-line explanations, and the zone picker is grouped.
- The coral reef is far more colourful and varied (lavender, gold, pink and blue corals, staghorn thickets with pale tips, table terraces, tower bommies as showpieces, a new local character every 60-110 m), with about 11% fewer triangles than before.
- Kelp Forest: groves along an aisle, a canopy that breaks the sun into shafts, green-gold water, golden backlit fronds, red seaweed understory and urchin barrens; five stand types for variety, at lower triangle cost per stand.
- The documentary camera no longer fixates on one species (in the cave, sweepers held it 58% of the time; now 31%). It turns to hunts, play and curious passes and slows for them: it used to be watching only a quarter of the hunts. A pacing governor brings a highlight forward when a zone has gone quiet, using that zone's own animals. Tarpon now hunt silversides in caves and the bioluminescent bay, and barracuda and jacks strike schools in seagrass, sand flats and mangroves.
- Sunken Wrecks: clear blue water and pale sand, wrecks every ~60 m with growth-covered wreckage trails between them, fans and soft corals on hulls, varied resting states, and a camera that lingers on the big ships. Stretches with little in view went from over half of a flight to almost none.
- Water and light: finer caustics in the shallows that soften with depth; distinct sun shafts that slant at dusk and fade under cloud; a rippling surface and blue Snell's window seen from below; soft out-of-focus motes near the lens; no dark tunnel at the frame edges.
- Lighter on low-end GPUs: 17-30% fewer triangles per frame in the wall, soft-coral, mangrove and seamount zones with no visible change; better GPU detection (Snapdragon X, old Iris and AMD APUs, Intel Macs); resolution follows the window between screens and no longer oscillates.
- Low-tier animals draw about half the triangles (49-73% fewer in the reef, wall, seamount, soft-coral and open-ocean zones) with the same or more animals on screen: schools pick their detail from the nearest visible member, and fish only a few pixels long become simple specks. Creature code allocates about 40% less memory per frame.
- The share link carries the zone you are in after a zone jump.

### Fixed
- 21 facts that were wrong or misleading (for example flying fish gliding "50 m above the waves" was a distance, not a height; depth records for snailfish and cusk-eels; giant clam and barrel sponge ages).
- A phone that put the page in the background could come back to a frozen picture (lost WebGL context); it now reloads into the same seed and zone.
- `speed=abc`, `seed=abc` or `start=abc` in the URL blacked out the world; unknown `quality` and `biome` values are ignored.
- The title card could stay stuck after a failed start or when a worker never answered.
- After a zone jump the first wrecks were placed behind the camera, and the trip distance went negative.
- On low-end devices the kelp forest left 20-30 m of bare sand along the path.
- Sun shafts were a flat glow because of a texture-sampling bug.
- Hunters slid sideways during strikes; they now face where they lunge.

## [2026-11-02]

### Added
- Five new zones: Otter Coast, Whale Shark Grounds, Bioluminescent Bay, Ice Edge (narwhals) and Hadal Trench (snailfish), with their own props and 17 new species (e17b7af, 768cc9d, 060ccfc).
- Procedural ambient sound that reacts to depth, zone, weather and nearby whales, dolphins and seals (1bf3438).
- Quick toolbar with fullscreen, lamps, sound and identify mode; labelled helm buttons, including Next zone (5dd7f17).
- Identify mode (off by default, key `D`): tap or click anything to get its name (5dd7f17, 578a810).
- Settings for new-species alerts, sound and volume (key `A`) (5dd7f17).
- Progress bar on the title card while the world is built (e17b7af, 6193e98).

### Changed
- Zone jumps and Next zone rebuild the world in place under a fade instead of reloading the page (e17b7af, 83af293).
- Terrain, sky map and noise texture are built in Web Workers; `?worker=0` builds on the main thread (83af293).
- Large animals turn smoothly: they bank, and the head turns before the tail (060ccfc).
- Octopuses rest and crawl calmly, swim with jet pulses, and have matte skin (ee79542).

### Fixed
- Sunken-city domes no longer float: each rests on a full ring of support or lies broken on the floor (b33d2ad).
- A zone jump could hang forever or land in the wrong zone (93da93e, 6193e98).
- Audio nodes leaked; shaders were warmed for the wrong render target and stalled first draws (6193e98).
- Manta tap targets were far larger than the animal; some labels read "Giant giant" (578a810).
- Black squares with white halos on phones: invalid (NaN/overflowing) pixels are now replaced before fog, bloom and the final image.
- After an update the page could stay at 0% forever when the browser mixed cached old files with new ones; it now re-fetches and reloads once, then shows the error.
