// Nur für dich als Betreiber: neuen Kunden-Shop anlegen und Inhaber einladen
import { db } from '@/lib/db';
import { handle, HttpError, isAdmin, json, requireUser } from '@/lib/http';
import { cleanShopInput } from '@/lib/shopInput';
import { findOrInviteUser } from '@/lib/users';

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  if (!isAdmin(user)) throw new HttpError(403, 'Nur für Admins');

  const body = await req.json();
  const slug = String(body.slug || '').toLowerCase().trim();
  if (!/^[a-z0-9-]{2,40}$/.test(slug)) throw new HttpError(400, 'Kürzel: nur a–z, 0–9 und -');

  const { data: shop, error } = await db().from('shops')
    .insert({ ...cleanShopInput(body), slug, plan: ['start','plus','pro'].includes(body.plan) ? body.plan : 'pro', subscription_status: 'comped' })
    .select('*').single();
  if (error) throw new HttpError(400, error.code === '23505' ? 'Kürzel ist schon vergeben' : error.message);

  if (body.owner_email) {
    const ownerId = await findOrInviteUser(String(body.owner_email));
    await db().from('shop_members').insert({ shop_id: shop.id, user_id: ownerId, role: 'owner' });
  }
  return json({ shop }, 201);
});
