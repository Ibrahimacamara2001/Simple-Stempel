import { createHash } from 'node:crypto';
import { db } from './db';
import { HttpError } from './errors';

export function clientKey(req: Request, scope: string) {
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  return `${scope}:${createHash('sha256').update(ip).digest('hex').slice(0, 16)}`; // IP nur gehasht speichern
}

/** Wirft 429, wenn das Limit erreicht ist */
export async function limit(req: Request, scope: string, max: number, windowSeconds: number) {
  const { data, error } = await db().rpc('rate_hit', { p_key: clientKey(req, scope), p_limit: max, p_window_seconds: windowSeconds });
  if (error) { console.error('rate_hit', error); return; } // im Zweifel nicht blockieren
  if (data === false) throw new HttpError(429, 'Zu viele Anfragen – bitte später noch einmal versuchen');
}
