// Macro moments: the craft settles beside something small and the camera looks close.
// (See index.js for what a scene module provides.)
export default function scene(dir) {
  return { kinds: [], cam: null, tick(c, dt) { return false; }, trigger(kind) { return false; }, reset() {} };
}
