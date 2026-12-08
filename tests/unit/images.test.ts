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
