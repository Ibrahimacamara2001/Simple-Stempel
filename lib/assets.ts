// Logos und Fotos laden (mit Zwischenspeicher) und Stempelleisten rendern
import { renderStrip, renderStripOnPhoto } from './stampImage';
import { has } from './plans';
import type { Shop } from './types';

const cache = new Map<string, Buffer | null>();
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const JPG = Buffer.from([0xff, 0xd8, 0xff]);

export async function fetchImage(url: string | null): Promise<Buffer | null> {
  if (!url) return null;
  if (cache.has(url)) return cache.get(url)!;
  let buf: Buffer | null = null;
  try {
    const res = await fetch(url);
    const b = Buffer.from(await res.arrayBuffer());
    if (res.ok && (b.subarray(0, 4).equals(PNG) || b.subarray(0, 3).equals(JPG))) buf = b;
  } catch { /* nicht erreichbar → ohne Bild weiter */ }
  if (cache.size > 200) cache.clear();
  cache.set(url, buf);
  return buf;
}

export const isPng = (b: Buffer) => b.subarray(0, 4).equals(PNG);

/** Stempelleiste in Wunschgröße – mit Foto, wenn das Paket es erlaubt */
export async function stripFor(shop: Shop, filled: number, width: number, height: number): Promise<Buffer> {
  const o = {
    width, height, goal: shop.stamps_goal, filled, bg: shop.bg_color, accent: shop.accent_color,
    symbol: has(shop, 'design') ? shop.stamp_symbol : 'check' as const,
  };
  const photo = has(shop, 'design') ? await fetchImage(shop.strip_photo_url) : null;
  if (photo) {
    try { return await renderStripOnPhoto(photo, o); } catch (e) { console.error('Foto-Leiste', e); }
  }
  return renderStrip(o);
}
