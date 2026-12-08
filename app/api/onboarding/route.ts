// Self-Service: angemeldeter Betrieb legt seinen Shop an → 30 Tage gratis testen
import { db } from '@/lib/db';
import { handle, HttpError, json, requireUser } from '@/lib/http';
import { cleanShopInput } from '@/lib/shopInput';
import type { Plan } from '@/lib/types';

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const body = await req.json();

  const { count } = await db().from('shop_members').select('*', { count: 'exact', head: true }).eq('user_id', user.id).eq('role', 'owner');
  if ((count || 0) >= 5) throw new HttpError(400, 'Maximal 5 Standorte pro Konto – schreib uns für mehr');

  const slug = String(body.slug || '').toLowerCase().trim();
  if (!/^[a-z0-9-]{2,40}$/.test(slug)) throw new HttpError(400, 'Link-Kürzel: nur a–z, 0–9 und -');
  if (['admin', 'api', 'demo', 'login', 'app', 'www'].includes(slug)) throw new HttpError(400, 'Dieses Kürzel ist reserviert');
  const plan: Plan = ['start', 'plus', 'pro'].includes(body.plan) ? body.plan : 'plus';

  const input = cleanShopInput({
    name: body.name, reward_text: body.reward_text, stamps_goal: body.stamps_goal ?? 10,
    ...(body.bg_color ? { bg_color: body.bg_color } : {}), ...(body.accent_color ? { accent_color: body.accent_color } : {}),
    ...(body.stamp_symbol ? { stamp_symbol: body.stamp_symbol } : {}),
    ...(body.card_style ? { card_style: body.card_style } : {}),
    ...(body.reward_value_cents !== undefined ? { reward_value_cents: body.reward_value_cents } : {}),
  });
  const { data: shop, error } = await db().from('shops').insert({
    ...input, slug, plan, subscription_status: 'trialing',
    trial_ends_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
  }).select('*').single();
  if (error) throw new HttpError(400, error.code === '23505' ? 'Dieses Kürzel ist schon vergeben' : error.message);

  await db().from('shop_members').insert({ shop_id: shop.id, user_id: user.id, role: 'owner' });
  return json({ shop }, 201);
});
