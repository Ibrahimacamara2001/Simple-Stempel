// Stempel-Grafik als PNG: Kreise mit Symbol (gestempelt) bzw. Ring (offen).
// Ohne Foto komplett ohne Abhängigkeiten; mit Hintergrundfoto wird sharp genutzt.
import { deflateSync } from 'node:zlib';
import { crc32 } from './zip';
import type { StampSymbol } from './types';

type RGB = [number, number, number];

export function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) || 0) as RGB;
}

export function encodePng(w: number, h: number, rgba: Uint8Array): Buffer {
  const stride = w * 4 + 1;
  const rows = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    rows[y * stride] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(rows, y * stride + 1);
  }
  const chunk = (type: string, data: Buffer) => {
    const t = Buffer.from(type, 'ascii');
    const l = Buffer.alloc(4); l.writeUInt32BE(data.length);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc32(Buffer.concat([t, data])));
    return Buffer.concat([l, t, data, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

class Canvas {
  px: Uint8Array;
  constructor(public w: number, public h: number, bg: RGB | null) {
    this.px = new Uint8Array(w * h * 4);
    if (bg) for (let i = 0; i < w * h; i++) this.px.set([bg[0], bg[1], bg[2], 255], i * 4);
  }
  /** Farbe c mit Deckkraft a über das Pixel legen (Porter-Duff "over") */
  blend(x: number, y: number, c: RGB, a: number) {
    if (a <= 0 || x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    const da = this.px[i + 3] / 255;
    const oa = a + da * (1 - a);
    for (let k = 0; k < 3; k++) this.px[i + k] = Math.round((c[k] * a + this.px[i + k] * da * (1 - a)) / oa);
    this.px[i + 3] = Math.round(oa * 255);
  }
  /** Form über Distanzfunktion zeichnen (negativ = innen), mit Kantenglättung */
  shape(cx: number, cy: number, r: number, c: RGB | ((x: number, y: number) => RGB), alpha: number, dist: (x: number, y: number) => number) {
    for (let y = Math.floor(cy - r - 2); y <= Math.ceil(cy + r + 2); y++)
      for (let x = Math.floor(cx - r - 2); x <= Math.ceil(cx + r + 2); x++) {
        const cov = Math.min(1, Math.max(0, 0.5 - dist(x + 0.5, y + 0.5)));
        if (cov > 0) this.blend(x, y, typeof c === 'function' ? c(x + 0.5, y + 0.5) : c, cov * alpha);
      }
  }
  png() { return encodePng(this.w, this.h, this.px); }
}

// ---------- Distanzfunktionen (Koordinaten relativ zur Mitte, y nach unten)
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const seg = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
  const dx = bx - ax, dy = by - ay;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};
const circle = (px: number, py: number, cx: number, cy: number, r: number) => Math.hypot(px - cx, py - cy) - r;
const box = (px: number, py: number, hx: number, hy: number, rad: number) => {
  const qx = Math.abs(px) - hx + rad, qy = Math.abs(py) - hy + rad;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad;
};

function star(px: number, py: number, r: number) { // nach Inigo Quilez, y nach oben
  let x = px, y = -py;
  const k1x = 0.809016994375, k1y = -0.587785252292, k2x = -k1x, k2y = k1y;
  x = Math.abs(x);
  let d = Math.max(k1x * x + k1y * y, 0) * 2; x -= d * k1x; y -= d * k1y;
  d = Math.max(k2x * x + k2y * y, 0) * 2; x -= d * k2x; y -= d * k2y;
  x = Math.abs(x); y -= r;
  const rf = 0.45, bax = rf * -k1y, bay = rf * k1x - 1;
  const h = clamp((x * bax + y * bay) / (bax * bax + bay * bay), 0, r);
  return Math.hypot(x - bax * h, y - bay * h) * Math.sign(y * bax - x * bay);
}

function heart(px: number, py: number, s: number) { // nach Inigo Quilez, Einheitsgröße
  const x = Math.abs(px / s), y = -py / s + 0.5;
  const dot2 = (a: number, b: number) => a * a + b * b;
  if (y + x > 1) return (Math.sqrt(dot2(x - 0.25, y - 0.75)) - Math.SQRT2 / 4) * s;
  const m = 0.5 * Math.max(x + y, 0);
  return Math.sqrt(Math.min(dot2(x, y - 1), dot2(x - m, y - m))) * Math.sign(x - y) * s;
}

/** Symbol im gefüllten Stempel; s = halbe Symbolgröße */
function symbolDist(sym: StampSymbol, x: number, y: number, s: number): number {
  const w = Math.max(1.2, s * 0.2);
  switch (sym) {
    case 'star': return star(x, y + s * 0.08, s * 1.05);
    case 'heart': return heart(x, y + s * 0.1, s * 1.35);
    case 'cup': {
      const body = box(x + s * 0.18, y + s * 0.02, s * 0.62, s * 0.55, s * 0.18);
      const handle = Math.abs(circle(x, y, s * 0.55, -s * 0.02, s * 0.3)) - w * 0.55;
      const saucer = seg(x, y, -s * 0.95, s * 0.82, s * 0.6, s * 0.82) - w * 0.55;
      return Math.min(body, Math.max(handle, -(x - s * 0.5)), saucer);
    }
    case 'scissors': {
      const r1 = Math.abs(circle(x, y, -s * 0.45, s * 0.55, s * 0.3)) - w * 0.45;
      const r2 = Math.abs(circle(x, y, s * 0.45, s * 0.55, s * 0.3)) - w * 0.45;
      const b1 = seg(x, y, -s * 0.25, s * 0.3, s * 0.55, -s * 0.95) - w * 0.5;
      const b2 = seg(x, y, s * 0.25, s * 0.3, -s * 0.55, -s * 0.95) - w * 0.5;
      return Math.min(r1, r2, b1, b2);
    }
    case 'paw': {
      const pad = box(x, y - s * 0.35, s * 0.5, s * 0.38, s * 0.36);
      const toes = [[-0.72, -0.15], [-0.3, -0.62], [0.3, -0.62], [0.72, -0.15]]
        .map(([tx, ty]) => circle(x, y, tx * s, ty * s, s * 0.22));
      return Math.min(pad, ...toes);
    }
    default: { // Haken
      const a = [-s * 0.75, s * 0.05], b = [-s * 0.2, s * 0.6], c = [s * 0.8, -s * 0.5];
      return Math.min(seg(x, y, a[0], a[1], b[0], b[1]), seg(x, y, b[0], b[1], c[0], c[1])) - w * 0.65;
    }
  }
}

function stamp(cv: Canvas, cx: number, cy: number, r: number, filled: boolean, accent: RGB, ink: RGB, sym: StampSymbol, backdrop = false) {
  if (filled) {
    // Heißfolien-Optik: Licht von oben links, Glanzstreifen, dunklere Kante unten rechts
    const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((k) => Math.round(a[k] + (b[k] - a[k]) * t)) as RGB;
    const foil = (x: number, y: number): RGB => {
      const dx = (x - cx) / r, dy = (y - cy) / r;
      const light = Math.max(0, 1 - Math.hypot(dx + 0.35, dy + 0.42) / 1.25);        // Lichtfleck
      const streak = Math.max(0, 1 - Math.abs(dx * 0.8 + dy * 0.6 + 0.15) / 0.16) * 0.35; // diagonaler Glanz
      const shade = Math.max(0, (dx + dy) / 2.2);                                        // Schatten unten rechts
      return mix(mix(accent, [255, 255, 255], Math.min(0.6, light * 0.55 + streak)), [0, 0, 0], shade * 0.32);
    };
    cv.shape(cx, cy, r, foil, 1, (x, y) => circle(x, y, cx, cy, r));
    const rim = Math.max(1, r * 0.05);
    cv.shape(cx, cy, r, [255, 255, 255], 0.22, (x, y) => Math.abs(circle(x, y, cx, cy, r - rim * 1.5)) - rim * 0.5); // feiner Prägerand
    cv.shape(cx, cy, r, ink, 1, (x, y) => symbolDist(sym, x - cx, y - cy, r * 0.5));
  } else {
    const ring = Math.max(1.5, r * 0.09);
    if (backdrop) cv.shape(cx, cy, r, ink, 0.55, (x, y) => circle(x, y, cx, cy, r)); // Kontrast auf Fotos
    cv.shape(cx, cy, r, accent, 0.6, (x, y) => Math.abs(Math.hypot(x - cx, y - cy) - (r - ring)) - ring);
  }
}

export type StripOptions = {
  width: number; height: number; goal: number; filled: number;
  bg: string; accent: string; symbol?: StampSymbol;
};

function drawStamps(cv: Canvas, o: StripOptions, backdrop = false) {
  const rows = o.goal <= 6 ? 1 : 2;
  const cols = Math.ceil(o.goal / rows);
  const padX = o.width * 0.06, padY = o.height * 0.12;
  const cellW = (o.width - 2 * padX) / cols;
  const cellH = (o.height - 2 * padY) / rows;
  const r = Math.min(cellW, cellH) * 0.4;
  for (let i = 0; i < o.goal; i++) {
    const row = Math.floor(i / cols), col = i % cols;
    const inRow = row === rows - 1 ? o.goal - cols * (rows - 1) : cols;
    const offset = ((cols - inRow) * cellW) / 2;
    stamp(cv, padX + offset + cellW * (col + 0.5), padY + cellH * (row + 0.5), r,
      i < o.filled, hexToRgb(o.accent), hexToRgb(o.bg), o.symbol || 'check', backdrop);
  }
}

/** Stempelleiste auf einfarbigem Hintergrund (ohne Abhängigkeiten) */
export function renderStrip(o: StripOptions): Buffer {
  const cv = new Canvas(o.width, o.height, hexToRgb(o.bg));
  drawStamps(cv, o);
  return cv.png();
}

/** Stempelleiste über einem (abgedunkelten) Foto – nutzt sharp */
export async function renderStripOnPhoto(photo: Buffer, o: StripOptions): Promise<Buffer> {
  const sharp = (await import('sharp')).default;
  const cv = new Canvas(o.width, o.height, null);
  drawStamps(cv, o, true);
  return sharp(photo)
    .resize(o.width, o.height, { fit: 'cover', position: 'attention' })
    .modulate({ brightness: 0.62 })
    .composite([{ input: cv.png() }])
    .png()
    .toBuffer();
}

/** Pflicht-Icon (Benachrichtigungen, Google-Logo-Ersatz) */
export function renderIcon(size: number, bg: string, accent: string, symbol: StampSymbol = 'check'): Buffer {
  const cv = new Canvas(size, size, hexToRgb(bg));
  stamp(cv, size / 2, size / 2, size * 0.38, true, hexToRgb(accent), hexToRgb(bg), symbol);
  return cv.png();
}
