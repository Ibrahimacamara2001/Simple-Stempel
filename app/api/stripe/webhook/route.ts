// Stripe meldet Abo-Änderungen → Paket und Status am Shop aktualisieren
import { after } from 'next/server';
import { db } from '@/lib/db';
import { config } from '@/lib/config';
import { refreshAllCards } from '@/lib/cards';
import { mapStatus, planForPrice, stripe, verifyStripeSignature } from '@/lib/stripe';

export const runtime = 'nodejs';

async function applySubscription(sub: any) {
  const shopId = sub.metadata?.shop_id;
  const plan = planForPrice(sub.items?.data?.[0]?.price?.id);
  const patch: Record<string, unknown> = {
    stripe_subscription_id: sub.id,
    stripe_customer_id: typeof sub.customer === 'string' ? sub.customer : sub.customer?.id,
    subscription_status: mapStatus(sub.status),
    updated_at: new Date().toISOString(),
  };
  if (plan) patch.plan = plan;
  if (sub.trial_end) patch.trial_ends_at = new Date(sub.trial_end * 1000).toISOString();

  let q = db().from('shops').update(patch);
  q = shopId ? q.eq('id', shopId) : q.eq('stripe_subscription_id', sub.id);
  const { data } = await q.select('*');
  for (const shop of data || []) after(() => refreshAllCards(shop, 'stamp').catch(console.error));
}

export async function POST(req: Request) {
  if (!config.stripe.enabled) return new Response('disabled', { status: 503 });
  const payload = await req.text();
  if (!verifyStripeSignature(payload, req.headers.get('stripe-signature'), config.stripe.webhookSecret)) {
    return new Response('bad signature', { status: 400 });
  }
  const event = JSON.parse(payload);
  const obj = event.data.object;

  switch (event.type) {
    case 'checkout.session.completed':
      if (obj.subscription) await applySubscription(await stripe('GET', `/subscriptions/${obj.subscription}`));
      break;
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
      await applySubscription(obj);
      break;
  }
  return Response.json({ received: true });
}
