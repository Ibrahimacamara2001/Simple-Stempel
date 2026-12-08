import { timingSafeEqual } from 'node:crypto';
import { cardBySerial, shopById } from './cards';

/** Karte über Seriennummer + Token aus dem Link laden (Kundenseite, Downloads) */
export async function cardForCustomer(serial: string, token: string | null) {
  if (!token) return null;
  const card = await cardBySerial(serial);
  if (!card) return null;
  const a = Buffer.from(token), b = Buffer.from(card.auth_token);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const shop = await shopById(card.shop_id);
  return shop ? { card, shop } : null;
}
