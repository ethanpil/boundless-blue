// Hands-off tours: a list of zones the pilot takes the viewer through, each for a few minutes, under the same cover as a
// zone jump (hud.js `_stop`). Chosen on the start screen or in the Zones sheet; ?tour=<id> starts one from a link.
// Worker-safe data only (the start screen loads it before the engine).
//   time   time of day set at every stop (a stop's own `time` wins); without one the sea keeps its own clock
//   secs   how long each stop lasts (a stop's own `secs` wins); the clock rests while the dive is paused, while an
//          animal is followed and while something is happening in front of the camera
//   event  something rare to bring about a while after arriving (Director.triggerEvent); it may find no room, and then
//          the stop is simply a good place to be
//   half   'N' or 'S': the hemisphere a polar stop has to be in (penguins live in the south only)
export const TOURS = [
  { id: 'giants', label: 'Giants', sub: 'whale sharks, great whales, mantas', secs: 170, time: 'day', stops: [
    { z: 'whaleshark' }, { z: 'mobulas' }, { z: 'pelagic', event: 'sperm' }, { z: 'galapagos' }, { z: 'sardinerun', event: 'brydes', secs: 200 }, { z: 'whalefall' }, { z: 'iceedge', event: 'narwhalrise' }] },
  { id: 'night', label: 'Night', sub: 'glowing water, hunters after dark', secs: 170, time: 'night', stops: [
    { z: 'biobay', event: 'bayhunt' }, { z: 'squidrun' }, { z: 'reef' }, { z: 'blackwater' }, { z: 'kelp' }, { z: 'softcoral' }] },
  { id: 'colours', label: 'Colours', sub: 'the brightest reefs of all', secs: 160, time: 'day', stops: [
    { z: 'reef' }, { z: 'ctpass' }, { z: 'butterflylagoon' }, { z: 'softcoral' }, { z: 'parrotreef' }, { z: 'anemone' }, { z: 'rockyreef' }] },
  { id: 'playful', label: 'Playful', sub: 'dolphins, sea lions, otters, penguins', secs: 160, time: 'day', stops: [
    { z: 'dolphinbay' }, { z: 'pups' }, { z: 'otterkelp' }, { z: 'polar', half: 'S', event: 'penguinrush' }, { z: 'rigreef', event: 'sealions' }] },
  { id: 'lost', label: 'Lost places', sub: 'wrecks, ruins, caves, rigs', secs: 180, time: 'morning', stops: [
    { z: 'wreck' }, { z: 'ruins' }, { z: 'cave' }, { z: 'sunkenforest' }, { z: 'rigreef' }, { z: 'bluehole' }] },
  { id: 'descent', label: 'Into the deep', sub: 'from sunlight to the trench', secs: 170, time: 'day', stops: [
    { z: 'reef' }, { z: 'wall' }, { z: 'pelagic' }, { z: 'coldcoral' }, { z: 'lostcity' }, { z: 'abyss' }, { z: 'vents' }, { z: 'hadal' }] },
];
export const tourOf = (id) => TOURS.find((t) => t.id === id) || null;
export const stopTime = (t, i) => t.stops[i].time || t.time || '';
export const stopSecs = (t, i) => t.stops[i].secs || t.secs;
export const tourMinutes = (t) => Math.round(t.stops.reduce((n, _, i) => n + stopSecs(t, i), 0) / 60);
