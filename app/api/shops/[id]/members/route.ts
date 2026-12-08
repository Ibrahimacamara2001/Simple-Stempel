// Personal verwalten (nur Inhaber): auflisten, per E-Mail einladen, entfernen
import { db } from '@/lib/db';
import { handle, HttpError, json, requireShop } from '@/lib/http';
import { findOrInviteUser } from '@/lib/users';

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (req, { params }: Ctx) => {
  const { id } = await params;
  await requireShop(req, id, true);
  const { data } = await db().from('shop_members').select('user_id, role, created_at').eq('shop_id', id);
  const members = await Promise.all((data || []).map(async (m) => {
    const { data: u } = await db().auth.admin.getUserById(m.user_id);
    return { ...m, email: u.user?.email };
  }));
  return json({ members });
});

export const POST = handle(async (req, { params }: Ctx) => {
  const { id } = await params;
  await requireShop(req, id, true);
  const { email, role = 'staff' } = await req.json();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email))) throw new HttpError(400, 'E-Mail ungültig');
  if (!['owner', 'staff'].includes(role)) throw new HttpError(400, 'Rolle ungültig');
  const userId = await findOrInviteUser(email);
  await db().from('shop_members').upsert({ shop_id: id, user_id: userId, role });
  return json({ ok: true }, 201);
});

export const DELETE = handle(async (req, { params }: Ctx) => {
  const { id } = await params;
  const { user } = await requireShop(req, id, true);
  const userId = new URL(req.url).searchParams.get('userId');
  if (!userId) throw new HttpError(400, 'userId fehlt');
  if (userId === user.id) throw new HttpError(400, 'Du kannst dich nicht selbst entfernen');
  await db().from('shop_members').delete().eq('shop_id', id).eq('user_id', userId);
  return json({ ok: true });
});
