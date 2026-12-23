// Scene modules: choreographed moments, each in its own file so they can be written side by side (the older ones
// live in moments.js and events.js). A module's default export is (dir) => scene, with dir the creature Director:
//   kinds   ['name', ...]  debug names: ?event=<name> and __ocean.creatures.director.triggerEvent('<name>')
//   cam     optional camera request (camRequest() below, the same fields as Moments.cam): the scene sets wT (0..1) and
//           the gaze / speed / alt fields and calls easeCam(cam, dt) in its tick; the director hands the request with
//           the largest weight to the camera (CameraDirector.moment), so a scene must drop wT to 0 when it ends
//   tick(c, dt)    every director update while time runs (c: the creatures' camera context); true if it spawned
//   trigger(kind)  start now, for debugging; true when it started
//   reset()        zone jump: forget everything (animals are removed by creatures.reset())
// A scene that spawns animals must respect the director's budgets (dir.sys.maxTris and friends) like events.js does,
// keep the Encounter's single hidden class, and never look up a position from before a zone jump.
import react from './react.js';
import animals from './animals.js';
import macro from './macro.js';
import bluechase from './bluechase.js';
import rigreef from './rigreef.js';
import sardinerun from './sardinerun.js';
import squidrun from './squidrun.js';
import dolphinbay from './dolphinbay.js';
import mobulas from './mobulas.js';
import parrotreef from './parrotreef.js';
import butterflylagoon from './butterflylagoon.js';
import pups from './pups.js';
import grouperpass from './grouperpass.js';
import classics from './classics.js';

export const SCENES = [react, animals, macro];
SCENES.push(bluechase);
SCENES.push(rigreef);
SCENES.push(sardinerun);
SCENES.push(squidrun);
SCENES.push(dolphinbay);
SCENES.push(mobulas);
SCENES.push(parrotreef);
SCENES.push(butterflylagoon);
SCENES.push(pups);
SCENES.push(grouperpass);
SCENES.push(...classics); // (one staged visit per older zone)

export const camRequest = () => ({ w: 0, wT: 0, gaze: false, gx: 0, gy: 0, gz: 0, yaw: 0, pitch: 0, speed: 1, alt: 0, zoom: 1, brake: false, low: 0, pmin: -0.5, kind: '' }); // (zoom: lens factor at full weight, 1 = the zone's own lens; brake: the craft slows sooner, for animals that stay at one place)
// True while a signature moment or another scene module holds (or is still easing) a camera request. Ask this, not
// CameraDirector.moment: the director writes the winning request there only after every scene has ticked, so during
// a tick that field shows the signature moment alone.
export function camBusy(dir, cam, min = 0.01) {
  if (dir.moments && dir.moments.cam.w > min) return true;
  for (const sc of dir.scenes || []) if (sc.cam && sc.cam !== cam && sc.cam.w > min) return true;
  return false;
}
// about 2 s in and 3 s out, as the signature moments
export function easeCam(cam, dt) {
  cam.w += (cam.wT - cam.w) * Math.min(1, dt * (cam.wT > cam.w ? (cam.brake ? 1.3 : 0.55) : 0.35));
  if (cam.w < 0.002 && cam.wT === 0) cam.w = 0;
}
