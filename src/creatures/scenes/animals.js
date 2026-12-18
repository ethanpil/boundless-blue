// Animal events: bubble-net feeding seen from below, the shark wall, mantas looping in the lamps, the thresher's tail-whip.
// (See index.js for what a scene module provides.)
export default function scene(dir) {
  return { kinds: [], cam: null, tick(c, dt) { return false; }, trigger(kind) { return false; }, reset() {} };
}
