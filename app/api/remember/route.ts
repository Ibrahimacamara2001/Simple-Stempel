// Karte in diesem Browser merken (für NFC-Tipps). Aufgerufen von der Kartenseite.
import { handle, HttpError, json } from '@/lib/http';
import { cardForCustomer } from '@/lib/customer';
import { setCardCookie } from '@/lib/cardCookie';

export const POST = handle(async (req) => {
  const { serial, token } = await req.json();
  const found = await cardForCustomer(String(serial || ''), String(token || ''));
  if (!found) throw new HttpError(404, 'Karte nicht gefunden');
  const res = json({ ok: true });
  setCardCookie(res.headers, found.shop.id, found.card.serial, found.card.auth_token);
  return res;
});
