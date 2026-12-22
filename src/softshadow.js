// The low tier's shadows: soft dark patches on the seabed, in place of a shadow map (medium and up have one).
//   under corals, rocks and other solid things: one mesh per chunk, built with it from its obstacles (`patches`)
//   under animals swimming low over the bottom: one mesh for all, moved along the sun's direction (`update`)
// Every patch is a small grid laid on the rendered terrain (shape.floorAt), so it follows the ground, and it multiplies
// what is already drawn. One draw call for the animals and one per chunk; no texture.
import * as THREE from 'three';
import { U } from './water.js';

const G = 5, NV = G * G, NI = (G - 1) * (G - 1) * 6; // a patch: G x G points
const MAX = 40, REACH = 32, HIGH = 7;                // animals at once, how far from the lens (m), how high over the ground (m)

const material = () => new THREE.ShaderMaterial({
  uniforms: { uSigma: U.uSigma },
  // aP: place in the patch (-1..1) and its darkness
  vertexShader: `attribute vec3 aP; varying vec3 vP; varying float vD;
    void main() { vP = aP; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = length(mv.xyz); gl_Position = projectionMatrix * mv; }`,
  // (the haze in front of the ground is not in the shade: the patch fades with it)
  fragmentShader: `uniform vec3 uSigma; varying vec3 vP; varying float vD;
    void main() { float r = clamp(1.0 - dot(vP.xy, vP.xy), 0.0, 1.0); gl_FragColor = vec4(vec3(1.0 - vP.z * r * r * (3.0 - 2.0 * r) * exp(-uSigma.g * vD)), 1.0); }`,
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12,
  blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
});
let MAT = null;

function geometry(n) {
  const g = new THREE.BufferGeometry(), idx = new Uint16Array(n * NI);
  for (let p = 0, k = 0; p < n; p++) for (let j = 0; j < G - 1; j++) for (let i = 0; i < G - 1; i++) {
    const a = p * NV + j * G + i;   // (z is -s: this order faces up)
    idx[k++] = a; idx[k++] = a + 1; idx[k++] = a + G; idx[k++] = a + 1; idx[k++] = a + G + 1; idx[k++] = a + G;
  }
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * NV * 3), 3));
  g.setAttribute('aP', new THREE.BufferAttribute(new Float32Array(n * NV * 3), 3));
  return g;
}
// Patch p of geometry g: an ellipse round (x, s), half axes a along the unit direction (dx, ds) and b across it.
// s0: the travel distance the mesh's own origin stands at.
function lay(g, p, shape, x, s, s0, dx, ds, a, b, dark) {
  const P = g.attributes.position.array, Q = g.attributes.aP.array;
  for (let j = 0, k = p * NV * 3; j < G; j++) for (let i = 0; i < G; i++, k += 3) {
    const u = (2 * i) / (G - 1) - 1, v = (2 * j) / (G - 1) - 1;
    const px = x + dx * a * v + ds * b * u, ps = s + ds * a * v - dx * b * u;
    P[k] = px; P[k + 1] = shape.floorAt(px, ps) + 0.015; P[k + 2] = s0 - ps;
    Q[k] = u; Q[k + 1] = v; Q[k + 2] = dark;
  }
}
function mesh(g) {
  const m = new THREE.Mesh(g, MAT || (MAT = material()));
  m.renderOrder = -5; m.matrixAutoUpdate = false; // (before the water surface and the particles)
  return m;
}

// Half the width of an animal, as a share of its length (animals are built one unit long, along z).
function halfWidth(g) {
  if (g.userData.halfW === undefined) { if (!g.boundingBox) g.computeBoundingBox(); g.userData.halfW = g.boundingBox.max.x; }
  return g.userData.halfW;
}

export class SoftShadows {
  constructor(world, shape) {
    this.world = world; this.shape = shape;
    const g = this.g = geometry(MAX);
    for (const k of ['position', 'aP']) g.attributes[k].setUsage(THREE.DynamicDrawUsage);
    this.mesh = mesh(g); this.mesh.frustumCulled = false; this.mesh.visible = false;
    this.mesh.matrixAutoUpdate = true;
    world.add(this.mesh);
  }

  // Terrain calls this at the end of a chunk's build: a generator, a few patches at a time.
  *patches(chunk) {
    const L = [], sh = this.shape;
    for (const o of chunk.obstacles) {
      const hx = o.bx - o.ax, hs = o.bs - o.as, l = Math.hypot(hx, hs), a = l / 2 + o.r * 1.45;
      if (o.r < 0.18 || a > 4.5 || L.length >= 90) continue;     // (stems; hulls and walls, whose capsule says little about their foot)
      const x = (o.ax + o.bx) / 2, s = (o.as + o.bs) / 2, f = sh.floorAt(x, s), low = Math.min(o.ay, o.by) - o.r;
      if (low > f + 0.35 || Math.max(o.ay, o.by) + o.r < f + 0.1) continue; // (off the ground, or in it)
      L.push([x, s, l > 0.01 ? hx / l : 1, l > 0.01 ? hs / l : 0, a, o.r * 1.45]);
    }
    if (!L.length) return;
    yield;
    const g = geometry(L.length);
    for (let p = 0; p < L.length; p++) {
      const [x, s, dx, ds, a, b] = L[p];
      lay(g, p, sh, x, s, chunk.s0, dx, ds, a, b, 0.62);
      if (p % 12 === 11) yield;
    }
    g.computeBoundingSphere();
    const m = mesh(g);
    chunk.group.add(m);
    chunk.props.push({ object: m, dispose: () => g.dispose() }); // (as a populator's result: terrain.js culls and frees it)
  }

  update(creatures, cam, Oz) {
    const L = U.uSunDir.value, g = this.g, sh = this.shape;
    const sun = Math.min(1, 1.5 * U.uSunScatter.value) * (1 - U.uNight.value) * (1 - 0.6 * U.uCloud.value) * (1 - Math.min(1, U.uLamp.value));
    let n = 0;
    if (sun > 0.05 && L.y > 0.2) {
      const tx = -L.x / L.y, ts = L.z / L.y, s0 = -Oz; // (s runs against z)
      for (let pass = 0; pass < 2; pass++) // (first the few and the large, then the schools)
      for (const e of creatures.enc) {
        if (n >= MAX) break;
        if ((e.n > 5) !== (pass > 0)) continue;
        if (e.done || e.fade < 0.3 || e.dist > REACH + 15 || e.baseSize < 0.22) continue;
        const wide = halfWidth(e.mesh.geometry);
        if (wide < 0.03) continue; // (garden eels standing in their holes)
        for (let i = 0, k = 0; i < e.n && n < MAX && k < 10; i++) { // (at most ten of a school)
          const x = e.P[i * 3], y = e.P[i * 3 + 1], s = -(e.anchorZ + e.P[i * 3 + 2]), size = e.SZ[i];
          if (Math.hypot(x - cam.x, s - s0 + cam.z) > REACH) continue;
          let h = y - sh.floorAt(x, s);
          if (h > HIGH || h < -0.5) continue;
          h = Math.max(0, h);
          // the higher it swims, the larger and fainter
          const fx = e.F[i * 3], fs = -e.F[i * 3 + 2], l = Math.hypot(fx, fs) || 1, q = 1 - h / HIGH;
          k++;
          lay(g, n++, sh, x + tx * h, s + ts * h, s0, l > 0.05 ? fx / l : 1, l > 0.05 ? fs / l : 0, size * 0.56 + 0.1 * h, size * (wide * 1.35 + 0.05) + 0.03 + 0.1 * h, 0.85 * sun * q * e.fade);
        }
      }
    }
    this.mesh.visible = n > 0;
    if (!n) return;
    this.mesh.position.z = Oz;
    g.setDrawRange(0, n * NI);
    for (const k of ['position', 'aP']) { const A = g.attributes[k]; A.clearUpdateRanges(); A.addUpdateRange(0, n * NV * 3); A.needsUpdate = true; }
  }
}
