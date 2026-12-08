// NFC-Tipp ohne gemerkte Karte: Gast tippt seine Kartennummer ein
import { cardBySerial, shopBySlug } from '@/lib/cards';
import { handle, HttpError, json } from '@/lib/http';
import { limit } from '@/lib/rate';
import { consumeTap } from '@/lib/taps';
import { normalizeSerial } from '@/lib/types';

export const runtime = 'nodejs';

export const POST = handle(async (req) => {
  await limit(req, 'nfc-claim', 20, 3600);
  const { slug, tap, serial } = await req.json();
  const shop = await shopBySlug(String(slug || ''));
  const card = await cardBySerial(normalizeSerial(String(serial || '')));
  if (!shop || !card || card.shop_id !== shop.id) throw new HttpError(404, 'Diese Kartennummer kennen wir hier nicht');
  const ok = await consumeTap(String(tap || ''), shop.id, card.serial);
  if (!ok) throw new HttpError(410, 'Der Tipp ist abgelaufen – bitte noch einmal ans NFC-Schild halten');
  return json({ ok: true, stamps: (await cardBySerial(card.serial))?.stamps });
});
