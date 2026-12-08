import { NextResponse } from 'next/server';
import type { User } from '@supabase/supabase-js';
import { db } from './db';
import { config } from './config';
import { HttpError } from './errors';
export { HttpError, dbError } from './errors';

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });

/** Fehler einheitlich als JSON zurückgeben */
export function handle(fn: (req: Request, ctx: any) => Promise<Response>) {
  return async (req: Request, ctx: any) => {
    try {
      return await fn(req, ctx);
    } catch (e: any) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: 'Serverfehler' }, 500);
    }
  };
}

export async function requireUser(req: Request): Promise<User> {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) throw new HttpError(401, 'Nicht angemeldet');
  const { data, error } = await db().auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, 'Sitzung abgelaufen');
  return data.user;
}

export const isAdmin = (user: User) => config.adminEmails.includes((user.email || '').toLowerCase());

/** Prüft, ob der Nutzer Mitglied des Shops ist (Admins dürfen alles) */
export async function requireShop(req: Request, shopId: string, ownerOnly = false) {
  const user = await requireUser(req);
  if (isAdmin(user)) return { user, role: 'owner' as const };
  const { data } = await db().from('shop_members').select('role')
    .eq('shop_id', shopId).eq('user_id', user.id).maybeSingle();
  if (!data) throw new HttpError(403, 'Kein Zugriff auf diesen Shop');
  if (ownerOnly && data.role !== 'owner') throw new HttpError(403, 'Nur für Inhaber');
  return { user, role: data.role as 'owner' | 'staff' };
}
