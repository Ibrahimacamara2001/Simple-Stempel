// "Zu Google Wallet hinzufügen" → Weiterleitung auf den signierten Speichern-Link
import { config } from '@/lib/config';
import { cardForCustomer } from '@/lib/customer';
import { ensureGoogleClass } from '@/lib/cards';
import { saveUrl } from '@/lib/google/wallet';
import { db } from '@/lib/db';

export const runtime = 'nodejs';

export async function GET(req: Request, { params }: { params: Promise<{ serial: string }> }) {
  const { serial } = await params;
  if (!config.google.enabled) return new Response('Google Wallet ist noch nicht eingerichtet', { status: 503 });
  const found = await cardForCustomer(serial, new URL(req.url).searchParams.get('t'));
  if (!found) return new Response('Karte nicht gefunden', { status: 404 });

  await ensureGoogleClass(found.shop);
  if (!found.card.wallet) await db().from('cards').update({ wallet: 'google' }).eq('id', found.card.id);
  return Response.redirect(saveUrl(found.shop, found.card), 302);
}
