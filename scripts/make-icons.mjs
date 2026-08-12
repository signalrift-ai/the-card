// Generates the app icons as real PNGs with no external dependencies.
// Draws a rounded credit card on a deep indigo field, with a chip and a stripe.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');

function crc32(buf) {
  let c;
  const table = crc32.table || (crc32.table = (() => {
    const t = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c;
    }
    return t;
  })());
  c = -1;
  for (let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// Signed distance to a rounded rectangle, used for anti-aliased edges.
function sdRoundRect(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - (hw - r);
  const qy = Math.abs(py - cy) - (hh - r);
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
}

function render(size, { maskable = false } = {}) {
  const buf = Buffer.alloc(size * size * 4);
  const s = size / 512; // design is authored at 512px
  // Brand: navy field, blue-to-cyan card face.
  const bgTop = [10, 22, 52];
  const bgBottom = [5, 11, 26];
  const cardTop = [0, 194, 255];
  const cardBottom = [8, 42, 107];

  // A maskable icon must keep its art inside the safe zone (80% of the canvas).
  const cardScale = maskable ? 0.72 : 0.86;
  const cw = 512 * 0.5 * cardScale * 1.24;
  const ch = 512 * 0.5 * cardScale * 0.80;
  const cx = 256;
  const cy = 256;
  const radius = 44 * cardScale;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / s;
      const dy = (y + 0.5) / s;
      let col = mix(bgTop, bgBottom, clamp01(dy / 512));

      // Card face
      const d = sdRoundRect(dx, dy, cx, cy, cw, ch, radius);
      if (d < 2) {
        const a = clamp01(0.5 - d / 2);
        const t = clamp01((dx - (cx - cw) + (dy - (cy - ch))) / (cw * 2 + ch * 2));
        let face = mix(cardTop, cardBottom, t);

        // Diagonal sheen across the upper-left half.
        const sheen = clamp01(1 - Math.abs(dx * 0.6 + dy - 300) / 150) * 0.16;
        face = mix(face, [255, 255, 255], sheen);

        // Magnetic stripe
        const stripeTop = cy - ch + 34 * cardScale;
        const stripeH = 42 * cardScale;
        if (dy > stripeTop && dy < stripeTop + stripeH) {
          const ea = clamp01(Math.min(dy - stripeTop, stripeTop + stripeH - dy) / 2);
          face = mix(face, [17, 19, 30], 0.82 * ea);
        }

        // Chip
        const chipD = sdRoundRect(dx, dy, cx - cw + 62 * cardScale, cy + 8 * cardScale, 34 * cardScale, 26 * cardScale, 8 * cardScale);
        if (chipD < 1) face = mix(face, [246, 214, 122], clamp01(0.5 - chipD / 1) * 0.95);

        // Two abstract "number" bars along the bottom edge.
        for (const [bx, bw] of [[0, 96], [116, 58]]) {
          const barD = sdRoundRect(
            dx, dy,
            cx - cw + (62 + bx + bw / 2) * cardScale,
            cy + ch - 44 * cardScale,
            (bw / 2) * cardScale, 9 * cardScale, 9 * cardScale,
          );
          if (barD < 1) face = mix(face, [255, 255, 255], clamp01(0.5 - barD) * 0.5);
        }

        col = mix(col, face, a);
      }

      const i = (y * size + x) * 4;
      buf[i] = Math.round(clamp01(col[0] / 255) * 255);
      buf[i + 1] = Math.round(clamp01(col[1] / 255) * 255);
      buf[i + 2] = Math.round(clamp01(col[2] / 255) * 255);
      buf[i + 3] = 255;
    }
  }
  return encodePng(size, size, buf);
}

mkdirSync(OUT, { recursive: true });
const targets = [
  ['icon-192.png', 192, {}],
  ['icon-512.png', 512, {}],
  ['icon-maskable-512.png', 512, { maskable: true }],
  ['apple-touch-icon.png', 180, {}],
  ['favicon.png', 64, {}],
];
for (const [name, size, opts] of targets) {
  writeFileSync(resolve(OUT, name), render(size, opts));
  console.log(`wrote icons/${name} (${size}x${size})`);
}
