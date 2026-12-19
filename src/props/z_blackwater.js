// Props for the blackwater zone (src/zones/blackwater.js).
// None, on purpose: this is open water with the sea floor 260 m below the route and far outside visibility, so there
// is nothing to seat a prop on, and everything the lamps find is adrift. All of it is in the creature system
// (creatures/packs/blackwater.js), where it can drift, pulse, glow and be recycled around the camera; that includes
// the scenery a prop layer would have held, such as the discarded larvacean houses sinking past (species `sinker`).
// The marine snow is the zone's `snow` setting. No POIs, obstacles or labels follow from an empty layer.
export function register(terrain, env) {
}
