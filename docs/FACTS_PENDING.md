# Facts waiting for a source check

On-screen facts must come from a page that was opened and read (see `CLAUDE.md`, "Facts need sources"). The facts below were
written from search-result text while the source pages could not be reached, so they are **not shown**: each sits under
`pendingFacts` (species packs) or `PENDING_FACT` (props) next to its species or object, which the app ignores.

To release one: open the page, check the wording against it (prefer the conservative reading), move the entry to `facts` /
`FACT`, and add the source to `docs/SOURCES.md`. Delete it from this file.

## Animal groups (`src/creatures/packs/groups.js`)

| Key | Fact as written | Claimed source |
| --- | --- | --- |
| `ochreStar`, `ochreStarOrange` | In a 1966 experiment, removing ochre sea stars from a rocky shore let mussels crowd out other species. The term "keystone species" came from that work. | pubs.usgs.gov/publication/70175674 |
| `sunflowerStar` | Sunflower sea stars grow to about a metre across. A wasting disease that began in 2013 killed about nine in ten of them. | fisheries.noaa.gov/species/sunflower-sea-star; an Oregon State University news story on its critically endangered listing |
| `featherStar`, `featherStarBlack` | Feather stars are relatives of sea stars. They catch drifting food with their feathery arms and cling on with small hooked legs called cirri. | libguides.nova.edu/crinoids/ecology; en.wikipedia.org/wiki/Crinoid |
| `featherStarRed`, `featherStarBanded` | Feather stars can crawl, and many can swim with their arms, but most stay put. | libguides.nova.edu/crinoids/ecology; en.wikipedia.org/wiki/Crinoid |
| `bandedKrait` | Banded sea kraits hunt in the sea but return to land to rest, digest their food and lay their eggs. | animaldiversity.org/accounts/Laticauda_colubrina |
| `oliveSeaSnake` | Olive sea snakes give birth to live young at sea, and must come up to the surface to breathe. | ecologyasia.com/verts/snakes/olive-sea-snake.htm |
| `giantFrogfish`, `wartyFrogfish` | A frogfish sits still and twitches a lure on a rod-like spine. Its strike can take as little as 6 thousandths of a second. | en.wikipedia.org/wiki/Frogfish |
| `paintedFrogfish` | When a frogfish strikes, its mouth opens to as much as 12 times its volume and sucks the prey in with the water. | en.wikipedia.org/wiki/Frogfish; floridamuseum.ufl.edu (striated frogfish profile) |
| `nautilus` | A nautilus has about 90 tentacles with no suckers. Its shell is divided into chambers, which it uses to adjust its buoyancy. | en.wikipedia.org/wiki/Chambered_nautilus |
| `bigfinSquid` | The bigfin squid has eight arms and two tentacles that bend like elbows. It has been seen alive only a couple of dozen times. | oceanexplorer.noaa.gov/okeanos/explorations/ex2107/features/bigfin-squid/bigfin-squid.html |
| `yetiCrab` | The yeti crab was discovered in 2005 at hydrothermal vents south of Easter Island. The hairs on its arms are covered with bacteria. | mbari.org/discovery-of-yeti-crab |
| `baskingShark` | The basking shark is the second-largest fish, after the whale shark. It filters plankton from the water it swims through. | en.wikipedia.org/wiki/Basking_shark |

## Animal events (`src/creatures/scenes/animals.js`, `src/creatures/packs/events.js`)

These were removed from the pack by their author; the wordings are kept here.

| Key | Fact as written | Claimed source |
| --- | --- | --- |
| `thresher` | Pelagic threshers hunt sardines with overhead slaps of the tail, hard enough to stun or kill several fish at once. | ncbi.nlm.nih.gov/pmc/articles/PMC3707734/ |
| `reefSharkWall` | By day, hundreds of grey reef sharks rest together in the current of a reef pass at Fakarava; at night they hunt. | nationalgeographic.com/animals/article/world-highest-concentration-gray-reef-sharks |
| `mantaLamp` | At night, lights draw in plankton, and mantas come to feed on it. | en.wikipedia.org/wiki/Manta_ray_night_dive |

## Galápagos (`src/creatures/packs/galapagos.js`, `src/props/z_galapagos.js`)

Species (`pendingFacts` in the pack):

| Key | Fact as written | Claimed source |
| --- | --- | --- |
| `marineIguana` | Marine iguanas are the only lizards known to forage in the sea; they live off the algae that grow there. | nhm.ac.uk/discover/shrinking-galapagos-marine-iguanas.html |
| `iguanaSwim` | A marine iguana's feeding dive usually lasts 5 to 10 minutes; afterwards it warms up again in the sun on the rocks. | whoi.edu/ocean-learning-hub/multimedia/gobble-gobble/ |
| `galPenguin` | The Galápagos penguin is the most northerly penguin: its range lies on the equator. | en.wikipedia.org/wiki/Galapagos_penguin |
| `galSeaLion` | Galápagos sea lions feed mostly on sardines, and sometimes travel 10 to 15 km from the coast to hunt. | en.wikipedia.org/wiki/Gal%C3%A1pagos_sea_lion |
| `galSalema`, `galSalemaRun` | Black-striped salema live only around the Galápagos, where they gather in large schools by day. | reeflifesurvey.com/species/xenocys-jessiae |
| `galSurgeon` | The razor surgeonfish was first described from the Galápagos, in 1846; it forms large schools on shallow reefs. | en.wikipedia.org/wiki/Prionurus_laticlavius |
| `galKingAngel` | Adult king angelfish have been seen cleaning parasites off sharks. | uncertain (Wikipedia or FishBase): find a source before use |
| `galHogfish` | A Mexican hogfish starts life as a female and later becomes a male; large males grow a hump between the eyes. | en.wikipedia.org/wiki/Mexican_hogfish |
| `galShark` | Galapagos sharks keep mostly to oceanic islands, where they are often the most abundant shark in shallow water. | floridamuseum.ufl.edu/discover-fish/species-profiles/galapagos-shark/ |
| `galCowray` | Golden cownose rays are often found in schools. | uncertain: find a source before use |
| `galCrab` | Sally Lightfoot crabs have been seen picking ticks off marine iguanas. | en.wikipedia.org/wiki/Grapsus_grapsus |

Props (`PENDING_FACT` in `z_galapagos.js`):

| Key | Fact as written | Claimed source |
| --- | --- | --- |
| `pencil` (Pencil urchin) | This pencil urchin lives around the Galápagos, Cocos and Clipperton; it was once counted as the same species as its mainland relative. | en.wikipedia.org/wiki/Eucidaris_galapagensis |
| `star` (Chocolate chip sea star) | The chocolate chip star of the eastern Pacific is the only species in its genus. | en.wikipedia.org/wiki/Nidorellia |
| `cushion` (Panamic cushion star) | The Panamic cushion star lives on shallow rocky bottoms from the Gulf of California to northern Peru. | en.wikipedia.org/wiki/Pentaceraster_cumingi |
| `cups` (Orange cup coral) | Orange cup corals carry no symbiotic algae, so they can grow on shaded rock and in caverns. | en.wikipedia.org/wiki/Orange_cup_coral |
| `turf` (Algal turf) | Sea urchins, fishes and marine iguanas are the important grazers of the shallow rocks here. | frontiersin.org/journals/marine-science/articles/10.3389/fmars.2018.00279/full |
| `lettuce` (Sea lettuce) | Sea lettuce is by far the most abundant seaweed of the shallow Galápagos shore, and grazers find it very palatable. | frontiersin.org/journals/marine-science/articles/10.3389/fmars.2018.00279/full |

## Southern Reef (`src/creatures/packs/rockyreef.js`, `src/props/z_rockyreef.js`)

No source is recorded for any of these: find one for each before use.

Species (`pendingFacts` in the pack):

| Key | Fact as written | Claimed source |
| --- | --- | --- |
| `giantCuttle` | Each winter, giant Australian cuttlefish gather in their tens of thousands to breed on reefs near Point Lowly, South Australia. | none recorded |
| `giantCuttleMale` | Small male giant cuttlefish can pass as females to slip past a big male guarding his mate. | none recorded |
| `leafyDragon` | The leafy seadragon lives only in southern Australian waters, and is South Australia's marine emblem. | none recorded |
| `weedyDragon` | Seadragons have no pouch: the male carries the eggs fixed to the underside of his tail. | none recorded |
| `portJackson` | A female Port Jackson shark wedges her spiral egg case into a rock crevice with her mouth. | none recorded |
| `blueGroper` | All western blue groper begin life as females; some later become males, turning from green to blue. | none recorded |
| `oldWife` | The old wife is the only species in its family. | none recorded |
| `smoothRay` | The smooth stingray is the largest of the Australian stingrays, growing to about 2 m across. | none recorded |
| `ausSeaLion` | The Australian sea lion is the only seal or sea lion found nowhere but Australia. | none recorded |

Props (`PENDING_FACT` in `z_rockyreef.js`):

| Key | Fact as written | Claimed source |
| --- | --- | --- |
| `kelp` (Golden kelp) | Golden kelp is the dominant seaweed of the Great Southern Reef, some 8,000 km of temperate reef around southern Australia. | none recorded |
| `jewel` (Jewel anemones) | Jewel anemones multiply by splitting in two, so they are found packed together in close groups. | none recorded |
| `tulip` (Sea tulip) | A sea tulip is a stalked sea squirt; its bright colour comes from a sponge growing over it. | none recorded |
| `ground` (Cuttlefish ground) | Giant Australian cuttlefish gather on rocky reef to breed in winter, and the males far outnumber the females. | none recorded |

## Blue Chase (`src/creatures/packs/bluechase.js`)

| Key | Fact as written | Claimed source |
| --- | --- | --- |
| `bcSailfish` | Sailfish hunt in groups, raising their sails to herd sardines into tight balls and taking turns to slash at them with their bills. | none recorded (drafted without a source page) |
| `bcMarlin` | Blue marlin can light up the bars on their flanks when excited, and are among the fastest fish in the sea. | none recorded |
| `bcMahi` | Mahi-mahi change colour rapidly while hunting, flashing through blue, green and gold. | none recorded |
| `bcFlying` | Flying fish escape predators by leaping from the water and gliding on their enlarged pectoral fins. | none recorded |
| `bcSkipjack` | Skipjack tuna are among the most abundant tunas, schooling in large numbers in warm ocean waters. | none recorded |

## Rig Reef (`src/creatures/packs/rigreef.js`, `src/props/z_rigreef.js`)

Drafted from general knowledge; no page was opened for any of them.

| Key | Fact as written | Claimed source |
| --- | --- | --- |
| `cormorant` | Cormorants chase fish underwater by kicking with both webbed feet together, their wings held against the body. | none recorded |
| `jackMackerel`, `jackRun` | Jack mackerel school round platforms and reefs off California and can live for more than 30 years. | none recorded |
| `vermilionRockfish` | Vermilion rockfish live among rocks and platform legs from about 50 to 150 m, the young ones shallower. | none recorded |
| `copperRockfish` | Copper rockfish hold close to rocks and seldom move far from home. | none recorded |
| `bocaccio` | Young bocaccio settle in large numbers on the legs of oil platforms off southern California. | none recorded |
| `halfmoon` | Halfmoons are chubs that eat both seaweed and small animals. | none recorded |
| `rockCrab` | Red rock crabs crack open snails and barnacles with their black-tipped claws. | none recorded |

Props (`PENDING_FACT` in `z_rigreef.js`):

| Key | Fact as written | Claimed source |
| --- | --- | --- |
| `leg` (Platform leg) | Platforms off southern California stand in water from about 10 m to several hundred metres deep; their legs carry more fish per square metre than most natural reefs. | none recorded |
| `mound` (Shell mound) | Mussels and other animals that fall from a platform build a mound of shells on the seabed below it. | none recorded |
| `mussel` (California mussels) | Mussels dominate the upper legs of the platforms, where the water is warm and full of plankton. | none recorded |
| `anode` (Sacrificial anode) | Blocks of zinc or aluminium bolted to the steel corrode in its place, protecting the platform from rust. | none recorded |

## Sardine Run (`src/creatures/packs/sardinerun.js`)

Drafted from memory in a build environment that could not open any source page; check every wording.

| Key | Fact as written | Claimed source |
| --- | --- | --- |
| `srSardine`, `srSardineRun` | Each winter, sardines move north along the coast of South Africa in shoals that can be kilometres long. | none recorded |
| `srDolphin` | Common dolphins herd sardines into tight bait balls near the surface, where other predators join in. | none recorded |
| `srCopper` | Copper sharks, also called bronze whalers, follow the sardine run in large numbers. | none recorded |
| `srDusky` | Dusky sharks are among the large sharks that gather on the sardine shoals. | none recorded |
| `srFurSeal` | Cape fur seals feed on the sardine shoals close to the coast. | none recorded |
| `srShad` | Shad, known in South Africa as elf, chase the sardines along the coast. | none recorded |
| `srBrydes` | Bryde's whales lunge through bait balls with their mouths wide open. | none recorded |
| `srGannet` | Cape gannets dive into the sea from the air and chase fish a few metres under the surface. | none recorded |

## Squid Run (`src/creatures/packs/squidrun.js`)

Written from general knowledge while no source page could be opened; none is shown. Props in `z_squidrun.js` carry
names only and no `PENDING_FACT`.

| Key | Fact as written | Claimed source |
| --- | --- | --- |
| `srSwarmA`-`D`, `srSquidBall`, `srSquidRun` | Market squid gather in huge numbers to spawn over sandy bottoms, and most die soon after spawning. | none recorded |
| `srSquidSpawn` | A female market squid attaches finger-like capsules, each holding a couple of hundred eggs, to the sand. | none recorded |
| `srAngelShark` | Pacific angel sharks lie buried in sand and ambush passing fish and squid. | none recorded |
| `srHornShark` | Horn sharks are nocturnal and have a sharp spine in front of each dorsal fin. | none recorded |
| `srBatRay` | Bat rays feed on the bottom, digging out clams and other animals from the sand. | none recorded |

## Coral Triangle Pass (`src/creatures/packs/ctpass.js`)

Drafted from general knowledge in the 2026-12-20 build: no page has been opened for these yet, so each needs a source found
and read before it can go on screen. The zone's props reuse existing templates and their existing (sourced) facts; the
zone adds no prop facts.

| Key | Fact as written | Claimed source |
| --- | --- | --- |
| `ctpAnthias` | Sea goldies live in harems: when the male dies, the largest female changes sex and takes his place. | none yet |
| `ctpFusilier` | Fusiliers feed on plankton in mid water by day and shelter in the reef at night. | none yet |
| `ctpBarracuda` | Chevron barracuda gather by day in large, slowly circling schools. | none yet |
| `giantTrevally` | Giant trevally are the largest of the trevallies and hunt fish around reefs and channels, often in small groups. | none yet |
| `ctpGreyReef` | Grey reef sharks often gather on the current-swept outer edges of reefs and channels. | none yet |

## Bright zones (2026-12-22)

Dolphin Playground, Mobula Party, Parrotfish Parade, Butterflyfish Lagoon, Sea Lion Nursery and Grouper Gathering. Written
from general knowledge; no page has been opened for any of these, so none is shown.

| Key | Fact as written | Claimed source |
| --- | --- | --- |
| `spinner` | Spinner dolphins leap from the water and turn several times along their length before they fall back. | none yet |
| `spinnerPod` | Spinner dolphins rest in shallow sandy bays by day and hunt offshore at night. | none yet |
| `mobulaRun` | Pygmy devil rays gather in schools that can number in the thousands. | none yet |
| `mobulaLeap` | Devil rays leap from the water and land flat with a loud slap; nobody knows for certain why. | none yet |
| `bumphead` | Male bumphead parrotfish ram each other head-on, and the crack can be heard underwater. | none yet |
| `ppConvict` | Convict tangs graze in swarms that overwhelm the damselfish guarding their patches of algae. | none yet |
| `blGolden` | Golden butterflyfish live only in the Red Sea and the Gulf of Aden, often resting under table corals by day. | none yet |
| `blPyramid` | Pyramid butterflyfish feed on plankton in open water above the reef, in schools of hundreds. | none yet |
| `blBlacktip` | Blacktip reef sharks live in water so shallow that their dorsal fins break the surface. | none yet |
| `puPup` | Sea lion pups gather in groups to play, and carry sea stars, shells and seaweed about as toys. | none yet |
| `puMother` | A mother sea lion finds her own pup in the crowd by its call and its smell. | none yet |
| `puBarber` | Barberfish clean parasites off other fish, and off turtles and sharks. | none yet |
| `gpGrouper` | Camouflage groupers gather by the thousand in a few reef passes each year and spawn around the full moon. | none yet |
| `gpConvict` | Convict tangs graze in crowds, which lets them swamp the fish that guard patches of algae. | none yet |
