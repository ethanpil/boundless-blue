// The root of a paired fin, packed into one attribute value of its vertices (0 .. 65535, exact in a float and in an Int16):
// x (body widths are under +-0.25 of the length), y (+-0.5), and whether it is a pelvic fin, which trims and does not row.
// Read back in shader.js (crDeform, `hinge`). Written by build.js and tools/models/convert.mjs. No imports: Node tools use it too.
export const packHinge = (x, y, pelvic) => (pelvic ? 32768 : 0)
  + Math.round(Math.min(1, Math.max(0, x * 2 + 0.5)) * 126) * 256 + Math.round(Math.min(1, Math.max(0, y + 0.5)) * 254) + 1;
// (the same fin on a body stretched by kx, ky)
export function scaleHinge(k, kx, ky) {
  const pelvic = k > 32768, q = k - 1 - (pelvic ? 32768 : 0), x = Math.floor(q / 256);
  return packHinge((x / 252 - 0.25) * kx, ((q - x * 256) / 254 - 0.5) * ky, pelvic);
}
