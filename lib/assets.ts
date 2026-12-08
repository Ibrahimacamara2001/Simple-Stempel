// Logos und Fotos laden (mit Zwischenspeicher) und Stempelleisten rendern
import { renderStrip, renderStripOnPhoto, renderStripWithProduct } from './stampImage';
import { has } from './plans';
import { PAPER, type Shop } from './types';

/** Farben, wie sie auf der Karte erscheinen (Papier hat eigene) */
export function cardColors(shop: Pick<Shop, 'card_style' | 'bg_color' | 'fg_color' | 'label_color'>) {
  return shop.card_style === 'paper'
    ? { bg: PAPER.bg, fg: PAPER.fg, label: PAPER.label }
    : { bg: shop.bg_color, fg: shop.fg_color, label: shop.label_color };
}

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
    width, height, goal: shop.stamps_goal, filled, bg: cardColors(shop).bg, accent: shop.accent_color,
    symbol: has(shop, 'design') ? shop.stamp_symbol : 'check' as const,
    style: shop.card_style || 'foil',
  };
  const photo = has(shop, 'design') ? await fetchImage(shop.strip_photo_url) : null;
  const product = has(shop, 'design') ? await fetchImage(shop.stamp_image_url) : null;
  if (product) {
    try { return await renderStripWithProduct(product, o, photo); } catch (e) { console.error('Produkt-Stempel', e); }
  }
  if (photo) {
    try { return await renderStripOnPhoto(photo, o); } catch (e) { console.error('Foto-Leiste', e); }
  }
  return renderStrip(o);
}
