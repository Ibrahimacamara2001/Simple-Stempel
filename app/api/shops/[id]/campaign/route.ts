// Nachricht an alle Gäste mit Werbe-Einwilligung ("Heute doppelte Stempel!")
import { db } from '@/lib/db';
import { refreshAllCards, shopById } from '@/lib/cards';
import { handle, HttpError, json, requireShop } from '@/lib/http';
import { has, minPlanFor, PLANS } from '@/lib/plans';

export const runtime = 'nodejs';
export const maxDuration = 300;

export const POST = handle(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { user } = await requireShop(req, id, true);
  const message = String((await req.json()).message || '').trim();
  if (message.length < 3 || message.length > 150) throw new HttpError(400, 'Nachricht: 3 bis 150 Zeichen');

  const shop = await shopById(id);
  if (!shop) throw new HttpError(404, 'Shop nicht gefunden');
  if (!has(shop, 'messages')) throw new HttpError(402, `Nachrichten gibt es ab dem Paket ${PLANS[minPlanFor('messages')].name}`);

  // Kontingent pro Kalendermonat (Plus: 4, Pro: unbegrenzt) + Spam-Bremse 1 pro Stunde
  const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);
  const { data: recent } = await db().from('campaigns').select('created_at').eq('shop_id', id)
    .gte('created_at', monthStart.toISOString()).order('created_at', { ascending: false });
  const used = recent?.length || 0;
  const quota = PLANS[shop.plan].messagesPerMonth;
  if (used >= quota) throw new HttpError(429, `Dein Kontingent von ${quota} Nachrichten in diesem Monat ist aufgebraucht`);
  if (recent?.[0] && Date.now() - new Date(recent[0].created_at).getTime() < 3600_000) {
    throw new HttpError(429, 'Bitte höchstens eine Nachricht pro Stunde senden');
  }

  const sent = await refreshAllCards(shop, 'campaign', message);
  await db().from('campaigns').insert({ shop_id: id, message, apple_sent: sent.apple, google_sent: sent.google, created_by: user.id });
  await db().from('events').insert({ shop_id: id, type: 'campaign', amount: sent.apple + sent.google });
  return json({ sent, used: used + 1, quota: Number.isFinite(quota) ? quota : null });
});
