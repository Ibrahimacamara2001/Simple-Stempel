// Zahlungsdaten hinterlegen / Paket buchen über Stripe Checkout (Restlaufzeit der Testphase bleibt gratis)
import { config } from '@/lib/config';
import { shopById } from '@/lib/cards';
import { handle, HttpError, json, requireShop } from '@/lib/http';
import { stripe } from '@/lib/stripe';
import type { Plan } from '@/lib/types';

export const POST = handle(async (req) => {
  const { shopId, plan } = await req.json() as { shopId: string; plan: Plan };
  const { user } = await requireShop(req, shopId, true);
  if (!config.stripe.enabled) throw new HttpError(503, 'Online-Zahlung ist noch nicht eingerichtet');
  const price = config.stripe.price(plan);
  if (!price) throw new HttpError(400, 'Unbekanntes Paket');
  const shop = await shopById(shopId);
  if (!shop) throw new HttpError(404, 'Shop nicht gefunden');
  if (shop.stripe_subscription_id && shop.subscription_status !== 'canceled') {
    throw new HttpError(409, 'Es gibt schon ein Abo – Änderungen bitte über „Abo verwalten“');
  }

  const trialEnd = Math.floor(new Date(shop.trial_ends_at).getTime() / 1000);
  const session = await stripe('POST', '/checkout/sessions', {
    mode: 'subscription',
    line_items: [{ price, quantity: 1 }],
    ...(shop.stripe_customer_id ? { customer: shop.stripe_customer_id } : { customer_email: user.email }),
    client_reference_id: shop.id,
    metadata: { shop_id: shop.id, plan },
    subscription_data: {
      metadata: { shop_id: shop.id, plan },
      // Mindestens 48 h in der Zukunft verlangt Stripe für trial_end
      ...(trialEnd > Date.now() / 1000 + 48 * 3600 ? { trial_end: trialEnd } : {}),
    },
    payment_method_collection: 'always',
    allow_promotion_codes: true,
    billing_address_collection: 'required',
    tax_id_collection: { enabled: true },
    locale: 'de',
    success_url: `${config.baseUrl}/dashboard?abo=ok`,
    cancel_url: `${config.baseUrl}/dashboard?abo=abgebrochen`,
  });
  return json({ url: session.url });
});
