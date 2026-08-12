/**
 * Generates every PWA icon from code — no image dependencies, no binary assets
 * checked in that we can't regenerate. Renders at 4x and downsamples for
 * anti-aliasing, then writes real PNGs via a minimal encoder over node:zlib.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'icons');

/* ── PNG encoding ─────────────────────────────────────────────── */

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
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
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  // 10,11,12 = compression/filter/interlace, all 0

  // Each scanline is prefixed with filter type 0 (None).
  const raw = Buffer.alloc(height * (width * 4 + 1));
  for (let y = 0; y < height; y++) {
    const o = y * (width * 4 + 1);
    raw[o] = 0;
    rgba.copy(raw, o + 1, y * width * 4, (y + 1) * width * 4);
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ── tiny software canvas ─────────────────────────────────────── */

function canvas(size) {
  const px = Buffer.alloc(size * size * 4, 0);

  const blend = (x, y, [r, g, b], a) => {
    if (a <= 0 || x < 0 || y < 0 || x >= size || y >= size) return;
    const i = (y * size + x) * 4;
    const dst = px[i + 3] / 255;
    const out = a + dst * (1 - a);
    if (out <= 0) return;
    px[i] = Math.round((r * a + px[i] * dst * (1 - a)) / out);
    px[i + 1] = Math.round((g * a + px[i + 1] * dst * (1 - a)) / out);
    px[i + 2] = Math.round((b * a + px[i + 2] * dst * (1 - a)) / out);
    px[i + 3] = Math.round(out * 255);
  };

  // Signed distance to a rounded rectangle; negative means inside.
  const sdRoundRect = (px_, py, x, y, w, h, r) => {
    const cx = Math.abs(px_ - (x + w / 2)) - (w / 2 - r);
    const cy = Math.abs(py - (y + h / 2)) - (h / 2 - r);
    const dx = Math.max(cx, 0);
    const dy = Math.max(cy, 0);
    return Math.min(Math.max(cx, cy), 0) + Math.hypot(dx, dy) - r;
  };

  return {
    px,
    /** Fill a rounded rect; `color` may be a fn(t) returning [r,g,b] for a vertical gradient. */
    roundRect(x, y, w, h, r, color, alpha = 1) {
      const x0 = Math.max(0, Math.floor(x));
      const y0 = Math.max(0, Math.floor(y));
      const x1 = Math.min(size, Math.ceil(x + w));
      const y1 = Math.min(size, Math.ceil(y + h));
      for (let py = y0; py < y1; py++) {
        for (let pxx = x0; pxx < x1; pxx++) {
          const d = sdRoundRect(pxx + 0.5, py + 0.5, x, y, w, h, r);
          if (d >= 0) continue;
          const c = typeof color === 'function' ? color((py - y) / h, (pxx - x) / w) : color;
          blend(pxx, py, c, alpha);
        }
      }
    },
    toPng: () => encodePng(size, size, px),
    /** Box-downsample to `target` px for anti-aliasing. */
    downsample(target) {
      const f = size / target;
      const out = Buffer.alloc(target * target * 4);
      for (let y = 0; y < target; y++) {
        for (let x = 0; x < target; x++) {
          let r = 0, g = 0, b = 0, a = 0;
          for (let sy = 0; sy < f; sy++) {
            for (let sx = 0; sx < f; sx++) {
              const i = ((y * f + sy) * size + (x * f + sx)) * 4;
              const al = px[i + 3] / 255;
              r += px[i] * al; g += px[i + 1] * al; b += px[i + 2] * al; a += al;
            }
          }
          const n = f * f;
          const o = (y * target + x) * 4;
          out[o] = a > 0 ? Math.round(r / a) : 0;
          out[o + 1] = a > 0 ? Math.round(g / a) : 0;
          out[o + 2] = a > 0 ? Math.round(b / a) : 0;
          out[o + 3] = Math.round((a / n) * 255);
        }
      }
      return encodePng(target, target, out);
    },
  };
}

/* ── the MindGrid mark ────────────────────────────────────────── */

const INDIGO_DEEP = [30, 27, 75];
const INDIGO = [79, 70, 229];
const AMBER = [251, 191, 36];
const CYAN = [34, 211, 238];

// A 3x3 lit-cell pattern: the "grid" of MindGrid, mid-solve.
const PATTERN = [
  [2, 0, 1],
  [0, 1, 0],
  [1, 0, 2],
];

/**
 * @param size    output edge in px
 * @param bleed   true = full-bleed square (maskable / apple), false = squircle
 * @param artFrac fraction of the canvas the glyph occupies
 */
function drawIcon(size, { bleed, artFrac, opaque = false }) {
  const S = 4;
  const N = size * S;
  const c = canvas(N);

  // Diagonal gradient, eased so there is no visible banding or seam.
  const bg = (t, u) => {
    const d = (t * 0.78 + u * 0.22);
    const e = d * d * (3 - 2 * d);
    return [
      Math.round(INDIGO_DEEP[0] + (INDIGO[0] - INDIGO_DEEP[0]) * e),
      Math.round(INDIGO_DEEP[1] + (INDIGO[1] - INDIGO_DEEP[1]) * e),
      Math.round(INDIGO_DEEP[2] + (INDIGO[2] - INDIGO_DEEP[2]) * e),
    ];
  };

  c.roundRect(0, 0, N, N, bleed ? 0 : N * 0.22, bg);
  void opaque;

  const art = N * artFrac;
  const ox = (N - art) / 2;
  const oy = (N - art) / 2;
  const gap = art * 0.085;
  const cell = (art - gap * 2) / 3;
  const radius = cell * 0.28;

  for (let r = 0; r < 3; r++) {
    for (let col = 0; col < 3; col++) {
      const x = ox + col * (cell + gap);
      const y = oy + r * (cell + gap);
      const kind = PATTERN[r][col];
      if (kind === 0) {
        c.roundRect(x, y, cell, cell, radius, [255, 255, 255], 0.16);
      } else if (kind === 1) {
        c.roundRect(x, y, cell, cell, radius, AMBER, 1);
      } else {
        c.roundRect(x, y, cell, cell, radius, CYAN, 0.92);
      }
    }
  }

  return c.downsample(size);
}

/* ── emit ─────────────────────────────────────────────────────── */

fs.mkdirSync(outDir, { recursive: true });

const targets = [
  ['icon-192.png', 192, { bleed: false, artFrac: 0.6 }],
  ['icon-512.png', 512, { bleed: false, artFrac: 0.6 }],
  ['maskable-192.png', 192, { bleed: true, artFrac: 0.46 }],
  ['maskable-512.png', 512, { bleed: true, artFrac: 0.46 }],
  ['apple-touch-icon.png', 180, { bleed: true, artFrac: 0.58, opaque: true }],
  ['favicon-32.png', 32, { bleed: false, artFrac: 0.66 }],
];

for (const [name, size, opts] of targets) {
  fs.writeFileSync(path.join(outDir, name), drawIcon(size, opts));
  console.log('✓', path.relative(root, path.join(outDir, name)));
}
