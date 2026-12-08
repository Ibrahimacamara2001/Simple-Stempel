// Stripe-Kundenportal: Paket wechseln, Zahlungsart ändern, Rechnungen, kündigen
import { config } from '@/lib/config';
import { shopById } from '@/lib/cards';
import { handle, HttpError, json, requireShop } from '@/lib/http';
import { stripe } from '@/lib/stripe';

export const POST = handle(async (req) => {
  const { shopId } = await req.json();
  await requireShop(req, shopId, true);
  const shop = await shopById(shopId);
  if (!config.stripe.enabled || !shop?.stripe_customer_id) throw new HttpError(400, 'Noch kein Abo hinterlegt');
  const session = await stripe('POST', '/billing_portal/sessions', {
    customer: shop.stripe_customer_id, return_url: `${config.baseUrl}/dashboard`, locale: 'de',
  });
  return json({ url: session.url });
});
