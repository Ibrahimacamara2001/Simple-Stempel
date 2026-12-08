// Paket während der Testphase ohne Abo direkt wechseln (mit Abo läuft das über das Stripe-Portal)
import { after } from 'next/server';
import { db } from '@/lib/db';
import { refreshAllCards, shopById } from '@/lib/cards';
import { handle, HttpError, json, requireShop } from '@/lib/http';

export const POST = handle(async (req) => {
  const { shopId, plan } = await req.json();
  await requireShop(req, shopId, true);
  if (!['start', 'plus', 'pro'].includes(plan)) throw new HttpError(400, 'Unbekanntes Paket');
  const shop = await shopById(shopId);
  if (!shop) throw new HttpError(404, 'Shop nicht gefunden');
  if (shop.stripe_subscription_id && shop.subscription_status !== 'canceled') {
    throw new HttpError(409, 'Paketwechsel bitte über „Abo verwalten“');
  }
  if (shop.subscription_status !== 'trialing' && shop.subscription_status !== 'comped') {
    throw new HttpError(402, 'Bitte ein Paket über „Jetzt buchen“ wählen');
  }
  const { data } = await db().from('shops').update({ plan, updated_at: new Date().toISOString() }).eq('id', shopId).select('*').single();
  after(() => refreshAllCards(data, 'stamp').catch(console.error)); // Design-Funktionen an/aus
  return json({ shop: data });
});
