// Kasse: Karte nachschlagen (GET), Stempel vergeben (POST)
import { cardBySerial } from '@/lib/cards';
import { handle, HttpError, json, requireShop } from '@/lib/http';
import { stampCard } from '@/lib/stamping';
import { normalizeSerial, publicCard } from '@/lib/types';

export const runtime = 'nodejs';

export const GET = handle(async (req) => {
  const url = new URL(req.url);
  const shopId = url.searchParams.get('shopId') || '';
  await requireShop(req, shopId);
  const card = await cardBySerial(normalizeSerial(url.searchParams.get('serial') || ''));
  if (!card) throw new HttpError(404, 'Karte nicht gefunden');
  if (card.shop_id !== shopId) throw new HttpError(409, 'Diese Karte gehört zu einem anderen Shop');
  return json({ card: publicCard(card) });
});

export const POST = handle(async (req) => {
  const { shopId, serial, amount = 1 } = await req.json();
  const { user } = await requireShop(req, shopId);
  const r = await stampCard({ shopId, serial: String(serial || ''), staff: user.id, amount: Number(amount) });
  return json({ card: publicCard(r.card), rewardsEarned: r.rewardsEarned, referralBonus: !!r.referrer });
});
