// The sea reacts to the craft: animals that notice it (a sea lion at the lens, dolphins riding alongside).
// (See index.js for what a scene module provides.)
export default function scene(dir) {
  return { kinds: [], cam: null, tick(c, dt) { return false; }, trigger(kind) { return false; }, reset() {} };
}
