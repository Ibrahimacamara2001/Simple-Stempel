// Merkt sich im Browser des Gastes, welche Karte er bei welchem Shop hat.
// Wird beim NFC-Tipp gelesen: Der Tipp öffnet den Browser, nicht die Wallet.
import { timingSafeEqual } from 'node:crypto';

export const cookieName = (shopId: string) => `sk_${shopId.replace(/-/g, '').slice(0, 12)}`;
export const cookieValue = (serial: string, token: string) => `${serial}.${token}`;

export function setCardCookie(headers: Headers, shopId: string, serial: string, token: string) {
  headers.append('set-cookie',
    `${cookieName(shopId)}=${cookieValue(serial, token)}; Path=/; Max-Age=34560000; HttpOnly; Secure; SameSite=Lax`);
}

export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
}

/** Karte aus dem Cookie laden und Token prüfen */
export async function cardFromCookie(cookieHeader: string | null, shopId: string) {
  const raw = readCookie(cookieHeader, cookieName(shopId));
  if (!raw) return null;
  const [serial, token] = raw.split('.');
  if (!serial || !token) return null;
  const { cardBySerial } = await import('./cards');
  const card = await cardBySerial(serial);
  if (!card || card.shop_id !== shopId) return null;
  const a = Buffer.from(token), b = Buffer.from(card.auth_token);
  return a.length === b.length && timingSafeEqual(a, b) ? card : null;
}
