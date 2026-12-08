// Wer bin ich, zu welchen Shops habe ich Zugriff?
import { db } from '@/lib/db';
import { handle, isAdmin, json, requireUser } from '@/lib/http';

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  const admin = isAdmin(user);

  let shops: { shop: unknown; role: string }[];
  if (admin) {
    const { data } = await db().from('shops').select('*').order('name');
    shops = (data || []).map((shop) => ({ shop, role: 'owner' }));
  } else {
    const { data } = await db().from('shop_members').select('role, shop:shops(*)').eq('user_id', user.id);
    shops = (data || []).map((m: any) => ({ shop: m.shop, role: m.role }));
  }
  return json({ email: user.email, isAdmin: admin, shops });
});
