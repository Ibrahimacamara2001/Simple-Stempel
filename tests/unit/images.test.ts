import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderStrip, renderIcon, hexToRgb } from '../../lib/stampImage';
import { STAMP_SYMBOLS } from '../../lib/types';

const isPng = (b: Buffer) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));

test('Farben', () => assert.deepEqual(hexToRgb('#f59e0b'), [245, 158, 11]));

test('alle Symbole rendern gültige PNGs in Apple-Größen', () => {
  for (const symbol of STAMP_SYMBOLS) {
    const png = renderStrip({ width: 1125, height: 369, goal: 10, filled: 4, bg: '#1c1917', accent: '#f59e0b', symbol });
    assert.ok(isPng(png), symbol);
    assert.equal(png.readUInt32BE(16), 1125);
    assert.equal(png.readUInt32BE(20), 369);
  }
  assert.ok(isPng(renderIcon(87, '#000000', '#ffffff', 'heart')));
});

test('Stempelbild ändert sich mit dem Stand', () => {
  const o = { width: 375, height: 123, goal: 8, bg: '#111111', accent: '#eeeeee' };
  assert.notDeepEqual(renderStrip({ ...o, filled: 2 }), renderStrip({ ...o, filled: 3 }));
});

test('Foto-Hintergrund mit sharp', async (t) => {
  let sharp: any;
  try { sharp = (await import('sharp')).default; } catch { t.skip('sharp nicht installiert'); return; }
  const { renderStripOnPhoto } = await import('../../lib/stampImage');
  const photo = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#3366aa' } }).jpeg().toBuffer();
  const out = await renderStripOnPhoto(photo, { width: 750, height: 246, goal: 6, filled: 2, bg: '#000000', accent: '#ffcc00', symbol: 'star' });
  const meta = await sharp(out).metadata();
  assert.equal(meta.width, 750); assert.equal(meta.height, 246);
});

test('Kartenstile: jedes Stilbild ist ein gültiges PNG und unterscheidet sich', async () => {
  const { CARD_STYLES } = await import('../../lib/types');
  const seen = new Set<string>();
  for (const style of CARD_STYLES) {
    const png = renderStrip({ width: 375, height: 123, goal: 8, filled: 3, bg: '#2a2a2a', accent: '#d6a14a', symbol: 'heart', style });
    assert.ok(isPng(png), style);
    seen.add(png.toString('base64'));
  }
  assert.equal(seen.size, CARD_STYLES.length);
});

test('Produktfoto als Stempel: Größe stimmt, Stand ändert das Bild', async (t) => {
  let sharp: any;
  try { sharp = (await import('sharp')).default; } catch { t.skip('sharp nicht installiert'); return; }
  const { renderStripWithProduct } = await import('../../lib/stampImage');
  const { readFileSync } = await import('node:fs');
  const product = readFileSync(new URL('../../public/stamps/kaffee.png', import.meta.url));
  const o = { width: 1125, height: 369, goal: 10, bg: '#15282d', accent: '#d6a14a', style: 'paper' as const };
  const a = await renderStripWithProduct(product, { ...o, filled: 3 });
  const b = await renderStripWithProduct(product, { ...o, filled: 4 });
  const meta = await sharp(a).metadata();
  assert.equal(meta.width, 1125); assert.equal(meta.height, 369);
  assert.notDeepEqual(a, b);
  // auch über einem Hintergrundfoto und mit allen Feldern gestempelt
  const photo = await sharp({ create: { width: 900, height: 300, channels: 3, background: '#884422' } }).jpeg().toBuffer();
  const full = await renderStripWithProduct(product, { ...o, goal: 6, filled: 6 }, photo);
  assert.equal((await sharp(full).metadata()).width, 1125);
});

test('Hintergrund entfernen: einfarbiger Rand wird durchsichtig, Motiv bleibt', async () => {
  const { removeBackground } = await import('../../lib/imageUpload');
  const w = 40, h = 40, px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, inside = Math.hypot(x - 20, y - 20) < 10;
    px.set(inside ? [120, 60, 20, 255] : [250, 250, 248, 255], i);
  }
  assert.equal(removeBackground(px, w, h), true);
  assert.equal(px[3], 0);                          // Ecke durchsichtig
  assert.equal(px[(20 * w + 20) * 4 + 3], 255);    // Mitte bleibt
  // unruhiger Rand (kein Studiofoto) → nichts entfernen
  const noisy = new Uint8Array(w * h * 4).map((_, i) => (i % 4 === 3 ? 255 : (i * 97) % 256));
  assert.equal(removeBackground(noisy, w, h), false);
});
