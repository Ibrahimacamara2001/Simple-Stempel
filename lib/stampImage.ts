// Stempel-Grafik als PNG: Kreise mit Symbol (gestempelt) bzw. Ring (offen).
// Ohne Foto komplett ohne Abhängigkeiten; mit Hintergrundfoto wird sharp genutzt.
import { deflateSync } from 'node:zlib';
import { crc32 } from './zip';
import type { CardStyle, StampSymbol } from './types';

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

// ---------- kleine Helfer für Texturen
const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((k) => Math.round(a[k] + (b[k] - a[k]) * t)) as RGB;
/** deterministisches Rauschen 0..1 (gleiches Bild bei gleichem Stand) */
const hash = (x: number, y: number) => {
  const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const vnoise = (x: number, y: number) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};

type Stamp = { cx: number; cy: number; r: number; i: number; accent: RGB; bg: RGB; sym: StampSymbol; backdrop: boolean };

function stampFilled(cv: Canvas, style: CardStyle, { cx, cy, r, i, accent, bg, sym }: Stamp) {
  const disc = (x: number, y: number) => circle(x, y, cx, cy, r);
  const symbol = (x: number, y: number) => symbolDist(sym, x - cx, y - cy, r * 0.5);
  if (style === 'metal') {
    // gebürstetes Silber, Lichtkegel je nach Winkel
    const silver = (x: number, y: number): RGB => {
      const a = Math.atan2(y - cy, x - cx);
      const t = 0.5 + 0.5 * Math.cos(2 * a + 0.9);
      return mix(mix([92, 100, 105], [246, 248, 249], t), accent, 0.18);
    };
    cv.shape(cx, cy, r, silver, 1, disc);
    cv.shape(cx, cy, r, [255, 255, 255], 0.35, (x, y) => Math.abs(circle(x, y, cx, cy, r - 1.5)) - 0.8);
    cv.shape(cx, cy, r, bg, 1, symbol);
    return;
  }
  if (style === 'glass') {
    cv.shape(cx, cy, r, [255, 255, 255], 0.9, disc);
    cv.shape(cx, cy, r, bg, 1, symbol);
    return;
  }
  if (style === 'paper') {
    // Stempelfarbe: Ring + Symbol, leicht gedreht, mit ungleichmäßigem Farbauftrag
    const rot = (((i * 37) % 23) - 11) * Math.PI / 180;
    const cos = Math.cos(rot), sin = Math.sin(rot);
    const rx = (x: number, y: number): [number, number] => [cx + (x - cx) * cos - (y - cy) * sin, cy + (x - cx) * sin + (y - cy) * cos];
    const ring = Math.max(1.5, r * 0.08);
    const grain = (x: number, y: number) => {
      const fine = vnoise(x / Math.max(1.2, r * 0.035) + i * 13, y / Math.max(1.2, r * 0.035));
      const coarse = vnoise(x / (r * 0.35) + i * 7, y / (r * 0.35));
      return Math.min(1, Math.max(0, (fine * 0.45 + coarse * 0.55 - 0.16) * 2.6)); // meist deckend, vereinzelt Lücken
    };
    const inkAt = (x: number, y: number) => {
      const [X, Y] = rx(x, y);
      const d = Math.min(Math.abs(circle(X, Y, cx, cy, r - ring)) - ring, symbolDist(sym, X - cx, Y - cy, r * 0.5));
      return Math.min(1, Math.max(0, 0.5 - d)) * grain(x, y);
    };
    for (let y = Math.floor(cy - r - 2); y <= Math.ceil(cy + r + 2); y++)
      for (let x = Math.floor(cx - r - 2); x <= Math.ceil(cx + r + 2); x++) cv.blend(x, y, accent, inkAt(x + 0.5, y + 0.5) * 0.9);
    return;
  }
  // Folie (Standard): Heißfolienprägung mit Lichtfleck und Glanzstreifen
  const foil = (x: number, y: number): RGB => {
    const dx = (x - cx) / r, dy = (y - cy) / r;
    const light = Math.max(0, 1 - Math.hypot(dx + 0.35, dy + 0.42) / 1.25);
    const streak = Math.max(0, 1 - Math.abs(dx * 0.8 + dy * 0.6 + 0.15) / 0.16) * 0.35;
    const shade = Math.max(0, (dx + dy) / 2.2);
    return mix(mix(accent, [255, 255, 255], Math.min(0.6, light * 0.55 + streak)), [0, 0, 0], shade * 0.32);
  };
  cv.shape(cx, cy, r, foil, 1, disc);
  const rim = Math.max(1, r * 0.05);
  cv.shape(cx, cy, r, [255, 255, 255], 0.22, (x, y) => Math.abs(circle(x, y, cx, cy, r - rim * 1.5)) - rim * 0.5);
  cv.shape(cx, cy, r, bg, 1, symbol);
}

function stampEmpty(cv: Canvas, style: CardStyle, { cx, cy, r, accent, bg, backdrop }: Stamp) {
  const ring = Math.max(1.5, r * 0.09);
  const ringDist = (x: number, y: number) => Math.abs(Math.hypot(x - cx, y - cy) - (r - ring)) - ring;
  if (style === 'metal') {
    // eingeprägte Mulde: oben dunkel, unten heller Rand
    cv.shape(cx, cy, r, [0, 0, 0], 0.22, (x, y) => circle(x, y, cx, cy, r));
    cv.shape(cx, cy, r, [255, 255, 255], 0.16, (x, y) => (y > cy ? Math.abs(circle(x, y, cx, cy, r - 1)) - 1 : 9));
    return;
  }
  if (style === 'glass') { cv.shape(cx, cy, r, [255, 255, 255], 0.5, (x, y) => Math.abs(circle(x, y, cx, cy, r - 1.5)) - 1.2); return; }
  if (style === 'paper') {
    // gestrichelter, vorgedruckter Kreis
    const ink: RGB = [43, 36, 32];
    cv.shape(cx, cy, r, ink, 0.28, (x, y) => {
      const a = Math.atan2(y - cy, x - cx);
      return Math.sin(a * 14) > 0 ? Math.abs(circle(x, y, cx, cy, r - 1.5)) - Math.max(1, r * 0.035) : 9;
    });
    return;
  }
  if (backdrop) cv.shape(cx, cy, r, bg, 0.55, (x, y) => circle(x, y, cx, cy, r));
  cv.shape(cx, cy, r, accent, 0.6, ringDist);
}

/** Hintergrund je Stil auf die Leinwand malen */
function paintBackground(cv: Canvas, style: CardStyle, bg: RGB, accent: RGB) {
  const { w, h } = cv;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let c: RGB = bg;
      if (style === 'metal') {
        const streak = (vnoise(x / 900, y * 1.7) - 0.5) * 0.16 + (hash(x >> 2, y) - 0.5) * 0.05;
        const sheen = Math.max(0, 1 - Math.abs((x / w) - (y / h) * 0.4 - 0.32) / 0.35) * 0.22;
        c = streak > 0 ? mix(bg, [255, 255, 255], streak + sheen) : mix(mix(bg, [255, 255, 255], sheen), [0, 0, 0], -streak);
      } else if (style === 'glass') {
        const blob = (bx: number, by: number, rad: number) => Math.max(0, 1 - Math.hypot(x / w - bx, (y / h - by) * (h / w)) / rad);
        c = mix(c, accent, Math.min(1, blob(0.15, 0.2, 0.42) * 1.2));
        c = mix(c, [14, 116, 128], Math.min(1, blob(0.88, 0.9, 0.45) * 1.1));
        c = mix(c, [232, 180, 200], Math.min(1, blob(0.62, 0.05, 0.3)));
      } else if (style === 'paper') {
        const n = vnoise(x / 3, y / 3) * 0.5 + vnoise(x / 40, y / 40) * 0.5;
        c = mix(bg, [120, 92, 60], (n - 0.5) * 0.12 + 0.03);
      }
      const i = (y * w + x) * 4;
      cv.px[i] = c[0]; cv.px[i + 1] = c[1]; cv.px[i + 2] = c[2]; cv.px[i + 3] = 255;
    }
}

export type StripOptions = {
  width: number; height: number; goal: number; filled: number;
  bg: string; accent: string; symbol?: StampSymbol; style?: CardStyle;
};

/** Mittelpunkte und Radius aller Stempelfelder */
export function stampSlots(o: Pick<StripOptions, 'width' | 'height' | 'goal'>) {
  const rows = o.goal <= 6 ? 1 : 2;
  const cols = Math.ceil(o.goal / rows);
  const padX = o.width * 0.06, padY = o.height * 0.12;
  const cellW = (o.width - 2 * padX) / cols;
  const cellH = (o.height - 2 * padY) / rows;
  const r = Math.min(cellW, cellH) * 0.4;
  const slots = Array.from({ length: o.goal }, (_, i) => {
    const row = Math.floor(i / cols), col = i % cols;
    const inRow = row === rows - 1 ? o.goal - cols * (rows - 1) : cols;
    const offset = ((cols - inRow) * cellW) / 2;
    return { cx: padX + offset + cellW * (col + 0.5), cy: padY + cellH * (row + 0.5), r };
  });
  return { slots, r, padX, padY };
}

/** Leichte, aber feste Drehung je Feld – wirkt wie von Hand gestempelt */
export const stampTilt = (i: number) => ((i * 37) % 23) - 11;

function drawStamps(cv: Canvas, o: StripOptions, backdrop = false, skipFilled = false) {
  const style = o.style || 'foil';
  const { slots, r, padX, padY } = stampSlots(o);
  if (style === 'glass' && !backdrop) {
    // Milchglas-Fläche hinter den Stempeln
    const x0 = padX * 0.6, y0 = padY * 0.55, x1 = o.width - padX * 0.6, y1 = o.height - padY * 0.55, rad = r * 0.5;
    const hx = (x1 - x0) / 2, hy = (y1 - y0) / 2, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    cv.shape(mx, my, Math.max(hx, hy), [255, 255, 255], 0.13, (x, y) => box(x - mx, y - my, hx, hy, rad));
    cv.shape(mx, my, Math.max(hx, hy), [255, 255, 255], 0.3, (x, y) => Math.abs(box(x - mx, y - my, hx, hy, rad)) - 0.8);
  }
  slots.forEach(({ cx, cy }, i) => {
    const st: Stamp = { cx, cy, r, i, accent: hexToRgb(o.accent), bg: hexToRgb(o.bg), sym: o.symbol || 'check', backdrop };
    if (i < o.filled) { if (!skipFilled) stampFilled(cv, style, st); } else stampEmpty(cv, style, st);
  });
}

/** Stempelleiste auf einfarbigem Hintergrund (ohne Abhängigkeiten) */
export function renderStrip(o: StripOptions): Buffer {
  const cv = new Canvas(o.width, o.height, hexToRgb(o.bg));
  if (o.style && o.style !== 'foil') paintBackground(cv, o.style, hexToRgb(o.bg), hexToRgb(o.accent));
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

/**
 * Stempelleiste mit freigestelltem Produktfoto auf jedem gestempelten Feld
 * (mit Schatten und leichter Drehung). Offene Felder bleiben Ringe.
 */
export async function renderStripWithProduct(product: Buffer, o: StripOptions, photo: Buffer | null = null): Promise<Buffer> {
  const sharp = (await import('sharp')).default;
  const cv = new Canvas(o.width, o.height, photo ? null : hexToRgb(o.bg));
  if (!photo && o.style && o.style !== 'foil') paintBackground(cv, o.style, hexToRgb(o.bg), hexToRgb(o.accent));
  drawStamps(cv, o, !!photo, true);
  const { slots, r } = stampSlots(o);
  const size = Math.max(8, Math.round(r * 2.3));
  const item = await sharp(product).ensureAlpha().resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  const layers: { input: Buffer; left: number; top: number }[] = [];
  for (let i = 0; i < Math.min(o.filled, slots.length); i++) {
    const turned = await sharp(item).rotate(stampTilt(i), { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer({ resolveWithObject: true });
    const { width: w, height: h } = turned.info;
    const shadow = await sharp(turned.data).linear([0, 0, 0, 0.38], [0, 0, 0, 0]).blur(Math.max(0.6, r * 0.09)).png().toBuffer();
    const left = Math.round(slots[i].cx - w / 2), top = Math.round(slots[i].cy - h / 2);
    layers.push({ input: shadow, left, top: top + Math.round(r * 0.12) }, { input: turned.data, left, top });
  }
  const base = photo
    ? sharp(photo).resize(o.width, o.height, { fit: 'cover', position: 'attention' }).modulate({ brightness: 0.62 }).composite([{ input: cv.png(), left: 0, top: 0 }])
    : sharp(cv.png());
  const flat = await base.png().toBuffer();
  // sharp schneidet Ebenen nicht selbst zu: über den Rand ragende Teile vorher kappen
  const safe = await Promise.all(layers.map(async (l) => clipLayer(sharp, l, o.width, o.height)));
  return sharp(flat).composite(safe.filter((l): l is NonNullable<typeof l> => !!l)).png().toBuffer();
}

type SharpFn = typeof import('sharp').default;
async function clipLayer(sharp: SharpFn, l: { input: Buffer; left: number; top: number }, W: number, H: number) {
  const m = await sharp(l.input).metadata();
  const w = m.width!, h = m.height!;
  const x0 = Math.max(0, -l.left), y0 = Math.max(0, -l.top);
  const x1 = Math.min(w, W - l.left), y1 = Math.min(h, H - l.top);
  if (x1 <= x0 || y1 <= y0) return null;
  if (x0 === 0 && y0 === 0 && x1 === w && y1 === h) return l;
  const input = await sharp(l.input).extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 }).png().toBuffer();
  return { input, left: l.left + x0, top: l.top + y0 };
}

/** Pflicht-Icon (Benachrichtigungen, Google-Logo-Ersatz) */
export function renderIcon(size: number, bg: string, accent: string, symbol: StampSymbol = 'check'): Buffer {
  const cv = new Canvas(size, size, hexToRgb(bg));
  stampFilled(cv, 'foil', { cx: size / 2, cy: size / 2, r: size * 0.38, i: 0, accent: hexToRgb(accent), bg: hexToRgb(bg), sym: symbol, backdrop: false });
  return cv.png();
}
