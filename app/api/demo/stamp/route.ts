// Auf der Test-Karte selbst stempeln (nur Test-Shops)
import { cardForCustomer } from '@/lib/customer';
import { handle, HttpError, json } from '@/lib/http';
import { stampCard } from '@/lib/stamping';

export const runtime = 'nodejs';

export const POST = handle(async (req) => {
  const { serial, token } = await req.json();
  const found = await cardForCustomer(String(serial || ''), String(token || ''));
  if (!found || !found.shop.is_demo) throw new HttpError(404, 'Test-Karte nicht gefunden');
  const r = await stampCard({ shopId: found.shop.id, serial: found.card.serial, source: 'demo' });
  return json({ stamps: r.card.stamps, goal: found.shop.stamps_goal, rewardsEarned: r.rewardsEarned, rewards: r.card.rewards_available });
});
