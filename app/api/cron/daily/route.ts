// Täglicher Lauf (Vercel Cron, siehe vercel.json):
// 1. Gäste automatisch zurückholen (Pro), 2. abgelaufene Test-Karten löschen
import { db } from '@/lib/db';
import { config } from '@/lib/config';
import { refreshAllCards } from '@/lib/cards';
import type { Card, Shop } from '@/lib/types';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function GET(req: Request) {
  if (!config.cronSecret || req.headers.get('authorization') !== `Bearer ${config.cronSecret}`) {
    return new Response('unauthorized', { status: 401 });
  }
  const report = { winback_shops: 0, winback_cards: 0, demo_deleted: 0 };

  // ---- 1. Rückholung
  const { data: shops } = await db().from('shops').select('*')
    .eq('winback_enabled', true).eq('plan', 'pro').eq('active', true).eq('is_demo', false)
    .in('subscription_status', ['active', 'comped', 'trialing']);
  for (const shop of (shops || []) as Shop[]) {
    const cutoff = new Date(Date.now() - shop.winback_days * 86_400_000).toISOString();
    // nur Gäste mit Einwilligung, die mind. 1× da waren, lange nicht kamen und in diesem Zeitraum noch nicht erinnert wurden
    const { data: cards } = await db().from('cards').select('id, winback_sent_at')
      .eq('shop_id', shop.id).eq('marketing_consent', true).gte('visits', 1)
      .lt('last_stamp_at', cutoff).limit(500);
    const due = ((cards || []) as Pick<Card, 'id' | 'winback_sent_at'>[])
      .filter((c) => !c.winback_sent_at || c.winback_sent_at < cutoff).map((c) => c.id);
    if (!due.length) continue;

    if (shop.winback_bonus > 0) {
      for (const id of due) {
        // Bonus-Stempel direkt buchen (zählt nicht als Besuch)
        await db().rpc('_apply_stamps', { p_card_id: id, p_amount: shop.winback_bonus, p_source: 'winback', p_staff: null, p_count_visit: false });
      }
    }
    await db().from('cards').update({ winback_sent_at: new Date().toISOString() }).in('id', due);
    await refreshAllCards(shop, 'campaign', shop.winback_message, due);
    report.winback_shops++; report.winback_cards += due.length;
  }

  // ---- 2. Test-Karten aufräumen
  const { data: old } = await db().from('shops').delete().eq('is_demo', true).lt('expires_at', new Date().toISOString()).select('id');
  report.demo_deleted = old?.length || 0;

  console.log('[cron daily]', report);
  return Response.json(report);
}
