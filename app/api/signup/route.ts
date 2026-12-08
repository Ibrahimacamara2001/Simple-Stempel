// Gast holt sich eine Stempelkarte (öffentlich, über QR-Aufsteller, Empfehlungslink oder NFC-Tipp)
import { createCard, shopBySlug } from '@/lib/cards';
import { handle, HttpError } from '@/lib/http';
import { limit } from '@/lib/rate';
import { setCardCookie } from '@/lib/cardCookie';
import { consumeTap } from '@/lib/taps';

export const runtime = 'nodejs';

export const POST = handle(async (req) => {
  const body = await req.json().catch(() => ({}));
  if (body.website) throw new HttpError(400, 'Ungültig'); // Honeypot gegen Bots
  await limit(req, 'signup', 10, 3600);

  const shop = await shopBySlug(String(body.slug || ''));
  if (!shop || shop.is_demo) throw new HttpError(404, 'Shop nicht gefunden');

  const email = String(body.email || '').trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'E-Mail-Adresse prüfen');

  const card = await createCard(shop, { name: body.name, email, consent: !!body.consent, ref: body.ref });
  let stamped = false;
  if (body.tap) stamped = await consumeTap(String(body.tap), shop.id, card.serial).catch(() => false);

  const res = Response.json({ serial: card.serial, token: card.auth_token, stamped }, { status: 201 });
  setCardCookie(res.headers, shop.id, card.serial, card.auth_token);
  return res;
});
