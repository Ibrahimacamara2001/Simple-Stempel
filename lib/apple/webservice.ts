import { timingSafeEqual } from 'node:crypto';
import { db } from '../db';

/** Prüft den Header "Authorization: ApplePass <authenticationToken>" gegen die Karte */
export async function appleAuth(req: Request, serial: string): Promise<boolean> {
  const header = req.headers.get('authorization') || '';
  const token = header.replace(/^ApplePass\s+/i, '');
  if (!token) return false;
  const { data } = await db().from('cards').select('auth_token').eq('serial', serial).maybeSingle();
  if (!data) return false;
  const a = Buffer.from(token), b = Buffer.from(data.auth_token as string);
  return a.length === b.length && timingSafeEqual(a, b);
}
